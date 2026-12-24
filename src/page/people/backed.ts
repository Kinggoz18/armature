// Somebody with a thing at their back: on the ground against a rock, a trunk, a wall, or back to back with somebody else; standing, the shoulders against it and
// the feet a step before it; or with one shoulder at a door frame. What the thing is does not matter: its face is felt at the heights of the hips, the small of the
// back, the shoulder blades and the head, and the body, on its own bones, goes back until it meets it, as far over as that face asks for.
import * as THREE from 'three';
import { bonesOf, type Bones, type PoseSpec, type Size } from './bones.ts';
import { ball, clamp, field, type Solid, type V3 } from './field.ts';
import { armFlesh, trunk } from './flesh.ts';
import { measured } from './measured.ts';
import { feel, type Ground } from './place.ts';

const RAD = Math.PI / 180, wrap = (a: number): number => ((((a + 180) % 360) + 360) % 360) - 180, over = (x: number, by: number): number => (Math.max(0, x) / by) ** 2, plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype, solid = (x: unknown): x is THREE.Object3D => !!(x as THREE.Object3D | null)?.isObject3D;
/** The body as it leans: sitting with the trunk so far back, standing with the hips so far behind the feet and the trunk back as well, or to one side. */
export const leaning = (how: 'sit' | 'stand' | 'side', by: number, H: number, e: 1 | -1 = 1): PoseSpec => ({ spine: { bend: how === 'sit' ? 5 : 1, ...(how === 'side' ? { side: e * by } : {}) }, head: { turn: 0, nod: 0, tilt: 0 }, arms: [{}, {}], legs: [{}, {}], weight: 'both', ...(how === 'sit' ? { name: 'sit', seat: 0, lay: ['long', 'up'], tip: -by, rests: true } : { name: 'stand', knee: 4, feet: [{ z: 0.02, x: 0.05, out: 10 }, { z: -0.02, x: 0.05, out: 10 }], tip: how === 'stand' ? -by : 0, hips: how === 'stand' ? [0, -(0.075 + 0.0035 * by) * H] : [e * (0.05 + 0.002 * by) * H, 0] }) } as PoseSpec);
/** How far a body goes one way at a height, from its own middle: the outermost of it on three lines. Null where nothing of it is. */
function reachAt(l: readonly Solid[], y: number, way: V3, H: number, from: V3 = [0, 0, 0]): number | null {
  const across: V3 = [way[2], 0, -way[0]]; let out: number | null = null; for (const x of [0, 0.045 * H, -0.045 * H]) { let d = 0.52 * H; for (let n = 0; n < 60 && d > -0.4 * H; n++) { const f = field(l, from[0] + way[0] * d + across[0] * x, y, from[2] + way[2] * d + across[2] * x); if (f < 0.0008 * H) { if (out === null || d > out) out = d; break; } d -= Math.max(0.85 * f, 0.0015 * H); } }
  return out;
}
/** One way to lean: the body in it, and how far it goes towards what is behind it, at the heights that count. */
export interface Leaner { by: number; bones: Bones; from: V3; way: V3; at: { y: number; z: number }[]; top: number }
/** Every way to lean, from hardly to far over. What the body goes against does not matter for that, so it is worked out once. */
export function leaners(size: Size, how: 'sit' | 'stand' | 'side', o: { e?: 1 | -1; /** The way to the face, in their own frame. */ way?: V3 } = {}): Leaner[] {
  const H = size.height, way = o.way ?? [0, 0, -1] as V3; return (how === 'sit' ? [4, 9, 14, 19, 24, 30, 36, 43] : how === 'stand' ? [0, 3, 6, 9, 13, 17, 22] : [3, 6, 9]).map(by => {
    const b = bonesOf(size, leaning(how, by, H, o.e), 0), k = o.e === -1 ? 0 : 1, head = ball([b.head.at[0], b.head.at[1] + 0.045 * H, b.head.at[2]], [0.043 * H, 0.06 * H, 0.056 * H]), l = [...trunk(b), head, ...(how === 'side' ? armFlesh(b.arms[k], b).slice(0, 3) : [])], top = b.chest.at[1] + 0.06 * H, low = b.pelvis.at[1] - 0.02 * H, from: V3 = how === 'side' ? [b.arms[k].shoulder[0], 0, b.arms[k].shoulder[2]] : [0, 0, 0];
    return { by, bones: b, from, way, top, at: (how === 'side' ? [b.arms[k].shoulder[1] - 0.05 * H, b.arms[k].shoulder[1] - 0.01 * H] : [low, low + 0.06 * H, (low + top) / 2, top - 0.05 * H, top, top + 0.05 * H, b.head.at[1] + 0.05 * H]).map(y => ({ y, z: reachAt(l, y, way, H, from) })).filter((q): q is { y: number; z: number } => q.z !== null) };
  });
}
export interface Lean { by: number; /** How far before the face, at the line it was felt on, their own middle is, in the measure of the body. */ off: number; /** What is left between the shoulders and it. */ gap: number; cost: number; bones: Bones }
/** The best of them for a face that is felt at a height over the ground: how far out it is there, or null where there is none. */
export function leanOn(l: readonly Leaner[], H: number, how: 'sit' | 'stand' | 'side', face: (y: number) => number | null, pad = 0.008 * H): Lean | null {
  let best: Lean | null = null; const felt = new Map<number, number | null>(), at0 = (y: number): number | null => { const k = Math.round((y / H) * 100); if (!felt.has(k)) felt.set(k, face((k / 100) * H)); return felt.get(k)!; };
  for (const q of l) {
    const at = q.at.map(p => ({ ...p, f: at0(p.y) })).filter((p): p is { y: number; z: number; f: number } => p.f !== null); if (!at.length) continue;
    // Back until the first of it touches; the shoulders, or the highest that there is something behind, should be the ones.
    const off = Math.max(...at.map(p => p.f + p.z + pad)), gaps = at.map(p => ({ y: p.y, g: off - p.f - p.z - pad })), up = gaps.filter(p => p.y <= q.top + 0.01 * H).at(-1) ?? gaps[0], down = gaps[0], ease = how === 'sit' ? 16 : how === 'stand' ? 5 : 6, cost = 3 * over(up.g, 0.02 * H) + 0.25 * over(down.g - 0.05 * H, 0.06 * H) + 0.12 * over(Math.abs(q.by - ease), 14); if (!best || cost < best.cost) best = { by: q.by, off: off + (q.from[0] * q.way[0] + q.from[2] * q.way[2]), gap: up.g, cost, bones: q.bones };
  } return best;
}
/** Somebody told `against` a thing: how they lean on it, on which side of it, and where that has them sit or stand. Null where it is too low for that, or where they sit on something of their own. */
export function backed(g: Record<string, any>, r: { ground: Ground; find(words: string): { o: THREE.Object3D } | null; side?(): number; say(text: string): void }): THREE.Object3D[] | null {   // eslint-disable-line @typescript-eslint/no-explicit-any
  const said = g.against as unknown, spec = plain(said) && !solid(said) ? said : { on: said }, v = spec.on ?? spec.thing ?? spec.to ?? spec.at, T = solid(v) ? v : typeof v === 'string' ? r.find(v)?.o ?? null : null; delete g.against; if (!T) { if (v) r.say(`against takes a thing made before, or its id; there is no "${String(v).slice(0, 30)}" yet`); return null; }
  const pose = String((g.pose as { name?: string } | null)?.name ?? g.pose ?? '').toLowerCase(), { size, scale } = measured('', g, () => {}), H = size.height * scale, given = Array.isArray(g.at) ? (g.at.length > 2 ? [Number(g.at[0]), Number(g.at[1]), Number(g.at[2])] : [Number(g.at[0]), 0, Number(g.at[1])]) as V3 : null, side = r.side?.() ?? 0; T.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(T), c = box.getCenter(new THREE.Vector3()), base = given?.[1] ?? Math.max(0, box.min.y), high = box.max.y - base, sits = /sit|seat|squat|crouch|cross|lotus|rest|asleep|sleep/.test(pose) || g.seat === 0 || (!/stand|lean/.test(pose) && high < 0.62 * H); if (box.isEmpty()) return null;
  // Who sits on a chair or a bench has their own back there; the thing says only which way they look.
  if ((g.on !== undefined && g.on !== null && !/ground|floor|grass|earth|sand/i.test(String(g.on))) || (g.seat !== undefined && g.seat !== null && g.seat !== 0)) return null; if (high < (sits ? 0.14 : 0.5) * H) return null;
  const shoulder = !sits && /shoulder|side|arm/.test(String(spec.with ?? '')) && high > 0.8 * H, w = feel(r.ground), meshes: THREE.Object3D[] = []; T.traverse(q => { if ((q as THREE.Mesh).isMesh && q.visible && !q.userData.armatureAir) meshes.push(q); }); const ray = new THREE.Raycaster();
  /** How far out the face is on a side of it, at a height, on the line that goes through a place; the outermost of three lines a hand's breadth apart. */
  const face = (a: number, u: number, y: number, lines = [0, 0.05 * H, -0.05 * H]): number | null => { const d: V3 = [Math.sin(a * RAD), 0, Math.cos(a * RAD)], l: V3 = [d[2], 0, -d[0]], far = box.getSize(new THREE.Vector3()).length() + 1; let out: number | null = null; for (const s of lines) { ray.set(new THREE.Vector3(c.x + l[0] * (u + s) + d[0] * far, y, c.z + l[2] * (u + s) + d[2] * far), new THREE.Vector3(-d[0], 0, -d[2])); ray.far = 2 * far; const h = ray.intersectObjects(meshes, false)[0]; if (h && (out === null || far - h.distance > out)) out = far - h.distance; } return out; };
  let best: { a: number; u: number; lean: Lean; e: 1 | -1; facing: number; floor: number; cost: number } | null = null; const inIt = given && given[0] > box.min.x && given[0] < box.max.x && given[2] > box.min.z && given[2] < box.max.z, from = given && !inIt && Math.hypot(given[0] - c.x, given[2] - c.z) > 0.1 ? Math.atan2(given[0] - c.x, given[2] - c.z) / RAD : null, back = (T.userData.armatureHands && typeof T.userData.armatureFacing === 'number') ? wrap((T.userData.armatureFacing as number) + 180) : null;
  const how = shoulder ? 'side' : sits ? 'sit' : 'stand', bodies = new Map<number, Leaner[]>();
  for (let i = 0; i < 24; i++) {
    const a = wrap(back === null ? i * 15 : back + (i - 12) * 15), d = [Math.sin(a * RAD), Math.cos(a * RAD)], l = [d[1], -d[0]]; if (back !== null && Math.abs(wrap(a - back)) > 16) continue; const ends = [[box.min.x, box.min.z], [box.min.x, box.max.z], [box.max.x, box.min.z], [box.max.x, box.max.z]].map(q => (q[0] - c.x) * l[0] + (q[1] - c.z) * l[1]), lo = Math.min(...ends), hi = Math.max(...ends), want = given ? (given[0] - c.x) * l[0] + (given[2] - c.z) * l[1] : 0, u = hi - lo > 0.5 * H && back === null ? clamp(want, lo + 0.17 * H, hi - 0.17 * H) : 0;
    const y0 = base + (sits ? 0.12 : 0.52) * H, mid = face(a, u, y0); if (mid === null) continue; const l1 = face(a, u + 0.1 * H, y0, [0]), l2 = face(a, u - 0.1 * H, y0, [0]), askew = l1 === null || l2 === null ? 0.3 * H : Math.abs(l1 - l2);
    for (const e of (shoulder ? (/left/.test(String(spec.with)) ? [1] : /right/.test(String(spec.with)) ? [-1] : [1, -1]) : [1]) as (1 | -1)[]) {
      const facing = wrap(shoulder ? a + e * 62 : a), seen = Math.abs(wrap(facing - side)), x = c.x + l[0] * u + d[0] * (mid + 0.2 * H), z = c.z + l[1] * u + d[1] * (mid + 0.2 * H), room = w.meets(new THREE.Vector3(x, base + 0.1 * H, z), facing, 0.6 * H, true), blocked = room === Infinity ? 0 : Math.max(0, (sits ? 0.5 : 0.2) * H - room);
      const cost0 = 0.5 * over(seen - 62, 38) + (seen < 14 ? 0.03 : 0) + (from === null || back !== null ? 0 : 0.35 * over(Math.abs(wrap(a - from)) - 20, 50)) + (typeof g.facing === 'number' && back === null ? 0.4 * over(Math.abs(wrap(facing - g.facing)) - 20, 45) : 0) + 0.4 * over(askew, 0.12 * H) + 1.2 * over(blocked, 0.2 * H); if (best && cost0 > best.cost) continue;
      const floor = w.tops(x, z, base + 0.35 * H, base - 0.6)[0]?.y ?? base, k = 1 / scale, f = facing * RAD, way: V3 = shoulder ? [-(d[0] * Math.cos(f) - d[1] * Math.sin(f)), 0, -(d[0] * Math.sin(f) + d[1] * Math.cos(f))] : [0, 0, -1], ways = bodies.get(e) ?? leaners(size, how, { e, way }), lean = leanOn(ways, size.height, how, y => { const q = floor + y * scale; return q > box.max.y - 0.015 ? null : ((n: number | null) => (n === null ? null : n * k))(face(a, u, q)); }); bodies.set(e, ways); if (!lean) continue; const cost = cost0 + 0.5 * lean.cost; if (!best || cost < best.cost) best = { a, u, lean, e, facing, floor, cost };
    }
  }
  if (!best) return null; const { a, u, lean, e, facing, floor } = best, d = [Math.sin(a * RAD), Math.cos(a * RAD)], l = [d[1], -d[0]], out = lean.off * scale, free = g.arms === undefined && g.hold === undefined && g.doing === undefined;
  g.at = [c.x + l[0] * u + d[0] * out, floor, c.z + l[1] * u + d[1] * out]; g.facing = facing; delete g.on; delete g.move;
  if (how === 'sit') { g.pose = 'sit'; g.seat = 0; g.lean = lean.by; if (g.legs === undefined) { g.legs = 'one out'; if (free) g.arms = { left: { to: 'knee' }, right: { to: 'thigh' } }; } }
  else { const s = leaning(how, lean.by, 1, e) as PoseSpec & { tip?: number; knee?: number; hips?: [number, number]; feet?: unknown }; g.pose = 'stand'; g.spine = { bend: 1, ...(plain(g.spine) ? g.spine : {}), ...(how === 'side' ? { side: e * lean.by } : {}) }; g.feat = { ...(plain(g.feat) ? g.feat : {}), carriage: { tip: s.tip, knee: s.knee, hips: s.hips, feet: s.feet } }; if (free) g.arms = { both: { to: 'elbow' } }; delete g.legs; delete g.seat; }
  return [T];
}
