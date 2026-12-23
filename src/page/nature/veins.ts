// What a leaf and a petal look like from a hand's breadth away: their veins, the fine grain between them, and how both stand up or lie deep.
// Painted once for each kind, light and dark only: the colour is the plant's own. Across the picture is across the leaf, up it is from root to tip.
import * as THREE from 'three';
import { Noise, clamp, seeded, smooth } from './tools.ts';

export const VEINS = ['leaf', 'strap', 'petal'] as const;
export type Veins = (typeof VEINS)[number];
export interface Veined { map: THREE.DataTexture; bump: THREE.DataTexture }
const N = 512, made = new Map<string, Veined>();

/** A line that narrows on its way, kept where it is stronger than what is there. */
function stroke(a: Float32Array, p: [number, number][], w0: number, w1: number, k: number): void {
  for (let i = 0; i + 1 < p.length; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[i + 1], dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-9, W = Math.max(w0, w1) * 2.2;
    const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - W) * N)), i1 = Math.min(N - 1, Math.ceil((Math.max(x0, x1) + W) * N)), j0 = Math.max(0, Math.floor((Math.min(y0, y1) - W) * N)), j1 = Math.min(N - 1, Math.ceil((Math.max(y0, y1) + W) * N));
    for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) { const x = (q + 0.5) / N, y = (j + 0.5) / N, t = clamp(((x - x0) * dx + (y - y0) * dy) / l2), d = Math.hypot(x - x0 - dx * t, y - y0 - dy * t), s = (i + t) / (p.length - 1), w = w0 + (w1 - w0) * s, v = k * Math.exp(-((d / w) ** 2)) * (1 - 0.35 * s), o = j * N + q; if (v > a[o]) a[o] = v; }
  }
}
/** The mean of a square about each point, twice over: near enough a soft blur. */
function soft(a: Float32Array, r: number): Float32Array {
  let from = a; for (let n = 0; n < 2; n++) { const h = new Float32Array(N * N), v = new Float32Array(N * N); for (let j = 0; j < N; j++) { let s = 0; for (let i = -r; i <= r; i++) s += from[j * N + clamp(i, 0, N - 1)]; for (let i = 0; i < N; i++) { h[j * N + i] = s / (2 * r + 1); s += from[j * N + Math.min(N - 1, i + r + 1)] - from[j * N + Math.max(0, i - r)]; } } for (let i = 0; i < N; i++) { let s = 0; for (let j = -r; j <= r; j++) s += h[clamp(j, 0, N - 1) * N + i]; for (let j = 0; j < N; j++) { v[j * N + i] = s / (2 * r + 1); s += h[Math.min(N - 1, j + r + 1) * N + i] - h[Math.max(0, j - r) * N + i]; } } from = v; } return from;
}
export function veinsOf(kind: Veins, seed: number): Veined {
  const key = `${kind}|${seed % 13}`, had = made.get(key); if (had) return had; const r = seeded((seed % 13) * 71 + kind.length), n = new Noise((seed % 13) + 3), big = new Float32Array(N * N), small = new Float32Array(N * N), bend = (r() - 0.5) * 0.05;
  if (kind === 'leaf') {
    const mid = (t: number): number => 0.5 + bend * Math.sin(t * 3); stroke(big, Array.from({ length: 13 }, (_, i): [number, number] => [mid(i / 12), i / 12]), 0.011, 0.003, 1);
    const pairs = 8; for (let k = 0; k < pairs; k++) for (const e of [-1, 1]) {
      const t0 = 0.05 + (0.8 * (k + 0.25 * e * 0.5 + 0.3 * r())) / pairs, rise = 0.2 + 0.05 * r(), at = (q: number): [number, number] => [mid(t0) + e * 0.5 * q, t0 + rise * q ** 1.35 + 0.012 * Math.sin(q * 9 + k)]; stroke(big, Array.from({ length: 11 }, (_, i) => at(i / 10)), 0.0058, 0.0014, 0.8);
      for (let j = 1; j < 6; j++) { const q = j / 6 + 0.05 * r(), a = at(q); for (const s of [-1, 1]) stroke(small, [[a[0], a[1]], [a[0] + e * 0.018, a[1] + s * 0.02], [a[0] + e * 0.03 + 0.01 * (r() - 0.5), a[1] + s * 0.05]], 0.0022, 0.0009, 0.5); }
    }
    // The net between them.
    for (let i = 0; i < 900; i++) { const x = r(), y = r(), a = r() * 6.283, l = 0.012 + 0.016 * r(); stroke(small, [[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], 0.0014, 0.0011, 0.3); }
  } else {
    const count = kind === 'strap' ? 26 : 17; for (let i = 0; i < count; i++) { const x = (i + 0.5 + 0.35 * (r() - 0.5)) / count, w = kind === 'strap' ? 0.004 : 0.0032, ph = r() * 9, at = (t: number): [number, number] => [0.5 + (x - 0.5) * (kind === 'strap' ? 1 : 0.8 + 0.22 * t) + 0.004 * Math.sin(t * 8 + ph), t]; stroke(big, Array.from({ length: 13 }, (_, k) => at((k / 12) * (kind === 'strap' ? 1 : 0.8 + 0.17 * r()))), w, w * 0.4, kind === 'strap' ? 0.45 : 0.75);
      if (kind === 'petal') for (let k = 0; k < 4; k++) { let t = 0.18 + 0.2 * k + 0.1 * r(), q = at(t); const e = r() < 0.5 ? -1 : 1, l: [number, number][] = [q]; for (let j = 0; j < 4; j++) { t += 0.045 + 0.02 * r(); q = [q[0] + e * (0.011 - 0.002 * j), t]; l.push(q); } stroke(small, l, 0.0024, 0.0008, 0.6); } }
  }
  const quilt = kind === 'leaf' ? soft(big, 9) : soft(big, 3), top = quilt.reduce((m, v) => Math.max(m, v), 1e-6), M = new Uint8Array(N * N * 4), H = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = j * N + i, x = i / N, y = j / N, v = Math.max(big[o], small[o] * 0.7), grain = kind === 'leaf' ? 0.6 * n.at(x * 70, y * 70) + 0.4 * n.at(x * 170, y * 170) : 0.5 * n.at(x * 110, y * 7) + 0.5 * n.at(x * 230, y * 26), wide = n.at(x * 4 + 7, y * 4), shade = kind === 'leaf' ? 0.86 + 0.24 * v + 0.05 * grain + 0.05 * wide - 0.06 * smooth(0, 0.5, quilt[o] / top) : 0.93 + 0.045 * grain + 0.03 * wide - (kind === 'strap' ? -0.06 : 0.3) * v, high = kind === 'leaf' ? 0.72 - 0.5 * smooth(0, 1, quilt[o] / top) - 0.12 * v + 0.07 * grain : 0.55 - 0.3 * v + 0.13 * grain;
    M[4 * o] = M[4 * o + 1] = M[4 * o + 2] = 255 * clamp(shade / 1.15); M[4 * o + 3] = 255; H[4 * o] = H[4 * o + 1] = H[4 * o + 2] = 255 * clamp(high); H[4 * o + 3] = 255;
  }
  const texture = (d: Uint8Array) => { const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }, out = { map: texture(M), bump: texture(H) }; made.set(key, out); return out;
}
