// Shapes for made things: turned, pressed, bent, extruded, each with its edges broken as an edge that was made and handled is.
// They are flat lists of numbers and not geometries, so that the four hundred screws, keys and spokes of one thing join into a few meshes
// without a geometry each. Every shape stands about its own origin; what it is put on is somebody else's business.
import * as THREE from 'three';

export type V2 = [number, number];
export type V3 = [number, number, number];
/** A piece of surface. S: where a point is in the frame the material's grain runs in (along x), when that is not simply where it is. */
export interface Piece { P: number[]; N: number[]; U: number[]; I: number[]; S?: number[]; /** A colour of its own at each point, over that of its stuff. */ C?: number[]; /** How sharply it bends at each point, where that is known better than from its triangles. */ E?: number[] }

export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ease = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export const rad = THREE.MathUtils.degToRad;
export const v = (p: V3): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);
export const a3 = (p: THREE.Vector3): V3 => [p.x, p.y, p.z];
export const none = (): Piece => ({ P: [], N: [], U: [], I: [] });
/** Several pieces as one. */
export function join(...list: Piece[]): Piece { const out = none(); if (list.some(p => p.S)) out.S = []; for (const p of list) { const o = out.P.length / 3; for (const x of p.P) out.P.push(x); for (const x of p.N) out.N.push(x); for (const x of p.U) out.U.push(x); if (out.S) for (const x of p.S ?? p.P) out.S.push(x); for (const i of p.I) out.I.push(i + o); } return out; }
/** The piece moved, turned and sized the same every way. */
export function moved(p: Piece, m: THREE.Matrix4): Piece {
  const e = m.elements, s = Math.hypot(e[0], e[1], e[2]) || 1, P = new Array<number>(p.P.length), N = new Array<number>(p.N.length);
  for (let i = 0; i < p.P.length; i += 3) { const x = p.P[i], y = p.P[i + 1], z = p.P[i + 2], a = p.N[i], b = p.N[i + 1], c = p.N[i + 2]; for (let k = 0; k < 3; k++) { P[i + k] = e[k] * x + e[4 + k] * y + e[8 + k] * z + e[12 + k]; N[i + k] = (e[k] * a + e[4 + k] * b + e[8 + k] * c) / s; } }
  return { P, N, U: p.U, I: m.determinant() < 0 ? p.I.map((_, i) => p.I[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]) : p.I, S: p.S ?? p.P, ...(p.E ? { E: p.E } : {}) };
}
export const at = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(x, y, z);
/** Turned about x, y and z in degrees, then moved. */
export const turnAt = (rx: number, ry: number, rz: number, x = 0, y = 0, z = 0): THREE.Matrix4 => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rad(rx), rad(ry), rad(rz), 'YXZ')).setPosition(x, y, z);
/** Turned so that its own +Z looks along `way`, with its +Y as near to `up` as it can be. */
export function facing(p: V3 | THREE.Vector3, way: V3 | THREE.Vector3, up: V3 = [0, 1, 0]): THREE.Matrix4 {
  const o = Array.isArray(p) ? v(p) : p, z = (Array.isArray(way) ? v(way) : way.clone()).normalize(), u = v(up); if (Math.abs(z.dot(u)) > 0.999) u.set(0, 0, z.y > 0 ? -1 : 1); const x = u.clone().cross(z).normalize(), y = z.clone().cross(x); return new THREE.Matrix4().makeBasis(x, y, z).setPosition(o);
}
/** A piece that stands up (+Y), laid so that it stands out of a face (+Z), its front (+Z) towards the bottom of the face. */
export const OUT = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0));

/** The corners of a line rounded: each point may bring its own radius as a third number. Ends of an open line stay. */
export function soft(line: (V2 | V3)[], r: number, closed = false, fine = edges.full ? 24 : 34): V2[] {
  const n = line.length, out: V2[] = [];
  line.forEach((b, i) => {
    const own = b.length > 2 ? b[2]! : r; if ((!closed && (i === 0 || i === n - 1)) || own <= 0) { out.push([b[0], b[1]]); return; }
    const a = line[(i + n - 1) % n], c = line[(i + 1) % n], ux = a[0] - b[0], uy = a[1] - b[1], wx = c[0] - b[0], wy = c[1] - b[1], la = Math.hypot(ux, uy), lc = Math.hypot(wx, wy); if (la < 1e-9 || lc < 1e-9) return;
    const cos = clamp((ux * wx + uy * wy) / (la * lc), -1, 1), half = Math.acos(cos) / 2, turn = Math.PI - 2 * half; if (turn < 0.02) { out.push([b[0], b[1]]); return; }
    const t = Math.min(own / Math.tan(half), la * 0.498, lc * 0.498), R = t * Math.tan(half), p0: V2 = [b[0] + (ux / la) * t, b[1] + (uy / la) * t], bx = ux / la + wx / lc, by = uy / la + wy / lc, bl = Math.hypot(bx, by) || 1, d = R / Math.sin(half), cx = b[0] + (bx / bl) * d, cy = b[1] + (by / bl) * d, k = Math.max(2, Math.ceil((turn * 180) / Math.PI / fine));
    const a0 = Math.atan2(p0[1] - cy, p0[0] - cx); let sweep = turn; if (ux * wy - uy * wx > 0) sweep = -turn;
    for (let q = 0; q <= k; q++) { const g = a0 + (sweep * q) / k; out.push([cx + R * Math.cos(g), cy + R * Math.sin(g)]); }
  });
  return out.filter((p, i) => !i || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 1e-7);
}
/** A smooth line through points that does not overshoot them. */
export function flow(line: V2[], steps = 6): V2[] {
  if (line.length < 3) return line; const c = new THREE.CatmullRomCurve3(line.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal'); return c.getPoints((line.length - 1) * steps).map(p => [p.x, p.y] as V2);
}
export const rect = (w: number, h: number, r = 0): V2[] => soft([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], Math.min(r, Math.min(w, h) * 0.4999), true, edges.full ? (r > Math.min(w, h) * 0.2 ? 10 : 22) : r > Math.min(w, h) * 0.3 ? 24 : 45);
export const circle = (r: number, n = 32, ry = r): V2[] => Array.from({ length: n }, (_, i) => [r * Math.cos((TAU * i) / n), ry * Math.sin((TAU * i) / n)] as V2);
/** A toothed or fluted round: `n` teeth, `deep` deep, square 0 (waves) to 1 (blocks). */
export function toothed(r: number, n: number, deep: number, square = 0.5): V2[] {
  const out: V2[] = [], w = mix(0.12, 0.3, square); for (let i = 0; i < n; i++) for (const [t, q] of [[-0.5 + w * 0.6, 0], [-w, 1], [w, 1], [0.5 - w * 0.6, 0]]) { const a = (TAU * (i + t)) / n, k = r - (q ? 0 : deep); out.push([k * Math.cos(a), k * Math.sin(a)]); } return out;
}

/** Turned about +Y from a line of [radius, height]: up the outside, over the lip, down the inside. S runs round the turning, as the tool did. */
export function turn(line: V2[], n = 48, from = 0, to = TAU): Piece {
  const out: Piece = { P: [], N: [], U: [], I: [], S: [] }, m = line.length, dir = (i: number): V2 => { const a = line[i], b = line[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
  const rings: [number, number, number, number, number, boolean][] = []; let along = 0; const wide = Math.max(...line.map(p => p[0]));
  for (let i = 0; i < m; i++) {
    if (i) along += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]); const [r, y] = line[i], a = i ? dir(i - 1) : null, b = i < m - 1 ? dir(i) : null;
    if (a && b && a[0] * b[0] + a[1] * b[1] < 0.72) { rings.push([r, y, a[0], a[1], along, false], [r, y, b[0], b[1], along, true]); continue; }
    const x = (a?.[0] ?? 0) + (b?.[0] ?? 0), z = (a?.[1] ?? 0) + (b?.[1] ?? 0), l = Math.hypot(x, z) || 1; rings.push([r, y, x / l, z / l, along, true]);
  }
  const row = n + 1; for (const [r, y, nr, ny, s] of rings) for (let j = 0; j <= n; j++) { const q = from + ((to - from) * j) / n, c = Math.sin(q), d = Math.cos(q); out.P.push(r * c, y, r * d); out.N.push(nr * c, ny, nr * d); out.U.push((q - from) * wide, s); out.S!.push(q * Math.max(r, wide * 0.05), y, r); }
  for (let e = 0; e + 1 < rings.length; e++) { if (!rings[e][5]) continue; const lo = rings[e][0] > 1e-9, hi = rings[e + 1][0] > 1e-9; for (let j = 0; j < n; j++) { const a = e * row + j, d = a + row; if (lo) out.I.push(a, a + 1, d); if (hi) out.I.push(a + 1, d + 1, d); } }
  return out;
}
/** A solid drum standing on y = 0, its edges broken. */
export const drum = (r: number, h: number, edge: number, n = 32, top = r): Piece => turn(soft([[0, 0], [r, 0], [top, h], [0, h]], Math.min(edge, h * 0.49, Math.min(r, top) * 0.9), false, edges.full ? 24 : 60), n);
/** A ball. */
export const ball = (r: number, n = 20, squash = 1): Piece => turn(Array.from({ length: Math.max(4, n >> 1) + 1 }, (_, i, a: unknown[] = Array(Math.max(4, n >> 1) + 1)) => { const q = -Math.PI / 2 + (Math.PI * i) / (a.length - 1); return [Math.max(0, r * Math.cos(q)), r * squash * Math.sin(q)] as V2; }), n);
/** A ring of round bar lying in XZ about +Y. */
export const ring = (R: number, r: number, n = 48, sides = 10, flat = 1): Piece => turn(Array.from({ length: sides + 1 }, (_, i) => { const q = -Math.PI / 2 + (TAU * i) / sides; return [R + r * Math.cos(q), r * flat * Math.sin(q)] as V2; }), n);
/** The cap of a ball: r across at its foot, `h` high, standing on y = 0. */
export const dome = (r: number, h: number, n = 32, steps = 7): Piece => { const R = (r * r + h * h) / (2 * h), q0 = h > r ? Math.PI - Math.asin(Math.min(1, r / R)) : Math.asin(Math.min(1, r / R)); return turn(Array.from({ length: steps + 1 }, (_, i) => { const q = q0 * (1 - i / steps); return [R * Math.sin(q), h - R + R * Math.cos(q)] as V2; }), n); };

const area = (l: V2[]) => { let s = 0; for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const inward = (l: V2[]): V2[] => l.map((p, i) => { const a = l[(i + l.length - 1) % l.length], b = l[(i + 1) % l.length], x1 = p[0] - a[0], y1 = p[1] - a[1], x2 = b[0] - p[0], y2 = b[1] - p[1], l1 = Math.hypot(x1, y1) || 1e-9, l2 = Math.hypot(x2, y2) || 1e-9, nx = -(y1 / l1 + y2 / l2), ny = x1 / l1 + x2 / l2, q = Math.hypot(nx, ny) || 1e-9, m = Math.min(2.2, 2 / Math.max(0.2, q)); return [(nx / q) * m, (ny / q) * m]; });
/** A plate cut to an outline in XY, its back at z = 0 and its front at `depth`, edges broken by `edge` in front and, with `both`, behind. */
/** How much is made of an edge a millimetre wide. On a thing that fills the hand it is rounded in steps; on one as long as a room, which has thousands
 * of them, one bevel shaded as if it were round does the same for a tenth of the triangles. */
export const edges = { full: true };
export function slab(outline: V2[], depth: number, edge = 0, o: { holes?: V2[][]; /** The back's edges too, by as much or by their own measure. */ both?: boolean | number; steps?: number; back?: boolean } = {}): Piece {
  const out = none(), ring0 = area(outline) < 0 ? [...outline].reverse() : outline, holes = (o.holes ?? []).map(h => (area(h) > 0 ? [...h].reverse() : h)), e = Math.min(edge, depth * (o.both ? 0.49 : 0.98)), eb = o.both === true ? e : typeof o.both === 'number' ? Math.min(o.both, depth * 0.49) : 0, k = edges.full ? o.steps ?? 3 : Math.min(o.steps ?? 1, 2), full = edges.full;
  // A long flat side has a place near each of its ends as well: what is worked out at an edge (how it is rubbed) then stays at the edge and does not run over the whole side.
  const near = Math.max(e, eb, 1e-5) * 1.6, dense = (l: V2[]): V2[] => (e <= 0 || !full || l.length > 90 ? l : l.flatMap((p, i) => { const q = l[(i + 1) % l.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); return d > near * 5 ? [p, [mix(p[0], q[0], near / d), mix(p[1], q[1], near / d)] as V2, [mix(p[0], q[0], 1 - near / d), mix(p[1], q[1], 1 - near / d)] as V2] : [p]; }));
  const levels: [number, number, number, number][] = []; // how far in, how high, the normal outwards and up
  if (eb > 0) for (let i = 0; i <= k; i++) { const q = (Math.PI / 2) * (1 - i / k); levels.push([eb * (1 - Math.cos(q)), eb * (1 - Math.sin(q)), Math.cos(q), -Math.sin(q)]); } else levels.push([0, 0, 1, 0]);
  if (e > 0 && full && depth - e - eb > near * 5) { if (eb > 0) levels.push([0, eb + near, 1, 0]); levels.push([0, depth - e - near, 1, 0]); }
  if (e > 0) for (let i = 0; i <= k; i++) { const q = (Math.PI / 2) * (i / k); levels.push([e * (1 - Math.cos(q)), depth - e + e * Math.sin(q), Math.cos(q), Math.sin(q)]); } else levels.push([0, depth, 1, 0]);
  const caps: V2[][] = [], first: V2[][] = [];
  for (const line of [dense(ring0), ...holes]) {
    const inn = inward(line), n = line.length, base = out.P.length / 3, cum = [0]; for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(line[i % n][0] - line[i - 1][0], line[i % n][1] - line[i - 1][1]));
    // Where the outline turns sharply its two sides shade apart.
    const hard = line.map((p, i) => { const a = line[(i + n - 1) % n], b = line[(i + 1) % n], x1 = p[0] - a[0], y1 = p[1] - a[1], x2 = b[0] - p[0], y2 = b[1] - p[1]; return (x1 * x2 + y1 * y2) / (Math.hypot(x1, y1) * Math.hypot(x2, y2) || 1e-9) < 0.75; }), cols: [number, V2][] = [];
    for (let i = 0; i <= n; i++) { const j = i % n, a = line[(j + n - 1) % n], p = line[j], b = line[(j + 1) % n], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1e-9, l2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1e-9, n1: V2 = [(p[1] - a[1]) / l1, -(p[0] - a[0]) / l1], n2: V2 = [(b[1] - p[1]) / l2, -(b[0] - p[0]) / l2]; if (hard[j]) { if (i) cols.push([i, n1]); if (i < n) cols.push([i, n2]); } else { const x = n1[0] + n2[0], y = n1[1] + n2[1], l = Math.hypot(x, y) || 1; cols.push([i, [x / l, y / l]]); } }
    for (const [inn0, z, nr, nz] of levels) for (const [i, d] of cols) { const j = i % n; out.P.push(line[j][0] + inn[j][0] * inn0, line[j][1] + inn[j][1] * inn0, z); out.N.push(d[0] * nr, d[1] * nr, nz); out.U.push(cum[i], z); }
    const C = cols.length; for (let q = 0; q + 1 < levels.length; q++) for (let c = 0; c + 1 < C; c++) { if (cols[c][0] === cols[c + 1][0]) continue; const a = base + q * C + c, b = a + C; out.I.push(a, a + 1, b, a + 1, b + 1, b); }
    const top = levels[levels.length - 1][0], low = levels[0][0]; caps.push(line.map((p, i) => [p[0] + inn[i][0] * top, p[1] + inn[i][1] * top] as V2)); first.push(line.map((p, i) => [p[0] + inn[i][0] * low, p[1] + inn[i][1] * low] as V2));
  }
  for (const [sets, z, up] of [[caps, depth, 1], [first, 0, -1]] as const) { if (up < 0 && o.back === false) continue; const base = out.P.length / 3, V = sets.map(l => l.map(p => new THREE.Vector2(p[0], p[1]))), /* a corner as round as its edge draws together in one point: it counts once, or the holes are lost */ at0: number[] = [], tiny = Math.max(1e-7, Math.max(e, eb) * 0.06), once = V.map((l, k) => { const o = V.slice(0, k).reduce((n, q) => n + q.length, 0), had: THREE.Vector2[] = []; l.forEach((p, i) => { if (had.length && (p.distanceTo(had[had.length - 1]) < tiny || (i === l.length - 1 && p.distanceTo(had[0]) < tiny))) return; had.push(p); at0.push(o + i); }); return had; }), faces = THREE.ShapeUtils.triangulateShape(once[0], once.slice(1)).map(q => q.map(i => at0[i])); for (const p of sets.flat()) { out.P.push(p[0], p[1], z); out.N.push(0, 0, up); out.U.push(p[0], p[1]); } for (const [a, b, c] of faces) { const s = (V.flat()[b].x - V.flat()[a].x) * (V.flat()[c].y - V.flat()[a].y) - (V.flat()[b].y - V.flat()[a].y) * (V.flat()[c].x - V.flat()[a].x) > 0; if (s === up > 0) out.I.push(base + a, base + b, base + c); else out.I.push(base + a, base + c, base + b); } }
  return out;
}
/** A block with every edge and corner rounded, about its own middle. */
export const block = (w: number, h: number, d: number, r: number): Piece => { const e = Math.min(r, w * 0.499, h * 0.499, d * 0.499); if (!edges.full && e < Math.min(w, h, d) * 0.3) return moved(slab([[-w / 2 + e, -h / 2], [w / 2 - e, -h / 2], [w / 2, -h / 2 + e], [w / 2, h / 2 - e], [w / 2 - e, h / 2], [-w / 2 + e, h / 2], [-w / 2, h / 2 - e], [-w / 2, -h / 2 + e]], d, e, { both: true, steps: 1 }), at(0, 0, -d / 2)); return moved(slab(rect(w, h, e), d, e, { both: true, steps: e > Math.min(w, h, d) * 0.15 ? 6 : 3 }), at(0, 0, -d / 2)); };

/** A smooth way through points in space, evenly stepped. */
export function way(pts: V3[], steps: number, closed = false): THREE.Vector3[] { const p = pts.map(v).filter((q, i, l) => !i || q.distanceTo(l[i - 1]) > 1e-7); if (p.length < 2) return [p[0], p[0].clone().add(new THREE.Vector3(0, 1e-4, 0))]; const c = p.length > 2 ? new THREE.CatmullRomCurve3(p, closed, 'centripetal') : new THREE.LineCurve3(p[0], p[1]); const l = c.getSpacedPoints(steps); if (closed) l.pop(); return l; }
/** Straight runs with bends of one radius between them, as wire and pipe are bent. */
export function bent(pts: V3[], r: number, closed = false, fine = 14): THREE.Vector3[] {
  const L = pts.map(v), n = L.length, out: THREE.Vector3[] = [];
  L.forEach((b, i) => { if (!closed && (i === 0 || i === n - 1)) { out.push(b); return; } const a = L[(i + n - 1) % n], c = L[(i + 1) % n], u = a.clone().sub(b), w = c.clone().sub(b), la = u.length(), lc = w.length(); if (la < 1e-9 || lc < 1e-9) return; u.divideScalar(la); w.divideScalar(lc); const half = Math.acos(clamp(u.dot(w), -1, 1)) / 2, turn = Math.PI - 2 * half; if (turn < 0.03) { out.push(b); return; } const t = Math.min(r / Math.tan(half), la * 0.49, lc * 0.49), R = t * Math.tan(half), mid = u.clone().add(w).normalize(), o = b.clone().addScaledVector(mid, R / Math.sin(half)), p0 = b.clone().addScaledVector(u, t).sub(o), ax = p0.clone().cross(b.clone().addScaledVector(w, t).sub(o)).normalize(), k = Math.max(2, Math.ceil((turn * 180) / Math.PI / fine)); for (let q = 0; q <= k; q++) out.push(o.clone().add(p0.clone().applyAxisAngle(ax, (turn * q) / k))); });
  return out;
}
export interface TubeOptions { sides?: number; closed?: boolean; /** The bar's own section in metres (x across, y towards `up`), instead of a round. */ section?: V2[]; ends?: 'round' | 'flat' | 'open'; up?: V3; /** Turned round its own line, in degrees from start to end. */ twist?: number; /** Which ends one can look into: there it has a lip, a wall this thick and an inside. */ hollow?: [boolean, boolean]; wall?: number }
/** A bar along a way: round, or of any section, thicker and thinner along it. */
export function tube(path: V3[] | THREE.Vector3[], r: number | ((t: number) => number), o: TubeOptions = {}): Piece {
  const L = (path as (V3 | THREE.Vector3)[]).map(p => (Array.isArray(p) ? v(p) : p)), n = L.length, out: Piece = { P: [], N: [], U: [], I: [], S: [] }, size = typeof r === 'function' ? r : () => r, sec = o.section, m = sec ? sec.length : o.sides ?? 12, T = L.map((p, i) => { const a = o.closed ? L[(i + n - 1) % n] : L[Math.max(0, i - 1)], b = o.closed ? L[(i + 1) % n] : L[Math.min(n - 1, i + 1)]; return b.clone().sub(a).normalize(); });
  const ref = o.up ? v(o.up) : Math.abs(T[0].y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), B = ref.clone().addScaledVector(T[0], -ref.dot(T[0])).normalize(), ups: THREE.Vector3[] = [], cum = [0]; for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + L[i % n].distanceTo(L[i - 1]));
  for (let i = 0; i < n; i++) { if (o.up && i) { const want = ref.clone().addScaledVector(T[i], -ref.dot(T[i])); if (want.length() > 0.25) B.copy(want); } B.addScaledVector(T[i], -B.dot(T[i])).normalize(); ups.push(B.clone()); }
  if (o.closed && !o.up) { const last = ups[n - 1].clone().addScaledVector(T[0], -ups[n - 1].dot(T[0])).normalize(), off = Math.atan2(last.clone().cross(ups[0]).dot(T[0]), last.dot(ups[0])); ups.forEach((u, i) => u.applyAxisAngle(T[i], (off * i) / n)); }
  if (o.twist) ups.forEach((u, i) => u.applyAxisAngle(T[i], rad(o.twist!) * (cum[i] / cum[n - 1])));
  const line: V2[] = sec ?? circle(1, m), nor: V2[] = line.map((p, i) => { const a = line[(i + m - 1) % m], b = line[(i + 1) % m], x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }), peri = [0]; for (let i = 1; i <= m; i++) peri.push(peri[i - 1] + Math.hypot(line[i % m][0] - line[i - 1][0], line[i % m][1] - line[i - 1][1]));
  const sign = area(line) < 0 ? -1 : 1, X = new THREE.Vector3(), put = (p: THREE.Vector3, i: number, k: number, lean: number, tip: number) => { X.crossVectors(ups[i], T[i]); for (let j = 0; j <= m; j++) { const q = line[j % m], w = nor[j % m], s = k; out.P.push(p.x + (X.x * q[0] + ups[i].x * q[1]) * s, p.y + (X.y * q[0] + ups[i].y * q[1]) * s, p.z + (X.z * q[0] + ups[i].z * q[1]) * s); const nx = w[0] * sign * lean, ny = w[1] * sign * lean; out.N.push(X.x * nx + ups[i].x * ny + T[i].x * tip, X.y * nx + ups[i].y * ny + T[i].y * tip, X.z * nx + ups[i].z * ny + T[i].z * tip); out.U.push(peri[j] * (sec ? 1 : k), cum[Math.min(i, n)]); out.S!.push(cum[i], q[0] * s, q[1] * s); } };
  const rows: number[] = [], ends = o.closed ? 'open' : o.ends ?? 'flat', row = m + 1, K = (i: number) => (sec ? size(n > 1 ? cum[i] / cum[n - 1] : 0) || 0 : size(cum[i] / (cum[n - 1] || 1))), reach = (i: number) => (sec ? Math.min(...[0, 1].map(c => Math.max(...line.map(p => Math.abs(p[c]))))) : 1) * K(i);
  const cap = (i: number, s: number) => { const e = ends === 'round' ? reach(i) : reach(i) * 0.16, k0 = K(i), shrink = (q: number) => (ends === 'round' ? k0 * Math.cos(q) : k0 - (sec ? k0 : 1) * (sec ? 0.16 * (1 - Math.cos(q)) : e * (1 - Math.cos(q)))), list = ends === 'round' ? [0.35, 0.75, 1.1, 1.35, 1.52] : [0.4, 0.8, 1.2, Math.PI / 2]; return list.map(q => () => put(L[i].clone().addScaledVector(T[i], s * e * (Math.sin(q) - (ends === 'round' ? 0 : 1))), i, Math.max(1e-6, shrink(q)), Math.cos(q), s * Math.sin(q))); };
  const flatEnd = (i: number, s: number) => { const b = out.P.length / 3 - row, c = out.P.length / 3; for (let j = 0; j < row; j++) { const q = 3 * (b + j); out.P.push(out.P[q], out.P[q + 1], out.P[q + 2]); out.N.push(T[i].x * s, T[i].y * s, T[i].z * s); out.U.push(line[j % m][0], line[j % m][1]); out.S!.push(cum[i], line[j % m][0], line[j % m][1]); } const faces = THREE.ShapeUtils.triangulateShape(line.map(p => new THREE.Vector2(p[0], p[1])), []); for (const [x, y, z] of faces) if (s * sign > 0) out.I.push(c + x, c + y, c + z); else out.I.push(c + x, c + z, c + y); };
  // Where it is open: a rounded lip, and a wall's thickness in the inside of it, as far down as can be seen.
  const within = (i: number) => Math.max(K(i) * 0.3, K(i) - (sec ? (o.wall ?? 0.1) / Math.max(1e-6, reach(i) / K(i)) : o.wall ?? K(i) * 0.12)), far = (k: 0 | 1) => { const want = reach(k ? n - 1 : 0) * 7; let i = k ? n - 1 : 0; while ((k ? i > 1 : i < n - 2) && Math.abs(cum[i] - cum[k ? n - 1 : 0]) < want) i += k ? -1 : 1; return i; }, inside = (k: 0 | 1): (() => void)[] => { const e = k ? n - 1 : 0, s = k ? 1 : -1, a = K(e), b = within(e), h = (a - b) / 2, z = far(k), list: (() => void)[] = [0.5, 1, Math.PI / 2, 2.1, 2.7].map(q => () => put(L[e].clone().addScaledVector(T[e], s * h * Math.sin(q)), e, (a + b) / 2 + h * Math.cos(q), Math.cos(q), s * Math.sin(q))); for (let i = e; k ? i >= z : i <= z; i -= s) list.push(() => put(L[i], i, within(i), -1, 0)); list.push(() => { put(L[z], z, within(z), 0, s); const c = out.P.length / 3 - row, x = out.P.length / 3; out.P.push(L[z].x, L[z].y, L[z].z); out.N.push(T[z].x * s, T[z].y * s, T[z].z * s); out.U.push(0, 0); out.S!.push(cum[z], 0, 0); for (let j = 0; j < m; j++) if ((sign > 0) === !!k) out.I.push(x, c + j, c + j + 1); else out.I.push(x, c + j + 1, c + j); }); return list; };
  if (o.hollow?.[0]) inside(0).reverse().forEach(f => { rows.push(out.P.length / 3); f(); }); else if (ends !== 'open') { const list = cap(0, -1).reverse(); list.forEach((f, i) => { rows.push(out.P.length / 3); f(); if (!i) flatEnd(0, -1); }); }
  for (let i = 0; i < n; i++) { rows.push(out.P.length / 3); put(L[i], i, K(i), 1, 0); } if (o.closed) rows.push(rows[0]);
  if (o.hollow?.[1]) inside(1).forEach(f => { rows.push(out.P.length / 3); f(); }); else if (ends !== 'open') { cap(n - 1, 1).forEach(f => { rows.push(out.P.length / 3); f(); }); flatEnd(n - 1, 1); }
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < m; j++) { const a = rows[i] + j, b = rows[i + 1] + j; if (sign > 0) out.I.push(a, a + 1, b, a + 1, b + 1, b); else out.I.push(a, b, a + 1, a + 1, b, b + 1); }
  return out;
}
/** A straight bar between two points. */
export const rod = (a: V3, b: V3, r: number, sides = 10, end: TubeOptions['ends'] = 'flat', r2 = r): Piece => tube([a, b], r2 === r ? r : t => mix(r, r2, t), { sides, ends: end });

/** A surface through rows of points; with `thick` it has a back, `thick` behind it, and its edges are closed and rounded. */
export function grid(rows: (V3 | THREE.Vector3)[][], o: { loop?: boolean; thick?: number; flip?: boolean } = {}): Piece {
  const G = rows.map(r => r.map(p => (Array.isArray(p) ? v(p) : p))), R = G.length, C = G[0].length, W = o.loop ? C + 1 : C, g = (i: number, j: number) => G[clamp(i, 0, R - 1)][o.loop ? (j + C) % C : clamp(j, 0, C - 1)], out = none(), s = o.flip ? -1 : 1, t = o.thick ?? 0;
  const nor = G.map((r, i) => Array.from({ length: W }, (_, j) => { const n = g(i, j + 1).clone().sub(g(i, j - 1)).cross(g(i + 1, j).clone().sub(g(i - 1, j))).multiplyScalar(s); return n.lengthSq() > 1e-24 ? n.normalize() : new THREE.Vector3(0, 1, 0); })), us: number[][] = [], vs: number[][] = [];
  for (let i = 0; i < R; i++) { us.push([0]); vs.push([]); for (let j = 0; j < W; j++) { if (j) us[i].push(us[i][j - 1] + g(i, j).distanceTo(g(i, j - 1))); vs[i].push(i ? vs[i - 1][j] + g(i, j).distanceTo(g(i - 1, j)) : 0); } }
  const side = (k: number) => { const b = out.P.length / 3; for (let i = 0; i < R; i++) for (let j = 0; j < W; j++) { const p = g(i, j), n = nor[i][j]; out.P.push(p.x - n.x * k, p.y - n.y * k, p.z - n.z * k); const f = k ? -1 : 1; out.N.push(n.x * f, n.y * f, n.z * f); out.U.push(us[i][j], vs[i][j]); } for (let i = 0; i + 1 < R; i++) for (let j = 0; j + 1 < W; j++) { const a = b + i * W + j, c = a + W; if ((s > 0) === !k) out.I.push(a, a + 1, c, a + 1, c + 1, c); else out.I.push(a, c, a + 1, a + 1, c, c + 1); } };
  side(0); if (!t) return out; side(t);
  const edge = (list: [number, number][], outOf: (i: number, j: number) => THREE.Vector3) => { const b = out.P.length / 3, K = 4; for (const [i, j] of list) { const p = g(i, j), n = nor[i][j], e = outOf(i, j); for (let k = 0; k <= K; k++) { const q = Math.PI * (k / K), c = Math.cos(q), d = Math.sin(q), x = p.clone().addScaledVector(n, -t / 2 + (t / 2) * c).addScaledVector(e, (t / 2) * d); out.P.push(x.x, x.y, x.z); out.N.push(n.x * c + e.x * d, n.y * c + e.y * d, n.z * c + e.z * d); out.U.push(k * t * 0.4, us[i][j] + vs[i][j]); } } for (let a = 0; a + 1 < list.length; a++) for (let k = 0; k < K; k++) { const p = b + a * (K + 1) + k, q = p + K + 1, A = new THREE.Vector3().fromArray(out.P, 3 * p), n = new THREE.Vector3().fromArray(out.P, 3 * q).sub(A).cross(new THREE.Vector3().fromArray(out.P, 3 * (p + 1)).sub(A)); if (n.dot(new THREE.Vector3().fromArray(out.N, 3 * p + 3)) + n.dot(new THREE.Vector3().fromArray(out.N, 3 * p)) > 0) out.I.push(p, q, p + 1, p + 1, q, q + 1); else out.I.push(p, p + 1, q, p + 1, q + 1, q); } };
  const away = (i: number, j: number, di: number, dj: number) => { const d = g(i, j).clone().sub(g(i - di, j - dj)); return d.lengthSq() > 1e-20 ? d.normalize() : new THREE.Vector3(); }, across = Array.from({ length: W }, (_, j) => j), down = Array.from({ length: R }, (_, i) => i);
  edge(across.map(j => [0, j]), (i, j) => away(i, j, -1, 0)); edge(across.map(j => [R - 1, j]), (i, j) => away(i, j, 1, 0)); if (!o.loop) { edge(down.map(i => [i, 0]), (i, j) => away(i, j, 0, -1)); edge(down.map(i => [i, C - 1]), (i, j) => away(i, j, 0, 1)); }
  return out;
}
/** Points round a coil about +Y. */
export const coil = (r: number, h: number, turns: number, per = 18, r2 = r): V3[] => Array.from({ length: Math.ceil(turns * per) + 1 }, (_, i, a: unknown[] = Array(Math.ceil(turns * per) + 1)) => { const t = i / (a.length - 1), q = t * turns * TAU, k = mix(r, r2, t); return [k * Math.cos(q), h * t, k * Math.sin(q)] as V3; });
/** A way that hangs from one point to another, `slack` longer than straight, and lies on the ground where it meets it. */
export function hang(a: V3, b: V3, slack: number, floor = -Infinity, n = 24): V3[] { const l = Math.hypot(b[0] - a[0], b[2] - a[2]), d = Math.hypot(l, b[1] - a[1]) * slack; return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [mix(a[0], b[0], t), Math.max(floor, mix(a[1], b[1], t) - 4 * d * t * (1 - t)), mix(a[2], b[2], t)] as V3; }); }
/** A cast or carved arm along a way: at each place as wide and as high as is said, round (square 0) or blocky (1) in section, its ends rounded over. With `wall` it is a pipe, open at both ends. */
export function limb(path: V3[], sizes: V2[], o: { square?: number; up?: V3; round?: number; wall?: number; sides?: number; per?: number; /** Which ends one can look into, and how thick the wall is there. */ hollow?: [boolean, boolean]; lip?: number } = {}): Piece {
  const n = Math.max(6, (path.length - 1) * (o.per ?? (edges.full ? 9 : 6))), L = way(path, n), k = o.sides ?? (edges.full ? 32 : 18), e = mix(1, 0.24, clamp(o.square ?? 0.3, 0, 1)), wide = (t: number, c: 0 | 1) => { const f = t * (sizes.length - 1), i = Math.min(sizes.length - 2, Math.floor(f)), u = f - i; if (sizes.length < 2) return sizes[0][c]; const p = sizes.map(s => s[c]), a = p[Math.max(0, i - 1)], b = p[i], d = p[i + 1], g = p[Math.min(p.length - 1, i + 2)], m1 = (d - a) / 2, m2 = (g - b) / 2, u2 = u * u, u3 = u2 * u; return Math.max(Math.min(b, d) * 0.92, Math.min(Math.max(b, d) * 1.08, (2 * u3 - 3 * u2 + 1) * b + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * d + (u3 - u2) * m2)); };
  const T = L.map((_, i) => L[Math.min(n, i + 1)].clone().sub(L[Math.max(0, i - 1)]).normalize()), up = o.up ? v(o.up) : Math.abs(T[0].y) > 0.85 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), B = up.clone(), rows: THREE.Vector3[][] = [], tips: [number, THREE.Vector3][] = [], ups = L.map((_, i) => B.addScaledVector(T[i], -B.dot(T[i])).normalize().clone());
  const row = (i: number, s: number, off: number) => { const p = L[i].clone().addScaledVector(T[i], off), X = ups[i].clone().cross(T[i]), w = (wide(i / n, 0) / 2) * s, h = (wide(i / n, 1) / 2) * s; rows.push(Array.from({ length: k }, (_, j) => { const q = (TAU * j) / k, c = Math.cos(q), d = Math.sin(q); return p.clone().addScaledVector(X, w * Math.sign(c) * Math.abs(c) ** e).addScaledVector(ups[i], h * Math.sign(d) * Math.abs(d) ** e); })); };
  // Open like a boot's top or a sleeve: over the lip and down the inside, to a floor no longer seen.
  const inside = (k: 0 | 1): void => { const e = k ? n : 0, s = k ? 1 : -1, half = (i: number) => Math.min(wide(i / n, 0), wide(i / n, 1)) / 2, t = Math.min(o.lip ?? half(e) * 0.12, half(e) * 0.5), in1 = (i: number) => 1 - t / Math.max(half(i), t * 1.6), list: (() => void)[] = [0.5, 1, Math.PI / 2, 2.1, 2.7].map(q => () => row(e, 1 - (t / half(e)) * (1 - Math.cos(q)) * 0.5, s * (t / 2) * Math.sin(q))), z = k ? Math.floor(n * 0.35) : Math.ceil(n * 0.65); for (let i = e; k ? i >= z : i <= z; i -= s) list.push(() => row(i, in1(i), 0)); if (k) { for (const f of list) f(); tips.push([rows.length - 1, T[z].clone()]); } else { tips.push([0, T[z].clone().negate()]); for (const f of list.reverse()) f(); } };
  for (let i = 0; i <= n; i++) { const r = Math.min(wide(i / n, 0), wide(i / n, 1)) * 0.5 * (o.round ?? 0.5), ends = o.round === 0 ? [] : [1.555, 1.35, 1.05, 0.7, 0.35]; if (!i && o.hollow?.[0]) inside(0); else if (!i && !o.wall) { tips.push([rows.length, T[0].clone().negate()]); for (const q of ends) row(0, 1 - (r / (Math.min(wide(0, 0), wide(0, 1)) * 0.5)) * (1 - Math.cos(q)), -r * Math.sin(q)); } row(i, 1, 0); if (i === n && o.hollow?.[1]) inside(1); else if (i === n && !o.wall) { for (const q of [...ends].reverse()) row(n, 1 - (r / (Math.min(wide(1, 0), wide(1, 1)) * 0.5)) * (1 - Math.cos(q)), r * Math.sin(q)); tips.push([rows.length - 1, T[n].clone()]); } }
  const g = grid(rows, { loop: true, ...(o.wall ? { thick: o.wall } : {}) }); if (o.wall) return g;
  for (const [i, way0] of tips) { const b = g.P.length / 3, c = rows[i].reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(k); for (const p of [c, ...rows[i]]) { g.P.push(p.x, p.y, p.z); g.N.push(way0.x, way0.y, way0.z); g.U.push(0, 0); } for (let j = 0; j < k; j++) { const x = b + 1 + j, y = b + 1 + ((j + 1) % k); if (i) g.I.push(b, x, y); else g.I.push(b, y, x); } } return g;
}
/** A piece bent by a rule for its points; its shading follows. */
export function warp(p: Piece, f: (x: number, y: number, z: number) => V3): Piece {
  const P = new Array<number>(p.P.length), N = new Array<number>(p.N.length), e = 1e-5; for (let i = 0; i < p.P.length; i += 3) { const x = p.P[i], y = p.P[i + 1], z = p.P[i + 2], o = f(x, y, z), a = f(x + e, y, z), b = f(x, y + e, z), c = f(x, y, z + e), A = [0, 1, 2].map(k => (a[k] - o[k]) / e), B = [0, 1, 2].map(k => (b[k] - o[k]) / e), C = [0, 1, 2].map(k => (c[k] - o[k]) / e), X = (u: number[], w: number[]) => [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], bc = X(B, C), ca = X(C, A), ab = X(A, B), n = [0, 1, 2].map(k => p.N[i] * bc[k] + p.N[i + 1] * ca[k] + p.N[i + 2] * ab[k]), l = Math.hypot(n[0], n[1], n[2]) || 1; for (let k = 0; k < 3; k++) { P[i + k] = o[k]; N[i + k] = n[k] / l; } }
  return { P, N, U: p.U, I: p.I, S: p.S ?? p.P };
}
/** A stuffed block: a cushion, a bag, a seat. Its faces swell by `puff`, its edges are round. */
export function pillow(w: number, h: number, d: number, r: number, puff: number, n = 18): Piece {
  const out = none(), H = [w / 2, h / 2, d / 2], e = Math.min(r, ...H.map(x => x * 0.98)); for (let f = 0; f < 6; f++) { const a = f >> 1, s = f % 2 ? -1 : 1, b = (a + 1) % 3, c = (a + 2) % 3, o = out.P.length / 3, cut = (k: number, x: number) => { const t = (k / n) * 2 - 1, i = Math.min(0.42, (e * 0.9) / x); return t < -1 + i ? t : t > 1 - i ? t : t; }; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const p = [0, 0, 0], q = (t: number) => Math.sign(t) * Math.abs(t) ** 0.85; p[a] = s * H[a]; p[b] = q(cut(i, H[b])) * H[b]; p[c] = q(cut(j, H[c])) * H[c]; const inn = p.map((x, k) => clamp(x, -H[k] + e, H[k] - e)), g = p.map((x, k) => x - inn[k]), l = Math.hypot(g[0], g[1], g[2]) || 1; for (let k = 0; k < 3; k++) { out.P.push(inn[k] + (g[k] / l) * e); out.N.push(g[k] / l); } out.U.push(p[b], p[c]); if (i < n && j < n) { const x = o + i * (n + 1) + j, y = x + n + 1; if (s > 0) out.I.push(x, y, x + 1, x + 1, y, y + 1); else out.I.push(x, x + 1, y, x + 1, y + 1, y); } } }
  const swell = (u: number, t: number) => Math.max(0, 1 - u * u) ** 0.8 * Math.max(0, 1 - t * t) ** 0.8; return warp(out, (x, y, z) => [x + Math.sign(x) * puff * swell(y / H[1], z / H[2]) * Math.abs(x / H[0]) ** 3, y + Math.sign(y) * puff * swell(x / H[0], z / H[2]) * Math.abs(y / H[1]) ** 3, z + Math.sign(z) * puff * swell(x / H[0], y / H[1]) * Math.abs(z / H[2]) ** 3]);
}
/** Laid down from standing in XY: what was extruded towards +Z now goes up. */
export const LAY = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
/** The same piece with no side of a triangle longer than `most`: so that it can be bent. A side two triangles share is cut in both or in neither. */
export function finely(p: Piece, most: number): Piece {
  const P = [...p.P], N = [...p.N], U = [...p.U], E = p.E ? [...p.E] : null; let I = [...p.I]; for (let r = 0; r < 6; r++) { const mid = new Map<string, number>(), out: number[] = []; let cut = false; const half = (a: number, b: number): number => { const k = a < b ? `${a}|${b}` : `${b}|${a}`, had = mid.get(k); if (had !== undefined) return had; const n = P.length / 3; for (let c = 0; c < 3; c++) { P.push((P[3 * a + c] + P[3 * b + c]) / 2); N.push((N[3 * a + c] + N[3 * b + c]) / 2); } for (let c = 0; c < 2; c++) U.push(((U[2 * a + c] ?? 0) + (U[2 * b + c] ?? 0)) / 2); if (E) E.push((E[a] + E[b]) / 2); mid.set(k, n); return n; }, long = (a: number, b: number) => Math.hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1], P[3 * a + 2] - P[3 * b + 2]) > most;
    for (let i = 0; i < I.length; i += 3) { const v3 = [I[i], I[i + 1], I[i + 2]], L = [0, 1, 2].map(k => long(v3[k], v3[(k + 1) % 3])), n = L.filter(Boolean).length; if (!n) { out.push(...v3); continue; } cut = true; const k = n === 3 ? 0 : n === 1 ? L.indexOf(true) : (L.indexOf(false) + 1) % 3, [a, b, c] = [v3[k], v3[(k + 1) % 3], v3[(k + 2) % 3]], ab = half(a, b); if (n === 1) out.push(a, ab, c, ab, b, c); else { const bc = half(b, c); if (n === 2) out.push(ab, b, bc, a, ab, bc, a, bc, c); else { const ca = half(c, a); out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); } } } I = out; if (!cut || I.length > 90000) break; }
  return { P, N, U, I, ...(E ? { E } : {}) };
}
