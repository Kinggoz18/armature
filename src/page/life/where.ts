// Where somebody goes who is said to be in, over or out of a thing, or to have their mouth at it: found on the thing itself, as it was made, by looking at it with rays.
// Nothing is known here by its name. A hole is what a look from that side goes deeper into, with something round it; a hollow is what a look from above goes down into; what is
// long is crossed where it is nearest.
import * as THREE from 'three';

const meshesOf = (o: THREE.Object3D): THREE.Mesh[] => { const l: THREE.Mesh[] = []; o.updateMatrixWorld(true); o.traverse(q => { const m = q as THREE.Mesh; if (m.isMesh && m.visible && m.geometry?.getAttribute('position')) l.push(m); }); return l; };
/** Places of its skin, where they are now: no more of each part than so many. */
export function skinOf(o: THREE.Object3D, most = 5000): THREE.Vector3[] {
  const out: THREE.Vector3[] = [], own = new THREE.Matrix4(), M = new THREE.Matrix4();
  for (const m of meshesOf(o)) { const p = m.geometry.getAttribute('position'), many = m as THREE.InstancedMesh, n = many.isInstancedMesh ? many.count : 1, each = Math.max(24, Math.floor(most / Math.min(n, most / 24))); for (let k = 0; k < n; k += Math.max(1, Math.ceil((n * 24) / most))) { M.copy(m.matrixWorld); if (many.isInstancedMesh) { many.getMatrixAt(k, own); M.multiply(own); } for (let i = 0, step = Math.max(1, Math.floor(p.count / each)); i < p.count; i += step) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(M)); } }
  return out;
}

/** A hole in the side of a thing: the middle of it in the plane it opens in, the way out, how wide and high it is, how much deeper one looks into it, and whether it begins where the thing stands, as a doorway does. */
export interface Hole { at: THREE.Vector3; out: THREE.Vector3; wide: number; high: number; deep: number; low: boolean }
/** The holes in the four sides of a thing that is turned so, in radians; `need` is how large what goes through them is. The largest first. */
export function holesOf(o: THREE.Object3D, yaw: number, need: number): Hole[] {
  const skin = skinOf(o), l = meshesOf(o), ray = new THREE.Raycaster(), found: Hole[] = []; if (skin.length < 8) return found; let y0 = Infinity, y1 = -Infinity; for (const p of skin) { y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  for (let side = 0; side < 4; side++) {
    const a = yaw + (side * Math.PI) / 2, out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), u = new THREE.Vector3(out.z, 0, -out.x); let u0 = Infinity, u1 = -Infinity, n0 = Infinity, n1 = -Infinity; for (const p of skin) { const x = p.dot(u), z = p.dot(out); u0 = Math.min(u0, x); u1 = Math.max(u1, x); n0 = Math.min(n0, z); n1 = Math.max(n1, z); }
    const W = u1 - u0, H = y1 - y0, T = n1 - n0; if (W < need || H < need) continue; const cell = Math.max(need / 2.4, Math.sqrt((W * H) / 3600)), nx = Math.max(5, Math.round(W / cell)), ny = Math.max(4, Math.round(H / cell)), none = n0 - 0.5 * T - 0.03, z = new Float64Array(nx * ny), level = new Float64Array(nx * ny).fill(Infinity), done = new Uint8Array(nx * ny), dir = out.clone().negate(), from = new THREE.Vector3();
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { from.copy(u).multiplyScalar(u0 + ((i + 0.5) / nx) * W).addScaledVector(out, n1 + 0.05 + 0.2 * T).setY(y0 + ((j + 0.5) / ny) * H); ray.set(from, dir); const h = ray.intersectObjects(l, false)[0]; z[j * nx + i] = h ? h.point.dot(out) : none; }
    // Laid on its back and filled with water: what stands in it stands in its holes. It runs off over every edge but the one it stands on.
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (i === 0 || i === nx - 1 || j === ny - 1) level[j * nx + i] = z[j * nx + i];
    for (;;) { let best = -1, low = Infinity; for (let c = 0; c < level.length; c++) if (!done[c] && level[c] < low) { low = level[c]; best = c; } if (best < 0) break; done[best] = 1; const i = best % nx, j = (best - i) / nx; for (const [x, y] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { if (x < 0 || y < 0 || x >= nx || y >= ny) continue; const c = y * nx + x; if (!done[c]) level[c] = Math.min(level[c], Math.max(low, z[c])); } }
    const deep = (c: number): number => level[c] - z[c], least = Math.max(0.35 * need, 0.006), seen = new Uint8Array(nx * ny);
    for (let c0 = 0; c0 < z.length; c0++) {
      if (seen[c0] || !(deep(c0) > least)) continue; const list = [c0]; seen[c0] = 1; let i0 = nx, i1 = -1, j0 = ny, j1 = -1, sum = 0, edge = 0; for (let q = 0; q < list.length; q++) { const c = list[q], i = c % nx, j = (c - i) / nx; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); sum += deep(c); edge = Math.max(edge, level[c]); for (const [x, y] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { if (x < 0 || y < 0 || x >= nx || y >= ny) continue; const d = y * nx + x; if (!seen[d] && deep(d) > least) { seen[d] = 1; list.push(d); } } }
      const wide = ((i1 - i0 + 1) / nx) * W, high = ((j1 - j0 + 1) / ny) * H; if (list.length < 3 || wide > 0.86 * W || list.length < 0.4 * (i1 - i0 + 1) * (j1 - j0 + 1)) continue;
      found.push({ at: u.clone().multiplyScalar(u0 + ((i0 + i1 + 1) / 2 / nx) * W).addScaledVector(out, edge).setY(y0 + ((j0 + j1 + 1) / 2 / ny) * H), out, wide, high, deep: sum / list.length, low: j0 === 0 });
    }
  }
  return found.sort((p, q) => q.wide * q.high - p.wide * p.high);
}

/** What a thing that is open on top is like inside: the middle of it, its floor, the rim it is closed up to, and where what is poured into it stands, if anything is. */
export interface Hollow { mid: THREE.Vector3; floor: number; rim: number; level: number | null; /** How far it is from the middle to its walls at a height, the shortest way. */ free(y: number): number }
export function hollowOf(o: THREE.Object3D): Hollow | null {
  const l = meshesOf(o), B = new THREE.Box3().setFromObject(o), S = B.getSize(new THREE.Vector3()), C = B.getCenter(new THREE.Vector3()), ray = new THREE.Raycaster(), UP = new THREE.Vector3(); if (!l.length || B.isEmpty()) return null;
  const ups = (x: number, z: number): number[] => { ray.set(new THREE.Vector3(x, B.max.y + 1, z), new THREE.Vector3(0, -1, 0)); return ray.intersectObjects(l, false).filter(h => h.face && UP.copy(h.face.normal).transformDirection(h.object.matrixWorld).y > 0.3).map(h => h.point.y); };
  const low: THREE.Vector3[] = []; for (let i = -4; i <= 4; i++) for (let k = -4; k <= 4; k++) { const x = C.x + (i / 9) * S.x, z = C.z + (k / 9) * S.z, y = ups(x, z)[0]; if (y !== undefined && y < B.max.y - 0.1 * S.y) low.push(new THREE.Vector3(x, y, z)); }
  // Only what has walls round it: the toe of a boot beside its shaft lies low too, and nothing goes into that.
  { const shut = low.filter(p => { let n = 0; for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; ray.set(new THREE.Vector3(p.x, p.y + 0.06 * S.y, p.z), new THREE.Vector3(Math.cos(a), 0, Math.sin(a))); if (ray.intersectObjects(l, false).length) n++; } return n > 6; }); low.length = 0; low.push(...shut); } if (low.length < 3) return null;
  const mid = low.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(low.length), at = ups(mid.x, mid.z); if (!at.length) return null; const floor = Math.min(...at), level = at[0] > floor + 0.06 * S.y ? at[0] : null; mid.y = floor;
  const walls = (y: number, n = 16): number[] => Array.from({ length: n }, (_, k) => { const a = (k * 2 * Math.PI) / n; ray.set(new THREE.Vector3(mid.x, y, mid.z), new THREE.Vector3(Math.cos(a), 0, Math.sin(a))); return ray.intersectObjects(l, false)[0]?.distance ?? Infinity; });
  let rim = -Infinity; for (let k = 39; k >= 0; k--) { const y = floor + ((k + 0.5) / 40) * (B.max.y - floor); if (walls(y).filter(Number.isFinite).length > 12) { rim = y; break; } } if (rim < floor + 0.12 * S.y) return null;
  return { mid, floor, rim, level, free: y => Math.min(...walls(y)) };
}

/** Where something is crossed that is longer than it is wide, a wall, a log, a stream: the place on it that is nearest to another, away from its ends, the way across it there and how high it is; for what is as long as wide, no way of its own. */
export function acrossOf(o: THREE.Object3D, near: THREE.Vector3, within: number): { at: THREE.Vector3; way: THREE.Vector3 | null; top: number; wide: number } | null {
  const skin = skinOf(o, 12000); if (skin.length < 4) return null; let p = skin[0], d = Infinity; for (const q of skin) { const e = Math.hypot(q.x - near.x, q.z - near.z); if (e < d) { d = e; p = q; } }
  const B = new THREE.Box3().setFromPoints(skin), S = B.getSize(new THREE.Vector3()), round = Math.max(1.4 * within, 1.6 * Math.min(S.x, S.z, S.y)), l = skin.filter(q => Math.hypot(q.x - p.x, q.z - p.z) < round), n = l.length, cx = l.reduce((a, q) => a + q.x, 0) / n, cz = l.reduce((a, q) => a + q.z, 0) / n; let xx = 0, zz = 0, xz = 0; for (const q of l) { xx += (q.x - cx) ** 2; zz += (q.z - cz) ** 2; xz += (q.x - cx) * (q.z - cz); }
  const a = 0.5 * Math.atan2(2 * xz, xx - zz), long = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), way = new THREE.Vector3(-long.z, 0, long.x), var2 = (v: THREE.Vector3): number => l.reduce((s, q) => s + ((q.x - cx) * v.x + (q.z - cz) * v.z) ** 2, 0) / n, one = var2(long), two = var2(way), t = (q: THREE.Vector3): number => (q.x - cx) * long.x + (q.z - cz) * long.z, all = skin.map(t), t0 = Math.min(...all), t1 = Math.max(...all), at = Math.max(t0 + 0.16 * (t1 - t0), Math.min(t1 - 0.16 * (t1 - t0), t(near)));
  const mid = new THREE.Vector3(cx + long.x * at, 0, cz + long.z * at), by = skin.filter(q => Math.abs((q.x - mid.x) * long.x + (q.z - mid.z) * long.z) < Math.max(0.35 * within, 0.04 * (t1 - t0)) && Math.abs((q.x - mid.x) * way.x + (q.z - mid.z) * way.z) < round), own = by.length ? by : l, side = own.map(q => (q.x - mid.x) * way.x + (q.z - mid.z) * way.z), w0 = Math.min(...side), w1 = Math.max(...side); mid.addScaledVector(way, (w0 + w1) / 2); return { at: mid, way: one > 2.2 * two ? way : null, top: Math.max(...own.map(q => q.y)), wide: w1 - w0 };
}

/** The way out of the skin of a large thing at a place on it, level: the side from which one gets to it. `toward` settles it between two. */
export function outAt(o: THREE.Object3D, at: THREE.Vector3, toward: THREE.Vector3): { p: THREE.Vector3; out: THREE.Vector3 } | null {
  const l = meshesOf(o), ray = new THREE.Raycaster(), B = new THREE.Box3().setFromObject(o), S = B.getSize(new THREE.Vector3()), far = Math.min(3, 0.6 * Math.max(S.x, S.z) + 0.3); let best: { p: THREE.Vector3; out: THREE.Vector3; e: number } | null = null; for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); /* from outside all of it: one that began in the wall would see the reveal of a window first */ const go = Math.min(Math.abs(d.x) > 1e-6 ? ((d.x > 0 ? B.max.x : B.min.x) - at.x) / d.x : Infinity, Math.abs(d.z) > 1e-6 ? ((d.z > 0 ? B.max.z : B.min.z) - at.z) / d.z : Infinity); ray.set(at.clone().addScaledVector(d, Math.max(0, go) + 0.4), d.clone().negate()); const h = ray.intersectObjects(l, false)[0]; if (!h?.face) continue; const n = h.face.normal.clone().transformDirection(h.object.matrixWorld).setY(0); if (n.length() < 0.2) continue; n.normalize(); if (n.dot(d) < 0) n.negate(); const e = h.point.distanceTo(at) + 0.12 * (1 - n.dot(d)) + 0.1 * (1 - n.dot(toward)); if (!best || e < best.e) best = { p: h.point.clone(), out: n, e }; }
  return best && best.p.distanceTo(at) < Math.max(0.5, 0.2 * far) ? best : null;
}

/** The windows of a house, a car or a cabinet: where its glass is, the panes of one window taken together, each with its middle and its size. */
export function panesOf(o: THREE.Object3D): THREE.Box3[] {
  const l: THREE.Box3[] = [], v = new THREE.Vector3(); for (const m of meshesOf(o)) {
    const s = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshPhysicalMaterial; if (!(s && ((s.transmission ?? 0) > 0.05 || (s.transparent && s.opacity < 0.95) || /glass|pane|window/i.test(`${m.name} ${s.name}`)))) continue;
    // Triangles that share a corner are of one pane.
    const p = m.geometry.getAttribute('position'), I = m.geometry.index, n = I ? I.count : p.count, of = new Map<string, number>(), up: number[] = [], top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, box = new Map<number, THREE.Box3>(), corner: number[] = []; if (n > 60000) continue;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, I ? I.getX(i) : i).applyMatrix4(m.matrixWorld); const k = `${Math.round(v.x * 500)} ${Math.round(v.y * 500)} ${Math.round(v.z * 500)}`; let c = of.get(k); if (c === undefined) { c = up.length; up.push(c); of.set(k, c); box.set(c, new THREE.Box3(v.clone(), v.clone())); } corner[i] = c; if (i % 3 === 2) { const a = top(corner[i - 2]); up[top(corner[i - 1])] = a; up[top(corner[i])] = a; } }
    const whole = new Map<number, THREE.Box3>(); for (const [c, b] of box) { const t = top(c); (whole.get(t) ?? whole.set(t, b.clone()).get(t)!).union(b); } l.push(...whole.values());
  }
  for (let again = l.length < 600; again;) { again = false; for (let i = 0; i < l.length; i++) for (let k = i + 1; k < l.length; k++) if (l[i].clone().expandByScalar(0.09).intersectsBox(l[k])) { l[i].union(l[k]); l.splice(k--, 1); again = true; } }
  return l.filter(b => { const s = b.getSize(v); return s.y > 0.06 && Math.max(s.x, s.z) > 0.06; });
}
