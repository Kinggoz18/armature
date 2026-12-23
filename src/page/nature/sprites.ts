// Sprays of leaves and needles, tufts of grass, single leaves, blossoms, bare twigs: painted once, leaf by leaf, on a clear ground, and carried by
// flat cards a thousand times over. A leaf tree has a hundred thousand leaves; twenty on a card of two triangles is how it can have them.
// The colours are shares of the colour the card is given, so one picture serves every season.
import * as THREE from 'three';
import { clamp, lerp, smooth, seeded, TAU, type RGB } from './tools.ts';

export const LEAVES = ['oval', 'round', 'long', 'lobed', 'hand', 'heart'] as const;
export type LeafShape = (typeof LEAVES)[number];
/** The colour a card is given is met at this share of white, so that what catches the light can be brighter than it. */
export const BRIGHT = 1.7;
type Rnd = () => number;
/** Half as wide as it is long, usually; how wide each kind is for its length. */
export const LEAF_WIDE: Record<LeafShape, number> = { oval: 0.5, round: 0.86, long: 0.2, lobed: 0.6, hand: 1.0, heart: 0.82 };
/** How far a leaf goes out from its middle line at a place along it, 0 at the stalk and 1 at the tip, as a share of its half width. */
const HALF: Record<LeafShape, (u: number) => number> = {
  oval: u => Math.sin(Math.PI * u ** 0.86) ** 0.8, round: u => Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)), long: u => Math.sin(Math.PI * u ** 0.75) ** 0.75, lobed: u => Math.sin(Math.PI * u ** 1.12) ** 0.7 * (0.72 + 0.28 * Math.cos(u * 25.5 + 2.6)), hand: () => 1, heart: u => (u < 0.24 ? Math.sqrt(Math.max(0, 1 - ((0.24 - u) / 0.24) ** 2)) : Math.cos(((u - 0.24) / 0.76) * Math.PI * 0.5) ** 0.72),
};
const TABLE = new Map<LeafShape, Float32Array>(), table = (k: LeafShape): Float32Array => TABLE.get(k) ?? TABLE.set(k, Float32Array.from({ length: 257 }, (_, i) => HALF[k](i / 256) || 0)).get(k)!;
/** How far inside a leaf's edge a place is, as a share of its half width; u runs along it, v across from -1 to 1. */
export function inLeaf(kind: LeafShape, u: number, v: number): number {
  if (kind !== 'hand') return u < 0 || u > 1 ? -1 : table(kind)[(u * 256) | 0] - Math.abs(v);
  // Five fingers about the end of the stalk, each drawn out to a point.
  const x = u - 0.3, y = v * 0.5, r2 = x * x + y * y; if (r2 > 0.52) return -1; const t = (FINGERS ??= fingers()); return (t[Math.min(256, (Math.abs(Math.atan2(y, x)) * 81.5) | 0)] - Math.sqrt(r2)) * 2.4;
}
let FINGERS: Float32Array | null = null;
const fingers = (): Float32Array => Float32Array.from({ length: 257 }, (_, i) => { const a = i / 81.5; let R = 0.15; for (const [at, long, wide] of [[0, 0.56, 0.4], [0.84, 0.48, 0.38], [1.72, 0.27, 0.4]] as const) { const d = Math.abs(a - at) / wide; if (d < 1) R = Math.max(R, 0.15 + long * (1 - d) ** 1.35 + 0.05 * Math.max(0, Math.cos(d * 9.5)) * (1 - d)); } return R; });
export class Sheet {
  readonly n: number; readonly c: Float32Array; readonly a: Float32Array; constructor(n: number) { this.n = n; this.c = new Float32Array(n * n * 3); this.a = new Float32Array(n * n); }
  /** Something laid over what is there: `cover` says how much of it is at a place along it (0 to 1) and across it (-1 to 1), `tint` its colour. */
  lay(x: number, y: number, turn: number, long: number, half: number, cover: (u: number, v: number) => number, tint: (u: number, v: number, out: RGB) => void, box?: [number, number, number, number]): void {
    const c = Math.cos(turn), s = Math.sin(turn), xs = [0, c * long, -s * half, s * half, c * long - s * half, c * long + s * half], ys = [0, s * long, c * half, -c * half, s * long + c * half, s * long - c * half], [bx0, by0, bx1, by1] = box ?? [0, 0, this.n, this.n], x0 = Math.max(bx0, Math.floor(x + Math.min(...xs) - 1)), x1 = Math.min(bx1 - 1, Math.ceil(x + Math.max(...xs) + 1)), y0 = Math.max(by0, Math.floor(y + Math.min(...ys) - 1)), y1 = Math.min(by1 - 1, Math.ceil(y + Math.max(...ys) + 1)), k: RGB = [1, 1, 1];
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const dx = i + 0.5 - x, dy = j + 0.5 - y, u = (c * dx + s * dy) / long, v = (c * dy - s * dx) / half, q = clamp(cover(u, v)); if (q <= 0) continue; tint(u, v, k); const o = j * this.n + i, a = this.a[o], b = q + a * (1 - q); for (let p = 0; p < 3; p++) this.c[3 * o + p] = (k[p] * q + this.c[3 * o + p] * a * (1 - q)) / b; this.a[o] = b; }
  }
  leaf(kind: LeafShape, x: number, y: number, turn: number, long: number, wide: number, tone: number, warm: number, r: Rnd, box?: [number, number, number, number], own?: RGB): void {
    const half = wide / 2, veins = 5 + Math.round(3 * r()), lit = r() < 0.5 ? 1 : -1, dull = 0.12 * r();
    this.lay(x, y, turn, long, half, (u, v) => inLeaf(kind, u, v) * half * (kind === 'hand' ? 0.6 : 1) + 0.5, (u, v, c) => { const rib = smooth(0.09, 0.02, Math.abs(v)) * (kind === 'hand' ? 0 : 1), vein = kind === 'hand' ? 0 : 0.07 * Math.sin((u - Math.abs(v) * 0.42) * veins * TAU), side = v * lit > 0 ? 1.07 : 0.9, edge = 1 - 0.16 * smooth(0.45, 1, Math.abs(v)), k = tone * (0.9 + 0.16 * u + vein + 0.24 * rib - dull) * side * edge; c[0] = k * (1 + warm + 0.1 * rib); c[1] = k; c[2] = k * (1 - 0.7 * warm + 0.12 * rib); if (own) { c[0] *= own[0]; c[1] *= own[1]; c[2] *= own[2]; } }, box);
  }
  line(p: [number, number][], w0: number, w1: number, c: RGB, box?: [number, number, number, number]): void { for (let i = 0; i + 1 < p.length; i++) { const [ax, ay] = p[i], [bx, by] = p[i + 1], l = Math.hypot(bx - ax, by - ay) || 1e-6, w = lerp(w0, w1, i / Math.max(1, p.length - 1)); this.lay(ax, ay, Math.atan2(by - ay, bx - ax), l, w / 2 + 1, (_u, v) => (u01(_u, l) ? (w / 2 - Math.abs(v) * (w / 2 + 1)) + 0.5 : 0), (_u, v, o) => { const k = 1 - 0.35 * v; o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; }, box); } }
}
const u01 = (u: number, l: number): boolean => u > -0.7 / l && u < 1 + 0.7 / l;

const ENC = Uint8Array.from({ length: 2048 }, (_, i) => { const x = i / 2047; return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)); });
const share = (a: Float32Array, cut: number): number => { let t = 0; for (let i = 0; i < a.length; i++) if (a[i] > cut) t++; return t / a.length; };
/** The cover above which as large a share of a picture lies as is wanted. */
const least = (a: Float32Array, want: number): number => { const h = new Uint32Array(257); for (let i = 0; i < a.length; i++) h[(a[i] * 256) | 0]++; let t = 0; for (let i = 256; i >= 0; i--) { t += h[i]; if (t >= want * a.length) return i / 256; } return 0; };
/** A picture as the graphics card wants it, every smaller copy of it made so that as much of it is covered as in the first: made the usual way, a
 * crown thins out to nothing with distance. Clear places take the colour beside them, so that no edge is dark. */
export function sheetTexture(s: Sheet, cut = 0.42): THREE.DataTexture {
  let n = s.n, c = s.c, a = s.a; const levels: { data: Uint8Array; width: number; height: number }[] = [], want = share(a, cut);
  let mean: RGB = [0, 0, 0], w = 0; for (let i = 0; i < a.length; i++) { w += a[i]; for (let q = 0; q < 3; q++) mean[q] += c[3 * i + q] * a[i]; } mean = mean.map(v => v / Math.max(1e-6, w)) as RGB;
  for (;;) {
    let k = 1; if (n < s.n && want > 0) k = cut / Math.max(0.04, least(a, want));
    const d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const o = a[i] > 0.004 ? 1 : 0; for (let q = 0; q < 3; q++) d[4 * i + q] = ENC[Math.min(2047, Math.max(0, ((o ? c[3 * i + q] : mean[q]) / BRIGHT) * 2047)) | 0]; d[4 * i + 3] = 255 * clamp(a[i] * k); } levels.push({ data: d, width: n, height: n }); if (n === 1) break;
    const h = n / 2, c2 = new Float32Array(h * h * 3), a2 = new Float32Array(h * h); for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) { let t = 0; const o = y * h + x; for (const i of [2 * y * n + 2 * x, 2 * y * n + 2 * x + 1, (2 * y + 1) * n + 2 * x, (2 * y + 1) * n + 2 * x + 1]) { t += a[i]; for (let q = 0; q < 3; q++) c2[3 * o + q] += c[3 * i + q] * a[i]; } if (t > 0) for (let q = 0; q < 3; q++) c2[3 * o + q] /= t; else for (let q = 0; q < 3; q++) c2[3 * o + q] = mean[q]; a2[o] = t / 4; } n = h; c = c2; a = a2;
  }
  const t = new THREE.DataTexture(levels[0].data, s.n, s.n, THREE.RGBAFormat); t.mipmaps = levels as never; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** A place on a sheet a card shows: from the lower left to the upper right, in shares of it. */
export type Cell = [number, number, number, number];
/** Two by two cells of a sheet, each drawn by itself. */
function four(n: number, draw: (s: Sheet, box: [number, number, number, number], r: Rnd, i: number) => void, seed: number): { sheet: Sheet; cells: Cell[] } { const s = new Sheet(n), h = n / 2, r = seeded(seed), cells: Cell[] = []; for (let i = 0; i < 4; i++) { const x = (i % 2) * h, y = Math.floor(i / 2) * h; draw(s, [x + 2, y + 2, x + h - 2, y + h - 2], r, i); cells.push([x / n, y / n, (x + h) / n, (y + h) / n]); } return { sheet: s, cells }; }

/** A twig in leaf, growing up from the middle of the lower edge: its leaves stand in bunches at the ends of its shoots, with gaps between, some bunches in the
 * light and some behind; `full` is how much of the square they hide. Far off, those bunches are what is still seen of it. */
export function leafSpray(kind: LeafShape, long: number, full: number, seed: number, o: { blossom?: RGB; share?: number; vary?: number; twig?: RGB; n?: number; /** The colour of the leaves themselves, where the sheet has others beside it. */ leaf?: RGB } = {}): { sheet: Sheet; cells: Cell[] } {
  const vary = o.vary ?? 0.2, twig = (o.twig ?? [0.42, 0.3, 0.2]).map((v, q) => v * (o.leaf ? 0.3 : 1)  ) as RGB, own = o.leaf;
  return four(o.n ?? 1024, (s, b, r) => {
    const W = b[2] - b[0], x0 = b[0] + W / 2, y0 = b[1], bend = (r() - 0.5) * 0.7, L = clamp(long, 0.05, 0.6) * W, wide = LEAF_WIDE[kind], stalk = (t: number): [number, number] => [x0 + bend * W * t * t * 0.4, y0 + W * 0.72 * t], ends: { x: number; y: number; a: number; z: number }[] = [], n = clamp(Math.round(3.2 + 0.9 / Math.max(0.09, long)), 5, 12);
    s.line([0, 0.25, 0.5, 0.75, 1].map(stalk), W * 0.012, W * 0.005, twig, b); ends.push({ x: stalk(1)[0], y: stalk(1)[1], a: Math.PI / 2 - bend * 0.8, z: 0.9 });
    for (let i = 0; i < n; i++) { const t = 0.1 + (0.86 * (i + 0.5 * r())) / n, side = i % 2 ? 1 : -1, p = stalk(t), a = Math.PI / 2 - side * (0.62 + 0.5 * r()), l = W * (0.4 - 0.2 * t) * (0.7 + 0.5 * r()), q: [number, number] = [p[0] + Math.cos(a) * l * 0.5, p[1] + Math.sin(a) * l * 0.5], e: [number, number] = [q[0] + Math.cos(a + side * 0.25) * l * 0.5, q[1] + Math.sin(a + side * 0.25) * l * 0.5]; s.line([p, q, e], W * 0.007, W * 0.003, twig, b); ends.push({ x: e[0], y: e[1], a: a + side * 0.2, z: r() }); if (long < 0.2 && r() < 0.7) ends.push({ x: q[0], y: q[1], a: a - side * 0.8, z: r() * 0.7 }); }
    // Behind first; what is in front is lighter.
    ends.sort((p, q) => p.z - q.z); const each = Math.max(3, Math.round((-Math.log(1 - clamp(full, 0.1, 0.8)) * W * W) / (L * L * wide * 0.66) / ends.length));
    for (const e of ends) { const k = Math.max(3, Math.round(each * (0.6 + 0.8 * r()))), tone = (0.4 + 0.66 * e.z) * (0.88 + 0.24 * r()), R = L * 0.24 * Math.sqrt(k); for (let i = 0; i < k; i++) { const t = (i + 0.5) / k, w = (r() - 0.5) * 2.6 * (1 - 0.35 * t), a = e.a + w, d = R * (r() - 0.35), x = e.x + Math.cos(e.a + (r() - 0.5) * 3) * d, y = e.y + Math.sin(e.a + (r() - 0.5) * 3) * d, l = L * (0.68 + 0.5 * r()); if (o.blossom && r() < (o.share ?? 0.7)) { blossom(s, x, y, L * (0.44 + 0.16 * r()), o.blossom, (0.62 + 0.42 * e.z) * (0.86 + 0.2 * t), r, b); continue; } s.leaf(kind, x, y, a, l, l * wide * (0.72 + 0.34 * r()), tone * (0.8 + 0.34 * t) * (1 + vary * (r() - 0.5)), vary * (r() - 0.45) * 1.5, r, b, own); } }
  }, seed);
}
/** Five petals about a middle, their colour given outright: it is not the leaves'. */
function blossom(s: Sheet, x: number, y: number, R: number, c: RGB, tone: number, r: Rnd, b: [number, number, number, number], petals = 5): void { const a0 = r() * TAU, sq = 0.6 + 0.4 * r(); for (let i = 0; i < petals; i++) { const a = a0 + (i / petals) * TAU, k = tone * (0.86 + 0.2 * r()); s.lay(x, y, a, R * (0.7 + 0.3 * Math.abs(Math.cos(a)) * sq + 0.1), R * 0.36, (u, v) => (table('oval')[(clamp(u) * 256) | 0] - Math.abs(v)) * R * 0.36 + 0.5, (u, _v, o) => { const q = k * (0.78 + 0.3 * u); o[0] = c[0] * q; o[1] = c[1] * q; o[2] = c[2] * q; }, b); } s.lay(x - R * 0.14, y, 0, R * 0.28, R * 0.14, (u, v) => (1 - (2 * u - 1) ** 2 - v * v) * R * 0.14, (_u, _v, o) => { o[0] = 0.9; o[1] = 0.66; o[2] = 0.2; }, b); }

/** A spray of needles: a twig with side twigs, needles along both sides of each (`tufts`: in bunches at the ends instead). */
export function needleSpray(seed: number, o: { long?: number; dense?: number; tufts?: boolean; twig?: RGB; n?: number } = {}): { sheet: Sheet; cells: Cell[] } {
  const twig = o.twig ?? [0.5, 0.36, 0.22];
  return four(o.n ?? 1024, (s, b, r) => {
    const W = b[2] - b[0], x0 = b[0] + W / 2, y0 = b[1], L = (o.long ?? 0.1) * (o.tufts ? 1 : 0.52) * W, needle = (x: number, y: number, a: number, l: number, tone: number, warm: number) => s.lay(x, y, a, l, Math.max(2, W * (o.tufts ? 0.0062 : 0.0056)), (u, v) => (u < 0 || u > 1 ? 0 : (1 - Math.abs(v)) * 2.4 * Math.min(1, (1 - u) * 5)), (u, v, c) => { const k = tone * (0.78 + 0.34 * u - 0.12 * v); c[0] = k * (1 + warm); c[1] = k; c[2] = k * (1 - 0.6 * warm); }, b);
    const shoots: { x: number; y: number; a: number; l: number }[] = [], bend = (r() - 0.5) * 0.3, main = (t: number): [number, number] => [x0 + bend * W * t * t * 0.4, y0 + W * 0.9 * t]; if (!o.tufts) for (let i = 0; i < 22; i++) { const t = 0.03 + i * 0.041, side = i % 2 ? 1 : -1, p = main(t), a = Math.PI / 2 - side * (0.78 + 0.3 * r()), l = W * 0.5 * (1 - t * 0.82) * (0.62 + 0.45 * r()); shoots.push({ x: p[0], y: p[1], a, l }); if (l > W * 0.2) for (const f of [0.42, 0.7]) shoots.push({ x: p[0] + Math.cos(a) * l * f, y: p[1] + Math.sin(a) * l * f, a: a + (r() < 0.5 ? 1 : -1) * (0.55 + 0.25 * r()), l: l * (0.42 - 0.2 * f) }); } else for (let i = 0; i < 7; i++) { const t = 0.2 + 0.11 * i, side = i % 2 ? 1 : -1, p = main(t); shoots.push({ x: p[0], y: p[1], a: Math.PI / 2 - side * (0.6 + 0.3 * r()), l: W * 0.26 * (1 - 0.5 * t) * (0.8 + 0.4 * r()) }); }
    const along = (x: number, y: number, a: number, l: number, tone: number, bunch: boolean) => { s.line([[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], W * 0.009, W * 0.004, twig, b); const n = Math.round((l / W) * (bunch ? 130 : 230) * (o.dense ?? 1)); for (let i = 0; i < n; i++) { const t = bunch ? 0.55 + 0.45 * r() : i / n, side = i % 2 ? 1 : -1; needle(x + Math.cos(a) * l * t, y + Math.sin(a) * l * t, a + side * (bunch ? 0.2 + 1.1 * r() : 0.62 + 0.35 * r()) * (1 - 0.45 * Math.max(0, t - 0.6)), L * (0.75 + 0.5 * r()) * (1 - 0.3 * t), tone * (0.7 + 0.55 * r()), 0.22 * (r() - 0.35)); } };
    shoots.sort(() => r() - 0.5).forEach((q, i) => along(q.x, q.y, q.a, q.l, 0.62 + 0.4 * (i / shoots.length), !!o.tufts)); along(...main(0), Math.PI / 2 - bend * 0.3, W * 0.9, 1, !!o.tufts);
  }, seed);
}
/** Bare twigs, forking to nothing: a tree in winter, a dead bush. */
export function twigSpray(seed: number, n = 1024): { sheet: Sheet; cells: Cell[] } {
  return four(n, (s, b, r) => { const W = b[2] - b[0], go = (x: number, y: number, a: number, l: number, w: number, deep: number): void => { const k = 4, p: [number, number][] = [[x, y]]; let way = a; for (let i = 0; i < k; i++) { way += (r() - 0.5) * 0.34; const q = p[p.length - 1]; p.push([q[0] + (Math.cos(way) * l) / k, q[1] + (Math.sin(way) * l) / k]); } s.line(p, Math.max(2.6, w), Math.max(2.2, w * 0.6), [0.9 + 0.2 * r(), 0.9 + 0.16 * r(), 0.88], b); if (deep <= 0) return; const m = deep > 2 ? 6 : 4; for (let i = 1; i <= m; i++) { const f = (i / m) * k * 0.98, j = Math.min(k - 1, Math.floor(f)), u = f - j, side = i % 2 ? 1 : -1; go(lerp(p[j][0], p[j + 1][0], u), lerp(p[j][1], p[j + 1][1], u), way * 0.4 + a * 0.6 + side * (0.42 + 0.4 * r()), l * (0.6 - 0.05 * i) * (0.8 + 0.4 * r()), w * 0.55, deep - 1); } }; go(b[0] + W / 2, b[1], Math.PI / 2, W * 0.62, W * 0.018, 3); }, seed);
}
/** What stands and lies on the ground a little way off: two tufts of grass, single leaves of four kinds, a low mat of small leaves. */
export function groundSheet(seed: number): { sheet: Sheet; tufts: Cell[]; leaves: Cell[]; mats: Cell[]; heads: Cell[]; seeds: Cell[]; lentils: Cell[] } {
  const n = 1024, s = new Sheet(n), r = seeded(seed + 5), cell = (x: number, y: number, w: number, h: number): Cell => [x / n, y / n, (x + w) / n, (y + h) / n], tufts: Cell[] = [], seeds: Cell[] = [];
  for (const x of [0, 384]) { const w = 384, h = 384, b: [number, number, number, number] = [x + 2, 0, x + w - 2, h - 2]; for (let k = 0; k < 74; k++) { const t = k / 74, at = x + w / 2 + (r() - 0.5) * w * 0.5, out = (at - x - w / 2) / (w * 0.25), len = h * (0.42 + 0.52 * r() ** 0.8) * (1 - 0.22 * Math.abs(out)), lean = out * 0.34 + (r() - 0.5) * 0.4, wide = 5 + 4.5 * r(), bend = lean * (0.6 + 1.2 * r()), tone = (0.5 + 0.55 * t) * (0.86 + 0.28 * r()), warm = 0.26 * (r() - 0.4), dry = r() < 0.12; let px = at, py = 0, a = Math.PI / 2 - lean * 0.5; const m = 9; for (let q = 0; q < m; q++) { const f = q / m, l = len / m, w0 = wide * (1 - f ** 1.8 * 0.92); s.lay(px, py, a, l * 1.12, w0 / 2 + 1, (_u, v) => w0 / 2 - Math.abs(v) * (w0 / 2 + 1) + 0.5, (u, v, c) => { const g = f + u / m, y = tone * (0.36 + 0.78 * Math.min(1, g * 1.5)) * (1 - 0.14 * v) * (dry ? 1.25 : 1); c[0] = y * (1 + warm + (dry ? 0.5 : 0)); c[1] = y; c[2] = y * (1 - 0.7 * warm - (dry ? 0.15 : 0)); }, b); px += Math.cos(a) * l; py += Math.sin(a) * l; a -= (bend / m) * (0.6 + f * 1.5); } } tufts.push(cell(x, 0, w, h)); }
  // Heads of grass gone to seed, on their stalks.
  for (const x of [768, 896]) { const b: [number, number, number, number] = [x + 1, 0, x + 127, 384], cx = x + 64, bend = (r() - 0.5) * 30, at = (t: number): [number, number] => [cx + bend * t * t, 376 * t]; s.line([0, 0.25, 0.5, 0.75, 1].map(at), 4, 2, [1.3, 1.1, 0.7], b); for (let k = 0; k < 74; k++) { const t = 0.58 + 0.42 * r(), p = at(t), side = k % 2 ? 1 : -1, len = 15 + 13 * (1 - t); s.lay(p[0], p[1], Math.PI / 2 - side * (0.35 + 0.35 * r()), len, 3.4, (u, v) => (table('oval')[(clamp(u) * 256) | 0] - Math.abs(v)) * 3.4 + 0.5, (u, _v, c) => { const q = (0.86 + 0.4 * r()) * (0.8 + 0.3 * u); c[0] = q * 1.5; c[1] = q * 1.16; c[2] = q * 0.7; }, b); } seeds.push(cell(x, 0, 128, 384)); }
  const leaves = (['oval', 'lobed', 'hand', 'oval', 'round', 'long'] as const).map((k, i) => { const x = i * 160, y = 392, long = 150, wide = Math.min(148, long * LEAF_WIDE[k] * (i === 3 ? 0.8 : 1)); s.leaf(k, x + 5, y + 80, 0, long, wide, 1, 0.05, r, [x, y, x + 160, y + 160]); s.line([[x, y + 80], [x + 40, y + 80]], 3, 2, [0.7, 0.55, 0.4], [x, y, x + 160, y + 160]); return cell(x, y, 160, 160); });
  const mats = [0, 1, 2].map(i => { const x = i * 336, y = 560, w = 336, b: [number, number, number, number] = [x + 1, y + 1, x + w - 1, y + w - 1], cx = x + w / 2, cy = y + w / 2; for (let k = 0; k < 120; k++) { const t = k / 120, a = r() * TAU, d = w * 0.42 * Math.sqrt(r()) * (1 - 0.1 * t), px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d, tone = 0.45 + 0.62 * t, a0 = r() * TAU, R = 14 + 9 * r(); s.line([[cx + (px - cx) * 0.7, cy + (py - cy) * 0.7], [px, py]], 2, 1.6, [0.5, 0.5, 0.4], b); if (i === 0) for (let q = 0; q < 3; q++) s.leaf('heart', px, py, a0 + (q / 3) * TAU, R, R * 0.95, tone, 0.1 * (r() - 0.5), r, b); else s.leaf(i === 1 ? 'oval' : 'round', px - Math.cos(a) * R, py - Math.sin(a) * R, a + (r() - 0.5) * 0.7, R * 2, R * (i === 1 ? 0.95 : 1.4), tone, 0.16 * (r() - 0.5), r, b); } return cell(x, y, w, w); });
  // Blossoms seen from above, white, to be given their colour: many petals, five broad ones, a cluster of small ones.
  const heads = [0, 1, 2, 3].map(i => { const x = 512 + i * 128, y = 896, b: [number, number, number, number] = [x + 1, y + 1, x + 127, y + 127], cx = x + 64, cy = y + 64; if (i === 2) for (let k = 0; k < 34; k++) { const a = k * 2.4, d = 50 * Math.sqrt((k + 0.5) / 34); blossom(s, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 12, [1.5, 1.5, 1.5], 0.7 + 0.35 * r(), r, b); } else blossom(s, cx, cy, 60, [1.5, 1.5, 1.5], 1, r, b, [15, 5, 0, 8][i]); return cell(x, y, 128, 128); });
  // Leaves no larger than a lentil, in ragged drifts, by threes.
  const lentils = [0, 1, 2, 3].map(i => { const x = i * 128, y = 896, b: [number, number, number, number] = [x + 1, y + 1, x + 127, y + 127]; for (let k = 0; k < 190; k++) { const a = r() * TAU, d = 57 * Math.sqrt(r()) * (0.84 + 0.16 * Math.sin(a * 3 + i * 2) + 0.1 * Math.sin(a * 7 + i)), px = x + 64 + Math.cos(a) * d, py = y + 64 + Math.sin(a) * d, a0 = r() * TAU, tone = 0.62 + 0.5 * r(), m = r() < 0.3 ? 2 : 3; for (let q = 0; q < m; q++) s.leaf('round', px, py, a0 + (q / m) * TAU + 0.3 * r(), 6.4 * (0.8 + 0.4 * r()), 5.4 * (0.8 + 0.4 * r()), tone * (0.88 + 0.24 * r()), 0.12 * (r() - 0.5), r, b); } return cell(x, y, 128, 128); });
  return { sheet: s, tufts, leaves, mats, heads, seeds, lentils };
}
