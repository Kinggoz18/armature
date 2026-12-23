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
/** Words of a name that tell how a thing is and not what: "umbrella open", "dog sitting", "old town street". */
const HOW_IT_IS = /^(?:open|closed|standing|sitting|lying|running|walking|flying|sleeping|resting|hanging|empty|full|small|large|little|tall|long|short|round|square|flat|high|wide|old|new|young|modern|antique|vintage|wooden|metal|stone|glass|brick|white|black|brown|green|blue|yellow|grey|gold|silver|with|from|above|below|front|side|back|half|two|three|four|pair|piece|light|dark|winter|summer|autumn|spring|water|night)$/;
/** Lines that are called by a word of the request and were not picked: of an umbrella blown inside out somebody picked "umbrella closed" and never saw "umbrella open". One for each word, `most` in all, those first that share most with the request. */
export function siblings(request: string, had: Line[], most: number): Line[] {
  const one = (w: string): string => w.replace(/(?:ies)$/, 'y').replace(/([^s])s$/, '$1'), words = (s: string): string[] => (s.toLowerCase().match(/[a-z]{3,}/g) ?? []).map(one), said = new Set(words(request).filter(w => !HOW_IT_IS.test(w)));
  // What a line shows is the last word before it goes on ("golf bag with clubs" is a bag), or the first, if how it is comes after it.
  const heads = (c: Line): string[] => c.name.split('/').map(n => n.toLowerCase().split(/\s+(?:with|in|on|of|under|over|at|by|from|for|round|as|its|and|to|before|behind)\b/)[0].trim().split(/[^a-z]+/).map(one)).map(l => { const i = l.findIndex((w, k) => k > 0 && (HOW_IT_IS.test(w) || /(?:ing|ed)$/.test(w))); return (i > 0 ? l.slice(0, i) : l).filter(w => !HOW_IT_IS.test(w)).pop() ?? ''; }), taken = new Set<string>();
  return COOKBOOK.filter(c => !had.some(h => h.name === c.name)).map(c => ({ c, word: heads(c).find(w => w.length > 2 && said.has(w)) ?? null, score: words(`${c.name} ${c.about ?? ''}`).filter(w => said.has(w)).length })).filter(x => x.word).sort((a, b) => b.score - a.score).filter(x => (taken.has(x.word!) ? false : (taken.add(x.word!), true))).slice(0, most).map(x => x.c);
}
/** How a line is handed over: its name, how it is known, and the call. */
export const shown = (l: Line): string => `// ${l.name}${l.about ? `: ${l.about}` : ''}\n${l.code}`;
export const HOW = 'Is yours such a one, take the line whole and change its sizes, parts, materials and colours to what is asked for; is it only like it, take over how it is said. at, on, facing and the names are yours to give.';
