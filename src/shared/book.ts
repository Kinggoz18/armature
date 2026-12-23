// The reference book as it is shown and looked up: names first, group by group, then the few lines somebody asks for. The lines themselves are in cookbook.ts.
import { COOKBOOK } from './cookbook.ts';

export type Line = typeof COOKBOOK[number];
const PART: Record<string, string> = { things: 'MADE THINGS', animals: 'ANIMALS', people: 'PEOPLE', nature: 'LAND AND PLANTS', places: 'ROOMS AND BUILDINGS', vehicles: 'VEHICLES AND BOATS' }, order = Object.keys(PART);
const FAMILIES = [...new Set(COOKBOOK.map(c => c.family))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
/** The names in it, by family and group. */
export const SHELF = FAMILIES.map(f => `${PART[f] ?? f.toUpperCase()}\n${[...new Set(COOKBOOK.filter(c => c.family === f).map(c => c.group))].map(g => `${g}: ${COOKBOOK.filter(c => c.family === f && c.group === g).map(c => c.name).join(', ')}`).join('\n')}`).join('\n');
/** The lines somebody names, in the order they name them: by the whole name or by one of the names it goes by, the longest first, so that "bus" is not taken out of "double-decker bus". */
export function lookUp(asked: string, most: number): Line[] {
  let left = ` ${asked.toLowerCase()} `; const found: { q: Line; at: number }[] = [];
  for (const { q, n } of COOKBOOK.flatMap(q => q.name.toLowerCase().split('/').map(n => ({ q, n: n.trim() }))).sort((a, b) => b.n.length - a.n.length)) {
    const at = left.search(new RegExp(`(?<![a-z])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z])`)); if (at < 0) continue;
    if (!found.some(f => f.q === q)) found.push({ q, at }); left = left.slice(0, at) + '#'.repeat(n.length) + left.slice(at + n.length);
  }
  return found.sort((a, b) => a.at - b.at).slice(0, most).map(x => x.q);
}
/** How a line is handed over: its name, how it is known, and the call. */
export const shown = (l: Line): string => `// ${l.name}${l.about ? `: ${l.about}` : ''}\n${l.code}`;
export const HOW = 'Is yours such a one, take the line whole and change its sizes, parts, materials and colours to what is asked for; is it only like it, take over how it is said. at, on, facing and the names are yours to give.';
