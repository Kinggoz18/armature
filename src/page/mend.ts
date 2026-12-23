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
/** How often each was put right, for those said once that happened more often. */
export const mendedAgain = (): { kind: string; times: number }[] => [...said].filter(([, n]) => n > 1).map(([kind, times]) => ({ kind, times }));

/** A number as short as it can be and still be told apart. */
export const brief = (v: number): string => String(+v.toPrecision(4));
/** The nearest of the names there are, when it is plain which was meant. */
export function nearest(x: string, allowed: readonly string[]): string | null {
  const a = x.trim().toLowerCase().replace(/[\s_]+/g, '-'), low = allowed.map(k => k.toLowerCase()), same = low.indexOf(a); if (same >= 0) return allowed[same];
  const bare = (s: string) => s.replace(/[^a-z0-9]/g, ''), b = bare(a), flat = low.findIndex(k => bare(k) === b || bare(k) === `${b}s` || `${bare(k)}s` === b); if (flat >= 0) return allowed[flat];
  if (b.length < 3) return null;   // one letter for another is a guess, not a slip
  let best = -1, least = Math.max(1, Math.floor(b.length / 4)) + 1; low.forEach((k, i) => { const d = distance(b, bare(k)); if (d < least) { least = d; best = i; } }); if (best >= 0) return allowed[best];
  const part = low.filter(k => b.length > 3 && (k.includes(b) || b.includes(bare(k)))); return part.length === 1 ? allowed[low.indexOf(part[0])] : null;
}
/** Letters to change, add or take away to make one word the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
/** Three numbers, however a point was given: [x, y, z], a THREE.Vector3, { x, y, z }. Null when it is none of these. */
export function asPoint(p: unknown, dims = 3): number[] | null {
  if (Array.isArray(p)) return p.every(v => typeof v === 'number') ? p as number[] : null;
  if (p && typeof p === 'object' && typeof (p as { x?: unknown }).x === 'number' && typeof (p as { y?: unknown }).y === 'number') { const q = p as { x: number; y: number; z?: number }; return dims === 2 ? [q.x, q.y] : [q.x, q.y, q.z ?? 0]; }
  return null;
}
