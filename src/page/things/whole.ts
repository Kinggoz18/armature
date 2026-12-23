// A thing is one thing. Parts are put by numbers, and a number is easily wrong: an ash box hangs under its furnace, a shelf ends a hand before the post.
// What touches nothing goes the shortest way until it does; what lies lower than the foot is taken up to the floor. What stands on the floor by
// itself, a bucket beside its broom, is left alone.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { brief, mended } from '../mend.ts';
import type { Maker } from './maker.ts';
import type { V3 } from './mesh.ts';

/** What was laid for one part: where in each tray it begins and ends, and what it was set on. */
export interface Laid { id: string; host: string | null; at: Map<string, [number, number]>; said?: Record<string, unknown> }
/** A part's own triangles, nine numbers each, and a tree to find the nearest of them. */
interface Lump { id: string; free: boolean; P: number[]; box: THREE.Box3; tree(): MeshBVH }

const lump = (m: Maker, l: Laid, L: THREE.Matrix4 | null): Lump => {
  const P: number[] = [], box = new THREE.Box3(), a = new THREE.Vector3(); for (const [k, [from, to]] of l.at) { const t = m.trays.get(k)!; for (let j = from; j < to; j++) { const v = 3 * t.I[j]; a.set(t.P[v], t.P[v + 1], t.P[v + 2]); if (L) a.applyMatrix4(L); P.push(a.x, a.y, a.z); box.expandByPoint(a); } }
  let had: MeshBVH | null = null; return { id: l.id, free: l.host === null, P, box, tree: () => { if (!had) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); had = new MeshBVH(g, { indirect: true }); } return had; } };
};
const hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }, A = new THREE.Vector3(), E = new THREE.Vector3(), ray = new THREE.Ray();
/** Whether a corner of one comes within a hair of the other, or an edge of it runs into the other. */
function reaches(i: Lump, j: Lump, near: number): boolean {
  const room = j.box.clone().expandByScalar(near), all = i.P.length / 9, some: number[] = [], one = new THREE.Box3(); for (let t = 0; t < all; t++) { one.makeEmpty(); for (let c = 0; c < 3; c++) one.expandByPoint(A.fromArray(i.P, 9 * t + 3 * c)); if (one.intersectsBox(room)) some.push(t); } const step = Math.max(1, Math.floor(some.length / 1600));
  for (let k = 0; k < some.length; k += step) for (let c = 0; c < 3; c++) { A.fromArray(i.P, 9 * some[k] + 3 * c); if (room.containsPoint(A) && j.tree().closestPointToPoint(A, hit, 0, near)) return true; E.fromArray(i.P, 9 * some[k] + 3 * ((c + 1) % 3)).sub(A); const len = E.length(); if (len > near) { ray.origin.copy(A); ray.direction.copy(E).divideScalar(len); if (j.tree().raycastFirst(ray, THREE.DoubleSide, 0, len)) return true; } }
  return false;
}
/** Nought is the ground in the numbers of a thing. Where a part of some size has its foot there, what reaches lower is a slip: an arm that goes out of a
 * trunk and down goes up instead, a box under the foot is lifted to it, and a pole that is too long ends in the ground. */
export function grounded(m: Maker, where: string): { go: Map<string, V3>; flip: Set<string>; floor: number | null } {
  const none = { go: new Map<string, V3>(), flip: new Set<string>(), floor: null }, p = new THREE.Vector3(), l = m.laid.filter(x => x.at.size).map(x => { const box = new THREE.Box3(), pts: number[] = []; for (const [k, [a, b]] of x.at) { const t = m.trays.get(k)!; for (let j = a; j < b; j++) { const v = 3 * t.I[j]; pts.push(t.P[v], t.P[v + 1], t.P[v + 2]); box.expandByPoint(p.set(t.P[v], t.P[v + 1], t.P[v + 2])); } } return { ...x, box, pts, big: box.getSize(new THREE.Vector3()).length() }; }); if (l.length < 2) return none;
  const size = l.reduce((b, x) => b.union(x.box), new THREE.Box3()).getSize(new THREE.Vector3()).length(), tol = Math.max(0.006, size * 0.012), most = Math.max(...l.map(x => x.big)), stands = l.filter(x => Math.abs(x.box.min.y) < tol && x.big > most * 0.3), low = l.filter(x => x.box.min.y < -tol); if (!stands.length) return none; if (!low.length) return { ...none, floor: Math.min(...l.map(x => x.box.min.y)) };
  // Legs, a plinth, runners: they stand about the middle of what they carry, and are as they should be.
  const base = stands.reduce((b, x) => b.union(x.box), new THREE.Box3()), feet = new THREE.Box3(), foot = Math.min(...low.map(x => x.box.min.y)) + tol; for (const x of low) for (let i = 0; i < x.pts.length; i += 3) if (x.pts[i + 1] < foot) feet.expandByPoint(p.set(x.pts[i], 0, x.pts[i + 2])); if ((['x', 'z'] as const).every(k => { const mid = (base.min[k] + base.max[k]) / 2, wide = base.max[k] - base.min[k]; return feet.min[k] < mid && feet.max[k] > mid && feet.max[k] - feet.min[k] > Math.min(wide * 0.35, size * 0.2); })) return none;
  // What was put on the underside of something was meant to be under it: the handle of a hammer that was told from its head down. All of it stands on that.
  if (low.every(x => { let y: typeof x | undefined = x; for (let k = 0; k < 6 && y; k++) { if (/\b(bottom|underside)\b/i.test(`${String(y.said?.on ?? '')} ${String(y.said?.face ?? '')}`)) return true; const h: string | null = y.host; y = h === null ? undefined : l.find(z => z.id === h); } return false; })) return { ...none, floor: Math.min(...l.map(x => x.box.min.y)) };
  // What is called a leg carries, though there are only two in a line: a figure stands on them.
  if (low.every(x => /^(legs?|foot|feet|wheels?|castors?|runners?|skids?)$/.test(String(x.said?.part ?? '')) || /(^|-)(legs?|foot|feet|wheels?|runners?|skids?)(-|$)/.test(x.id)) && (['x', 'z'] as const).every(k => { const mid = (base.min[k] + base.max[k]) / 2, room = (base.max[k] - base.min[k]) * 0.12; return feet.min[k] - room < mid && feet.max[k] + room > mid; })) return none;
  const out = { ...none, floor: 0 as number | null }, words: string[] = []; for (const x of low) {
    const path = Array.isArray(x.said?.path) ? (x.said!.path as unknown[]).filter((q): q is number[] => Array.isArray(q) && q.length > 1 && q.every(v => typeof v === 'number')) : null; if (path && path.length > 1) { const drop = path[0][1] - Math.min(...path.map(q => q[1])), wide = Math.max(...path.map(q => Math.hypot(q[0] - path[0][0], (q[2] ?? 0) - (path[0][2] ?? 0)))); if (drop > 0 && wide > drop * 0.08 && x.host !== null) { out.flip.add(x.id); words.push(`"${x.id}" went down from "${x.host}" to ${brief(-x.box.min.y)} m under the ground; it goes up instead`); } continue; }
    if (x.host === null) { out.go.set(x.id, [0, -x.box.min.y, 0]); words.push(`"${x.id}" lay ${brief(-x.box.min.y)} m under the ground that "${stands[0].id}" stands on; it is lifted to it`); }
  }
  if (words.length) mended(`${where}: ${words.slice(0, 3).join('; ')}`); else mended(`${where}: "${low[0].id}" reaches ${brief(-low[0].box.min.y)} m under the ground that "${stands[0].id}" stands on; it ends in it`); return out;
}
/** How far each part that is apart from the rest has to go, by its id; nothing when it is all one. */
export function together(m: Maker, where: string, /** How the whole of it is laid down in the end. */ L: THREE.Matrix4 | null = null, say = true): Map<string, V3> {
  const go = new Map<string, V3>(), laid = m.laid.filter(l => l.at.size), root = laid.map((_, i) => i), top = (x: number): number => { while (root[x] !== x) x = root[x] = root[root[x]]; return x; }, of = new Map(laid.map((l, i) => [l.id, i])); laid.forEach((l, i) => { if (l.host === null) return; const h = of.get(l.host) ?? of.get(l.host.replace(/-\d+$/, '')) ?? 0; if (h !== i) root[top(i)] = top(h); });
  const several = (): boolean => new Set(laid.map((_l, i) => top(i))).size > 1; if (!several()) return go; const back = L ? L.clone().invert() : null, lumps = laid.map(l => lump(m, l, L)), all = lumps.reduce((b, l) => b.union(l.box), new THREE.Box3()), size = all.getSize(new THREE.Vector3()).length(), near = Math.max(0.0025, size * 0.0018), n = lumps.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && top(i) !== top(j) && lumps[i].box.clone().expandByScalar(near).intersectsBox(lumps[j].box) && reaches(lumps[i], lumps[j], near)) root[top(i)] = top(j);
  if (!several()) return go; interface Group { ids: string[]; of: Lump[]; box: THREE.Box3 } const groups = new Map<number, Group>(); lumps.forEach((l, i) => { const r = top(i), g = groups.get(r) ?? groups.set(r, { ids: [], of: [], box: new THREE.Box3() }).get(r)!; g.ids.push(l.id); g.of.push(l); g.box.union(l.box); });
  // What the rest goes to is what stands on the thing's own nought, if something of any size does: the pole of a parasol, the wheels of a pram, however slight beside what
  // they carry. Else it is the lowest of what is large: a tower and not the wheel on it.
  const bulk = (g: Group): number => { const s = g.box.getSize(new THREE.Vector3()); return Math.max(s.x, size * 0.01) * Math.max(s.y, size * 0.01) * Math.max(s.z, size * 0.01); }, most = Math.max(...[...groups.values()].map(bulk)), list = [...groups.values()], even = Math.max(0.006, size * 0.012), long = (g: Group): number => g.box.getSize(new THREE.Vector3()).length(), main = (L ? [] : list.filter(g => Math.abs(g.box.min.y) < even && long(g) > size * 0.12).sort((a, b) => bulk(b) - bulk(a)))[0] ?? list.filter(g => bulk(g) > most * 0.3).sort((a, b) => a.box.min.y - b.box.min.y)[0], floor = main.box.min.y, /* what hangs or holds something up is never laid on the floor */ HANGS = /chain|cord|rope|string|cable|wire|hook|strap|bail|handle|lamp|bulb/, hangs = (g: Group): boolean => g.ids.every(id => HANGS.test(`${id} ${String(laid.find(l => l.id === id)?.said?.part ?? '')}`)), joined: Lump[] = [...main.of], lines: string[] = [];
  /** The shortest way from a group, moved by `off`, to what is joined already. */
  const shortest = (g: Group, off: THREE.Vector3): THREE.Vector3 | null => {
    let d = Infinity, v: THREE.Vector3 | null = null; const pairs = g.of.flatMap(i => joined.map(j => { const b = i.box.clone().translate(off); return { i, j, b, d: Math.hypot(...(['x', 'y', 'z'] as const).map(k => Math.max(0, b.min[k] - j.box.max[k], j.box.min[k] - b.max[k]))) }; })).sort((x, y) => x.d - y.d);
    for (const { i, j, b, d: least } of pairs) { if (least >= d) break; for (const [from, to, s, box] of [[i, j, 1, j.box], [j, i, -1, b]] as const) { const c = from.P.length / 3, step = Math.max(1, Math.floor(c / 2400)); for (let k = 0; k < c; k += step) { A.fromArray(from.P, 3 * k); if (s > 0) A.add(off); if (box.distanceToPoint(A) >= d) continue; if (s < 0) A.sub(off); if (to.tree().closestPointToPoint(A, hit, 0, d) && hit.distance < d) { d = hit.distance; v = hit.point.clone().sub(A).multiplyScalar(s); } } } } return v;
  };
  const left = list.filter(g => g !== main).sort((x, y) => x.box.distanceToPoint(main.box.getCenter(new THREE.Vector3())) - y.box.distanceToPoint(main.box.getCenter(new THREE.Vector3())));
  for (const g of left) {
    const by = new THREE.Vector3(), low = floor - g.box.min.y; if (Math.abs(low) < even) { joined.push(...g.of); continue; } // it stands beside it, by itself
    if (low > even) { // Lower than the foot: up to the floor first, and if it is then inside what stands there, a little out of its front.
      by.y = low; const b = g.box.clone().translate(by), M = main.box; if (M.containsBox(b)) by.z = M.max.z - b.max.z + Math.max(0.012 * size, (b.max.z - b.min.z) * 0.12);
    } else { const v = shortest(g, by); if (!v) continue; const l = v.length(); if (-low < l && !hangs(g)) by.y = low; else by.copy(v).multiplyScalar(l > 1e-9 ? (l + near * 0.4) / l : 1); } // down to the floor, where that is nearer than anything else
    for (const l of g.of) { if (l.free) go.set(l.id, (back ? by.clone().transformDirection(back).multiplyScalar(by.length()) : by).toArray() as V3); joined.push({ ...l, P: l.P.map((x, i) => x + by.getComponent(i % 3)), box: l.box.clone().translate(by) }); } for (const l of joined.slice(-g.of.length)) { let had: MeshBVH | null = null; l.tree = () => { if (!had) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(l.P, 3)); had = new MeshBVH(geo, { indirect: true }); } return had; }; }
    if (by.length() > Math.max(0.012, size * 0.02)) lines.push(`"${g.ids[0]}"${g.ids.length > 1 ? ` and ${g.ids.length - 1} more` : ''} ${low > even ? `lay ${brief(low)} m under what it stands on` : `touched nothing, ${brief(by.length())} m from the rest`}; it is moved by [${by.toArray().map(x => brief(+x.toFixed(3))).join(', ')}]`);
  }
  if (say && lines.length) mended(`${where}: ${lines.slice(0, 3).join('; ')}`); return go;
}

/** Held against what it measures in life, [wide, high, deep] as it stands: off alike in every direction it is brought to that size; off in one, the part that makes it so is named. */
export function measured(m: Maker, where: string, real: unknown, L: THREE.Matrix4 | null): number {
  const R = Array.isArray(real) ? real.filter((x): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0) : []; if (R.length !== 3) { if (real !== undefined) mended(`${where} real: it is [wide, high, deep] in metres, as the whole thing is in life`); return 1; }
  const all = new THREE.Box3(), own = new Map<string, THREE.Box3>(), p = new THREE.Vector3(); for (const t of m.trays.values()) for (let i = 0; i < t.P.length; i += 3) { p.set(t.P[i], t.P[i + 1], t.P[i + 2]); if (L) p.applyMatrix4(L); all.expandByPoint(p); } if (all.isEmpty()) return 1;
  for (const [id, b] of m.bodies) { const q = new THREE.Box3(); for (let i = 0; i < b.P.length; i += 3) { p.set(b.P[i], b.P[i + 1], b.P[i + 2]); if (L) p.applyMatrix4(L); q.expandByPoint(p); } if (!q.isEmpty()) own.set(id, q); }
  // Said in another order, wide, deep and high, it is still the same thing.
  const s = all.getSize(new THREE.Vector3()).toArray(), off = (o: number[]): number => { const r = o.map((k, i) => Math.log(s[i] / R[k])); return Math.max(...r) - Math.min(...r); }, order = [[0, 1, 2], [0, 2, 1], [2, 1, 0]].reduce((a, b) => (off(b) < off(a) - 0.35 ? b : a)), r = order.map((k, i) => s[i] / R[k]), mean = Math.cbrt(r[0] * r[1] * r[2]);
  if (Math.max(...r) / Math.min(...r) < 1.45) { if (mean > 0.87 && mean < 1.15) return 1; mended(`${where}: its parts add up to ${brief(s[0])} by ${brief(s[1])} by ${brief(s[2])} m and it is ${R.map(brief).join(' by ')} in life; the whole of it is made ${mean > 1 ? `${brief(mean)} times smaller` : `${brief(1 / mean)} times larger`}`); return 1 / mean; }
  const mid = [...r].sort((a, b) => a - b)[1], AX = ['wide', 'high', 'deep']; for (const i of [0, 1, 2]) { const k = r[i] / mid; if (k > 0.7 && k < 1.4 && Math.abs(Math.log(r[i])) < 0.35) continue; if (Math.abs(Math.log(r[i])) < 0.35) continue; const want = R[order[i]], l = [...own].map(([id, b]) => ({ id, a: b.min.getComponent(i), b: b.max.getComponent(i) })), far = [...l].sort((x, y) => (y.b - y.a) - (x.b - x.a))[0], out = r[i] > 1 ? (far && far.b - far.a > 1.15 * want ? [`"${far.id}" alone is ${brief(far.b - far.a)}`] : [...l.filter(x => x.b >= all.max.getComponent(i) - 0.03 * s[i]).slice(0, 1), ...l.filter(x => x.a <= all.min.getComponent(i) + 0.03 * s[i]).slice(0, 1)].map(x => `"${x.id}"`)) : far ? [`its largest part, "${far.id}", is ${brief(far.b - far.a)}`] : []; mended(`${where}: it is ${brief(s[i])} m ${AX[i]} and ${brief(want)} in life${out.length ? `: ${r[i] > 1 && !/alone/.test(out[0]) ? `it reaches from ${[...new Set(out)].reverse().join(' to ')}` : out[0]}` : ''}`); }
  return 1;
}

/** What people sit on and stand at has a height that everybody knows: where the part is called so and stands far from it, the whole was written in another measure. Toys and models are as small as they are. */
const KNOWN: [RegExp, RegExp, number, number, number, string][] = [[/chair|stool|bench|sofa|settee|throne|pew/, /(^|-)seat($|-)/, 0.28, 0.9, 0.45, 'a seat'], [/table|desk|workbench|counter/, /(^|-)(table-?top|desk-?top|work-?top|bench-?top|top|slab)($|-)/, 0.3, 1.2, 0.75, 'a table']];
export function inReach(m: Maker, where: string, floor: number): number {
  const name = (/"([^"]*)"/.exec(where)?.[1] ?? '').toLowerCase(); if (/toy|doll|mini|model|tiny|giant|huge|bed-?side|foot/.test(name)) return 1;
  for (const [whole, part, lo, hi, usual, what] of KNOWN) { if (!whole.test(name)) continue; const b = [...m.bodies].find(([id, q]) => part.test(id) && q.P.length)?.[1]; if (!b) continue; let y = -Infinity; for (let i = 1; i < b.P.length; i += 3) if (b.P[i] > y) y = b.P[i]; y -= floor; if (!(y > 0) || (y > lo && y < hi)) return 1;
    // Only what has the shape of one: a worktop laid down by itself, two metres long and as thick as a board, is no low table.
    const all = new THREE.Box3(), p = new THREE.Vector3(); for (const t of m.trays.values()) for (let i = 0; i < t.P.length; i += 3) all.expandByPoint(p.set(t.P[i], t.P[i + 1], t.P[i + 2])); const s = all.getSize(p), wide = Math.max(s.x, s.z), k = usual / y; if (s.y < 0.3 * wide || s.y > 5 * wide || wide * k > 3.2 || wide * k < 0.2) return 1; mended(`${where}: ${what} is about ${usual} m high, and this one is at ${brief(y)}; the whole of it is made ${y > usual ? `${brief(y / usual)} times smaller` : `${brief(usual / y)} times larger`} (real: [wide, high, deep] says what it measures)`); return usual / y; }
  return 1;
}
