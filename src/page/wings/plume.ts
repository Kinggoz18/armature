// Feathers: how one is drawn, and how it is laid. A feather is not a leaf in one colour: from a shaft that thins to nothing run some
// hundred barbs, each a hair of its own tone, hooked together to a vane that parts here and there and frays where it is loose. Its
// markings are in the barbs, and so have their ragged edge. That is drawn here barb by barb into one picture for the whole bird, and every
// feather is a small curved blade cut to its own outline that shows its piece of it. So the shape is there in every pass that looks at
// shapes alone (depth, shadow), and the fine things are there close by.
import * as THREE from 'three';
import { clamp, chance, light, mixed, smooth, bright, type RGB } from './words.ts';

/** Kinds of feather by how they are made: down and soft ones of the breast and head, neat ones of the back and the wing's cover, the long
 * ones that carry (quill) and steer (rudder), the narrow pointed ones of a cock's neck (hackle), and loose long ones (plume). */
export type Kind = 'down' | 'soft' | 'cover' | 'covert' | 'quill' | 'blunt' | 'finger' | 'rudder' | 'hackle' | 'plume' | 'blade' | 'eye';
interface Make { long: boolean; /** Where the shaft lies across it, -1 to 1. */ shaft: number; /** Barbs along it, how far one climbs, how frayed the vane is, how thick the shaft. */ barbs: number; rise: number; loose: number; stem: number; /** How much of the shaft is seen. */ shows: number; /** Tufts to a side its loose ends hang together in; none for a closed vane. */ locks?: number; half(v: number, side: number): number; /** Where along it a blade has its rows. */ rows: number[] }
const close = (v: number, from: number, p: number, q: number) => (v <= from ? 1 : Math.max(0, 1 - ((v - from) / (1 - from)) ** p) ** q);
export const MAKES: Record<Kind, Make> = {
  // Loose ones: the barbs run steeply along the feather and end as hairs, some sooner and some later, so that one feather goes over into the next.
  down: { long: false, shaft: 0, barbs: 54, rise: 1.05, loose: 1, stem: 0.012, shows: 0, locks: 9, half: v => (0.6 + 0.4 * smooth(0, 0.3, v)) * close(v, 0.36, 1.7, 0.8), rows: [0, 0.4, 0.74, 1] },
  soft: { long: false, shaft: 0, barbs: 54, rise: 0.86, loose: 0.8, stem: 0.016, shows: 0.12, locks: 11, half: v => (0.55 + 0.45 * smooth(0, 0.32, v)) * close(v, 0.42, 1.9, 0.7), rows: [0, 0.38, 0.72, 0.93, 1] },
  cover: { long: false, shaft: 0, barbs: 54, rise: 0.42, loose: 0.34, stem: 0.022, shows: 0.45, half: v => (0.42 + 0.58 * smooth(0, 0.34, v)) * close(v, 0.56, 2.4, 0.54), rows: [0, 0.34, 0.68, 0.9, 1] },
  covert: { long: false, shaft: -0.18, barbs: 62, rise: 0.24, loose: 0.16, stem: 0.03, shows: 0.8, half: v => (0.5 + 0.5 * smooth(0, 0.2, v)) * close(v, 0.72, 2.3, 0.55), rows: [0, 0.34, 0.68, 0.9, 1] },
  quill: { long: true, shaft: -0.42, barbs: 150, rise: 0.09, loose: 0.1, stem: 0.05, shows: 1, half: (v, s) => (0.5 + 0.5 * smooth(0, 0.14, v)) * (s ? close(v, 0.7, 1.9, 0.68) : close(v, 0.8, 1.7, 0.7)), rows: [0, 0.12, 0.28, 0.46, 0.64, 0.8, 0.91, 0.97, 1] },
  blunt: { long: true, shaft: -0.3, barbs: 140, rise: 0.1, loose: 0.12, stem: 0.045, shows: 1, half: v => (0.5 + 0.5 * smooth(0, 0.14, v)) * close(v, 0.84, 2.2, 0.55), rows: [0, 0.12, 0.3, 0.48, 0.66, 0.82, 0.92, 0.975, 1] },
  // Cut in half way along, so that the tips of a soaring wing stand apart like fingers.
  finger: { long: true, shaft: -0.34, barbs: 150, rise: 0.09, loose: 0.1, stem: 0.055, shows: 1, half: (v, s) => (0.5 + 0.5 * smooth(0, 0.12, v)) * (1 - (s ? 0.52 : 0.34) * smooth(0.4, 0.54, v)) * close(v, 0.84, 1.9, 0.62), rows: [0, 0.12, 0.28, 0.4, 0.5, 0.62, 0.76, 0.88, 0.96, 1] },
  rudder: { long: true, shaft: -0.12, barbs: 140, rise: 0.09, loose: 0.1, stem: 0.045, shows: 1, half: v => (0.5 + 0.5 * smooth(0, 0.2, v)) * close(v, 0.9, 2.6, 0.5), rows: [0, 0.14, 0.32, 0.5, 0.68, 0.84, 0.93, 0.98, 1] },
  hackle: { long: false, shaft: 0, barbs: 46, rise: 0.5, loose: 0.45, stem: 0.03, shows: 0.6, half: v => (0.62 + 0.38 * smooth(0, 0.22, v)) * close(v, 0.2, 1.25, 0.95), rows: [0, 0.3, 0.58, 0.82, 1] },
  plume: { long: true, shaft: 0, barbs: 90, rise: 0.16, loose: 1, stem: 0.05, shows: 1, half: v => (0.55 + 0.45 * smooth(0, 0.2, v)) * close(v, 0.6, 1.8, 0.8), rows: [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.84, 0.94, 1] },
  blade: { long: true, shaft: 0.04, barbs: 130, rise: 0.12, loose: 0.16, stem: 0.03, shows: 0.7, half: v => (0.42 + 0.58 * smooth(0, 0.22, v)) * close(v, 0.42, 1.5, 0.9), rows: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] },
  eye: { long: true, shaft: 0, barbs: 80, rise: 0.12, loose: 0.8, stem: 0.03, shows: 1, half: v => 0.34 + 0.66 * smooth(0.55, 0.8, v) * close(v, 0.86, 2.2, 0.6) - 0.34 * smooth(0.9, 1, v), rows: [0, 0.16, 0.32, 0.48, 0.62, 0.74, 0.84, 0.93, 1] },
};
export type MarkKind = 'bars' | 'spots' | 'streaks' | 'scales' | 'speckles' | 'tips' | 'eyes';
export interface Mark { kind: MarkKind; color: RGB; /** From one to the next, in lengths of the feather. */ step: number; /** How much of the feather it takes, 0 to 1. */ amount: number; /** Of an eye spot: the ring round it and its dark middle, where they have colours of their own. */ ring?: RGB; pupil?: RGB }
/** How a feather is coloured: its own colour, a paler or darker edge, its shaft, and what is drawn on it, the later over the earlier. */
export interface Look { base: RGB; edge?: { color: RGB; amount: number }; shaft?: RGB; marks: Mark[]; /** Length over width, so that a spot is round. */ aspect: number; /** The colour the vane has near its root, and how far up it goes. */ root?: { color: RGB; to: number } }

/** A colour that is laid on: how much of it there is at a place of the feather. */
function laid(m: Mark, v: number, x: number, edge: number, aspect: number, id: number, k: number): number {
  const a = m.amount;
  if (m.kind === 'bars') { const q = (1 - v + 0.05 * x * x) / Math.max(m.step, 0.03) + 0.35, d = Math.abs(q - Math.floor(q) - 0.5) * 2; return smooth(1 - a - 0.09, 1 - a + 0.09, d); }
  if (m.kind === 'streaks') { const w = (0.12 + 0.62 * a) * smooth(0.12, 0.62, v) * (1 - 0.35 * smooth(0.86, 1, v)); return 1 - smooth(w - 0.08, w + 0.1, Math.abs(x)); }
  if (m.kind === 'scales') { const d = Math.min(edge, (1 - v) * aspect * 0.9), w = 0.1 + 0.42 * a; return 1 - smooth(w - 0.09, w + 0.09, d); }
  if (m.kind === 'tips') { const w = 0.08 + 0.5 * a; return smooth(1 - w - 0.05, 1 - w + 0.05, v - 0.04 * x * x); }
  if (m.kind === 'spots') {
    // On a small feather one near its tip, longer than broad, and not on every feather; on a long one loose pairs, some of them missing: the same dots on all of them in
    // rows are knitting.
    if (aspect < 4) { if (chance(k, 91) > 0.45 + 0.9 * a) return 0; const r = (0.18 + 0.46 * a) * (0.75 + 0.5 * chance(k, 93)), dx = (x - 0.24 * (chance(k, 95) - 0.5)) / r, dy = ((v - 0.76 - 0.12 * chance(k, 97)) * aspect * 2) / (1.45 * r); return 1 - smooth(0.7, 1.1, Math.hypot(dx, dy)); }
    const st = Math.max(m.step, 0.11), q = (1 - v) / st + 0.1 + 0.5 * chance(k, 99), n = Math.floor(q), one = n * 2 + (x > 0 ? 1 : 0), c = (j: number) => chance(one * 17 + j, k & 1023); if (n < 0 || c(1) > 0.4 + 0.9 * a) return 0; const dy = (q - n - 0.5 - 0.3 * (c(2) - 0.5)) * st * aspect * 2, dx = Math.abs(x) - 0.42 - 0.24 * c(3), r = (0.12 + 0.34 * a) * (0.6 + 0.7 * c(4)); return 1 - smooth(0.65, 1.15, Math.hypot(dx, dy / 1.35) / r);
  }
  if (m.kind === 'speckles') { const g = chance(Math.floor(id / 1.7) * 57 + k, Math.floor((x + 1.1) * 6) + 11), wave = Math.sin(v * 21 / Math.max(0.25, m.step * 4) + x * 4 + chance(k, 89) * 6.3) * Math.sin(v * 7.3 + chance(k, 87) * 6.3); return smooth(0.1, 0.5, 0.3 * wave + g * 1.1 - 0.98 + a * 1.05); }
  return 0;
}

export interface Cell { kind: Kind; look: Look; seed: number; slot: number }
const SMALL = { w: 96, h: 128 }, LONG = { w: 96, h: 512 }, ACROSS = 1536;
/** Pictures already drawn: birds of a flock are drawn once. */
const DRAWN = new Map<string, THREE.DataTexture>();
/** The picture all the feathers of one bird are cut from. */
export class Atlas {
  readonly cells: Cell[] = []; private readonly known = new Map<string, Cell>(); width = 0; height = 0; private small = 0; private long = 0; private rows = 0;
  cell(kind: Kind, look: Look, one = 0): Cell {
    const key = JSON.stringify([kind, look, one], (_, v) => (typeof v === 'number' ? Math.round(v * 200) / 200 : v)), had = this.known.get(key); if (had) return had;
    const c: Cell = { kind, look, seed: 7919 * (one + 1) + this.cells.length * 104729, slot: MAKES[kind].long ? this.long++ : this.small++ }; this.known.set(key, c); this.cells.push(c); return c;
  }
  private place(c: Cell): [number, number, number, number] {
    const n = ACROSS / SMALL.w, m = ACROSS / LONG.w; if (!MAKES[c.kind].long) return [(c.slot % n) * SMALL.w, Math.floor(c.slot / n) * SMALL.h, SMALL.w, SMALL.h];
    return [(c.slot % m) * LONG.w, this.rows + Math.floor(c.slot / m) * LONG.h, LONG.w, LONG.h];
  }
  /** Where in the picture a place of a cell is: x across it, -1 to 1, and v along it. */
  at(c: Cell, x: number, v: number): [number, number] { const [X, Y, w, h] = this.place(c); return [(X + w * (0.5 + 0.47 * x)) / this.width, (Y + h * (0.02 + 0.96 * v)) / this.height]; }
  /** Sizes are known once every cell has been asked for. */
  settle(): void { const n = ACROSS / SMALL.w, m = ACROSS / LONG.w; this.rows = Math.ceil(this.small / n) * SMALL.h; this.width = ACROSS; this.height = Math.max(4, this.rows + Math.ceil(this.long / m) * LONG.h); }
  paint(): Uint8Array {
    this.settle(); const out = new Uint8Array(this.width * this.height * 4); for (const c of this.cells) { const [x, y, w, h] = this.place(c); drawFeather(out, this.width, x, y, w, h, c); } return out;
  }
  texture(): THREE.DataTexture {
    const key = [...this.known.keys()].join('|'), had = DRAWN.get(key); if (had) return had; const t = new THREE.DataTexture(this.paint(), this.width, this.height, THREE.RGBAFormat, THREE.UnsignedByteType); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; if (DRAWN.size > 11) DRAWN.delete(DRAWN.keys().next().value!); DRAWN.set(key, t); return t;
  }
}

/** One feather, barb by barb, its root at the foot of the cell and its tip at the top. */
function drawFeather(out: Uint8Array, W: number, x0: number, y0: number, w: number, h: number, c: Cell): void {
  const m = MAKES[c.kind], L = c.look, seed = c.seed, N = m.barbs, dark = bright(L.base) < 0.22, stem: RGB = L.shaft ?? (dark ? mixed(L.base, [0.42, 0.36, 0.3], 0.34) : bright(L.base) > 0.7 ? mixed(L.base, [0.62, 0.52, 0.4], 0.45) : mixed(L.base, [0.08, 0.06, 0.05], 0.42));
  // What each barb has of its own: its tone, how far out it reaches, where the vane parts beside it, and the tuft it hangs together with.
  const n = N + 24, tone = [new Float32Array(n), new Float32Array(n)], reach = [new Float32Array(n), new Float32Array(n)], part = [new Float32Array(n), new Float32Array(n)], drift = [new Float32Array(n), new Float32Array(n)];
  for (const s of [0, 1]) { let g = 0, left = 0; for (let i = 0; i < n; i++) { if (left-- <= 0) { left = 3 + Math.floor(7 * chance(seed + i, 5 + s)); g = chance(seed + i, 9 + s) - 0.5; part[s][i] = chance(seed + i, 21 + s) < 0.22 + 0.4 * m.loose ? 0.45 + 0.5 * chance(seed + i, 23 + s) : 2; } else part[s][i] = 2; tone[s][i] = 1 + (chance(seed + i, 1 + s) - 0.5) * 0.14 + g * 0.09; reach[s][i] = 1 - (0.03 + 0.42 * m.loose * m.loose) * chance(seed + i, 3 + s) ** 1.3 - m.loose * 0.12 * Math.max(0, g); drift[s][i] = (chance(seed + i, 7 + s) - 0.5) * 0.02 + g * 0.012; } }
  // The tufts of a loose vane: which barbs each holds, and how far out it comes to its point.
  const lk = m.locks ?? 0, tuft = lk ? [0, 1].map(s => { const at = new Float32Array(n), to = new Float32Array(n); let i = 0; while (i < n) { const c = Math.max(2, Math.round((N / lk) * (0.6 + 0.8 * chance(seed + i, 41 + s)))), r = 0.62 + 0.38 * chance(seed + i, 43 + s) ** 0.7; for (let q = 0; q < c && i < n; q++, i++) { at[i] = (q + 0.5) / c; to[i] = r; } } return { at, to, step: lk / N }; }) : null;
  const hairs = 0.42 - 0.2 * m.loose, per = N / (h * 0.96), HL = 1 + m.shaft, HR = 1 - m.shaft, [B0, B1, B2] = L.base, eg = L.edge, rt = L.root, marks = L.marks, xs = new Float64Array(w), rise = new Float64Array(w); for (let i = 0; i < w; i++) { xs[i] = (((i + 0.5) / w) - 0.5) / 0.47 - m.shaft; rise[i] = m.rise * (Math.abs(xs[i]) / (xs[i] < 0 ? HL : HR)) ** 1.35; }
  for (let j = 0; j < h; j++) {
    const v = ((j + 0.5) / h - 0.02) / 0.96, vv = clamp(v), h0 = m.half(vv, 0), h1 = m.half(vv, 1), hl = Math.max(1e-4, HL * h0), hr = Math.max(1e-4, HR * h1), stemW = m.stem * (1.15 - 0.95 * vv) + 0.004, climb = 0.55 + 0.45 * (1 - vv), off = v < 0 || v > 1, tipE = 0.86 * vv ** 3, rowL = 0.8 + 0.2 * smooth(0, 0.4, vv), x0L = HL * Math.max(0.35, h0), x0R = HR * Math.max(0.35, h1); let o = 4 * ((y0 + j) * W + x0);
    for (let i = 0; i < w; i++, o += 4) {
      const dx = xs[i], s = dx < 0 ? 0 : 1, half = s ? hr : hl, e = Math.abs(dx) / half, ds = Math.abs(dx) / stemW; if ((e > 1.08 && ds > 1.5) || off) { out[o] = B0 * 235; out[o + 1] = B1 * 235; out[o + 2] = B2 * 235; out[o + 3] = 0; continue; }
      // The barb this place lies on, from where it left the shaft, and how far across that barb.
      const b = (vv - rise[i] * climb) * N + 12, bi = Math.floor(b), id = bi < 0 ? 0 : bi > n - 1 ? n - 1 : bi, f = b - bi, rn = reach[s][id];
      // Alpha: out to the barb's end; loose vanes come apart into hairs before that; a parting opens towards the edge.
      let a = 1 - ease((e - rn + 0.03) / 0.06); if (tuft) { const T = tuft[s], z = (e - 0.34) / (T.to[id] - 0.34); if (z > 0) { const c = Math.abs(T.at[id] + (f - 0.5) * T.step * 0.9 - 0.5) * 2, w = z >= 1 ? 0 : 1 - z ** 1.4; a *= 1 - ease((c - w + 0.12) / 0.24); } }
      else { const loose = m.loose * ease(((e > tipE ? e : tipE) - hairs) / (1 - hairs)); if (loose > 0.02 && a > 0) { const thick = 0.62 - 0.44 * loose; a *= 1 - ease((Math.abs(f - 0.5) * 1.24 - thick + per * 0.7) / (1.4 * per)); } } const open = tuft ? 2 : part[s][id]; if (e > open) a *= ease((f - (e - open) * 0.9) / per);
      let r = B0, g = B1, u = B2; const x = dx / (s ? x0R : x0L), vb = vv + drift[s][id];
      if (rt && vb < rt.to + 0.12) { const t = 1 - ease((vb - rt.to + 0.12) / 0.24); r += (rt.color[0] - r) * t; g += (rt.color[1] - g) * t; u += (rt.color[2] - u) * t; }
      if (eg) { const d = Math.min(1 - e, (1 - vv) * L.aspect * 0.8); if (d < 0.3) { const t = eg.amount * (1 - ease((d - 0.05) / 0.25)); r += (eg.color[0] - r) * t; g += (eg.color[1] - g) * t; u += (eg.color[2] - u) * t; } }
      for (let q = 0; q < marks.length; q++) { const k = marks[q]; if (k.kind === 'eyes') { [r, g, u] = ocellus([r, g, u], k, vb, x, L.aspect); continue; } const t = laid(k, vb, x, 1 - e, L.aspect, id, seed); if (t > 0) { r += (k.color[0] - r) * t; g += (k.color[1] - g) * t; u += (k.color[2] - u) * t; } }
      // Light held between the barbs, a little more at the root; the shaft on top, lit along its ridge.
      let l = tone[s][id] * (1 + 0.075 * Math.cos((f - 0.5) * 6.283)) * rowL; if (ds < 1.5 && vv < 0.97) { const t = (1 - ease((ds - 0.7) / 0.8)) * m.shows, q = t * (0.95 - 0.5 * vv); r += (stem[0] - r) * q; g += (stem[1] - g) * q; u += (stem[2] - u) * q; l = l * (1 - t) + t * (1.12 - 0.3 * ds); if (t > 0.4 || (ds < 1 && vv < 0.9)) a = 1; }
      l *= 255; r *= l; g *= l; u *= l; out[o] = r > 255 ? 255 : r; out[o + 1] = g > 255 ? 255 : g; out[o + 2] = u > 255 ? 255 : u; out[o + 3] = a <= 0 ? 0 : a >= 1 ? 255 : a * 255;
    }
  }
}
const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** The eye of a display feather: rings of colour about a dark heart, worked out from the one colour that is given for it. */
function ocellus(q: RGB, k: Mark, v: number, x: number, aspect: number): RGB {
  const r0 = 0.5 + 0.45 * k.amount, d = Math.hypot(x / r0, ((v - 0.845) * aspect * 2) / r0), heart = Math.hypot(x / (r0 * 0.4), ((v - 0.86) * aspect * 2) / (r0 * 0.36)), rings: [number, RGB][] = k.ring ? [[1, mixed(k.ring, [0.9, 0.85, 0.6], 0.25)], [0.86, k.ring], [0.66, k.color]] : [[1, mixed(k.color, [0.72, 0.6, 0.2], 0.62)], [0.86, mixed(k.color, [0.62, 0.3, 0.1], 0.72)], [0.66, mixed(k.color, [0.05, 0.62, 0.66], 0.6)]];
  for (const [at, c] of rings) q = mixed(q, c, 1 - smooth(at - 0.05, at + 0.05, d)); return mixed(q, k.pupil ?? [0.04, 0.05, 0.22], 1 - smooth(0.85, 1.05, heart));
}

/** A place on a feather's shaft: where it is, which way is across it and which way is out. */
export interface Rib { p: THREE.Vector3; side: THREE.Vector3; up: THREE.Vector3 }
export interface Blade { cell: Cell; ribs: Rib[]; /** Its breadth where it is broadest, in metres. */ wide: number; /** Turned over, so that its narrow vane is on the other side. */ flip?: boolean; /** What its picture is multiplied by at the root and at the tip, as light. */ tint: [RGB, RGB]; /** How far its edges hang below its shaft, as a share of its breadth. */ dome?: number; /** How dark it is at its root, where others lie over it. */ root?: number; /** The way out of the body under it, whose light it then takes, and how much of it, 0 to 1. */ calm?: THREE.Vector3; still?: number; fine?: boolean }

/** Feathers laid one by one into a single shape. */
export class Plumage {
  private readonly pos: number[] = []; private readonly nor: number[] = []; private readonly col: number[] = []; private readonly tex: [Cell, number, number][] = []; private readonly idx: number[] = []; count = 0;
  /** What is being laid now, and what each place of it all belongs to: a wing, the tail, the head. */ mark = 0; readonly marks: number[] = [];
  get triangles(): number { return this.idx.length / 3; }
  lay(b: Blade): void {
    const m = MAKES[b.cell.kind], rows = m.rows, across = b.fine === undefined ? (m.long ? [-1, -0.5, 0, 0.5, 1] : [-1, 0, 1]) : b.fine ? [-1, -0.5, 0, 0.5, 1] : [-1, 0, 1], first = this.pos.length / 3, n = across.length, dome = b.dome ?? 0.06, root = b.root ?? 0.62, s = b.flip ? -1 : 1, up = V0, p = V1;
    if (b.ribs.length !== rows.length) throw new Error(`a feather of kind ${b.cell.kind} has ${rows.length} ribs, not ${b.ribs.length}`);
    rows.forEach((v, r) => {
      const rib = b.ribs[r], shade = root + (1 - root) * smooth(0.02, 0.6, v), t = smooth(0.1, 0.8, v), k: RGB = [lerp3(b.tint, 0, t) * shade, lerp3(b.tint, 1, t) * shade, lerp3(b.tint, 2, t) * shade];
      for (const c of across) {
        const side = c < 0 ? 0 : 1, H = (side ? 1 - m.shaft : 1 + m.shaft) * Math.max(m.half(v, side), 0.1) * 1.03, off = (c * H * b.wide) / 2;
        p.copy(rib.p).addScaledVector(rib.side, off * s).addScaledVector(rib.up, -dome * b.wide * c * c); this.pos.push(p.x, p.y, p.z);
        up.copy(rib.up).addScaledVector(rib.side, (s * 4 * dome * c) / Math.max(H, 0.3)).normalize(); if (b.calm) up.lerp(b.calm, b.still ?? 0.55).normalize(); this.nor.push(up.x, up.y, up.z); this.col.push(k[0], k[1], k[2]); this.marks.push(this.mark); this.tex.push([b.cell, m.shaft + c * H, v]);
      }
    });
    for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < n - 1; c++) { const a = first + r * n + c, d = a + n; if (s > 0) this.idx.push(a, a + 1, d, a + 1, d + 1, d); else this.idx.push(a, d, a + 1, a + 1, d, d + 1); }
    this.count++;
  }
  /** The shape, once the picture's size is settled; null when nothing was laid. */
  shape(atlas: Atlas): THREE.BufferGeometry | null {
    if (!this.idx.length) return null; const g = new THREE.BufferGeometry(), uv = new Float32Array(this.tex.length * 2); this.tex.forEach(([c, x, v], i) => { const q = atlas.at(c, x, v); uv[2 * i] = q[0]; uv[2 * i + 1] = q[1]; });
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(this.idx); return g;
  }
}
const V0 = new THREE.Vector3(), V1 = new THREE.Vector3(), lerp3 = (t: [RGB, RGB], k: number, f: number) => t[0][k] + (t[1][k] - t[0][k]) * f;
/** What a picture in one colour has to be multiplied by to look like another. */
export function tintTo(want: RGB, has: RGB): RGB { const a = light(want), b = light(has); return [clamp((a[0] + 0.004) / (b[0] + 0.004), 0.006, 6), clamp((a[1] + 0.004) / (b[1] + 0.004), 0.006, 6), clamp((a[2] + 0.004) / (b[2] + 0.004), 0.006, 6)]; }
