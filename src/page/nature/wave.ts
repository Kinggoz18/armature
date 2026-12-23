// One great wave that rises, throws its lip forward, curls over and falls into foam, all of that side by side along its crest, as in a photograph of one: on one
// side it still stands unbroken, in the middle its lip goes over, on the other side it has come down. Whoever rides it is on its face, just ahead of where it breaks.
// It is reckoned along its crest (a, the way a rider goes), towards where it runs (p) and up (y), all in heights of the wave, with 0 where the sea lies.
import { Heap, Noise, clamp, held, lerp, seeded, smooth, type V2, type V3 } from './tools.ts';

/** Its cut from the back over the crest and the lip, under the lip, down the face and out before it, at four moments: standing, throwing, curled over, come down. */
const CUTS: V2[][] = [
  [[-5.2, 0], [-3.1, 0.12], [-1.75, 0.42], [-0.82, 0.8], [-0.2, 1], [0.02, 0.985], [0.1, 0.94], [0.16, 0.885], [0.2, 0.84], [0.24, 0.775], [0.31, 0.655], [0.43, 0.49], [0.66, 0.29], [1.05, 0.11], [1.75, 0], [4.2, 0]],
  [[-5.2, 0], [-3.1, 0.13], [-1.7, 0.45], [-0.76, 0.85], [-0.1, 1.03], [0.24, 1.04], [0.56, 0.985], [0.83, 0.83], [0.74, 0.8], [0.42, 0.865], [0.13, 0.75], [0.02, 0.5], [0.16, 0.26], [0.62, 0.08], [1.5, -0.02], [4.2, 0]],
  [[-5.2, 0], [-3.0, 0.13], [-1.6, 0.44], [-0.7, 0.82], [-0.06, 1.0], [0.42, 1.0], [0.98, 0.76], [1.36, 0.1], [1.25, 0.17], [0.9, 0.65], [0.34, 0.77], [-0.02, 0.48], [0.13, 0.2], [0.55, 0.045], [1.2, -0.03], [4.2, 0]],
  [[-5.2, 0], [-3.0, 0.1], [-1.7, 0.3], [-0.95, 0.5], [-0.35, 0.6], [0.2, 0.63], [0.66, 0.6], [1.02, 0.47], [1.24, 0.32], [1.4, 0.18], [1.52, 0.09], [1.62, 0.03], [1.78, 0], [2.0, 0], [2.6, 0], [4.2, 0]],
];
const EACH = 6, N = CUTS[0].length;
/** Whether what was said of the water is one great wave. */
export const isGreat = (w: unknown): boolean => { const o = (typeof w === 'string' ? { kind: w } : w && typeof w === 'object' ? w : {}) as { kind?: unknown; breaking?: unknown }; return !!o.breaking || /wave|breaker|surf|swell|barrel|tsunami/i.test(String(o.kind ?? '')); };

export class Breaker {
  readonly high: number; /** Which way its lip comes over first, as the viewer sees it. */ readonly curl: 1 | -1; readonly sided: boolean; private readonly n: Noise; private readonly seed: number;
  /** Where the place on its face lies that a rider has, which way the wave runs (radians from +z) and which way along it a rider goes. */ x = 0; z = 0; way = 0; along: 1 | -1 = 1; placed = false; /** That place in the cut: how far forward, how high, how steep. */ spot: { p: number; y: number; steep: number } = { p: 0, y: 0, steep: 0 }; private readonly from: number;
  /** What lies in the water, so that it does not run through it: a place on its underside, how far it reaches each way (its length runs towards `turn`), and how it leans. */ readonly hulls: { x: number; y: number; z: number; long: number; wide: number; turn: number; lean: V2; /** A hull: how deep it lies. */ deep?: number }[] = [];
  /** It leaves a track behind whoever rides it. */ rider = false;
  constructor(o: { height?: number; side?: string; /** It does not lift what stands in the middle, but comes on this many metres behind it. */ from?: number }, seed: number) {
    this.high = held('land water.height', o.height, 0.8, 30, 3.6); this.curl = /right/i.test(String(o.side ?? '')) ? 1 : -1; this.sided = /right|left/i.test(String(o.side ?? '')); this.x = 0; this.way = 0.6; this.n = new Noise(seed + 401); this.seed = seed;
    this.from = o.from ?? 0; this.sit(0.25);
  }
  /** What stands in the middle is this high on its face, in shares of its height: low on it a board holds, and lower still a boat; or it is still before the wave. */
  sit(want: number): void {
    const c = this.cut(0); let best = 0; for (let i = 0; i < c.length; i++) if (i > EACH * 9 && Math.abs(c[i][1] - want) < Math.abs(c[best][1] - want)) best = i; const a = c[best - 2], b = c[best + 2]; this.spot = this.from > 0.5 ? { p: 1.5 + this.from / this.high, y: 0, steep: 0 } : { p: c[best][0], y: c[best][1], steep: Math.atan2(a[1] - b[1], b[0] - a[0]) };
  }
  put(x: number, z: number, way: number, along: 1 | -1): void { this.x = x; this.z = z; this.way = way; this.along = along; this.placed = true; }
  /** How high the sea lies where a rider's place is at 0. */ get level(): number { return -this.spot.y * this.high; }
  /** From the world to its own measures, and back. */
  seen(x: number, z: number): V2 { const dx = (x - this.x) / this.high, dz = (z - this.z) / this.high, s = Math.sin(this.way), c = Math.cos(this.way); return [(dx * c - dz * s) * this.along, dx * s + dz * c + this.spot.p]; }
  world(a: number, p: number): V2 { const s = Math.sin(this.way), c = Math.cos(this.way), l = a * this.along * this.high, t = (p - this.spot.p) * this.high; return [this.x + l * c + t * s, this.z - l * s + t * c]; }
  /** How far it has broken at a place along it, 0 standing to 3 come down, and how high it is there. */
  private when(a: number): { t: number; k: number } { const t = a > 1.7 ? 0 : a > -0.75 ? smooth(1.7, -0.75, a) : a > -2.2 ? 1 + smooth(-0.75, -2.2, a) : 2 + smooth(-2.2, -4.0, a); return { t, k: lerp(1, 0.5, smooth(1.5, 9, a)) * lerp(1, 0.42, smooth(-3.6, -10, a)) * smooth(14.5, 10.5, Math.abs(a)) }; }
  /** The cut through it at a place along it, as a line of places from its back to before its foot. */
  cut(a: number): V2[] {
    const { t, k } = this.when(a), i0 = Math.min(2, Math.floor(t)), f = t - i0, A = CUTS[i0], B = CUTS[i0 + 1], P: V2[] = A.map((q, i) => [lerp(q[0], B[i][0], f) * (i > 3 && i < 13 ? 1 : lerp(1, 1.15, 1 - k)), lerp(q[1], B[i][1], f) * k]), out: V2[] = [], at = (i: number): V2 => P[clamp(i, 0, N - 1)];
    for (let i = 0; i + 1 < N; i++) for (let j = 0; j < EACH; j++) { const u = j / EACH, u2 = u * u, u3 = u2 * u, [a0, b0, c0, d0] = [at(i - 1), at(i), at(i + 1), at(i + 2)], m = (q: 0 | 1): number => 0.5 * (2 * b0[q] + (c0[q] - a0[q]) * u + (2 * a0[q] - 5 * b0[q] + 4 * c0[q] - d0[q]) * u2 + (3 * b0[q] - a0[q] - 3 * c0[q] + d0[q]) * u3); out.push([m(0), m(1)]); } out.push([...P[N - 1]]); return out;
  }
  /** How high the water stands over a place: on the face, not on the lip that goes over it. */
  height(x: number, z: number): number { const [a, p] = this.seen(x, z); if (Math.abs(a) > 14 || p < -5 || p > 4) return this.level; const c = this.cut(a); let y = 0; for (let i = c.length - 1; i > 0; i--) { const q = c[i], r = c[i - 1]; if ((r[0] <= p && p <= q[0]) || (q[0] <= p && p <= r[0])) { y = lerp(q[1], r[1], (p - q[0]) / (r[0] - q[0] || 1e-6)); break; } } return this.level + y * this.high; }
  /** How far the flat sea keeps below at a place, where this lies over it: 1 under it, 0 outside. */
  under(x: number, z: number): number { const [a, p] = this.seen(x, z); return smooth(14.1, 13.5, Math.abs(a)) * smooth(3.4, 3.05, p) * smooth(-4.95, -4.6, p); }
  /** Places on it that belong to a picture of who rides it: its lip where it goes over, and its crest above and before them. */
  shown(): V3[] { return ([[-1.05, 6.2], [-0.25, 5.3], [0.5, 4.5]] as V2[]).map(([a, q]) => { const c = this.cut(a), [p, y] = c[Math.round(q * EACH)], [x, z] = this.world(a, p); return [x, this.level + y * this.high, z]; }); }
  /** Its skin, put into that of the sea. Where a point has its place in a picture there is here how many metres it is along the wave and down over it; its three colours are how much light reaches it (up to a half: above that it is flat sea), how much foam lies on it, and how thin it is, so that light comes through. */
  skin(h: Heap = new Heap()): Heap {
    const H = this.high, n = this.n, cols: number[] = []; for (let a = -14.5; a < 14.5;) { cols.push(a); a += this.rider && a > -0.5 && a < 0.45 ? 0.035 : a > -4.6 && a < 2.2 ? 0.085 : a > -7 && a < 5 ? 0.17 : 0.55; } cols.push(14.5); const cuts = cols.map(a => this.cut(a)), m = cuts[0].length;
    const G = cols.map((a, i) => cuts[i].map(([p, y], j) => {
      const { t } = this.when(a), q = j / EACH, down = smooth(2.25, 3, t), front = smooth(2.5, 5, q) * smooth(13, 10.5, q), lip = smooth(4.4, 6.2, q) * smooth(9.4, 7.8, q) * smooth(0.25, 1, t), edge = smooth(5.8, 6.9, q) * smooth(8.6, 7.4, q) * smooth(0.35, 1.1, t), rough = n.sum(a * 1.7, p * 1.7 + y * 2.1, 3), fold = n.sum(a * 0.7 + 3, y * 0.5 + p * 0.35, 2);
      // Foam boils up where it has come down; the lip is drawn out into fingers; the face is ribbed by the water that is drawn up it.
      const boil = down * front * (0.16 * rough + 0.09 * n.at(a * 5.1, (p + y) * 5.3)), finger = edge * 0.09 * n.at(a * 6.3 + 9, 4), rib = smooth(9.2, 10.4, q) * smooth(13.4, 12, q) * (1 - down) * 0.012 * n.at(a * 5.5 + 0.8 * y, 7);
      const foam = clamp(Math.max(down * smooth(1.7, 3.4, q) * smooth(14, 12.4, q) * (0.85 + 0.5 * rough), edge * (0.75 + 0.6 * n.at(a * 4 + 2, 9)), smooth(1.6, 2.4, t) * smooth(9.4, 11, q) * 0.5, smooth(-0.4, -2.6, a) * smooth(12.4, 13.2, q) * smooth(15.2, 13.8, q) * (0.75 + 0.4 * rough), (1 - down) * smooth(9.6, 11.5, q) * smooth(14.6, 12.6, q) * (0.1 + 0.12 * fold), smooth(1.2, -2.5, a) * smooth(3.4, 1.8, q) * smooth(0.4, 1.6, q) * (0.26 + 0.3 * fold))), thin = clamp(Math.max(lip, smooth(3, 4.6, q) * smooth(11.6, 8.6, q) * 0.85) * (1 - 0.6 * down) * (0.86 + 0.3 * fold));
      // Behind whoever rides it their track goes back over the face.
      const track = this.rider && a < 0.1 && a > -1.5 ? smooth(1.4, 0.5, Math.abs((this.spot.y + 0.3 * smooth(0.05, -1.5, a) - y) / (0.035 - 0.05 * a))) * smooth(9.6, 10.2, q) * smooth(13.2, 12.6, q) * smooth(-1.5, -0.9, a) * smooth(0.1, -0.02, a) * (0.9 + 0.3 * rough) : 0;
      // Under the lip less light comes in the deeper one is.
      const roof = smooth(0.2, 1.1, t) * (1 - down), shade = 1 - roof * 0.62 * smooth(7.2, 8.4, q) * smooth(12.6, 10.6, q) - 0.25 * down * smooth(9, 12, q) * smooth(13.4, 12.6, q);
      return { shade, p: p + boil * 0.8 + finger, y: y + boil + 0.35 * finger, a: a + 0.05 * boil + rib, foam: clamp(Math.max(foam, track)), thin, low: q < 0.4 || q > 14.6 || Math.abs(a) > 14 };
    }));
    const pos = (i: number, j: number): V3 => { const g = G[i][j], [x, z] = this.world(g.a, g.p); const y = this.level + g.y * H - (g.low ? 0.12 : 0); return [x, /* the face, not the lip over it */ j > 9.2 * EACH ? this.bent(x, y, z) : y, z]; }, down = cuts.map(c => { let s = 0; return c.map(([p, y], j) => (j ? (s += Math.hypot(p - c[j - 1][0], y - c[j - 1][1]) * H) : 0)); }), at = G.map((c, i) => c.map((g, j) => { const A = pos(Math.max(0, i - 1), j), B = pos(Math.min(cols.length - 1, i + 1), j), C = pos(i, Math.max(0, j - 1)), D = pos(i, Math.min(m - 1, j + 1)), u: V3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v: V3 = [D[0] - C[0], D[1] - C[1], D[2] - C[2]], N: V3 = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = (Math.hypot(...N) || 1) * this.along, P = pos(i, j); return h.at(P[0], P[1], P[2], N[0] / l, N[1] / l, N[2] / l, cols[i] * H, down[i][j], 0.5 * clamp(g.shade), j > 9.2 * EACH && this.hulls.length ? Math.max(g.foam, this.wash(P[0], P[1], P[2])) : g.foam, g.thin); }));
    for (let i = 0; i + 1 < cols.length; i++) for (let j = 0; j + 1 < m; j++) if (this.along > 0) h.quad(at[i][j], at[i][j + 1], at[i + 1][j + 1], at[i + 1][j]); else h.quad(at[i + 1][j], at[i + 1][j + 1], at[i][j + 1], at[i][j]); return h;
  }
  /** White water along the edge of a board, more of it towards its tail and on the side of the wave. */
  private wash(x: number, y: number, z: number): number { let k = 0; for (const q of this.hulls) { if (q.deep) continue; const dx = x - q.x, dz = z - q.z, s = Math.sin(q.turn), c = Math.cos(q.turn), u = dx * s + dz * c, v = dx * c - dz * s, d = Math.hypot(Math.max(0, Math.abs(u) - q.long / 2), Math.max(0, Math.abs(v) - q.wide / 2)), [a] = this.seen(x, z); k = Math.max(k, smooth(0.34, 0.06, d) * smooth(0.42, 0.16, Math.abs(y - q.y - dx * q.lean[0] - dz * q.lean[1])) * (0.62 + 0.3 * smooth(0.2, -0.3, (a * this.high) / q.long))); } return k; }
  /** The water gives way to what lies in it, and bears it from below: a board lies on it all along. A hull is open above, so that the water is only kept out of the inside of it. */
  private bent(x: number, y: number, z: number): number { for (const q of this.hulls) { const dx = x - q.x, dz = z - q.z, s = Math.sin(q.turn), c = Math.cos(q.turn), u = dx * s + dz * c, v = dx * c - dz * s, top = q.y + dx * q.lean[0] + dz * q.lean[1]; if (q.deep) { const e = Math.hypot(u / (q.long * 0.5), v / (q.wide * 0.5)); if (e < 1 && y > top - q.deep) { const high = 0.4 + 0.35 * q.wide; /* the wall that stands over its bow stays where it is */ y = lerp(y, lerp(top - q.deep, y, smooth(0.86, 1, e)), smooth(1.5 * high, 0.8 * high, y - top)); } continue; } const d = Math.hypot(Math.max(0, Math.abs(u) - q.long / 2), Math.max(0, Math.abs(v) - q.wide / 2)), soft = 0.35 + 0.25 * q.wide; if (d > soft) continue; const over = 0.3 + 0.3 * q.wide; /* what stands high over it is the wall behind it, and stays */ y = lerp(y, lerp(top, y, smooth(0, soft, d)), y > top ? smooth(2 * over, over, y - top) : smooth(1.1, 0.6, top - y)); } return y; }
  /** Drops torn off the edge of the lip and thrown up where it comes down. */
  spray(): Heap {
    const h = new Heap(), r = seeded(this.seed + 71), H = this.high, drop = (a: number, p: number, y: number, s: number): void => { if (y < 0.01) return; const [x, z] = this.world(a, p), Y = this.level + y * H, k = 0.86 + 0.14 * r(), c: V3 = [k, k, k], v = [[1, 0, 0], [-1, 0, 0], [0, 1.25, 0], [0, -1.25, 0], [0, 0, 1], [0, 0, -1]].map(([X, Q, Z]) => h.at(x + X * s, Y + Q * s, z + Z * s, X, Q, Z, 1, 0, ...c)); for (const [i, j, q] of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]]) h.tri(v[i], v[j], v[q]); };
    for (let i = 0; i < 2600; i++) { const a = lerp(1.1, -3.4, r() ** 0.8), { t } = this.when(a), c = this.cut(a), e = c[EACH * 7 - Math.floor(r() * EACH * 1.4)], far = r() ** 2.4, up = r(); if (r() > smooth(0.3, 1, t)) continue; drop(a + 0.12 * (r() - 0.5), e[0] + 0.1 * (r() - 0.4) - 0.55 * far * up, e[1] + 0.02 + 0.3 * far * up, H * 0.003 * (0.3 + 1.7 * r() ** 4)); }
    // What the rail throws up behind whoever rides it: a fan, dense where it leaves the water.
    if (this.rider) { const q = this.hulls[0], a0 = q ? -0.36 * q.long / H : -0.2; for (let i = 0; i < 1100; i++) { const u = r() ** 1.5, f = r() ** 1.8, y = this.spot.y + 0.1 * u; drop(a0 + 0.06 - 0.62 * u + 0.05 * (r() - 0.5), this.spot.p - 0.04 - 0.16 * u + 0.07 * (r() - 0.5) + 0.05 * f, y + (0.03 + 0.42 * u * (1 - 0.6 * u)) * f, H * 0.0024 * (0.35 + 1.5 * r() ** 3)); } }
    for (let i = 0; i < 2600; i++) { const a = lerp(-1.6, -8, r() ** 1.3), g = r(), { t, k } = this.when(a), far = r() ** 1.8; if (t < 1.7) continue; drop(a, lerp(0.7, 1.6, g) + 0.5 * (r() - 0.5) * far, k * (lerp(0.55, 0.1, g) + 0.75 * far * (0.4 + r())), H * 0.0032 * (0.3 + 1.8 * r() ** 4)); } return h;
  }
}
