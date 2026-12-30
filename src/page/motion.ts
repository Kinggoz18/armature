// Motion: every animated value is a pure function of time.
// renderAt(t) restores every object's starting transform, sets the harness clock, and applies
// each motion at t, so a sample never depends on the one before it. Timelines play poses with a
// small easing set; animate() takes the program's own function of t; clips are evaluated through
// their track interpolants; physics and the character mover are baked to
// tracks before they play (bake.ts).
import * as THREE from 'three';
import { cloudsAt } from './wind.ts';

export type Ease = 'linear' | 'in' | 'out' | 'inOut' | 'smooth' | 'step';
export const EASES: Record<Ease, (x: number) => number> = {
  linear: x => x,
  in: x => x * x * x,
  out: x => 1 - (1 - x) ** 3,
  inOut: x => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
  smooth: x => x * x * (3 - 2 * x),
  step: x => (x < 1 ? 0 : 1),
};
export type Loop = 'once' | 'repeat' | 'pingpong';
export type PoseValues = { x?: number; y?: number; z?: number; rotX?: number; rotY?: number; rotZ?: number; scale?: number };
const CHANNELS = ['x', 'y', 'z', 'rotX', 'rotY', 'rotZ', 'scale'] as const;

export interface Motion {
  name: string;
  kind: 'timeline' | 'animate' | 'clip' | 'baked';
  /** Seconds of one pass; Infinity when it never ends. */
  duration: number;
  loop: Loop;
  /** Times at which a jump is intended (a cut), so the motion gate does not flag it. */
  cuts: number[];
  /** Objects it moves, when known (animate() functions may move anything). */
  objects: THREE.Object3D[];
  /** Whose it is, and what it is called when a file holds each movement by itself (clips.ts). */
  owner?: string;
  label?: string;
  apply(t: number): void;
  /** True for baked physics: its bodies start where the simulation starts (often in the air). */
  simulated?: boolean;
  /** Baked bodies the simulation moves freely (free, pulled, motor), and those that must be
   * supported where the bake ends (free, pulled). Keyed bodies follow their target exactly. */
  driven?: THREE.Object3D[];
  settling?: THREE.Object3D[];
  /** For baked motion: a hash of every recorded frame, compared on a second bake. */
  hash?: string;
  rebake?: () => Promise<string>;
}

const fail = (msg: string): never => { throw new Error(msg); };
const deg = THREE.MathUtils.degToRad;

/** Local time within one pass of a looping motion. */
export function localTime(t: number, duration: number, loop: Loop): number {
  if (!Number.isFinite(duration) || duration <= 0) return t;
  if (loop === 'once') return THREE.MathUtils.clamp(t, 0, duration);
  if (loop === 'repeat') return ((t % duration) + duration) % duration;
  const m = ((t % (2 * duration)) + 2 * duration) % (2 * duration);
  return m <= duration ? m : 2 * duration - m;
}

interface Base { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3; visible: boolean }

/** The motions of one run, and the starting state they are applied to. */
export class MotionSystem {
  readonly motions: Motion[] = [];
  readonly poses = new Map<string, Map<THREE.Object3D, PoseValues>>();
  declared: number | null = null;
  private base = new Map<THREE.Object3D, Base>();
  private scene: THREE.Scene;
  /** Registered cameras live outside the scene graph; renderAt restores them too. */
  cameras: () => THREE.Camera[] = () => [];
  private camBase = new Map<THREE.Camera, { p: THREE.Vector3; q: THREE.Quaternion; fov?: number; zoom?: number }>();

  /** Cameras that go along with something that travels: the view stays as it was composed and the ground goes by. */
  private along = new Map<THREE.Camera, { of: THREE.Object3D; from: THREE.Vector3 | null; by: THREE.Vector3 }>();
  /** `of` may say where its foot is on it (armaturePivot): what was built away from the origin swings about that when it turns. */
  follow(camera: THREE.Camera, of: THREE.Object3D): void { this.along.set(camera, { of, from: null, by: new THREE.Vector3() }); }
  /** It goes along with nobody any more. */
  stay(camera: THREE.Camera): void { this.along.delete(camera); }
  /** The cameras that go along with something, and what that is. */
  followed(): { camera: THREE.Camera; of: THREE.Object3D }[] { return [...this.along].map(([camera, f]) => ({ camera, of: f.of })); }
  /** How far what a camera goes along with is, at the time last shown, from where it was at the start; null for a camera that stays. */
  gone(camera: THREE.Camera): THREE.Vector3 | null { return this.along.get(camera)?.by ?? null; }

  /** What stands or sits on something that goes is taken along, whatever it does by itself: a driver, a load, somebody in a boat. */
  private loads = new Map<THREE.Object3D, { riders: () => THREE.Object3D[]; list: THREE.Object3D[]; from: THREE.Matrix4 | null }>();
  carry(of: THREE.Object3D, riders: () => THREE.Object3D[]): void { this.loads.set(of, { riders, list: [], from: null }); }
  /** Whether one of two rides on the other: a blanket lies close on the back it is on, and is pressed a little where that bends. */
  bears(a: THREE.Object3D, b: THREE.Object3D): boolean { for (const [o, l] of this.loads) { let w: THREE.Object3D = o; while (w.parent && w.parent !== this.scene) w = w.parent; if ((w === a && l.list.includes(b)) || (w === b && l.list.includes(a))) return true; } return false; }
  /** Whether it rides on something that goes: that holds it up, wherever they are by then. */
  rides(o: THREE.Object3D): boolean { for (const l of this.loads.values()) if (l.list.includes(o)) return true; return false; }
  /** Who sits on it, and where it was when they were put there: as everything was made, before anything went anywhere. A camel is made at one height and walks at that of the dune, and whoever was put on its back stays on it. */
  private mounted(l: { riders: () => THREE.Object3D[]; list: THREE.Object3D[]; from: THREE.Matrix4 | null }, o: THREE.Object3D): void { l.list = l.riders(); l.from = o.matrixWorld.clone().invert(); }
  private takeAlong(): void {
    const D = new THREE.Matrix4(), P = new THREE.Matrix4();
    for (const [o, l] of this.loads) {
      o.updateWorldMatrix(true, false); if (!l.from) this.mounted(l, o); D.multiplyMatrices(o.matrixWorld, l.from!);
      for (const r of l.list) { r.updateMatrix(); if (r.parent) { r.parent.updateWorldMatrix(true, false); P.copy(r.parent.matrixWorld); } else P.identity(); r.matrix.premultiply(P).premultiply(D).premultiply(P.invert()).decompose(r.position, r.quaternion, r.scale); }
    }
  }

  constructor(scene: THREE.Scene) { this.scene = scene; }

  /** Record every object's transform as the starting state (after the program has run). */
  freeze(): void {
    this.base.clear(); for (const l of this.loads.values()) l.from = null;
    this.scene.traverse(o => this.base.set(o, { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), visible: o.visible }));
    this.camBase.clear();
    for (const c of this.cameras()) { const pc = c as THREE.PerspectiveCamera; this.camBase.set(c, { p: c.position.clone(), q: c.quaternion.clone(), fov: pc.fov, zoom: pc.zoom }); }
  }
  baseOf(o: THREE.Object3D): Base | undefined { return this.base.get(o); }

  /** Every object and camera back at its starting state, with no movement posing it. A moment, t = 0 too, is a pose
   * on top of this: recorded as the start, its movement would count twice. */
  rest(): void {
    for (const [o, b] of this.base) { o.position.copy(b.p); o.quaternion.copy(b.q); o.scale.copy(b.s); o.visible = b.visible; }
    for (const [c, b] of this.camBase) { const pc = c as THREE.PerspectiveCamera; c.position.copy(b.p); c.quaternion.copy(b.q); if (b.fov !== undefined) pc.fov = b.fov; if (b.zoom !== undefined) pc.zoom = b.zoom; pc.updateProjectionMatrix?.(); c.updateMatrixWorld(true); }
  }

  /** For what puts a scene right while it stands posed at its first moment: called before, it returns what to call after.
   * That records the starting state that was there, moved by what was put right, and poses the scene at t = 0 again. */
  mending(): () => void {
    const posed = new Map([...this.base.keys()].map(o => [o, { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), visible: o.visible }]));
    return () => {
      for (const [o, b] of this.base) {
        const was = posed.get(o)!;
        // What was not touched goes back exactly; what was moved is moved from where it started.
        if (o.position.equals(was.p)) o.position.copy(b.p); else o.position.sub(was.p).add(b.p);
        if (o.quaternion.equals(was.q)) o.quaternion.copy(b.q); else o.quaternion.multiply(was.q.clone().invert()).multiply(b.q);
        if (o.scale.equals(was.s)) o.scale.copy(b.s);
        if (o.visible === was.visible) o.visible = b.visible;
      }
      this.freeze(); for (const f of this.along.values()) f.from = null; this.renderAt(0);
    };
  }

  /** The scene at time t, whatever was sampled before; with `only`, as that one movement alone has it. */
  renderAt(t: number, only?: Motion): void {
    if (!Number.isFinite(t)) fail(`renderAt: t must be a finite number of seconds, got ${t}`);
    if (t !== 0 && [...this.along.values()].some(f => !f.from)) this.renderAt(0);
    this.rest();
    if ([...this.loads.values()].some(l => !l.from)) { this.scene.updateMatrixWorld(true); for (const [o, l] of this.loads) if (!l.from) this.mounted(l, o); }
    (window as unknown as { __armatureSetClock?: (ms: number) => void }).__armatureSetClock?.(t * 1000);
    for (const m of only ? [only] : this.motions) m.apply(t);
    if (this.loads.size) this.takeAlong();
    this.scene.updateMatrixWorld(true);
    for (const [c, f] of this.along) {
      const own = f.of.userData.armaturePivot as THREE.Vector3 | undefined, at = own ? own.clone().applyMatrix4(f.of.matrixWorld) : f.of.getWorldPosition(new THREE.Vector3()); if (!f.from) { f.from = at.clone(); }
      f.by.copy(at).sub(f.from); if (this.camBase.has(c)) { c.position.add(f.by); c.updateMatrixWorld(true); }
    }
  }

  /** Names of objects (and their parts) that baked physics moves. */
  simulatedNames(): Set<string> { const out = new Set<string>(); for (const m of this.motions) if (m.simulated) for (const o of m.objects) o.traverse(c => { if (c.name) out.add(c.name); }); return out; }
  /** Names of objects (and their parts) the simulation moves freely (overlaps there are solver
   * contacts, not modelling faults). Keyed bodies are not among them: they pass through walls. */
  drivenNames(): Set<string> { const out = new Set<string>(); for (const m of this.motions) for (const o of m.driven ?? []) o.traverse(c => { if (c.name) out.add(c.name); }); return out; }
  /** Names of free and pulled baked bodies: they start where the simulation starts. */
  settlingNames(): Set<string> { const out = new Set<string>(); for (const m of this.motions) for (const o of m.settling ?? []) o.traverse(c => { if (c.name) out.add(c.name); }); return out; }
  /** Named objects hidden at t = 0 or where the scene ends but shown in between, with the first
   * sampled time they show (an object shown only mid-scene was never judged). */
  appearances(samples = 48): Map<string, number> {
    const named: THREE.Object3D[] = []; this.scene.traverse(o => { if (o.name) named.push(o); });
    const shown = (o: THREE.Object3D) => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false; return true; };
    const D = this.duration(), seen = new Map<THREE.Object3D, boolean[]>(), times = Array.from({ length: samples + 1 }, (_, k) => (D * k) / samples);
    for (const t of times) { this.renderAt(t); for (const o of named) { let v = seen.get(o); if (!v) seen.set(o, (v = [])); v.push(shown(o)); } }
    this.renderAt(0);
    const out = new Map<string, number>();
    for (const [o, v] of seen) { const k = v.indexOf(true); if (k >= 0 && (!v[0] || !v[v.length - 1])) out.set(o.name, times[k]); }
    return out;
  }
  /** Named objects whose world position, rotation or scale differs from t = 0 at some sampled
   * time, whatever list the motions declared. */
  movedNames(samples = 48): Set<string> {
    const named: THREE.Object3D[] = []; this.scene.traverse(o => { if (o.name) named.push(o); });
    const D = this.duration(), start = new Map<THREE.Object3D, Float64Array>(), out = new Set<string>();
    this.renderAt(0); for (const o of named) start.set(o, Float64Array.from(o.matrixWorld.elements));
    for (let k = 1; k <= samples; k++) {
      this.renderAt((D * k) / samples);
      for (const o of named) if (!out.has(o.name)) { const a = start.get(o)!, b = o.matrixWorld.elements; for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > 1e-4) { out.add(o.name); break; } }
    }
    this.renderAt(0);
    return out;
  }

  /** How long the scene runs: declared, else the longest finite motion, else 4 s. */
  duration(): number {
    if (this.declared) return this.declared;
    const finite = this.motions.map(m => (m.loop === 'once' ? m.duration : m.loop === 'pingpong' ? 2 * m.duration : m.duration)).filter(Number.isFinite);
    return finite.length ? Math.max(...finite, 0.1) : 4;
  }

  pose(name: string, values: Record<string, PoseValues>): void {
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name)) fail(`pose "${name}": use a short name`);
    if (this.poses.has(name)) fail(`pose "${name}" is already defined`);
    const map = new Map<THREE.Object3D, PoseValues>();
    for (const [id, v] of Object.entries(values ?? {})) {
      const o = this.scene.getObjectByName(id) ?? fail(`pose "${name}": no object named ${id}`);
      for (const k of Object.keys(v)) if (!(CHANNELS as readonly string[]).includes(k)) fail(`pose "${name}": unknown channel "${k}" on ${id}; use ${CHANNELS.join(', ')} (angles in degrees)`);
      for (const [k, x] of Object.entries(v)) if (typeof x !== 'number' || !Number.isFinite(x)) fail(`pose "${name}": ${id}.${k} must be a finite number`);
      map.set(o, v);
    }
    this.poses.set(name, map);
  }

  /** A timeline of poses: between(a, b, { dur, ease }), then(c, { dur }), hold(dur), loop(mode), cut(). */
  timeline(name: string) {
    if (this.motions.some(m => m.name === name)) fail(`timeline "${name}" already exists`);
    const keys: { t: number; pose: string; ease: Ease }[] = [];
    const cuts: number[] = [];
    let loop: Loop = 'once';
    const sys = this;
    const need = (p: string) => (sys.poses.has(p) ? p : fail(`timeline "${name}": no pose named ${p}; define it with pose(name, { id: { x, rotY, ... } })`));
    const dur = (d: unknown, what: string) => (typeof d === 'number' && d > 0 && Number.isFinite(d) ? d : fail(`timeline "${name}": ${what} must be a positive number of seconds`));
    const ease = (e: unknown): Ease => (e === undefined ? 'inOut' : typeof e === 'string' && e in EASES ? (e as Ease) : fail(`timeline "${name}": unknown ease "${String(e)}"; use ${Object.keys(EASES).join(', ')}`));
    const last = () => keys[keys.length - 1] ?? fail(`timeline "${name}": start with between(a, b, { dur })`);
    const motion: Motion = {
      name, kind: 'timeline', duration: 0, loop, cuts, objects: [],
      apply: t => {
        if (keys.length < 2) return;
        const T = keys[keys.length - 1].t, tau = localTime(t, T, motion.loop);
        let i = 0; while (i < keys.length - 2 && tau > keys[i + 1].t) i++;
        const a = keys[i], b = keys[i + 1], span = b.t - a.t;
        const u = tau <= a.t ? 0 : tau >= b.t ? 1 : EASES[b.ease]((tau - a.t) / span);
        const pa = sys.poses.get(a.pose)!, pb = sys.poses.get(b.pose)!;
        for (const o of motion.objects) {
          const base = sys.base.get(o); if (!base) continue;
          const va = pa.get(o) ?? {}, vb = pb.get(o) ?? {};
          const val = (k: typeof CHANNELS[number], fallback: number) => { const x = va[k] ?? fallback, y = vb[k] ?? fallback; return x + (y - x) * u; };
          const e = new THREE.Euler().setFromQuaternion(base.q);
          o.position.set(val('x', base.p.x), val('y', base.p.y), val('z', base.p.z));
          o.rotation.set(deg(val('rotX', THREE.MathUtils.radToDeg(e.x))), deg(val('rotY', THREE.MathUtils.radToDeg(e.y))), deg(val('rotZ', THREE.MathUtils.radToDeg(e.z))));
          if (va.scale !== undefined || vb.scale !== undefined) o.scale.setScalar(val('scale', base.s.x));
        }
      },
    };
    const refresh = () => {
      motion.duration = keys.length ? keys[keys.length - 1].t : 0;
      const objs = new Set<THREE.Object3D>(); for (const k of keys) for (const o of sys.poses.get(k.pose)!.keys()) objs.add(o);
      motion.objects = [...objs];
    };
    this.motions.push(motion);
    const api = {
      between(a: string, b: string, opts: { dur?: number; ease?: Ease; delay?: number } = {}) {
        if (keys.length) fail(`timeline "${name}": between() starts a timeline; continue with then()`);
        const delay = opts.delay === undefined ? 0 : opts.delay >= 0 ? opts.delay : fail(`timeline "${name}": delay must be 0 or more`);
        keys.push({ t: delay, pose: need(a), ease: 'linear' }, { t: delay + dur(opts.dur, 'dur'), pose: need(b), ease: ease(opts.ease) });
        refresh(); return api;
      },
      then(c: string, opts: { dur?: number; ease?: Ease } = {}) { keys.push({ t: last().t + dur(opts.dur, 'dur'), pose: need(c), ease: ease(opts.ease) }); refresh(); return api; },
      hold(d: number) { keys.push({ t: last().t + dur(d, 'hold'), pose: last().pose, ease: 'linear' }); refresh(); return api; },
      loop(mode: Loop) { if (!['once', 'repeat', 'pingpong'].includes(mode)) fail(`timeline "${name}": loop must be once, repeat or pingpong`); loop = mode; motion.loop = mode; return api; },
      /** Declare an intended jump (a cut) at time `at` (default: the end of the timeline so far). */
      cut(at?: number) { cuts.push(at ?? last().t); return api; },
    };
    return api;
  }

  /** The program's own motion: fn(t) must set what it animates from t alone. */
  animate(name: string, fn: (t: number) => void, opts: { duration?: number; loop?: Loop; objects?: THREE.Object3D[] } = {}): void {
    if (typeof fn !== 'function') fail(`animate("${name}", fn): fn must be a function of t`);
    for (const k of Object.keys(opts ?? {})) if (!['duration', 'loop', 'objects'].includes(k)) fail(`animate("${name}"): unknown option "${k}"; use duration, loop, objects`);
    if (opts.loop !== undefined && !['once', 'repeat', 'pingpong'].includes(opts.loop)) fail(`animate("${name}"): loop must be once, repeat or pingpong, got "${String(opts.loop)}"`);
    if (opts.duration !== undefined && !(typeof opts.duration === 'number' && opts.duration > 0 && opts.duration <= 600)) fail(`animate("${name}"): duration must be a number of seconds over 0 (at most 600)`);
    if (opts.objects !== undefined && !(Array.isArray(opts.objects) && opts.objects.every(o => o instanceof THREE.Object3D))) fail(`animate("${name}"): objects must be a list of the parts or groups it moves`);
    if (this.motions.some(m => m.name === name)) fail(`motion "${name}" already exists`);
    this.motions.push({ name, kind: 'animate', duration: opts.duration ?? Infinity, loop: opts.loop ?? 'once', cuts: [], objects: opts.objects ?? [], apply: t => fn(t) });
  }

  /** A three.js AnimationClip on an object, evaluated through its interpolants. */
  clip(object: THREE.Object3D, clip: THREE.AnimationClip, opts: { loop?: Loop } = {}): void {
    if (!(clip instanceof THREE.AnimationClip)) fail('clip(object, clip): clip must be a THREE.AnimationClip');
    if (opts.loop !== undefined && !['once', 'repeat', 'pingpong'].includes(opts.loop)) fail(`clip: loop must be once, repeat or pingpong, got "${String(opts.loop)}"`);
    // The typings miss createInterpolant and type create() as a union; both exist at runtime in r187.
    const parts = clip.tracks.map(track => { const b = THREE.PropertyBinding.create(object, track.name) as unknown as { bind(): void; setValue(v: ArrayLike<number>, offset: number): void }; b.bind(); return { b, it: (track as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant() }; });
    const objs = new Set<THREE.Object3D>(); for (const track of clip.tracks) { const p = THREE.PropertyBinding.parseTrackName(track.name); const o = (p.nodeName ? THREE.PropertyBinding.findNode(object, p.nodeName) : object) as THREE.Object3D | null; if (o) objs.add(o); }
    const loop = opts.loop ?? 'repeat';
    this.motions.push({
      name: clip.name || `clip-${this.motions.length + 1}`, kind: 'clip', duration: clip.duration, loop, cuts: [], objects: [...objs],
      apply: t => { const tau = localTime(t, clip.duration, loop); for (const { b, it } of parts) b.setValue(it.evaluate(tau), 0); },
    });
  }

  /** Recorded transforms at a fixed step, played by interpolation (baked physics, the mover). */
  baked(name: string, objects: THREE.Object3D[], dt: number, frames: { p: Float64Array; q: Float64Array }[], hash: string, rebake: () => Promise<string>, simulated = false): Motion {
    const n = frames[0]?.p.length ? frames[0].p.length / 3 : 0;
    const duration = (frames.length - 1) * dt;
    const m: Motion = {
      name, kind: 'baked', duration, loop: 'once', cuts: [], objects, hash, rebake, simulated,
      apply: t => {
        const f = THREE.MathUtils.clamp(t, 0, duration) / dt, i = Math.min(frames.length - 2, Math.floor(f)), u = frames.length < 2 ? 0 : f - i;
        const A = frames[Math.max(0, i)], B = frames[Math.min(frames.length - 1, i + 1)];
        const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), wp = new THREE.Vector3();
        for (let k = 0; k < n; k++) {
          const o = objects[k];
          wp.set(A.p[3 * k] + (B.p[3 * k] - A.p[3 * k]) * u, A.p[3 * k + 1] + (B.p[3 * k + 1] - A.p[3 * k + 1]) * u, A.p[3 * k + 2] + (B.p[3 * k + 2] - A.p[3 * k + 2]) * u);
          qa.fromArray(A.q, 4 * k); qb.fromArray(B.q, 4 * k); qa.slerp(qb, u);
          if (o.parent && o.parent.type !== 'Scene') { o.parent.updateMatrixWorld(true); o.parent.worldToLocal(wp); const pq = o.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); qa.premultiply(pq); }
          o.position.copy(wp); o.quaternion.copy(qa);
        }
      },
    };
    if (this.motions.some(x => x.name === name)) fail(`motion "${name}" already exists`);
    this.motions.push(m);
    return m;
  }
}

/** Numbers as eight figures of hex: the same for the same numbers, and another for any that differs. Word by word, since a scene of twenty thousand pieces is gone through some fifty times. */
function hashNumbers(values: number[]): string {
  const w = new Uint32Array(Float64Array.from(values).buffer); let h = 0x811c9dc5 ^ w.length;
  for (let i = 0; i < w.length; i++) { h = Math.imul(h ^ w[i], 0x85ebca6b); h ^= h >>> 15; }
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0).toString(16).padStart(8, '0');
}
/** Numbers a material can animate: every own number and boolean, every colour, and the transform
 * of every texture. A roughness counter passed a fingerprint of colours alone. */
function materialNumbers(m: THREE.Material, out: number[]): void {
  for (const [k, v] of Object.entries(m)) {
    if (k === 'id' || k === 'version' || k.startsWith('_')) continue;
    // three.js's own default for how far light goes into a clear material is without end: that is no fault of the motion.
    if (typeof v === 'number') out.push(v === Infinity ? Number.MAX_SAFE_INTEGER : v); else if (typeof v === 'boolean') out.push(v ? 1 : 0);
    else if (v instanceof THREE.Color) out.push(v.r, v.g, v.b);
    else if (v instanceof THREE.Texture) out.push(v.offset.x, v.offset.y, v.repeat.x, v.repeat.y, v.rotation, v.center.x, v.center.y);
  }
}
/** What of a named object a motion could have changed, each by its name: to say what differs between two pages, and not only that something does. */
export function labelled(scene: THREE.Scene, name: string): Record<string, string> {
  const out: Record<string, string> = {}; scene.updateMatrixWorld(true); const o = scene.getObjectByName(name) as THREE.Mesh | undefined; if (!o) return { missing: '1' }; out.place = hashNumbers([...o.matrixWorld.elements]); out.visible = String(o.visible);
  if (o.geometry) { const g: number[] = []; geometryNumbers(o.geometry, g); out.shape = `${o.geometry.attributes.position?.count ?? 0} ${hashNumbers(g)}`; }
  for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) for (const [k, v] of Object.entries(m)) { if (k === 'id' || k === 'version' || k.startsWith('_')) continue; if (typeof v === 'number' || typeof v === 'boolean') out[`material.${k}`] = String(v); else if (v instanceof THREE.Color) out[`material.${k}`] = v.toArray().map(x => x.toFixed(6)).join(' '); else if (v instanceof THREE.Texture) out[`material.${k}`] = [v.offset.x, v.offset.y, v.repeat.x, v.repeat.y, v.rotation].join(' '); }
  return out;
}
/** Geometry content, sampled to at most about 30,000 numbers per attribute. */
function geometryNumbers(g: THREE.BufferGeometry, out: number[]): void {
  const p = g.attributes.position; if (!p) return;
  const a = p.array as ArrayLike<number>, step = Math.max(1, Math.floor(a.length / 30000));
  for (let i = 0; i < a.length; i += step) out.push(a[i]);
}
/** A geometry as one number. It is read through again only when three.js was told that it changed (its version), or when some of it did change without a word: few things that move change their points. */
const shapes = new WeakMap<object, { version: number; points: ArrayLike<number>; some: string; as: number }>();
function shapeOf(g: THREE.BufferGeometry): number | null {
  const p = g.attributes.position as THREE.BufferAttribute | undefined; if (!p) return null; const a = p.array as ArrayLike<number>, version = p.version ?? (p as unknown as { data?: { version: number } }).data?.version ?? 0, step = Math.max(1, Math.floor(a.length / 48)), few: number[] = []; for (let i = 0; i < a.length; i += step) few.push(a[i]); const some = hashNumbers(few), had = shapes.get(p);
  if (had && had.version === version && had.points === a && had.some === some) return had.as; const all: number[] = []; geometryNumbers(g, all); const as = parseInt(hashNumbers(all), 16); shapes.set(p, { version, points: a, some, as }); return as;
}
/** Everything a motion can change, per named object and in all: world transforms, visibility,
 * materials, geometry, morph targets, instances, lights, background, fog and the registered
 * cameras. The motion gate compares these between orders and between pages, and asks for what is `seen` only: where a
 * puff of smoke lies while it is hidden shows in no picture. */
export function fingerprint(scene: THREE.Scene, cameras: THREE.Camera[], seen = false): { values: Float64Array; parts: Record<string, string> } {
  const all: number[] = [], parts: Record<string, string> = {};
  scene.updateMatrixWorld(true);
  const objectNumbers = (o: THREE.Object3D) => {
    const n: number[] = [...o.matrixWorld.elements, o.visible ? 1 : 0];
    const mesh = o as THREE.Mesh, mats = mesh.material;
    for (const m of mats ? (Array.isArray(mats) ? mats : [mats]) : []) materialNumbers(m, n);
    if (mesh.geometry) { const s = shapeOf(mesh.geometry); if (s !== null) n.push(s); }
    if (mesh.morphTargetInfluences) n.push(...mesh.morphTargetInfluences);
    const inst = o as THREE.InstancedMesh; if (inst.isInstancedMesh) { n.push(inst.count); const a = inst.instanceMatrix.array; for (let i = 0; i < a.length; i++) n.push(a[i]); }
    const l = o as THREE.SpotLight; if (l.isLight) n.push(l.intensity, l.color.r, l.color.g, l.color.b, l.distance ?? 0, l.angle ?? 0, l.penumbra ?? 0, l.decay ?? 0);
    return n;
  };
  // One by one: thrown in all at once, the numbers of a large geometry are more than a call takes.
  const tell = (o: THREE.Object3D): void => { const there = o.visible || !seen, n = there ? objectNumbers(o) : [0]; for (let i = 0; i < n.length; i++) all.push(n[i]); if (o.name) parts[o.name] = hashNumbers(n); if (there) for (const c of o.children) tell(c); };
  tell(scene);
  const g: number[] = [];
  const bg = scene.background; if (bg instanceof THREE.Color) g.push(bg.r, bg.g, bg.b); else if (bg) g.push(cloudsAt());
  const fog = scene.fog as (THREE.Fog & THREE.FogExp2) | null; if (fog) g.push(fog.color.r, fog.color.g, fog.color.b, fog.near ?? 0, fog.far ?? 0, fog.density ?? 0);
  for (const c of cameras) { c.updateMatrixWorld(true); const pc = c as THREE.PerspectiveCamera; g.push(...c.matrixWorld.elements, pc.fov ?? 0, pc.zoom ?? 1, pc.near ?? 0, pc.far ?? 0); }
  all.push(...g); parts['(cameras, background, fog)'] = hashNumbers(g);
  return { values: Float64Array.from(all), parts };
}
