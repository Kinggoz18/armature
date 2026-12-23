// Thin things: a panel laid on a surface, and a sheet drawn through sections. Forms are for what is thick and strands for what
// is thin and round; without these two a jacket was a sack with sausages for lapels and eggs for pockets, an ear a flattened
// ball, a skirt a bell, a boat a block.
//   patch   a panel with its own thickness and edge that follows the surface under it: a pocket, a lapel, a yoke, a car door,
//           the leather on a camera, a saddle, a patch of another cloth
//   sheet   a surface through rows of points, with a thickness: a collar, a skirt, a lapel turned back, a curtain, an ear, a
//           sail, a hull, a canopy
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mended } from '../mend.ts';
import { fail, num, size, int, options, points, stamp, geometry, speck, MAX_TRIANGLES } from './check.ts';
import { fbm } from './noise.ts';

type V3 = [number, number, number];
type V2 = [number, number];
const rgb = (where: string, c: unknown): V3 => { try { const k = new THREE.Color(c as THREE.ColorRepresentation); if ([k.r, k.g, k.b].every(Number.isFinite)) return [k.r, k.g, k.b]; } catch { /* below */ } mended(`${where}: ${String(c).slice(0, 30)} is no colour three.js knows (one is 0xaa8855 or '#aa8855'); a middle grey is used`); return [0.4, 0.4, 0.4]; };

/** A mesh, a geometry, or several of either, as one geometry in the scene's own coordinates with a tree over it. */
export function surfaceOf(where: string, target: unknown): { g: THREE.BufferGeometry; bvh: MeshBVH; normal(face: number): THREE.Vector3 } {
  const list = Array.isArray(target) ? target : [target], pos: number[] = [];
  for (const t of list) {
    const one = (t as THREE.Mesh)?.isMesh ? (() => { const m = t as THREE.Mesh; m.updateWorldMatrix(true, false); return m.geometry.clone().applyMatrix4(m.matrixWorld); })() : geometry(where, 'the surface', t), flat = one.index ? one.toNonIndexed() : one, a = flat.getAttribute('position').array;
    for (let i = 0; i < a.length; i++) pos.push(a[i]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const P = g.getAttribute('position');
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  return { g, bvh: new MeshBVH(g, { indirect: true }), normal: f => { A.fromBufferAttribute(P, 3 * f); B.fromBufferAttribute(P, 3 * f + 1); C.fromBufferAttribute(P, 3 * f + 2); return B.sub(A).cross(C.sub(A)).normalize().clone(); } };
}
const inside = (p: V2, poly: V2[]) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
const toEdge = (p: V2, poly: V2[]) => { let d = Infinity; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, ay] = poly[j], [bx, by] = poly[i], l = (bx - ax) ** 2 + (by - ay) ** 2 || 1e-12, t = Math.max(0, Math.min(1, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / l)); d = Math.min(d, Math.hypot(p[0] - ax - t * (bx - ax), p[1] - ay - t * (by - ay))); } return d; };
/** Delaunay triangles over a few hundred points (Bowyer and Watson's way). */
function delaunay(pts: V2[]): number[] {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, R = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 20 + 1e-6, n = pts.length;
  const all = [...pts, [cx - R, cy - R], [cx + R, cy - R], [cx, cy + R]] as V2[]; type T = { a: number; b: number; c: number; x: number; y: number; r: number };
  const tri = (a: number, b: number, c: number): T | null => { const [ax, ay] = all[a], [bx, by] = all[b], [qx, qy] = all[c], d = 2 * (ax * (by - qy) + bx * (qy - ay) + qx * (ay - by)); if (Math.abs(d) < 1e-18) return null; const A = ax * ax + ay * ay, B = bx * bx + by * by, C = qx * qx + qy * qy, x = (A * (by - qy) + B * (qy - ay) + C * (ay - by)) / d, y = (A * (qx - bx) + B * (ax - qx) + C * (bx - ax)) / d; return { a, b, c, x, y, r: (ax - x) ** 2 + (ay - y) ** 2 }; };
  let ts: T[] = [tri(n, n + 1, n + 2)!];
  for (let i = 0; i < n; i++) {
    const [x, y] = all[i], edge = new Map<string, [number, number]>(), keep: T[] = [];
    for (const t of ts) { if ((x - t.x) ** 2 + (y - t.y) ** 2 >= t.r) { keep.push(t); continue; } for (const [p, q] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) { const k = p < q ? `${p},${q}` : `${q},${p}`; if (edge.has(k)) edge.delete(k); else edge.set(k, [p, q]); } }
    ts = keep; for (const [p, q] of edge.values()) { const t = tri(p, q, i); if (t) ts.push(t); }
  }
  return ts.filter(t => t.a < n && t.b < n && t.c < n).flatMap(t => { const [ax, ay] = all[t.a], [bx, by] = all[t.b], [qx, qy] = all[t.c]; return (bx - ax) * (qy - ay) - (by - ay) * (qx - ax) > 0 ? [t.a, t.b, t.c] : [t.a, t.c, t.b]; });
}
export interface PatchOptions { thick?: number; lift?: number; round?: number; rim?: number; color?: THREE.ColorRepresentation; rimColor?: THREE.ColorRepresentation }
export function sheets(seed: number) {
  const patch = (target: unknown, outline: V3[], opts?: PatchOptions): THREE.BufferGeometry => {
    const w = 'geo.patch', o = options<PatchOptions>(w, opts, ['thick', 'lift', 'round', 'rim', 'color', 'rimColor']), raw = points<V3>(w, 'the outline', outline, 3, 3, 200).map(p => new THREE.Vector3(...p)), s = surfaceOf(w, target);
    // The way out of the surface, over the whole panel; the panel's own plane stands across it.
    const near = raw.map(p => s.bvh.closestPointToPoint(p) ?? fail(`${w}: the surface has no triangles`)), N = new THREE.Vector3(); for (const h of near) N.add(s.normal(h.faceIndex)); const turn = new THREE.Vector3(); raw.forEach((p, i) => { const q = raw[(i + 1) % raw.length]; turn.x += (p.y - q.y) * (p.z + q.z); turn.y += (p.z - q.z) * (p.x + q.x); turn.z += (p.x - q.x) * (p.y + q.y); });
    if (turn.lengthSq() < 1e-16) { mended(`${w}: the outline has no area (its corners go in order round the edge); nothing is laid`); return stamp(speck(s.g), 'patch', { corners: raw.length, painted: false }, seed); } turn.normalize(); if (N.lengthSq() < 1e-6) N.copy(turn); else if (turn.dot(N) < 0) turn.negate(); N.normalize().lerp(turn, 0.5).normalize();
    const mid = near.reduce((a, h) => a.add(h.point), new THREE.Vector3()).divideScalar(near.length), X = new THREE.Vector3(1, 0, 0); if (Math.abs(N.x) > 0.8) X.set(0, 0, -1); const Y = new THREE.Vector3().crossVectors(N, X).normalize(); X.crossVectors(Y, N).normalize(); const flat = (p: THREE.Vector3): V2 => { const d = p.clone().sub(mid); return [d.dot(X), d.dot(Y)]; };
    let poly = near.map(h => flat(h.point)); const area = (q: V2[]) => q.reduce((t, a, i) => { const b = q[(i + 1) % q.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0) / 2; if (area(poly) < 0) poly.reverse(); const A = Math.abs(area(poly)); if (A < 1e-10) { mended(`${w}: the outline has no area where it falls on the surface; nothing is laid`); return stamp(speck(s.g), 'patch', { corners: raw.length, painted: false }, seed); }
    const long = Math.sqrt(A), thick = o.thick === undefined ? Math.min(0.02, long * 0.035) : num(w, 'thick', o.thick, 0, 10, 'm'), lift = o.lift === undefined ? 0 : num(w, 'lift', o.lift, -10, 10, 'm'), round = o.round === undefined ? 0.18 : num(w, 'round', o.round, 0, 1), rim = o.rim === undefined ? 0 : num(w, 'rim', o.rim, 0, 10, 'm');
    // Corners cut round, as cloth and pressed metal are.
    if (round > 0 && poly.length < 40) poly = poly.flatMap((p, i) => { const a = poly[(i + poly.length - 1) % poly.length], b = poly[(i + 1) % poly.length], k = round * 0.5, u: V2 = [p[0] + (a[0] - p[0]) * k, p[1] + (a[1] - p[1]) * k], v: V2 = [p[0] + (b[0] - p[0]) * k, p[1] + (b[1] - p[1]) * k]; return [0, 0.25, 0.5, 0.75, 1].map(t => [(1 - t) ** 2 * u[0] + 2 * t * (1 - t) * p[0] + t * t * v[0], (1 - t) ** 2 * u[1] + 2 * t * (1 - t) * p[1] + t * t * v[1]] as V2); });
    const around = poly.reduce((t, a, i) => { const b = poly[(i + 1) % poly.length]; return t + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0), step = Math.max(around / 260, Math.sqrt(A / 420)), edge: V2[] = [];
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) edge.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); });
    // The edge turns over within its own thickness: two rings just inside it, then an even spread.
    const turnIn = Math.min(Math.max(thick, rim * 2), long * 0.12), ring = (d: number) => edge.map((p, i) => { const a = edge[(i + edge.length - 1) % edge.length], b = edge[(i + 1) % edge.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d] as V2; }).filter(p => inside(p, edge) && toEdge(p, edge) > d * 0.75);
    const rings = [0.3, 1, ...(rim > 0 ? [2] : [])].map(k => ring(turnIn * k)), pts: V2[] = [...edge, ...rings.flat()], xs = poly.map(p => p[0]), ys = poly.map(p => p[1]), clear = turnIn * (rim > 0 ? 2 : 1) + step * 0.55;
    for (let y = Math.min(...ys), j = 0; y <= Math.max(...ys); y += step * 0.87, j++) for (let x = Math.min(...xs) + (j % 2) * step * 0.5; x <= Math.max(...xs); x += step) { const p: V2 = [x, y]; if (inside(p, edge) && toEdge(p, edge) > clear) pts.push(p); }
    if (pts.length > 6000) fail(`${w}: the outline is too long and thin for one panel; lay it as two`);
    const tris = delaunay(pts), index: number[] = []; for (let i = 0; i < tris.length; i += 3) { const [a, b, c] = [pts[tris[i]], pts[tris[i + 1]], pts[tris[i + 2]]], m: V2 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]; if (inside(m, edge)) index.push(tris[i], tris[i + 1], tris[i + 2]); }
    // Each point goes down onto the surface along the panel's way in, to the crossing nearest the panel: not onto an arm in front of it.
    const span = Math.max(...near.map(h => Math.abs(h.point.clone().sub(mid).dot(N)))) + long, ray = new THREE.Ray(), on: THREE.Vector3[] = [], out: THREE.Vector3[] = [];
    const depth = (p: V2) => { let t = 0, k = 0; near.forEach((h, i) => { const q = flat(raw[i]), e = 1 / ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + 1e-9); t += e * h.point.clone().sub(mid).dot(N); k += e; }); return t / k; };
    for (const p of pts) {
      const base = mid.clone().addScaledVector(X, p[0]).addScaledVector(Y, p[1]), want = depth(p); ray.origin.copy(base).addScaledVector(N, span * 2); ray.direction.copy(N).negate();
      let best: THREE.Intersection | null = null, off = Infinity; for (const h of s.bvh.raycast(ray, THREE.DoubleSide)) { const n = s.normal(h.faceIndex!); if (n.dot(N) < 0.05) continue; const e = Math.abs(h.point.clone().sub(mid).dot(N) - want); if (e < off) { off = e; best = h; } }
      if (best && off < long) { on.push(best.point.clone()); out.push(s.normal(best.faceIndex!)); } else { const c = s.bvh.closestPointToPoint(base.addScaledVector(N, want))!; on.push(c.point.clone()); out.push(s.normal(c.faceIndex)); }
    }
    // Stiffer than what is under it: small folds are spanned, not copied.
    const near2: Set<number>[] = pts.map(() => new Set()); for (let i = 0; i < index.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { near2[index[i + a]].add(index[i + b]); near2[index[i + b]].add(index[i + a]); }
    for (let r = 0; r < 3; r++) { const was = on.map(p => p.clone()), wn = out.map(p => p.clone()); near2.forEach((q, i) => { if (!q.size) return; const m = new THREE.Vector3(), n = new THREE.Vector3(); for (const k of q) { m.add(was[k]); n.add(wn[k]); } m.divideScalar(q.size); const h = m.sub(was[i]).dot(N); on[i].addScaledVector(N, i < edge.length ? h * 0.25 : h * 0.6); out[i].addScaledVector(n.divideScalar(q.size), 1).normalize(); }); }
    const C = rgb(w, o.color ?? 0xffffff), Cr = rgb(w, o.rimColor ?? o.color ?? 0xffffff), pos: number[] = [], col: number[] = [], uv: number[] = [];
    pts.forEach((p, i) => { const d = i < edge.length ? 0 : toEdge(p, edge), t = Math.min(1, d / Math.max(1e-9, turnIn)), up = thick * Math.sqrt(Math.max(0, 1 - (1 - t) ** 2)), bead = rim > 0 ? rim * Math.max(0, 1 - (Math.abs(d - turnIn) / turnIn) ** 2) : 0, q = on[i].clone().addScaledVector(out[i], lift + (i < edge.length ? thick * 0.12 : up + bead)), c = rim > 0 && d < turnIn * 1.7 ? Cr : C; pos.push(q.x, q.y, q.z); col.push(...c); uv.push(p[0], p[1]); });
    // Down into the surface all round, so nothing shows under the edge.
    const n = edge.length, base = pos.length / 3; for (let i = 0; i < n; i++) { const q = on[i].clone().addScaledVector(out[i], Math.min(0, lift) - Math.max(thick * 0.5, long * 0.004)); pos.push(q.x, q.y, q.z); col.push(...(rim > 0 ? Cr : C)); uv.push(...pts[i]); }
    for (let i = 0; i < n; i++) { const a = i, b = (i + 1) % n; index.push(a, base + a, b, b, base + a, base + b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals();
    const painted = o.color !== undefined; g.userData.painted = painted; return stamp(g, 'patch', { corners: outline.length, thick, painted }, seed);
  };
  interface SheetOptions { thick?: number; closed?: boolean; folds?: { count?: number; depth?: number; from?: number }; steps?: number; color?: THREE.ColorRepresentation }
  const sheet = (rows: V3[][], opts?: SheetOptions): THREE.BufferGeometry => {
    const w = 'geo.sheet', o = options<SheetOptions>(w, opts, ['thick', 'closed', 'folds', 'steps', 'color']); if (!Array.isArray(rows) || rows.length < 2) fail(`${w}: give 2 to 200 rows, each a list of [x, y, z] points across the sheet, from one end of it to the other`);
    // Every row has as many points as the longest: one with fewer is read at more places along it.
    const good = rows.filter(r => Array.isArray(r) && r.length > 1).slice(0, 200); if (good.length < rows.length) mended(`${w}: ${rows.length - good.length} of ${rows.length} rows have fewer than two points and are left out`); if (good.length < 2) fail(`${w}: give 2 to 200 rows of two points or more, across the sheet, from one end of it to the other`);
    const read = good.map((r, i) => points<V3>(w, `row ${i + 1}`, r, 3, 2, 200).map(p => new THREE.Vector3(...p))), n0 = Math.max(...read.map(r => r.length)), uneven = read.some(r => r.length !== n0), R = uneven ? read.map(r => (r.length === n0 ? r : r.length === 2 ? new THREE.LineCurve3(r[0], r[1]) : new THREE.CatmullRomCurve3(r, o.closed === true, 'centripetal')) as THREE.Vector3[] | THREE.Curve<THREE.Vector3>).map(r => (Array.isArray(r) ? r : r.getPoints(o.closed === true ? n0 : n0 - 1).slice(0, n0))) : read; if (uneven) mended(`${w}: the rows have ${[...new Set(read.map(r => r.length))].join(', ')} points, and every row needs the same number, so that point k of one runs on to point k of the next; the shorter ones are read at ${n0}`);
    const closed = o.closed === true && n0 >= 3;
    const all = new THREE.Box3(); for (const r of R) for (const p of r) all.expandByPoint(p); const long = all.getSize(new THREE.Vector3()).length(), thick = o.thick === undefined ? Math.max(0.0005, long * 0.006) : size(w, 'thick', o.thick), steps0 = o.steps === undefined ? 6 : int(w, 'steps', o.steps, 1, 40);
    const f = o.folds ? options<{ count?: number; depth?: number; from?: number }>(`${w} folds`, o.folds, ['count', 'depth', 'from']) : null, count = f ? num(w, 'folds.count', f.count ?? 9, 1, 200) : 0, deep = f ? num(w, 'folds.depth', f.depth ?? long * 0.02, 0, 100, 'm') : 0, from = f ? num(w, 'folds.from', f.from ?? 0.1, 0, 1) : 0;
    const across = R.map(r => new THREE.CatmullRomCurve3(r, closed, 'centripetal')), fine = (steps: number, k: number) => [Math.max(2, Math.round(Math.min(600, Math.max((closed ? n0 : n0 - 1) * steps, Math.ceil(count * 10))) * k)), Math.max(2, Math.round(Math.min(800, (R.length - 1) * Math.max(steps, f ? 8 : steps)) * k))]; let [nu, nv] = fine(steps0, 1); if ((nu + 1) * (nv + 1) * 4 > MAX_TRIANGLES) { [nu, nv] = fine(steps0, Math.sqrt(MAX_TRIANGLES / ((nu + 1) * (nv + 1) * 4)) * 0.98); mended(`${w}: at its steps it has more than ${MAX_TRIANGLES.toLocaleString('en-US')} triangles; it is made with ${nu} by ${nv}`); } const U = closed ? nu : nu + 1;
    const grid: THREE.Vector3[][] = [], cols = Array.from({ length: U }, (_, i) => { const pts = across.map(c => c.getPoint(i / nu)); return pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : new THREE.LineCurve3(pts[0], pts[1]); });
    for (let j = 0; j <= nv; j++) grid.push(cols.map(c => c.getPoint(j / nv)));
    const at = (j: number, i: number) => grid[Math.max(0, Math.min(nv, j))][closed ? (i + U) % U : Math.max(0, Math.min(U - 1, i))], normals = () => grid.map((r, j) => r.map((_, i) => { const n = at(j, i + 1).clone().sub(at(j, i - 1)).cross(at(j + 1, i).clone().sub(at(j - 1, i))); return n.lengthSq() > 1e-20 ? n.normalize() : new THREE.Vector3(0, 0, 1); }));
    if (f && deep > 0) { const N = normals(), wob = fbm(seed + 11, 2); grid.forEach((r, j) => r.forEach((p, i) => { const v = j / nv, u = i / nu, t = Math.max(0, Math.min(1, (v - from) / Math.max(1e-6, 1 - from))), grow = t * t * (3 - 2 * t), a = closed ? u * Math.PI * 2 : 0, drift = closed ? wob(Math.cos(a) * 1.7, v * 0.8, Math.sin(a) * 1.7) : wob(u * 5, v * 0.8, 3); p.addScaledVector(N[j][i], deep * grow * Math.sin(u * count * Math.PI * 2 + drift * 2.6) * (0.75 + 0.5 * drift)); })); }
    const N = normals(), pos: number[] = [], uv: number[] = [], index: number[] = [], half = thick / 2, V = nv + 1; let du = 0;
    for (const s of [1, -1]) for (let j = 0; j < V; j++) { du = 0; for (let i = 0; i < U; i++) { const p = grid[j][i], q = p.clone().addScaledVector(N[j][i], half * s); if (i) du += p.distanceTo(grid[j][i - 1]); pos.push(q.x, q.y, q.z); uv.push(du, j ? grid[j][i].distanceTo(grid[0][i]) : 0); } }
    const id = (s: number, j: number, i: number) => s * V * U + j * U + (closed ? i % U : i), last = closed ? U : U - 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < last; i++) { const [a, b, c, d] = [id(0, j, i), id(0, j, i + 1), id(0, j + 1, i), id(0, j + 1, i + 1)], [e, g, h, k] = [id(1, j, i), id(1, j, i + 1), id(1, j + 1, i), id(1, j + 1, i + 1)]; index.push(a, b, c, b, d, c, e, h, g, g, h, k); }
    // Its edges are closed by a strip a little proud of both faces, so a hem or a rim reads as folded over and not cut with a knife.
    const strip = (line: { j: number; i: number; out: THREE.Vector3 }[], loop: boolean) => { const b = pos.length / 3; for (const { j, i, out } of line) { const p = grid[j][i], n = N[j][i]; for (const [k, m] of [[1, 0], [0.75, 0.55], [0, 0.8], [-0.75, 0.55], [-1, 0]]) { const q = p.clone().addScaledVector(n, half * k).addScaledVector(out, half * m); pos.push(q.x, q.y, q.z); uv.push(k * half, i / nu); } } const m = line.length; for (let a = 0; a < (loop ? m : m - 1); a++) for (let k = 0; k < 4; k++) { const p = b + a * 5 + k, q = b + ((a + 1) % m) * 5 + k; index.push(p, q, p + 1, p + 1, q, q + 1); } };
    const dir = (j: number, i: number, dj: number, di: number) => at(j, i).clone().sub(at(j - dj, i - di)).normalize(), ends = [0, nv].map(j => Array.from({ length: U }, (_, i) => ({ j, i, out: dir(j, i, j ? 1 : -1, 0) })));
    strip(ends[0].reverse(), closed); strip(ends[1], closed); if (!closed) { strip(Array.from({ length: V }, (_, j) => ({ j, i: 0, out: dir(j, 0, 0, -1) })), false); strip(Array.from({ length: V }, (_, j) => ({ j: nv - j, i: U - 1, out: dir(nv - j, U - 1, 0, 1) })), false); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
    const painted = o.color !== undefined; if (painted) { const c = rgb(w, o.color); g.setAttribute('color', new THREE.Float32BufferAttribute(Float32Array.from({ length: pos.length }, (_, i) => c[i % 3]), 3)); } g.userData.painted = painted;
    return stamp(g, 'sheet', { rows: R.length, thick, closed, painted }, seed);
  };
  /** Where a line of sight from `eye` through `to` first meets a surface: null when it misses. For pic.lay. */
  const kept = new WeakMap<object, ReturnType<typeof surfaceOf>>();
  const seen = (target: unknown, eye: V3, to: V3): V3 | null => {
    const key = (Array.isArray(target) ? target[0] : target) as object, had = key && typeof key === 'object' ? kept.get(key) : undefined, s = had ?? surfaceOf('geo.seen', target); if (!had && key && typeof key === 'object' && !Array.isArray(target)) kept.set(key, s);
    const o = new THREE.Vector3(...eye), hit = s.bvh.raycastFirst(new THREE.Ray(o, new THREE.Vector3(...to).sub(o).normalize()), THREE.DoubleSide); return hit ? hit.point.toArray() as V3 : null;
  };
  return { patch, sheet, seen };
}
