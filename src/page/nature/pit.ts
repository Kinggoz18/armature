// Where a tree stands in ground that people laid, the ground is open round its foot: a square of earth, a little heaped, in an edge of stone.
import { Heap, clamp, lerp, seeded, times, type RGB, type V3 } from './tools.ts';
import { hash as hash2 } from './shade.ts';

export interface Pit { x: number; z: number; /** How thick the trunk is. */ trunk: number }
/** All of them in one mesh. They lie the way the paving does; `y` is how high the ground is. */
export function pits(list: Pit[], y: (x: number, z: number) => number, turn: number, stone: RGB, earth: RGB, seed: number): Heap {
  const h = new Heap(), c = Math.cos(turn), s = Math.sin(turn);
  for (const p of list) {
    const r = seeded(Math.floor(seed + 971 * p.x + 7919 * p.z)), half = clamp(3.4 * p.trunk + 0.35, 0.5, 1.1), edge = 0.11, top = 0.025, y0 = y(p.x, p.z), at = (a: number, b: number, up: number): V3 => [p.x + a * c + b * s, y0 + up, p.z - a * s + b * c], N = (a: number, b: number): V3 => [a * c + b * s, 0, -a * s + b * c];
    // The edge: long stones laid end to end on each side, each its own shade, with a rounded inner and outer upper edge.
    for (let e = 0; e < 4; e++) { const q = (e * Math.PI) / 2, cs = Math.cos(q), sn = Math.sin(q), L = (t: number, w: number, up: number): V3 => at(t * cs + w * sn, -t * sn + w * cs, up), n = 2 + (half > 0.8 ? 1 : 0), len = (2 * half + edge) / n; for (let i = 0; i < n; i++) { /* each side takes one corner */ const a0 = -half - edge + i * len + 0.003, a1 = a0 + len - 0.006, k = 0.84 + 0.3 * r(), tint = times(stone, k), up: V3 = [0, 1, 0], out = N(sn, cs), inn: V3 = [-out[0], 0, -out[2]], lift = 0.006 * r();
      const quad = (P: V3[], M: V3, dark = 1): void => { const v = P.map(w => h.at(w[0], w[1], w[2], M[0], M[1], M[2], 0, 0, tint[0] * dark, tint[1] * dark, tint[2] * dark)); h.quad(v[0], v[1], v[2], v[3]); };
      quad([L(a0, half + 0.012, top + lift), L(a0, half + edge - 0.012, top + lift), L(a1, half + edge - 0.012, top + lift), L(a1, half + 0.012, top + lift)], up); quad([L(a0, half + edge - 0.012, top + lift), L(a0, half + edge, -0.03), L(a1, half + edge, -0.03), L(a1, half + edge - 0.012, top + lift)], out, 0.9); quad([L(a0, half, -0.05), L(a0, half + 0.012, top + lift), L(a1, half + 0.012, top + lift), L(a1, half, -0.05)], inn, 0.72); } }
    // The earth, higher towards the trunk, with crumbs and dips in it.
    const m = 9, id: number[][] = [], lie = (a: number, b: number): number => { const d = Math.max(Math.abs(a), Math.abs(b)) / half; return lerp(0.045, -0.012, clamp(d)) + 0.022 * (hash2(Math.round(a * 31) + 7, Math.round(b * 31) + Math.floor(p.x * 3)) - 0.5); };
    for (let i = 0; i <= m; i++) { id.push([]); for (let j = 0; j <= m; j++) { const a = (i / m - 0.5) * 2 * half, b = (j / m - 0.5) * 2 * half, e = half / m, nx = (lie(a - e, b) - lie(a + e, b)) / (2 * e), nz = (lie(a, b - e) - lie(a, b + e)) / (2 * e), l = Math.hypot(nx, 1, nz), W = at(a, b, lie(a, b)), M = N(nx, nz), k = 0.72 + 0.5 * hash2(i * 13 + Math.floor(p.z * 5), j * 7); id[i].push(h.at(W[0], W[1], W[2], M[0] / l, 1 / l, M[2] / l, 0, 0, earth[0] * k, earth[1] * k, earth[2] * k)); } }
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) h.quad(id[i][j], id[i][j + 1], id[i + 1][j + 1], id[i + 1][j]);
  }
  return h;
}
