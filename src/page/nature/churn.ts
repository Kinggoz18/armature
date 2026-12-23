// White water: what a hull throws aside and leaves behind it as it goes, and what boils up where something big comes out of the sea or falls into it. It is
// painted once, seen from above, as how much foam lies at each place and how high the water stands there; the water looks it up, and breaks it into lace itself.
import * as THREE from 'three';
import { Heap, Noise, clamp, seeded, smooth, type V3 } from './tools.ts';

/** A hull under way: its middle, the way it goes (radians from +z), its length and how broad it is at the water, and how fast, from 0 to 1. */
export interface Going { x: number; z: number; way: number; long: number; beam: number; fast: number }
/** Water thrown up about a place, as far as `r`. */
export interface Burst { x: number; z: number; r: number; k: number }
export interface Churn { /** Where the hull it belongs to is by now, and how far it has turned (x, z, cosine, sine); and where it was when this was painted. */ go?: THREE.Vector4; was?: THREE.Vector2; map: THREE.DataTexture; /** Its corner, and one over how wide it is. */ at: V3 }
const N = 512;
export function churn(ships: Going[], bursts: Burst[], seed: number): Churn | null {
  if (!ships.length && !bursts.length) return null; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; const take = (x: number, z: number, r: number): void => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r); };
  for (const s of ships) { const a = Math.sin(s.way), b = Math.cos(s.way); take(s.x + a * s.long * 0.7, s.z + b * s.long * 0.7, s.beam); take(s.x - a * s.long * 2.6, s.z - b * s.long * 2.6, 1.1 * s.long); } for (const q of bursts) take(q.x, q.z, 1.7 * q.r);
  const wide = Math.max(x1 - x0, z1 - z0), X = (x0 + x1 - wide) / 2, Z = (z0 + z1 - wide) / 2, n = new Noise(seed + 907), d = new Uint16Array(N * N * 4), half = THREE.DataUtils.toHalfFloat, bell = (v: number): number => Math.exp(-v * v);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = X + ((i + 0.5) / N) * wide, z = Z + ((j + 0.5) / N) * wide; let foam = 0, high = 0;
    for (const s of ships) { // From its bow two crests go out and back, and fold over into foam at the start; along its side the water runs white; behind it lies a lane of broken water between two seams.
      const a = Math.sin(s.way), b = Math.cos(s.way), dx = x - s.x - a * s.long * 0.5, dz = z - s.z - b * s.long * 0.5, back = -(dx * a + dz * b), off = Math.abs(dx * b - dz * a), hb = s.beam / 2, L = s.long; if (back < -0.12 * L || off > hb + 0.62 * Math.max(0, back) + 3) continue; const rough = n.sum(x / (0.5 * hb + 0.4), z / (0.5 * hb + 0.4), 3), slow = n.at(x / (1.6 * hb + 1), z / (1.6 * hb + 1) + 4);
      const c = 0.16 * hb + 0.84 * hb * smooth(0, 0.22 * L, back) + 0.3 * Math.max(0, back - 0.05 * L), w = 0.16 * hb + 0.05 * Math.max(0, back) + 0.12, on = s.fast * smooth(-0.05 * L, 0.03 * L, back), arm = bell((off - c - w) / w) * on;
      foam = Math.max(foam, arm * Math.exp(-back / (0.42 * L)) * (0.95 + 0.7 * rough), on * 0.75 * Math.exp(-back / (0.7 * L)) * smooth(c + w, c - 0.3 * hb, off) * smooth(L * 1.02, L * 0.9, back) * (0.75 + 0.6 * rough)); high += arm * 0.085 * s.beam * Math.exp(-back / (0.8 * L));
      const b2 = back - 0.96 * L; if (b2 > 0) { const h = hb * (0.72 + 0.12 * slow) + 0.05 * b2, die = Math.exp(-b2 / (1.5 * L)) * s.fast; foam = Math.max(foam, die * smooth(h * 1.25, h * 0.7, off) * (0.62 + 0.75 * rough + 0.25 * bell((off - 0.85 * h) / (0.3 * h)))); high += 0.03 * s.beam * die * Math.sin(b2 / (0.09 * L)) * smooth(h * 1.6, h * 0.5, off); }
    }
    for (const q of bursts) { const r = Math.hypot(x - q.x, z - q.z) / q.r; if (r > 1.7) continue; const t = Math.atan2(x - q.x, z - q.z), rag = r - 0.34 * n.at(Math.cos(t) * 2.3 + q.x, Math.sin(t) * 2.3 + q.z) - 0.2 * n.sum(x / (0.24 * q.r), z / (0.24 * q.r), 3); foam = Math.max(foam, q.k * smooth(1.2, 0.35, rag)); high += q.k * q.r * (0.1 * bell(r / 0.5) + 0.05 * bell((r - 0.95) / 0.22) - 0.03 * bell((r - 0.65) / 0.2)); }
    const edge = smooth(0, 0.06, Math.min(i, j, N - 1 - i, N - 1 - j) / N), o = 4 * (j * N + i); d[o] = half(clamp(foam) * edge); d[o + 1] = half(high * edge); d[o + 2] = 0; d[o + 3] = half(1);
  }
  const map = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true; return { map, at: [X, Z, 1 / wide] };
}
/** Drops thrown up: from a bow to both sides, and in a crown about what breaks the surface. `y` is how high the water stands. */
export function thrown(ships: Going[], bursts: Burst[], y: (x: number, z: number) => number, seed: number): Heap {
  const h = new Heap(), r = seeded(seed + 77), drop = (x: number, Y: number, z: number, s: number): void => { if (Y < y(x, z) - 0.02) return; const v = [[1, 0, 0], [-1, 0, 0], [0, 1.25, 0], [0, -1.25, 0], [0, 0, 1], [0, 0, -1]].map(([a, b, c]) => h.at(x + a * s, Y + b * s, z + c * s, a, b, c, 1, 0, 1, 1, 1)); for (const [i, j, q] of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]]) h.tri(v[i], v[j], v[q]); };
  for (const s of ships) { const m = Math.round(1500 * s.fast), a = Math.sin(s.way), b = Math.cos(s.way), up = s.fast * clamp(0.32 * s.beam, 0.3, 4.5); for (let i = 0; i < m; i++) { const e = r() < 0.5 ? -1 : 1, t = r() ** 1.6, back = 0.02 * s.long + 0.34 * s.long * t, f = r() ** 1.7, out = 0.5 * s.beam * (0.2 + 0.85 * smooth(0, 0.6, t)) + up * (0.15 + 0.75 * f) * (0.4 + r()), x = s.x + a * (0.5 * s.long - back) + e * b * out, z = s.z + b * (0.5 * s.long - back) - e * a * out; drop(x, y(x, z) + up * f * 1.15 * (1 - 0.75 * t) * (1 - 0.35 * f), z, clamp(0.0022 * s.beam, 0.006, 0.03) * (0.4 + 1.8 * r() ** 4)); } }
  for (const q of bursts) { const m = Math.round(1700 * q.k); for (let i = 0; i < m; i++) { const a = r() * 6.2832, f = r() ** 1.5, jet = 0.6 + 0.8 * Math.abs(Math.sin(a * 2.5 + q.x) * Math.sin(a * 1.5 + 2)), u = q.r * (0.42 + 0.75 * f * (0.5 + r())), x = q.x + Math.sin(a) * u, z = q.z + Math.cos(a) * u; drop(x, y(x, z) + q.k * q.r * jet * 1.25 * f * (1.15 - f * 0.6) * (0.5 + 0.5 * r()), z, clamp(0.007 * q.r, 0.003, 0.03) * (0.35 + 1.9 * r() ** 4)); } }
  return h;
}
