// What would mend a fault that somebody names in a picture. Whoever looks at one says well what is missing ("the roses are absent", "no fire in the hearth"), small models too; what they do not
// know is how the kit wants it said, and a look that only named the fault brought in nothing. So the pages and the reference book are searched for the words of the fault, the rarest first.
import { COOKBOOK } from './cookbook.ts';
import { LAST, LIGHT, PAGES } from './describe.ts';

export interface Remedy { /** The page it stands on, or 'book'. */ page: string; /** What is shown of it. */ text: string }
interface Entry extends Remedy { words: Map<string, number>; long: number }

/** A word without its endings, so that "fanned", "fanning" and "fan" are one, and "roses" and "rose". */
export const stem = (word: string): string => {
  let w = word.toLowerCase().replace(/ies$/, 'y').replace(/(sh|ch|x|ss|z)es$/, '$1').replace(/([^su])s$/, '$1'); const cut = w.replace(/(?:ing|ed)$/, ''); if (cut !== w && cut.length > 2 && /[aeiouy]/.test(cut)) w = cut.replace(/([bdfglmnprt])\1$/, '$1'); return w.length > 3 ? w.replace(/e$/, '') : w;
};
/** Words that every fault and every page has, and those that say where in a picture it is. */
const PLAIN = new Set(('a an the and or but nor of on in at to for from with without by as into onto over under behind before after beside between across along around round through up down out off is are was were be been being it its this that these those there here where when while what which who whose how why not no none nothing nowhere never only just even still also very too so such than then more most less least few many much all any some each every both either neither other another same own '
  + 'has have had having do does did done can could should would must may might will shall need needs one two three four five six he she they them his her their him you your we our i me my '
  + 'picture image frame scene view render shot photo brief request requested ask asked asking want wanted call called called-for show shown shows showing visible invisible see seen appear appears read reads look looks looking present absent missing lack lacks lacking entire entirely whole wholly complete completely instead rather actual real really proper properly clear clearly plain plainly simple simply generic feature features featureless defining define defined identify identifies identifying recognizable recognisable recognise recognize known any anywhere somewhere '
  + 'left right centre center middle top bottom upper lower side sides edge edges corner front back foreground background near far beneath above below inside outside against part parts area surface shape shaped form size sized scale proportion proportions relative roughly about twice half times too large small big long short thick thin wide narrow tall high low heavy light dark bright flat round '
  + 'soft sharp unfocused focus blur blurred blurry structure definition depth variation pattern patterns static uniform smooth rough crude plastic realistic natural naturally believable convincing legible readable barely nearly almost slightly somewhat hardly fully like as if would-be wrong right detail details detailed texture textured textures colour color colours colors coloured colored flat vague single number set point central core action activity happening happens happen occurs occurring thing things object objects figure element elements element kind type sort way make makes made give gives given place placed sit sits sitting stand stands standing stay').split(' ').map(stem));
const wordsOf = (t: string): string[] => (t.toLowerCase().replace(/['\u2019]s\b/g, '').match(/[a-z]{3,}/g) ?? []).map(stem).filter(w => w.length > 2 && !PLAIN.has(w));

let entries: Entry[] | null = null; const rare = new Map<string, number>();
function shelf(): Entry[] {
  if (entries) return entries; entries = []; const add = (page: string, text: string, heads: string, rest: string): void => { const words = new Map<string, number>(); for (const w of wordsOf(rest)) words.set(w, 1); for (const n of heads.split('/')) { const l = wordsOf(n.split(/\s+(?:with|in|on|of|under|over|at|by|from|for|round|as|and|to|before|behind)\s/)[0]); for (const w of l) words.set(w, w === l.at(-1) ? 1.7 : 0.6) /* a fire engine is an engine and no fire */; } if (words.size) entries!.push({ page, text, words, long: words.size }); };
  for (const l of COOKBOOK) add('book', `// ${l.name}${l.about ? `: ${l.about}` : ''}\n${l.code}`, l.name, `${l.about ?? ''} ${l.code.replace(/#[0-9a-f]{3,8}/gi, ' ')}`);
  for (const [page, text] of [...Object.entries(PAGES).filter(([n]) => n !== LAST).map(([n, p]) => [n, p.text] as const), ['light', LIGHT] as const]) for (const l of text.split('\n')) if (l.trim().length > 24) add(page, l.trim(), '', l);
  for (const e of entries) for (const w of e.words.keys()) rare.set(w, (rare.get(w) ?? 0) + 1); for (const [w, n] of rare) rare.set(w, Math.log(entries.length / n)); return entries;
}
/** For each fault, those that cost most first, up to `each` places in the pages and the book that speak of the same thing; `most` in all, none twice. `asked` is what was asked for: its words count for more. `had` is what is shown already, `near` the pages whose calls the program makes: what they say is likelier to be meant. */
export function remedies(faults: string[], asked: string, had: string[] = [], most = 6, each = 2, near: string[] = []): { fault: string; found: Remedy[] }[] {
  const all = shelf(), of = new Set(wordsOf(asked)), taken = new Set(had), out: { fault: string; found: Remedy[] }[] = []; let left = most;
  for (const f of faults) {
    if (left <= 0) break; const [head, ...tail] = f.replace(/^\W*\d*\W*/, '').split(/(?<=[a-z*])\s*(?:[.;:\u2014]|\s-\s)\s*/i), first = new Set(wordsOf(head)), q = new Map<string, number>(); for (const w of wordsOf(tail.join(' '))) q.set(w, 0.5); for (const w of first) q.set(w, 1); for (const w of q.keys()) if (of.has(w)) q.set(w, q.get(w)! * 1.6);
    const scored = all.map(e => { let s = 0, top = 0; for (const [w, k] of q) { const h = e.words.get(w); if (!h) continue; const v = k * h * (rare.get(w) ?? 0); s += v; if (v > top) top = v; } return { e, s: ((s + top) / (1 + 0.12 * Math.log(e.long))) * (near.includes(e.page) ? 1.3 : near.length && e.page !== 'book' && e.page !== 'light' ? 0.85 : 1), top }; }).filter(x => x.top > 3.6 && !taken.has(x.e.text)).sort((a, b) => b.s - a.s), found: Remedy[] = [];
    for (const { e, s } of scored) { if (found.length >= Math.min(each, left) || (found.length && s < 0.62 * scored[0].s)) break; found.push({ page: e.page, text: e.text }); taken.add(e.text); }
    if (found.length) { left -= found.length; out.push({ fault: f.replace(/^\W*\d*\W*/, '').replace(/\*+/g, '').split(/(?<=[a-z])\s*[.;:\u2014]|\s-\s/i)[0].slice(0, 90), found }); }
  }
  return out;
}
/** Of what somebody finds wrong, what is not there, does not happen or is another thing than was asked for: for these there may be a word in the pages. How long a leg should be is no question of words. */
export function lacking(faults: string): string[] {
  return faults.split('\n').map(l => l.trim()).filter(l => /^\W*\(?\d[.):]/.test(l)).filter(l => { const head = l.replace(/^\W*\d*\W*/, '').slice(0, 150); return /\b(?:no|not|absent|missing|lack(?:s|ing)?|without|never|nothing|nobody|none|wrong|instead|empty|bare|invisible|gone|cannot|rather than|reads? as)\b|n['\u2019]t\b/i.test(head) && !/\b(?:floats?|floating|hovers?|hovering|sinks?|sunk|buried|clips?|clipping|intersects?)\b/i.test(head) /* what hangs or sinks is measured, and no word mends it */ && !/\b(?:mechanics|anatomy|proportions?|posture|physics|gait|motion|movement|locomotion|composition|framing|perspective|scale|geometry|topology|mesh)\b[^.;,\u2014]{0,40}\b(?:wrong|off|incorrect|unnatural|unrealistic|broken|implausible|distorted)\b/i.test(head) /* nor that: a tiger whose mechanics are wrong was shown a mechanic with a spanner */ && !/\b(?:lacks?|lacking|missing|no|without|absent)\b[^.;,\u2014]{0,40}\b(?:detail|details|structure|texture|textures|definition|depth|variation|realism|weight|contrast|shadows?|separation|character|life|drama|interest)\b|\b(?:texture|detail|depth|definition)s?\s+(?:is |are )?(?:absent|missing|lacking)\b|\b(?:soft|smooth|uniform|crude|simplified|oversimplified|blurr?(?:ed|y)?|unfocused|out of focus|barely (?:visible|legible|readable))\b/i.test(head.split(/[.;\u2014]/)[0]) /* that is how well it is made, not whether it is there */ && !/\btoo (?:long|short|tall|small|large|big|wide|narrow|thin|thick|high|low|far|close)\b|\bproportion|\btwice\b|\btimes\b|\d\s?%/i.test(head.split(/[.;\u2014]/)[0]); });
}
/** Whether a fault speaks of what goes by that name in the program: "no straw spilling out" of straw-heap. */
export function speaksOf(fault: string, name: string): boolean {
  const head = new Set(wordsOf(fault.replace(/^\W*\d*\W*/, '').split(/(?<=[a-z*])\s*(?:[.;:\u2014]|\s-\s)\s*/i)[0])); return wordsOf(name.replace(/[-_\d]+/g, ' ')).some(w => head.has(w));
}
/** Whether a fault speaks of something the request names: "no roses round the door" of a cottage with roses does, "no icing between the layers" of a cake with candles does not. */
export function askedFor(fault: string, asked: string): boolean {
  const of = new Set(wordsOf(asked)), head = wordsOf(fault.replace(/^\W*\d*\W*/, '').split(/(?<=[a-z*])\s*(?:[.;:\u2014]|\s-\s)\s*/i)[0]); return head.some(w => of.has(w) || [...of].some(q => q.length > 4 && w.length > 4 && (q.endsWith(w) || w.endsWith(q))));
}
