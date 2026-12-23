// What a program gets slightly wrong is put right and said, where it is plain what was meant. A run that stops costs a whole
// turn of the model, and over 860 programs that stopped, most did so on a trifle: a hair too thin, a count out of range, a
// thing scattered where nothing was free. The checks on the finished scene are as strict as ever; this is only about calls.
let tell: ((text: string) => void) | null = null, said = new Map<string, number>();
/** Where the notes of a run go; an exported page has nobody to tell. */
export function onMend(f: ((text: string) => void) | null): void { tell = f; said = new Map(); }
const MOST = 14;
/** Says once what was put right; the same again, with other numbers, is only counted. */
export function mended(text: string): void {
  const kind = text.replace(/-?\d+(\.\d+)?(e-?\d+)?/g, '#').slice(0, 90), n = said.get(kind) ?? 0; said.set(kind, n + 1);
  if (!n && said.size <= MOST) tell?.(text);
}
/** Does something a second time: what it puts right has been said. */
export function quiet<T>(f: () => T): T { const was = tell, had = said; tell = null; said = new Map(); try { return f(); } finally { tell = was; said = had; } }
/** Does what may go wrong: what it puts right is only told when it has come to an end. */
export function trying<T>(f: () => T): T {
  const was = tell, had = new Map(said), notes: string[] = []; tell = t => { notes.push(t); }; try { const x = f(); tell = was; for (const n of notes) was?.(n); return x; } catch (e) { tell = was; said = had; throw e; }
}
/** How often each was put right, for those said once that happened more often. */
export const mendedAgain = (): { kind: string; times: number }[] => [...said].filter(([, n]) => n > 1).map(([kind, times]) => ({ kind, times }));

/** A number as short as it can be and still be told apart. */
export const brief = (v: number): string => String(+v.toPrecision(4));
/** The nearest of the names there are, when it is plain which was meant. */
export function nearest(x: string, allowed: readonly string[]): string | null {
  const a = x.trim().toLowerCase().replace(/[\s_]+/g, '-'), low = allowed.map(k => k.toLowerCase()), same = low.indexOf(a); if (same >= 0) return allowed[same];
  const bare = (s: string) => s.replace(/[^a-z0-9]/g, ''), b = bare(a), flat = low.findIndex(k => bare(k) === b || bare(k) === `${b}s` || `${bare(k)}s` === b); if (flat >= 0) return allowed[flat];
  if (b.length < 3) return null;   // one letter for another is a guess, not a slip
  // In a word of four letters one other letter makes another word: a bail is no ball, and a belt no bell.
  let best = -1, least = (b.length < 5 ? 0 : Math.floor(b.length / 4)) + 1; low.forEach((k, i) => { const d = distance(b, bare(k)); if (d < least) { least = d; best = i; } }); if (best >= 0) return allowed[best];
  const part = low.filter(k => b.length > 3 && (k.includes(b) || b.includes(bare(k)))); return part.length === 1 ? allowed[low.indexOf(part[0])] : null;
}
/** Letters to change, add or take away to make one word the other; two neighbours that changed places are one slip. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i), above = row;
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) { next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], above[j - 2] + 1); } above = row; row = next; }
  return row[b.length];
}
/** Three numbers, however a point was given: [x, y, z], a THREE.Vector3, { x, y, z }. Null when it is none of these. */
export function asPoint(p: unknown, dims = 3): number[] | null {
  if (Array.isArray(p)) return p.every(v => typeof v === 'number') ? p as number[] : null;
  { const q = (p as { at?: unknown } | null)?.at; if (p && typeof p === 'object' && Array.isArray(q) && q.length >= 2 && q.every(v => typeof v === 'number')) return q as number[]; }   // a perch of a tree, a place
  if (p && typeof p === 'object' && typeof (p as { x?: unknown }).x === 'number' && typeof (p as { y?: unknown }).y === 'number') { const q = p as { x: number; y: number; z?: number }; return dims === 2 ? [q.x, q.y] : [q.x, q.y, q.z ?? 0]; }
  return null;
}

/** What a call handed back, as the thing itself: a wood, a stand of reeds and the land come with their places and heights round them, and are named by a program as if they were not. */
export function itself<T>(x: T): T { const q = x as unknown as { isObject3D?: boolean; group?: { isObject3D?: boolean }; mesh?: { isObject3D?: boolean } } | null; return q && typeof q === 'object' && !q.isObject3D ? ((q.group?.isObject3D ? q.group : q.mesh?.isObject3D ? q.mesh : x) as T) : x; }

/** Colours given as numbers (0xffd700) made into the words every describing call reads, wherever they stand in what it was given. No size, distance or count of a
 * described thing is a whole number of thousands of metres, so a number that large is a colour; a seed is left alone. So is a weight, and all that a reference book says of a
 * thing: an elephant of 5200 kg had the legs of one of 1450, because 5200 is also the number of a dark green. */
export function hued<T>(x: T, key = ''): T {
  if (key === 'real') return x;
  if (typeof x === 'number') return (Number.isInteger(x) && x >= 0x1000 && x <= 0xffffff && !/seed|count|houses|from|to|height|size|weight|mass|^kg$/i.test(key) ? `#${x.toString(16).padStart(6, '0')}` : x) as T;
  // "#6fa f9d9": a blank in the middle or a figure too many is a slip of the pen, and the colour is still to be read.
  if (typeof x === 'string' && x.startsWith('#') && x.length < 16 && !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(x)) { const f = x.replace(/[^0-9a-f]/gi, ''); if (f.length >= 6) return `#${f.slice(0, 6)}` as T; if (f.length >= 3) return `#${f.slice(0, 3)}` as T; }
  if (Array.isArray(x)) return x.map(v => hued(v, key)) as T;
  const own = itself(x); if (own !== x) return own;
  if (x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype) return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, hued(v, k)])) as T;
  return x;
}
