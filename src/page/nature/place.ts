// Where things stand: in words as the viewer sees the place, or in metres. They keep off each other, off the path, out of the water unless they
// belong there, clear of what the program stood there itself, and out of the line from the eye to it.
import { clamp, held, named, seeded, smooth, spots, TAU, type V2 } from './tools.ts';
import type { Site } from './bed.ts';
import type { Things, Taken } from './things.ts';

export const WHERES = ['around', 'behind', 'left', 'right', 'sides', 'front', 'near', 'shore', 'water', 'path'] as const;
export type Where = (typeof WHERES)[number];
/** What every call that sets things out has in common. */
export interface PlaceSpec { at?: V2 | V2[]; along?: V2[]; where?: Where; from?: number; to?: number; count?: number; each?: number; amount?: number }
export const PLACE = ['at', 'along', 'where', 'from', 'to', 'count', 'each', 'amount'] as const;
const LIKE: Record<string, Where> = { everywhere: 'around', all: 'around', scattered: 'around', back: 'behind', background: 'behind', distance: 'behind', horizon: 'behind', both: 'sides', beside: 'sides', side: 'sides', foreground: 'front', close: 'near', subject: 'near', feet: 'near', bank: 'shore', edge: 'shore', beach: 'shore', waterside: 'shore', lake: 'water', river: 'water', pond: 'water', road: 'path', avenue: 'path', row: 'path' };
export interface Placing { spots: V2[]; line: V2[]; where: Where; from: number; to: number; count: number | null; each: number; amount: number }
/** What was said about where, put right. */
export function placing(w: string, o: PlaceSpec, d: { where: Where; from: number; to: number; each: number; most: number }): Placing {
  const line = o.along ? spots(`${w}.along`, o.along) : []; return { spots: o.at === undefined ? [] : spots(`${w}.at`, o.at), line: line.length > 1 ? line : [], where: named(`${w}.where`, o.where, WHERES, d.where, LIKE), from: held(`${w}.from`, o.from, 0, 2000, d.from), to: held(`${w}.to`, o.to, 0.3, 3000, Math.max(d.to, (o.from ?? 0) * 1.6)), count: o.count === undefined ? null : Math.round(held(`${w}.count`, o.count, 0, d.most, 20)), each: held(`${w}.each`, o.each, 0.01, 200, d.each), amount: held(`${w}.amount`, o.amount, 0, 1, 0.6) };
}
export interface Stage extends Site { things: Things; taken: Taken; /** How far what the picture is of reaches from the middle, and how high. */ clear: number; tall: number }
export interface Spot { x: number; z: number; y: number; /** How far from the eye, and whether it is seen. */ d: number; seen: boolean; r: number; k: number }
/** Whether a place is before the eye, with a little to spare. */
export function inView(s: Site, x: number, z: number, spare = 0): boolean { const e = s.eye, dx = x - e.at[0], dz = z - e.at[2], f = dx * e.way[0] + dz * e.way[1], side = Math.abs(dx * e.way[1] - dz * e.way[0]); return f > -spare && side < Math.max(0, f) * e.wide * 1.05 + spare; }
/** Places for things `r` metres across the middle (by a draw of the seed), `low` metres of nothing below their heads. */
export function stand(s: Stage, p: Placing, o: { salt: number; most: number; size: (r: () => number) => { r: number; low: number; tall: number }; /** How much they may stand into each other, 0 to 1. */ close: number; steep: number; wet?: 'in' | 'edge' | 'no'; /** How far they keep to where there are more of them. */ bunch: number; free?: boolean }): Spot[] {
  const g = s.ground, rnd = seeded(s.seed * 389 + o.salt), out: Spot[] = [], e = s.eye, water = g.water, eyeY = e.at[1], add = (x: number, z: number, r: number, k: number) => { out.push({ x, z, y: g.height(x, z), d: Math.hypot(x - e.at[0], z - e.at[2]), seen: inView(s, x, z, r), r, k }); };
  if (p.spots.length) { for (const [x, z] of p.spots) add(x, z, o.size(rnd).r, rnd()); return out; }
  const own: { x: number; z: number; r: number }[] = [], squares = new Map<number, number[]>(), cell = Math.max(p.each, 0.05), near = (x: number, z: number, r: number): boolean => { const n = 2, i = Math.floor(x / cell), j = Math.floor(z / cell); for (let a = i - n; a <= i + n; a++) for (let b = j - n; b <= j + n; b++) for (const k of squares.get((a + 5e5) * 1e6 + b + 5e5) ?? []) { const q = own[k]; if (Math.hypot(q.x - x, q.z - z) < (q.r + r) * (1 - o.close)) return true; } return false; };
  const fits = (x: number, z: number, q: { r: number; low: number; tall: number }): boolean => {
    const y = g.height(x, z), far = Math.hypot(x, z), d = Math.hypot(x - e.at[0], z - e.at[2]), ground = Math.min(q.r, 0.3); if (!o.free && far < s.clear + q.r * (q.low > s.tall ? 0.25 : 0.8)) return false; if (g.slope(x, z, Math.max(0.3, q.r * 0.3)).up > o.steep) return false; if (s.onPath(x, z) > 0.05 || (g.path && (g.path.line.near(x, z)?.d ?? 99) < g.path.half + Math.min(q.r * 0.4, 1.2))) return false; if (s.things.over(x, z, Math.min(q.r, 2)) < Infinity) return false;
    if (water) { const w = water.edge(x, z), wet = w < 0.25 && y < water.level + 0.1; if (o.wet === 'in' && water.kind === 'flood') { const q = g.step(x, z).f; if (g.kind === 'terraces' && (q < 0.12 || q > 0.8)) return false; } if (o.wet === 'in' ? !(w < -0.1) : o.wet === 'edge' ? w < -0.9 || w > 2.6 : wet || y < water.level + 0.05) return false; }
    // Not in the eye, and not between it and what it looks at.
    if (d < q.r * (q.low > eyeY - y + 0.4 ? 0.15 : 1.05) + 0.5 + ground) return false; for (const v of g.sight) { const dx = v.to[0] - v.eye[0], dz = v.to[2] - v.eye[2], l2 = dx * dx + dz * dz || 1e-6, t = ((x - v.eye[0]) * dx + (z - v.eye[2]) * dz) / l2; if (t < -0.02 || t > 1) continue; const side = Math.abs((x - v.eye[0]) * dz - (z - v.eye[2]) * dx) / Math.sqrt(l2), line = v.eye[1] + (v.to[1] - v.eye[1]) * t, wide = v.half * (0.3 + 0.8 * t) + 0.12; if (y + q.tall < line - 0.02) continue; if (side < wide + (q.low > eyeY - y + 1 ? 0.25 : q.r * 0.85)) return false; } return !near(x, z, q.r) && s.taken.gap(x, z, q.r) > -q.r * 0.2 + 0.02;
  };
  const take = (x: number, z: number): boolean => { const q = o.size(rnd); if (!fits(x, z, q)) return false; const k = (Math.floor(x / cell) + 5e5) * 1e6 + Math.floor(z / cell) + 5e5; (squares.get(k) ?? squares.set(k, []).get(k)!).push(own.length); own.push({ x, z, r: q.r }); add(x, z, q.r, rnd()); return true; }, want = Math.min(o.most, p.count ?? o.most);
  // Along a line, or along the path or the water's edge: one after the other, not quite in step.
  if (p.line.length || (p.where === 'path' && g.path)) { const line = p.line.length ? p.line : g.path!.line.points, both = p.line.length ? [0] : [-1, 1]; let run = 0; const off = p.line.length ? 0 : g.path!.half + Math.max(0.5, p.from > 3 ? 1.2 : p.from); for (let i = 0; i + 1 < line.length && own.length < want; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l; for (; run < l; run += p.each * (0.94 + 0.12 * rnd())) for (const b of both) { const j = p.each * 0.08; take(ax + ((bx - ax) * run) / l + nx * b * (off + rnd() * j) + (rnd() - 0.5) * j, az + ((bz - az) * run) / l + nz * b * (off + rnd() * j) + (rnd() - 0.5) * j); } run -= l; } return out; }
  const near2 = p.where === 'near', to = p.to, area = Math.PI * to * to, tries = Math.min(60_000, Math.max(400, Math.round((area / (p.each * p.each)) * 3))), n = g.rough, wide = Math.max(4, p.each * 7);
  for (let i = 0; i < tries && own.length < want; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * to, x = Math.sin(a) * d, z = Math.cos(a) * d, [right, away] = g.seen(x, z); if (d < p.from && p.where !== 'shore' && p.where !== 'water') continue;
    const side = p.where === 'behind' ? away - Math.abs(right) * 0.55 - p.from * 0.4 : p.where === 'left' ? -right - Math.max(0, -away) * 0.4 - Math.abs(away) * 0.12 : p.where === 'right' ? right - Math.max(0, -away) * 0.4 - Math.abs(away) * 0.12 : p.where === 'sides' ? Math.abs(right) - Math.abs(away) * 0.3 : p.where === 'front' ? -away - Math.abs(right) * 0.2 : 1; if (side < 0) continue;
    // Not evenly spread: thicker here, thinner there, with open places between.
    const thick = 0.5 + 0.7 * n.at(x / wide + 3, z / wide) + 0.35 * n.at(x / (wide * 0.3), z / (wide * 0.3) + 5); if (p.count === null && rnd() > smooth(o.bunch * (1.05 - p.amount) - 0.22, o.bunch * (1.05 - p.amount) + 0.22, thick)) continue; void near2; take(x, z);
  } return out;
}
export { clamp };
