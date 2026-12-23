// Seats by the dozen, as one piece: the rows of a theatre or a cinema, whose cushions are tipped up while nobody sits in them, with an aisle between the blocks
// and, where it is asked for, every row a little higher than the one before it; and the tiers of a sports hall, boards on a frame of steel. Two hundred armchairs
// made one by one are a million triangles; a seat among two hundred is seen as a back, a cushion and an arm, and that is what is made here. They look towards +Z.
import { dim, paint, rgb, type Bench, type Paint, type V2, type V3 } from './bench.ts';
import { held, whole, colour, known, said, type Say } from './words.ts';
import type { Made } from './furniture.ts';

const BANK = ['rows', 'width', 'depth', 'color', 'made', 'wood', 'rake', 'curve', 'aisle', 'gap', 'floor', 'seed'] as const, SEAT_W = 0.56;
/** What says where it goes is for others to read. */
const loose = (s: Say): Say => { const { at: _p, position: _q, facing: _f, against: _w, wall: _x, along: _y, on: _o, in: _i, side: _z, count: _c, ...rest } = s; void [_p, _q, _f, _w, _x, _y, _o, _i, _z, _c]; return rest; };
/** How many side by side and how many one behind the other. */
const rowsOf = (x: unknown): V2 => { const r = Array.isArray(x) ? x.map(Number) : x && typeof x === 'object' ? [Number((x as Say).across ?? (x as Say).x), Number((x as Say).deep ?? (x as Say).z)] : [Number(x), 1]; return [Number.isFinite(r[0]) ? r[0] : 10, Number.isFinite(r[1]) ? r[1] : 1]; };

/** The rows of a theatre. `room` is how much of the floor there is for them. */
export function bank(b: Bench, where: string, given: Say, room: { w: number; d: number } | null): Made {
  const { arms: _a, back: _b, legs: _l, height: _h, tufted: _t, shape: _s, kind: _k, studs: _u, ...own } = given; void [_a, _b, _l, _h, _t, _s, _k, _u];
  const g = known(where, loose(own), BANK, { aisles: 'aisle', slope: 'rake', rise: 'rake', curved: 'curve', carpet: 'floor' }), [n0, m0] = rowsOf(g.rows), w1 = held(`${where} width`, g.width, 0.44, 0.9, SEAT_W), G = Array.isArray(g.gap) ? g.gap.map(Number) : [NaN, Number(g.gap)], deep = Math.max(0.78, Math.min(2, held(`${where} depth`, g.depth, 0.4, 0.8, 0.56) - 0.12 + (Number.isFinite(G[1]) ? Math.max(0.3, G[1]) : 0.5)));
  const wide = room ? room.w - 1 : 60, long = room ? room.d * 0.86 : 60, blocks = (n: number): number => (n <= 12 ? 1 : n <= 30 ? 2 : 3), gangway = held(`${where} aisle`, typeof g.aisle === 'number' ? g.aisle : g.aisle === false ? 0 : undefined, 0, 4, 1.15), span = (n: number): number => n * w1 + 0.05 + (blocks(n) - 1) * gangway; let n = whole(`${where} rows`, n0, 1, 60, 10), m = whole(`${where} rows`, m0, 1, 40, 1); while (n > 2 && span(n) > wide) n--; while (m > 1 && m * deep > long) m--;
  const rake = held(`${where} rake`, g.rake === true ? undefined : g.rake === false ? 0 : g.rake, 0, 0.5, g.rake === true ? 0.12 : 0), bend = g.curve === true ? 1 / 16 : g.curve === undefined || g.curve === false ? 0 : 1 / held(`${where} curve`, g.curve, 6, 200, 16), c = colour(`${where} color`, g.color, '#8a1f2a'), leather = /leather|vinyl|plastic/.test(String(g.made ?? '')), cloth: Paint = { skin: leather ? 'leather' : 'velvet', c, vary: 0.05, grime: 0.03 }, shellP: Paint = { skin: 'polished', c: colour(`${where} wood`, g.wood, '#3a2519'), vary: 0.05 }, iron: Paint = { skin: 'iron', c: rgb('#232325'), vary: 0.04 }, carpet: Paint = { skin: 'pile', c: colour(`${where} floor`, said(g.floor, 'color').color ?? (typeof g.floor === 'string' ? g.floor : undefined), '#4a2326'), vary: 0.02 };
  const W = span(n), D = m * deep, k = blocks(n), per = Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0)), xs: { x: number; end: boolean }[] = []; let x = -W / 2 + 0.025; for (const q of per) { for (let i = 0; i < q; i++) xs.push({ x: x + (i + 0.5) * w1, end: i === q - 1 }); x += q * w1 + gangway; }
  const seats: V3[] = [];
  for (let r = 0; r < m; r++) {
    const z = D / 2 - (r + 0.5) * deep, y = r * rake; if (y > 0.001) { b.box(carpet, 0, y / 2, z, W + 0.5, y, deep, { r: 0, skip: [3] }); b.box({ ...carpet, c: dim(carpet.c, 1.5) }, 0, y - 0.004, z + deep / 2 - 0.02, W + 0.5, 0.012, 0.045, { r: 0 }); }
    for (const [i, q] of xs.entries()) {
      const X = q.x, Z = z + (bend ? X * X * bend * 0.5 : 0), yaw = bend ? (-Math.atan(X * bend) * 180) / Math.PI : 0, stand = (at: number): void => { b.box(iron, at, 0.3, -0.03, 0.03, 0.6, 0.22, { r: 0 }); b.box(shellP, at, 0.615, 0.02, 0.05, 0.035, 0.34, { r: 0.008, grain: 2 }); };
      b.within({ x: X, y, z: Z, yaw }, () => {
        const wi = w1 - 0.062, lean = 11 + b.any(-1, 1); b.within({ y: 0.4, z: -0.15, pitch: -lean }, () => { b.pad(cloth, 0, 0.27, 0.03, wi, 0.58, 0.085, { round: 0.85, puff: [0, 0, 0.012], n: [4, 5, 2] }); b.box(shellP, 0, 0.255, -0.022, wi - 0.012, 0.56, 0.018, { r: 0, grain: 1 }); });
        // Nobody sits in it: its cushion has swung up against the back.
        b.within({ y: 0.42, z: -0.06, pitch: -(72 + b.any(-3, 3)) }, () => { b.pad(cloth, 0, 0, 0.2, wi - 0.01, 0.1, 0.42, { round: 0.8, puff: [0, 0.012, 0], n: [4, 2, 4] }); b.box(shellP, 0, -0.054, 0.2, wi - 0.04, 0.012, 0.38, { r: 0, grain: 2 }); });
        stand(-w1 / 2); if (q.end || i === xs.length - 1) stand(w1 / 2);
      }); seats.push([X, y + 0.45, Z + 0.02]);
    }
  }
  const mid = seats[Math.floor(xs.length / 2)]; return { size: [W, (m - 1) * rake + 0.99, D], places: { seat: mid, front: [0, 0, D / 2 + 0.5], back: [0, (m - 1) * rake, -D / 2 - 0.4] }, lights: [] } as Made;
}

const TIERS = ['rows', 'tiers', 'width', 'color', 'made', 'wood', 'rise', 'depth', 'rail', 'seed'] as const;
/** The tiers of a sports hall or of a playing field: boards to sit on and boards for the feet, each row higher than the one before it. */
export function tiers(b: Bench, where: string, given: Say, room: { w: number; d: number; h: number } | null): Made {
  const { arms: _a, back: _b, legs: _l, height: _h, kind: _k, shape: _s, gap: _g, ...own } = given; void [_a, _b, _l, _h, _k, _s, _g]; const g = known(where, loose(own), TIERS, { steps: 'tiers', levels: 'tiers', rails: 'rail', length: 'width' }), r = rowsOf(g.rows ?? g.tiers ?? 5), two = Array.isArray(g.rows) || (g.rows && typeof g.rows === 'object'), rise = held(`${where} rise`, g.rise, 0.2, 0.6, 0.34), run = held(`${where} depth`, typeof g.depth === 'number' && g.depth < 1.2 ? g.depth : undefined, 0.5, 1.2, 0.68);
  let n = whole(`${where} tiers`, g.tiers ?? (two ? r[1] : r[0]), 1, 24, 5); if (room) while (n > 2 && (0.45 + (n - 1) * rise + 1.6 > room.h || n * run > Math.min(room.w, room.d) * 0.4)) n--; const W = held(`${where} width`, typeof g.width === 'number' && g.width > 1.2 ? g.width : two && r[0] > 3 ? r[0] * 0.5 : undefined, 1.2, 60, room ? Math.max(3, Math.max(room.w, room.d) * 0.55) : 8), D = n * run + 0.1, zf = D / 2 - 0.05;
  const metal = /metal|steel|alumin/i.test(String(g.made ?? '')), board: Paint = metal ? { skin: 'metal', c: colour(`${where} color`, g.color, '#b8bdc0'), vary: 0.04 } : { skin: 'wood', c: colour(`${where} color`, g.color ?? g.wood, '#b98a55'), vary: 0.12, grime: 0.06 }, steel = paint('painted', '#4c555b', { vary: 0.03 }), front: Paint = metal ? steel : { ...board, c: dim(board.c, 0.72), vary: 0.05 }, posts = Math.max(2, Math.round(W / 1.7) + 1), px = (i: number): number => (i / (posts - 1) - 0.5) * (W - 0.12);
  for (let i = 0; i < n; i++) { const y = 0.43 + i * rise, z = zf - i * run; for (const e of [0, 1]) b.box(board, b.any(-0.003, 0.003), y, z - 0.09 - e * 0.15, W, 0.036, 0.142, { r: 0.006, grain: 0 }); b.box(front, 0, y - 0.018 - rise * 0.5, z - 0.225, W - 0.04, rise - 0.02, 0.016, { r: 0, grain: 0 }); if (i) for (const e of [0, 1]) b.box(board, b.any(-0.003, 0.003), y - 0.43 + 0.018, z + 0.2 - e * 0.17, W, 0.034, 0.155, { r: 0, grain: 0 }); }
  for (let k = 0; k < posts; k++) { const x = px(k); for (let i = 0; i < n; i++) { const y = 0.43 + i * rise - 0.018, z = zf - i * run - 0.13; b.box(steel, x, y / 2, z, 0.045, y, 0.045, { r: 0 }); if (i) b.beam(steel, [x, 0.06, z + run], [x, y - 0.06, z], 0.03, 0.03, { r: 0 }); } b.box(steel, x, 0.025, 0, 0.05, 0.05, D - 0.1, { r: 0 }); }
  // At the back and at both ends of anything higher than a man's waist there is a rail.
  if (g.rail !== false && n > 2) { const top = 0.43 + (n - 1) * rise, zb = zf - (n - 1) * run - 0.29; for (const h of [0.5, 0.95]) b.tube(steel, [[-W / 2 + 0.03, top + h, zb], [W / 2 - 0.03, top + h, zb]], 0.021, { sides: 8 }); for (let k = 0; k < posts; k++) b.tube(steel, [[px(k), top - 0.05, zb], [px(k), top + 0.95, zb]], 0.018, { sides: 7 }); for (const s of [-1, 1]) { const x = s * (W / 2 - 0.03); b.tube(steel, [[x, 0.43 + 2 * rise + 0.5, zf - 2 * run], [x, top + 0.95, zb]], 0.02, { sides: 8 }); for (let i = 2; i < n; i++) b.tube(steel, [[x, 0.43 + i * rise - 0.02, zf - i * run - 0.05], [x, 0.43 + i * rise + 0.5 + 0.45 * ((i - 2) / Math.max(1, n - 3)), zf - i * run - 0.05]], 0.016, { sides: 7 }); } }
  return { size: [W, 0.45 + (n - 1) * rise, D], places: { seat: [0, 0.45, zf - 0.14], top: [0, 0.45 + (n - 1) * rise, zf - (n - 1) * run - 0.14], front: [0, 0, D / 2 + 0.6] }, lights: [] } as Made;
}
