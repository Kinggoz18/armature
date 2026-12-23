// Where things stand: in words as the viewer sees the place, or in metres. They keep off each other, off the path, out of the water unless they
// belong there, clear of what the program stood there itself, and out of the line from the eye to it.
import type { Kept } from './crag.ts';
import { clamp, held, lerp, named, seeded, smooth, spots, TAU, type V2 } from './tools.ts';
import type { Site } from './bed.ts';
import type { Things, Taken } from './things.ts';

export const WHERES = ['around', 'behind', 'left', 'right', 'sides', 'front', 'near', 'shore', 'water', 'path'] as const;
export type Where = (typeof WHERES)[number];
/** What every call that sets things out has in common. */
export interface PlaceSpec { at?: V2 | V2[]; along?: V2[]; where?: Where; from?: number; to?: number; count?: number; each?: number; amount?: number }
export const PLACE = ['at', 'along', 'where', 'from', 'to', 'count', 'each', 'amount'] as const;
const LIKE: Record<string, Where> = { everywhere: 'around', all: 'around', scattered: 'around', back: 'behind', far: 'behind', distant: 'behind', afar: 'behind', beyond: 'behind', background: 'behind', distance: 'behind', horizon: 'behind', both: 'sides', beside: 'sides', side: 'sides', foreground: 'front', close: 'near', subject: 'near', feet: 'near', bank: 'shore', edge: 'shore', beach: 'shore', waterside: 'shore', lake: 'water', river: 'water', pond: 'water', road: 'path', avenue: 'path', row: 'path' };
export interface Placing { spots: V2[]; line: V2[]; where: Where; from: number; to: number; count: number | null; each: number; amount: number }
/** What was said about where, put right. */
export function placing(w: string, o: PlaceSpec, d: { where: Where; from: number; to: number; each: number; most: number }): Placing {
  const line = o.along ? spots(`${w}.along`, o.along) : []; return { spots: o.at === undefined ? [] : spots(`${w}.at`, o.at), line: line.length > 1 ? line : [], where: named(`${w}.where`, o.where, WHERES, d.where, LIKE), from: held(`${w}.from`, o.from, 0, 2000, d.from), to: held(`${w}.to`, o.to, 0.3, 3000, Math.max(d.to, (o.from ?? 0) * 1.6)), count: o.count === undefined ? null : Math.round(held(`${w}.count`, o.count, 0, d.most, 20)), each: held(`${w}.each`, o.each, 0.01, 200, d.each) * Math.sqrt(0.6 / Math.max(0.06, held(`${w}.amount`, o.amount, 0, 1, 0.6))), amount: held(`${w}.amount`, o.amount, 0, 1, 0.6) };
}
export interface Stage extends Site { /** Where beds of rock stand behind a fall. */ ledges: Kept[]; things: Things; taken: Taken; /** How far what the picture is of reaches from the middle, and how high. */ clear: number; tall: number }
export interface Spot { x: number; z: number; y: number; /** How far from the eye, and whether it is seen. */ d: number; seen: boolean; r: number; k: number; /** How many it stands for, far off. */ big?: number }
/** Whether a place is before the eye, with a little to spare. */
export function inView(s: Site, x: number, z: number, spare = 0): boolean { const e = s.eye, dx = x - e.at[0], dz = z - e.at[2], f = dx * e.way[0] + dz * e.way[1], side = Math.abs(dx * e.way[1] - dz * e.way[0]); return f > -spare && side < Math.max(0, f) * e.wide * 1.05 + spare; }
/** Pictures are a little wider than high: half their width is this much of half their height. */
const SHAPE = 1.12;
/** The picture as it lies over the ground: how deep into it a place is, how far to the right in shares of half its width there, and how high up in it the ground there is seen (-1 at its lower edge). */
export function inPicture(s: Site, x: number, z: number): { deep: number; right: number; up: number } { const e = s.eye, dx = x - e.at[0], dz = z - e.at[2], deep = dx * e.way[0] + dz * e.way[1], right = -dx * e.way[1] + dz * e.way[0], dy = s.ground.height(x, z) - e.at[1], c = Math.sqrt(Math.max(1e-6, 1 - e.up * e.up)); return { deep, right: right / (Math.max(deep, 1e-3) * e.tan * SHAPE), up: (dy * c - deep * e.up) / (Math.max(1e-3, deep * c + dy * e.up) * e.tan) }; }
/** How deep in the picture what it is of stands, and how much of half its width that takes. */
export function depthOf(s: Site): { deep: number; half: number } { const v = s.ground.sight[0], e = s.eye, to = v ? v.to : [s.ground.mid[0], 0, s.ground.mid[1]], deep = (to[0] - e.at[0]) * e.way[0] + (to[2] - e.at[2]) * e.way[1]; return deep > 0.05 ? { deep, half: v ? v.half / (deep * e.tan * SHAPE) : 0 } : { deep: 3, half: 0 }; }
/** Whether a place lies in the part of the picture a word names: left is the left part of it at that depth, near its lower edge before the subject, behind all across it beyond. */
export function inBand(w: Where, q: { deep: number; right: number; up: number }, at: { deep: number; half: number }): boolean {
  const r = Math.abs(q.right), from = q.deep < at.deep * 1.6 ? clamp(at.half * 0.95, 0.33, 0.85) : 0.33; if (w === 'around' || w === 'shore' || w === 'water' || w === 'path') return true; if (q.deep < at.deep * 0.08) return false;
  return w === 'left' ? q.right > -1.12 && q.right < -from : w === 'right' ? q.right < 1.12 && q.right > from : w === 'sides' ? r > from && r < 1.12 : w === 'near' ? q.deep < at.deep * 1.04 && r < 1.1 && q.up < -0.22 && q.up > -1.25 : w === 'front' ? q.deep < at.deep && r < 1.15 : q.deep > at.deep && r < 1.15;
}
/** Places for things `r` metres across the middle (by a draw of the seed), `low` metres of nothing below their heads. What is in the picture comes first, and
 * each place has its own draw: a camera a hair's breadth elsewhere moves one of them, not all. */
export function stand(s: Stage, p: Placing, o: { salt: number; most: number; size: (r: () => number) => { r: number; low: number; tall: number }; /** How much they may stand into each other, 0 to 1. */ close: number; steep: number; wet?: 'in' | 'edge' | 'no'; /** How far they keep to where there are more of them. */ bunch: number; free?: boolean; /** How much wider one stands for its fellows at a distance from the eye. */ widen?: (d: number) => number }): Spot[] {
  const g = s.ground, base = s.seed * 389 + o.salt, own1 = seeded(base), out: Spot[] = [], e = s.eye, water = g.water, eyeY = e.at[1], add = (x: number, z: number, r: number, k: number, big = 1) => { out.push({ x, z, y: g.height(x, z), d: Math.hypot(x - e.at[0], z - e.at[2]), seen: inView(s, x, z, r), r, k, big }); };
  if (p.spots.length) { for (const [x, z] of p.spots) add(x, z, o.size(own1).r, own1()); return out; }
  const own: { x: number; z: number; r: number }[] = [], squares = new Map<number, number[]>(), cell = Math.max(p.each, 0.05), near = (x: number, z: number, r: number): boolean => { const n = Math.min(8, Math.max(2, Math.ceil((2 * r) / cell))), i = Math.floor(x / cell), j = Math.floor(z / cell); for (let a = i - n; a <= i + n; a++) for (let b = j - n; b <= j + n; b++) for (const k of squares.get((a + 5e5) * 1e6 + b + 5e5) ?? []) { const q = own[k]; if (Math.hypot(q.x - x, q.z - z) < (q.r + r) * (1 - o.close)) return true; } return false; };
  /** What may stand with its foot in the water stands on its shore when that is asked for, in it when that is, and anywhere on land besides. */
  const onEdge = (w: number): boolean => (p.where === 'water' ? w < 0.2 && w > -12 : p.where === 'shore' ? w > (g.kind === 'headland' ? -5 : -0.9) && w < 2.6 : w > -0.9);
  const fits = (x: number, z: number, q: { r: number; low: number; tall: number }): boolean => {
    const y = g.height(x, z), far = g.out(x, z), d = Math.hypot(x - e.at[0], z - e.at[2]), ground = Math.min(q.r, 0.3); if (!o.free && far < s.clear + q.r * (q.low > s.tall ? 0.25 : 0.8)) return false; if (g.slope(x, z, Math.max(0.3, q.r * 0.3)).up > o.steep || (s.walls && s.walls(x, z) > 0.42)) return false;
    // Its whole foot has ground under it: a ledge narrower than a rock holds none.
    const foot = q.low > 0 ? Math.min(q.r, 0.7) : q.r; if (foot > 0.25) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Math.abs(g.height(x + a * foot, z + b * foot) - y) > foot * Math.max(0.7, o.steep) + 0.12) return false;
    if (s.onPath(x, z) > 0.05 || (g.path && (g.path.line.near(x, z)?.d ?? 99) < g.path.half + Math.min(q.r * 0.4, 1.2))) return false; if (s.things.over(x, z, Math.min(q.r, 2)) < Infinity) return false;
    if (water?.kind === 'flood') { const under = g.floodAt(x, z) - y, f = g.kind === 'terraces' ? g.step(x, z).f : 0.5; if (o.wet === 'in' ? under < 0.03 || f < 0.12 || f > 0.8 : under > -0.03) return false; }
    else if (water) { const w = water.edge(x, z); if (o.wet === 'in' ? !(w < -0.1) : o.wet === 'edge' ? !onEdge(w) || (p.where === 'water' && y + q.tall < water.level) : (w < 0.25 && y < water.level + 0.1) || y < water.level + 0.05) return false; }
    // Not in the eye, and not between it and what it looks at.
    if (d < q.r * (q.low > eyeY - y + 0.4 ? 0.15 : 1.05) + Math.min(0.5, 0.12 * deep) + ground) return false; if (q.tall > 2.2 && d < deep * 0.45 && d < 9) { const v = inPicture(s, x, z); if (v.deep > 0 && Math.abs(v.right) < 1.25) return false; } for (const v of g.sight) { const dx = v.to[0] - v.eye[0], dz = v.to[2] - v.eye[2], l2 = dx * dx + dz * dz || 1e-6, t = ((x - v.eye[0]) * dx + (z - v.eye[2]) * dz) / l2; if (t < -0.02 || t > 1) continue; const side = Math.abs((x - v.eye[0]) * dz - (z - v.eye[2]) * dx) / Math.sqrt(l2), line = v.eye[1] + (v.to[1] - v.eye[1]) * t, wide = v.half * (0.3 + 0.8 * t) + Math.min(0.12, v.half * 0.3); if (y + q.tall < line - 0.02) continue; if (side < wide + (q.low > eyeY - y + 1 ? 0.25 : q.r * 0.85)) return false; } return !near(x, z, q.r) && s.taken.gap(x, z, q.r) > -q.r * 0.2 + 0.02;
  };
  const at = depthOf(s), deep = at.deep, want = Math.min(o.most, p.count ?? o.most), take = (x: number, z: number, r: () => number, big = 1): boolean => { const q = o.size(r), r0 = q.r; q.r = r0 * big; if (!fits(x, z, q)) return false; const k = (Math.floor(x / cell) + 5e5) * 1e6 + Math.floor(z / cell) + 5e5; (squares.get(k) ?? squares.set(k, []).get(k)!).push(own.length); own.push({ x, z, r: q.r }); add(x, z, r0, r(), big); return true; };
  // Along a line, or along the path: one after the other, not quite in step.
  if (p.line.length || (p.where === 'path' && g.path)) { const rnd = own1, line = p.line.length ? p.line : g.path!.line.points, both = p.line.length ? [0] : [-1, 1]; let run = 0; const off = p.line.length ? 0 : g.path!.half + Math.max(0.5, p.from > 3 ? 1.2 : p.from); for (let i = 0; i + 1 < line.length && own.length < want; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l; for (; run < l; run += p.each * (0.94 + 0.12 * rnd())) for (const b of both) { const j = p.each * 0.08; take(ax + ((bx - ax) * run) / l + nx * b * (off + rnd() * j) + (rnd() - 0.5) * j, az + ((bz - az) * run) / l + nz * b * (off + rnd() * j) + (rnd() - 0.5) * j, rnd); } run -= l; } return out; }
  const w = p.where, wet = w === 'shore' || w === 'water', n = g.rough, wide = Math.max(4, p.each * 7), to = p.to, side = w === 'left' || w === 'right' || w === 'sides', ex = -e.way[1], ez = e.way[0], half = e.tan * SHAPE;
  /** A place somewhere in the named part of the picture, between two depths, as likely everywhere on the ground. */
  const seenAt = (r: () => number, f0: number, f1: number): V2 => { const f = Math.sqrt(lerp(f0 * f0, f1 * f1, r())), q = side ? lerp(0.33, 1.12, r()) * (w === 'left' || (w === 'sides' && r() < 0.5) ? -1 : 1) : (r() * 2 - 1) * 1.14, a = q * f * half; return [e.at[0] + e.way[0] * f + ex * a, e.at[2] + e.way[1] * f + ez * a]; };
  const f0 = w === 'behind' ? deep : Math.max(0.1, deep * 0.08), f1 = w === 'near' ? deep * 1.04 : w === 'front' ? deep : Math.max(deep * 1.2, deep + to), area = (f1 * f1 - f0 * f0) * half * (side ? 0.8 : 1.14), tries = Math.min(o.widen ? 300_000 : 40_000, Math.max(wet ? 16_000 : 500, Math.round((area / (p.each * p.each)) * 5))), spread = p.count === null ? o.bunch * (1.05 - p.amount) : -1;
  const look = (count: number, salt: number, draw: (r: () => number) => V2, lo: number, hi: number, band: boolean, thick: boolean, until: number) => { for (let i = 0; i < count && own.length < until; i++) {
    const r = seeded(base + salt + i * 7919), [x, z] = draw(r), off = Math.hypot(x - e.at[0], z - e.at[2]), big = o.widen && p.count === null ? o.widen(off) : 1; if (big > 1 && r() * big * big > 1) continue; const far = g.out(x, z); if (wet ? water && water.kind !== 'flood' && o.wet !== 'no' && (q => (o.wet === 'in' ? q > -0.1 : !onEdge(q)))(water.edge(x, z)) : far < lo || far > hi) continue; if (band && !inBand(w, inPicture(s, x, z), at)) continue;
    // Not evenly spread: thicker here, thinner there, with open places between.
    if (thick && spread > 0) { const k = 0.5 + 0.7 * n.at(x / wide + 3, z / wide) + 0.35 * n.at(x / (wide * 0.3), z / (wide * 0.3) + 5); if (r() > smooth(spread - 0.22, spread + 0.22, k)) continue; } take(x, z, r, big);
  } };
  look(tries, 0, r => seenAt(r, f0, f1), p.from, to, true, true, want);
  // If nothing of it would be seen as far off as was said, the nearest that would be is taken.
  const least = Math.min(3, want); for (const [i, k] of [1, 1.6, 3.5, 12].entries()) { if (own.length >= least) break; look(1500, 1e6 * (i + 1), r => seenAt(r, w === 'behind' ? deep : Math.max(0.1, deep * 0.08), Math.max(f1, deep + to * k)), p.from / k, to * k, true, false, least); }
  // Beside and behind the viewer too, so that somebody who turns round finds no bare land there.
  if (!side && w !== 'near' && w !== 'front') look(Math.min(9000, Math.round((Math.PI * to * to) / (p.each * p.each) * 1.5)), 9e6, r => { const a = r() * TAU, d = Math.sqrt(r()) * to; return [g.mid[0] + Math.sin(a) * d, g.mid[1] + Math.cos(a) * d]; }, p.from, to, false, true, w === 'behind' ? 0 : want); return out;
}
