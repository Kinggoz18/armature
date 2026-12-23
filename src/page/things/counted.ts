// What the numbers of a place mean. A part that stands by itself is placed by the middle of its foot; whoever counts from its middle says half its height
// for what stands on the ground. A place on a side of something is a share of that side; three numbers are metres from its middle, as they are in space.
import { mended } from '../mend.ts';
import type { Spec } from './job.ts';
import type { Face } from './maker.ts';
import { clamp, type V2 } from './mesh.ts';

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), few = (x: unknown): number[] => (Array.isArray(x) ? x : [x]).filter(num).map(Math.abs);
interface One { id: string; kind: string; p: Spec }
/** How wide, high and deep a part is that is placed by its foot; null where that is not said, or where it does not stand upright. */
const sized = ({ kind, p }: One): [number, number, number] | null => { const S = few(p.size), t = Array.isArray(p.turn) ? p.turn : [], W = few(p.width ?? p.diameter)[0] ?? S[0], H = few(p.height)[0] ?? S[1], D = few(p.depth)[0] ?? S[2] ?? W; if (!W || p.tilt || t[0] || t[2]) return null; if (kind === 'ball') return [W, W, W]; if (!H) return null; if (p.lie) return p.lie === 'front' ? [W, W, H] : [H, W, W]; return kind === 'case' || kind === 'bag' ? [W, H, D] : [W, H, W]; };
/** Parts whose `at` is their middle are put where they were meant: half their height lower. One is plainly so when it would hang half its own height over the ground with nothing under it;
 * the others of the same thing are, where only that sets them on something. */
export function footed(where: string, all: One[]): void {
  const free = all.filter(x => ['case', 'turned', 'vessel', 'ball', 'bag'].includes(x.kind) && (x.p.on === undefined || x.p.on === null) && (x.p.at === undefined || (Array.isArray(x.p.at) && x.p.at.length > 1 && x.p.at.slice(0, 3).every(num)))).map(x => { const a = (x.p.at as number[] | undefined) ?? [0, 0, 0]; return { x, s: sized(x), at: a.length > 2 ? a : [a[0], 0, a[1]], mid: false }; }).filter((q): q is typeof q & { s: [number, number, number] } => !!q.s); if (!free.length) return;
  // The ends of bars and arms: a board may stand on them, or a shade hang from one.
  const ends = all.flatMap(x => (x.p.on !== undefined ? [] : [...(Array.isArray(x.p.bars) ? x.p.bars as unknown[] : []), ...(Array.isArray(x.p.path) ? [x.p.path] : [])].flatMap(b => (Array.isArray(b) ? b.filter((q): q is number[] => Array.isArray(q) && q.length > 1 && q.every(num)).map(q => { const o = Array.isArray(x.p.at) && x.p.at.length > 2 ? x.p.at as number[] : [0, 0, 0]; return [q[0] + (o[0] || 0), q[1] + (o[1] || 0), (q[2] ?? 0) + (o[2] || 0)]; }) : [])))), under = (q: typeof free[0], o: typeof free[0]): boolean => Math.abs(q.at[0] - o.at[0]) < (q.s[0] + o.s[0]) * 0.5 && Math.abs(q.at[2] - o.at[2]) < (q.s[2] + o.s[2]) * 0.5, top = (o: typeof free[0]): number => o.at[1] + o.s[1] * (o.mid ? 0.5 : 1), near = (q: typeof free[0]): number => Math.max(0.0025, 0.04 * q.s[1]);
  /** How far a height is from anything the part could stand on. */
  const gap = (q: typeof free[0], y: number): number => Math.min(Math.abs(y), ...free.filter(o => o !== q && under(q, o)).map(o => { const t = top(o), foot = o.at[1] - (o.mid ? o.s[1] / 2 : 0); /* it may rest in what bears it, a drum in its saddles */ return foot < y - near(q) && t > y && t < y + 0.3 * q.s[1] ? 0 : Math.abs(t - y); }), ...ends.filter(e => Math.abs(e[0] - q.at[0]) < q.s[0] * 0.6 && Math.abs(e[2] - q.at[2]) < q.s[2] * 0.6 + 0.01).map(e => Math.abs(e[1] - y))), hung = (q: typeof free[0]): boolean => ends.some(e => Math.abs(e[1] - q.at[1] - q.s[1]) < near(q) && Math.abs(e[0] - q.at[0]) < q.s[0] * 0.6 && Math.abs(e[2] - q.at[2]) < q.s[2] * 0.6 + 0.01);
  for (const q of free) if (q.at[1] > 0.002 && Math.abs(q.at[1] - q.s[1] / 2) < near(q) && gap(q, q.at[1]) > near(q) && !hung(q)) q.mid = true; if (!free.some(q => q.mid)) return;
  for (const q of [...free].sort((a, b) => a.at[1] - b.at[1])) if (!q.mid && q.at[1] > 0.002) { const foot = gap(q, q.at[1]), half = gap(q, q.at[1] - q.s[1] / 2); if (half < near(q) && foot > half + near(q)) q.mid = true; }
  const l = free.filter(q => q.mid); for (const q of l) q.x.p.at = [q.at[0], q.at[1] - q.s[1] / 2, q.at[2]]; mended(`${where}: ${l.slice(0, 4).map(q => `"${q.x.id}"`).join(', ')}${l.length > 4 ? ` and ${l.length - 4} more` : ''} ${l.length > 1 ? 'are' : 'is'} counted from the middle; at is where a part's foot stands, and ${l.length > 1 ? 'they are' : 'it is'} put half ${l.length > 1 ? 'their' : 'its'} height lower`);
}
/** Three numbers on an upright side, as shares of it: metres from its middle across and up, or from its foot where they are too many for that; null where they can only be shares. */
export function onSide(at: unknown, face: Face, w: number, h: number, deep: number): V2 | null {
  if (!Array.isArray(at) || at.length < 3 || !at.slice(0, 3).every(num) || !['front', 'back', 'left', 'right'].includes(face)) return null; const [x, y, z] = at as number[], out = deep / 2, own = Math.abs(Math.abs(x) - out) < 0.3 * out + 0.002 || (x === 0 && z !== 0), a = face === 'front' ? x : face === 'back' ? (Math.abs(z + out) < 0.4 * out ? -x : x) : own ? (face === 'right' ? -z : z) : x;
  if (Math.abs(a) > 0.56 * w || Math.abs(y) > 1.03 * h || y < -0.56 * h) return null; return [clamp((2 * a) / w, -1, 1), clamp((2 * (y > 0.56 * h ? y - h / 2 : y)) / h, -1, 1)];
}
/** Two numbers on a face are shares of it, 1 at its edge, or metres from its middle. Of several parts on one face that reading is taken in which they do not lie in one another and none hangs
 * off it; of one part metres, where its numbers are finer than anybody gives a share and it is small beside the face. `at` and what each takes of the face, across and up. */
export function inMetres(l: { at: number[]; w: number; h: number }[], W: number, H: number): boolean {
  const all = l.filter(x => x.at.length > 1 && num(x.at[0]) && num(x.at[1])), own = all.filter(x => x.w > 0 && x.w < 0.7 * W); if (!own.length || !(W > 0) || !(H > 0) || all.some(x => Math.abs(x.at[0]) > 0.56 * W || Math.abs(x.at[1]) > 0.56 * H)) return false;
  const inOne = (kx: number, ky: number): number => { let n = 0; own.forEach((x, i) => { for (const y of own.slice(i + 1)) { const dx = Math.abs(x.at[0] - y.at[0]), dy = Math.abs(x.at[1] - y.at[1]); if (Math.hypot(dx, dy) > 1e-6 && dx * kx < 0.42 * (x.w + y.w) && dy * ky < 0.42 * (x.h + y.h)) n++; } }); return n; }, off = (kx: number, ky: number): number => own.filter(x => Math.abs(x.at[0]) * kx + x.w * 0.5 > 0.56 * W || Math.abs(x.at[1]) * ky + x.h * 0.5 > 0.56 * H).length, shares = inOne(W / 2, H / 2), metres = inOne(1, 1);
  if (own.length > 1) { if (shares > 0) return metres <= 0.34 * shares && off(1, 1) <= off(W / 2, H / 2) + (shares > 1 ? 1 : 0); if (off(W / 2, H / 2) > 0 && off(1, 1) === 0 && metres === 0) return true; return false; }
  const x = own[0], most = Math.max(Math.abs(x.at[0]), Math.abs(x.at[1])), fine = [x.at[0], x.at[1]].some(v => Math.abs(Math.round(v * 20) - v * 20) > 1e-6); return fine && most > 0 && most < 0.1 && x.w < 0.3 * W && W < 1.2 && H < 1.2 && most > 0.12 * Math.min(x.w, x.h || x.w);
}
