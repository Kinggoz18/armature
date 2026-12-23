// Ground seen from close above: grass thatch, soil, sand, snow, stones, moss, fallen leaves, needles, rock, mud. Each is a square that meets
// itself at its edges, made as what it is (blades and leaves laid one over the other, the higher hiding the lower), so that its relief and
// its shadows belong to its colours. Numbers only, no canvas: the same on every machine, and it can be looked at without a browser.
import { clamp, smooth, lerp, TAU, seeded, type RGB } from './tools.ts';

export const TILES = ['turf', 'soil', 'sand', 'snow', 'stones', 'moss', 'leaves', 'needles', 'rock', 'worn', 'mud', 'paving', 'cobbles', 'tarmac', 'concrete'] as const;
/** Bark, laid round a trunk once for every half metre of it and running up it: these meet themselves at the edges as well. */
export const BARKS = ['furrowed', 'smooth', 'papery', 'plates', 'ringed'] as const;
export type Bark = (typeof BARKS)[number]; export type Tile = (typeof TILES)[number] | Bark;
export const SIDE = 512;
/** How wide one square is, how deep its relief, in metres, and how rough it is. */
export const MEASURE: Record<Tile, { wide: number; deep: number; rough: number }> = {
  turf: { wide: 1.1, deep: 0.05, rough: 0.92 }, soil: { wide: 1.5, deep: 0.05, rough: 0.98 }, sand: { wide: 1.7, deep: 0.016, rough: 0.97 }, snow: { wide: 2.2, deep: 0.03, rough: 0.72 }, stones: { wide: 1.4, deep: 0.075, rough: 0.9 },
  moss: { wide: 0.9, deep: 0.05, rough: 0.98 }, leaves: { wide: 1.0, deep: 0.03, rough: 0.84 }, needles: { wide: 0.75, deep: 0.022, rough: 0.95 }, rock: { wide: 3.4, deep: 0.11, rough: 0.93 }, worn: { wide: 2.6, deep: 0.075, rough: 0.9 }, mud: { wide: 1.8, deep: 0.03, rough: 0.6 },
  paving: { wide: 2.4, deep: 0.016, rough: 0.82 }, cobbles: { wide: 1.2, deep: 0.03, rough: 0.7 }, tarmac: { wide: 1.6, deep: 0.007, rough: 0.9 }, concrete: { wide: 4, deep: 0.012, rough: 0.86 },
  furrowed: { wide: 0.6, deep: 0.05, rough: 0.95 }, smooth: { wide: 0.6, deep: 0.008, rough: 0.8 }, papery: { wide: 0.6, deep: 0.01, rough: 0.72 }, plates: { wide: 0.6, deep: 0.035, rough: 0.92 }, ringed: { wide: 0.6, deep: 0.03, rough: 0.9 },
};
interface Plate { h: Float32Array; c: Float32Array }
type Rnd = () => number;
const N = SIDE, M = SIDE - 1;

/** Layers of smooth noise that meet at the edges, about -1 to 1. */
export function field(r: Rnd, cells: number, octaves: number, gain = 0.5, across = 1): Float32Array {
  const out = new Float32Array(N * N); let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++, amp *= gain) {
    const nx = Math.max(1, Math.round(cells * across)) << o, ny = cells << o; if (Math.max(nx, ny) > N / 2) break; const gx = new Float32Array(nx * ny), gy = new Float32Array(nx * ny); for (let i = 0; i < nx * ny; i++) { const a = r() * TAU; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * ny, j = Math.floor(fy), v = fy - j, sv = v * v * v * (v * (v * 6 - 15) + 10), a = j * nx, b = ((j + 1) % ny) * nx;
      for (let x = 0; x < N; x++) { const fx = (x / N) * nx, i = Math.floor(fx), u = fx - i, su = u * u * u * (u * (u * 6 - 15) + 10), k = (i + 1) % nx, p = gx[a + i] * u + gy[a + i] * v, q = gx[a + k] * (u - 1) + gy[a + k] * v, s = gx[b + i] * u + gy[b + i] * (v - 1), t = gx[b + k] * (u - 1) + gy[b + k] * (v - 1); out[y * N + x] += amp * 1.5 * (p + su * (q - p) + sv * (s + su * (t - s) - p - su * (q - p))); }
    }
    total += amp;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total; return out;
}
/** Which of many scattered points each place is nearest to, how near, and how near the next: stones, cushions, clods. */
function cells(r: Rnd, across: number, wander: Float32Array | null, much: number): { d: Float32Array; e: Float32Array; id: Uint16Array; count: number } {
  const n = across, c = N / n, px = new Float32Array(n * n), py = new Float32Array(n * n), d = new Float32Array(N * N), e = new Float32Array(N * N), id = new Uint16Array(N * N); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { px[j * n + i] = (i + 0.5 + (r() - 0.5) * 0.92) * c; py[j * n + i] = (j + 0.5 + (r() - 0.5) * 0.92) * c; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = y * N + x, w = wander ? wander[o] * much : 0, X = x + w, Y = y - w * 0.8, gi = Math.floor(X / c), gj = Math.floor(Y / c); let a = 1e9, b = 1e9, best = 0;
    for (let q = gj - 1; q <= gj + 1; q++) for (let p = gi - 1; p <= gi + 1; p++) { const i = ((p % n) + n) % n, j = ((q % n) + n) % n, k = j * n + i, dx = X - px[k] - (p - i) * c, dy = Y - py[k] - (q - j) * c, m = dx * dx + dy * dy; if (m < a) { b = a; a = m; best = k; } else if (m < b) b = m; }
    d[o] = Math.sqrt(a) / c; e[o] = (Math.sqrt(b) - Math.sqrt(a)) / c; id[o] = best;
  }
  return { d, e, id, count: n * n };
}
/** A sharp step made one that can be looked at from near: each point the mean of those about it, `times` over; `each` numbers to a point. */
function eased(f: Float32Array, each: number, times: number): void {
  const q = new Float32Array(f.length); for (let n = 0; n < times; n++) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < each; c++) q[(y * N + x) * each + c] = 0.25 * f[(y * N + ((x + M) & M)) * each + c] + 0.5 * f[(y * N + x) * each + c] + 0.25 * f[(y * N + ((x + 1) & M)) * each + c]; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < each; c++) f[(y * N + x) * each + c] = 0.25 * q[(((y + M) & M) * N + x) * each + c] + 0.5 * q[(y * N + x) * each + c] + 0.25 * q[(((y + 1) & M) * N + x) * each + c]; }
}
/** One small thing laid down, wrapping at the edges: `shape` says how high it stands at a place along it and across it (each -1 to 1), below 0 where
 * there is nothing of it; the higher hides the lower. `tint` gives its colour there. */
function lay(p: Plate, x: number, y: number, turn: number, long: number, wide: number, shape: (u: number, v: number) => number, tint: (u: number, v: number, out: RGB) => void): void {
  const c = Math.cos(turn), s = Math.sin(turn), ex = Math.abs(c) * long + Math.abs(s) * wide + 1, ey = Math.abs(s) * long + Math.abs(c) * wide + 1, k: RGB = [1, 1, 1];
  for (let j = Math.floor(y - ey); j <= y + ey; j++) for (let i = Math.floor(x - ex); i <= x + ex; i++) {
    const dx = i - x, dy = j - y, u = (c * dx + s * dy) / long, v = (c * dy - s * dx) / wide; if (u < -1 || u > 1 || v < -1 || v > 1) continue; const h = shape(u, v); if (h < 0) continue;
    const o = (j & M) * N + (i & M); if (h <= p.h[o]) continue; p.h[o] = h; tint(u, v, k); p.c[3 * o] = k[0]; p.c[3 * o + 1] = k[1]; p.c[3 * o + 2] = k[2];
  }
}
const all = (p: Plate, f: (o: number, x: number, y: number) => void) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f(y * N + x, x, y); };
const paint = (p: Plate, o: number, r: number, g: number, b: number) => { p.c[3 * o] = r; p.c[3 * o + 1] = g; p.c[3 * o + 2] = b; };

const MAKE: Record<Tile, (p: Plate, r: Rnd) => void> = {
  turf: (p, r) => {
    const soil = field(r, 9, 4), way = field(r, 3, 2); all(p, o => { p.h[o] = 0.04 + 0.05 * soil[o]; const k = 0.42 + 0.2 * soil[o]; paint(p, o, k * 1.05, k * 0.86, k * 0.7); });
    const n = 3400; for (let i = 0; i < n; i++) {
      const t = i / n, x = r() * N, y = r() * N, a = r() < 0.55 ? 1.2 + 3 * way[(Math.floor(y) & M) * N + (Math.floor(x) & M)] + (r() - 0.5) * 1.6 : r() * TAU, l = 20 + 30 * r(), w = 1.7 + 1.9 * r(), bend = (r() - 0.5) * 5, dry = r() < 0.09, light = (0.55 + 0.42 * t + 0.42 * r()) * (dry ? 1.3 : 1), warm = (r() - 0.45) * 0.34 + (dry ? 0.5 : 0), base = 0.12 + 0.62 * t + 0.14 * r();
      lay(p, x, y, a, l, w + Math.abs(bend) * 2, (u, v) => { const q = (v * (w + Math.abs(bend) * 2) - bend * (1 - u * u) * 2 + bend) / (w * (1 - 0.75 * Math.max(0, u) ** 2)); return Math.abs(q) > 1 ? -1 : base + 0.05 * (1 - q * q) + 0.08 * u; }, (u, _v, c) => { const k = light * (0.74 + 0.3 * u); c[0] = k * (1 + warm); c[1] = k; c[2] = k * (1 - warm * 0.9); });
    }
  },
  soil: (p, r) => {
    const a = field(r, 5, 6, 0.55), b = field(r, 14, 5, 0.6), g = field(r, 90, 1); all(p, o => { p.h[o] = 0.3 + 0.2 * a[o] + 0.12 * b[o] + 0.03 * g[o]; const k = 0.88 + 0.3 * a[o] + 0.18 * b[o] + 0.06 * g[o]; paint(p, o, k * 1.03, k, k * 0.95); });
    for (let i = 0; i < 1500; i++) { const q = 2.2 + 11 * r() ** 3.2, e = 0.6 + 0.4 * r(), x = r() * N, y = r() * N, o = (Math.floor(y) & M) * N + (Math.floor(x) & M), h = p.h[o] - 0.05, f = r() * 9, k = 0.82 + 0.4 * r() + 0.2 * a[o]; lay(p, x, y, r() * TAU, q, q * e, (u, v) => { const t = Math.atan2(v, u), d = (u * u + v * v) * (1 + 0.3 * Math.sin(t * 3 + f) + 0.16 * Math.sin(t * 7 + f)); return d > 0.8 ? -1 : h + 0.026 * q ** 0.8 * Math.sqrt(0.8 - d); }, (_u, _v, c) => { c[0] = k * 1.03; c[1] = k; c[2] = k * 0.95; }); }
    for (let i = 0; i < 110; i++) { const q = 2 + 8 * r() ** 2.4, e = 0.7 + 0.3 * r(), h = 0.42 + 0.16 * r(), k = 1.05 + 0.6 * r(); lay(p, r() * N, r() * N, r() * TAU, q, q * e, (u, v) => { const d = u * u + v * v; return d > 1 ? -1 : h + 0.2 * Math.sqrt(1 - d) * (q / 9); }, (_u, _v, c) => { c[0] = k * 0.98; c[1] = k; c[2] = k * 1.05; }); }
    for (let i = 0; i < 60; i++) { const l = 8 + 22 * r(), k = 0.7 + 0.7 * r(), b0 = (r() - 0.5) * 3; lay(p, r() * N, r() * N, r() * TAU, l, 4.5, (u, v) => { const q = v * 4.5 - b0 * u * u; return Math.abs(q) > 1 ? -1 : 0.6 + 0.05 * (1 - q * q); }, (_u, _v, c) => { c[0] = k * 1.1; c[1] = k; c[2] = k * 0.8; }); }
  },
  sand: (p, r) => {
    const w = field(r, 3, 3), s = field(r, 7, 3), g = field(r, 64, 2, 0.7), big = field(r, 2, 3);
    all(p, (o, x, y) => { const t = (y / N) * 15 + 1.5 * w[o] + 0.35 * s[o] + 0.0 * x, f = t - Math.floor(t), wave = f < 0.68 ? smooth(0, 0.68, f) : 1 - smooth(0.68, 1, f), much = clamp(0.62 + 0.9 * big[o]); p.h[o] = 0.2 + 0.55 * wave * much + 0.12 * s[o] + 0.05 * g[o] + 0.1 * r() * 0.3; const k = 0.95 + 0.1 * wave * much + 0.09 * g[o] + (r() - 0.5) * 0.16 + 0.06 * big[o]; paint(p, o, k, k * (1 - 0.02 * w[o]), k * (1 - 0.05 * w[o])); });
    for (let i = 0; i < 46; i++) { const q = 1.4 + 3.6 * r() ** 3, k = 0.55 + 0.75 * r(); lay(p, r() * N, r() * N, r() * TAU, q, q * 0.8, (u, v) => { const d = u * u + v * v; return d > 1 ? -1 : 0.95 + 0.1 * Math.sqrt(1 - d); }, (_u, _v, c) => { c[0] = k; c[1] = k * 0.95; c[2] = k * 0.9; }); }
  },
  snow: (p, r) => { const a = field(r, 2, 4, 0.42), b = field(r, 9, 4), g = field(r, 90, 1); all(p, o => { p.h[o] = 0.45 + 0.4 * a[o] + 0.07 * b[o] + 0.02 * g[o]; const k = 0.985 + 0.035 * a[o] + 0.02 * b[o] + (r() < 0.004 ? 0.35 : 0) + (r() - 0.5) * 0.03; paint(p, o, k * 0.995, k, k * 1.008); }); },
  // Loose stones on their own grit, laid one over the other: worn, no two of a size, some half sunk.
  stones: (p, r) => {
    const a = field(r, 5, 6, 0.6), g = field(r, 40, 3, 0.7), mo = field(r, 24, 3, 0.6); all(p, o => { p.h[o] = 0.08 + 0.08 * a[o] + 0.05 * g[o]; const k = 0.66 + 0.2 * a[o] + 0.22 * g[o]; paint(p, o, k * 1.04, k * 0.96, k * 0.86); });
    const n = 2300; for (let i = 0; i < n; i++) {
      const t = i / n, q = t < 0.62 ? 2.2 + 4.2 * r() : 5 + 25 * r() ** 3.2, e = 0.6 + 0.36 * r(), base = 0.04 + 0.3 * t * r() - 0.05 * r(), high = (0.05 + 0.0088 * q) * (0.7 + 0.5 * r()), f = r() * 9, c3 = 3 + Math.floor(3 * r()), flat = 0.12 + 0.5 * r(), tone = (0.66 + 0.62 * r()) * (0.9 + 0.12 * t), warm = (r() - 0.5) * 0.2, x = r() * N, y = r() * N, lean = (r() - 0.5) * 0.5;
      lay(p, x, y, r() * TAU, q, q * e, (u, v) => { const w = Math.atan2(v, u), d = (u * u + v * v) * (1 + 0.13 * Math.sin(w * c3 + f) + 0.07 * Math.sin(w * 7 + f * 2)); return d > 0.88 ? -1 : base + high * (Math.min(1, (1 - d / 0.88) / (1 - flat + 0.05)) ** 0.5) * (1 + lean * u); }, (u, v, c) => { const o = (Math.floor(y + v * q) & M) * N + (Math.floor(x + u * q) & M), k = tone * (0.9 + 0.16 * mo[o] + 0.12 * a[o]) * (1 - 0.12 * (u * u + v * v)); c[0] = k * (1 + warm); c[1] = k; c[2] = k * (1 - warm); });
    }
  },
  moss: (p, r) => {
    const f = field(r, 60, 2, 0.8), a = field(r, 4, 5), b = field(r, 12, 4, 0.6); all(p, o => { p.h[o] = 0.14 + 0.14 * a[o] + 0.05 * f[o]; const k = 0.42 + 0.12 * a[o] + 0.1 * f[o]; paint(p, o, k, k * 0.95, k * 0.7); });
    for (let i = 0; i < 1500; i++) { const q = 6 + 19 * r() ** 2.4, e = 0.68 + 0.32 * r(), x = r() * N, y = r() * N, o = (Math.floor(y) & M) * N + (Math.floor(x) & M), h = 0.1 + 0.16 * a[o] + 0.1 * r(), fz = r() * 9, tone = 0.88 + 0.26 * r(), warm = 0.24 * (r() - 0.42) + 0.12 * a[o]; lay(p, x, y, r() * TAU, q, q * e, (u, v) => { const t = Math.atan2(v, u), d = (u * u + v * v) * (1 + 0.22 * Math.sin(t * 3 + fz) + 0.14 * Math.sin(t * 5 + fz * 2)); return d > 0.86 ? -1 : h + (0.1 + 0.0085 * q) * Math.sqrt(0.86 - d); }, (u, v, c) => { const k = tone * (1.02 - 0.32 * (u * u + v * v)); c[0] = k * (1 + warm); c[1] = k; c[2] = k * (0.84 - warm * 0.5); }); }
    all(p, o => { const n = f[o] * 0.5 + (r() - 0.5) * 0.9 + 0.4 * b[o]; p.h[o] += 0.05 * n; const k = 1 + 0.34 * n; p.c[3 * o] *= k; p.c[3 * o + 1] *= k; p.c[3 * o + 2] *= k; });
    for (let i = 0; i < 22; i++) { const l = 6 + 12 * r(), k = 1.1 + 0.6 * r(); lay(p, r() * N, r() * N, r() * TAU, l, 1.3, () => 0.95, (_u, _v, c) => { c[0] = k * 1.35; c[1] = k * 0.92; c[2] = k * 0.7; }); }
  },
  leaves: (p, r) => {
    const a = field(r, 8, 4); all(p, o => { p.h[o] = 0.02; const k = 0.34 + 0.2 * a[o]; paint(p, o, k, k * 0.86, k * 0.8); }); const n = 620;
    for (let i = 0; i < n; i++) {
      const t = i / n, l = 15 + 16 * r(), w = l * (0.42 + 0.3 * r()), base = 0.06 + 0.72 * t + 0.1 * r(), tip = (r() - 0.5) * 0.24, roll = (r() - 0.5) * 0.24, cup = 0.12 * r(), old = r(), k0 = (0.62 + 0.75 * r()) * (0.72 + 0.4 * t), warm = old < 0.25 ? -0.1 : 0.16 * r(), lobes = r() < 0.4 ? 0.2 : 0, spots = r() * 9;
      lay(p, r() * N, r() * N, r() * TAU, l, w, (u, v) => { const half = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 1.7)) * (1 - 0.32 * u) * (1 - lobes + lobes * Math.cos(u * 17)); return Math.abs(v) > half ? (Math.abs(v) < 0.05 && u < -0.7 ? base : -1) : base + tip * u + roll * v + cup * v * v; }, (u, v, c) => { const rib = Math.abs(v) < 0.055 ? 1.24 : 1, vein = 1 + 0.09 * Math.sign(Math.sin((u - Math.abs(v) * 0.55) * 19)), edge = 1 - 0.2 * smooth(0.55, 1, Math.abs(v)), k = k0 * rib * vein * edge * (0.95 + 0.1 * Math.sin(spots + u * 5 + v * 4)); c[0] = k * (1 + warm); c[1] = k * (0.98 - (old < 0.25 ? 0 : 0.1 * r())); c[2] = k * (0.86 - warm); });
    }
  },
  needles: (p, r) => {
    const a = field(r, 7, 5), w = field(r, 4, 3); all(p, o => { p.h[o] = 0.1 + 0.1 * a[o]; const k = 0.4 + 0.24 * a[o]; paint(p, o, k * 1.05, k * 0.9, k * 0.76); }); const n = 5200;
    for (let i = 0; i < n; i++) { const t = i / n, l = 11 + 15 * r(), k = 0.5 + 0.5 * t + 0.55 * r(), green = r() < 0.05, x = r() * N, y = r() * N, h = 0.14 + 0.5 * t + 0.16 * r() + 0.12 * w[(Math.floor(y) & M) * N + (Math.floor(x) & M)]; lay(p, x, y, r() * TAU, l, 1.15, (_u, v) => h + 0.05 * (1 - v * v), (u, _v, c) => { const q = k * (0.9 + 0.12 * u); c[0] = q * (green ? 0.75 : 1.14); c[1] = q * (green ? 1.05 : 0.93); c[2] = q * 0.66; }); }
    for (let i = 0; i < 16; i++) { const l = 14 + 40 * r(), k = 0.5 + 0.5 * r(), b0 = (r() - 0.5) * 6; lay(p, r() * N, r() * N, r() * TAU, l, 7, (u, v) => { const q = (v * 7 - b0 * u * u) / 2; return Math.abs(q) > 1 ? -1 : 0.86 + 0.1 * (1 - q * q); }, (_u, _v, c) => { c[0] = k * 1.05; c[1] = k * 0.95; c[2] = k * 0.86; }); }
  },
  // Broken rock: faces worn over one another, hatched the way it split, pitted, stained and grown with lichen, and a few long cracks that end where they end.
  rock: (p, r) => {
    const a = field(r, 2, 7, 0.58), b = field(r, 9, 5, 0.62), l = field(r, 5, 6, 0.62), g = field(r, 110, 1), e = field(r, 3, 7, 0.56), q = field(r, 7, 5, 0.6), h = field(r, 26, 3, 0.55, 0.22), pit = field(r, 34, 2);
    all(p, o => { const ridge = 1 - Math.min(1, Math.abs(e[o]) * 2.1), fold = 1 - Math.min(1, Math.abs(q[o]) * 2.4), hole = smooth(0.42, 0.7, pit[o]) * smooth(-0.1, 0.4, b[o]); p.h[o] = 0.4 * a[o] + 0.2 * ridge * ridge + 0.1 * fold * fold + 0.05 * h[o] + 0.1 * b[o] - 0.05 * hole + 0.014 * g[o]; const k = (0.96 + 0.24 * a[o] + 0.22 * b[o] + 0.17 * (ridge - 0.5) + 0.09 * (fold - 0.5) + 0.07 * h[o] + 0.07 * g[o]) * (1 - 0.3 * hole), li = smooth(0.2, 0.45, l[o]) * 0.3, da = smooth(0.12, 0.5, -l[o]) * 0.26; paint(p, o, lerp(k, 1.15, li) * (1 - da), lerp(k, 1.16, li) * (1 - da), lerp(k * 0.97, 1.0, li) * (1 - da)); });
    for (let n = 0; n < 9; n++) { let x = r() * N, y = r() * N, way = r() < 0.65 ? (r() - 0.5) * 0.7 : Math.PI / 2 + (r() - 0.5) * 0.6; const long = 50 + 260 * r() ** 1.5, wide = 0.9 + 1.5 * r(), deep = 0.05 + 0.1 * r(); for (let t = 0; t < long; t++) { const fade = Math.min(1, t / 22, (long - t) / 40), R = wide * (0.5 + 0.5 * fade); if (r() < 0.05) way += (r() - 0.5) * 1.1; way += (r() - 0.5) * 0.16; x += Math.cos(way); y += Math.sin(way); for (let v = -4; v <= 4; v++) for (let u = -4; u <= 4; u++) { const d = Math.exp(-(u * u + v * v) / (R * R)) * fade, o = ((Math.floor(y) + v) & M) * N + ((Math.floor(x) + u) & M); if (d < 0.03) continue; p.h[o] -= deep * d * 0.35; for (let c = 0; c < 3; c++) p.c[3 * o + c] *= 1 - 0.13 * d; } } } eased(p.h, 1, 1);
  },
  // Rock that water or sand went over for ages: no edge left on it and no crack, a grain, and hollows where it was softer.
  worn: (p, r) => {
    const a = field(r, 2, 6, 0.5), b = field(r, 11, 5, 0.6), g = field(r, 110, 1), pit = field(r, 38, 2), l = field(r, 4, 5, 0.6);
    all(p, o => { const hole = smooth(0.38, 0.75, pit[o]) * smooth(-0.05, 0.4, b[o]), k = (0.98 + 0.17 * a[o] + 0.17 * b[o] + 0.08 * g[o]) * (1 - 0.22 * hole), st = 0.1 * smooth(0.05, 0.5, l[o]); p.h[o] = 0.5 * a[o] + 0.13 * b[o] + 0.02 * g[o] - 0.05 * hole; paint(p, o, k * (1 + st), k, k * (1 - st)); });
  },
  mud: (p, r) => {
    const a = field(r, 3, 5, 0.5), b = field(r, 12, 4), c1 = field(r, 5, 3), w = field(r, 6, 3), q = cells(r, 7, w, 30);
    all(p, o => { const crack = smooth(0.05, 0.0, q.e[o]) * smooth(-0.1, 0.35, c1[o]); p.h[o] = 0.5 + 0.32 * a[o] + 0.07 * b[o] - 0.3 * crack; const k = 0.98 + 0.24 * a[o] + 0.1 * b[o] - 0.4 * crack + (r() - 0.5) * 0.06; paint(p, o, k * 1.02, k, k * 0.97); });
    for (let i = 0; i < 40; i++) { const e = 1.6 + 5 * r() ** 2, k = 0.8 + 0.7 * r(); lay(p, r() * N, r() * N, r() * TAU, e, e * 0.8, (u, v) => { const d = u * u + v * v; return d > 1 ? -1 : 0.75 + 0.2 * Math.sqrt(1 - d); }, (_u, _v, c) => { c[0] = k; c[1] = k * 0.97; c[2] = k * 0.92; }); }
  },
  // Slabs of three widths in courses, not one quite level with the next, sand and a little moss in the joints, a corner gone here and there.
  paving: (p, r) => {
    const a = field(r, 3, 6, 0.6), b = field(r, 20, 4, 0.6), g = field(r, 100, 1), st = field(r, 4, 5, 0.6), rows = 4, H = N / rows, cuts: number[][] = [], tone: number[][] = [], lift: number[][] = []; for (let j = 0; j < rows; j++) { const n = 3 + (j % 2), w = Array.from({ length: n }, () => 0.75 + 0.6 * r()), t = w.reduce((q, v) => q + v, 0), off = r() * N; let x = off; cuts.push(w.map(v => (x += (v / t) * N) - off)); tone.push(w.map(() => 0.86 + 0.28 * r())); lift.push(w.map(() => r())); cuts[j].push(off); }
    all(p, (o, x, y) => { const j = Math.floor(y / H), off = cuts[j][cuts[j].length - 1], X = (((x - off) % N) + N) % N; let i = 0; while (i < cuts[j].length - 2 && X > cuts[j][i]) i++; const lo = i ? cuts[j][i - 1] : 0, hi = cuts[j][i], e = Math.min(X - lo, hi - X, y - j * H, (j + 1) * H - y) + 1.3 * b[o] + 2.4 * Math.max(0, st[o] - 0.2), joint = smooth(3.6, 1.6, e), k = tone[j][i] * (0.96 + 0.13 * a[o] + 0.07 * b[o] + 0.05 * g[o] - 0.12 * smooth(0.1, 0.4, st[o])) * (1 - 0.5 * joint), moss = joint * smooth(0.0, 0.3, a[o]); p.h[o] = (0.62 + 0.14 * lift[j][i] + 0.05 * a[o] + 0.03 * b[o]) * (1 - 0.6 * joint) + 0.05 * smooth(3, 9, e); paint(p, o, k * (1 - 0.25 * moss), k * (0.985 + 0.02 * moss), k * (0.955 - 0.35 * moss)); });
  },
  // Setts and round stones in bent rows, worn on top, dark between.
  cobbles: (p, r) => {
    const a = field(r, 3, 4), b = field(r, 26, 3, 0.6), n = 11, H = N / n; all(p, o => { p.h[o] = 0.1 + 0.05 * b[o]; const k = 0.4 + 0.12 * b[o]; paint(p, o, k, k * 0.95, k * 0.86); }); for (let j = 0; j < n; j++) { const m = 8, off = r() * N; let x = off; const w = Array.from({ length: m }, () => 0.8 + 0.45 * r()), t = w.reduce((q, v) => q + v, 0); for (let i = 0; i < m; i++) { const W = (w[i] / t) * N, cx = x + W / 2, cy = (j + 0.5) * H + 3.2 * Math.sin((cx / N) * TAU * 2 + j), k0 = 0.78 + 0.5 * r(), warm = 0.12 * (r() - 0.4), h = 0.42 + 0.2 * r(), tilt = 0.12 * (r() - 0.5), f = r() * 9; x += W; lay(p, cx, cy, (r() - 0.5) * 0.12, W / 2 - 1.6, H / 2 - 1.4, (u, v) => { const d = Math.abs(u) ** 3.2 + Math.abs(v) ** 3.2 + 0.05 * Math.sin(u * 5 + f) * Math.sin(v * 4 + f); return d > 1 ? -1 : h + 0.4 * (1 - d) ** 0.45 + tilt * u; }, (u, v, c) => { const o = (Math.floor(cy + v * H * 0.5) & M) * N + (Math.floor(cx + u * W * 0.5) & M), k = k0 * (0.96 + 0.14 * b[o] + 0.1 * a[o]); c[0] = k * (1 + warm); c[1] = k; c[2] = k * (1 - warm); }); } }
  },
  // Small stones pressed into black, worn grey where wheels go, with cracks and a mended place.
  tarmac: (p, r) => {
    const a = field(r, 2, 5), b = field(r, 9, 4), q = cells(r, 100, null, 0), tone = Float32Array.from({ length: q.count }, () => r()); all(p, o => { const t = tone[q.id[o]], s = smooth(0.5, 0.1, q.d[o]); p.h[o] = 0.4 + 0.42 * s * (0.4 + 0.6 * t) + 0.12 * a[o]; const k = 0.72 + 0.34 * t * s + 0.14 * a[o] + 0.1 * b[o]; paint(p, o, k, k * 0.995, k * 0.985); });
    for (let n = 0; n < 5; n++) { let x = r() * N, y = r() * N, way = r() * TAU; const long = 90 + 220 * r(); for (let t = 0; t < long; t++) { way += (r() - 0.5) * 0.5; x += Math.cos(way); y += Math.sin(way); for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const d = Math.exp(-(u * u + v * v) / 1.4) * Math.min(1, t / 20, (long - t) / 30), o = ((Math.floor(y) + v) & M) * N + ((Math.floor(x) + u) & M); p.h[o] -= 0.3 * d; for (let c = 0; c < 3; c++) p.c[3 * o + c] *= 1 - 0.4 * d; } } }
  },
  // Poured in bays with a joint between, brushed, stained, a hair crack across.
  concrete: (p, r) => {
    const a = field(r, 2, 6, 0.6), b = field(r, 14, 4, 0.6), g = field(r, 90, 1), f = field(r, 60, 2, 0.6, 0.12), s = field(r, 3, 5, 0.62); all(p, (o, x, y) => { const e = Math.min(x % (N / 2), N / 2 - (x % (N / 2)), y % (N / 2), N / 2 - (y % (N / 2))), joint = smooth(2.6, 1, e), k = (0.98 + 0.1 * a[o] + 0.06 * b[o] + 0.04 * g[o] + 0.04 * f[o] - 0.16 * smooth(0.12, 0.45, s[o])) * (1 - 0.55 * joint); p.h[o] = (0.6 + 0.1 * a[o] + 0.05 * f[o] + 0.04 * b[o]) * (1 - 0.7 * joint); paint(p, o, k, k * 0.99, k * 0.965); });
    let x = r() * N, y = 0, way = Math.PI / 2; for (let t = 0; t < 420; t++) { way += (r() - 0.5) * 0.35 + (Math.PI / 2 - way) * 0.02; x += Math.cos(way); y += Math.sin(way); for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const d = Math.exp(-(u * u + v * v) / 0.8), o = ((Math.floor(y) + v) & M) * N + ((Math.floor(x) + u) & M); p.h[o] -= 0.16 * d; for (let c = 0; c < 3; c++) p.c[3 * o + c] *= 1 - 0.26 * d; } }
  },
  // Ridges that run up the trunk, part and join again, with dark cracks between.
  furrowed: (p, r) => {
    const w = field(r, 2, 4), a = field(r, 3, 5, 0.6, 4), b = field(r, 8, 4, 0.6, 3), c = field(r, 4, 3), at = (f: Float32Array, x: number, y: number) => f[(Math.floor(y) & M) * N + (Math.floor(x) & M)];
    all(p, (o, x, y) => { const sx = x + 46 * w[o] + 12 * c[o], v = Math.abs(at(a, sx, y)), u = Math.abs(at(b, sx * 1 + 90, y)), ridge = smooth(0.0, 0.3, v) * (0.72 + 0.28 * smooth(0, 0.3, u)), cross = smooth(0.42, 0.5, Math.abs(((y / N) * 7 + 2.5 * w[o] + 1.4 * at(a, sx + 200, y * 0 + 40)) % 1)); p.h[o] = ridge * (0.8 + 0.2 * b[o]) - 0.1 * (1 - cross) * ridge + 0.08 * c[o]; const k = 0.42 + 0.72 * ridge + 0.2 * b[o] + 0.12 * c[o]; paint(p, o, k * 1.02, k, k * (0.93 + 0.08 * ridge)); });
  },
  // Close and grey, with wrinkles across, stains that run down, and pale lichen.
  smooth: (p, r) => {
    const a = field(r, 3, 5, 0.55), b = field(r, 2, 4, 0.5, 4), l = field(r, 4, 6, 0.62), g = field(r, 60, 2), f = field(r, 14, 3, 0.6, 0.35); all(p, o => { const wr = smooth(0.08, 0, Math.abs(f[o])) * smooth(-0.1, 0.3, a[o]); p.h[o] = 0.5 + 0.2 * a[o] - 0.22 * wr + 0.03 * g[o]; const k = 0.98 + 0.14 * a[o] + 0.18 * b[o] - 0.16 * wr + 0.04 * g[o], li = smooth(0.16, 0.36, l[o]) * 0.5; paint(p, o, lerp(k, 1.3, li), lerp(k, 1.36, li), lerp(k, 1.2, li)); });
    for (let i = 0; i < 26; i++) { const e = 2.5 + 5 * r(); lay(p, r() * N, r() * N, 0, e * 1.5, e * 0.6, (u, v) => (u * u + v * v > 1 ? -1 : 1), (_u, _v, c) => { c[0] = 0.62; c[1] = 0.58; c[2] = 0.52; }); }
  },
  // White skin that peels across, with dark dashes and black scars where twigs were.
  papery: (p, r) => {
    const a = field(r, 3, 4), b = field(r, 3, 4, 0.55, 3), f = field(r, 26, 3, 0.6, 0.18), g = field(r, 70, 1); all(p, o => { const peel = smooth(0.24, 0.3, f[o]) * smooth(0.02, 0.3, a[o]); p.h[o] = 0.6 + 0.12 * a[o] + 0.08 * f[o] - 0.12 * peel; const k = 1.02 + 0.07 * a[o] + 0.1 * b[o] + 0.06 * f[o] + 0.03 * g[o]; paint(p, o, k * lerp(1, 0.86, peel), k * lerp(0.985, 0.66, peel), k * lerp(0.95, 0.46, peel)); });
    for (let i = 0; i < 260; i++) { const l = 6 + 52 * r() ** 2.2, w = 0.9 + 2.6 * r() ** 1.6, k = 0.12 + 0.26 * r(); lay(p, r() * N, r() * N, (r() - 0.5) * 0.06, l, w, (u, v) => (Math.abs(v) > 1 - u * u ? -1 : 0.62), (_u, _v, c) => { c[0] = k * 1.05; c[1] = k; c[2] = k * 0.92; }); }
    for (let i = 0; i < 13; i++) { const q = 14 + 44 * r() ** 1.5, f0 = r() * 9; lay(p, r() * N, r() * N, 0, q, q * 0.62, (u, v) => { const t = Math.atan2(v, u), d = Math.abs(u) + Math.abs(v) + 0.16 * Math.sin(t * 9 + f0) + 0.1 * Math.sin(t * 17 + f0); return d > 0.86 ? -1 : 0.7 - 0.2 * (1 - d); }, (u, v, c) => { const k = 0.1 + 0.12 * Math.abs(u * v) + 0.06 * r(); c[0] = k * 1.1; c[1] = k; c[2] = k * 0.9; }); }
  },
  // Plates between deep cracks, flaking in thin layers.
  plates: (p, r) => {
    const w = field(r, 5, 4), b = field(r, 12, 4, 0.6), l = field(r, 5, 5, 0.6), q = cells(r, 6, w, 34), tone = Float32Array.from({ length: q.count }, () => 0.8 + 0.42 * r()), lift = Float32Array.from({ length: q.count }, () => r()); all(p, o => { const crack = smooth(0.13, 0.03, q.e[o]), t = (l[o] * 3.2 + 9) % 1, flake = smooth(0, 0.18, t) * 0.5 + 0.5; p.h[o] = (0.42 + 0.22 * lift[q.id[o]] + 0.18 * flake + 0.1 * b[o]) * (1 - crack * 0.86); const k = tone[q.id[o]] * (0.76 + 0.26 * flake + 0.2 * b[o]) * (1 - 0.66 * crack), warm = 0.12 * l[o]; paint(p, o, k * (1.05 + warm), k * 0.98, k * (0.9 - warm)); });
  },
  // The scars of old leaves, ring upon ring, and fibres down them.
  ringed: (p, r) => {
    const w = field(r, 3, 3), f = field(r, 3, 4, 0.6, 14), b = field(r, 8, 4); all(p, (o, _x, y) => { const t = (y / N) * 9 + 0.42 * w[o], k0 = t - Math.floor(t), ring = smooth(0, 0.12, k0) * (1 - 0.45 * k0), crack = smooth(0.12, 0.02, Math.abs(f[o])) * smooth(-0.2, 0.4, b[o]); p.h[o] = 0.3 + 0.5 * ring - 0.18 * crack + 0.05 * b[o]; const k = 0.62 + 0.46 * ring + 0.16 * f[o] + 0.14 * b[o] - 0.26 * crack; paint(p, o, k * 1.02, k, k * 0.95); });
  },
};
/** The most a colour in the picture is above the mean: a picture keeps an eighth of a bit to say it with. */
export const TOP = 2.5;
/** One tile as two pictures: what colour it is beside its mean, with its height; and which way it faces, with how open it lies. */
export function tile(kind: Tile, seed: number): { colour: Uint8Array; relief: Uint8Array } {
  const p: Plate = { h: new Float32Array(N * N), c: new Float32Array(N * N * 3) }, r = seeded(seed * 131 + kind.length * 7 + kind.charCodeAt(0)); MAKE[kind](p, r);
  const colour = new Uint8Array(N * N * 4), relief = new Uint8Array(N * N * 4), sum = [0, 0, 0], { wide, deep } = MEASURE[kind]; let lo = Infinity, hi = -Infinity; for (let i = 0; i < N * N; i++) { const h = p.h[i]; if (h < lo) lo = h; if (h > hi) hi = h; } for (let i = 0; i < N * N; i++) p.h[i] = (p.h[i] - lo) / (hi - lo || 1);
  // How much of the sky each place sees, from how high its surroundings stand beside it, near and wider.
  const near = blur(p.h, 4), wider = blur(near, 14), open = new Float32Array(N * N); for (let i = 0; i < N * N; i++) open[i] = clamp(1 - 1.9 * Math.max(0, near[i] - p.h[i]) - 1.5 * Math.max(0, wider[i] - p.h[i]), 0.12, 1);
  for (let i = 0; i < N * N; i++) for (let q = 0; q < 3; q++) sum[q] += p.c[3 * i + q] * (0.45 + 0.55 * open[i]);
  const slope = (deep / (wide / N)) / 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = (p.h[y * N + ((x + 1) & M)] - p.h[y * N + ((x - 1) & M)]) * slope, dy = (p.h[((y + 1) & M) * N + x] - p.h[((y - 1) & M) * N + x]) * slope, l = Math.hypot(dx, dy, 1);
    for (let q = 0; q < 3; q++) colour[4 * i + q] = clamp(((p.c[3 * i + q] * (0.45 + 0.55 * open[i])) / (sum[q] / (N * N)) / TOP)) * 255; colour[4 * i + 3] = p.h[i] * 255;
    relief[4 * i] = (0.5 - (0.5 * dx) / l) * 255; relief[4 * i + 1] = (0.5 - (0.5 * dy) / l) * 255; relief[4 * i + 2] = open[i] * 255; relief[4 * i + 3] = 255;
  }
  return { colour, relief };
}
function blur(a: Float32Array, k: number): Float32Array {
  const one = (s: Float32Array, step: number, line: number): Float32Array => { const o = new Float32Array(N * N), w = 2 * k + 1; for (let j = 0; j < N; j++) { let t = 0; for (let i = -k; i <= k; i++) t += s[j * line + (i & M) * step]; for (let i = 0; i < N; i++) { o[j * line + i * step] = t / w; t += s[j * line + ((i + k + 1) & M) * step] - s[j * line + ((i - k) & M) * step]; } } return o; };
  return one(one(a, 1, N), N, 1);
}
