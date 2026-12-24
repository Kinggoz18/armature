// What is piled, and what comes up through the ground. Round things in a pile lie in the hollows of the layer under them; earth that was thrown up lies as a ring of crumbs and
// clods about a dark hole, with torn turf over its outer edge where something grew.
import { Heap, Noise, TAU, clamp, lerp, mixed, seeded, smooth, times, type RGB, type V3 } from './tools.ts';

/** Where the middles of `n` round things `d` across are in a pile, and those that found no place in it, lying about its foot. A pile is as nearly square as so many allow. */
export function stacked(n: number, d: number, seed: number): V3[] {
  let best: [number, number, number] = [1, 1, 1]; for (let a = 1; a <= 9; a++) for (let b = a; b <= a + 4; b++) { let all = 0; for (let i = 0; i < a; i++) all += (a - i) * (b - i); if (all <= n && (all > best[2] || (all === best[2] && b - a < best[1] - best[0]))) best = [a, b, all]; }
  const [a, b, all] = best, r = seeded(seed + 17), out: V3[] = []; for (let i = 0; i < a; i++) for (let j = 0; j < b - i; j++) for (let k = 0; k < a - i; k++) out.push([(j - (b - i - 1) / 2) * d, d / 2 + (i * d) / Math.SQRT2, (k - (a - i - 1) / 2) * d]);
  for (let i = all; i < n; i++) { const q = TAU * ((i * 0.618) % 1), w = (0.5 * b + 0.45 + 0.5 * r()) * d, l = (0.5 * a + 0.45 + 0.5 * r()) * d; out.push([Math.cos(q) * w * 1.15, d / 2, Math.sin(q) * l * 1.15]); } return out;
}

/** Where something comes up through the ground: the place, and how far from its middle the hole reaches. */
export interface Torn { x: number; z: number; r: number }
/** The earth that lies round each hole, its clods, and what of the turf hangs over it. */
export function torn(list: readonly Torn[], y: (x: number, z: number) => number, earth: RGB, turf: RGB | null, seed: number): Heap {
  const h = new Heap(), n = new Noise((seed % 97) + 3); for (const [q0, t] of list.entries()) {
    const r = seeded(Math.floor(seed + 131 * q0 + 977 * t.x + 311 * t.z)), R = t.r, W = 1.25 * R + 0.02, H = clamp(0.46 * R, 0.015, 0.7), rings = 13, sides = clamp(Math.round(46 * Math.sqrt(R / 0.2)), 34, 80), c = 1 / R, first = h.n, high = (a: number, u: number): number => { const e = 0.72 + 0.36 * n.at(Math.cos(a) * 1.3 + 5 * q0, Math.sin(a) * 1.3) + 0.3 * n.at(Math.cos(a) * 3.1, Math.sin(a) * 3.1 + 2); return u < 0.3 ? lerp(-0.22 * R, H * e, smooth(0, 0.3, u)) : H * e * smooth(1, 0.34, u) ** 0.85; };
    // A ring: up out of the dark inside, over a crumbly brim, and down to where the grass begins.
    const P = (a: number, u: number): V3 => { const e = 1 + 0.24 * n.at(Math.cos(a) * 2 + 9, Math.sin(a) * 2 + q0) * smooth(0.2, 1, u), d = (0.62 * R + u * W) * e, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d, bump = smooth(0.12, 0.4, u) * smooth(1.02, 0.8, u) * R * (0.055 * n.at(x * c * 5, z * c * 5) + 0.035 * n.at(x * c * 13, z * c * 13)); return [x, y(x, z) + high(a, u) + bump + (u >= 0.999 ? -0.01 * R : 0), z]; };
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= sides; j++) { const u = i / rings, a = (TAU * (j % sides)) / sides, p = P(a, u), e = 0.02, p1 = P(a, Math.min(1, u + e)), p0 = P(a, Math.max(0, u - e)), s1 = P(a + 0.05, u), s0 = P(a - 0.05, u), A = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], B = [s1[0] - s0[0], s1[1] - s0[1], s1[2] - s0[2]], N: V3 = [B[1] * A[2] - B[2] * A[1], B[2] * A[0] - B[0] * A[2], B[0] * A[1] - B[1] * A[0]], l = (Math.hypot(...N) || 1) * (N[1] < 0 ? -1 : 1), k = lerp(0.16, 1, smooth(0.05, 0.32, u)) * (0.72 + 0.5 * (0.5 + 0.5 * n.at(p[0] * c * 9, p[2] * c * 9))); h.at(...p, N[0] / l, N[1] / l, N[2] / l, 0, 0, ...times(earth, k)); }
    const w = sides + 1; for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) { const a = first + i * w + j; h.quad(a, a + 1, a + w + 1, a + w); }
    // Clods, thickest on the brim, a few of them rolled further; some still have their grass on.
    for (let i = 0; i < 120; i++) { const a = TAU * r(), out = r() < 0.2, u = out ? 1 + 0.9 * r() ** 1.6 : 0.2 + 0.75 * r(), at = P(a, Math.min(1, u)), far = out ? (u - 1) * W : 0, x = at[0] + Math.cos(a) * far, z = at[2] + Math.sin(a) * far, s = R * (0.035 + 0.13 * r() ** 2.6) * (out ? 0.7 : 1), y0 = (out ? y(x, z) : at[1]) + 0.35 * s, green = turf && r() < 0.16 && s > 0.05 * R, turn = TAU * r(), pts: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(v => { const k = 0.72 + 0.5 * r(), X = v[0] * s * 1.15 * k, Y = v[1] * s * 0.8 * k, Z = v[2] * s * k; return [x + X * Math.cos(turn) + Z * Math.sin(turn), y0 + Y, z - X * Math.sin(turn) + Z * Math.cos(turn)]; });
      for (const f of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]]) { const [A, B, C] = f.map(k => pts[k]), U = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], V = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], N = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]], l = Math.hypot(...N) || 1, o = (N[0] * (A[0] - x) + N[1] * (A[1] - y0) + N[2] * (A[2] - z) >= 0 ? 1 : -1) / l, up = N[1] * o, k: RGB = times(green && up > 0.2 ? mixed(turf!, earth, 0.15) : earth, 0.72 + 0.6 * r()), id = [A, B, C].map(p => h.at(...p, N[0] * o, N[1] * o, N[2] * o, 0, 0, ...k)); if (o > 0) h.tri(id[0], id[1], id[2]); else h.tri(id[0], id[2], id[1]); } }
  }
  return h;
}
