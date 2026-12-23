// A hole in what lies level: the floor of a room, a lawn, a yard, where a pool or a canal is let into it. Every triangle that crosses the edge of the
// hole is cut along it and keeps its colours and its pattern, so that nothing is laid over anything and one can look down into it.
import * as THREE from 'three';
import type { V2 } from './bench.ts';

const twice = (p: V2[]): number => p.reduce((s, a, i) => { const c = p[(i + 1) % p.length]; return s + a[0] * c[1] - c[0] * a[1]; }, 0);
/** An outline as pieces without a dent, all running the same way round. */
function pieces(line: V2[]): V2[][] {
  const L = twice(line) < 0 ? [...line].reverse() : line, full = L.every((a, i) => { const c = L[(i + 1) % L.length], d = L[(i + 2) % L.length]; return (c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0]) > -1e-9; });
  return full ? [L] : THREE.ShapeUtils.triangulateShape(L.map(p => new THREE.Vector2(...p)), []).map(t => { const q = t.map(i => L[i]); return twice(q) < 0 ? q.reverse() : q; });
}
/** A corner of a cut triangle: where it is, and how much of each of the three corners is in it. */
interface Corner { x: number; z: number; w: [number, number, number] }
const size = (p: Corner[]): number => Math.abs(p.reduce((s, a, i) => { const c = p[(i + 1) % p.length]; return s + a.x * c.z - c.x * a.z; }, 0)) / 2;
/** A shape on either side of the line from p to q. */
function split(poly: Corner[], p: V2, q: V2): { out: Corner[]; within: Corner[] } {
  const side = (c: Corner): number => (q[0] - p[0]) * (c.z - p[1]) - (q[1] - p[1]) * (c.x - p[0]), out: Corner[] = [], within: Corner[] = [];
  poly.forEach((a, i) => { const c = poly[(i + 1) % poly.length], A = side(a), C = side(c); (A > 0 ? within : out).push(a); if (A > 0 !== C > 0) { const t = A / (A - C), m: Corner = { x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t, w: [0, 1, 2].map(k => a.w[k] + (c.w[k] - a.w[k]) * t) as [number, number, number] }; out.push(m); within.push(m); } }); return { out, within };
}

/** Takes out of a mesh what lies inside an outline (x and z in the scene) and between two heights. Gives back whether there was anything. */
export function cutOut(mesh: THREE.Mesh, line: V2[], lo: number, hi: number): boolean {
  const g = mesh.geometry as THREE.BufferGeometry & { disposeBoundsTree?: () => void; boundsTree?: unknown }, P = g.getAttribute('position'); if (!P || line.length < 3 || (mesh as THREE.InstancedMesh).isInstancedMesh) return false; mesh.updateWorldMatrix(true, false);
  const box = new THREE.Box3().setFromBufferAttribute(P as THREE.BufferAttribute).applyMatrix4(mesh.matrixWorld), xs = line.map(p => p[0]), zs = line.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); if (box.max.x < x0 || box.min.x > x1 || box.max.z < z0 || box.min.z > z1 || box.max.y < lo || box.min.y > hi) return false;
  const I = g.index, n = I ? I.count : P.count, v = new THREE.Vector3(), W = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) v.fromBufferAttribute(P as THREE.BufferAttribute, i).applyMatrix4(mesh.matrixWorld).toArray(W, 3 * i);
  const cells = pieces(line), kept: number[] = [], fresh: { of: [number, number, number]; list: Corner[][] }[] = [];
  for (let t = 0; t + 2 < n; t += 3) {
    const of = [0, 1, 2].map(k => (I ? I.getX(t + k) : t + k)) as [number, number, number], X = of.map(i => W[3 * i]), Y = of.map(i => W[3 * i + 1]), Z = of.map(i => W[3 * i + 2]);
    if (Math.min(...Y) < lo || Math.max(...Y) > hi || Math.max(...X) < x0 || Math.min(...X) > x1 || Math.max(...Z) < z0 || Math.min(...Z) > z1) { kept.push(...of); continue; }
    let list: Corner[][] = [[0, 1, 2].map(k => ({ x: X[k], z: Z[k], w: [+(k === 0), +(k === 1), +(k === 2)] as [number, number, number] }))], met = false;
    for (const cell of cells) { const next: Corner[][] = []; for (const poly of list) { const outs: Corner[][] = []; let rest = poly; for (let e = 0; e < cell.length && rest.length > 2; e++) { const q = split(rest, cell[e], cell[(e + 1) % cell.length]); if (q.out.length > 2 && size(q.out) > 1e-9) outs.push(q.out); rest = q.within; } if (rest.length > 2 && size(rest) > 1e-9) { met = true; next.push(...outs); } else next.push(poly); } list = next; }
    if (met) fresh.push({ of, list }); else kept.push(...of);
  }
  if (!fresh.length) return false; const more = fresh.reduce((s, f) => s + f.list.reduce((k, p) => k + p.length, 0), 0), old = P.count;
  for (const name of Object.keys(g.attributes)) { const a = g.getAttribute(name) as THREE.BufferAttribute, k = a.itemSize, Kind = (a.array.constructor as new (n: number) => THREE.TypedArray), out = new THREE.BufferAttribute(new Kind((old + more) * k), k, a.normalized); for (let i = 0; i < old; i++) for (let c = 0; c < k; c++) out.setComponent(i, c, a.getComponent(i, c)); let at = old; for (const f of fresh) for (const p of f.list) for (const q of p) { for (let c = 0; c < k; c++) out.setComponent(at, c, q.w[0] * a.getComponent(f.of[0], c) + q.w[1] * a.getComponent(f.of[1], c) + q.w[2] * a.getComponent(f.of[2], c)); at++; } out.version = (a.version ?? 0) + 1; g.setAttribute(name, out); }
  let at = old; for (const f of fresh) for (const p of f.list) { for (let i = 1; i + 1 < p.length; i++) kept.push(at, at + i, at + i + 1); at += p.length; }
  g.clearGroups(); g.disposeBoundsTree?.(); g.boundsTree = undefined; g.setIndex(kept); g.dispose(); g.computeBoundingBox(); g.computeBoundingSphere(); return true;
}
