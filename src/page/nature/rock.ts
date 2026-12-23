// Stones, from pebbles to boulders. A stone is what is left between planes that broke it off: many planes and hard edges for one fresh from the
// cliff, edges rounded away for one that a river has rolled; then its own unevenness, beds and hollows. Its make-up is laid on by the
// material, seen from the side it faces, and moss or snow lies on it from above (shade.ts, rockMaterial).
import { Heap, Noise, clamp, lerp, mixed, seeded, smooth, TAU, type RGB } from './tools.ts';

export interface RockForm { /** 0 rolled round by water, 1 broken off just now. */ sharp: number; /** How high it is for its breadth, and how deep. */ tall: number; deep: number; /** How strongly it is bedded in layers. */ beds: number; /** How uneven. */ rough: number }
const T = (1 + Math.sqrt(5)) / 2, L = Math.hypot(1, T), IV: [number, number, number][] = [[-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0], [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T], [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1]].map(v => v.map(x => x / L) as [number, number, number]), IF = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
const balls = new Map<number, { v: [number, number, number][]; f: number[] }>();
/** Even points on a ball and the triangles between them: 20, 80, 320, 1280 or 5120 of them. */
function ball(n: number): { v: [number, number, number][]; f: number[] } {
  const had = balls.get(n); if (had) return had; let v = IV.slice(), f = IF.slice(); for (let q = 0; q < n; q++) { const m = new Map<number, number>(), g: number[] = [], mid = (a: number, b: number) => { const k = Math.min(a, b) * 100000 + Math.max(a, b); let i = m.get(k); if (i === undefined) { const x = v[a][0] + v[b][0], y = v[a][1] + v[b][1], z = v[a][2] + v[b][2], l = Math.hypot(x, y, z); i = v.length; v.push([x / l, y / l, z / l]); m.set(k, i); } return i; }; for (let i = 0; i < f.length; i += 3) { const [a, b, c] = [f[i], f[i + 1], f[i + 2]], p = mid(a, b), r = mid(b, c), s = mid(c, a); g.push(a, p, s, b, r, p, c, s, r, p, r, s); } f = g; } const out = { v, f }; balls.set(n, out); return out;
}
/** One stone about its own middle, half a metre to each side before it is sized, its foot flat where it is sunk. */
export function rock(seed: number, detail: number, o: RockForm, colour: [RGB, RGB]): Heap {
  const r = seeded(seed * 9301 + 7), n = new Noise(seed % 97), { v, f } = ball(detail), K = 9 + Math.round(8 * r()), planes: number[][] = [], h = new Heap(), p = lerp(5, 34, o.sharp ** 1.4), P: number[] = [], N = new Float32Array(v.length * 3), at = r() * 60;
  for (let i = 0; i < K; i++) { const y = 1 - (2 * (i + r())) / K, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + r() * 1.3; planes.push([Math.cos(a) * q, y, Math.sin(a) * q, 0.62 + 0.38 * r()]); }
  for (const d of v) {
    let s = 0; for (const q of planes) { const k = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / q[3]; if (k > 0) s += k ** p; } let R = s > 0 ? s ** (-1 / p) : 1; R = Math.min(R, 1.25);
    const x = d[0] * R, y = d[1] * R, z = d[2] * R, big = n.sumIn(x * 1.3 + at, y * 1.3, z * 1.3, 2), fine = n.sumIn(x * 4.2, y * 4.2 + at, z * 4.2, 3, 0.55), t = y * (5 + 3 * o.sharp) + big * 1.6, bed = (t - Math.floor(t) < 0.5 ? 1 : -1) * smooth(0, 0.2, Math.abs(((t * 2) % 1) - 0.5) * 2) * o.beds * 0.04; R *= 1 + (0.13 * big + 0.085 * fine) * o.rough + bed; P.push(d[0] * R * 0.5, d[1] * R * 0.5 * o.tall, d[2] * R * 0.5 * o.deep);
  }
  for (let i = 0; i < f.length; i += 3) { const a = 3 * f[i], b = 3 * f[i + 1], c = 3 * f[i + 2], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; for (const k of [a, b, c]) { N[k] += nx; N[k + 1] += ny; N[k + 2] += nz; } }
  const low = -0.5 * o.tall; for (let i = 0; i < v.length; i++) { const k = 3 * i, l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1, u = clamp((P[k + 1] - low) / o.tall), tone = 0.86 + 0.28 * n.in(P[k] * 3 + 5, P[k + 1] * 3, P[k + 2] * 3), hollow = 0.62 + 0.38 * smooth(0, 0.42, u), c = mixed(colour[0], colour[1], clamp(0.5 + 0.9 * n.in(P[k] * 2, P[k + 1] * 2 + 9, P[k + 2] * 2))); h.at(P[k], P[k + 1], P[k + 2], N[k] / l, N[k + 1] / l, N[k + 2] / l, 1, 1, c[0] * tone * hollow, c[1] * tone * hollow, c[2] * tone * hollow); }
  for (let i = 0; i < f.length; i += 3) h.tri(f[i], f[i + 1], f[i + 2]); return h;
}
/** A few stones of one make, to be used again and again, turned and sized. */
export const some = (n: number, seed: number, detail: number, o: RockForm, colour: [RGB, RGB]): Heap[] => Array.from({ length: n }, (_, i) => rock(seed * 31 + i * 7 + 1, detail, { ...o, tall: o.tall * (0.82 + 0.4 * ((i * 0.37) % 1)), deep: o.deep * (0.78 + 0.4 * ((i * 0.61) % 1)) }, colour));
export { TAU };
