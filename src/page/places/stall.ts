// What stands over a table out of doors, and what is set out under it: the canvas of a market stall on its four posts, a parasol on its foot, and goods as
// they are shown to whoever goes by: crates tipped towards the buyer, the rest upright behind them.
import { paint, rgb, type Bench, type Paint, type RGB, type V3 } from './bench.ts';
import { layRoof, shapeRoof, type RoofSpec } from './roofs.ts';
import { THINGS } from './things.ts';
import { colour, type Say } from './words.ts';
import type { Paints } from './openings.ts';

const wood: Paint = paint('bare', '#a88a62', { vary: 0.08 }), iron = paint('iron', '#2f3033'), PALE = '#f1e9d8', DYES = ['#b5533a', '#3f6f7d', '#5f7f4f', '#cf9f43', '#8a4a63', '#3d5a80'];
/** The colours of a canvas: those that were said, one with a pale stripe beside it, or a dye of its own. */
export function dyes(b: Bench, where: string, x: unknown): RGB[] {
  const g = x && typeof x === 'object' && !Array.isArray(x) ? x as Say : {}, c = Array.isArray(x) ? x : typeof x === 'string' && !/^(stall|parasol|umbrella|canvas|striped|gable|round)$/.test(x) ? x : g.colors ?? g.color ?? g.colour ?? g.stripes, l = Array.isArray(c) && c.length && c.every(q => typeof q === 'string') ? c as string[] : typeof c === 'string' ? [c, PALE] : [b.pick(DYES), PALE]; return l.slice(0, 4).map(q => colour(`${where} awning`, q, DYES[0]));
}
/** A cloth over a counter that falls nearly to the ground: seen by the dozen in a market, so it is a sheet and four sides in soft folds and no more. */
export function counterCloth(b: Bench, c: RGB, W: number, D: number, y: number, hang: number): void {
  const P: Paint = { skin: 'linen', c, vary: 0.01, grime: 0.05 }, X = W / 2 + 0.006, Z = D / 2 + 0.006; b.quad(P, [-X, y + 0.004, Z], [X, y + 0.004, Z], [X, y + 0.004, -Z], [-X, y + 0.004, -Z], [[0, 0], [2 * X, 0], [2 * X, 2 * Z], [0, 2 * Z]]);
  for (const [yaw, half, out] of [[0, X, Z], [180, X, Z], [90, Z, X], [-90, Z, X]] as [number, number, number][]) { const ph = b.rnd() * 6, n = Math.max(2, Math.round(half * 5.5)); b.within({ yaw }, () => b.grid(P, Math.round(half * 34), 5, (u, v) => { const f = 1 - v, e = Math.min(1, Math.min(u, 1 - u) * 2 * half * 9), w = Math.sin(u * n * 6.283 + ph) + 0.45 * Math.sin(u * n * 2.7 * 6.283 + ph * 2); return [(u - 0.5) * 2 * (half + 0.012 * f), y + 0.004 - hang * f + 0.006 * f * w, out + 0.004 + f ** 0.8 * (0.022 + 0.017 * w * e)]; }, { both: true })); }
}
/** Four posts at the corners of a table and a gabled canvas over them. Tells how high it is altogether. */
export function overStall(b: Bench, W: number, D: number, cs: RGB[], eaves = 2.1): number {
  const X = W / 2 + 0.06, Z = D / 2 + 0.08, y = eaves - 0.03; for (const u of [-1, 1]) for (const v of [-1, 1]) { b.box(wood, u * X, eaves / 2, v * Z, 0.055, eaves, 0.055, { r: 0.006, grain: 1 }); b.beam(wood, [u * X, y - 0.32, v * Z], [u * (X - 0.3), y - 0.01, v * Z], 0.034, 0.034, { r: 0.004 }); }
  for (const v of [-1, 1]) b.box(wood, 0, y, v * Z, 2 * X + 0.12, 0.055, 0.045, { r: 0.006, grain: 0 }); for (const u of [-1, 1]) b.box(wood, u * X, y - 0.004, 0, 0.045, 0.05, 2 * Z, { r: 0.006, grain: 2 });
  const R: RoofSpec = { kind: 'gable', cover: 'canvas', paint: { skin: 'linen', c: cs[0] }, stripes: cs, pitch: 25, over: 0.28, gables: 'sides', ends: 'boards', parapet: 0, finial: 'none', rafters: false, age: 0.2 }, S: Paints = { wall: wood, trim: wood, stone: wood, door: wood, timber: wood, iron, roof: wood }, H = shapeRoof(R, 2 * X + 0.08, 2 * Z + 0.08, eaves + 0.03, 4); layRoof(b, R, H, S); return H.top + 0.06;
}
/** A parasol: eight panels between their ribs, straight from rib to rib and a little hollow, on a pole with a heavy foot. It is made about the foot of its pole. */
export function parasol(b: Bench, r: number, cs: RGB[], top = 2.42, foot = true): void {
  const n = 8, rim = top - 0.34 * r, step = (2 * Math.PI) / n, at = (i: number, u: number, v: number, up = 0): V3 => { const a = (i + u) * step, k = r * (1 - v) * (Math.cos(step / 2) / Math.cos((u - 0.5) * step)); return [Math.sin(a) * k, rim + (top - rim) * (1 - (1 - v) ** 1.2) - 0.035 * r * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, 0.25 + 0.75 * (1 - v))) + up, Math.cos(a) * k]; }, pole = paint('bare', '#b99b70');
  b.tube(pole, [[0, 0.03, 0], [0, top + 0.02, 0]], 0.02, { sides: 12 }); b.lathe(pole, [[0.02, top - 0.03], [0.045, top], [0.04, top + 0.03], [0.02, top + 0.05], [0.026, top + 0.08], [0, top + 0.1]], { seg: 14 }); if (foot) b.lathe({ skin: 'dressed', c: rgb('#8e8b84'), vary: 0.03 }, [[0.19, 0], [0.195, 0.05], [0.17, 0.07], [0.04, 0.082], [0.034, 0.26], [0.02, 0.27]], { seg: 28 });
  for (let i = 0; i < n; i++) { const P: Paint = { skin: 'linen', c: cs[i % cs.length], vary: 0.012, grime: 0.04 }; b.grid(P, 5, 7, (u, v) => at(i, u, v), { both: true }); b.grid(P, 5, 1, (u, v) => { const p = at(i, u, 0); return [p[0], p[1] - v * (0.1 + 0.035 * Math.sin(Math.PI * u)), p[2]]; }, { both: true }); b.tube(pole, [at(i, 0, 0.01, -0.014), at(i, 0, 0.5, -0.016), at(i, 0, 0.98, -0.02)], 0.0065, { sides: 6, steps: 6 }); const m = at(i, 0, 0.5, -0.02); b.tube(pole, [[Math.sin(i * step) * 0.03, rim - 0.12, Math.cos(i * step) * 0.03], m], 0.0055, { sides: 5 }); } b.lathe(pole, [[0.022, rim - 0.16], [0.04, rim - 0.15], [0.04, rim - 0.1], [0.022, rim - 0.09]], { seg: 14 });
}
/** Goods set out for sale on a top so wide and so deep. */
export function wares(b: Bench, list: string[], W: number, D: number, y: number): void {
  const line = (kinds: string[], front: boolean, deep: number): number => { let run = 0, most = 0; const often: Record<string, number> = { crates: 3, bread: 3, flowers: 4, cheese: 3, jars: 3 }, used: Record<string, number> = {}; const row: { k: string; t: ReturnType<(typeof THINGS)[string]> }[] = []; for (let i = 0; i < 14; i++) { const k = kinds[i % kinds.length]; if ((used[k] ?? 0) >= (often[k] ?? 1) + (kinds.length < 2 ? 2 : 0)) continue; const t = THINGS[k]?.(b, 0.42, deep, null); if (!t || t.d > deep + 0.02) { if (i >= kinds.length && !row.length) break; continue; } if (run + t.w + 0.05 > W - 0.08) break; used[k] = (used[k] ?? 0) + 1; run += t.w + 0.05; most = Math.max(most, t.d); row.push({ k, t }); } if (!row.length) return 0; const slack = (W - 0.08 - run) / row.length; let x = -W / 2 + 0.04;
    for (const { k, t } of row) { const X = x + slack / 2 + 0.025 + t.w / 2, tip = front && k === 'crates' ? 13 : 0, up = Math.sin((tip * Math.PI) / 180) * t.d, z = front ? D / 2 - 0.05 - t.d / 2 : -D / 2 + 0.05 + t.d / 2; x += t.w + 0.05 + slack; if (tip) b.box(wood, X, y + up * 0.4, z - t.d * 0.36, t.w * 0.9, up * 0.8, 0.03, { r: 0.003, grain: 0 }); b.set(() => b.within({ x: X, y: y + up / 2 + (tip ? 0.004 : 0), z, pitch: tip, yaw: tip ? 0 : b.any(-9, 9) }, t.make)); } return most; };
  const low = ['crates', 'baskets', 'bread', 'fruit'], first = list.filter(k => low.includes(k)), f = line(first.length ? first : list, true, Math.min(0.4, D - 0.08)), rest = list.filter(k => k !== 'crates'); if (rest.length && D - f > 0.24) line(rest.length > 1 ? [...rest.slice(1), rest[0]] : rest, false, D - f - 0.13);
}
