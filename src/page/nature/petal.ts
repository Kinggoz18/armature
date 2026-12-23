// A thin living surface with a form of its own, a petal or a leaf, for what is seen from a hand's breadth away: it narrows and widens along
// its length, is hollow or folded across, bends back or in, and its edge runs in waves. Laid out from its root, one row of points after another.
import { clamp, type Heap, type RGB, type V3 } from './tools.ts';
import { inLeaf, type LeafShape } from './sprites.ts';

export const unit = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1e-9; return [a[0] / l, a[1] / l, a[2] / l]; };
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A direction turned about another by an angle. */
export const about = (v: V3, axis: V3, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a), d = dot(v, axis) * (1 - c), x = cross(axis, v); return [v[0] * c + x[0] * s + axis[0] * d, v[1] * c + x[1] * s + axis[1] * d, v[2] * c + x[2] * s + axis[2] * d]; };
/** Any direction square to one, always the same for the same. */
export const across = (w: V3): V3 => unit(cross(w, Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));

export interface Thin {
  /** Where its root is, which way it sets out from there, and which way its face looks. */ at: V3; way: V3; face: V3; long: number;
  /** Half its width along its length, in metres. */ half: (t: number) => number; /** How far each line along it goes, as a share of its length: a notch, teeth. */ reach?: (v: number) => number;
  /** How far it has bent back, away from its face, by there; in radians. */ bend?: (t: number) => number; /** How far its two sides come round towards its face, in radians at the edge. */ cup?: (t: number) => number;
  /** How steeply its two halves are folded up along its middle. */ fold?: number; /** What lifts it off its form there, in metres: waves, dents. */ lift?: (t: number, v: number) => number; /** Turned about its length by there. */ twist?: (t: number) => number;
  colour: (t: number, v: number) => RGB; rows: number; cols: number;
}
const P = new Float32Array(3 * 4096);
/** The surface, put into a heap: its face is its front. Gives the middle of it, which way that looks, and its tip. */
export function thin(h: Heap, o: Thin): { mid: V3; out: V3; tip: V3 } {
  let W = unit(o.way), S = unit(cross(W, o.face)), U = cross(S, W); const n = o.rows, m = o.cols, w1 = m + 1, C: V3 = [...o.at], first = h.n; let was = o.bend?.(0) ?? 0, mid: V3 = [...o.at], out: V3 = U; if (was) { const c = Math.cos(was), s = Math.sin(was), q = W; W = [q[0] * c - U[0] * s, q[1] * c - U[1] * s, q[2] * c - U[2] * s]; U = [U[0] * c + q[0] * s, U[1] * c + q[1] * s, U[2] * c + q[2] * s]; }
  const frames: { c: V3; w: V3; s: V3; u: V3 }[] = []; let turned = 0; for (let i = 0; i <= n; i++) { const t = i / n, tw = o.twist?.(t) ?? 0; if (tw !== turned) { S = about(S, W, tw - turned); U = about(U, W, tw - turned); turned = tw; } frames.push({ c: [...C], w: W, s: S, u: U }); if (i === n) break; const next = o.bend?.((i + 1) / n) ?? 0, d = next - was, c = Math.cos(d / 2), s = Math.sin(d / 2), half = (x: V3, y: V3, k: number): V3 => [x[0] * c + y[0] * s * k, x[1] * c + y[1] * s * k, x[2] * c + y[2] * s * k], W2 = half(W, U, -1), U2 = half(U, W, 1), l = o.long / n; C[0] += W2[0] * l; C[1] += W2[1] * l; C[2] += W2[2] * l; W = half(W2, U2, -1); U = half(U2, W2, 1); was = next; }
  const place = (i: number, j: number): void => {
    const v = (2 * j) / m - 1, t = (i / n) * (o.reach?.(v) ?? 1), k = Math.min(n - 1e-6, t * n), a = Math.floor(k), f = k - a, A = frames[a], B = frames[a + 1], half = o.half(t), cup = o.cup?.(t) ?? 0, e = Math.abs(cup) < 0.02 ? 1 : 0, x = e ? half * v : (half * Math.sin(cup * v)) / cup, y = (e ? 0.5 * cup * half * v * v : (half * (1 - Math.cos(cup * v))) / cup) + Math.abs(v) * half * (o.fold ?? 0) + (o.lift?.(t, v) ?? 0), q = 3 * (i * w1 + j);
    for (let z = 0; z < 3; z++) P[q + z] = (A.c[z] + A.s[z] * x + A.u[z] * y) * (1 - f) + (B.c[z] + B.s[z] * x + B.u[z] * y) * f;
  };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) place(i, j);
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const g = (a: number, b: number) => 3 * (clamp(a, 0, n) * w1 + clamp(b, 0, m)), a = g(i - 1, j), b = g(i + 1, j), c = g(i, j - 1), d = g(i, j + 1); let ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2]; if (Math.hypot(vx, vy, vz) < 1e-9) { const q = frames[i].s; vx = q[0]; vy = q[1]; vz = q[2]; } if (Math.hypot(ux, uy, uz) < 1e-9) { const q = frames[i].w; ux = q[0]; uy = q[1]; uz = q[2]; }
    const N = unit([vy * uz - vz * uy, vz * ux - vx * uz, vx * uy - vy * ux]), t = i / n, v = (2 * j) / m - 1, k = o.colour(t, v), q = 3 * (i * w1 + j); h.at(P[q], P[q + 1], P[q + 2], N[0], N[1], N[2], (v + 1) / 2, t, k[0], k[1], k[2]); if (i === Math.round(n * 0.6) && j === m >> 1) { mid = [P[q], P[q + 1], P[q + 2]]; out = N; }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = first + i * w1 + j; h.quad(a, a + 1, a + w1 + 1, a + w1); } const q = 3 * (n * w1 + (m >> 1)); return { mid, out, tip: [P[q], P[q + 1], P[q + 2]] };
}

const halves = new Map<LeafShape, Float32Array>();
/** Half the width of a leaf along its length, 1 at its widest. */
const halfOf = (kind: LeafShape): Float32Array => { let q = halves.get(kind); if (!q) { q = Float32Array.from({ length: 65 }, (_, i) => { let w = 0; for (let v = 0; v <= 1; v += 0.01) if (inLeaf(kind, clamp(i / 64, 0.004, 0.996), v) > 0) w = v; return w; }); halves.set(kind, q); } return q; };
export interface LeafLook { shape: LeafShape; /** Its width as a share of its length. */ wide: number; fold: number; droop: number; wave: number; teeth: number; dark: RGB; light: RGB; rows: number; cols: number }
/** One leaf from the end of its stalk. A hand of five fingers is five leaves grown together at their root. */
export function leaf(h: Heap, at: V3, way: V3, face: V3, long: number, o: LeafLook, r: () => number): { mid: V3; out: V3; tip: V3 } {
  if (o.shape === 'hand') {
    const w = unit(way), s = unit(cross(w, face)), u = cross(s, w); let first: ReturnType<typeof leaf> | null = null; for (const [a, k] of [[0, 1], [0.78, 0.84], [-0.78, 0.84], [1.6, 0.52], [-1.6, 0.52]] as const) { const q = leaf(h, at, about(w, u, a + 0.08 * (r() - 0.5)), u, long * k * (0.95 + 0.1 * r()), { ...o, shape: 'lobed', wide: 0.44 / (0.8 + 0.2 * k), cols: Math.max(2, o.cols - 2) }, r); first ??= q; } return first!;
  }
  const H = halfOf(o.shape), W = (o.wide * long) / 2, ph = r() * 6.3, wave = o.wave * (0.7 + 0.6 * r()), hang = o.droop * (0.7 + 0.6 * r()), bent = (r() - 0.5) * 0.5, light = 0.88 + 0.26 * r(), warm = 0.12 * (r() - 0.5), n = o.teeth ? Math.max(o.rows, 16) : o.rows;
  return thin(h, { at, way, face, long, rows: n, cols: o.cols, fold: o.fold * (0.7 + 0.6 * r()), bend: t => hang * t ** 1.3, twist: t => bent * t, half: t => { const k = t * 64, i = Math.min(63, k | 0), w = H[i] + (H[i + 1] - H[i]) * (k - i); return Math.max(0.012, w) * W * (o.teeth ? 1 + o.teeth * 0.16 * ((t * n * 0.5) % 1 < 0.5 ? 1 : -0.6) * (t < 0.95 ? 1 : 0) : 1); },
    lift: (t, v) => wave * W * v * v * Math.sin(t * 9 + ph + (v > 0 ? 0 : 1.7)), colour: (t, v) => { const e = 0.25 + 0.75 * t - 0.12 * Math.abs(v), k = light * (0.94 + 0.1 * t); return [(o.dark[0] + (o.light[0] - o.dark[0]) * e) * k * (1 + warm), (o.dark[1] + (o.light[1] - o.dark[1]) * e) * k, (o.dark[2] + (o.light[2] - o.dark[2]) * e) * k * (1 - warm)]; } });
}
