// What a description says, put right where it is plain what was meant: a number brought into its range, a word changed for the nearest there is,
// each said once. Nothing here stops a program.
import { brief, nearest } from '../mend.ts';

export type Say = (text: string) => void;
export function held(where: string, x: unknown, lo: number, hi: number, d: number, say: Say): number {
  if (x === undefined || x === null) return d; const n = typeof x === 'string' && x.trim() && Number.isFinite(Number(x)) ? Number(x) : x; if (typeof n !== 'number' || !Number.isFinite(n)) { say(`${where} is a number from ${lo} to ${hi}, not ${JSON.stringify(x)?.slice(0, 40)}; ${brief(d)} is used`); return d; } const k = Math.max(lo, Math.min(hi, n)); if (k !== n) say(`${where} is from ${lo} to ${hi} and was ${brief(n)}; ${brief(k)} is used`); return k;
}
export function named<T extends string>(where: string, x: unknown, all: readonly T[], d: T, say: Say): T {
  if (x === undefined || x === null || x === true) return d; if (all.includes(x as T)) return x as T; if (x === false && all.includes('none' as T)) return 'none' as T; const n = nearest(String(x), all) as T | null; say(`${where}: there is no "${String(x).slice(0, 30)}"; "${n ?? d}" is used (there are ${all.join(', ')})`); return n ?? d;
}
export function listed<T extends string>(where: string, x: unknown, all: readonly T[], d: readonly string[], say: Say): T[] { if (x === undefined || x === null) return d as T[]; if (x === false) return []; return (Array.isArray(x) ? x : [x]).map(v => named(where, v, all, all[0], say)); }
/** A plain object, whatever was given for one. */
export const asked = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
