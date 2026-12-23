// How a body moves: the footfalls of its gait, a breath, a glance, a tail. A program says "trot along these points"; where each foot is at
// any moment, how a leg folds to clear the ground and how the head nods with the stride are worked out here, from the same skeleton the
// body was built on. Everything is a pure function of time, so any moment can be looked at by itself, and a loop closes on itself because
// a whole number of strides is fitted into it.
import * as THREE from 'three';
import { mended, nearest } from '../mend.ts';
import { bonesOf, POSTURES, type Bones, type Build, type Pose, type Posture } from './bones.ts';

export const GAITS = ['idle', 'walk', 'trot', 'gallop'] as const;
export type Gait = (typeof GAITS)[number];
export interface MoveSpec { kind?: Gait | string; /** Metres a second; what the gait of a body that size is, when nobody says. */ speed?: number; /** Points over the ground, [x, z]; a path that ends where it begins is gone round for ever. */ along?: [number, number][]; /** Round a circle of this radius about where it stands. */ circle?: number; /** How long one round of idling takes. */ seconds?: number }
export interface Move { kind: Gait; speed: number; seconds: number; path: THREE.CatmullRomCurve3 | null; length: number; closed: boolean; strides: number }

interface Beat { /** When each foot comes down, as a share of the stride: fore left, fore right, hind left, hind right. */ down: [number, number, number, number]; /** The share of a stride a foot is on the ground. */ duty: number; /** A stride's length and how high a foot is lifted, in heights. */ stride: number; lift: number; bounce: number; rock: number; nod: number; fold: number; speed: number }
const BEATS: Record<Exclude<Gait, 'idle'>, Beat> = {
  walk: { down: [0.25, 0.75, 0, 0.5], duty: 0.63, stride: 1.02, lift: 0.1, bounce: 0.008, rock: 0.6, nod: 3, fold: 46, speed: 1.1 },
  trot: { down: [0, 0.5, 0.5, 0], duty: 0.42, stride: 1.5, lift: 0.2, bounce: 0.03, rock: 0.4, nod: 1.5, fold: 72, speed: 2.6 },
  gallop: { down: [0.42, 0.55, 0, 0.13], duty: 0.25, stride: 2.9, lift: 0.27, bounce: 0.05, rock: 6, nod: 7, fold: 82, speed: 6 },
};
const TAU = Math.PI * 2, wrap = (x: number) => ((x % 1) + 1) % 1, ease = (x: number) => x * x * (3 - 2 * x);

export function moveOf(where: string, given: MoveSpec | Gait | string | undefined, H: number, at: [number, number, number], facing: number, pillars = false): Move | null {
  if (!given) return null; const o: MoveSpec = typeof given === 'string' ? { kind: given } : given, said = String(o.kind ?? 'walk').toLowerCase(), like: Record<string, Gait> = { run: 'gallop', running: 'gallop', walking: 'walk', trotting: 'trot', galloping: 'gallop', canter: 'gallop', stand: 'idle', breathe: 'idle', breathing: 'idle', graze: 'idle' };
  const kind = (GAITS as readonly string[]).includes(said) ? said as Gait : like[said] ?? (nearest(said, GAITS) as Gait | null) ?? 'idle'; if (kind !== said) mended(`${where} move: there is no "${said.slice(0, 24)}"; "${kind}" is used (there are ${GAITS.join(', ')})`);
  if (kind === 'idle') return { kind, speed: 0, seconds: typeof o.seconds === 'number' && o.seconds > 0.5 ? Math.min(60, o.seconds) : 6, path: null, length: 0, closed: true, strides: 0 };
  const beat = BEATS[kind], speed = typeof o.speed === 'number' && o.speed > 0 ? Math.min(30, o.speed) : beat.speed * Math.sqrt(H), S = beat.stride * H * (pillars ? 0.72 : 1); let path: THREE.CatmullRomCurve3 | null = null, closed = false;
  const pts = Array.isArray(o.along) ? o.along.filter(p => Array.isArray(p) && p.length > 1 && p.every(v => typeof v === 'number' && Number.isFinite(v))).map(p => new THREE.Vector3(p[0], 0, (p as number[])[2] ?? p[1])) : [];
  if (pts.length > 1) { closed = pts.length > 2 && pts[0].distanceTo(pts[pts.length - 1]) < 0.35 * H; if (closed) pts.pop(); path = new THREE.CatmullRomCurve3(pts, closed, 'centripetal'); }
  else if (typeof o.circle === 'number' && o.circle > 0) { const R = Math.max(0.6 * H, o.circle), a = THREE.MathUtils.degToRad(facing), mid = new THREE.Vector3(at[0] + Math.cos(a) * R, 0, at[2] - Math.sin(a) * R); closed = true; path = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => { const q = -a + Math.PI + (i / 12) * -TAU; return new THREE.Vector3(mid.x + Math.cos(q) * R, 0, mid.z + Math.sin(q) * R); }), true, 'catmullrom', 0.5); }
  if (path) { path.arcLengthDivisions = 400; const length = path.getLength(), strides = Math.max(1, Math.round(length / S)); return { kind, speed, seconds: length / speed, path, length, closed, strides }; }
  const strides = kind === 'walk' ? 3 : 4; return { kind, speed, seconds: (strides * S) / speed, path: null, length: 0, closed: true, strides };
}

export interface Moment { bones: Bones; turn: number; nod: number; /** Sideways swing of the tail, in degrees at its root. */ tail: number; flick: number; breath: number; /** How each foot is tipped about its toe, in degrees. */ tip: number[]; bob: number }
/** The body at a moment: its joints, where its head is turned, how its tail hangs. */
export function momentOf(m: Move, t: number, build: Build, pose: Pose, bow: number, grasp: number | null = null, under: 1 | -1 = 1): Moment {
  const u = wrap(t / m.seconds), breath = Math.sin(TAU * Math.max(1, Math.round(m.seconds / 3)) * u);
  if (m.kind === 'idle') {
    // Harmonics of the whole round, so that it closes: a slow look about, a swish now and then.
    const P = POSTURES[pose], look = Math.sin(TAU * u) * 0.7 + 0.3 * Math.sin(TAU * 2 * u + 1.1), dip = Math.sin(TAU * u + 0.7), swish = Math.max(0, Math.sin(TAU * u * 2 - 0.4)) ** 3 * Math.sin(TAU * u * 8);
    return { bones: bonesOf(build, pose, undefined, bow + look * 5, { ...P, neck: (P.neck ?? 0) + dip * 1.6, hip: (P.hip ?? 1) * (1 + 0.0022 * breath) }, grasp, under), turn: look * 9, nod: dip * 2.4, tail: 9 * swish + 3 * Math.sin(TAU * u), flick: Math.max(0, Math.sin(TAU * u * 3 + 2)) ** 12, breath, tip: [], bob: 0 };
  }
  // What stands on pillars takes short steps and hardly bends.
  const stiff = build.legs.feet === 'pads' ? 0.6 : 1, whole = BEATS[m.kind], B = { ...whole, stride: whole.stride * (stiff < 1 ? 0.72 : 1), lift: whole.lift * stiff, fold: whole.fold * stiff * stiff }, phase = wrap(u * m.strides), sweep = (B.stride * B.duty) / 2, tip: number[] = [];
  const step = (down: number, fore: boolean) => {
    const p = wrap(phase - down); if (p < B.duty) { const s = p / B.duty, off = Math.max(0, (s - 0.78) / 0.22); tip.push(28 * off * off); return { z: sweep * (1 - 2 * s), y: 0, lean: fore ? 14 - 38 * s : 9 - 30 * s }; }
    const s = (p - B.duty) / (1 - B.duty), over = ease(s), f = Math.sin(Math.PI * Math.min(1, s * 1.18)) ** 1.1; tip.push(28 * (1 - Math.min(1, s * 2.4)) + 34 * f * (1 - s)); return { z: -sweep + 2 * sweep * over, y: B.lift * Math.sin(Math.PI * s) ** 1.15 * (fore ? 1 : 0.82), lean: (fore ? -24 : -21) * (1 - over) + (fore ? 14 : 9) * over - B.fold * f * (fore ? 1 : 0.62) };
  };
  const fore: Posture['fore'] = [step(B.down[0], true), step(B.down[1], true)], hind: Posture['hind'] = [step(B.down[2], false), step(B.down[3], false)], twice = Math.cos(TAU * 2 * phase + 0.6), once = Math.sin(TAU * (phase + 0.12)), g = m.kind === 'gallop';
  return { bones: bonesOf(build, 'stand', undefined, bow, { fore, hind, hip: 1 - (m.kind === 'walk' ? 0.012 : 0.02) + B.bounce * (g ? once : twice), pitch: B.rock * (g ? -once : Math.sin(TAU * 2 * phase)), neck: (g ? -16 : 0) + B.nod * (g ? once : Math.sin(TAU * 2 * phase + 0.9)) }), turn: 0, nod: B.nod * 0.5 * (g ? -once : -Math.sin(TAU * 2 * phase + 0.9)) - (g ? 14 : 0), tail: (m.kind === 'walk' ? 8 : 5) * Math.sin(TAU * phase), flick: 0, breath: 0, tip, bob: 0 };
}

export interface Rest { bones: Bones; /** The tail's line as it was built, from inside the rump. */ tail: THREE.Vector3[]; turn: number; nod: number; tilt: number }
interface Seg { name: string; a: THREE.Vector3; b: THREE.Vector3; r: number; side?: number; group: 'trunk' | 'neck' | 'head' | 'leg' | 'tail' }
/** The bones of a skinned body: at rest, and at a moment. A bone is a place and a turn; which skin follows which is told by nearness. */
export class Rig {
  readonly names: string[] = []; private readonly segs: Seg[] = []; readonly rest: THREE.Matrix4[]; private readonly r: Rest; private readonly build: Build; private readonly H: number; private readonly wide: number; readonly bones: THREE.Bone[]; readonly skeleton: THREE.Skeleton;
  constructor(r: Rest, H: number) {
    this.r = r; this.build = r.bones.build; this.H = H; this.wide = this.build.trunk.wide * H; const D = this.build.trunk.deep * H, t = (this.build.legs.thick * H) / 2, b = r.bones, L = this.build.trunk.length * H, add = (s: Seg) => { this.names.push(s.name); this.segs.push(s); };
    add({ name: 'hips', a: b.trunk(-0.4 * L, H - 0.42 * D), b: b.trunk(0, H - 0.45 * D), r: 0.5 * D, group: 'trunk' }); add({ name: 'chest', a: b.trunk(0, H - 0.45 * D), b: b.trunk(0.36 * L, H - 0.5 * D), r: 0.52 * D, group: 'trunk' });
    add({ name: 'neck', a: b.neck[1], b: b.neck[2], r: (this.build.neck.thick * H) / 2, group: 'neck' }); add({ name: 'neck-upper', a: b.neck[2], b: b.neck[3], r: (this.build.neck.thick * H) / 2.3, group: 'neck' }); add({ name: 'head', a: b.neckEnd, b: b.neckEnd.clone().addScaledVector(b.neckWay, 0.2 * H), r: 0.1 * H, group: 'head' });
    b.legs.forEach((l, i) => { const n = `leg-${i + 1}`; add({ name: `${n}-upper`, a: l.root, b: l.bend, r: l.fore ? 0.2 * D : 0.27 * D, side: l.side, group: 'leg' }); add({ name: `${n}-lower`, a: l.bend, b: l.ankle, r: 1.5 * t, side: l.side, group: 'leg' }); add({ name: `${n}-shank`, a: l.ankle, b: l.ball, r: 1.1 * t, side: l.side, group: 'leg' }); add({ name: `${n}-foot`, a: l.ball, b: l.foot.clone().add(new THREE.Vector3(0, 0, t)), r: 1.2 * t, side: l.side, group: 'leg' }); });
    for (let k = 1; k < r.tail.length - 1; k++) add({ name: `tail-${k}`, a: r.tail[k], b: r.tail[k + 1], r: 0.06 * H, group: 'tail' });
    this.rest = this.frames({ bones: b, turn: 0, nod: 0, tail: 0, flick: 0, breath: 0, tip: [], bob: 0 }); this.bones = this.names.map((n, i) => { const o = new THREE.Bone(); o.name = n; this.rest[i].decompose(o.position, o.quaternion, o.scale); return o; });
    this.skeleton = new THREE.Skeleton(this.bones, this.rest.map(m => m.clone().invert()));
  }
  /** Where every bone is at a moment. */
  private frames(m: Moment): THREE.Matrix4[] {
    const b = m.bones, out: THREE.Matrix4[] = [], one = new THREE.Vector3(1, 1, 1), basis = (o: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, s = one) => out.push(new THREE.Matrix4().makeBasis(x, y, z).setPosition(o).scale(s));
    // Along a limb: down the bone, square to it and to the body's side.
    const limb = (a: THREE.Vector3, c: THREE.Vector3) => { const y = c.clone().sub(a).normalize(), x = new THREE.Vector3(1, 0, 0).addScaledVector(y, -y.x).normalize(); basis(a, x, y, x.clone().cross(y)); };
    const D = this.build.trunk.deep * this.H, X = new THREE.Vector3(1, 0, 0), k = m.breath * 0.012; basis(b.hip, X, b.up, b.ahead); basis(b.trunk(0.1 * this.build.trunk.length * this.H, this.H - 0.45 * D), X, b.up, b.ahead, new THREE.Vector3(1 + k * 1.6, 1 + k, 1));
    const bend = (a: THREE.Vector3, c: THREE.Vector3) => { const y = c.clone().sub(a).normalize(), x = b.neckSide.clone().addScaledVector(y, -b.neckSide.dot(y)).normalize(); basis(a, x, y, x.clone().cross(y)); }; bend(b.neck[1], b.neck[2]); bend(b.neck[2], b.neck[3]);
    const f = new THREE.Quaternion().setFromEuler(new THREE.Euler(-THREE.MathUtils.degToRad(this.r.nod + m.nod), THREE.MathUtils.degToRad(this.r.turn + m.turn), THREE.MathUtils.degToRad(this.r.tilt), 'YXZ')); out.push(new THREE.Matrix4().compose(b.neckEnd, f, one));
    b.legs.forEach((l, i) => { limb(l.root, l.bend); limb(l.bend, l.ankle); limb(l.ankle, l.ball); const a = THREE.MathUtils.degToRad(m.tip[i] ?? 0); basis(l.ball, X, new THREE.Vector3(0, Math.cos(a), Math.sin(a)), new THREE.Vector3(0, -Math.sin(a), Math.cos(a))); });
    // The tail hangs from the rump and follows it; each piece swings a little later than the one before.
    const T = this.r.tail; if (T.length > 2) { const r0 = this.r.bones, inv = new THREE.Matrix4().makeBasis(X, r0.up, r0.ahead).setPosition(r0.hip).invert(), now = new THREE.Matrix4().makeBasis(X, b.up, b.ahead).setPosition(b.hip), own = now.multiply(inv); let at = T[1].clone().applyMatrix4(own), yaw = 0; for (let q = 1; q < T.length - 1; q++) { yaw += (m.tail / 2.2) * (1 - 0.12 * q); const d = T[q + 1].clone().sub(T[q]).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(yaw)), next = at.clone().add(d); limb(at, next); at = next; } }
    return out;
  }
  at(m: Moment): void { this.frames(m).forEach((f, i) => f.decompose(this.bones[i].position, this.bones[i].quaternion, this.bones[i].scale)); }
  /** Which bones a skin follows, and how far: the nearest of those that may hold it, beside how thick each is. `only` keeps a piece to some of them. */
  weigh(g: THREE.BufferGeometry, only: Seg['group'][] | 'head'): void {
    const P = g.getAttribute('position'), n = P.count, idx = new Uint16Array(4 * n), wt = new Float32Array(4 * n), p = new THREE.Vector3(), d = new THREE.Vector3(), headAt = this.names.indexOf('head');
    if (only === 'head') { for (let i = 0; i < n; i++) { idx[4 * i] = headAt; wt[4 * i] = 1; } } else {
      const use = this.segs.map((s, i) => ({ s, i, ab: s.b.clone().sub(s.a), l2: Math.max(1e-12, s.a.distanceToSquared(s.b)) })).filter(q => only.includes(q.s.group)), w = new Float64Array(use.length);
      for (let i = 0; i < n; i++) {
        p.fromBufferAttribute(P, i); for (let k = 0; k < use.length; k++) { const { s, ab, l2 } = use[k], t = Math.max(0, Math.min(1, d.copy(p).sub(s.a).dot(ab) / l2)), e = d.copy(s.a).addScaledVector(ab, t).distanceTo(p) / s.r; let v = 1 / (e * e * e * e * e + 0.002); if (s.side !== undefined) { const x = (p.x * s.side) / this.wide; v *= x < -0.02 ? 0 : Math.min(1, 0.06 + Math.max(0, (x + 0.02) / 0.24)); } w[k] = v; }
        let sum = 0; for (let q = 0; q < 4; q++) { let best = -1, v = 0; for (let k = 0; k < w.length; k++) if (w[k] > v) { v = w[k]; best = k; } if (best < 0) break; idx[4 * i + q] = use[best].i; wt[4 * i + q] = v; sum += v; w[best] = 0; } if (sum > 0) for (let q = 0; q < 4; q++) wt[4 * i + q] /= sum; else { idx[4 * i] = use[0]?.i ?? 0; wt[4 * i] = 1; }
      }
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4));
  }
}
