// What grows and lies on the ground where the eye is near enough to see it one by one: blades, flowers, fallen leaves, twigs, stones. A field is
// millions of blades and a picture has room for some ten thousand, so they go where they are seen: as thick and as fine as they are under the
// eye, fewer and broader further off, where nobody can tell, and painted on cards beyond that. They keep out of what stands there and
// out of the line of sight to it.
import * as THREE from 'three';
import { Heap, clamp, lerp, mixed, seeded, smooth, times, varied, TAU, type RGB, type V3 } from './tools.ts';
import type { Eye, Ground } from './ground.ts';
import type { Cover } from './covers.ts';
import { hueAt, leafMaterial, rockMaterial, type Air } from './shade.ts';
import { blade, card, petals, tube } from './sprigs.ts';
import { BRIGHT, groundSheet, sheetTexture, type Cell } from './sprites.ts';
import { some } from './rock.ts';

/** The place as those that fill it see it. */
export interface Site {
  ground: Ground; eye: Eye; seed: number; air: Air; covers: [Cover, Cover | null];
  /** The colours of its rock. */ stone: [RGB, RGB];
  /** Which of the two covers lies at a place, how much of a path, and how high something may stand there. */
  /** The two colours of what grows on the banks between steps, if the land has any. */ bank: [RGB, RGB] | null; /** Whether nobody asked for rocks: a few lie about then, as they do. */ plain: boolean; second(x: number, z: number): number; onPath(x: number, z: number): number; room(x: number, z: number): number;
}
type Rnd = () => number;
/** Which way the ground faces. */
export function facing(g: Ground, x: number, z: number, e = 0.3): V3 { const s = g.slope(x, z, e), l = Math.hypot(s.nx, 1, s.nz); return [s.nx / l, 1 / l, s.nz / l]; }
/** How many points of a picture a thousand high one metre is, that far away. */
export const metre = (eye: Eye, d: number): number => 550 / (eye.tan * Math.max(d, 1e-3));

/** Places over the ground as the eye sees it: `each` to a square metre where a thing of `grain` metres is more than a point of the picture, and
 * fewer, `big` times as large, where it would be less. Not more than `most` in all. */
export function strew(s: Site, o: { each: number; grain: number; to: number; from?: number; most: number; salt: number; behind?: number; put(x: number, z: number, y: number, d: number, big: number, r: Rnd): void }): number {
  const { eye, ground } = s, r = seeded(s.seed * 613 + o.salt), high = Math.max(0.05, eye.at[1] - ground.height(eye.at[0], eye.at[2])), pitch = Math.asin(clamp(eye.up, -1, 1)), turn = Math.atan2(eye.way[0], eye.way[1]), rings: { a: number; b: number; half: number; n: number; big: number }[] = []; let total = 0;
  const bigAt = (d: number) => clamp((1.5 / (o.grain * metre(eye, d))) ** 0.86, 1, 7);
  for (let a = Math.max(o.from ?? 0, 0.02 + high * 0.03); a < o.to; a *= 1.09) {
    const b = Math.min(o.to, a * 1.09), m = (a + b) / 2, d = Math.hypot(m, high), dip = Math.atan2(high, m); let half = -1; for (let i = 0; i <= 40; i++) { const az = (i / 40) * Math.PI, depth = Math.cos(dip) * Math.cos(az) * Math.cos(pitch) - Math.sin(dip) * Math.sin(pitch), side = Math.cos(dip) * Math.sin(az), up = -Math.sin(dip) * Math.cos(pitch) - Math.cos(dip) * Math.cos(az) * Math.sin(pitch); if (depth > 0 && side < eye.wide * 1.04 * depth + 0.1 * high && Math.abs(up) < eye.tan * 1.12 * depth + 0.16 * high) half = az; else if (half >= 0) break; }
    const big = bigAt(d), each = o.each / (big * big); if (half >= 0) { const n = each * Math.max(half, 0.02) * (b * b - a * a); rings.push({ a, b, half: Math.max(half, 0.02), n, big }); total += n; } if (o.behind && m < 14) { const n = each * o.behind * (Math.PI - Math.max(0, half)) * (b * b - a * a); rings.push({ a, b, half: -Math.max(0, half) - 1e-6, n, big: big * 1.3 }); total += n; }
  }
  const thin = Math.min(1, o.most / Math.max(1, total)), grown = thin < 1 ? thin ** -0.4 : 1; let put = 0;
  for (const q of rings) { const n = q.n * thin, k = Math.floor(n) + (r() < n % 1 ? 1 : 0); for (let i = 0; i < k; i++) { const u = (i + r()) / k, az = q.half >= 0 ? (u * 2 - 1) * q.half : -q.half + u * (TAU + 2 * q.half), d = Math.sqrt(lerp(q.a * q.a, q.b * q.b, r())), x = eye.at[0] + Math.sin(turn + az) * d, z = eye.at[2] + Math.cos(turn + az) * d; o.put(x, z, ground.height(x, z), Math.hypot(d, high), q.big * grown, r); put++; } }
  return put;
}

/** Everything that lies and grows on the covers, as meshes under names of their own. */
export function bed(s: Site, budget: number): { name: string; geometry: THREE.BufferGeometry; material: THREE.Material; casts?: boolean }[] {
  const { eye, ground, covers } = s, blades = new Heap(), cards = new Heap(), stones = new Heap(), sheet = groundSheet(s.seed), water = ground.water, out: ReturnType<typeof bed> = [];
  /** How much of a cover is at a place: none on the path, under water, where it is too steep, or where the other lies. */
  const share = (i: number, x: number, z: number, y: number): number => { const two = covers[1] ? s.second(x, z) : 0, own = i ? two : 1 - two; if (own < 0.12) return 0; const p = s.onPath(x, z); if (p > 0.55) return 0; if (water && y < (water.kind === 'flood' ? ground.floodAt(x, z) + 0.02 : water.level + (water.kind === 'sea' ? 0.55 : 0.05))) return 0; return own * (1 - p); };
  const steep = (n: V3) => n[1] < 0.8;
  covers.forEach((c, i) => {
    if (!c) return; const [t0, t1] = c.tints, k = c.kind, hue = (x: number, z: number) => hueAt(i, t0, t1, x, z), half = covers[1] ? 0.6 : 1;
    if (k === 'grass' || k === 'meadow' || k === 'lawn' || k === 'heath') grass(c, i, hue, budget * half); if (k === 'leaves') litter(c, i, budget * half * 0.5); if (k === 'needles' || k === 'earth' || k === 'mud' || k === 'moss' || k === 'leaves') twigs(i, budget * 0.07);
    if (k === 'moss') fuzz(i, hue, budget * half * 0.6); if (k === 'needles' || k === 'earth' || k === 'moss') weeds(i, k === 'earth' ? 0.5 : 1.1, budget * 0.08);
    if (k === 'gravel' || k === 'stones' || k === 'earth' || k === 'sand' || k === 'mud' || k === 'rock' || k === 'needles') pebbles(c, i, budget * half * (k === 'gravel' || k === 'stones' ? 0.8 : 0.2)); if (s.plain && (k === 'grass' || k === 'meadow' || k === 'heath' || k === 'moss' || k === 'leaves' || k === 'snow' || k === 'sand')) boulders(i, budget * 0.09); if (k === 'snow' || k === 'sand' || k === 'gravel' || k === 'stones' || k === 'rock') straws(i, k === 'snow' ? 0.5 : 0.22, budget * 0.1); if (c.flowers.length) flowers(c, i, budget * half * 0.3);
  });
  // The banks between the steps of a terraced land are grown over, however steep they are.
  if (s.bank) { const [b0, b1] = s.bank; grass({ kind: 'grass', skin: covers[0].skin, tints: s.bank, height: 0.2, amount: 0.5, flowers: [], dry: 0.15 }, 2, (x, z) => times(hueAt(0, b0, b1, x, z), 0.82), budget * 0.45, (x, z) => { const f = ground.step(x, z).f; return f > 0.83 || f < 0.09 ? 1 : 0; }); }
  const add = (name: string, h: Heap, m: () => THREE.Material, casts = false) => { if (h.triangles > 0) out.push({ name, geometry: h.geometry(), material: m(), casts }); };
  add('land-blades', blades, () => leafMaterial({ rough: 0.66, through: 0.5, soft: 0.3 }, s.air)); add('land-sprays', cards, () => { const m = leafMaterial({ map: sheetTexture(sheet.sheet), rough: 0.78, through: 0.4, soft: 0.3 }, s.air); m.color.setScalar(BRIGHT); return m; }); add('land-stones', stones, () => rockMaterial({}, s.air, s.seed), true); return out;

  function grass(c: Cover, i: number, hue: (x: number, z: number) => RGB, most: number, where?: (x: number, z: number) => number): void {
    const few = where ? 4 : 1, H = c.height, wide = clamp(0.0028 + H * 0.012, 0.003, 0.0085), each = 40 / H ** 0.62, dry = 0.05 + 0.35 * c.dry, n = ground.rough, purple: RGB = [0.24, 0.1, 0.2], heath = c.kind === 'heath', swap = 3.4 + 7 * Math.min(1, H * 2);
    // Blades near, each its own; then cards with a tuft on each. They overlap over a few metres, so that nobody sees where one becomes the other.
    const bladeTri = most * 0.6, put = (x: number, z: number, y: number, d: number, big: number, r: Rnd): void => {
      const own = where ? where(x, z) : share(i, x, z, y); if (r() > own * 1.5 - 0.2) return; const far = smooth(swap * 1.5, swap * 0.8, d); if (r() > far) return; const up = facing(ground, x, z); if (!where && steep(up)) return; const room = s.room(x, z), tuft = 0.72 + 0.5 * n.at(x / 0.55, z / 0.55) + 0.3 * n.at(x / 3.1, z / 3.1), T = Math.min(H * clamp(tuft, 0.35, 1.5), room); if (T < 0.12 * H || T < 0.004) return;
      const base = hue(x, z), m = d < swap * 0.5 ? 7 : 5, steps = d < swap * 0.42 ? 2 : 1; for (let q = 0; q < m; q++) { const a = r() * TAU, off = 0.045 * Math.sqrt(r()) * big * (0.6 + H * 2), px = x + Math.sin(a) * off, pz = z + Math.cos(a) * off, straw = r() < dry, light = 0.78 + 0.5 * r(), v = straw ? mixed(base, [0.55, 0.42, 0.18], 0.75) : varied(base, light, 0.26 * (r() - 0.42)), long = T * (0.55 + 0.6 * r()); blade(blades, px, y - 0.006, pz, a + (r() - 0.5) * 1.6, long, wide * (0.7 + 0.6 * r()) * big, 0.08 + 0.42 * r() * r(), 0.3 + 1.5 * r() * (0.5 + 0.5 * H / 0.3 > 1 ? 1 : 0.8), steps, times(v, 0.34), times(v, 1.32), up); }
      if (heath && r() < 0.75) for (let q = 0; q < 3; q++) { const a = r() * TAU, e = r() < 0.5 ? sheet.mats[1] : sheet.tufts[0], v = r() < 0.6 ? purple : base; card(cards, [x + Math.cos(a) * 0.05, y - 0.01, z + Math.sin(a) * 0.05], [Math.sin(a) * 0.35, 0.94, Math.cos(a) * 0.35], [Math.cos(a), 0, -Math.sin(a)], T * (1 + 0.6 * r()), T * (0.9 + 0.5 * r()), e, up, times(v, 0.8), times(v, 1.4)); }
    };
    strew(s, { each, grain: wide, to: swap * 1.6, most: (few * bladeTri) / 24, salt: 11 + i, behind: 0.12, put });
    if (H > 0.03) strew(s, { each: 2.1 / H ** 2 / (1 + 6 * Math.max(0, 0.12 - H)), grain: H * 0.12, from: Math.min(1.6, H * 6), to: 70 + 160 * H, most: (few * most * 0.4) / 2, salt: 21 + i, behind: 0.1, put: (x, z, y, d, big, r) => {
      const own = where ? where(x, z) : share(i, x, z, y); if (r() > own * 1.4 - 0.15) return; const up = facing(ground, x, z, where ? 0.25 : 0.8); if (!where && steep(up)) return; const room = s.room(x, z), T = Math.min(H * clamp(0.72 + 0.5 * n.at(x / 0.55, z / 0.55) + 0.3 * n.at(x / 3.1, z / 3.1), 0.4, 1.4) * (0.75 + 0.5 * r()) * (1 + 0.12 * (big - 1)), room * 1.05); if (T < 0.16 * H) return;
      const a = Math.atan2(eye.at[0] - x, eye.at[2] - z) + (r() - 0.5) * 2.2, straw = r() < dry * 1.4, v = straw ? mixed(hue(x, z), [0.55, 0.42, 0.18], 0.55) : varied(hue(x, z), 0.82 + 0.36 * r(), 0.24 * (r() - 0.45)), far = smooth(4, 26, d); card(cards, [x, y - 0.06 * T, z], [Math.sin(a) * -0.16 * r(), 0.985, Math.cos(a) * -0.16 * r()], [Math.cos(a), 0, -Math.sin(a)], T * 1.1, T * (1.0 + 0.6 * r()) * Math.min(3, big), sheet.tufts[r() < 0.5 ? 0 : 1], up, times(v, lerp(0.62, 0.95, far)), times(v, lerp(1.12, 1.02, far))); } });
    // Grass that has gone to seed stands over the rest.
    if (c.kind !== 'lawn' && H > 0.1 && !where) strew(s, { each: 1.6 * (0.3 + c.amount) / H ** 0.4, grain: 0.012, to: 24, most: most * 0.02, salt: 31 + i, put: (x, z, y, _d, big, r) => { const own = share(i, x, z, y); if (r() > own || n.at(x / 1.7, z / 1.7 + 4) < 0.08) return; const T = Math.min(H * (1.05 + 0.5 * r()), s.room(x, z)); if (T < H * 0.6) return; const a = Math.atan2(eye.at[0] - x, eye.at[2] - z) + (r() - 0.5) * 1.4, up = facing(ground, x, z), l = 0.2 * (r() - 0.5), straw: RGB = mixed(hue(x, z), [0.42, 0.33, 0.16], 0.6); card(cards, [x, y - 0.01, z], [l, 0.98, 0.2 * (r() - 0.5)], [Math.cos(a), 0, -Math.sin(a)], T, T * 0.15 * Math.min(1.7, big), sheet.seeds[r() < 0.5 ? 0 : 1], up, times(straw, 0.7), times(straw, 1.1)); } });
  }
  function flowers(c: Cover, i: number, most: number): void {
    const H = Math.max(0.05, c.height), n = ground.rough; c.flowers.forEach((col, q) => {
      const form = (q * 2 + s.seed) % 3, big0 = [0.018, 0.017, 0.019][form], eyeC: RGB = [0.62, 0.36, 0.03]; strew(s, { each: (110 * c.amount) / c.flowers.length, grain: 0.02, to: 60, most: most / c.flowers.length / 12, salt: 41 + i * 7 + q, put: (x, z, y, d, big, r) => {
        const own = share(i, x, z, y), v = n.at(x / 1.9 + q * 13, z / 1.9) + 0.45 * n.at(x / 0.5 + q * 5, z / 0.5); if (r() > own || v < 0.14 + 0.2 * r()) return; const T = Math.min(H * (0.72 + 0.55 * r()), s.room(x, z)); if (T < H * 0.3) return; const up = facing(ground, x, z), a = r() * TAU, lean = 0.05 + 0.16 * r(), px = x + Math.sin(a) * lean * T, pz = z + Math.cos(a) * lean * T, R = big0 * (0.75 + 0.5 * r()) * Math.min(2.2, big), green: RGB = [0.09, 0.14, 0.035], g = varied(col, 0.86 + 0.26 * r(), 0), way: V3 = [Math.sin(a) * 0.5 + 0.3 * (eye.at[0] - x) / d, 1, Math.cos(a) * 0.5 + 0.3 * (eye.at[2] - z) / d];
        blade(blades, x, y, z, a, T * 1.01, 0.0026 * Math.min(3, big), lean * 0.4, lean, 1, times(green, 0.5), green, up, 0.5); if (d < 5.5) { if (form === 2) for (let k = 0; k < 7; k++) { const t = k * 2.4, e = R * 0.62 * Math.sqrt(k / 7); petals(blades, [px + Math.cos(t) * e, y + T + 0.15 * R * (1 - k / 7), pz + Math.sin(t) * e], [way[0] * 0.5, 1, way[2] * 0.5], R * 0.42, 5, 0.85, 0.8, g, eyeC, 0, { steps: 1 }); } else petals(blades, [px, y + T, pz], way, R, form ? 5 : 12, form ? 1.0 : 0.34, form ? 0.66 : 0.9, g, eyeC, form ? 0.24 : 0.36, { steps: form ? 3 : 1, shape: form ? 'round' : 'oval' }); return; }
        const l = Math.hypot(...way), w = way.map(v2 => v2 / l) as V3, sx: V3 = [w[1], -w[0], 0], m = Math.hypot(...sx) || 1, S = sx.map(v2 => v2 / m) as V3, F: V3 = [S[1] * w[2] - S[2] * w[1], S[2] * w[0] - S[0] * w[2], S[0] * w[1] - S[1] * w[0]]; card(cards, [px - F[0] * R, y + T - F[1] * R, pz - F[2] * R], F, S, 2 * R, 2 * R, sheet.heads[[0, 1, 2][form]], up, times(g, 0.8), times(g, 0.8));
      } }); });
  }
  function litter(c: Cover, i: number, most: number): void {
    const tones: RGB[] = [c.tints[0], c.tints[1], [c.tints[0][0] * 1.5, c.tints[0][1] * 1.45, c.tints[0][2] * 1.1], [c.tints[0][0] * 1.15, c.tints[0][1] * 0.62, c.tints[0][2] * 0.6], [c.tints[1][0] * 0.6, c.tints[1][1] * 0.6, c.tints[1][2] * 0.7]];
    strew(s, { each: 150 * (0.3 + c.amount), grain: 0.028, to: 34, most: most / 4, salt: 51 + i, behind: 0.15, put: (x, z, y, _d, big, r) => { if (r() > share(i, x, z, y)) return; const up = facing(ground, x, z), L = 0.052 * (0.7 + 0.8 * r()) * Math.min(_d < 7 ? 1.35 : 3, big); if (s.room(x, z) < L * 0.35) return; const a = r() * TAU, tilt = 0.85 * (r() - 0.35) * r(), roll = 0.9 * (r() - 0.5), W: V3 = [Math.sin(a) * Math.cos(tilt), Math.sin(tilt) + 0.02, Math.cos(a) * Math.cos(tilt)], S: V3 = [Math.cos(a) * Math.cos(roll), Math.sin(roll), -Math.sin(a) * Math.cos(roll)], v = varied(tones[Math.floor(r() * r() * tones.length)], 0.7 + 0.55 * r(), 0.16 * (r() - 0.5)), cell = sheet.leaves[Math.floor(r() * 6)]; leafCard([x, y + 0.004 + 0.018 * r(), z], W, S, L, cell, up, v, 0.35 + 0.5 * r()); } });
  }
  /** One leaf on a card in two pieces, curled along its length: its picture lies along the sheet, stalk to the left. */
  function leafCard(at: V3, W: V3, S: V3, L: number, cell: Cell, up: V3, v: RGB, curl: number): void {
    const [u0, v0, u1, v1] = cell, F: V3 = [W[1] * S[2] - W[2] * S[1], W[2] * S[0] - W[0] * S[2], W[0] * S[1] - W[1] * S[0]], f = F[1] < 0 ? -1 : 1, p: number[] = []; for (const t of [0, 0.5, 1]) { const e = curl * L * (t - 0.5) ** 2 * 1.6 * f, k = 0.86 + 0.28 * t; for (const q of [-0.5, 0.5]) p.push(cards.at(at[0] + W[0] * L * (t - 0.5) + S[0] * L * q + F[0] * e, at[1] + W[1] * L * (t - 0.5) + S[1] * L * q + F[1] * e, at[2] + W[2] * L * (t - 0.5) + S[2] * L * q + F[2] * e, F[0] * f * 0.6 + up[0] * 0.4, Math.abs(F[1]) * 0.6 + up[1] * 0.4, F[2] * f * 0.6 + up[2] * 0.4, lerp(u0, u1, t), q < 0 ? v0 : v1, v[0] * k, v[1] * k, v[2] * k)); } cards.quad(p[0], p[1], p[3], p[2]); cards.quad(p[2], p[3], p[5], p[4]);
  }
  function twigs(i: number, most: number): void {
    strew(s, { each: 1.7, grain: 0.012, to: 15, most: most / 34, salt: 61 + i, put: (x, z, y, _d, big, r) => { if (r() > share(i, x, z, y) || s.room(x, z) < 0.012) return; const a = r() * TAU, L = 0.08 + 0.3 * r() * r(), w = (0.0022 + 0.0045 * r()) * Math.min(2, big), c: RGB = times([0.17, 0.12, 0.08], 0.7 + 0.8 * r()), p: V3[] = [], b = (r() - 0.5) * 0.7, n = 4; let way = a, px = x, pz = z; for (let q = 0; q <= n; q++) { p.push([px, Math.max(ground.height(px, pz), y - 0.01) + w * 0.8 + 0.012 * r(), pz]); way += b * 0.4 + (r() - 0.5) * 0.3; px += (Math.sin(way) * L) / n; pz += (Math.cos(way) * L) / n; } tube(blades, p, [w, w * 0.95, w * 0.8, w * 0.62, w * 0.35], 4, (_t, q) => times(c, 0.7 + 0.3 * Math.sin(q))); if (r() < 0.6) { const e = p[2], a2 = way + (r() < 0.5 ? 0.8 : -0.8), l = L * 0.35; tube(blades, [e, [e[0] + Math.sin(a2) * l * 0.5, e[1] + 0.006, e[2] + Math.cos(a2) * l * 0.5], [e[0] + Math.sin(a2) * l, e[1] + 0.012 * r(), e[2] + Math.cos(a2) * l]], [w * 0.6, w * 0.5, w * 0.25], 3, () => c); } } });
  }
  function fuzz(i: number, hue: (x: number, z: number) => RGB, most: number): void {
    strew(s, { each: 900, grain: 0.0022, to: 9, most: most / 18, salt: 71 + i, behind: 0.05, put: (x, z, y, _d, big, r) => { if (r() > share(i, x, z, y)) return; const T = Math.min(0.017 * (0.6 + 0.8 * r()) * Math.min(2.4, big), s.room(x, z)); if (T < 0.004) return; const up = facing(ground, x, z, 0.12), b = hue(x, z); for (let q = 0; q < 6; q++) { const a = r() * TAU, v = varied(b, 0.85 + 0.65 * r(), 0.24 * (r() - 0.4)), o = 0.016 * Math.sqrt(r()) * big; blade(blades, x + Math.sin(a) * o, y - 0.002, z + Math.cos(a) * o, a, T * (0.6 + 0.7 * r()), 0.0022 * big, 0.25 * r(), 0.5 * r(), 1, times(v, 0.5), times(v, 1.5), up, 0.7); } } });
    // Here and there something stands up out of it on a thread.
    strew(s, { each: 5, grain: 0.004, to: 5, most: most * 0.01, salt: 73 + i, put: (x, z, y, _d, big, r) => { if (r() > share(i, x, z, y) || ground.rough.at(x / 0.7, z / 0.7) < 0.1) return; const T = Math.min(0.03 + 0.03 * r(), s.room(x, z)); if (T < 0.02) return; const up = facing(ground, x, z), a = r() * TAU; blade(blades, x, y, z, a, T, 0.0012 * big, 0.1, 0.5, 2, [0.16, 0.06, 0.03], [0.3, 0.14, 0.05], up, 0.4); } });
  }
  /** Low plants that come up of themselves: mats of small leaves lying close, a few blades. */
  function weeds(i: number, each: number, most: number): void {
    strew(s, { each, grain: 0.05, to: 26, most: most / 6, salt: 81 + i, put: (x, z, y, _d, big, r) => { if (r() > share(i, x, z, y) || ground.rough.at(x / 2.3, z / 2.3 + 9) < -0.05) return; const R = (0.06 + 0.1 * r()) * Math.min(2, big), up = facing(ground, x, z); if (s.room(x, z) < R * 0.6) return; const m = Math.floor(r() * 3), g: RGB = varied([0.105, 0.155, 0.045], 0.7 + 0.5 * r(), 0.2 * (r() - 0.5)), a = r() * TAU; for (let q = 0; q < 3; q++) { const t = a + q * 2.1, tip = 0.22 + 0.3 * r(), W: V3 = [Math.sin(t) * Math.cos(tip), Math.sin(tip), Math.cos(t) * Math.cos(tip)], S: V3 = [Math.cos(t), 0, -Math.sin(t)]; card(cards, [x - W[0] * R * 0.7, y + 0.004 + q * 0.008, z - W[2] * R * 0.7], W, S, R * 1.7, R * 1.7, sheet.mats[(m + (q ? 0 : 1)) % 3], up, times(g, 0.8 + 0.12 * q), times(g, 0.95 + 0.16 * q)); } } });
  }
  function straws(i: number, each: number, most: number): void {
    strew(s, { each, grain: 0.02, to: 40, most: most / 30, salt: 91 + i, put: (x, z, y, d, big, r) => { if (r() > share(i, x, z, y) || ground.rough.at(x / 3.3 + 3, z / 3.3) < 0.06) return; const T = Math.min(0.16 + 0.2 * r(), s.room(x, z)); if (T < 0.06) return; const up = facing(ground, x, z), c: RGB = [0.43, 0.33, 0.16]; if (d < 9) for (let q = 0; q < 13; q++) { const a = r() * TAU, v = varied(c, 0.7 + 0.6 * r(), 0.14 * (r() - 0.5)), o = 0.03 * r(); blade(blades, x + Math.sin(a) * o, y - 0.01, z + Math.cos(a) * o, a, T * (0.5 + 0.7 * r()), 0.0034 * big, 0.1 + 0.4 * r(), 0.3 + 0.9 * r(), 2, times(v, 0.55), times(v, 1.1), up, 0.45); } else { const a = Math.atan2(eye.at[0] - x, eye.at[2] - z); card(cards, [x, y - 0.17 * T, z], [0, 1, 0], [Math.cos(a), 0, -Math.sin(a)], T * 1.1, T * 1.35, sheet.tufts[r() < 0.5 ? 0 : 1], up, times(c, 0.9), times(c, 1.15)); } } });
  }
  /** Here and there one that has always lain there, and what broke off it. */
  function boulders(i: number, most: number): void {
    const form = { sharp: 0.4, tall: 0.66, deep: 0.84, beds: 0.4, rough: 1 }, tone = s.stone, near = some(5, s.seed + i + 9, 3, form, tone), far = some(5, s.seed + i + 11, 1, form, tone); strew(s, { each: 0.0045, grain: 0.3, to: 170, from: 5, most: most / 150, salt: 131 + i, put: (x, z, y, d, _big, r) => { if (r() > share(i, x, z, y) || ground.rough.at(x / 21 + 5, z / 21) < 0.05) return; const S = 0.22 + 0.9 * r() ** 2.4; if (s.room(x, z) < S) return; const l = d < 16 ? near : far; stones.put(l[Math.floor(r() * l.length)], x, y + S * 0.12, z, r() * TAU, S, varied([1, 1, 1], 0.8 + 0.4 * r(), 0.1 * (r() - 0.5)), S * (0.8 + 0.4 * r()), { x: 0.2 * (r() - 0.5), z: 0.2 * (r() - 0.5) }, clamp(1.7 / S ** 0.75, 0.6, 5)); } });
  }
  function pebbles(c: Cover, i: number, most: number): void {
    const loose = c.kind === 'gravel' || c.kind === 'stones', tone: [RGB, RGB] = loose || c.kind === 'rock' ? c.tints : [[0.28, 0.26, 0.23], [0.2, 0.17, 0.14]], form = { sharp: c.kind === 'gravel' || c.kind === 'sand' ? 0.15 : 0.5, tall: 0.62, deep: 0.84, beds: 0.3, rough: 1 }, near = some(7, s.seed + i, 1, form, tone), far = some(5, s.seed + i + 3, 0, form, tone);
    for (const [size, each, share0] of loose ? [[0.032, c.kind === 'gravel' ? 90 : 34, 0.5], [0.075, c.kind === 'gravel' ? 7 : 9, 0.3], [0.17, c.kind === 'gravel' ? 0.35 : 1.3, 0.2]] : [[0.018, 9, 0.5], [0.045, 1.6, 0.3], [0.11, 0.14, 0.2]]) strew(s, { each, grain: size * 0.6, to: size * 330, most: (most * share0) / 44, salt: 101 + i * 5 + Math.round(size * 1000), put: (x, z, y, d, big, r) => { if (r() > share(i, x, z, y) * 1.2) return; const S = size * (0.6 + 0.9 * r() ** 1.6) * Math.min(2, big); if (s.room(x, z) < S * 0.6) return; const l = d * 0.006 < S ? near : far, h = l[Math.floor(r() * l.length)], v = varied([1, 1, 1], 0.72 + 0.6 * r(), 0.12 * (r() - 0.5)); stones.put(h, x, y + S * 0.12, z, r() * TAU, S, v, S * (0.7 + 0.5 * r()), { x: 0.3 * (r() - 0.5), z: 0.3 * (r() - 0.5) }); } });
  }
}
