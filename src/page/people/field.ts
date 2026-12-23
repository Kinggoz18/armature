// A shape as a distance, and the skin drawn over it. geo.form meshes with one cell all over; a face wants two thirds of a millimetre at the
// lids and four at the back of the head, a hem has to be cut clean, and cloth has to know how far it is from the arm it hangs on. So people
// are made from solids that can each say how far a point is from them: limbs that swell and taper along a curve, balls, blocks, and
// whatever else gives a distance (a skull read from a table, a lid). They melt into each other in the order given.
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

export type V3 = [number, number, number];
export type Box = [number, number, number, number, number, number];
/** Something solid: how far a point is from it (below nothing inside), the box it fills, how softly it melts into what came before it. */
export interface Solid {
  d(x: number, y: number, z: number): number; box: Box; k: number; cut?: boolean;
  /** The same, good only within r of a point and quicker there; null when it is further off than that. */
  near?(x: number, y: number, z: number, r: number): Solid | null;
}
export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
export const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
/** A hump: 1 at the middle, falling to nothing over about twice its width. */
export const hump = (x: number, w: number): number => Math.exp(-(x * x) / (w * w));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const add3 = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot3 = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len3 = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const unit3 = (a: V3): V3 => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** What is left of a smooth union: the lower of the two, with the corner between them filled over k. */
const melt = (a: number, b: number, k: number): number => { const m = a < b ? a : b; if (k <= 0) return m; const h = k - Math.abs(a - b); return h > 0 ? m - (h * h) / (4 * k) : m; };
export function field(list: readonly Solid[], x: number, y: number, z: number): number {
  let d = 1e3;
  for (let i = 0; i < list.length; i++) { const s = list[i], q = s.d(x, y, z); d = s.cut ? -melt(-d, q, s.k) : melt(d, q, s.k); }
  return d;
}

export type Radius = number | [number, number];
const SUB = 3;
/** A limb with two points: straight, so that the nearest place on it needs no search. */
function bar(p: V3, q: V3, a: [number, number], b: [number, number], up: V3, flat: boolean, k0?: number, cut?: boolean): Solid {
  const [ax, ay, az] = p, ux = q[0] - ax, uy = q[1] - ay, uz = q[2] - az, inv = 1 / (ux * ux + uy * uy + uz * uz || 1e-12), most = Math.max(a[0], a[1], b[0], b[1]), k = k0 ?? most * 0.5; let s = cross3([ux, uy, uz], up); if (len3(s) < 0.08 * Math.sqrt(1 / inv)) s = Math.abs(uy) > Math.abs(ux) ? [1, 0, 0] : [0, 0, 1]; const e = dot3(s, [ux, uy, uz]) * inv, [sx, sy, sz] = unit3([s[0] - ux * e, s[1] - uy * e, s[2] - uz * e]), a0 = a[0], a1 = b[0] - a[0], b0 = a[1], b1 = b[1] - a[1];
  return { k, cut, box: [Math.min(ax, q[0]) - most, Math.min(ay, q[1]) - most, Math.min(az, q[2]) - most, Math.max(ax, q[0]) + most, Math.max(ay, q[1]) + most, Math.max(az, q[2]) + most], d(x, y, z) {
    const px = x - ax, py = y - ay, pz = z - az; let h = (px * ux + py * uy + pz * uz) * inv; h = h < 0 ? 0 : h > 1 ? 1 : h; const dx = px - ux * h, dy = py - uy * h, dz = pz - uz * h, r2 = dx * dx + dy * dy + dz * dz, ra = a0 + a1 * h; if (!flat) return Math.sqrt(r2) - ra; const rb = b0 + b1 * h, t = dx * sx + dy * sy + dz * sz, t2 = t * t, o2 = r2 > t2 ? r2 - t2 : 0, A = 1 / (ra * ra), B = 1 / (rb * rb), m = Math.sqrt(t2 * A + o2 * B); return m < 1e-3 ? -Math.min(ra, rb) : (m * (m - 1)) / Math.sqrt(t2 * A * A + o2 * B * B);
  } };
}
/** A limb: the points it runs through and how thick it is at each, one radius or [across, through]. `up` is what "across" is square to. */
export function limb(path: V3[], r: Radius[], o: { k?: number; up?: V3; cut?: boolean } = {}): Solid {
  const n = path.length - 1, C = new Float64Array(n * 32), pair = (i: number): [number, number] => { const v = r[Math.min(i, r.length - 1)]; return Array.isArray(v) ? v : [v, v]; }, up = o.up ?? [0, 1, 0], flat = r.some(v => Array.isArray(v) && Math.abs(v[0] - v[1]) > 1e-6);
  const P = (i: number): V3 => (i < 0 ? sub3(add3(path[0], path[0]), path[1]) : i > n ? sub3(add3(path[n], path[n]), path[n - 1]) : path[i]), gap = (i: number) => Math.max(1e-6, Math.sqrt(len3(sub3(P(i + 1), P(i)))));
  if (n === 1) return bar(path[0], path[1], pair(0), pair(1), up, flat, o.k, o.cut);
  let last: V3 | null = null; const side = (i: number): V3 => { const t = sub3(P(i + 1), P(i - 1)); let s = cross3(t, up); if (len3(s) < 0.08 * len3(t)) s = last ?? (Math.abs(t[1]) > Math.abs(t[0]) ? [1, 0, 0] : [0, 0, 1]); s = add3(s, t, -dot3(s, t) / Math.max(1e-12, dot3(t, t))); if (last && dot3(s, last) < 0) s = [-s[0], -s[1], -s[2]]; return (last = unit3(s)); }, S = path.map((_, i) => side(i));
  const slope = (i: number, q: 0 | 1) => { if (i <= 0 || i >= n) return i <= 0 ? pair(1)[q] - pair(0)[q] : pair(n)[q] - pair(n - 1)[q]; const a = pair(i)[q] - pair(i - 1)[q], b = pair(i + 1)[q] - pair(i)[q]; return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  let most = 0; const box: Box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) {
    const g0 = gap(i - 1), g1 = gap(i), g2 = gap(i + 1), p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2), a = pair(i), b = pair(i + 1), put = (o2: number, v0: number, v1: number, m0: number, m1: number) => { C[32 * i + o2] = v0; C[32 * i + o2 + 1] = m0; C[32 * i + o2 + 2] = 3 * (v1 - v0) - 2 * m0 - m1; C[32 * i + o2 + 3] = 2 * (v0 - v1) + m0 + m1; };
    for (let q = 0; q < 3; q++) { put(4 * q, p1[q], p2[q], ((p1[q] - p0[q]) / g0 - (p2[q] - p0[q]) / (g0 + g1) + (p2[q] - p1[q]) / g1) * g1, ((p2[q] - p1[q]) / g1 - (p3[q] - p1[q]) / (g1 + g2) + (p3[q] - p2[q]) / g2) * g1); put(20 + 4 * q, S[i][q], S[i + 1][q], S[i + 1][q] - S[i][q], S[i + 1][q] - S[i][q]); }
    put(12, a[0], b[0], slope(i, 0), slope(i + 1, 0)); put(16, a[1], b[1], slope(i, 1), slope(i + 1, 1));
  }
  // Straight stretches between points along the curve: enough to find the nearest place, which is then put right on the curve itself.
  const M = n * SUB, Q = new Float64Array((M + 1) * 4); for (let j = 0; j <= M; j++) { const i = Math.min(n - 1, Math.floor(j / SUB)), t = j / SUB - i, c = 32 * i, at = (o2: number) => C[c + o2] + t * (C[c + o2 + 1] + t * (C[c + o2 + 2] + t * C[c + o2 + 3])), R = Math.max(at(12), at(16)); Q[4 * j] = at(0); Q[4 * j + 1] = at(4); Q[4 * j + 2] = at(8); Q[4 * j + 3] = (at(12) + at(16)) / 2; most = Math.max(most, R); for (let q = 0; q < 3; q++) { box[q] = Math.min(box[q], Q[4 * j + q] - R); box[q + 3] = Math.max(box[q + 3], Q[4 * j + q] + R); } }
  const E = new Float64Array(M * 9); for (let j = 0; j < M; j++) { const o2 = 4 * j, ux = Q[o2 + 4] - Q[o2], uy = Q[o2 + 5] - Q[o2 + 1], uz = Q[o2 + 6] - Q[o2 + 2], L = ux * ux + uy * uy + uz * uz; E.set([Q[o2], Q[o2 + 1], Q[o2 + 2], ux, uy, uz, L > 0 ? 1 / L : 0, Q[o2 + 3], Q[o2 + 7] - Q[o2 + 3]], 9 * j); }
  const measure = (x: number, y: number, z: number, j0: number, j1: number): number => {
    let best = 1e9, bj = j0, bh = 0;
    for (let j = j0, o2 = 9 * j0; j < j1; j++, o2 += 9) { const px = x - E[o2], py = y - E[o2 + 1], pz = z - E[o2 + 2], ux = E[o2 + 3], uy = E[o2 + 4], uz = E[o2 + 5]; let h = (px * ux + py * uy + pz * uz) * E[o2 + 6]; h = h < 0 ? 0 : h > 1 ? 1 : h; const dx = px - ux * h, dy = py - uy * h, dz = pz - uz * h, d = Math.sqrt(dx * dx + dy * dy + dz * dz) - E[o2 + 7] - E[o2 + 8] * h; if (d < best) { best = d; bj = j; bh = h; } }
    let u = (bj + bh) / SUB, i = u >= n ? n - 1 : Math.floor(u), t = u - i, c = 32 * i, dx = 0, dy = 0, dz = 0;
    for (let s = 0; ; s++) {
      dx = x - (C[c] + t * (C[c + 1] + t * (C[c + 2] + t * C[c + 3]))); dy = y - (C[c + 4] + t * (C[c + 5] + t * (C[c + 6] + t * C[c + 7]))); dz = z - (C[c + 8] + t * (C[c + 9] + t * (C[c + 10] + t * C[c + 11]))); if (s === 1) break;
      const vx = C[c + 1] + t * (2 * C[c + 2] + 3 * t * C[c + 3]), vy = C[c + 5] + t * (2 * C[c + 6] + 3 * t * C[c + 7]), vz = C[c + 9] + t * (2 * C[c + 10] + 3 * t * C[c + 11]), wx = 2 * C[c + 2] + 6 * t * C[c + 3], wy = 2 * C[c + 6] + 6 * t * C[c + 7], wz = 2 * C[c + 10] + 6 * t * C[c + 11], vv = vx * vx + vy * vy + vz * vz, den = Math.max(0.35 * vv, vv - dx * wx - dy * wy - dz * wz), st = clamp((dx * vx + dy * vy + dz * vz) / (den || 1), -0.3, 0.3); u = clamp(i + t + st, 0, n); i = u >= n ? n - 1 : Math.floor(u); t = u - i; c = 32 * i;
    }
    const a = C[c + 12] + t * (C[c + 13] + t * (C[c + 14] + t * C[c + 15])), q = dx * dx + dy * dy + dz * dz; if (!flat) return Math.sqrt(q) - a;
    const b = C[c + 16] + t * (C[c + 17] + t * (C[c + 18] + t * C[c + 19])), sx = C[c + 20] + t * (C[c + 21] + t * (C[c + 22] + t * C[c + 23])), sy = C[c + 24] + t * (C[c + 25] + t * (C[c + 26] + t * C[c + 27])), sz = C[c + 28] + t * (C[c + 29] + t * (C[c + 30] + t * C[c + 31])), s = dx * sx + dy * sy + dz * sz, s2 = (s * s) / (sx * sx + sy * sy + sz * sz), r2 = Math.max(0, q - s2), a2 = a * a, b2 = b * b, k0 = Math.sqrt(s2 / a2 + r2 / b2); return k0 < 1e-3 ? -Math.min(a, b) : (k0 * (k0 - 1)) / Math.sqrt(s2 / (a2 * a2) + r2 / (b2 * b2));
  };
  const k = o.k ?? most * 0.5, part = (j0: number, j1: number): Solid => ({
    d: (x, y, z) => measure(x, y, z, j0, j1), box, k, cut: o.cut,
    near(x, y, z, r) {
      if (j1 - j0 < 2) { const d = measure(x, y, z, j0, j1); return d > r + k + 0.25 * most ? null : this; } let lo = 1e9; for (let j = j0, o2 = 9 * j0; j < j1; j++, o2 += 9) { const px = x - E[o2], py = y - E[o2 + 1], pz = z - E[o2 + 2], ux = E[o2 + 3], uy = E[o2 + 4], uz = E[o2 + 5]; let h = (px * ux + py * uy + pz * uz) * E[o2 + 6]; h = h < 0 ? 0 : h > 1 ? 1 : h; const dx = px - ux * h, dy = py - uy * h, dz = pz - uz * h, d = Math.sqrt(dx * dx + dy * dy + dz * dz) - E[o2 + 7] - E[o2 + 8] * h; ds[j] = d; if (d < lo) lo = d; }
      if (lo > r + k + 0.25 * most) return null; let a = j1, b = j0; for (let j = j0; j < j1; j++) if (ds[j] <= lo + 1.8 * r) { if (j < a) a = j; b = j + 1; } return b - a >= j1 - j0 ? this : part(a, b);
    },
  }), ds = new Float64Array(M); return part(0, M);
}

/** Three directions that turn with a bone: columns are its own x, y and z. */
export type Turn = [V3, V3, V3];
export const UPRIGHT: Turn = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** Turned by degrees about x, then y, then z of the thing itself (the order of a head: leaning, turned, nodding). */
export function turned(x: number, y = 0, z = 0): Turn {
  const [a, b, c] = [x, y, z].map(v => (v * Math.PI) / 180), [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  return [[cb * cc + sb * sa * sc, ca * sc, -sb * cc + cb * sa * sc], [-cb * sc + sb * sa * cc, ca * cc, sb * sc + cb * sa * cc], [sb * ca, -sa, cb * ca]];
}
export const by = (m: Turn, v: V3): V3 => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]];
export const back = (m: Turn, v: V3): V3 => [dot3(m[0], v), dot3(m[1], v), dot3(m[2], v)];
export const both = (a: Turn, b: Turn): Turn => [by(a, b[0]), by(a, b[1]), by(a, b[2])];
export const inverse = (m: Turn): Turn => [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]];

/** A ball with three half sizes, turned any way; square 0 to 1 makes a rounded block of it. */
export function ball(at: V3, size: V3, o: { k?: number; turn?: Turn; cut?: boolean; square?: number } = {}): Solid {
  const [X, Y, Z] = o.turn ?? UPRIGHT, [a, b, c] = size, [ax, ay, az] = at, least = Math.min(a, b, c), half = [0, 1, 2].map(i => (o.square ? Math.abs(X[i]) * a + Math.abs(Y[i]) * b + Math.abs(Z[i]) * c : Math.hypot(X[i] * a, Y[i] * b, Z[i] * c))), box: Box = [ax - half[0], ay - half[1], az - half[2], ax + half[0], ay + half[1], az + half[2]], k = o.k ?? least * 0.5;
  if (o.square) { const r = least * (1 - o.square); return { box, k, cut: o.cut, d(x, y, z) { const px = x - ax, py = y - ay, pz = z - az, u = Math.abs(X[0] * px + X[1] * py + X[2] * pz) - a + r, v = Math.abs(Y[0] * px + Y[1] * py + Y[2] * pz) - b + r, w = Math.abs(Z[0] * px + Z[1] * py + Z[2] * pz) - c + r, ou = u > 0 ? u : 0, ov = v > 0 ? v : 0, ow = w > 0 ? w : 0; return Math.sqrt(ou * ou + ov * ov + ow * ow) + Math.min(Math.max(u, v, w), 0) - r; } }; }
  const a2 = 1 / (a * a), b2 = 1 / (b * b), c2 = 1 / (c * c);
  return { box, k, cut: o.cut, d(x, y, z) { const px = x - ax, py = y - ay, pz = z - az, u = X[0] * px + X[1] * py + X[2] * pz, v = Y[0] * px + Y[1] * py + Y[2] * pz, w = Z[0] * px + Z[1] * py + Z[2] * pz, uu = u * u * a2, vv = v * v * b2, ww = w * w * c2, k0 = Math.sqrt(uu + vv + ww); return k0 < 1e-3 ? -least : (k0 * (k0 - 1)) / Math.sqrt(uu * a2 + vv * b2 + ww * c2); } };
}
/** A solid made in a frame of its own (a head, a hand) and to its own scale, put where that frame stands. */
export function placed(s: Solid, turn: Turn, at: V3, size = 1): Solid {
  if (size !== 1) { const g = scaled(s, size); return placed(g, turn, at); }
  const [X, Y, Z] = turn, [ax, ay, az] = at, c: V3 = [(s.box[0] + s.box[3]) / 2, (s.box[1] + s.box[4]) / 2, (s.box[2] + s.box[5]) / 2], h: V3 = [(s.box[3] - s.box[0]) / 2, (s.box[4] - s.box[1]) / 2, (s.box[5] - s.box[2]) / 2], m = add3(at, by(turn, c)), e = [0, 1, 2].map(i => Math.abs(X[i]) * h[0] + Math.abs(Y[i]) * h[1] + Math.abs(Z[i]) * h[2]);
  const wrap = (q: Solid): Solid => ({ k: q.k, cut: q.cut, box: [m[0] - e[0], m[1] - e[1], m[2] - e[2], m[0] + e[0], m[1] + e[1], m[2] + e[2]], d(x, y, z) { const px = x - ax, py = y - ay, pz = z - az; return q.d(X[0] * px + X[1] * py + X[2] * pz, Y[0] * px + Y[1] * py + Y[2] * pz, Z[0] * px + Z[1] * py + Z[2] * pz); } });
  const whole = (t: Solid): Solid => { const out = wrap(t); if (t.near) out.near = (x, y, z, r) => { const p = back(turn, [x - ax, y - ay, z - az]), q = t.near!(p[0], p[1], p[2], r); return q ? (q === t ? out : whole(q)) : null; }; return out; }; return whole(s);
}

/** The same solid at another size. */
export function scaled(s: Solid, f: number): Solid {
  const g = 1 / f, wrap = (q: Solid): Solid => ({ k: q.k * f, cut: q.cut, box: q.box.map(v => v * f) as Box, d: (x, y, z) => q.d(x * g, y * g, z * g) * f }), whole = (t: Solid): Solid => { const out = wrap(t); if (t.near) out.near = (x, y, z, r) => { const q = t.near!(x * g, y * g, z * g, r * g); return q ? (q === t ? out : whole(q)) : null; }; return out; }; return whole(s);
}

/** The way out of the skin at a point (not of length one). */
export function slope(list: readonly Solid[], x: number, y: number, z: number, e: number): V3 {
  const a = field(list, x + e, y - e, z - e), b = field(list, x - e, y - e, z + e), c = field(list, x - e, y + e, z - e), d = field(list, x + e, y + e, z + e), k = 1 / (4 * e); return [(a - b - c + d) * k, (-a - b + c + d) * k, (-a + b - c + d) * k];
}
/** Those of the solids that matter within r of a point. */
export function around(list: readonly Solid[], x: number, y: number, z: number, r: number): Solid[] {
  const out: Solid[] = []; for (const s of list) { const b = s.box, dx = Math.max(b[0] - x, x - b[3], 0), dy = Math.max(b[1] - y, y - b[4], 0), dz = Math.max(b[2] - z, z - b[5], 0); if (dx * dx + dy * dy + dz * dz > (r + s.k) ** 2) continue; const q = s.near ? s.near(x, y, z, r) : s; if (q) out.push(q); } return out;
}
/** A point brought onto the skin, and the way out there. */
export function onto(list: readonly Solid[], p: V3, e = 0.0004, steps = 4): { at: V3; out: V3 } {
  let q: V3 = [...p], n: V3 = [0, 1, 0]; for (let i = 0; i < steps; i++) { const g = slope(list, q[0], q[1], q[2], e), l2 = Math.max(0.04, dot3(g, g)), d = field(list, q[0], q[1], q[2]); q = add3(q, g, -d / l2); n = g; if (Math.abs(d) < 2e-5) break; } return { at: q, out: unit3(n) };
}

/** How far everything is from the solids, on a coarse grid: quick to ask, for cloth that falls on them and for the shade in hollows. */
export class Volume {
  readonly o: V3; readonly n: V3; readonly box: Box; readonly cell: number; readonly band: number; readonly D: Float32Array; private readonly inv: number;
  constructor(solids: readonly Solid[], box: Box, cell: number, band: number, from?: Volume) {
    const n = [0, 1, 2].map(i => Math.max(4, Math.ceil((box[i + 3] - box[i]) / cell) + 1)) as V3, [nx, ny, nz] = n; this.o = [box[0], box[1], box[2]]; this.n = n; this.box = box; this.cell = cell; this.band = band; this.inv = 1 / cell; const D = (this.D = from ? from.D.slice() : new Float32Array(nx * ny * nz).fill(band)), B = 4, r = (cell * B * Math.sqrt(3)) / 2;
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      const cx = box[0] + (i + 1.5) * cell, cy = box[1] + (j + 1.5) * cell, cz = box[2] + (k + 1.5) * cell, list = around(solids, cx, cy, cz, r + band); if (!list.length) continue; const d0 = field(list, cx, cy, cz), i1 = Math.min(nx, i + B), j1 = Math.min(ny, j + B), k1 = Math.min(nz, k + B);
      if (d0 > r * 1.3 + band) continue; if (d0 < -r * 1.3 - band * 0.6) { for (let c = k; c < k1; c++) for (let b = j; b < j1; b++) D.fill(-band * 0.6, i + nx * (b + ny * c), i1 + nx * (b + ny * c)); continue; }
      for (let c = k; c < k1; c++) for (let b = j; b < j1; b++) for (let a = i; a < i1; a++) { const q = a + nx * (b + ny * c), v = clamp(field(list, box[0] + a * cell, box[1] + b * cell, box[2] + c * cell), -band, band); D[q] = from ? Math.min(D[q], v) : v; }
    }
  }
  /** The same with more solids in it, each as it is (nothing melts into what was there). */
  and(solids: readonly Solid[]): Volume { return new Volume(solids, this.box, this.cell, this.band, this); }
  /** Takes a cloth that lies on it in: what is worn next has to go over it. */
  wrap(pos: Float32Array, nor: Float32Array, thick: number): void {
    const [nx, ny, nz] = this.n, D = this.D, c = this.cell, near = new Map<number, number>(); for (let v = 0; v < pos.length; v += 3) { const x = (pos[v] - this.o[0]) * this.inv, y = (pos[v + 1] - this.o[1]) * this.inv, z = (pos[v + 2] - this.o[2]) * this.inv, i = Math.round(x), j = Math.round(y), k = Math.round(z); for (let e = Math.max(0, k - 1); e <= Math.min(nz - 1, k + 1); e++) for (let b = Math.max(0, j - 1); b <= Math.min(ny - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) { const dx = a - x, dy = b - y, dz = e - z, d = dx * dx + dy * dy + dz * dz, q = a + nx * (b + ny * e), had = near.get(q); if (had !== undefined && had <= d) continue; near.set(q, d); const s = (dx * nor[v] + dy * nor[v + 1] + dz * nor[v + 2]) * c - thick; this.held.set(q, s); } }
    for (const [q, s] of this.held) if (s < D[q]) D[q] = s; this.held.clear();
  }
  private readonly held = new Map<number, number>();
  at(x: number, y: number, z: number): number {
    const [nx, ny, nz] = this.n, D = this.D, u = (x - this.o[0]) * this.inv, v = (y - this.o[1]) * this.inv, w = (z - this.o[2]) * this.inv, i = Math.floor(u), j = Math.floor(v), k = Math.floor(w); if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return this.band;
    const f = u - i, g = v - j, h = w - k, q = i + nx * (j + ny * k), y1 = nx, z1 = nx * ny, a = D[q] + (D[q + 1] - D[q]) * f, b = D[q + y1] + (D[q + y1 + 1] - D[q + y1]) * f, c = D[q + z1] + (D[q + z1 + 1] - D[q + z1]) * f, d = D[q + z1 + y1] + (D[q + z1 + y1 + 1] - D[q + z1 + y1]) * f, e = a + (b - a) * g; return e + (c + (d - c) * g - e) * h;
  }
}

/** How far off a thing has to lie for melting over k to lift the skin by h: melting alone lifts it by a quarter of k where the two only touch. */
export const apartFor = (h: number, k: number): number => k - 2 * Math.sqrt(k * Math.max(0, h));
/** A ridge on the skin as it is: points near it are brought onto it, and the limb laid so that it stands out by h. Below nothing, a groove that deep. */
export function ridge(list: readonly Solid[], pts: V3[], r: number[], h: number[], k: number, up?: V3): Solid {
  const cut = h.some(v => v < 0), at = pts.map((p, i) => { const s = onto(list, p, k * 0.04 + 1e-5), e = h[i], o = apartFor(Math.abs(e), k); return add3(s.at, s.out, cut ? r[i] + o : -r[i] - o); }); return limb(at, r, { k, cut, ...(up ? { up } : {}) });
}

export interface Skin { pos: Float32Array; nor: Float32Array; /** How open each point is: 1 in the open, less in a hollow. */ open: Float32Array; index: Uint32Array }
/** Places along an axis: stretches [from, to, step], joined in order. */
export function rule(...parts: [number, number, number][]): Float64Array {
  const out: number[] = [parts[0][0]]; for (const [, b, s] of parts) { const a = out[out.length - 1]; if (b - a < 0.3 * s) continue; /* on a small face one band may end where the next has begun */ const n = Math.max(1, Math.round((b - a) / s)); for (let i = 1; i <= n; i++) out.push(a + ((b - a) * i) / n); } return Float64Array.from(out);
}
const EDGES: [number, number][] = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) EDGES.push([a, a | b]);
/** Not measured: further from the skin than anybody asks. */
const FAR = 100;
/** The skin over the solids inside a grid whose lines are given: one point in each cell it passes through, brought onto the surface, with the
 * surface's own way out. Where it leaves the grid it is open, so that one part can end where the next begins. */
export function skin(solids: readonly Solid[], X: Float64Array, Y: Float64Array, Z: Float64Array, o: { shade?: number[]; slack?: number; volume?: Volume; exact?: number; /** Whether nothing within r of a place has to be made. */ skip?: (x: number, y: number, z: number, r: number) => boolean } = {}): Skin {
  const nx = X.length, ny = Y.length, nz = Z.length, SY = nx, SZ = nx * ny, D = new Float32Array(SZ * nz).fill(FAR), B = 8, slack = o.slack ?? 1.4, shade = o.shade ?? [0.004, 0.01, 0.022];
  const blocks: { i: number; j: number; k: number; list: Solid[] }[] = [], c8 = new Float64Array(8);
  const fill = (i0: number, i1: number, j0: number, j1: number, k0: number, k1: number, v: number) => { for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) D.fill(v, i0 + SY * j + SZ * k, i1 + SY * j + SZ * k); };
  const span = (A: Float64Array, i: number, w: number) => { const a = A[i], b = A[Math.min(A.length - 1, i + w)]; return [(a + b) / 2, (b - a) / 2]; };
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const [cx, hx] = span(X, i, B), [cy, hy] = span(Y, j, B), [cz, hz] = span(Z, k, B), R = Math.sqrt(hx * hx + hy * hy + hz * hz), list = around(solids, cx, cy, cz, R); if (!list.length) continue;
    const d0 = field(list, cx, cy, cz), i1 = Math.min(nx, i + B), j1 = Math.min(ny, j + B), k1 = Math.min(nz, k + B); if (Math.abs(d0) > R * slack + 0.0005) { if (d0 < 0) fill(i, i1, j, j1, k, k1, -FAR); continue; } if (o.skip?.(cx, cy, cz, R)) continue;
    let any = false; const H = B / 2;
    for (let kk = k; kk < k1; kk += H) for (let jj = j; jj < j1; jj += H) for (let ii = i; ii < i1; ii += H) {
      const [ax, gx] = span(X, ii, H), [ay, gy] = span(Y, jj, H), [az, gz] = span(Z, kk, H), r = Math.sqrt(gx * gx + gy * gy + gz * gz), l2 = list.length > 6 ? around(list, ax, ay, az, r) : list, d1 = l2.length ? field(l2, ax, ay, az) : FAR, i2 = Math.min(i1, ii + H), j2 = Math.min(j1, jj + H), k2 = Math.min(k1, kk + H);
      if (Math.abs(d1) > r * slack + 0.0003) { if (d1 < 0) fill(ii, i2, jj, j2, kk, k2, -FAR); continue; } any = true;
      for (let c = kk; c < k2; c++) for (let b = jj; b < j2; b++) for (let a = ii; a < i2; a++) D[a + SY * b + SZ * c] = field(l2, X[a], Y[b], Z[c]);
    }
    if (any) blocks.push({ i, j, k, list });
  }
  const vert = new Int32Array(SZ * nz), pos: number[] = [], cell: number[] = [], own: number[] = [], off = [0, 1, SY, SY + 1, SZ, SZ + 1, SY + SZ, SY + SZ + 1];
  blocks.forEach((b, bi) => { for (let k = Math.max(0, b.k - 1); k < Math.min(b.k + B, nz - 1); k++) for (let j = Math.max(0, b.j - 1); j < Math.min(b.j + B, ny - 1); j++) for (let i = Math.max(0, b.i - 1); i < Math.min(b.i + B, nx - 1); i++) {
    const q = i + SY * j + SZ * k; if (vert[q]) continue; let m = 0; for (let e = 0; e < 8; e++) { c8[e] = D[q + off[e]]; if (c8[e] < 0) m |= 1 << e; } if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0; for (const [s, t] of EDGES) if (c8[s] < 0 !== c8[t] < 0) { const f = clamp(c8[s] / (c8[s] - c8[t]), 0.02, 0.98); x += (s & 1) + f * ((t & 1) - (s & 1)); y += ((s >> 1) & 1) + f * (((t >> 1) & 1) - ((s >> 1) & 1)); z += (s >> 2) + f * ((t >> 2) - (s >> 2)); n++; }
    vert[q] = pos.length / 3 + 1; pos.push(X[i] + (X[i + 1] - X[i]) * (x / n), Y[j] + (Y[j + 1] - Y[j]) * (y / n), Z[k] + (Z[k + 1] - Z[k]) * (z / n)); cell.push(i, j, k); own.push(bi);
  } });
  const nv = pos.length / 3, P = Float32Array.from(pos), N = new Float32Array(nv * 3), open = new Float32Array(nv).fill(1); let vol = o.volume; if (!vol && shade.length && nv > 600) { const b: Box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { const q = i % 3; if (P[i] < b[q]) b[q] = P[i]; if (P[i] > b[q + 3]) b[q + 3] = P[i]; } const most = Math.max(...shade), step = Math.max(shade[0] * 0.8, (X[X.length - 1] - X[0]) / (X.length - 1) * 1.7), pad = most + step; vol = new Volume(solids, [b[0] - pad, b[1] - pad, b[2] - pad, b[3] + pad, b[4] + pad, b[5] + pad], step, most * 1.15); }
  // The way out, read off the grid: the slope at each corner of the cell, mixed. NaN where the grid was not measured.
  const lean = (q: number, s: number, A: Float64Array, i: number): number => { const a = i + 1 < A.length ? D[q + s] : FAR, b = i > 0 ? D[q - s] : FAR, c = D[q], fa = Math.abs(a) < FAR, fb = Math.abs(b) < FAR; return fa && fb ? (a - b) / (A[i + 1] - A[i - 1]) : fa ? (a - c) / (A[i + 1] - A[i]) : fb ? (c - b) / (A[i] - A[i - 1]) : NaN; };
  for (let v = 0; v < nv; v++) {
    const list = blocks[own[v]].list, i = cell[3 * v], j = cell[3 * v + 1], k = cell[3 * v + 2], q = i + SY * j + SZ * k, wx = X[i + 1] - X[i], wy = Y[j + 1] - Y[j], wz = Z[k + 1] - Z[k], most = 0.7 * Math.min(wx, wy, wz); let x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2], gx = 0, gy = 0, gz = 0;
    const fx = (x - X[i]) / wx, fy = (y - Y[j]) / wy, fz = (z - Z[k]) / wz; if (!o.exact) for (let e = 0; e < 8; e++) { const w = (e & 1 ? fx : 1 - fx) * (e & 2 ? fy : 1 - fy) * (e & 4 ? fz : 1 - fz), s = q + off[e]; gx += w * lean(s, 1, X, i + (e & 1)); gy += w * lean(s, SY, Y, j + ((e >> 1) & 1)); gz += w * lean(s, SZ, Z, k + (e >> 2)); }
    if (o.exact || !(gx * gx + gy * gy + gz * gz > 0.01)) [gx, gy, gz] = slope(list, x, y, z, o.exact || 0.15 * Math.min(wx, wy, wz));
    const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1, m = clamp(field(list, x, y, z) / Math.max(0.25, l), -most, most); gx /= l; gy /= l; gz /= l; x -= gx * m; y -= gy * m; z -= gz * m; P[3 * v] = x; P[3 * v + 1] = y; P[3 * v + 2] = z; N[3 * v] = gx; N[3 * v + 1] = gy; N[3 * v + 2] = gz;
    if (shade.length) { let s = 0, t = 0, u = 1; for (const h of shade) { const d = vol ? vol.at(x + gx * h, y + gy * h, z + gz * h) : field(list, x + gx * h, y + gy * h, z + gz * h); s += u * clamp(1 - d / h, 0, 1); t += u; u *= 0.8; } open[v] = 1 - s / t; }
  }
  const index: number[] = [], step = [1, SY, SZ], apart = (a: number, b: number) => (P[3 * a] - P[3 * b]) ** 2 + (P[3 * a + 1] - P[3 * b + 1]) ** 2 + (P[3 * a + 2] - P[3 * b + 2]) ** 2;
  for (let v = 0; v < nv; v++) { const c = [cell[3 * v], cell[3 * v + 1], cell[3 * v + 2]], q = c[0] + SY * c[1] + SZ * c[2], s = D[q] < 0; for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, d = (a + 2) % 3; if (!c[b] || !c[d] || s === D[q + step[a]] < 0) continue; const v1 = vert[q - step[b]] - 1, v2 = vert[q - step[b] - step[d]] - 1, v3 = vert[q - step[d]] - 1; if (v1 < 0 || v2 < 0 || v3 < 0) continue; const one = apart(v, v2) <= apart(v1, v3); if (s) { if (one) index.push(v, v1, v2, v, v2, v3); else index.push(v, v1, v3, v1, v2, v3); } else if (one) index.push(v, v2, v1, v, v3, v2); else index.push(v, v3, v1, v1, v3, v2); } }
  return { pos: P, nor: N, open, index: new Uint32Array(index) };
}

export interface Mesh { pos: Float32Array; nor: Float32Array; col: Float32Array; uv?: Float32Array; index: Uint32Array }
/** Fewer triangles where the skin is nearly flat and of one colour. Points stay where they are, so each keeps its normal and its colour. */
export function lighten(m: Mesh, error: number, colour = 0.02, normal = 0.012): Mesh { const index = lighter(m, error, colour, normal); return index === m.index ? m : compact({ ...m, index }); }
export function lighter(m: Mesh, error: number, colour = 0.02, normal = 0.012): Uint32Array {
  if (!MeshoptSimplifier.supported || m.index.length < 3000) return m.index; const n = m.pos.length / 3, A = new Float32Array(n * 6); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { A[6 * i + c] = m.nor[3 * i + c]; A[6 * i + 3 + c] = m.col[3 * i + c]; }
  let index: Uint32Array; try { [index] = MeshoptSimplifier.simplifyWithAttributes(m.index, m.pos, 3, A, 6, [normal, normal, normal, colour, colour, colour], null, 0, error, ['ErrorAbsolute', 'LockBorder']); } catch { return m.index; } return index.length < 12 ? m.index : index;
}
/** Only the points that are still used. */
export function compact(m: Mesh): Mesh {
  const n = m.pos.length / 3, to = new Int32Array(n).fill(-1); let k = 0; for (const v of m.index) if (to[v] < 0) to[v] = k++; const pos = new Float32Array(k * 3), nor = new Float32Array(k * 3), col = new Float32Array(k * 3), uv = m.uv ? new Float32Array(k * 2) : undefined;
  for (let i = 0; i < n; i++) { const t = to[i]; if (t < 0) continue; for (let c = 0; c < 3; c++) { pos[3 * t + c] = m.pos[3 * i + c]; nor[3 * t + c] = m.nor[3 * i + c]; col[3 * t + c] = m.col[3 * i + c]; } if (uv) { uv[2 * t] = m.uv![2 * i]; uv[2 * t + 1] = m.uv![2 * i + 1]; } }
  return { pos, nor, col, ...(uv ? { uv } : {}), index: Uint32Array.from(m.index, v => to[v]) };
}
/** Several skins as one; `keep` says which triangles of each stay, by their three corners. */
export function joined(list: { skin: Skin; keep?: (x: number, y: number, z: number) => boolean }[]): Skin {
  const np = list.reduce((n, l) => n + l.skin.pos.length, 0), pos = new Float32Array(np), nor = new Float32Array(np), open = new Float32Array(np / 3), index: number[] = []; let o = 0;
  for (const { skin: s, keep } of list) {
    pos.set(s.pos, o * 3); nor.set(s.nor, o * 3); open.set(s.open, o); const ok = keep ? Uint8Array.from({ length: s.pos.length / 3 }, (_, v) => (keep(s.pos[3 * v], s.pos[3 * v + 1], s.pos[3 * v + 2]) ? 1 : 0)) : null;
    for (let t = 0; t < s.index.length; t += 3) { const a = s.index[t], b = s.index[t + 1], c = s.index[t + 2]; if (!ok || ok[a] || ok[b] || ok[c]) index.push(a + o, b + o, c + o); } o += s.pos.length / 3;
  }
  return { pos, nor, open, index: new Uint32Array(index) };
}
