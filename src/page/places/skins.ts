// What places are made of: brick, stone, plaster, wood, slate, cloth, leather. Each skin is a pattern with its relief, sized in metres and
// free of any colour of its own (the colour comes with each piece, so that ten houses in ten colours are drawn with one), and grows old in
// one way: the places a piece says are grimy are stained in runs and patches that follow the scene and not the pattern, which is also what
// keeps a wall of forty square metres from showing that its pattern repeats.
import * as THREE from 'three';
import { seeded } from '../geo/noise.ts';

type F = Float32Array;
type Rnd = () => number;
/** What a skin is drawn as: how light each place is beside the piece's own colour (r, g, b, about 1), how much of the piece's colour it has (own; the rest is the joint's), and its height in millimetres. */
interface Drawn { r: F; g: F; b: F; own: F | null; h: F }
interface Kind {
  /** Metres one repeat covers, across and up, and the dots it is drawn with. */
  tile: [number, number]; px: [number, number];
  rough: number; metal?: number; /** The colour between the pieces. */ joint?: string; /** How dark and how light a joint may be against what it joins. */ seam?: [number, number];
  /** How much the tone wanders over metres, how much moss grows on what is grimy, how uneven its gloss is. */
  wander?: number; moss?: number; gloss?: number; relief?: number; double?: boolean; sheen?: number; coat?: number;
  draw?(w: number, h: number, rnd: Rnd): Drawn;
}

/** Noise that repeats, about -1 to 1: cx by cy lumps, each octave twice as fine. Drawn once for each size and lumpiness, twice over in one
 * row, so that every use of it can start somewhere else. */
const fields = new Map<string, F>();
function noise(rnd: Rnd, w: number, h: number, cx: number, cy: number, octaves: number, gain = 0.5): F {
  const n = w * h, key = `${w},${h},${cx},${cy},${octaves},${gain}`; let twice = fields.get(key);
  if (!twice) {
    const out = (twice = new Float32Array(2 * n)); let amp = 1, sum = 0;
    for (let o = 0; o < octaves; o++, amp *= gain) {
      const nx = cx << o, ny = cy << o; if (nx > w || ny > h) break; const lat = new Float32Array(nx * ny); for (let i = 0; i < lat.length; i++) lat[i] = rnd() * 2 - 1; sum += amp;
      const x0 = new Int32Array(w), x1 = new Int32Array(w), xt = new Float32Array(w); for (let x = 0; x < w; x++) { const f = (x / w) * nx, i = Math.floor(f), t = f - i; x0[x] = i % nx; x1[x] = (i + 1) % nx; xt[x] = t * t * (3 - 2 * t); }
      for (let y = 0; y < h; y++) { const f = (y / h) * ny, j = Math.floor(f), t = f - j, s = t * t * (3 - 2 * t), a = (j % ny) * nx, b = ((j + 1) % ny) * nx, k = y * w; for (let x = 0; x < w; x++) { const p = x0[x], q = x1[x], u = xt[x], lo = lat[a + p] + (lat[a + q] - lat[a + p]) * u, hi = lat[b + p] + (lat[b + q] - lat[b + p]) * u; out[k + x] += amp * (lo + (hi - lo) * s); } }
    }
    if (sum) for (let i = 0; i < n; i++) out[i] /= sum * 0.62; out.copyWithin(n, 0, n); if (fields.size > 24) fields.clear(); fields.set(key, out);
  }
  const off = Math.floor(rnd() * n); return twice.subarray(off, off + n);
}
/** The length of [x, y]; Math.hypot takes ten times as long, and these are asked for millions of times. */
const far = (x: number, y: number): number => Math.sqrt(x * x + y * y);
const blank = (n: number, v = 1): F => new Float32Array(n).fill(v), step = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const plain = (n: number, own = false): Drawn => ({ r: blank(n), g: blank(n), b: blank(n), own: own ? blank(n) : null, h: blank(n, 0) });

/** Pieces in courses (bricks, blocks, setts): `lay(row)` gives the lengths along one course. */
function courses(w: number, h: number, tile: [number, number], rnd: Rnd, o: { rows: number; lay(row: number): number[]; joint: number; round: number; rag: number; deep: number; vary: number; hue: number; grain: number; dome?: number; /** Joint over joint, as tiles are laid. */ straight?: boolean }): Drawn {
  const d = plain(w * h, true), n1 = noise(rnd, w, h, 24, 24, 3), n2 = noise(rnd, w, h, 24, 24, 3), fine = noise(rnd, w, h, 96, 96, 3, 0.7), rough = noise(rnd, w, h, 12, 12, 5, 0.6), rh = tile[1] / o.rows;
  for (let row = 0; row < o.rows; row++) {
    const lens = o.lay(row), total = lens.reduce((a, b) => a + b, 0), starts: number[] = [], tone: number[] = [], hue: number[] = [], lean: number[] = [], tip: number[] = []; let s = o.straight ? 0 : ((row % 2) * lens[0]) / 2; for (const l of lens) { starts.push(s); s += (l / total) * tile[0]; tone.push((rnd() + rnd() - 1) * o.vary); hue.push((rnd() * 2 - 1) * o.hue); lean.push((rnd() * 2 - 1) * 0.5); tip.push((rnd() * 2 - 1) * 0.5); }
    const y0 = Math.floor((row / o.rows) * h) - 3, y1 = Math.ceil(((row + 1) / o.rows) * h) + 3;
    for (let k = 0; k < lens.length; k++) {
      const len = (lens[k] / total) * tile[0], x0 = Math.floor((starts[k] / tile[0]) * w) - 3, x1 = Math.ceil(((starts[k] + len) / tile[0]) * w) + 3, cx = starts[k] + len / 2, cy = (row + 0.5) * rh, hx = (len - o.joint) / 2, hy = (rh - o.joint) / 2;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = (((y % h) + h) % h) * w + (((x % w) + w) % w), u = ((x + 0.5) / w) * tile[0] - cx + n1[i] * o.rag, v = ((y + 0.5) / h) * tile[1] - cy + n2[i] * o.rag, qx = Math.abs(u) - hx + o.round, qy = Math.abs(v) - hy + o.round, e = far(qx > 0 ? qx : 0, qy > 0 ? qy : 0) + Math.min(Math.max(qx, qy), 0) - o.round; if (e > 0.004) continue;
        const m = step(0.0025, -0.0035, e), t = 1 + tone[k] + fine[i] * o.grain + rough[i] * o.grain * 1.4 - 0.12 * step(-0.012, 0, e); if (m <= d.own![i] - 1e-6 || m <= 0) continue; if (d.h[i] === 0) d.own![i] = 0;
        d.own![i] = m; const f = hue[k]; d.r[i] = d.r[i] * (1 - m) + m * t * (1 + f * 0.5); d.g[i] = d.g[i] * (1 - m) + m * t * (1 - f * 0.12); d.b[i] = d.b[i] * (1 - m) + m * t * (1 - f); d.h[i] = m * (o.deep + (o.dome ?? 0) * Math.sqrt(Math.max(0, 1 - (u / hx) ** 4)) * Math.sqrt(Math.max(0, 1 - (v / hy) ** 4)) + (lean[k] * u) / hx + (tip[k] * v) / hy + fine[i] * 0.35 + rough[i] * 0.7) + 1e-6;
      }
    }
  }
  // What no piece covered is the joint.
  for (let i = 0; i < d.h.length; i++) if (d.h[i] === 0) { d.own![i] = 0; const t = 0.95 + fine[i] * 0.13 + rough[i] * 0.08; d.r[i] = d.g[i] = d.b[i] = t; d.h[i] = fine[i] * 0.4 + rough[i] * 0.4; }
  return d;
}
/** Stones of no fixed shape fitted together: nx by ny of them, `flat` wider than high. */
function fitted(w: number, h: number, rnd: Rnd, o: { nx: number; ny: number; joint: number; deep: number; dome: number; vary: number; hue: number; grain: number; jitter?: number; tilt?: number }): Drawn {
  const d = plain(w * h, true), { nx, ny } = o, n = nx * ny, px = new Float32Array(n), py = new Float32Array(n), tone = new Float32Array(n), hue = new Float32Array(n), tx = new Float32Array(n), ty = new Float32Array(n), big = new Float32Array(n), J = o.jitter ?? 0.72; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; px[k] = i + 0.5 * (j % 2) + 0.5 + (rnd() - 0.5) * J; py[k] = j + 0.5 + (rnd() - 0.5) * J; tone[k] = (rnd() + rnd() - 1) * o.vary; hue[k] = (rnd() * 2 - 1) * o.hue; tx[k] = (rnd() * 2 - 1) * (o.tilt ?? 1); ty[k] = (rnd() * 2 - 1) * (o.tilt ?? 1); big[k] = rnd() * 0.22; }
  const n1 = noise(rnd, w, h, 14, 14, 4), n2 = noise(rnd, w, h, 14, 14, 4), fine = noise(rnd, w, h, 90, 90, 2, 0.8), rough = noise(rnd, w, h, 10, 10, 6, 0.62), N = w * h, D1 = new Float32Array(N).fill(9), D2 = new Float32Array(N).fill(9), own = new Int32Array(N), BX = new Float32Array(N), BY = new Float32Array(N), cw = w / nx, ch = h / ny;
  // Stone by stone, each over the ground it could reach: which is the nearest to each dot, and how much nearer than the next.
  for (let k = 0; k < n; k++) {
    const X = px[k], Y = py[k], x0 = Math.floor((X - 1.3) * cw), x1 = Math.ceil((X + 1.3) * cw), y0 = Math.floor((Y - 1.3) * ch), y1 = Math.ceil((Y + 1.3) * ch), g = big[k];
    for (let y = y0; y < y1; y++) { const row = (((y % h) + h) % h) * w; let xx = ((x0 % w) + w) % w; for (let x = x0; x < x1; x++, xx = xx + 1 === w ? 0 : xx + 1) { const i = row + xx, dx = x / cw + n1[i] * 0.13 - X, dy = y / ch + n2[i] * 0.13 - Y, ax = (dx < 0 ? -dx : dx) * 0.86, ay = (dy < 0 ? -dy : dy) * 0.86, c = Math.sqrt(dx * dx + dy * dy) * 0.94; let q = ax > ay ? ax : ay; if (c > q) q = c; q -= g; if (q < D1[i]) { D2[i] = D1[i]; D1[i] = q; own[i] = k; BX[i] = dx; BY[i] = dy; } else if (q < D2[i]) D2[i] = q; } }
  }
  for (let i = 0; i < N; i++) {
    const best = own[i], e = (D2[i] - D1[i]) * 0.5, m = step(o.joint * 0.45, o.joint * 1.1, e + fine[i] * 0.012), t = 1 + tone[best] + fine[i] * o.grain + rough[i] * o.grain * 1.6 - 0.14 * (1 - step(o.joint, o.joint * 3.2, e)), j = 0.94 + fine[i] * 0.14 + rough[i] * 0.1, f = hue[best]; d.own![i] = m;
    d.r[i] = j * (1 - m) + m * t * (1 + f * 0.5); d.g[i] = j * (1 - m) + m * t; d.b[i] = j * (1 - m) + m * t * (1 - f); d.h[i] = m * (o.deep + o.dome * Math.sqrt(Math.min(1, e / 0.34)) + o.dome * 0.45 * (tx[best] * BX[i] + ty[best] * BY[i])) + fine[i] * 0.5 + rough[i] * 1.6;
  }
  return d;
}
/** Wood: long lines of grain that part round knots, with its pores; it runs along the first direction. */
function wood(w: number, h: number, rnd: Rnd, o: { lines: number; strong: number; knots: number; wear?: number }): Drawn {
  const d = plain(w * h), N = 512, ring = new Float32Array(N), slow = noise(rnd, w, h, 2, 3, 3), wave = noise(rnd, w, h, 4, 9, 3), fibre = noise(rnd, w, h, 8, 128, 2, 0.8), pore = noise(rnd, w, h, 24, 160, 2, 0.9), knots = Array.from({ length: o.knots }, () => ({ x: rnd() * w, y: rnd() * h, r: 4 + rnd() * 9 })); { const a = noise(rnd, N, 1, 64, 1, 1), b = noise(rnd, N, 1, 170, 1, 1); for (let i = 0; i < N; i++) ring[i] = 0.62 * a[i] + 0.5 * b[i]; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let t = (y / h) * o.lines + slow[i] * 2.6 + wave[i] * 0.5, dark = 0; for (const k of knots) { let dx = Math.abs(x - k.x), dy = Math.abs(y - k.y); if (dx > w / 2) dx = w - dx; if (dy > h / 2) dy = h - dy; const q = (dx / (k.r * 5)) ** 2 + (dy / (k.r * 2)) ** 2; if (q > 5) continue; const e = Math.exp(-q); t += e * 2.2 * (y > k.y ? 1 : -1); const c = far(dx / 1.6, dy) / k.r; if (c < 1.5) dark = Math.max(dark, step(1.4, 0.4, c) * 0.62); }
    const f = (((t * N) / o.lines) % N + N) % N, a = Math.floor(f), g = ring[a] + (ring[(a + 1) % N] - ring[a]) * (f - a), p = Math.max(0, pore[i] - 0.55), v = 1 + o.strong * (g * 0.62 + fibre[i] * 0.34 + slow[i] * 0.2) - p * o.strong * 1.1; const k = Math.max(0.3, v * (1 - dark)); d.r[i] = k ** 0.86; d.g[i] = k; d.b[i] = k ** 1.16; d.h[i] = g * 0.24 + fibre[i] * 0.3 - p * 0.8 - dark * 0.6 + slow[i] * 0.3 * (o.wear ?? 0);
  }
  return d;
}
/** Uneven in tone and height, and nothing more: render, concrete, clay, stone seen close. */
function uneven(w: number, h: number, rnd: Rnd, o: { lumps: number; tone: number; height: number; fine: number; pits?: number; cracks?: number; stretch?: [number, number] }): Drawn {
  const d = plain(w * h), [sx, sy] = o.stretch ?? [1, 1], big = noise(rnd, w, h, Math.max(1, Math.round(o.lumps * sx)), Math.max(1, Math.round(o.lumps * sy)), 6, 0.55), low = noise(rnd, w, h, 3, 3, 4), fine = noise(rnd, w, h, 90, 90, 2, 0.8); for (let i = 0; i < d.h.length; i++) { const t = 1 + o.tone * (low[i] * 0.8 + big[i] * 0.5) + fine[i] * o.fine; d.r[i] = t; d.g[i] = t; d.b[i] = t * (1 - low[i] * o.tone * 0.25); d.h[i] = big[i] * o.height + fine[i] * o.height * 0.16; }
  const mark = (x: number, y: number, r: number, f: (e: number, i: number) => void) => { for (let b = Math.floor(y - r); b <= y + r; b++) for (let a = Math.floor(x - r); a <= x + r; a++) { const e = far(a - x, b - y) / r; if (e < 1) f(1 - e, (((b % h) + h) % h) * w + (((a % w) + w) % w)); } };
  for (let k = 0; k < (o.pits ?? 0); k++) mark(rnd() * w, rnd() * h, 0.8 + rnd() ** 3 * 3.4, (e, i) => { const q = 1 - 0.34 * step(0, 0.6, e); d.r[i] *= q; d.g[i] *= q; d.b[i] *= q; d.h[i] -= e * 1.2; });
  // A crack goes one way, in small jogs, and is lost before it ends: a line that wanders about looks like a scribble. Now and then another leaves it.
  const crack = (x: number, y: number, way: number, n: number, deep: number): void => { let bend = 0, jog = 0; for (let s = 0; s < n; s++) { bend = (bend + (rnd() - 0.5) * 0.34) * 0.94; if (rnd() < 0.12) jog = (rnd() - 0.5) * 1.5; else jog *= 0.72; const a = way + bend + jog; x += Math.cos(a) * 1.2; y += Math.sin(a) * 1.2; const f = deep * Math.sin((Math.PI * (s + 1)) / (n + 1)) ** 0.6; mark(x, y, 1.05, (e, i) => { const t = e * f; d.r[i] *= 1 - 0.2 * t; d.g[i] *= 1 - 0.21 * t; d.b[i] *= 1 - 0.22 * t; d.h[i] -= 0.45 * t; }); if (n > 40 && rnd() < 0.012) crack(x, y, way + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.5), n * 0.35, f * 0.8); } };
  for (let k = 0; k < (o.cracks ?? 0); k++) crack(rnd() * w, rnd() * h, rnd() * 6.283, 40 + rnd() * 120, 0.5 + rnd() * 0.5);
  return d;
}
/** Threads over and under each other. */
function weave(w: number, h: number, rnd: Rnd, o: { across: number; up: number; deep: number; tone: number; rib?: boolean }): Drawn {
  const d = plain(w * h), slub = noise(rnd, w, h, 6, o.up, 1), warp = noise(rnd, w, h, o.across, 6, 1), fuzz = noise(rnd, w, h, 64, 64, 2, 0.8); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, u = (x / w) * o.across, v = (y / h) * o.up, over = o.rib ? 1 : (Math.floor(u) + Math.floor(v)) % 2, a = Math.sin(Math.PI * (u % 1)), b = Math.sin(Math.PI * (v % 1)), t = over ? b * (0.6 + 0.4 * a) : a * (0.6 + 0.4 * b), k = 1 + o.tone * (t - 0.62) + fuzz[i] * 0.05 + (over ? slub[i] : warp[i]) * 0.07; d.r[i] = d.g[i] = d.b[i] = k; d.h[i] = t * o.deep + fuzz[i] * o.deep * 0.25; } return d;
}
/** Hide: small cells with fine lines between them, and a few long creases. */
function hide(w: number, h: number, rnd: Rnd): Drawn {
  const d = plain(w * h), n = 74, px = new Float32Array(n * n), py = new Float32Array(n * n); for (let i = 0; i < n * n; i++) { px[i] = rnd(); py[i] = rnd(); } const low = noise(rnd, w, h, 4, 4, 4), warp = noise(rnd, w, h, 9, 9, 3), fold = noise(rnd, w, h, 5, 9, 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, X = (x / w) * n + warp[i] * 0.8, Y = (y / h) * n + warp[(i * 7 + 13) % warp.length] * 0.05, gi = Math.floor(X), gj = Math.floor(Y); let d1 = 9, d2 = 9; for (let b = gj - 1; b <= gj + 1; b++) for (let a = gi - 1; a <= gi + 1; a++) { const k = (((b % n) + n) % n) * n + (((a % n) + n) % n), q = far(X - a - px[k], Y - b - py[k]); if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q; } const e = step(0.02, 0.26, d2 - d1), c = step(0.09, 0.0, Math.abs(fold[i])) * step(-0.1, 0.5, low[i]), t = 1 + low[i] * 0.12 - (1 - e) * 0.13 - c * 0.12; d.r[i] = t; d.g[i] = t * (1 - low[i] * 0.02); d.b[i] = t * (1 - low[i] * 0.05); d.h[i] = e * 0.12 - c * 0.35 + low[i] * 0.15; }
  return d;
}
/** Straw, reed, pile: fine strands along the second direction. */
function strands(w: number, h: number, rnd: Rnd, o: { across: number; along: number; tone: number; deep: number }): Drawn {
  const d = plain(w * h), a = noise(rnd, w, h, o.across, o.along, 2, 0.8), b = noise(rnd, w, h, Math.round(o.across * 1.9), o.along * 2, 1), low = noise(rnd, w, h, 5, 5, 3), warm = noise(rnd, w, h, Math.round(o.across * 0.7), o.along, 1); for (let i = 0; i < d.h.length; i++) { const s = a[i] * 0.65 + b[i] * 0.5, t = 1 + o.tone * (s * 0.7 + low[i] * 0.22) - o.tone * 0.5 * Math.max(0, -s - 0.5); d.r[i] = t; d.g[i] = t * (1 - warm[i] * 0.03); d.b[i] = t * (1 - warm[i] * 0.1); d.h[i] = s * o.deep; } return d;
}
/** Stone with veins, polished. */
function veined(w: number, h: number, rnd: Rnd): Drawn { const d = plain(w * h), a = noise(rnd, w, h, 3, 3, 6), b = noise(rnd, w, h, 2, 3, 5), c = noise(rnd, w, h, 6, 5, 5); for (let i = 0; i < d.h.length; i++) { const v = step(0.1, 0, Math.abs(a[i] + b[i] * 0.4)) * step(-0.5, 0.6, c[i]), u = step(0.05, 0, Math.abs(c[i])) * 0.5, t = 1 - 0.34 * v - 0.16 * u + b[i] * 0.05; d.r[i] = t * 1.01; d.g[i] = t; d.b[i] = t * (1 + 0.02 * v); } return d; }

const inches = (n: number, l: number) => () => Array.from({ length: n }, () => l), uneven_ = (rnd: Rnd, total: number, lo: number, hi: number) => () => { const out: number[] = []; let s = 0; while (s < total - lo * 0.7) { const l = lo + (hi - lo) * rnd(); out.push(l); s += l; } return out; };
export const KINDS: Record<string, Kind> = {
  brick: { tile: [1.8, 1.8], px: [1024, 1024], rough: 0.92, joint: '#b9ad9a', wander: 0.16, moss: 0.35, draw: (w, h, r) => courses(w, h, [1.8, 1.8], r, { rows: 24, lay: inches(8, 1), joint: 0.011, round: 0.004, rag: 0.0016, deep: 5, vary: 0.3, hue: 0.16, grain: 0.09 }) },
  bond: { tile: [2.025, 2.1], px: [1024, 1024], rough: 0.92, joint: '#c4b8a4', wander: 0.14, moss: 0.35, draw: (w, h, r) => courses(w, h, [2.025, 2.1], r, { rows: 28, lay: row => Array.from({ length: 12 }, (_, i) => ((i + row) % 2 ? 0.1125 : 0.225)), joint: 0.01, round: 0.003, rag: 0.0013, deep: 4, vary: 0.28, hue: 0.15, grain: 0.09 }) },
  stone: { tile: [2.6, 2.2], px: [1024, 1024], rough: 0.96, joint: '#a89f8f', seam: [0.55, 1.4], wander: 0.3, moss: 0.7, draw: (w, h, r) => fitted(w, h, r, { nx: 9, ny: 13, joint: 0.085, deep: 9, dome: 9, vary: 0.44, hue: 0.13, grain: 0.1 }) },
  blocks: { tile: [3.2, 2.4], px: [1024, 1024], rough: 0.94, joint: '#8f8778', seam: [0.55, 1.3], wander: 0.18, moss: 0.5, draw: (w, h, r) => courses(w, h, [3.2, 2.4], r, { rows: 8, lay: uneven_(r, 3.2, 0.42, 0.78), joint: 0.007, round: 0.008, rag: 0.0012, deep: 4, vary: 0.16, hue: 0.07, grain: 0.07 }) },
  plaster: { tile: [2.6, 2.6], px: [512, 512], rough: 0.94, wander: 0.13, moss: 0.3, draw: (w, h, r) => uneven(w, h, r, { lumps: 9, tone: 0.055, height: 1.6, fine: 0.018, cracks: 2 }) },
  snow: { tile: [1.8, 1.8], px: [512, 512], rough: 0.88, wander: 0.025, draw: (w, h, r) => uneven(w, h, r, { lumps: 7, tone: 0.018, height: 1.1, fine: 0.02 }) },
  dressed: { tile: [1.4, 1.4], px: [512, 512], rough: 0.93, wander: 0.16, moss: 0.5, draw: (w, h, r) => uneven(w, h, r, { lumps: 11, tone: 0.075, height: 0.9, fine: 0.045, pits: 420, cracks: 1 }) },
  ribbed: { tile: [0.6, 1.2], px: [256, 256], rough: 0.55, metal: 0.55, wander: 0.16, moss: 0.2, draw: (w, h, r) => { const d = uneven(w, h, r, { lumps: 6, tone: 0.07, height: 0.3, fine: 0.02 }); for (let i = 0; i < d.h.length; i++) d.h[i] += 9 * Math.sin(((i % w) / w) * Math.PI * 16); return d; } },
  adobe: { tile: [2.2, 2.2], px: [512, 512], rough: 0.98, wander: 0.2, draw: (w, h, r) => uneven(w, h, r, { lumps: 12, tone: 0.1, height: 4.5, fine: 0.05, pits: 260, cracks: 16 }) },
  concrete: { tile: [2.8, 2.8], px: [512, 512], rough: 0.88, wander: 0.18, moss: 0.25, draw: (w, h, r) => uneven(w, h, r, { lumps: 7, tone: 0.09, height: 0.7, fine: 0.025, pits: 900, cracks: 3 }) },
  wood: { tile: [2.4, 0.62], px: [1024, 512], rough: 0.72, wander: 0.1, gloss: 0.2, moss: 0.3, draw: (w, h, r) => wood(w, h, r, { lines: 11, strong: 0.3, knots: 5, wear: 1 }) },
  bare: { tile: [2.4, 0.62], px: [1024, 512], rough: 0.9, wander: 0.22, moss: 0.5, relief: 2, draw: (w, h, r) => wood(w, h, r, { lines: 12, strong: 0.46, knots: 7, wear: 2 }) },
  polished: { tile: [2.4, 0.62], px: [1024, 512], rough: 0.42, wander: 0.1, gloss: 0.35, relief: 0.5, draw: (w, h, r) => wood(w, h, r, { lines: 10, strong: 0.34, knots: 3 }) },
  painted: { tile: [2.4, 0.62], px: [512, 256], rough: 0.5, wander: 0.05, gloss: 0.2, moss: 0.2, draw: (w, h, r) => wood(w, h, r, { lines: 12, strong: 0.05, knots: 0, wear: 0.6 }) },
  slate: { tile: [1.1, 1.1], px: [512, 512], rough: 0.78, wander: 0.2, moss: 0.8, gloss: 0.25, draw: (w, h, r) => uneven(w, h, r, { lumps: 14, tone: 0.09, height: 1, fine: 0.05, stretch: [0.5, 1.6] }) },
  clay: { tile: [1.1, 1.1], px: [512, 512], rough: 0.86, wander: 0.24, moss: 0.7, draw: (w, h, r) => uneven(w, h, r, { lumps: 12, tone: 0.14, height: 0.8, fine: 0.06, pits: 150 }) },
  straw: { tile: [1.3, 1.3], px: [512, 512], rough: 0.98, wander: 0.24, moss: 0.6, relief: 1.3, draw: (w, h, r) => strands(w, h, r, { across: 100, along: 5, tone: 0.42, deep: 4 }) },
  metal: { tile: [1.6, 1.6], px: [512, 512], rough: 0.46, metal: 0.75, wander: 0.18, gloss: 0.4, draw: (w, h, r) => uneven(w, h, r, { lumps: 5, tone: 0.07, height: 0.5, fine: 0.02 }) },
  iron: { tile: [0.8, 0.8], px: [256, 256], rough: 0.62, metal: 0.3, wander: 0.16, draw: (w, h, r) => uneven(w, h, r, { lumps: 20, tone: 0.1, height: 0.5, fine: 0.05 }) },
  brass: { tile: [0.6, 0.6], px: [256, 256], rough: 0.36, metal: 0.95, wander: 0.24, gloss: 0.5, relief: 0.4, draw: (w, h, r) => uneven(w, h, r, { lumps: 6, tone: 0.12, height: 0.12, fine: 0.02 }) },
  ground: { tile: [2.4, 2.4], px: [512, 512], rough: 1, wander: 0.3, draw: (w, h, r) => uneven(w, h, r, { lumps: 18, tone: 0.2, height: 9, fine: 0.14, pits: 700 }) },
  gravel: { tile: [1.2, 1.2], px: [512, 512], rough: 0.98, joint: '#5e564a', wander: 0.2, draw: (w, h, r) => fitted(w, h, r, { nx: 36, ny: 36, joint: 0.1, deep: 3, dome: 7, vary: 0.42, hue: 0.12, grain: 0.05, jitter: 0.9 }) },
  cobbles: { tile: [1.8, 1.8], px: [1024, 1024], rough: 0.86, joint: '#5c554a', wander: 0.2, moss: 0.6, gloss: 0.3, draw: (w, h, r) => fitted(w, h, r, { nx: 14, ny: 14, joint: 0.12, deep: 8, dome: 22, vary: 0.3, hue: 0.1, grain: 0.06, jitter: 0.62 }) },
  setts: { tile: [1.8, 1.8], px: [1024, 1024], rough: 0.84, joint: '#5a5348', wander: 0.2, moss: 0.5, gloss: 0.3, draw: (w, h, r) => courses(w, h, [1.8, 1.8], r, { rows: 15, lay: uneven_(r, 1.8, 0.14, 0.24), joint: 0.012, round: 0.018, rag: 0.002, deep: 7, vary: 0.26, hue: 0.09, grain: 0.06, dome: 9 }) },
  flags: { tile: [3, 3], px: [1024, 1024], rough: 0.88, joint: '#756d5f', wander: 0.18, moss: 0.5, gloss: 0.2, draw: (w, h, r) => courses(w, h, [3, 3], r, { rows: 5, lay: uneven_(r, 3, 0.5, 1.05), joint: 0.012, round: 0.012, rag: 0.0025, deep: 6, vary: 0.17, hue: 0.07, grain: 0.06 }) },
  tiles: { tile: [0.8, 0.8], px: [1024, 1024], rough: 0.2, joint: '#c9c2b4', wander: 0.05, gloss: 0.3, relief: 0.7, draw: (w, h, r) => courses(w, h, [0.8, 0.8], r, { rows: 8, lay: inches(8, 1), joint: 0.004, round: 0.004, rag: 0.0002, deep: 1.6, vary: 0.07, hue: 0.03, grain: 0.012, dome: 0.5, straight: true }) },
  metro: { tile: [0.9, 0.9], px: [1024, 1024], rough: 0.16, joint: '#b9b3a7', wander: 0.05, gloss: 0.3, relief: 0.8, draw: (w, h, r) => courses(w, h, [0.9, 0.9], r, { rows: 12, lay: inches(6, 1), joint: 0.003, round: 0.006, rag: 0.0002, deep: 2, vary: 0.05, hue: 0.02, grain: 0.01, dome: 0.8 }) },
  marble: { tile: [2.2, 2.2], px: [512, 512], rough: 0.2, wander: 0.06, gloss: 0.15, relief: 0, draw: veined },
  glazed: { tile: [0.8, 0.8], px: [256, 256], rough: 0.16, wander: 0.05, gloss: 0.3, relief: 0.6, draw: (w, h, r) => uneven(w, h, r, { lumps: 6, tone: 0.05, height: 0.5, fine: 0 }) },
  china: { tile: [0.5, 0.5], px: [128, 128], rough: 0.14, wander: 0.02, gloss: 0.2, relief: 0.3, coat: 0.6, draw: (w, h, r) => uneven(w, h, r, { lumps: 4, tone: 0.02, height: 0.15, fine: 0 }) },
  /** Cloth before a window: the same weave, with the light coming through it. */ curtain: { tile: [0.12, 0.12], px: [256, 256], rough: 0.96, wander: 0.05, double: true, draw: (w, h, r) => weave(w, h, r, { across: 40, up: 40, deep: 0.35, tone: 0.2 }) },
  linen: { tile: [0.12, 0.12], px: [256, 256], rough: 0.96, wander: 0.08, double: true, draw: (w, h, r) => weave(w, h, r, { across: 40, up: 40, deep: 0.35, tone: 0.2 }) },
  wool: { tile: [0.16, 0.16], px: [256, 256], rough: 0.98, wander: 0.12, double: true, relief: 1.2, draw: (w, h, r) => weave(w, h, r, { across: 22, up: 22, deep: 1.1, tone: 0.34 }) },
  velvet: { tile: [0.3, 0.3], px: [256, 256], rough: 0.9, wander: 0.16, double: true, sheen: 1, draw: (w, h, r) => strands(w, h, r, { across: 110, along: 60, tone: 0.12, deep: 0.1 }) },
  leather: { tile: [0.5, 0.5], px: [512, 512], rough: 0.46, wander: 0.3, gloss: 0.5, draw: hide },
  reed: { tile: [0.5, 0.5], px: [512, 512], rough: 0.9, wander: 0.1, draw: (w, h, r) => weave(w, h, r, { across: 6, up: 84, deep: 0.6, tone: 0.24, rib: true }) },
  cane: { tile: [0.09, 0.09], px: [256, 256], rough: 0.7, wander: 0.12, double: true, draw: (w, h, r) => weave(w, h, r, { across: 8, up: 8, deep: 1.4, tone: 0.5 }) },
  pile: { tile: [0.5, 0.5], px: [512, 512], rough: 1, wander: 0.1, draw: (w, h, r) => strands(w, h, r, { across: 150, along: 110, tone: 0.3, deep: 1.6 }) },
  leaf: { tile: [1, 1], px: [64, 64], rough: 0.62, wander: 0.3, double: true },
  petal: { tile: [1, 1], px: [64, 64], rough: 0.8, wander: 0.1, double: true },
  paper: { tile: [0.6, 0.6], px: [256, 256], rough: 0.95, wander: 0.06, double: true, draw: (w, h, r) => uneven(w, h, r, { lumps: 20, tone: 0.03, height: 0.08, fine: 0.02 }) },
  plain: { tile: [1, 1], px: [64, 64], rough: 0.6, wander: 0.06 },
};

const HEAD = 1.5, enc = new Uint8Array(4097); for (let i = 0; i <= 4096; i++) { const v = i / 4096; enc[i] = Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); }
/** The pictures of a skin: its tones, and the way each place of it faces. */
function pictures(kind: string, k: Kind, seed: number): { map: THREE.DataTexture; normal: THREE.DataTexture } | null {
  if (!k.draw) return null; const [w, h] = k.px, d = k.draw(w, h, seeded(seed * 7919 + [...kind].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261))), a = new Uint8Array(w * h * 4), b = new Uint8Array(w * h * 4), at = (v: number) => enc[Math.max(0, Math.min(4096, (v / HEAD) * 4096)) | 0], sx = w / k.tile[0] / 2000, sy = h / k.tile[1] / 2000;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, o = 4 * i; a[o] = at(d.r[i]); a[o + 1] = at(d.g[i]); a[o + 2] = at(d.b[i]); a[o + 3] = d.own ? Math.max(0, Math.min(255, d.own[i] * 255)) : 255; const l = d.h[y * w + (x ? x - 1 : w - 1)], r = d.h[y * w + (x + 1 === w ? 0 : x + 1)], e = d.h[(y ? y - 1 : h - 1) * w + x], t = d.h[(y + 1 === h ? 0 : y + 1) * w + x], nx = (l - r) * sx, ny = (e - t) * sy, q = 127.5 / Math.sqrt(nx * nx + ny * ny + 1); b[o] = 127.5 + nx * q; b[o + 1] = 127.5 + ny * q; b[o + 2] = 127.5 + q; b[o + 3] = 255; }
  const tex = (data: Uint8Array, color: boolean) => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(1 / k.tile[0], 1 / k.tile[1]); t.needsUpdate = true; return t; };
  return { map: tex(a, true), normal: tex(b, false) };
}

const NOISE = `
varying vec3 vPlace, vPlaceUp; uniform vec3 plJoint; uniform vec4 plAge; uniform vec2 plSeam;
float plHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float plNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(plHash(i), plHash(i + vec3(1,0,0)), f.x), mix(plHash(i + vec3(0,1,0)), plHash(i + vec3(1,1,0)), f.x), f.y), mix(mix(plHash(i + vec3(0,0,1)), plHash(i + vec3(1,0,1)), f.x), mix(plHash(i + vec3(0,1,1)), plHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
/** Tone, joints, stains and moss, drawn from where in the scene each place is. */
const STAIN = `
  vec3 plOwn = vColor.rgb;
#ifdef USE_MAP
  // Mortar is a little lighter or a little darker than the stone it holds, whatever colour that is: pale joints on dark stone are the hide of a giraffe.
  float plLs = max(0.004, dot(plOwn, vec3(0.2126, 0.7152, 0.0722))), plLj = max(0.004, dot(plJoint, vec3(0.2126, 0.7152, 0.0722))); vec3 plMortar = mix(plJoint, plOwn * plLj / plLs, 0.35) * clamp(plLj / plLs, plSeam.x, plSeam.y) * plLs / plLj;
  vec4 plTexel = texture2D(map, vMapUv); plOwn = mix(plMortar, plOwn, plTexel.a) * plTexel.rgb * ${HEAD.toFixed(1)};
#endif
  float plSlow = plNoise(vPlace * 0.55) * 0.6 + plNoise(vPlace * 1.9 + 7.0) * 0.4, plMid = plNoise(vPlace * 3.1 + 3.0) * 0.55 + plNoise(vPlace * 9.0) * 0.45, plWall = 1.0 - abs(vPlaceUp.y);
  float plRun = plNoise(vec3(vPlace.x * 5.0, vPlace.y * 0.45, vPlace.z * 5.0)) * 0.6 + plNoise(vec3(vPlace.x * 17.0, vPlace.y * 0.9, vPlace.z * 17.0)) * 0.4;
  plOwn *= 1.0 + plAge.x * (plSlow - 0.5) * 2.0;
  float plG = clamp(1.0 - vColor.a, 0.0, 1.0), plK = smoothstep(0.08, 1.0, plG * (0.55 + 1.15 * mix(plMid, plRun, plWall * 0.65)));
  plOwn = mix(plOwn, plOwn * vec3(0.36, 0.33, 0.285), plK * 0.85);
  float plMoss = plAge.y * smoothstep(0.42, 0.95, plG * 0.95 + (plMid - 0.5) * 0.9 + max(0.0, vPlaceUp.y) * 0.12) * smoothstep(0.02, 0.2, plG); plOwn = mix(plOwn, vec3(0.11, 0.125, 0.045) * (0.6 + plMid), plMoss * 0.75);
  diffuseColor.rgb *= plOwn;`;
/** Broad soft shadows with sixteen looks at the map in place of five: with five the pattern they are taken in shows as hatching on a plain wall. */
const SOFTER = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample[\s\S]*?\) \* 0\.2;/, 'shadow = 0.0; for ( int i = 0; i < 16; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 16, phi ) * radius, shadowCoord.z ) ); shadow *= 0.0625;');
/** Put into a material what every skin has: colour from the pieces, and age. */
export function aged<M extends THREE.MeshStandardMaterial>(m: M, o: { /** How dark and how light a joint may be against what it joins. */ seam?: [number, number]; joint?: string; wander?: number; moss?: number; gloss?: number }): M {
  const joint = new THREE.Color(o.joint ?? '#b0a694'), age = new THREE.Vector4(o.wander ?? 0.1, o.moss ?? 0, o.gloss ?? 0, 0); m.vertexColors = true;
  m.onBeforeCompile = s => {
    s.uniforms.plJoint = { value: joint }; s.uniforms.plAge = { value: age }; s.uniforms.plSeam = { value: new THREE.Vector2(...(o.seam ?? [0.3, 3])) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace, vPlaceUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz; vPlaceUp = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', SOFTER).replace('#include <common>', `#include <common>${NOISE}`).replace('#include <map_fragment>', '').replace('#include <color_fragment>', STAIN).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * (1.0 + plAge.z * (plMid - 0.5) * 2.0) + plK * 0.25, 0.04, 1.0);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * plAge.w;');
  };
  if (m.userData) m.userData.placeAge = age; m.customProgramCacheKey = () => 'armature-place'; return m;
}
const made = new Map<string, THREE.MeshStandardMaterial>();
/** A skin that thins out to nothing where its pieces say so (their grime is how much of it is gone): worn ground round a house, dust, a puddle's edge. */
export const fading = (kind: string): string => own(`fade-${kind}`, () => { const p = pictures(kind, KINDS[kind] ?? KINDS.ground, 1), d = p?.map.image.data as Uint8Array | undefined; if (d) for (let i = 3; i < d.length; i += 4) d[i] = 255; return new THREE.MeshStandardMaterial({ color: new THREE.Color(HEAD, HEAD, HEAD), roughness: 1, map: p?.map ?? null, normalMap: p?.normal ?? null, transparent: true, opacity: 0.89, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); });
/** The material of a skin, made once. */
export function skin(kind: string, seed: number): THREE.MeshStandardMaterial {
  const key = `${kind}|${seed}`, had = made.get(key); if (had) return had; const k = KINDS[kind] ?? KINDS.plain, p = pictures(kind, k, seed), o: THREE.MeshPhysicalMaterialParameters = { color: 0xffffff, roughness: k.rough, metalness: k.metal ?? 0, side: k.double ? THREE.DoubleSide : THREE.FrontSide, ...(p ? { map: p.map, ...(k.relief === 0 ? {} : { normalMap: p.normal, normalScale: new THREE.Vector2(k.relief ?? 1, k.relief ?? 1) }) } : {}) };
  const m = aged(k.sheen || k.coat ? new THREE.MeshPhysicalMaterial({ ...o, ...(k.sheen ? { sheen: k.sheen, sheenRoughness: 0.45, sheenColor: new THREE.Color(0.35, 0.33, 0.3) } : {}), ...(k.coat ? { clearcoat: k.coat, clearcoatRoughness: 0.12 } : {}) }) : new THREE.MeshStandardMaterial(o), k); m.userData.place = kind; if (kind === 'curtain') m.userData.placeVeil = m.userData.placeAge; made.set(key, m); return m;
}
/** A skin of a program's own (a painted sign, a rug, a picture): made once under its name. */
export function own(key: string, make: () => THREE.MeshStandardMaterial): string { if (!made.has(`own|${key}`)) made.set(`own|${key}`, make()); return `own|${key}`; }
export const skinOf = (name: string, seed: number): THREE.MeshStandardMaterial => made.get(name) ?? skin(name, seed);
/** A picture drawn on a canvas, w by h dots. */
export function drawn(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, o: { repeat?: boolean; data?: boolean } = {}): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: false })!, w, h); const t = new THREE.CanvasTexture(c); if (!o.data) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
