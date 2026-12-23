// Comparing a render with the user's reference picture.
//
// A model asked for "this picture, in 3D" needs to know how far off it is and where. This puts both pictures on
// the same coarse grid and compares, cell by cell, the colour that fills each cell and how much fine detail it
// holds; the result is a number to drive up and a few sentences saying where the two differ most.
// shape. It is advice, never a failure, and it is the first thing a model that cannot see has to go on.
//
// Colour and busyness alone could not tell a man from a blob: a green cube on grass read 61 of 100 against a mountain
// lake. So it also reads shape, two ways. Edges: which way the lines run in each small area, which a cube and
// a mountain do not share. Outline: where a picture has a plain ground or a sky, what stands against it is cut out of
// both pictures and the two outlines are laid over each other, which says in the picture's own coordinates where the
// subject is too wide, too low or missing.
import type { Image } from '../eval/png.ts';

export interface Comparison {
  /** 0 to 100: colour a quarter, detail a tenth, and the rest shape (edges and, where there is one, the outline). */
  match: number; colour: number; detail: number; shape: number;
  /** How far the two outlines cover each other, 0 to 100; null where the pictures have no plain ground to cut them from. */
  outline: number | null;
  /** The grid both pictures were read on. */
  cols: number; rows: number;
  /** Where the two differ most, in words; at most six. */
  lines: string[];
}
type Lab = [number, number, number];
const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
function lab(r: number, g: number, b: number): Lab {
  const R = lin(r), G = lin(g), B = lin(b);
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505), y = f(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const dE = (p: Lab, q: Lab) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
/** A colour in two or three plain words. */
export function colourName([L, a, b]: Lab): string {
  const c = Math.hypot(a, b), h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  if (c < 9) return L > 88 ? 'white' : L > 66 ? 'light grey' : L > 38 ? 'grey' : L > 16 ? 'dark grey' : 'black';
  if (L < 12) return 'black';
  const hue = h < 20 || h >= 345 ? 'pink' : h < 45 ? 'red' : h < 80 ? 'orange' : h < 105 ? 'yellow' : h < 165 ? 'green' : h < 215 ? 'teal' : h < 312 ? 'blue' : 'purple';
  // Dark, dull reds, oranges and yellows are browns; a light, dull orange is a sand colour.
  if ((hue === 'red' || hue === 'orange' || hue === 'yellow') && c < 42) { if (L < 52) return L < 30 ? 'dark brown' : 'brown'; if (hue !== 'red' && c < 28) return L > 74 ? 'cream' : 'sand'; }
  if (hue === 'pink' && L < 45) return 'dark red';
  return `${L > 72 ? 'light ' : L < 36 ? 'dark ' : ''}${hue}`;
}
interface Cells { colour: Lab[]; detail: number[] }
/** Mean colour and mean fine detail (how much neighbouring pixels differ in brightness) of each cell. The picture is
 * first averaged down to `res` pixels across, so detail means the same thing whatever size the picture came in. */
function read(img: Image, cols: number, rows: number, res: number): Cells {
  const w = res, h = Math.max(rows, Math.round((res * rows) / cols)), px = new Float64Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.min(img.width - 1, Math.floor((x * img.width) / w)), x1 = Math.max(x0 + 1, Math.min(img.width, Math.ceil(((x + 1) * img.width) / w)));
    const y0 = Math.min(img.height - 1, Math.floor((y * img.height) / h)), y1 = Math.max(y0 + 1, Math.min(img.height, Math.ceil(((y + 1) * img.height) / h)));
    let r = 0, g = 0, b = 0;
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = (yy * img.width + xx) * img.channels; r += img.data[i]; g += img.data[i + 1]; b += img.data[i + 2]; }
    const n = (x1 - x0) * (y1 - y0), o = (y * w + x) * 3; px[o] = r / n; px[o + 1] = g / n; px[o + 2] = b / n;
  }
  const lum = (x: number, y: number) => { const o = (y * w + x) * 3; return 0.2126 * px[o] + 0.7152 * px[o + 1] + 0.0722 * px[o + 2]; };
  const colour: Lab[] = [], detail: number[] = [];
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    const x0 = Math.floor((cx * w) / cols), x1 = Math.floor(((cx + 1) * w) / cols), y0 = Math.floor((cy * h) / rows), y1 = Math.floor(((cy + 1) * h) / rows);
    let r = 0, g = 0, b = 0, d = 0, n = 0, m = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const o = (y * w + x) * 3; r += px[o]; g += px[o + 1]; b += px[o + 2]; n++;
      if (x + 1 < x1 && y + 1 < y1) { d += Math.abs(lum(x + 1, y) - lum(x, y)) + Math.abs(lum(x, y + 1) - lum(x, y)); m++; }
    }
    colour.push(lab(r / n, g / n, b / n)); detail.push(m ? d / m : 0);
  }
  return { colour, detail };
}
const ROW = ['top', 'upper', 'middle', 'lower', 'bottom'], COL = ['left', 'centre', 'right'];

/** A picture averaged down to w by h, in Lab. */
function small(img: Image, w: number, h: number): Float64Array {
  const out = new Float64Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.floor((x * img.width) / w), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * img.width) / w)), y0 = Math.floor((y * img.height) / h), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * img.height) / h)); let r = 0, g = 0, b = 0;
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = (yy * img.width + xx) * img.channels; r += img.data[i]; g += img.data[i + 1]; b += img.data[i + 2]; }
    const n = (x1 - x0) * (y1 - y0); out.set(lab(r / n, g / n, b / n), 3 * (y * w + x));
  }
  return out;
}
/** How alike the lines in the two pictures run, 0 to 100: strength by direction in small areas, compared area by area. */
function edgeLikeness(a: Image, b: Image): number {
  const w = 96, h = Math.max(48, Math.min(192, Math.round((w * a.height) / a.width))), C = 12, R = Math.round((C * h) / w), B = 8;
  const hog = (img: Image) => {
    const p = small(img, w, h), H = new Float64Array(C * R * B), L = (x: number, y: number) => p[3 * (Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x)))];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const gx = L(x + 1, y) - L(x - 1, y), gy = L(x, y + 1) - L(x, y - 1), m = Math.min(30, Math.hypot(gx, gy)); if (m < 2) continue;
      const t = ((Math.atan2(gy, gx) + Math.PI) / Math.PI) % 1, o = t * B, cx = (x * C) / w - 0.5, cy = (y * R) / h - 0.5;
      // Shared between neighbouring areas and directions, so a line a little out of place still counts for something.
      for (const [i, u] of [[Math.floor(cx), 1 - (cx - Math.floor(cx))], [Math.floor(cx) + 1, cx - Math.floor(cx)]]) for (const [j, v] of [[Math.floor(cy), 1 - (cy - Math.floor(cy))], [Math.floor(cy) + 1, cy - Math.floor(cy)]]) { if (i < 0 || j < 0 || i >= C || j >= R) continue; const f = o - Math.floor(o), k = Math.floor(o) % B; H[(j * C + i) * B + k] += m * u * v * (1 - f); H[(j * C + i) * B + ((k + 1) % B)] += m * u * v * f; }
    }
    return H;
  };
  const p = hog(a), q = hog(b); let s = 0, W = 0;
  for (let c = 0; c < C * R; c++) {
    let dot = 0, x = 0, y = 0; for (let k = 0; k < B; k++) { const u = p[c * B + k], v = q[c * B + k]; dot += u * v; x += u * u; y += v * v; }
    const e = Math.sqrt(x), f = Math.sqrt(y), quiet = 25, weight = Math.max(e, f) + quiet * 0.3;
    // Alike when both are quiet, or both busy the same way. Any two busy areas share about half by chance, so half counts as nothing.
    const cos = e * f > 0 ? dot / (e * f) : 0, both = Math.min(e, f) / Math.max(e, f, 1e-9), like = Math.max(e, f) < quiet ? 1 : Math.max(0, (cos - 0.55) / 0.45) * Math.sqrt(both);
    s += weight * like; W += weight;
  }
  return W ? (100 * s) / W : 100;
}
/** What stands against the plain ground of a picture: everything not reached from its border without crossing an edge.
 * Null where the border itself is busy, or nearly nothing or nearly everything is left. */
function subject(img: Image, w: number, h: number): Uint8Array | null {
  const p = small(img, w, h), ground = new Uint8Array(w * h), queue: number[] = [], d = (i: number, j: number) => Math.hypot(p[3 * i] - p[3 * j], p[3 * i + 1] - p[3 * j + 1], p[3 * i + 2] - p[3 * j + 2]);
  // A studio ground goes all the way round: both side edges are smooth and match across. It is then known at every row, so
  // a white subject on light grey is not lost to a soft edge.
  let across = 0, rough = 0; for (let y = 0; y < h; y++) { across += d(y * w, y * w + w - 1); if (y) rough += d(y * w, (y - 1) * w) + d(y * w + w - 1, y * w - 1); }
  const studio = across / h < 7 && rough / h < 4, close = 1.6 + Math.min(3, rough / h), at = (j: number) => { const x = j % w, y = (j - x) / w, u = x / (w - 1), L = 3 * y * w, R = 3 * (y * w + w - 1); return Math.hypot(...[0, 1, 2].map(k => p[3 * j + k] - (p[L + k] * (1 - u) + p[R + k] * u))); };
  // Otherwise from the top edge, over what changes slowly: a sky ends where the land begins.
  const start = studio ? [...Array.from({ length: h }, (_, y) => [y * w, y * w + w - 1]).flat(), ...Array.from({ length: w }, (_, x) => x).filter(x => at(x) < close)] : Array.from({ length: w }, (_, x) => x);
  for (const i of start) if (!ground[i]) { ground[i] = 1; queue.push(i); }
  while (queue.length) { const i = queue.pop()!, x = i % w, y = (i - x) / w; for (const [xx, yy] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (!ground[j] && (studio ? at(j) < close : d(i, j) < 3.2 && Math.hypot(p[3 * j + 1] - p[3 * x + 1], p[3 * j + 2] - p[3 * x + 2]) < 26)) { ground[j] = 1; queue.push(j); } } }
  if (studio) {
    // The flood is kept out of gaps one pixel wide: the subject is thickened, what the border can then not reach is filled in, and it is thinned again.
    const fat = new Uint8Array(w * h), out2 = new Uint8Array(w * h), q: number[] = [], around = (i: number) => { const x = i % w, y = (i - x) / w, r: number[] = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (x + a >= 0 && x + a < w && y + b >= 0 && y + b < h) r.push(i + a + b * w); return r; };
    for (let i = 0; i < w * h; i++) if (!ground[i]) for (const j of around(i)) fat[j] = 1;
    for (let i = 0; i < w * h; i++) { const x = i % w; if ((x === 0 || x === w - 1 || i < w || i >= w * (h - 1)) && !fat[i] && !out2[i]) { out2[i] = 1; q.push(i); } }
    while (q.length) { const i = q.pop()!, x = i % w, y = (i - x) / w; for (const [xx, yy] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (!fat[j] && !out2[j]) { out2[j] = 1; q.push(j); } } }
    for (let i = 0; i < w * h; i++) if (ground[i] && !out2[i] && !around(i).some(j => out2[j])) ground[i] = 0;
  }
  // Specks of the ground that an edge cut off (cloud wisps, noise) are ground; specks of subject are not a subject.
  const seen = new Uint8Array(w * h), out = new Uint8Array(w * h); let total = 0;
  for (let s = 0; s < w * h; s++) { if (ground[s] || seen[s]) continue; const part = [s]; seen[s] = 1; for (let k = 0; k < part.length; k++) { const i = part[k], x = i % w, y = (i - x) / w; for (const [xx, yy] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (!ground[j] && !seen[j]) { seen[j] = 1; part.push(j); } } } if (part.length < w * h * 0.004) continue; for (const i of part) out[i] = 1; total += part.length; }
  // The ground of the picture has to be most of its top edge at least; a smooth patch of ceiling or wall is not one.
  let open = 0; for (let x = 0; x < w; x++) if (!out[x]) open++;
  const share = total / (w * h); return share < 0.03 || share > 0.93 || (!studio && open < w * 0.6) ? null : out;
}
/** The two outlines laid over each other: how much they share, and in words where they differ. Positions are shares of the picture from its left and top edges. */
function outlines(a: Image, b: Image): { cover: number; lines: string[] } | null {
  const w = 80, h = Math.max(40, Math.min(160, Math.round((w * a.height) / a.width))), p = subject(a, w, h), q = subject(b, w, h); if (!p) return null;
  if (!q) return { cover: 0, lines: ['outline: in the reference the subject stands clear against a plain background; in yours no outline can be cut out: the subject is lost in what is behind it, or far too small or too large in the frame. Give the scene the reference\'s plain background, and set the camera with picture()'] };
  let both = 0, any = 0; for (let i = 0; i < w * h; i++) { both += p[i] & q[i]; any += p[i] | q[i]; }
  const f = (v: number) => v.toFixed(2), lines: string[] = [], box = (m: Uint8Array) => { let x0 = w, x1 = 0, y0 = h, y1 = 0; for (let i = 0; i < w * h; i++) if (m[i]) { const x = i % w, y = (i - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); } return [x0 / w, y0 / h, x1 / w, y1 / h]; };
  const A = box(p), B = box(q), land = A[0] < 0.03 && A[2] > 0.97;
  if (land) {
    // A skyline: how high the land stands at points across the picture.
    const top = (m: Uint8Array, x: number) => { let s = 0, n = 0; for (let c = Math.max(0, x - 2); c <= Math.min(w - 1, x + 2); c++) { let y = 0; while (y < h && !m[y * w + c]) y++; s += y / h; n++; } return s / n; };
    const at = [0.06, 0.18, 0.3, 0.42, 0.54, 0.66, 0.78, 0.9].map(u => ({ u, r: top(p, Math.round(u * w)), m: top(q, Math.round(u * w)) })), off = at.filter(t => Math.abs(t.r - t.m) > 0.035).sort((s, t) => Math.abs(t.r - t.m) - Math.abs(s.r - s.m)).slice(0, 4).sort((s, t) => s.u - t.u);
    if (off.length) lines.push(`skyline, measured down from the top edge: ${off.map(t => `at ${f(t.u)} across the reference's is at ${f(t.r)}, yours ${f(t.m)} (${t.m > t.r ? 'too low' : 'too high'})`).join('; ')}`);
  } else {
    if ([0, 1, 2, 3].some(k => Math.abs(A[k] - B[k]) > 0.03)) lines.push(`the subject's outline spans ${f(A[0])} to ${f(A[2])} across and ${f(A[1])} to ${f(A[3])} down in the reference; yours ${f(B[0])} to ${f(B[2])} and ${f(B[1])} to ${f(B[3])}${(B[3] - B[1]) / (A[3] - A[1]) > 1.12 ? ' (yours is too large in the frame, or the camera too near)' : (B[3] - B[1]) / (A[3] - A[1]) < 0.88 ? ' (yours is too small in the frame, or the camera too far)' : ''}`);
    // Widths at heights through the subject, each measured inside its own box, so a difference is one of form and not of framing.
    const row = (m: Uint8Array, X: number[], v: number) => { const y = Math.min(h - 1, Math.floor((X[1] + (X[3] - X[1]) * v) * h)); let n = 0, s = 0; for (let x = 0; x < w; x++) if (m[y * w + x]) { n++; s += x + 0.5; } const W0 = (X[2] - X[0]) * w; return { wide: n / ((X[3] - X[1]) * h), mid: n ? (s / n - X[0] * w) / W0 : 0.5 }; };
    const rows = [0.08, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92].map(v => ({ v, r: row(p, A, v), m: row(q, B, v) })), worst = rows.map(t => ({ ...t, e: Math.abs(t.r.wide - t.m.wide), s: Math.abs(t.r.mid - t.m.mid) })).filter(t => t.e > 0.05 || t.s > 0.09).sort((s, t) => t.e + t.s * 0.6 - s.e - s.s * 0.6).slice(0, 4).sort((s, t) => s.v - t.v);
    if (worst.length) lines.push(`its form, from its top (0) to its bottom (1): ${worst.map(t => `at ${f(t.v)} the reference is ${f(t.r.wide)} of the subject's height wide, yours ${f(t.m.wide)}${t.e > 0.05 ? (t.m.wide > t.r.wide ? ' (too thick)' : ' (too thin)') : ''}${t.s > 0.09 ? `, and sits ${t.m.mid > t.r.mid ? 'too far right' : 'too far left'}` : ''}`).join('; ')}`);
  }
  // The largest patch one has and the other lacks.
  const patch = (m: (i: number) => boolean) => { const seen = new Uint8Array(w * h); let best: number[] = []; for (let s = 0; s < w * h; s++) { if (seen[s] || !m(s)) continue; const part = [s]; seen[s] = 1; for (let k = 0; k < part.length; k++) { const i = part[k], x = i % w, y = (i - x) / w; for (const [xx, yy] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (!seen[j] && m(j)) { seen[j] = 1; part.push(j); } } } if (part.length > best.length) best = part; } let x = 0, y = 0; for (const i of best) { x += (i % w) + 0.5; y += Math.floor(i / w) + 0.5; } return { share: best.length / (w * h), at: `${f(x / best.length / w)} across, ${f(y / best.length / h)} down` }; };
  const miss = patch(i => !!p[i] && !q[i]), extra = patch(i => !p[i] && !!q[i]);
  if (miss.share > 0.008) lines.push(`the reference has something at ${miss.at} where yours shows only background (${(miss.share * 100).toFixed(0)}% of the picture)`);
  if (extra.share > 0.008) lines.push(`yours has something at ${extra.at} where the reference shows only background (${(extra.share * 100).toFixed(0)}% of the picture)`);
  // Twice what they share over what either has, stretched so that two unrelated lumps in the middle of a frame score low.
  return { cover: 100 * Math.max(0, (both / any - 0.3) / 0.65 > 1 ? 1 : (both / any - 0.3) / 0.65), lines };
}

/** Compare a render with the reference. Both are read on a grid six cells wide and as tall as the reference's shape asks. */
export function compare(reference: Image, render: Image): Comparison {
  const cols = 6, rows = Math.max(4, Math.min(14, Math.round((cols * reference.height) / reference.width)));
  const a = read(reference, cols, rows, 96), b = read(render, cols, rows, 96), n = cols * rows;
  let colour = 0, detail = 0;
  for (let i = 0; i < n; i++) { colour += Math.max(0, 1 - dE(a.colour[i], b.colour[i]) / 60); detail += (Math.min(a.detail[i], b.detail[i]) + 1) / (Math.max(a.detail[i], b.detail[i]) + 1); }
  colour = (colour / n) * 100; detail = (detail / n) * 100;
  // Regions a person would name: five bands by three columns (fewer bands for a wide picture).
  const bands = Math.min(5, rows), region = (i: number) => { const cx = i % cols, cy = Math.floor(i / cols); return Math.min(bands - 1, Math.floor((cy * bands) / rows)) * 3 + Math.min(2, Math.floor((cx * 3) / cols)); };
  const sums = Array.from({ length: bands * 3 }, () => ({ ra: [0, 0, 0], rb: [0, 0, 0], da: 0, db: 0, n: 0 }));
  for (let i = 0; i < n; i++) { const s = sums[region(i)]; for (let k = 0; k < 3; k++) { s.ra[k] += a.colour[i][k]; s.rb[k] += b.colour[i][k]; } s.da += a.detail[i]; s.db += b.detail[i]; s.n++; }
  const rowName = (r: number) => (bands === 5 ? ROW[r] : bands === 4 ? ['top', 'upper', 'lower', 'bottom'][r] : ROW[[0, 2, 4][r]] ?? ROW[r]);
  const regions = sums.map((s, k) => ({ name: `${rowName(Math.floor(k / 3))} ${COL[k % 3]}`, ref: s.ra.map(v => v / s.n) as Lab, got: s.rb.map(v => v / s.n) as Lab, da: s.da / s.n, db: s.db / s.n }));
  const lines: string[] = [];
  const byColour = regions.map(r => ({ r, d: dE(r.ref, r.got) })).filter(x => x.d > 16 && colourName(x.r.ref) !== colourName(x.r.got)).sort((x, y) => y.d - x.d).slice(0, 4);
  for (const { r } of byColour) lines.push(`${r.name}: the reference is ${colourName(r.ref)} there, yours is ${colourName(r.got)}`);
  const plain = regions.filter(r => r.da > 2.5 && r.da > r.db * 2).sort((x, y) => y.da / (y.db + 0.5) - x.da / (x.db + 0.5)).slice(0, 3);
  if (plain.length) lines.push(`the reference is busy with detail at the ${plain.map(r => r.name).join(', ')}, where yours is plain: add the parts and markings that are there, or a surface`);
  const mean = (c: Lab[]) => c.reduce((s, v) => [s[0] + v[0], s[1] + Math.hypot(v[1], v[2])], [0, 0]).map(v => v / c.length), ma = mean(a.colour), mb = mean(b.colour);
  if (Math.abs(ma[0] - mb[0]) > 10) lines.push(`overall yours is ${mb[0] < ma[0] ? 'darker' : 'lighter'} than the reference`);
  if (ma[1] - mb[1] > 8) lines.push('overall yours is less colourful than the reference: its colours are stronger'); else if (mb[1] - ma[1] > 12) lines.push('overall yours is more strongly coloured than the reference');
  const edges = edgeLikeness(reference, render), out = outlines(reference, render), shape = Math.round(out ? 0.4 * edges + 0.6 * out.cover : edges);
  // Shape first: it is what makes a thing the thing, and what a model sees least well by itself.
  return { match: Math.round(0.25 * colour + 0.1 * detail + 0.65 * shape), colour: Math.round(colour), detail: Math.round(detail), shape, outline: out ? Math.round(out.cover) : null, cols, rows, lines: [...(out?.lines ?? []), ...lines].slice(0, 9) };
}
/** The comparison as the digest and the tools show it. */
export function comparisonLines(c: Comparison, picture: number, of: number): string[] {
  return [`REFERENCE match ${c.match} of 100 (shape ${c.shape}, colour ${c.colour}, detail ${c.detail})${of > 1 ? ` against picture ${picture} of ${of}` : ''}, from the first camera at the reference's shape. Positions are shares of the picture from its left and top edges. arm_look sheet reference shows both pictures with that ruler, and one laid over the other.`, ...c.lines.map(l => ` ${l}`)];
}
