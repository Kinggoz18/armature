// Bones for a mesh that came without any: which points of its skin go with which bone, found from where the bones lie in it, and how far a pose draws that skin out.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export type V3 = [number, number, number];
export interface BoneSpec { at: V3; parent?: string; /** Where it ends, for the last one of a limb. */ to?: V3 }
export interface Segment { name: string; a: THREE.Vector3; b: THREE.Vector3; kids: THREE.Vector3[] }

/** The line each bone lies on: from its joint to the next one's, or on by half the one before it where nothing follows. */
export function segments(bones: Record<string, BoneSpec>): Segment[] {
  return Object.entries(bones).map(([name, s]) => { const a = new THREE.Vector3(...s.at), kids = Object.values(bones).filter(k => k.parent === name).map(k => new THREE.Vector3(...k.at)); let b = s.to ? new THREE.Vector3(...s.to) : kids.length ? kids.reduce((m, k) => m.add(k), new THREE.Vector3()).divideScalar(kids.length) : null; if (!b) { const p = s.parent ? bones[s.parent] : undefined; b = p ? a.clone().add(a.clone().sub(new THREE.Vector3(...p.at)).multiplyScalar(0.5)) : a.clone().add(new THREE.Vector3(0, 1e-3, 0)); } return { name, a, b, kids }; });
}
/** The point of a bone that is nearest to another, put into `out`; how far apart they are. */
const nearOn = (p: THREE.Vector3, s: Segment, out: THREE.Vector3): number => { const x = s.b.x - s.a.x, y = s.b.y - s.a.y, z = s.b.z - s.a.z, l = x * x + y * y + z * z, t = l > 0 ? Math.min(1, Math.max(0, ((p.x - s.a.x) * x + (p.y - s.a.y) * y + (p.z - s.a.z) * z) / l)) : 0; return out.set(s.a.x + t * x, s.a.y + t * y, s.a.z + t * z).distanceTo(p); };
/** One point for all that lie in the same place, so that a seam is no edge. */
export function welded(P: ArrayLike<number>, size: number): { of: Uint32Array; count: number } { const q = Math.max(1e-7, size * 1e-5), seen = new Map<string, number>(), of = new Uint32Array(P.length / 3); for (let i = 0; i < of.length; i++) { const k = `${Math.round(P[3 * i] / q)},${Math.round(P[3 * i + 1] / q)},${Math.round(P[3 * i + 2] / q)}`; let n = seen.get(k); if (n === undefined) seen.set(k, (n = seen.size)); of[i] = n; } return { of, count: seen.size }; }

export interface Skinned { index: Uint16Array; weight: Float32Array }
/** Each point goes first with the bone that lies nearest to it inside the same flesh: an arm beside a body has the air between them, and is not taken for it. Then it is shared out along the skin, as far as a joint is wide. Small loose pieces, buttons and buckles, go whole. */
export function weigh(geometry: THREE.BufferGeometry, segs: Segment[], only: number[] | null = null, soft = 0.035): Skinned {
  const P = geometry.getAttribute('position'), flat = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { flat[3 * i] = P.getX(i); flat[3 * i + 1] = P.getY(i); flat[3 * i + 2] = P.getZ(i); }
  const box = new THREE.Box3().setFromArray(flat), size = box.getSize(new THREE.Vector3()).length() || 1, all = new THREE.Box3().setFromPoints(segs.flatMap(s => [s.a, s.b])).getSize(new THREE.Vector3()).length() || size, W = welded(flat, size), n = W.count, may = only?.length ? only : segs.map((_s, i) => i);
  const I = geometry.index, tri = (I ? I.count : P.count) / 3, at = (k: number): number => W.of[I ? I.getX(k) : k], next: number[][] = Array.from({ length: n }, () => []), pts = new Float32Array(3 * n); for (let i = 0; i < P.count; i++) pts.set(flat.subarray(3 * i, 3 * i + 3), 3 * W.of[i]); let edge = 0, edges = 0;
  const join = (a: number, b: number): void => { if (a === b || next[a].includes(b)) return; next[a].push(b); next[b].push(a); edge += Math.hypot(pts[3 * a] - pts[3 * b], pts[3 * a + 1] - pts[3 * b + 1], pts[3 * a + 2] - pts[3 * b + 2]); edges++; }; for (let t = 0; t < tri; t++) { const a = at(3 * t), b = at(3 * t + 1), c = at(3 * t + 2); join(a, b); join(b, c); join(c, a); }
  const label = new Int32Array(n), p = new THREE.Vector3(), q = new THREE.Vector3(), ray = new THREE.Ray();
  // Which way is in, at each point: a line along the face it lies on would meet that face.
  const into = new Float32Array(3 * n); { const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let t = 0; t < tri; t++) { const k = [at(3 * t), at(3 * t + 1), at(3 * t + 2)]; a.fromArray(pts, 3 * k[0]); b.fromArray(pts, 3 * k[1]).sub(a); c.fromArray(pts, 3 * k[2]).sub(a); b.cross(c); for (const e of k) { into[3 * e] -= b.x; into[3 * e + 1] -= b.y; into[3 * e + 2] -= b.z; } } }
  if (may.length === 1) label.fill(may[0]); else {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pts.slice(), 3)); const idx = new Uint32Array(3 * tri); for (let k = 0; k < idx.length; k++) idx[k] = at(k); g.setIndex(new THREE.BufferAttribute(idx, 1)); const bvh = new MeshBVH(g), mids = segs.map(s => s.a.clone().add(s.b).multiplyScalar(0.5));
    for (let i = 0; i < n; i++) { p.fromArray(pts, 3 * i); const near = may.map(s => ({ s, d: nearOn(p, segs[s], q) })).sort((a, b) => a.d - b.d).slice(0, 5); let best = near[0].s, least = Infinity; for (const { s, d } of near) { if (d >= least) break; nearOn(p, segs[s], q); q.lerp(mids[s], 0.08); ray.origin.fromArray(into, 3 * i).normalize().multiplyScalar(2e-3 * size).add(p); ray.direction.copy(q).sub(ray.origin).normalize(); const hit = bvh.raycastFirst(ray, THREE.DoubleSide), through = !!hit && hit.distance < 0.9 * d, k = through ? 2.6 * d + 0.02 * all : d; if (k < least) { least = k; best = s; } } label[i] = best; }
  }
  // Pieces that hang together, and islands of one bone's skin in another's.
  const comp = new Int32Array(n).fill(-1), walk = (start: number, same: (a: number, b: number) => boolean, mark: Int32Array, id: number): number[] => { const l = [start]; mark[start] = id; for (let k = 0; k < l.length; k++) for (const m of next[l[k]]) if (mark[m] < 0 && same(l[k], m)) { mark[m] = id; l.push(m); } return l; };
  for (let i = 0, id = 0; i < n; i++) if (comp[i] < 0) { const l = walk(i, () => true, comp, id++), b = new THREE.Box3(); for (const k of l) b.expandByPoint(p.fromArray(pts, 3 * k)); if (l.length < n && b.getSize(q).length() < 0.14 * all) { const votes = new Map<number, number>(); for (const k of l) votes.set(label[k], (votes.get(label[k]) ?? 0) + 1); const top = [...votes].sort((x, y) => y[1] - x[1])[0][0]; for (const k of l) label[k] = top; } }
  { const mark = new Int32Array(n).fill(-1), groups: number[][] = []; for (let i = 0; i < n; i++) if (mark[i] < 0) groups.push(walk(i, (a, b) => label[a] === label[b], mark, groups.length)); const most = new Map<number, number>(); for (const g of groups) most.set(label[g[0]], Math.max(most.get(label[g[0]]) ?? 0, g.length)); for (const g of groups.sort((a, b) => a.length - b.length)) { const own = label[g[0]]; if (g.length > 0.12 * most.get(own)!) continue; const votes = new Map<number, number>(); for (const k of g) for (const m of next[k]) if (label[m] !== own) votes.set(label[m], (votes.get(label[m]) ?? 0) + 1); const top = [...votes].sort((x, y) => y[1] - x[1])[0]; if (top) for (const k of g) label[k] = top[0]; } }
  // Shared out along the skin.
  const B = segs.length; let w = new Float32Array(n * B), w2 = new Float32Array(n * B); for (let i = 0; i < n; i++) w[i * B + label[i]] = 1; const long = edges ? edge / edges : size, rounds = Math.min(90, Math.max(2, Math.round((soft * all / long) ** 2)));
  if (may.length > 1) for (let r = 0; r < rounds; r++) { for (let i = 0; i < n; i++) { const l = next[i], k = l.length; for (let b = 0; b < B; b++) { let s = 0; for (let j = 0; j < k; j++) s += w[l[j] * B + b]; w2[i * B + b] = k ? 0.5 * w[i * B + b] + 0.5 * s / k : w[i * B + b]; } } [w, w2] = [w2, w]; }
  const index = new Uint16Array(4 * P.count), weight = new Float32Array(4 * P.count), four = new Map<number, [number, number][]>(); for (let i = 0; i < P.count; i++) { const v = W.of[i]; let l = four.get(v); if (!l) { l = []; for (let b = 0; b < B; b++) if (w[v * B + b] > 0.004) l.push([b, w[v * B + b]]); l.sort((x, y) => y[1] - x[1]); l = l.slice(0, 4); const s = l.reduce((a, x) => a + x[1], 0) || 1; l = l.map(([b, x]) => [b, x / s]); four.set(v, l); } l.forEach(([b, x], k) => { index[4 * i + k] = b; weight[4 * i + k] = x; }); }
  return { index, weight };
}

/** The joints of somebody who stands upright with the arms out or down, read off the shape: widths across it at their heights, and where the hands and feet end. */
export function personJoints(points: Float32Array): Record<string, V3> {
  const box = new THREE.Box3().setFromArray(points), H = box.max.y - box.min.y, y0 = box.min.y, slab = (lo: number, hi: number, keep: (x: number) => boolean = () => true): THREE.Box3 => { const b = new THREE.Box3(), p = new THREE.Vector3(); for (let i = 0; i < points.length; i += 3) { const k = (points[i + 1] - y0) / H; if (k >= lo && k <= hi && keep(points[i])) b.expandByPoint(p.fromArray(points, i)); } return b; }, mid = (b: THREE.Box3): THREE.Vector3 => b.getCenter(new THREE.Vector3());
  // The middle of them is that of the head and not of their box: one arm may reach further.
  const head = mid(slab(0.9, 1)), cx = head.x, neck = slab(0.8, 0.88, x => Math.abs(x - cx) < 0.09 * H), torso = slab(0.58, 0.7, x => Math.abs(x - cx) < 0.11 * H), cz = mid(torso).z, at = (x: number, k: number, z: number): V3 => [x, y0 + k * H, z], out: Record<string, V3> = { hips: at(cx, 0.53, cz), spine: at(cx, 0.6, cz), chest: at(cx, 0.7, cz), neck: at(cx, 0.845, mid(neck).z), head: at(cx, 0.885, head.z), 'head-top': at(cx, 1, head.z) };
  for (const [side, s] of [['left', 1], ['right', -1]] as const) {
    // How far out the leg reaches at the height of the thigh: what lies beyond the first gap, or beyond a leg's usual breadth, is the arm.
    const across: number[] = []; for (let i = 0; i < points.length; i += 3) { const k = (points[i + 1] - y0) / H, x = s * (points[i] - cx); if (k > 0.38 && k < 0.47 && x > 0) across.push(x); } across.sort((p, q) => p - q); let leg = 0; for (const x of across) { if (leg > 0.05 * H && x - leg > 0.02 * H) break; leg = x; } leg = Math.min(leg, 0.14 * H) + 0.01 * H;
    const shoulder = new THREE.Vector3(cx + s * 0.105 * H, y0 + 0.815 * H, cz); let tip = shoulder.clone(), far = 0; const p = new THREE.Vector3(); for (let i = 0; i < points.length; i += 3) { p.fromArray(points, i); if (s * (p.x - cx) < leg || p.y < y0 + 0.3 * H || p.y > y0 + 1.02 * H) continue; const d = p.distanceTo(shoulder); if (d > far && d < 0.55 * H) { far = d; tip = p.clone(); } }
    const wrist = shoulder.clone().lerp(tip, 0.76), elbow = shoulder.clone().lerp(tip, 0.42); Object.assign(out, { [`${side}-collar`]: at(cx + s * 0.02 * H, 0.81, cz), [`${side}-shoulder`]: shoulder.toArray(), [`${side}-elbow`]: elbow.toArray(), [`${side}-wrist`]: wrist.toArray(), [`${side}-fingers`]: tip.toArray() });
    const foot = slab(0, 0.045, x => s * (x - cx) > 0), ankle = slab(0.05, 0.1, x => s * (x - cx) > 0), knee = slab(0.25, 0.31, x => s * (x - cx) > 0 && s * (x - cx) < 0.18 * H), a = ankle.isEmpty() ? new THREE.Vector3(cx + s * 0.05 * H, 0, cz) : mid(ankle), k = knee.isEmpty() ? a : mid(knee);
    Object.assign(out, { [`${side}-hip`]: at(cx + s * 0.052 * H, 0.5, cz), [`${side}-knee`]: at(k.x, 0.28, k.z), [`${side}-ankle`]: at(a.x, 0.045, a.z), [`${side}-toes`]: at(foot.isEmpty() ? a.x : mid(foot).x, 0.01, foot.isEmpty() ? a.z + 0.08 * H : foot.max.z) });
  }
  return out;
}
/** Those joints as bones. */
export function personBones(j: Record<string, V3>): Record<string, BoneSpec> {
  const b: Record<string, BoneSpec> = { hips: { at: j.hips, to: j.spine }, spine: { at: j.spine, parent: 'hips', to: j.chest }, chest: { at: j.chest, parent: 'spine', to: j.neck }, neck: { at: j.neck, parent: 'chest', to: j.head }, head: { at: j.head, parent: 'neck', to: j['head-top'] } };
  for (const s of ['left', 'right']) Object.assign(b, { [`${s}-shoulder`]: { at: j[`${s}-collar`], parent: 'chest', to: j[`${s}-shoulder`] }, [`${s}-arm`]: { at: j[`${s}-shoulder`], parent: `${s}-shoulder`, to: j[`${s}-elbow`] }, [`${s}-forearm`]: { at: j[`${s}-elbow`], parent: `${s}-arm`, to: j[`${s}-wrist`] }, [`${s}-hand`]: { at: j[`${s}-wrist`], parent: `${s}-forearm`, to: j[`${s}-fingers`] }, [`${s}-leg`]: { at: j[`${s}-hip`], parent: 'hips', to: j[`${s}-knee`] }, [`${s}-shin`]: { at: j[`${s}-knee`], parent: `${s}-leg`, to: j[`${s}-ankle`] }, [`${s}-foot`]: { at: j[`${s}-ankle`], parent: `${s}-shin`, to: j[`${s}-toes`] } });
  return b;
}
