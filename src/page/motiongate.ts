// The motion gate. Every animated value must be a pure
// function of time: sampled out of order, each frame must match the same frame sampled in order
// (the host repeats this in reverse order in a fresh page). Also: nothing non-finite, no pop at a
// repeating loop's seam, no undeclared jump between frames 1/30 s apart, no new overlap between
// separate objects on the 1/30 s grid, every baked motion replays to the same snapshot hash, and
// no animation loop of the program's own that the harness never runs.
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import { type MotionSystem, fingerprint } from './motion.ts';
import { bodies, pairFacts } from './sense.ts';
import { SOFT } from './marks.ts';
import type { GateResult } from './gates.ts';

const mm = (x: number) => (x < 0.01 ? `${(x * 1000).toFixed(1)} mm` : `${x.toFixed(3)} m`);
const rng = (seed: number) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const same = (a: Float64Array, b: Float64Array) => a.length === b.length && a.every((v, i) => v === b[i] || Math.abs(v - b[i]) <= 1e-9);
const nameOf = (id: string) => id.replace(/#\d+$/, '');
/** Exact overlap tests (one pair at one frame) the sweep makes, at most. */
const SWEEP_CHECKS = 150;
type Page = { __armatureFrameRequests?: () => number; __armatureStepFrame?: () => number; __armatureSetClock?: (ms: number) => void };

export async function motionGate(arm: Arm, sys: MotionSystem | null, late?: () => boolean): Promise<GateResult> {
  const loop = programLoop(arm, sys);
  if (!sys || !sys.motions.length) return loop ? { gate: 'motion', ok: false, message: loop.msg, ids: loop.ids } : { gate: 'motion', ok: true };
  const items: { msg: string; ids: string[] }[] = loop ? [loop] : [], D = sys.duration(), scene = arm.scene;
  const tops = new Map<THREE.Object3D, THREE.Object3D>(), top = (o: THREE.Object3D): THREE.Object3D => { let t = tops.get(o); if (!t) { t = o; while (t.parent && t.parent !== scene) t = t.parent; tops.set(o, t); } return t; };
  const named = new Map<string, THREE.Object3D>(); scene.traverse(o => { if (o.name) named.set(o.name, o); });
  const cams = () => [...arm.cameras.values()].map(e => e.camera);
  const take = (t: number) => { sys.renderAt(t); return fingerprint(scene, cams(), true); };
  const differing = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).filter(k => a[k] !== b[k]).slice(0, 4);
  const moved = sys.movedNames();

  // 1. Pure: the same frame, sampled in order and out of order.
  const N = 24, times = Array.from({ length: N }, (_, i) => (D * i) / (N - 1));
  const ordered = times.map(take);
  const rand = rng(arm.seed * 31 + 7), order = times.map((_, i) => i).sort(() => rand() - 0.5);
  for (let k = 0; k < order.length; k++) {
    const i = order[k], prev = order[(k + order.length - 1) % order.length];
    sys.renderAt(times[prev]); const s = take(times[i]);
    if (!same(s.values, ordered[i].values)) {
      const diff = differing(ordered[i].parts, s.parts);
      items.push({ msg: `${diff.length ? diff.join(', ') : 'something'} is not a pure function of time: at t = ${times[i].toFixed(2)} s it differs after sampling t = ${times[prev].toFixed(2)} s first. Compute every animated value from t alone: no counters, no values cached on first use, no state kept between frames, no Math.random per frame.`, ids: diff });
      break;
    }
  }
  if (ordered.some(s => s.values.some(v => !Number.isFinite(v)))) items.push({ msg: 'an animated value becomes NaN or Infinity at a sampled time', ids: [] });

  // 2. Loop seams: a repeating motion must end where it starts, for every object that moves,
  //    whether or not the motion listed it.
  const movers = [...moved].map(n => named.get(n)!).filter(o => o && ((o as THREE.Mesh).isMesh || o.children.length));
  for (const m of sys.motions) {
    if (m.loop !== 'repeat' || !Number.isFinite(m.duration) || m.duration <= 0) continue;
    const at = (t: number) => { sys.renderAt(t); return movers.map(o => ({ p: o.getWorldPosition(new THREE.Vector3()), q: o.getWorldQuaternion(new THREE.Quaternion()) })); };
    const a = at(m.duration - 1e-4), b = at(m.duration);
    const pops = movers.map((o, k) => ({ o, d: b[k].p.distanceTo(a[k].p), r: THREE.MathUtils.radToDeg(b[k].q.angleTo(a[k].q)) })).filter(x => x.d > 0.005 || x.r > 2);
    if (pops.length) items.push({ msg: `${m.name} pops at its loop seam (t = ${m.duration.toFixed(2)} s): ${pops.slice(0, 3).map(p => `${p.o.name} jumps ${mm(p.d)}${p.r > 2 ? ` and ${p.r.toFixed(0)} deg` : ''}`).join(', ')}. End the loop on its first pose, or use loop('pingpong').`, ids: pops.map(p => p.o.name) });
  }

  // 3. Jumps: no object moves over 0.5 m in 1/30 s (15 m/s), and none turns or rescales in an
  //    instant, unless a cut is declared there. Fast turning is fine when it is continuous:
  //    a large step is bisected, and only one that stays large in a 1/7680 s window is a snap.
  //    So is fast travel, for something as long as an aircraft or a train: what does not jump and goes no
  //    further in a second than eight times its own length only flies or drives.
  const dt = 1 / 30, steps = Math.min(900, Math.ceil(D / dt));
  const cutAt = (t0: number, t1: number) => sys.motions.some(m => m.cuts.some(c => {
    if (m.loop === 'once' || !Number.isFinite(m.duration)) return c > t0 - 1e-9 && c <= t1 + 1e-9;
    const P = m.loop === 'pingpong' ? 2 * m.duration : m.duration; for (let k = Math.floor(t0 / P) - 1; k <= Math.ceil(t1 / P); k++) if (c + k * P > t0 - 1e-9 && c + k * P <= t1 + 1e-9) return true; return false;
  }));
  interface Pose { p: THREE.Vector3; q: THREE.Quaternion; s: number }
  const poseOf = (o: THREE.Object3D): Pose => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); o.matrixWorld.decompose(p, q, s); return { p, q, s: Math.abs(s.x * s.y * s.z) ** (1 / 3) }; };
  const turn = (a: Pose, b: Pose) => THREE.MathUtils.radToDeg(a.q.angleTo(b.q));
  const grow = (a: Pose, b: Pose) => Math.max(a.s, b.s) / Math.max(1e-6, Math.min(a.s, b.s));
  const snaps = (o: THREE.Object3D, t0: number, t1: number, size: (a: Pose, b: Pose) => number, unit: number) => {
    let a = t0, b = t1; sys.renderAt(a); let pa = poseOf(o); sys.renderAt(b); let pb = poseOf(o); const whole = size(pa, pb) - unit;
    for (let k = 0; k < 8; k++) { const c = (a + b) / 2; sys.renderAt(c); const pc = poseOf(o); if (size(pa, pc) >= size(pc, pb)) { b = c; pb = pc; } else { a = c; pa = pc; } }
    return size(pa, pb) - unit > 0.5 * whole;
  };
  // Each closer look draws the scene ten times. The wheels of a train turn fast at every step, and all its spokes with them: looked at one by one, at every step, that took minutes.
  // While something keeps going, a step no larger than one of its own that was found to be steady is steady too, since a jump of that size would look no different. Out of rest it is looked into again.
  const steady = new Map<string, { most: number; at: number; v: number }>(), jumps = (how: string, v: number, o: THREE.Object3D, t0: number, t1: number, size: (a: Pose, b: Pose) => number, unit: number): boolean => {
    const k = `${how} ${o.id}`, was = steady.get(k), goes = !!was && Math.abs(was.at - t0) < 1e-6 && was.v >= 0.5 * v;
    if (!(goes && v <= 1.1 * was!.most) && snaps(o, t0, t1, size, unit)) return true;
    steady.set(k, { most: Math.max(v, was?.most ?? 0), at: t1, v }); return false;
  };
  // How long the whole is that something belongs to: a propeller goes as fast as its aircraft.
  const lengths = new Map<THREE.Object3D, number>(), lengthOf = (o: THREE.Object3D): number => { const w = top(o); let l = lengths.get(w); if (l === undefined) { const s = new THREE.Box3().setFromObject(w).getSize(new THREE.Vector3()); lengths.set(w, l = Math.max(s.x, s.y, s.z)); } return l; };
  const tracked = [...named.values()].filter(o => moved.has(o.name) && ((o as THREE.Mesh).isMesh || o.children.length)), among = new Set(tracked), shown = (o: THREE.Object3D): boolean => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const carrier = new Map(tracked.map(o => { let p = o.parent; while (p && !among.has(p)) p = p.parent; return [o, p] as const; }));
  // Where a part is on what carries it. One that stays there (a spoke in its wheel) is judged with it.
  const held = (o: THREE.Object3D): THREE.Matrix4 | null => { const c = carrier.get(o); return c ? c.matrixWorld.clone().invert().multiply(o.matrixWorld) : null; };
  const stays = (a: THREE.Matrix4 | null, b: THREE.Matrix4 | null): boolean => !!a && !!b && a.elements.every((v, i) => Math.abs(v - b.elements[i]) <= 1e-5 * (1 + Math.abs(v)));
  interface At extends Pose { on: THREE.Matrix4 | null; seen: boolean }
  const stand = (): Map<THREE.Object3D, At> => new Map(tracked.map(o => [o, { ...poseOf(o), on: held(o), seen: shown(o) }]));
  sys.renderAt(0); let prev = stand();
  outer: for (let s = 1; s <= steps; s++) {
    const t = Math.min(D, s * dt); sys.renderAt(t);
    const now = stand();
    if (!cutAt(t - dt, t)) for (const o of tracked) {
      const a = prev.get(o)!, b = now.get(o)!, d = b.p.distanceTo(a.p); if (stays(a.on, b.on)) continue;
      if (!a.seen || !b.seen) continue;   // out of sight before or after: a puff of smoke that is gone, or a train put back to its start while nobody sees it, does not jump
      if (d > 0.5 + 1e-6 && !(d < (8 / 30) * lengthOf(o) && !jumps('goes', d, o, t - dt, t, (p, q) => p.p.distanceTo(q.p), 0))) { items.push({ msg: `${o.name} jumps ${mm(d)} between t = ${(t - dt).toFixed(2)} and ${t.toFixed(2)} s (over 15 m/s). Make the motion continuous and slower, or declare the jump with timeline(...).cut(time).`, ids: [o.name] }); break outer; }
      if (turn(a, b) > 30 && jumps('turns', turn(a, b), o, t - dt, t, turn, 0)) { items.push({ msg: `${o.name} snaps ${turn(a, b).toFixed(0)} deg between t = ${(t - dt).toFixed(2)} and ${t.toFixed(2)} s. Turn it over time, or declare the jump with timeline(...).cut(time).`, ids: [o.name] }); break outer; }
      if (grow(a, b) > 1.5 && jumps('grows', grow(a, b), o, t - dt, t, grow, 1)) { items.push({ msg: `${o.name} changes size ${grow(a, b).toFixed(1)}x between t = ${(t - dt).toFixed(2)} and ${t.toFixed(2)} s. Scale it over time, or declare the jump with timeline(...).cut(time).`, ids: [o.name] }); break outer; }
    }
    prev = now;
  }

  // 4. Overlaps between separate objects that were not there at t = 0, swept on the 1/30 s grid.
  // Boxes find runs of frames where a moving part's box meets another's; the exact mesh
  //    test then runs on frames spread over each run, nearest box centres first, SWEEP_CHECKS
  //    pair-frames in all. One frame per run, chosen by box overlap, missed a door and a blade
  //    passing through a post. Thin parts (a plane, a sheet) only need their boxes to touch.
  // Bodies the simulation moves (free, pulled, motor) are left out: they touch by
  //    contact, with solver slop. Keyed bodies are in.
  // Hair and hanging cloth give way to what they touch, and posing every hair of a coat at every frame took a minute: the skin under them is tested.
  const meshes: THREE.Mesh[] = []; scene.traverse(o => { if ((o as THREE.Mesh).isMesh && !SOFT.has(o)) meshes.push(o as THREE.Mesh); });
  const driven = sys.drivenNames();
  const deep = (bs: ReturnType<typeof bodies>, x: { a: string; b: string; depth?: number }) => {
    const size = (id: string) => { const b = bs.find(q => q.id === id); return b ? Math.max(...b.box.getSize(new THREE.Vector3()).toArray()) : 0; };
    return !driven.has(nameOf(x.a)) && !driven.has(nameOf(x.b)) && top(named.get(nameOf(x.a))!) !== top(named.get(nameOf(x.b))!) && x.depth! > Math.max(0.002, 0.005 * Math.min(size(x.a), size(x.b)));
  };
  const pairKey = (a: string, b: string) => [a, b].sort().join('|');
  const solid = meshes.filter(m => m.name && !driven.has(m.name));
  const movingMeshes = solid.filter(m => { for (let p: THREE.Object3D | null = m; p; p = p.parent) if (moved.has(p.name)) return true; return false; });
  // Two things that both stand still go no further into each other: a wood is not tried against its hill again.
  const goes = new Set<THREE.Object3D>(movingMeshes), pen = (t: number, subset: THREE.Mesh[]) => { sys.renderAt(t); const bs = bodies(subset).filter(b => b.finite && !b.backdrop); return pairFacts(bs, new Map(), undefined, (a, b) => goes.has(a.mesh) || goes.has(b.mesh)).penetrations.filter(x => deep(bs, x)); };
  if (movingMeshes.length && items.length < 6 && !late?.()) {
    const startPairs = new Set(pen(0, meshes).map(p => pairKey(nameOf(p.a), nameOf(p.b))));
    const gbox = new Map<THREE.Mesh, THREE.Box3>();
    const boxOf = (m: THREE.Mesh) => {
      if (m.morphTargetInfluences?.length || (m as THREE.InstancedMesh).isInstancedMesh) return new THREE.Box3().setFromObject(m, true);
      // A skin over a skeleton moves about the box it was made in: that box with room for a stride, where the exact test then looks.
      if ((m as THREE.SkinnedMesh).isSkinnedMesh) { let g = gbox.get(m); if (!g) { m.geometry.computeBoundingBox(); g = m.geometry.boundingBox!.clone(); const z = g.getSize(new THREE.Vector3()); g.expandByVector(new THREE.Vector3(0.04 * z.x, 0, 0.12 * Math.max(z.y, z.z))); gbox.set(m, g); } return g.clone().applyMatrix4(m.matrixWorld); }
      let g = gbox.get(m); if (!g) { m.geometry.computeBoundingBox(); g = m.geometry.boundingBox!.clone(); gbox.set(m, g); }
      return g.clone().applyMatrix4(m.matrixWorld);
    };
    const thin = (b: THREE.Box3) => Math.min(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) < 0.004;
    interface Hit { t: number; a: THREE.Mesh; b: THREE.Mesh; centres: number }
    const runs: Hit[][] = [], open = new Map<string, Hit[]>();
    for (let s = 1; s <= steps && !(s % 8 === 0 && late?.()); s++) {
      const t = Math.min(D, s * dt); sys.renderAt(t);
      // Things are compared as wholes first: a thousand pieces of one animal need not each be held against every blade of grass that is nowhere near it.
      const boxes = new Map<THREE.Mesh, THREE.Box3>(), wholes = new Map<THREE.Object3D, { box: THREE.Box3; parts: [THREE.Mesh, THREE.Box3][] }>(); for (const m of solid) if (shown(m)) { const b = boxOf(m), w = top(m), g = wholes.get(w); boxes.set(m, b); if (g) { g.box.union(b); g.parts.push([m, b]); } else wholes.set(w, { box: b.clone(), parts: [[m, b]] }); }
      const seen = new Set<string>(), meet = (p: THREE.Box3, q: THREE.Box3): boolean => p.min.x <= q.max.x + 0.002 && q.min.x <= p.max.x + 0.002 && p.min.y <= q.max.y + 0.002 && q.min.y <= p.max.y + 0.002 && p.min.z <= q.max.z + 0.002 && q.min.z <= p.max.z + 0.002;
      for (const a of movingMeshes) {
        const ba = boxes.get(a); if (!ba) continue;
        for (const [w, whole] of wholes) if (w !== top(a) && meet(ba, whole.box) && !sys.bears(top(a), w)) for (const [b, bb] of whole.parts) {
          const ox = Math.min(ba.max.x, bb.max.x) - Math.max(ba.min.x, bb.min.x), oy = Math.min(ba.max.y, bb.max.y) - Math.max(ba.min.y, bb.min.y), oz = Math.min(ba.max.z, bb.max.z) - Math.max(ba.min.z, bb.min.z);
          if (Math.min(ox, oy, oz) <= (thin(ba) || thin(bb) ? -0.002 : 0.002)) continue;
          const key = pairKey(a.name, b.name); if (seen.has(key) || startPairs.has(key)) continue;
          seen.add(key);
          const hit = { t, a, b, centres: ba.getCenter(new THREE.Vector3()).distanceTo(bb.getCenter(new THREE.Vector3())) };
          const run = open.get(key); if (run) run.push(hit); else { const r = [hit]; runs.push(r); open.set(key, r); }
        }
      }
      for (const k of [...open.keys()]) if (!seen.has(k)) open.delete(k);
    }
    // Frames to test: in each run, nearest box centres first, then evenly spread; runs share the budget.
    const share = Math.max(2, Math.floor(SWEEP_CHECKS / Math.max(1, runs.length)));
    const picks: Hit[] = [];
    for (const run of runs) {
      const per = [run[0].a, run[0].b].some(m => (m as THREE.SkinnedMesh).isSkinnedMesh) ? Math.min(share, 5) : share;   // each look at a posed skin makes it anew
      if (run.length <= per) { picks.push(...run); continue; }
      const nearest = run.reduce((x, y) => (y.centres < x.centres ? y : x));
      const spread = Array.from({ length: per - 1 }, (_, k) => run[Math.round((k * (run.length - 1)) / Math.max(1, per - 2))]);
      picks.push(...new Set([nearest, ...spread]));
    }
    const frames = new Map<number, Set<THREE.Mesh>>();
    for (const h of picks.sort((x, y) => x.centres - y.centres).slice(0, SWEEP_CHECKS)) { const f = frames.get(h.t) ?? new Set(); f.add(h.a); f.add(h.b); frames.set(h.t, f); }
    for (const [t, set] of [...frames].sort((x, y) => x[0] - y[0])) {
      if (late?.()) break;
      const tops = new Map([...set].map(m => [nameOf(m.name), top(m)])), extra = pen(t, [...set]).filter(p => { const x = tops.get(nameOf(p.a)), y = tops.get(nameOf(p.b)); return !startPairs.has(pairKey(nameOf(p.a), nameOf(p.b))) && !(x && y && sys.bears(x, y)); });
      if (extra.length) { items.push({ msg: `at t = ${t.toFixed(2)} s ${extra.slice(0, 3).map(p => `${p.a} x ${p.b} overlap ${mm(p.depth!)}`).join(', ')}. Keep moving parts clear of each other, or bake them with physics.`, ids: extra.flatMap(p => [nameOf(p.a), nameOf(p.b)]) }); break; }
    }
  }

  // 5. Baked motion replays to the same snapshot.
  for (const m of sys.motions) if (m.rebake) { const h = await m.rebake(); if (h !== m.hash) items.push({ msg: `baked motion ${m.name} replays to a different snapshot (${m.hash}, then ${h}); keep its inputs fixed`, ids: m.objects.map(o => o.name) }); }

  sys.renderAt(0);
  const motions = sys.motions.map(m => ({ name: m.name, kind: m.kind, duration: m.duration, loop: m.loop, hash: m.hash }));
  return items.length ? { gate: 'motion', ok: false, message: items.slice(0, 4).map(i => i.msg).join(' | '), ids: [...new Set(items.flatMap(i => i.ids))], details: { duration: D, motions } }
    : { gate: 'motion', ok: true, details: { duration: D, fingerprints: times.map((t, i) => ({ t, parts: ordered[i].parts })), motions } };
}

/** A requestAnimationFrame loop of the program's own. The harness renders frames by time
 * and never runs it, so anything it changes is not what the checks see. Run it at three clock
 * times (a loop driven by its timestamp may change nothing at 0): if the scene changes,
 * that motion is outside the harness. */
function programLoop(arm: Arm, sys: MotionSystem | null): { msg: string; ids: string[] } | null {
  const w = window as unknown as Page;
  if (!w.__armatureFrameRequests?.() || !w.__armatureStepFrame) return null;
  const cams = [...arm.cameras.values()].map(e => e.camera);
  sys?.renderAt(0); arm.scene.updateMatrixWorld(true);
  const before = fingerprint(arm.scene, cams);
  try { for (const ms of [0, 700, 2300]) { w.__armatureSetClock?.(ms); w.__armatureStepFrame(); } } catch { /* a throwing loop changes nothing we can measure */ }
  w.__armatureSetClock?.(0);
  arm.scene.updateMatrixWorld(true);
  const after = fingerprint(arm.scene, cams);
  sys?.renderAt(0);
  const diff = Object.keys(after.parts).filter(k => after.parts[k] !== before.parts[k]).slice(0, 4);
  if (!diff.length && same(before.values, after.values)) return null;
  return { msg: `the program's own requestAnimationFrame loop changes ${diff.length ? diff.join(', ') : 'the scene'}, but the harness renders frames by time and never runs it, so that motion is not what the checks see. Move it into arm.sdk.animate(name, t => ...) or a timeline.`, ids: diff };
}
