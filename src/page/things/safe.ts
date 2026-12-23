// A call that describes something never stops a program for what it was told. Whatever does not fit is found by trying without it, is left out, and is
// said: what was being read when it went wrong is tried first, then one member after the other, then everything is put together again from nothing.
import { mended, trying } from '../mend.ts';
import type { Spec } from './job.ts';

/** What was read last, and which of the parts it was read for. */
export const reading: { where: string; key: string; part: string | null } = { where: '', key: '', part: null };
const isObj = (x: unknown): x is Spec => !!x && typeof x === 'object' && !Array.isArray(x) && Object.getPrototypeOf(x) === Object.prototype;
type Path = (string | number)[];
const without = (x: unknown, [k, ...rest]: Path): unknown => { if (Array.isArray(x)) return rest.length ? x.map((y, i) => (i === k ? without(y, rest) : y)) : x.filter((_, i) => i !== k); if (!isObj(x)) return x; const o = { ...x }; if (rest.length) o[k] = without(o[k], rest); else delete o[k]; return o; };
/** Every member there is, and every member of those that have some, three deep. */
function paths(x: unknown, at: Path = []): Path[] {
  const all: Path[] = []; if (at.length > 3) return all; for (const [k, y] of Array.isArray(x) ? x.map((y, i) => [i, y] as const) : isObj(x) ? Object.entries(x) : []) { if (all.length > 400) break; all.push([...at, k]); if (isObj(y) || (Array.isArray(y) && y.some(isObj))) all.push(...paths(y, [...at, k])); } return all;
}
const told = (p: Path): string => p.map((k, i) => (typeof k === 'number' ? `[${k}]` : i ? `.${k}` : k)).join('');
/** What a call was given, as a description: a word alone is what kind of thing it is, and nothing is nothing. */
export const asSaid = (given: unknown, word = 'kind'): Spec => (typeof given === 'string' && given.trim() ? { [word]: given } : given && typeof given === 'object' && !Array.isArray(given) ? wanted(given as Spec) : {});
/** { style: 'none' } is none of it, whatever else is said of it. */
const NONE = /^(none|no|off|without|nothing)$/i, unwanted = (x: unknown): boolean => isObj(x) && [x.style, x.kind, x.type].some(k => typeof k === 'string' && NONE.test(k.trim()));
const wanted = (s: Spec): Spec => (isObj(s) && Object.values(s).some(x => unwanted(x) || (Array.isArray(x) && x.some(unwanted))) ? Object.fromEntries(Object.entries(s).map(([k, x]) => [k, unwanted(x) ? 'none' : Array.isArray(x) ? x.filter(y => !unwanted(y)) : x])) : s);
/** Makes it from what was said, or from as much of that as can be made. */
export function safely<B>(where: string, given: Spec, make: (spec: Spec) => B, /** What is never at fault. */ sure: readonly string[] = ['kind', 'at', 'facing']): B {
  let first: unknown; reading.where = reading.key = ''; reading.part = null; try { return trying(() => make(given)); } catch (e) { first = e; }
  const last = { ...reading }, all = paths(given).filter(p => !sure.includes(String(p[0]))), t0 = Date.now(), why = String((first as Error)?.message ?? first).replace(/[^\x20-\x7e]/g, '?').slice(0, 90), ids = (p: Path): string => { let x: unknown = given; const l: string[] = []; for (const k of p) { x = (x as Record<string | number, unknown>)?.[k]; if (isObj(x)) l.push(String(x.id ?? ''), String(x.part ?? '')); } return l.join(' '); };
  // The nearer to what was being read, the sooner it is tried without: the member itself, the part it was read for, whatever holds it.
  const near = (p: Path): number => { const k = String(p[p.length - 1]), up = String(p[p.length - 2] ?? ''); return (k === last.key ? 4 : 0) + (up && last.where.includes(up) ? 2 : 0) + (last.where.endsWith(` ${k}`) ? 3 : 0) + (last.part !== null && ids(p).split(' ').includes(last.part) ? 3 : 0) - p.length * 0.1; };
  const tryIt = (spec: Spec): { made: B } | null => { try { return { made: trying(() => make(spec)) }; } catch { return null; } }, order = [...all].sort((a, b) => near(b) - near(a));
  for (const p of [...order.slice(0, 8), ...all.filter(p => p.length === 1), ...order.slice(8)].filter((p, i, l) => l.indexOf(p) === i)) { if (Date.now() - t0 > 6000) break; const r = tryIt(without(given, p) as Spec); if (r) { mended(`${where}: ${told(p)} could not be made as it was said, and is left out (${why})`); return r.made; } }
  // More than one of them: from nothing, each that can be made is kept.
  let kept: Spec = Object.fromEntries(Object.entries(given).filter(([k]) => sure.includes(k))), best = tryIt(kept); if (!best) { kept = {}; best = tryIt(kept); } if (!best) throw first; const lost: string[] = [];
  for (const [k, x] of Object.entries(given)) { if (sure.includes(k)) continue; if (Date.now() - t0 > 12000) { lost.push(k); continue; } const r = tryIt({ ...kept, [k]: x }); if (r) { kept = { ...kept, [k]: x }; best = r; } else lost.push(k); }
  mended(`${where}: ${lost.slice(0, 6).join(', ')} could not be made as ${lost.length > 1 ? 'they were' : 'it was'} said, and ${lost.length > 1 ? 'are' : 'is'} left out (${why})`); return best.made;
}
