// Cloth that lies on something: a quilt on a sleeper, a sheet over a chair, a tarpaulin on a boat, a towel over a rail. What was made is a flat piece with whatever
// is on it, patches, stripes, a hem; it is bent, every corner of it, over what is under it: it touches what stands highest, spans what lies between, and falls at the edges.
import * as THREE from 'three';

/** How high what is under a cloth is, over a grid in the cloth's own plane. */
interface Under { h: Float32Array; nx: number; nz: number; dx: number; dz: number; w: number; l: number }
const airy = (m: THREE.Mesh): boolean => { const q = [m.material].flat()[0] as THREE.Material | undefined; return !!m.userData.armatureAir || !m.visible || (!!q?.transparent && (q.opacity ?? 1) < 0.3); };

/** The highest there is in each cell, from the triangles themselves: `to` takes the scene into the plane of the cloth, its middle at nothing, x across it and z along it. */
function under(over: THREE.Object3D[], to: THREE.Matrix4, w: number, l: number, floor: number, not: (m: THREE.Object3D) => boolean): Under {
  const cell = Math.max(0.008, Math.min(0.03, Math.max(w, l) / 72)), nx = Math.max(8, Math.ceil(w / cell)) + 1, nz = Math.max(8, Math.ceil(l / cell)) + 1, dx = w / (nx - 1), dz = l / (nz - 1), h = new Float32Array(nx * nz).fill(floor), M = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const o of over) o.traverse(q => {
    const m = q as THREE.Mesh, P = m.isMesh ? m.geometry.getAttribute('position') : null; if (!P || airy(m) || not(m) || (m as THREE.InstancedMesh).isInstancedMesh) return; m.updateWorldMatrix(true, false); M.copy(to).multiply(m.matrixWorld); const I = m.geometry.index, n = (I ? I.count : P.count) / 3;
    for (let t = 0; t < n; t++) {
      const g = (j: number): number => (I ? I.getX(3 * t + j) : 3 * t + j); a.fromBufferAttribute(P, g(0)).applyMatrix4(M); b.fromBufferAttribute(P, g(1)).applyMatrix4(M); c.fromBufferAttribute(P, g(2)).applyMatrix4(M);
      const i0 = Math.max(0, Math.ceil((Math.min(a.x, b.x, c.x) + w / 2) / dx - 1e-6)), i1 = Math.min(nx - 1, Math.floor((Math.max(a.x, b.x, c.x) + w / 2) / dx + 1e-6)), k0 = Math.max(0, Math.ceil((Math.min(a.z, b.z, c.z) + l / 2) / dz - 1e-6)), k1 = Math.min(nz - 1, Math.floor((Math.max(a.z, b.z, c.z) + l / 2) / dz + 1e-6)); if (i0 > i1 || k0 > k1) continue;
      const D = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z); if (Math.abs(D) < 1e-12) continue;
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) { const x = i * dx - w / 2 - a.x, z = k * dz - l / 2 - a.z, u = (x * (c.z - a.z) - (c.x - a.x) * z) / D, v = ((b.x - a.x) * z - x * (b.z - a.z)) / D; if (u < -1e-4 || v < -1e-4 || u + v > 1.0002) continue; const y = a.y + u * (b.y - a.y) + v * (c.y - a.y), j = k * nx + i; if (y > h[j]) h[j] = y; }
    }
  }); return { h, nx, nz, dx, dz, w, l };
}
/** As cloth lies on it: over every point, spanning what is between, no steeper at an edge than it hangs. `soft` is how readily it goes into a hollow. */
function lies(U: Under, gap: number, soft: number, floor: number): void {
  const { h, nx, nz, dx, dz } = U, base = h.map(y => y + gap), steep = 2.4, at = (i: number, k: number): number => k * nx + i;
  for (let pass = 0; pass < 2; pass++) { for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const j = at(i, k); if (i) base[j] = Math.max(base[j], base[j - 1] - steep * dx); if (k) base[j] = Math.max(base[j], base[j - nx] - steep * dz); } for (let k = nz - 1; k >= 0; k--) for (let i = nx - 1; i >= 0; i--) { const j = at(i, k); if (i < nx - 1) base[j] = Math.max(base[j], base[j + 1] - steep * dx); if (k < nz - 1) base[j] = Math.max(base[j], base[j + nx] - steep * dz); } }
  let now = Float32Array.from(base); const rounds = Math.round(18 + 60 * (1 - soft));
  for (let r = 0; r < rounds; r++) { const next = Float32Array.from(now); for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const j = at(i, k), l = now[at(Math.max(0, i - 1), k)], q = now[at(Math.min(nx - 1, i + 1), k)], u = now[at(i, Math.max(0, k - 1))], v = now[at(i, Math.min(nz - 1, k + 1))]; next[j] = Math.max(base[j], ((l + q + u + v) / 4) * 0.94 + now[j] * 0.06 - 0.00035 * soft); } now = next; }
  for (let j = 0; j < h.length; j++) h[j] = Math.max(floor + gap, now[j]);
}
const read = (U: Under, x: number, z: number): number => { const i = Math.max(0, Math.min(U.nx - 1.001, (x + U.w / 2) / U.dx)), k = Math.max(0, Math.min(U.nz - 1.001, (z + U.l / 2) / U.dz)), i0 = Math.floor(i), k0 = Math.floor(k), u = i - i0, v = k - k0, j = k0 * U.nx + i0; return (U.h[j] * (1 - u) + U.h[j + 1] * u) * (1 - v) + (U.h[j + U.nx] * (1 - u) + U.h[j + U.nx + 1] * u) * v; };

/** Triangles no longer than `most`, each cut across its longest side, with all that their corners carry. */
function finer(g0: THREE.BufferGeometry, most: number, cap = 60000): THREE.BufferGeometry {
  const g = g0.index ? g0.toNonIndexed() : g0.clone(), names = Object.keys(g.attributes).filter(n => ['position', 'normal', 'uv', 'color'].includes(n)), size = names.map(n => g.getAttribute(n).itemSize), wide = size.reduce((a, b) => a + b, 0), P = names.indexOf('position'), off = size.slice(0, P).reduce((a, b) => a + b, 0), n = g.getAttribute('position').count;
  const corner = (i: number): number[] => names.flatMap((q, j) => Array.from({ length: size[j] }, (_, c) => g.getAttribute(q).getComponent(i, c))); let todo: number[][][] = []; for (let i = 0; i + 2 < n; i += 3) todo.push([corner(i), corner(i + 1), corner(i + 2)]); const done: number[][][] = [];
  const far = (a: number[], b: number[]): number => Math.hypot(a[off] - b[off], a[off + 1] - b[off + 1], a[off + 2] - b[off + 2]); while (todo.length && done.length + todo.length < cap) { const next: number[][][] = []; for (const [a, b, c] of todo) { const d = [far(a, b), far(b, c), far(c, a)], k = d.indexOf(Math.max(...d)); if (d[k] <= most) { done.push([a, b, c]); continue; } const [p, q, r] = k === 0 ? [a, b, c] : k === 1 ? [b, c, a] : [c, a, b], m = p.map((x, i) => (x + q[i]) / 2); next.push([p, m, r], [m, q, r]); } todo = next; } done.push(...todo);
  const out = new THREE.BufferGeometry(); let at = 0; names.forEach((q, j) => { const A = new Float32Array(done.length * 3 * size[j]); let k = 0; for (const t of done) for (const v of t) for (let c = 0; c < size[j]; c++) A[k++] = v[at + c]; out.setAttribute(q, new THREE.BufferAttribute(A, size[j])); at += size[j]; }); void wide; return out;
}
/** Whether something is cloth, or as thin as cloth: what one lays over another. */
export function isCloth(o: THREE.Object3D, size: [number, number, number]): boolean {
  const [a, b, c] = [...size].sort((x, y) => y - x); if (a < 0.12 || b < 0.1 || c > 0.16 * b) return false; return /quilt|blanket|duvet|eiderdown|cloth|sheet|towel|shawl|throw|rug\b|cover|tarp|canvas|net\b|flag|veil|scarf|cape|cloak|robe|coat|skin|hide\b|pelt|fabric|linen|napkin|curtain|banner|sail/i.test(o.name) || c < 0.012 && c < 0.03 * b;
}
/** Bends a flat piece over what is under it. `at` is where its middle comes, `along` the way its length goes (as an angle about the upright); gives back how much lower its edges hang than its highest point. */
export function drapeOver(T: THREE.Object3D, over: THREE.Object3D[], o: { at: THREE.Vector3; along: number; floor: number; lengthways: boolean; seed: number; not?: (m: THREE.Object3D) => boolean }): number {
  T.updateMatrixWorld(true); const back = T.matrixWorld.clone().invert(), local = new THREE.Box3(), b = new THREE.Box3(), meshes: THREE.Mesh[] = []; T.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh || !m.geometry.getAttribute('position')) return; meshes.push(m); m.geometry.computeBoundingBox(); local.union(b.copy(m.geometry.boundingBox!).applyMatrix4(back.clone().multiply(m.matrixWorld))); }); if (!meshes.length) return 0;
  const k = T.getWorldScale(new THREE.Vector3()), s = local.getSize(new THREE.Vector3()).multiply(k), c = local.getCenter(new THREE.Vector3()), axes = [0, 1, 2].sort((i, j) => s.getComponent(j) - s.getComponent(i)), N = axes[2], /* its thin way is up */ L = o.lengthways ? axes[0] : [0, 2].includes(N) ? 1 : 2, W = [0, 1, 2].find(i => i !== N && i !== L)!, w = s.getComponent(W), l = s.getComponent(L), thick = s.getComponent(N);
  const turn = new THREE.Matrix4().makeRotationY(o.along), frame = new THREE.Matrix4().makeTranslation(o.at.x, 0, o.at.z).multiply(turn), to = frame.clone().invert(), U = under(over, to, w, l, o.floor, m => { for (let q: THREE.Object3D | null = m; q; q = q.parent) if (q === T) return true; return o.not?.(m) ?? false; }); lies(U, 0.006, 0.55, o.floor);
  let top = -Infinity, low = Infinity; for (const y of U.h) { top = Math.max(top, y); low = Math.min(low, y); }
  const p = new THREE.Vector3(), most = Math.max(0.018, Math.min(0.05, Math.max(w, l) / 46)), sway = (x: number, z: number): number => 0.0035 * Math.sin(17 * x + 2.3 * Math.sin(7 * z + o.seed) + o.seed) + 0.003 * Math.sin(13 * z - 5 * x + 1.7 * o.seed), end = frame.clone(), face = new THREE.Vector3(0, 0, 1).applyQuaternion(T.getWorldQuaternion(new THREE.Quaternion())), flip = N === 2 && face.lengthSq() > 0 ? 1 : 1;
  // Each of its pieces goes into the frame of the cloth, is cut fine, and comes back at the height of what is under it; the thing itself stands at nothing from here on.
  const made = meshes.map(m => { const g = m.geometry.clone().applyMatrix4(back.clone().multiply(m.matrixWorld)); const f = finer(g, most / Math.max(k.x, 1e-6)), P = f.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).sub(c).multiply(k); const x = p.getComponent(W), z = p.getComponent(L) * (N === 2 && L === 1 ? -1 : 1), n = (p.getComponent(N) + thick / 2) * flip; p.set(x, read(U, x, z) + n + sway(x, z), z).applyMatrix4(end); P.setXYZ(i, p.x, p.y, p.z); } f.computeVertexNormals(); return { m, f }; });
  T.position.set(0, 0, 0); T.quaternion.identity(); T.scale.set(1, 1, 1); T.updateMatrixWorld(true); for (const { m, f } of made) { m.updateWorldMatrix(true, false); f.applyMatrix4(m.matrixWorld.clone().invert()); m.geometry = f; for (const q of [m.material].flat() as THREE.Material[]) if (q) q.side = THREE.DoubleSide; } T.updateMatrixWorld(true); return top - low;
}
/**
 * Cloth over the back of somebody who stands: from the middle of the back down both sides, as long as it is. It lies close as far as the body is broad, tight over what stands highest, and hangs straight down from there; what
 * reaches the ground lies on it. `along` is the way its length goes, which is across the back.
 */
export function drapeAcross(T: THREE.Object3D, over: THREE.Object3D[], o: { at: THREE.Vector3; along: number; floor: number; seed: number }): void {
  T.updateMatrixWorld(true); const back = T.matrixWorld.clone().invert(), local = new THREE.Box3(), b = new THREE.Box3(), meshes: THREE.Mesh[] = []; T.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh || !m.geometry.getAttribute('position')) return; meshes.push(m); m.geometry.computeBoundingBox(); local.union(b.copy(m.geometry.boundingBox!).applyMatrix4(back.clone().multiply(m.matrixWorld))); }); if (!meshes.length) return;
  const k = T.getWorldScale(new THREE.Vector3()), s = local.getSize(new THREE.Vector3()).multiply(k), c = local.getCenter(new THREE.Vector3()), axes = [0, 1, 2].sort((i, j) => s.getComponent(j) - s.getComponent(i)), [L, W, N] = axes, l = s.getComponent(L), w = s.getComponent(W), thick = s.getComponent(N);
  const frame = new THREE.Matrix4().makeTranslation(o.at.x, 0, o.at.z).multiply(new THREE.Matrix4().makeRotationY(o.along)), U = under(over, frame.clone().invert(), w, l, o.floor, m => { for (let q: THREE.Object3D | null = m; q; q = q.parent) if (q === T) return true; return false; });
  // One line across the back after another: out from the middle to where the body falls away, tight like a string, and on from there straight down.
  type Line = { z: number; y: number; s: number }[]; const lines = Math.max(6, Math.min(40, Math.round(w / 0.04))), step = l / 120, sides = ([1, -1] as const).map(way => Array.from({ length: lines }, (_, i): Line => {
    const x = (i / (lines - 1) - 0.5) * w * 0.995, deep = 0.07 * w, high = (z: number): number => (read(U, Math.max(-w / 2, x - deep), way * z) + read(U, x, way * z) * 2 + read(U, Math.min(w / 2, x + deep), way * z)) / 4, top = high(0), pts: [number, number][] = [[0, top]]; for (let z = step; z <= l / 2; z += step) { const y = high(z), last = pts[pts.length - 1]; if (y < o.floor + 0.3 * (top - o.floor) || (last[1] - y) / step > 18) break; pts.push([z, y]); }
    const hull: [number, number][] = []; for (const p of pts) { while (hull.length > 1) { const [a, q] = hull.slice(-2); if ((q[0] - a[0]) * (p[1] - a[1]) - (q[1] - a[1]) * (p[0] - a[0]) >= 0) hull.pop(); else break; } hull.push(p); } let s0 = 0; return hull.map(([z, y], j) => { if (j) s0 += Math.hypot(z - hull[j - 1][0], y - hull[j - 1][1]); return { z, y, s: s0 }; });
  }));
  /** Where a place of the cloth comes: so far along the back, so far from its middle; and which way is out of the body there. */
  const on = (line: Line, u: number): { z: number; y: number; nz: number; ny: number } => { for (let j = 1; j < line.length; j++) if (u <= line[j].s) { const a = line[j - 1], q = line[j], f = (u - a.s) / Math.max(1e-9, q.s - a.s), d = Math.hypot(q.z - a.z, q.y - a.y) || 1; return { z: a.z + (q.z - a.z) * f, y: a.y + (q.y - a.y) * f, nz: (a.y - q.y) / d, ny: (q.z - a.z) / d }; } const e = line[line.length - 1], down = u - e.s, room = Math.max(0, e.y - o.floor - 0.012); return down <= room ? { z: e.z + 0.006, y: e.y - down, nz: 1, ny: 0 } : { z: e.z + 0.006 + (down - room), y: o.floor + 0.012, nz: 0, ny: 1 }; };
  const p = new THREE.Vector3(), most = Math.max(0.012, Math.min(0.05, l / 64)), made = meshes.map(m => {
    const g = m.geometry.clone().applyMatrix4(back.clone().multiply(m.matrixWorld)), f = finer(g, most / Math.max(k.x, 1e-6)), P = f.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i).sub(c).multiply(k); const x = p.getComponent(W), u = p.getComponent(L), n = p.getComponent(N) + thick / 2 + 0.006, side = u < 0 ? 1 : 0, far = Math.abs(u), q = Math.max(0, Math.min(lines - 1.001, (x / w + 0.5) * (lines - 1))), i0 = Math.floor(q), v = q - i0, a = on(sides[side][i0], far), e = on(sides[side][i0 + 1], far), way = side ? -1 : 1;
      // Hanging free it falls into soft folds, more of them the further down.
      const down = Math.max(0, far - Math.min(sides[side][i0].at(-1)!.s, sides[side][i0 + 1].at(-1)!.s)), fold = 0.035 * Math.min(1, down / 0.35) * Math.min(1, l) * (0.5 + 0.5 * Math.sin((16 * x) / Math.max(0.5, w) + o.seed + (side ? 1.3 : 0))); p.set(x, a.y + (e.y - a.y) * v + n * (a.ny + (e.ny - a.ny) * v), way * (a.z + (e.z - a.z) * v + n * (a.nz + (e.nz - a.nz) * v) + fold)).applyMatrix4(frame); P.setXYZ(i, p.x, p.y, p.z);
    } f.computeVertexNormals(); return { m, f };
  });
  T.position.set(0, 0, 0); T.quaternion.identity(); T.scale.set(1, 1, 1); T.updateMatrixWorld(true); for (const { m, f } of made) { m.updateWorldMatrix(true, false); f.applyMatrix4(m.matrixWorld.clone().invert()); m.geometry = f; for (const q of [m.material].flat() as THREE.Material[]) if (q) q.side = THREE.DoubleSide; } T.updateMatrixWorld(true);
}
