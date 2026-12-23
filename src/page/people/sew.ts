// What is sewn onto cloth once it hangs: hems with a thickness, seams, plackets, buttons, pockets, cuffs, bands and collars. Each is laid out
// on the garment as it was cut, where straight is straight, and then lies wherever that place of the cloth has fallen.
import { add3, clamp, cross3, dot3, len3, lerp3, mix, smooth, sub3, unit3, type Mesh, type V3, type Volume } from './field.ts';
import { rims, type Panel } from './cloth.ts';
import type { Shape } from './wear.ts';
import type { RGB } from './paint.ts';

export interface Spot { at: V3; out: V3; /** Down the cloth, as it was cut. */ down: V3; flat: V3 }
/** A mesh that grows: points with a way out, a shade and a place on the picture of the stuff. */
export class Sewn {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly col: number[] = []; readonly uv: number[] = []; readonly index: number[] = [];
  point(p: V3, n: V3, c: RGB, u: number, v: number): number { this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.col.push(c[0], c[1], c[2]); this.uv.push(u, v); return this.pos.length / 3 - 1; }
  get empty(): boolean { return !this.index.length; }
  /** Rows of points joined by a cloth of their own; what way it faces is worked out from the rows. */
  sheet(rows: V3[][], c: RGB | ((i: number, j: number) => RGB), o: { round?: boolean; flip?: boolean; uv?: (i: number, j: number) => [number, number] } = {}): void {
    const m = rows.length, n = rows[0].length, first = this.pos.length / 3, P = (i: number, j: number): V3 => rows[clamp(i, 0, m - 1)][o.round ? (j + n) % n : clamp(j, 0, n - 1)]; let run = 0;
    for (let i = 0; i < m; i++) { let along = 0; if (i) run += len3(sub3(rows[i][n >> 1], rows[i - 1][n >> 1])); for (let j = 0; j < n; j++) { if (j) along += len3(sub3(rows[i][j], rows[i][j - 1])); const a = sub3(P(i + 1, j), P(i - 1, j)), b = sub3(P(i, j + 1), P(i, j - 1)); let k = unit3(cross3(a, b)); if (o.flip) k = [-k[0], -k[1], -k[2]]; const [u, v] = o.uv ? o.uv(i, j) : [along, run]; this.point(rows[i][j], k, typeof c === 'function' ? c(i, j) : c, u, v); } }
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < (o.round ? n : n - 1); j++) { const a = first + i * n + j, b = first + i * n + ((j + 1) % n), d = a + n, e = b + n; if (o.flip) this.index.push(a, b, d, b, e, d); else this.index.push(a, d, b, b, d, e); }
  }
  mesh(): Mesh { return { pos: Float32Array.from(this.pos), nor: Float32Array.from(this.nor), col: Float32Array.from(this.col), uv: Float32Array.from(this.uv), index: Uint32Array.from(this.index) }; }
}

export class Cloth {
  readonly flat: Float32Array; readonly pos: Float32Array; readonly nor: Float32Array; readonly index: Uint32Array; readonly shape: Shape; readonly thick: number; readonly cell: number; private readonly grid = new Map<number, number[]>(); readonly loops: number[][];
  constructor(p: Panel, pos: Float32Array, nor: Float32Array, shape: Shape, thick: number, cell: number) {
    this.flat = p.flat; this.pos = pos; this.nor = nor; this.index = p.index; this.shape = shape; this.thick = thick; this.cell = cell * 2.2; this.loops = rims(p.index); const F = p.flat, q = this.cell; for (let t = 0; t < p.index.length; t += 3) { const a = 3 * p.index[t], b = 3 * p.index[t + 1], c = 3 * p.index[t + 2], k = this.key((F[a] + F[b] + F[c]) / 3 / q, (F[a + 1] + F[b + 1] + F[c + 1]) / 3 / q, (F[a + 2] + F[b + 2] + F[c + 2]) / 3 / q), l = this.grid.get(k); if (l) l.push(t); else this.grid.set(k, [t]); }
  }
  private key(x: number, y: number, z: number): number { return Math.floor(x) + 512 + 1024 * (Math.floor(y) + 512 + 1024 * (Math.floor(z) + 512)); }
  /** Where a place of the garment as it was cut has come to lie: the nearest point of the cloth to it. */
  on(p: V3, way?: V3): Spot | null {
    const F = this.flat, N = this.index, q = this.cell; let best = 1e9, bt = -1, bu = 0, bv = 0; const cx = p[0] / q, cy = p[1] / q, cz = p[2] / q;
    for (let r = 1; r <= 4 && bt < 0; r += r < 2 ? 1 : 2) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { const l = this.grid.get(this.key(cx + a, cy + b, cz + c)); if (l) for (const t of l) {
      const i = 3 * N[t], j = 3 * N[t + 1], k = 3 * N[t + 2], e1: V3 = [F[j] - F[i], F[j + 1] - F[i + 1], F[j + 2] - F[i + 2]], e2: V3 = [F[k] - F[i], F[k + 1] - F[i + 1], F[k + 2] - F[i + 2]], w: V3 = [p[0] - F[i], p[1] - F[i + 1], p[2] - F[i + 2]]; if (way && dot3(cross3(e1, e2), way) <= 0) continue;
      const d11 = dot3(e1, e1), d12 = dot3(e1, e2), d22 = dot3(e2, e2), w1 = dot3(w, e1), w2 = dot3(w, e2), den = d11 * d22 - d12 * d12 || 1e-12; let u = (d22 * w1 - d12 * w2) / den, v = (d11 * w2 - d12 * w1) / den; if (u < 0) { u = 0; v = clamp(w2 / d22, 0, 1); } else if (v < 0) { v = 0; u = clamp(w1 / d11, 0, 1); } else if (u + v > 1) { const e: V3 = [e2[0] - e1[0], e2[1] - e1[1], e2[2] - e1[2]], s = clamp(((w[0] - e1[0]) * e[0] + (w[1] - e1[1]) * e[1] + (w[2] - e1[2]) * e[2]) / (dot3(e, e) || 1e-12), 0, 1); u = 1 - s; v = s; }
      const dx = w[0] - e1[0] * u - e2[0] * v, dy = w[1] - e1[1] * u - e2[1] * v, dz = w[2] - e1[2] * u - e2[2] * v, d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; bt = t; bu = u; bv = v; } } }
    if (bt < 0) return null; const i = 3 * N[bt], j = 3 * N[bt + 1], k = 3 * N[bt + 2], X = this.pos, M = this.nor, bw = 1 - bu - bv, at: V3 = [0, 0, 0], out: V3 = [0, 0, 0], flat: V3 = [0, 0, 0]; for (let c = 0; c < 3; c++) { at[c] = X[i + c] * bw + X[j + c] * bu + X[k + c] * bv; out[c] = M[i + c] * bw + M[j + c] * bu + M[k + c] * bv; flat[c] = F[i + c] * bw + F[j + c] * bu + F[k + c] * bv; }
    return { at, out: unit3(out), down: [0, -1, 0], flat };
  }
  /** The same for a place given by two of its three numbers, seen from in front (z = 1), behind (-1) or, with y free, from above. */
  seen(x: number, y: number, z: number, free: 'z' | 'y' | 'x'): Spot | null { let p: V3 = [x, y, z]; if (free === 'z') { const w = this.shape.about(0, y, Math.PI / 2).p[0], a = Math.asin(clamp(x / (w || 1), -0.999, 0.999)), q = this.shape.about(0, y, z > 0 ? a : Math.PI - a).p; p = [x, y, q[2]]; } const f = free === 'x' ? 0 : free === 'y' ? 1 : 2, way: V3 = free === 'z' ? [0, 0, Math.sign(z) || 1] : free === 'y' ? [0, 1, 0] : [Math.sign(x) || 1, 0, 0]; let s: Spot | null = null; const g = (f + 1) % 3, h = (f + 2) % 3; for (let i = 0; i < 9; i++) { s = this.on(p, way); if (!s) return null; const off = Math.abs(s.flat[g] - p[g]) + Math.abs(s.flat[h] - p[h]); if (off < 0.0012) return s; p[f] = s.flat[f]; } return s && Math.abs(s.flat[g] - p[g]) + Math.abs(s.flat[h] - p[h]) < 0.02 ? s : null; }
  /** The points of the edge round the neck, by their angle: 0 in front. */
  edge(o: { width: number; front: number; back: number; z: number }): { a: number; p: V3; flat: V3 }[] { const F = this.flat, X = this.pos, out: { a: number; p: V3; flat: V3 }[] = []; for (const l of this.loops) for (const v of l) { const x = F[3 * v], y = F[3 * v + 1], z = F[3 * v + 2] - o.z, e = Math.sqrt((x / o.width) ** 2 + (z / (z > 0 ? o.front : o.back)) ** 2); if (e > 0.86 && e < 1.1 && y > this.shape.bones.arms[0].shoulder[1] - 0.09 * this.shape.bones.size.height) out.push({ a: Math.atan2(x, z), p: [X[3 * v], X[3 * v + 1], X[3 * v + 2]], flat: [x, y, z + o.z] }); } return out.sort((p, q) => p.a - q.a); }
  /** How high the neckline is in front, as it was cut. */
  edgeFront(z: number, o: { width: number; front: number; back: number }): number { const r = this.edge({ ...o, z }).filter(p => Math.abs(p.a) < 0.5); return r.length ? Math.min(...r.map(p => p.flat[1])) : this.shape.bones.arms[0].shoulder[1]; }
  /** The edges of the cloth, each with a thickness: turned over, and in again behind. `wide` is how far the hem reaches inside. */
  hem(out: Sewn, c: RGB, wide = 0.016): void {
    const X = this.pos, N = this.nor, th = this.thick; for (const loop of this.loops) {
      const n = loop.length, P = (i: number): V3 => { const v = 3 * loop[(i + n) % n]; return [X[v], X[v + 1], X[v + 2]]; }, M = (i: number): V3 => { const v = 3 * loop[(i + n) % n]; return [N[v], N[v + 1], N[v + 2]]; }, rows: V3[][] = [[], [], [], [], []], first = out.pos.length / 3; let run = 0; const us: number[] = [];
      for (let i = 0; i < n; i++) { const a = sub3(P(i + 1), P(i - 1)), t = unit3(add3(a, sub3(P(i + 2), P(i - 2)), 0.5)), m = M(i), away = unit3(cross3(m, t)), p = P(i); if (i) run += len3(sub3(P(i), P(i - 1))); us.push(run); rows[0].push(p); rows[1].push(add3(add3(p, away, th * 0.55), m, -th * 0.15)); rows[2].push(add3(add3(p, away, th * 0.6), m, -th * 0.7)); rows[3].push(add3(p, m, -th * 1.1)); rows[4].push(add3(add3(p, away, -wide), m, -th * 1.7 - 0.0012)); }
      const ways = [(m: V3, _a: V3) => m, (m: V3, a: V3) => unit3(add3(m, a, 1)), (m: V3, a: V3) => unit3(add3([-m[0], -m[1], -m[2]], a, 1.4)), (m: V3, _a: V3) => [-m[0], -m[1], -m[2]] as V3, (m: V3, _a: V3) => [-m[0], -m[1], -m[2]] as V3]; for (let r = 0; r < 5; r++) for (let i = 0; i < n; i++) { const m = M(i), t = unit3(sub3(P(i + 1), P(i - 1))), k = r < 1 ? 1 : r < 3 ? 1.04 : 0.62; out.point(rows[r][i], ways[r](m, unit3(cross3(m, t))), [c[0] * k, c[1] * k, c[2] * k], us[i], r * 0.004); }
      for (let r = 0; r < 4; r++) for (let i = 0; i < n; i++) { const a = first + r * n + i, b = first + r * n + ((i + 1) % n), d = a + n, e = b + n; out.index.push(a, d, b, b, d, e); }
    }
  }
  /** A narrow band along places of the cut: a seam, a placket, a waistband, a stripe of another stuff. Rows run across it, each lifted off the cloth by so much. */
  band(out: Sewn, line: (Spot | null)[], half: number, lift: number, c: RGB, o: { ways?: V3[]; round?: boolean; edge?: number; to?: number; across?: number } = {}): void {
    const pts = line.filter((s): s is Spot => !!s); if (pts.length < 2) return;
    // Where the cloth is not there the band stops, and does not go across in a straight line.
    if (pts.length < line.length) { const gap = (p: Spot, q: Spot): number => len3(sub3(p.flat, q.flat)), all = pts.slice(1).map((q, i) => gap(pts[i], q)).sort((p, q) => p - q), most = Math.max(0.025, 3.5 * all[all.length >> 1]), cuts = pts.flatMap((q, i) => ((i || o.round) && gap(pts[(i + pts.length - 1) % pts.length], q) > most ? [i] : [])); if (cuts.length) { const at = o.round ? cuts : [0, ...cuts], N = pts.length; at.forEach((from, k) => { const to = k + 1 < at.length ? at[k + 1] : o.round ? at[0] + N : N, run = Array.from({ length: to - from }, (_, i) => pts[(from + i) % N]); if (run.length > 1) this.band(out, run, half, lift, c, { ...o, round: false }); }); return; } }
    const n = pts.length, A = pts.map((_, i) => { const a = pts[o.round ? (i + n - 1) % n : Math.max(0, i - 1)].flat, b = pts[o.round ? (i + 1) % n : Math.min(n - 1, i + 1)].flat; return unit3(sub3(b, a)); }), edge = o.edge ?? Math.min(half * 0.4, 0.0016), inner = o.across ?? (half > 0.012 ? Math.ceil(half / 0.008) : 1), us = [-1, -1 + edge / half, ...Array.from({ length: inner - 1 }, (_, i) => -1 + (2 * (i + 1)) / inner), 1 - edge / half, 1], rows: V3[][] = us.map(() => []), one = o.to !== undefined;
    pts.forEach((s, i) => { const flatOut = this.wayOut(s.flat), side = unit3(cross3(flatOut, A[i])); us.forEach((u, r) => { const x = one ? ((u + 1) / 2) * o.to! : u * half, q = this.on(add3(s.flat, side, x)) ?? s; rows[r].push(add3(q.at, q.out, (r === 0 || r === us.length - 1 ? -0.0006 : lift))); }); });
    // A row between two others may have been laid across a fold: it stays, the band simply lies over it.
    out.sheet(rows, (i, _j) => (i === 0 || i === us.length - 1 ? [c[0] * 0.55, c[1] * 0.55, c[2] * 0.55] : c), { round: o.round, flip: true, uv: (i, j) => [us[i] * half, j * 0.008] });
  }
  /** The way out of the garment as cut, at a place. */
  wayOut(p: V3): V3 { const F = this.flat, N = this.index, q = this.cell; let best = 1e9, bt = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const l = this.grid.get(this.key(p[0] / q + a, p[1] / q + b, p[2] / q + c)); if (l) for (const t of l) { const i = 3 * N[t], d = (F[i] - p[0]) ** 2 + (F[i + 1] - p[1]) ** 2 + (F[i + 2] - p[2]) ** 2; if (d < best) { best = d; bt = t; } } } const i = 3 * N[bt], j = 3 * N[bt + 1], k = 3 * N[bt + 2]; return unit3(cross3([F[j] - F[i], F[j + 1] - F[i + 1], F[j + 2] - F[i + 2]], [F[k] - F[i], F[k + 1] - F[i + 1], F[k + 2] - F[i + 2]])); }
  /** A piece laid on: a pocket, a flap, a patch. `at(u, v)` is where on the cut, u across and v down, each 0 to 1. */
  patch(out: Sewn, at: (u: number, v: number) => Spot | null, c: RGB, lift: number, o: { nu?: number; nv?: number; full?: number; topOpen?: boolean } = {}): void {
    const nu = o.nu ?? 9, nv = o.nv ?? 10, rows: V3[][] = [], es = (n: number) => [0, 0.012, 0.05, ...Array.from({ length: n - 1 }, (_, i) => 0.05 + (0.9 * (i + 1)) / n), 0.95, 0.988, 1], U = es(nu), V = es(nv); for (const v of V) { const row: V3[] = []; for (const u of U) { const s = at(u, v); if (!s) return; const e = Math.min(u, 1 - u, o.topOpen ? 1 : v, 1 - v), up = lift * smooth(0, 0.012, e) * (1 - 0.32 * Math.exp(-((e - 0.05) ** 2) / 0.0002)) + (o.full ?? 0) * Math.sin(Math.PI * clamp(u, 0, 1)) * Math.sin(Math.PI * clamp(v * 0.9 + 0.1, 0, 1)) - 0.0005; row.push(add3(s.at, s.out, up)); } rows.push(row); }
    out.sheet(rows, (i, j) => { const e = Math.min(i, j, U.length - 1 - j, V.length - 1 - i), k = e < 1 ? 0.5 : 1; return [c[0] * k, c[1] * k, c[2] * k]; }, { flip: false, uv: (i, j) => [U[j] * 0.13, V[i] * 0.14] });
  }
}
/** A button: a little dish with a rim and holes, sewn on at a place. */
export function button(out: Sewn, s: Spot, r: number, c: RGB, o: { dome?: boolean; lift?: number; turn?: number } = {}): void {
  const n = 20, side = unit3(cross3(Math.abs(s.out[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], s.out)), up = cross3(s.out, side), base = add3(s.at, s.out, o.lift ?? 0.0012), prof: [number, number][] = o.dome ? [[0.7, 0], [1, 0.22], [0.92, 0.5], [0.6, 0.78], [0.25, 0.92], [0, 0.95]] : [[0.8, 0], [1, 0.16], [1, 0.32], [0.9, 0.42], [0.78, 0.4], [0.66, 0.27], [0.3, 0.26], [0, 0.26]], ring = (q: number, h: number): V3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832; return add3(add3(add3(base, side, Math.cos(a) * q * r), up, Math.sin(a) * q * r), s.out, h * r); });
  out.sheet(prof.map(([q, h]) => ring(Math.max(q, 0.001), h)), c, { round: true, flip: true }); if (!o.dome) for (const [x, y] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) { const m = add3(add3(add3(base, side, x * r), up, y * r), s.out, 0.275 * r), k = out.point(m, s.out, [0.02, 0.018, 0.015], 0, 0), f = out.pos.length / 3; for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.2832; out.point(add3(add3(m, side, Math.cos(a) * 0.09 * r), up, Math.sin(a) * 0.09 * r), s.out, [0.02, 0.018, 0.015], 0, 0); } for (let i = 0; i < 7; i++) out.index.push(k, f + i, f + ((i + 1) % 7)); }
}

/** Where the neckline of a garment has come to lie, from the front opening round behind and back: a base point at each step, the way away from the neck, and the way up it. */
export interface Neckline { base: V3[]; away: V3[]; up: V3; axis: V3; /** Angle round the neck at each step, 0 in front. */ turn: number[] }
export function neckline(c: Cloth, o: { width: number; front: number; back: number; z: number }, from: number, n: number, axis: V3, up: V3): Neckline {
  // The points of the edge itself, by their angle round the neck.
  const ring = c.edge(o); const base: V3[] = [], turn: number[] = []; if (ring.length < 8) return { base, away: [], up, axis, turn }; for (let i = 0; i <= n; i++) { const a = mix(from, Math.PI * 2 - from, i / n), t = a > Math.PI ? a - 6.2832 : a; let j = ring.findIndex(r => r.a > t); if (j < 0) j = 0; const p = ring[(j + ring.length - 1) % ring.length], q = ring[j], gap = (q.a - p.a + 12.5664) % 6.2832, f = gap > 1e-6 ? clamp(((t - p.a + 12.5664) % 6.2832) / gap, 0, 1) : 0; if (gap > 0.7) { base.push(f < 0.5 ? p.p : q.p); turn.push(a); continue; } base.push(lerp3(p.p, q.p, f)); turn.push(a); }
  const m = base.length, whole = from < 0.01; let soft = base; for (let r = 0; r < 3; r++) soft = soft.map((p, i) => { if (!whole && (!i || i === m - 1)) return p; const q = lerp3(soft[whole ? (i + m - 2) % (m - 1) : i - 1], soft[whole ? (i + 1) % (m - 1) : i + 1], 0.5); return lerp3(p, q, 0.5); }); const away = soft.map(p => { const v = sub3(p, axis), k = dot3(v, up); return unit3(add3(v, up, -k)); }); return { base: soft, away, up, axis, turn };
}
/** Moves rows of points to the middle of their neighbours, but for the first few rows. */
export function evened(rows: V3[][], times: number, keep: number): void { const m = rows.length, n = rows[0].length; for (let r = 0; r < times; r++) { const was = rows.map(q => q.slice()); for (let i = keep; i < m; i++) for (let j = 0; j < n; j++) { const side: V3[] = []; if (j) side.push(was[i][j - 1]); if (j < n - 1) side.push(was[i][j + 1]); if (side.length < 2) { continue; } const mid = lerp3(side[0], side[1], 0.5); rows[i][j] = lerp3(was[i][j], mid, 0.5); } } }
/** Keeps what lies over a garment outside it: moved the way that is given, or straight out. */
export const over = (v: Volume, p: V3, gap: number, way?: V3): V3 => { let q = p; for (let i = 0; i < 6; i++) { const d = v.at(q[0], q[1], q[2]); if (d >= gap) break; if (way) { q = add3(q, way, Math.max(0.0008, (gap - d) * 0.8)); continue; } const e = 0.004, g: V3 = [v.at(q[0] + e, q[1], q[2]) - v.at(q[0] - e, q[1], q[2]), v.at(q[0], q[1] + e, q[2]) - v.at(q[0], q[1] - e, q[2]), v.at(q[0], q[1], q[2] + e) - v.at(q[0], q[1], q[2] - e)]; if (len3(g) < 1e-7) break; q = add3(q, unit3(g), gap - d); } return q; };
/** Two skins of cloth with a rounded edge, from rows on its middle: what a collar is made of. */
export function doubled(out: Sewn, rows: V3[][], th: number, c: RGB): void {
  const m = rows.length, n = rows[0].length, nor = rows.map((r, i) => r.map((_, j) => unit3(cross3(sub3(rows[Math.min(m - 1, i + 1)][j], rows[Math.max(0, i - 1)][j]), sub3(rows[i][Math.min(n - 1, j + 1)], rows[i][Math.max(0, j - 1)]))))), face = (k: number) => rows.map((r, i) => r.map((p, j) => add3(p, nor[i][j], k * th * 0.5))), A = face(1), B = face(-1); out.sheet(A, c); out.sheet(B, c, { flip: true });
  // Round the outside.
  const ring: [number, number][] = []; for (let j = 0; j < n; j++) ring.push([0, j]); for (let i = 1; i < m; i++) ring.push([i, n - 1]); for (let j = n - 2; j >= 0; j--) ring.push([m - 1, j]); for (let i = m - 2; i > 0; i--) ring.push([i, 0]); const mid: V3 = rows[m >> 1][n >> 1], bulge = ring.map(([i, j]) => { const p = rows[i][j], inn = rows[clamp(i, 1, m - 2)][clamp(j, 1, n - 2)], o = sub3(p, inn); return add3(p, unit3(len3(o) > 1e-7 ? o : sub3(p, mid)), th * 0.45); }); out.sheet([ring.map(([i, j]) => A[i][j]), bulge, ring.map(([i, j]) => B[i][j])], c, { round: true });
}
