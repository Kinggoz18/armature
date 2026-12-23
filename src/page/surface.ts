// Surfaces: materials that carry a painted pattern and its relief, sized in metres (mat.surface).
//
// A flat colour is the first thing that makes a model read as a toy: real walls, roofs and ground show their
// make-up (courses of tile, joints, grain, grit) and catch light on it. Each kind here draws a tileable colour
// map and a height map (used as the bump) on a canvas, from the run's seed, and part() gives the geometry UVs
// in metres so the pattern is the same size on every part whatever its shape.
import * as THREE from 'three';
import { mended, nearest } from './mend.ts';
import { num, options } from './geo/check.ts';

type Ctx = CanvasRenderingContext2D;
type Rnd = () => number;
interface Kind {
  /** Default colour, the size of one tile of the texture in metres, roughness, and how deep the relief reads. */
  color: number; tile: number; roughness: number; relief: number;
  /** Draws variation over the base colour (c) and the height in greys (h); both are s pixels square and must tile. */
  draw(c: Ctx, h: Ctx, s: number, rnd: Rnd): void;
}
const SIZE = 512;
const lcg = (seed: number): Rnd => { let x = (seed * 2654435761) >>> 0 || 1; return () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296; };
const grey = (v: number, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
/** Shade over the base colour: darker for v < 0, lighter for v > 0. */
const shade = (v: number) => (v < 0 ? `rgba(0,0,0,${Math.min(1, -v)})` : `rgba(255,255,255,${Math.min(1, v)})`);
/** A rectangle drawn wherever it wraps round the edges, so the texture tiles. */
function wrapRect(g: Ctx, s: number, x: number, y: number, w: number, h: number): void { for (const dx of [0, -s]) for (const dy of [0, -s]) g.fillRect(x + dx, y + dy, w, h); }
function wrapBlob(g: Ctx, s: number, x: number, y: number, rx: number, ry: number): void { for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) { if (x + dx + rx < 0 || x + dx - rx > s || y + dy + ry < 0 || y + dy - ry > s) continue; g.beginPath(); g.ellipse(x + dx, y + dy, rx, ry, 0, 0, Math.PI * 2); g.fill(); } }
/** Tileable value noise, several octaves, written over both canvases: `tone` scales the colour variation, `height` the relief. */
function grain(c: Ctx, h: Ctx, s: number, rnd: Rnd, cells: number, octaves: number, tone: number, height: number): void {
  const field = new Float32Array(s * s); let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++, amp /= 2) {
    const n = cells << o, lat = new Float32Array(n * n); for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    for (let y = 0; y < s; y++) { const fy = (y / s) * n, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ya = (y0 % n) * n, yb = ((y0 + 1) % n) * n;
      for (let x = 0; x < s; x++) { const fx = (x / s) * n, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % n, xb = (x0 + 1) % n;
        field[y * s + x] += amp * ((lat[ya + xa] * (1 - sx) + lat[ya + xb] * sx) * (1 - sy) + (lat[yb + xa] * (1 - sx) + lat[yb + xb] * sx) * sy); } }
    total += amp;
  }
  // Colour: a layer of shade (black or white, as strong as the noise) laid over what is there. Height: added to the greys.
  const layer = document.createElement('canvas'); layer.width = layer.height = s;
  const lg = layer.getContext('2d')!, li = lg.createImageData(s, s), hi = h.getImageData(0, 0, s, s);
  for (let i = 0; i < field.length; i++) { const v = field[i] / total - 0.5, w = v > 0 ? 255 : 0;
    li.data[4 * i] = li.data[4 * i + 1] = li.data[4 * i + 2] = w; li.data[4 * i + 3] = Math.min(255, Math.abs(v) * tone * 255);
    for (let k = 0; k < 3; k++) hi.data[4 * i + k] = Math.max(0, Math.min(255, hi.data[4 * i + k] + v * height * 255)); }
  lg.putImageData(li, 0, 0); c.drawImage(layer, 0, 0); h.putImageData(hi, 0, 0);
}
/** A grid of units (tiles, bricks, planks): each gets its own tone, a joint round it, and stands proud of the joint. */
function courses(c: Ctx, h: Ctx, s: number, rnd: Rnd, o: { cols: number; rows: number; stagger: number; joint: number; vary: number; lap?: boolean }): void {
  const w = s / o.cols, hh = s / o.rows;
  h.fillStyle = grey(60); h.fillRect(0, 0, s, s); c.fillStyle = shade(-0.38); c.fillRect(0, 0, s, s);
  for (let r = 0; r < o.rows; r++) for (let k = 0; k < o.cols; k++) {
    const x = k * w + ((r * o.stagger) % 1) * w, y = r * hh, j = o.joint;
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; wrapRect(c, s, x + j, y + j, w - 2 * j, hh - 2 * j); c.globalCompositeOperation = 'source-over';
    c.fillStyle = shade((rnd() - 0.5) * 2 * o.vary); wrapRect(c, s, x + j, y + j, w - 2 * j, hh - 2 * j);
    if (o.lap) {
      // Lapped courses: each unit rises towards its lower edge, where it overlaps the one below, and throws a line of shade there.
      for (let i = 0; i < 6; i++) { h.fillStyle = grey(110 + i * 24); wrapRect(h, s, x + j, y + j + ((hh - 2 * j) * i) / 6, w - 2 * j, (hh - 2 * j) / 6 + 1); }
      c.fillStyle = shade(-0.22); wrapRect(c, s, x + j, y + hh - j - Math.max(2, hh * 0.12), w - 2 * j, Math.max(2, hh * 0.12));
    } else { h.fillStyle = grey(170 + rnd() * 50); wrapRect(h, s, x + j, y + j, w - 2 * j, hh - 2 * j); }
  }
}
/** Irregular stones fitted together: each point belongs to its nearest seed, with a joint where two are as near. (Drawn as
 * overlapping ovals before, which read as a cartoon at any distance.)  */
function stones(c: Ctx, h: Ctx, s: number, rnd: Rnd, count: number, size: [number, number], vary: number): void {
  const n = Math.max(3, Math.round(Math.sqrt(count) * 0.8)), cell = s / n, px = new Float32Array(n * n), py = new Float32Array(n * n), tone = new Float32Array(n * n), lift = new Float32Array(n * n), warm = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; px[k] = (i + 0.5 + (rnd() - 0.5) * 0.86) * cell; py[k] = (j + 0.5 + (rnd() - 0.5) * 0.86) * cell; tone[k] = (rnd() - 0.5) * 2 * vary; lift[k] = rnd(); warm[k] = rnd(); }
  const ci = c.createImageData(s, s), hi = h.createImageData(s, s), joint = Math.max(1.2, Math.min(size[0], cell) * 0.09);
  // The joints wander a little, so no edge is ruler straight.
  const w = 16, wob = new Float32Array(w * w * 2); for (let i = 0; i < wob.length; i++) wob[i] = (rnd() - 0.5) * cell * 0.34;
  const wave = (x: number, y: number, o: number) => { const fx = (x / s) * w, fy = (y / s) * w, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), at = (a: number, b: number) => wob[2 * ((b % w) * w + (a % w)) + o]; return (at(i, j) * (1 - su) + at(i + 1, j) * su) * (1 - sv) + (at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su) * sv; };
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const X = x + wave(x, y, 0), Y = y + wave(x, y, 1), gi = Math.floor(X / cell), gj = Math.floor(Y / cell); let d1 = 1e9, d2 = 1e9, best = 0;
    for (let b = gj - 2; b <= gj + 2; b++) for (let a = gi - 2; a <= gi + 2; a++) { const ia = ((a % n) + n) % n, jb = ((b % n) + n) % n, k = jb * n + ia, dx = X - px[k] - (a - ia) * cell, dy = Y - py[k] - (b - jb) * cell, d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; best = k; } else if (d < d2) d2 = d; }
    const e = (d2 - d1) / 2, open = Math.min(1, Math.max(0, (e - joint * 0.5) / joint)), dome = Math.min(1, e / (cell * 0.22)), o = 4 * (y * s + x), t = tone[best] * open - 0.34 * (1 - open) - 0.10 * (1 - dome) * open;
    ci.data[o] = t > 0 ? 255 : warm[best] * 26; ci.data[o + 1] = t > 0 ? 250 : warm[best] * 14; ci.data[o + 2] = t > 0 ? 238 : 4; ci.data[o + 3] = Math.min(255, Math.abs(t) * 255);
    const g = 50 + open * (70 + 60 * Math.sqrt(dome) + 40 * lift[best]); hi.data[o] = hi.data[o + 1] = hi.data[o + 2] = g; hi.data[o + 3] = 255;
  }
  c.putImageData(ci, 0, 0); h.putImageData(hi, 0, 0);
}
const KINDS: Record<string, Kind> = {
  'roof-tiles': { color: 0xb5583a, tile: 1.6, roughness: 0.8, relief: 1, draw: (c, h, s, r) => { courses(c, h, s, r, { cols: 8, rows: 8, stagger: 0.5, joint: 1.5, vary: 0.16, lap: true }); grain(c, h, s, r, 8, 3, 0.25, 0.04); } },
  shingles: { color: 0x6f6a62, tile: 1.2, roughness: 0.9, relief: 0.8, draw: (c, h, s, r) => { courses(c, h, s, r, { cols: 6, rows: 10, stagger: 0.37, joint: 1, vary: 0.2, lap: true }); grain(c, h, s, r, 16, 3, 0.3, 0.05); } },
  brick: { color: 0xa5523a, tile: 1.3, roughness: 0.9, relief: 0.7, draw: (c, h, s, r) => { courses(c, h, s, r, { cols: 6, rows: 16, stagger: 0.5, joint: 2.5, vary: 0.2 }); grain(c, h, s, r, 24, 3, 0.25, 0.06); } },
  blocks: { color: 0xa9a399, tile: 2.4, roughness: 0.92, relief: 0.8, draw: (c, h, s, r) => { courses(c, h, s, r, { cols: 4, rows: 6, stagger: 0.5, joint: 3, vary: 0.14 }); grain(c, h, s, r, 12, 4, 0.3, 0.1); } },
  planks: { color: 0x8a5a36, tile: 1.6, roughness: 0.75, relief: 0.5, draw: (c, h, s, r) => { courses(c, h, s, r, { cols: 8, rows: 1, stagger: 0, joint: 1.5, vary: 0.16 }); for (let i = 0; i < 260; i++) { const x = r() * s, w = 1 + r() * 2; c.fillStyle = shade(-0.05 - r() * 0.16); wrapRect(c, s, x, r() * s, w, s * (0.2 + r() * 0.6)); } grain(c, h, s, r, 6, 3, 0.2, 0.04); } },
  paving: { color: 0xb3a892, tile: 2.6, roughness: 0.9, relief: 0.8, draw: (c, h, s, r) => { stones(c, h, s, r, 150, [26, 52], 0.18); grain(c, h, s, r, 16, 3, 0.25, 0.06); } },
  cobbles: { color: 0x8d877c, tile: 1.4, roughness: 0.88, relief: 1, draw: (c, h, s, r) => { stones(c, h, s, r, 320, [14, 24], 0.22); grain(c, h, s, r, 24, 2, 0.2, 0.05); } },
  'stone-wall': { color: 0x9a948a, tile: 2.2, roughness: 0.95, relief: 1, draw: (c, h, s, r) => { stones(c, h, s, r, 110, [30, 64], 0.24); grain(c, h, s, r, 12, 4, 0.3, 0.1); } },
  plaster: { color: 0xe4dccb, tile: 2.5, roughness: 0.9, relief: 0.25, draw: (c, h, s, r) => { h.fillStyle = grey(128); h.fillRect(0, 0, s, s); grain(c, h, s, r, 4, 6, 0.22, 0.5); } },
  concrete: { color: 0x9c9b95, tile: 3, roughness: 0.9, relief: 0.3, draw: (c, h, s, r) => { h.fillStyle = grey(128); h.fillRect(0, 0, s, s); grain(c, h, s, r, 3, 7, 0.13, 0.2); for (let i = 0; i < 1400; i++) { c.fillStyle = shade(-0.14); h.fillStyle = grey(96); const x = r() * s, y = r() * s, d = 0.4 + r() * 0.7; wrapBlob(c, s, x, y, d, d); wrapBlob(h, s, x, y, d, d); } } },
  rock: { color: 0x8c877d, tile: 6, roughness: 0.96, relief: 1.4, draw: (c, h, s, r) => { h.fillStyle = grey(128); h.fillRect(0, 0, s, s); grain(c, h, s, r, 3, 7, 0.75, 0.9); for (let i = 0; i < 16; i++) { let x = r() * s, y = r() * s, a = r() * 6.28; const n = 20 + r() * 60; c.fillStyle = shade(-0.05 - r() * 0.07); h.fillStyle = grey(80, 0.5); for (let k = 0; k < n; k++) { a += (r() - 0.5) * 0.7; x = (x + Math.cos(a) * 2 + s) % s; y = (y + Math.sin(a) * 2 + s) % s; const w = 0.8 + 1.1 * Math.sin((k / n) * Math.PI); wrapBlob(c, s, x, y, w, w); wrapBlob(h, s, x, y, w, w); } } } },
  gravel: { color: 0xa39a8a, tile: 1.5, roughness: 0.97, relief: 0.9, draw: (c, h, s, r) => { stones(c, h, s, r, 1500, [4, 9], 0.3); } },
  sand: { color: 0xd9c49a, tile: 3, roughness: 0.98, relief: 0.35, draw: (c, h, s, r) => { h.fillStyle = grey(128); h.fillRect(0, 0, s, s); grain(c, h, s, r, 6, 6, 0.18, 0.5); } },
  earth: { color: 0x7a5c40, tile: 3, roughness: 0.98, relief: 0.6, draw: (c, h, s, r) => { h.fillStyle = grey(128); h.fillRect(0, 0, s, s); grain(c, h, s, r, 14, 5, 0.42, 0.8); grain(c, h, s, r, 4, 3, 0.12, 0.1); } },
  grass: { color: 0x6c9647, tile: 4, roughness: 0.97, relief: 0.5, draw: (c, h, s, r) => { h.fillStyle = grey(128); h.fillRect(0, 0, s, s); grain(c, h, s, r, 9, 6, 0.32, 0.7); for (let i = 0; i < 9000; i++) { c.fillStyle = r() < 0.5 ? shade(-0.14) : `rgba(200,220,90,${0.1 + r() * 0.14})`; wrapRect(c, s, r() * s, r() * s, 1.5, 3 + r() * 5); } } },
  foliage: { color: 0x3f7a35, tile: 2.2, roughness: 0.92, relief: 1.2, draw: (c, h, s, r) => { h.fillStyle = grey(70); h.fillRect(0, 0, s, s); c.fillStyle = shade(-0.3); c.fillRect(0, 0, s, s); for (let i = 0; i < 1500; i++) { const x = r() * s, y = r() * s, d = 6 + r() * 12, v = r(); c.fillStyle = v < 0.5 ? shade(-0.25 * r()) : `rgba(150,210,80,${0.12 + r() * 0.25})`; wrapBlob(c, s, x, y, d, d * (0.6 + r() * 0.4)); h.fillStyle = grey(90 + v * 150, 0.8); wrapBlob(h, s, x, y, d, d * 0.8); } } },
  bark: { color: 0x6a4a32, tile: 0.9, roughness: 0.95, relief: 1.2, draw: (c, h, s, r) => { h.fillStyle = grey(150); h.fillRect(0, 0, s, s); for (let i = 0; i < 95; i++) { let x = r() * s, y = r() * s; const n = 25 + r() * 90, up = true; c.fillStyle = shade(-0.12 - r() * 0.12); h.fillStyle = grey(40 + r() * 50, 0.85); for (let k = 0; k < n; k++) { x = (x + (up ? (r() - 0.5) * 3.2 : 2.2) + s) % s; y = (y + (up ? 2.2 : (r() - 0.5) * 3.2) + s) % s; const w = 0.7 + 1.9 * Math.sin((k / n) * Math.PI); wrapBlob(c, s, x, y, w, w); wrapBlob(h, s, x, y, w, w); } } grain(c, h, s, r, 8, 4, 0.3, 0.15); } },
  thatch: { color: 0xc2a25c, tile: 1.4, roughness: 0.97, relief: 0.9, draw: (c, h, s, r) => { h.fillStyle = grey(128); h.fillRect(0, 0, s, s); for (let i = 0; i < 2600; i++) { const x = r() * s, y = r() * s, v = r(); c.fillStyle = shade((v - 0.5) * 0.5); h.fillStyle = grey(70 + v * 150); wrapRect(c, s, x, y, 1.5, 14 + r() * 26); wrapRect(h, s, x, y, 1.5, 14 + r() * 26); } } },
  metal: { color: 0x9aa0a6, tile: 1, roughness: 0.38, relief: 0.08, draw: (c, h, s, r) => { h.fillStyle = grey(128); h.fillRect(0, 0, s, s); for (let i = 0; i < 1400; i++) { const y = r() * s, v = r(); c.fillStyle = shade((v - 0.5) * 0.12); h.fillStyle = grey(100 + v * 56); wrapRect(c, s, r() * s, y, s * (0.1 + r() * 0.5), 1); wrapRect(h, s, r() * s, y, s * 0.3, 1); } } },
  // What a figure is made of. Fine patterns: a face is seen from a metre away.
  skin: { color: 0xc58e6c, tile: 0.22, roughness: 0.56, relief: 0.18, draw: (c, h, s, r) => { h.fillStyle = grey(128); h.fillRect(0, 0, s, s); grain(c, h, s, r, 5, 6, 0.14, 0.35); for (let i = 0; i < 2600; i++) { const x = r() * s, y = r() * s; c.fillStyle = r() < 0.35 ? 'rgba(150,40,30,0.07)' : shade(-0.05); h.fillStyle = grey(96, 0.6); wrapBlob(c, s, x, y, 1.2 + r() * 1.6, 1.2 + r() * 1.6); wrapBlob(h, s, x, y, 1, 1); } } },
  leather: { color: 0x3b2c22, tile: 0.16, roughness: 0.48, relief: 0.3, draw: (c, h, s, r) => { h.fillStyle = grey(128); h.fillRect(0, 0, s, s); grain(c, h, s, r, 40, 3, 0.22, 0.5); grain(c, h, s, r, 4, 3, 0.12, 0.08); for (let i = 0; i < 70; i++) { const x = r() * s, y = r() * s, l = 30 + r() * 120; c.fillStyle = shade(-0.12); h.fillStyle = grey(60, 0.7); wrapRect(c, s, x, y, l, 1.2); wrapRect(h, s, x, y, l, 1.2); } } },
  cloth: { color: 0x2c2e33, tile: 0.1, roughness: 0.95, relief: 0.45, draw: (c, h, s, r) => { courses(c, h, s, r, { cols: 32, rows: 32, stagger: 0.5, joint: 1, vary: 0.1 }); grain(c, h, s, r, 6, 4, 0.2, 0.05); } },
  hair: { color: 0x3a2a1c, tile: 0.09, roughness: 0.82, relief: 0.9, draw: (c, h, s, r) => { h.fillStyle = grey(110); h.fillRect(0, 0, s, s); for (let i = 0; i < 5200; i++) { const x = r() * s, y = r() * s, v = r(), l = 18 + r() * 44; c.fillStyle = shade((v - 0.55) * 0.55); h.fillStyle = grey(50 + v * 180); wrapRect(c, s, x, y, 1.6, l); wrapRect(h, s, x, y, 1.6, l); } } },
  water: { color: 0x3f7f9c, tile: 5, roughness: 0.12, relief: 0.5, draw: (c, h, s, r) => { h.fillStyle = grey(128); h.fillRect(0, 0, s, s); grain(c, h, s, r, 5, 5, 0.25, 0.9); } },
};
export const SURFACES = Object.keys(KINDS);
/** What the ground is made of, and what grows on it. */
const OPEN_AIR = new Set(['rock', 'grass', 'earth', 'sand', 'gravel', 'foliage', 'snow', 'cobbles', 'bark', 'moss', 'mud', 'stone', 'pebbles', 'leaves', 'straw'].filter(k => k in KINDS));
/** What a surface is also called. */
const LIKE: Record<string, string> = { boards: 'planks', logs: 'bark', straw: 'thatch', adobe: 'plaster', clay: 'plaster', setts: 'cobbles', flags: 'paving', wood: 'planks', 'wood-planks': 'planks', floorboards: 'planks', timber: 'planks', tiles: 'paving', tile: 'paving', 'floor-tiles': 'paving', flagstones: 'paving', pavement: 'paving', roof: 'roof-tiles', slate: 'shingles', stone: 'stone-wall', stones: 'stone-wall', masonry: 'stone-wall', bricks: 'brick', stucco: 'plaster', render: 'plaster', paint: 'plaster', snow: 'plaster', ice: 'plaster', cement: 'concrete', asphalt: 'gravel', tarmac: 'gravel', dirt: 'earth', soil: 'earth', mud: 'earth', ground: 'earth', moss: 'grass', lawn: 'grass', leaves: 'foliage', hedge: 'foliage', fabric: 'cloth', wool: 'cloth', linen: 'cloth', cotton: 'cloth', velvet: 'cloth', carpet: 'cloth', rug: 'cloth', fur: 'hair', feathers: 'hair', steel: 'metal', iron: 'metal', brass: 'metal', copper: 'metal', rust: 'metal', sea: 'water', flesh: 'skin', hide: 'leather', scales: 'leather', suede: 'leather', cliff: 'rock', granite: 'rock', marble: 'rock', boulder: 'rock' };

export interface SurfaceOptions { color?: THREE.ColorRepresentation; scale?: number; roughness?: number; relief?: number; seed?: number }
const textures = new Map<string, { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }>();
const hash = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return x >>> 0; };

/** mat.surface(kind, { color, scale, roughness, relief, seed }): a material with a pattern and relief sized in metres. */
export function surface(kind: string, opts: SurfaceOptions, runSeed: number, fail: (m: string) => never): THREE.MeshStandardMaterial {
  if (!KINDS[kind]) { const like = LIKE[String(kind).toLowerCase().trim().replace(/[\s_]+/g, '-')] ?? nearest(String(kind), SURFACES) ?? fail(`mat.surface: unknown kind "${String(kind).slice(0, 40)}"; use one of ${SURFACES.join(', ')}`); mended(`mat.surface: there is no kind "${String(kind).slice(0, 40)}"; "${like}" is used (the kinds are ${SURFACES.join(', ')})`); kind = like; }
  const k = KINDS[kind]; opts = options<SurfaceOptions>('mat.surface', opts ?? {}, ['color', 'scale', 'roughness', 'relief', 'seed']);
  const within = (name: string, v: unknown, lo: number, hi: number, d: number): number => (typeof v !== 'number' || !Number.isFinite(v) ? d : num('mat.surface', name, v, lo, hi));
  const scale = within('scale', opts.scale, 0.05, 50, 1), relief = within('relief', opts.relief, 0, 3, 1), roughness = within('roughness', opts.roughness, 0, 1, k.roughness), seed = Math.round(within('seed', opts.seed, 0, 2 ** 31, runSeed));
  const color = new THREE.Color(opts.color ?? k.color);
  // Nothing that lies out of doors is darker than charcoal, which gives back four hundredths of the light. A scene said to be at night was given ground of almost no
  // colour as well as almost no light, and there was nothing to see: the hour is the light's business.
  if (OPEN_AIR.has(kind)) { const l = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b; if (l < 0.04) { if (l < 1e-4) color.setRGB(0.04, 0.04, 0.04); else { color.multiplyScalar(0.04 / l); const most = Math.max(color.r, color.g, color.b); if (most > 0.3) color.lerp(new THREE.Color(0.04, 0.04, 0.04), 0.5); } } }
  const key = `${kind}|${color.getHexString()}|${seed}`;
  let t = textures.get(key);
  if (!t) {
    const make = () => { const c = document.createElement('canvas'); c.width = c.height = SIZE; return c; };
    const cc = make(), hc = make(), c = cc.getContext('2d', { willReadFrequently: true })!, h = hc.getContext('2d', { willReadFrequently: true })!;
    // The variation is drawn first on a clear canvas, then laid over the base colour: one drawing serves any colour.
    k.draw(c, h, SIZE, lcg(hash(kind) ^ seed));
    const over = make(), o = over.getContext('2d')!; o.fillStyle = `#${color.getHexString()}`; o.fillRect(0, 0, SIZE, SIZE); o.drawImage(cc, 0, 0);
    // The light flecks are laid on as white, which on a near-black base is far stronger than on any other: black leather came out mottled brown.
    const lum = 0.299 * color.clone().convertLinearToSRGB().r + 0.587 * color.clone().convertLinearToSRGB().g + 0.114 * color.clone().convertLinearToSRGB().b, keep = Math.min(1, 0.12 + 2.2 * lum);
    if (keep < 1) { const im = o.getImageData(0, 0, SIZE, SIZE), base = [16, 8, 0].map(b => (color.getHex() >> b) & 255); for (let i = 0; i < im.data.length; i += 4) for (let q = 0; q < 3; q++) { const d = im.data[i + q] - base[q]; if (d > 0) im.data[i + q] = base[q] + d * keep; } o.putImageData(im, 0, 0); }
    const tex = (canvas: HTMLCanvasElement, srgb: boolean) => { const x = new THREE.CanvasTexture(canvas); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; return x; };
    t = { map: tex(over, true), bump: tex(hc, false) }; textures.set(key, t);
  }
  const tile = k.tile * scale, map = t.map.clone(), bump = t.bump.clone();
  for (const x of [map, bump]) { x.repeat.set(1 / tile, 1 / tile); x.needsUpdate = true; }
  const m = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: k.relief * relief * 1.6, roughness, metalness: kind === 'metal' ? 1 : 0 });
  m.userData.armatureSurface = { kind, tile, opts: { ...opts }, base: color.getHex() };
  return m;
}
/** A surface laid out to the horizon: far off, a pattern a few metres wide repeats hundreds of times and shows as ripples,
 * so a grey yard looked like wet sand. With distance its colour goes over to its own average, broken up by a slow
 * unevenness, and its relief to flat, as fine ground does to the eye. */
export function farGround(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const tile = Number(m.userData.armatureSurface?.tile) || 1;
  m.onBeforeCompile = s => {
    s.uniforms.armFar = { value: new THREE.Vector2(tile * 1.2, tile * 6) };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform vec2 armFar;
float armHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float armSlow(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(armHash(i), armHash(i + vec2(1.0, 0.0)), f.x), mix(armHash(i + vec2(0.0, 1.0)), armHash(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `float armAway = smoothstep(armFar.x, armFar.y, length(vViewPosition));
#ifdef USE_MAP
  vec4 armNear = texture2D(map, vMapUv), armMean = textureLod(map, vMapUv, 12.0); vec2 armAt = vMapUv * 0.23;
  float armPatch = 0.95 + 0.1 * (0.6 * armSlow(armAt) + 0.4 * armSlow(armAt * 2.7 + 9.0));
  diffuseColor *= vec4(mix(armNear.rgb, armMean.rgb, armAway * 0.92) * armPatch, 1.0);
#endif`)
      .replace('#include <normal_fragment_maps>', 'vec3 armFlat = normal;\n#include <normal_fragment_maps>\nnormal = normalize(mix(normal, armFlat, armAway));');
  };
  m.customProgramCacheKey = () => 'armature-far-ground'; return m;
}
export const isSurface = (m: unknown): boolean => !!(m as THREE.Material | undefined)?.userData?.armatureSurface;

/** UVs in metres, so a surface's pattern is the same size on every part: round a turned shape (seam at the back,
 * ends laid flat), and by the facing side everywhere else. Returns a new geometry (each triangle has its own
 * corners, so neighbouring faces can take different sides without smearing). */
export function metricUV(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone(); out.userData = g.userData;
  const pos = out.getAttribute('position'), n = pos.count, uv = new Float32Array(n * 2);
  const op = String((g.userData?.armature as { op?: string } | undefined)?.op ?? ''), turned = /cylinder|lathe/.test(op);
  if (!out.boundingBox) out.computeBoundingBox();
  const box = out.boundingBox!, cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nor = new THREE.Vector3(), P = [a, b, c];
  for (let t = 0; t < n / 3; t++) {
    a.fromBufferAttribute(pos, 3 * t); b.fromBufferAttribute(pos, 3 * t + 1); c.fromBufferAttribute(pos, 3 * t + 2);
    nor.subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    const ax = Math.abs(nor.x), ay = Math.abs(nor.y), az = Math.abs(nor.z);
    if (turned && ay < 0.92) {
      // Round the axis: u is the distance round at this height's mean radius, v the distance along the slope.
      const ang = P.map(p => Math.atan2(p.x - cx, p.z - cz)), rad = P.reduce((s, p) => s + Math.hypot(p.x - cx, p.z - cz), 0) / 3 || 1e-6;
      const hi = Math.max(...ang); for (let k = 0; k < 3; k++) if (hi - ang[k] > Math.PI) ang[k] += 2 * Math.PI;
      const slope = Math.max(0.2, Math.sqrt(Math.max(0, 1 - nor.y * nor.y)));
      for (let k = 0; k < 3; k++) { uv[2 * (3 * t + k)] = ang[k] * rad; uv[2 * (3 * t + k) + 1] = (P[k].y - box.min.y) / slope; }
    } else for (let k = 0; k < 3; k++) {
      const p = P[k], o = 2 * (3 * t + k);
      if (ax >= ay && ax >= az) { uv[o] = p.z; uv[o + 1] = p.y; } else if (ay >= az) { uv[o] = p.x; uv[o + 1] = p.z; } else { uv[o] = p.x; uv[o + 1] = p.y; }
    }
  }
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
