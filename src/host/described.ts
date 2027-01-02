// A described build. The model says what the scene is, in the kit's describing calls (an animal by its proportions, a place by what grows
// there), and the kit makes it; it looks at the picture that comes of it and betters it, a few lines at a time, and what is not better in two
// blind votes is not kept. Small models describe well and model badly: asked for a leopard in triangles they made spheres, and asked how long
// its back is for its height they knew. A program is a page long, so a whole build costs less than one long reply used to.
import { chatWithRetry, count, noUsage, type Budget, type Stop, type Usage } from './driver.ts';
import type { Message, ModelClient, Part, Turn } from './models.ts';
import type { Session } from './harness.ts';
import { readFileSync } from 'node:fs';
import { BOOKISH, LAST, MODELLER, MOVES_TOO, PAGES, book, pagesOf } from '../shared/describe.ts';
import { folded, formed, hurtOf, known, type Form } from './forms.ts';
import { HOW, lookUp, siblings, SHELF, shown, type Line } from '../shared/book.ts';
import { askedFor, lacking, remedies, speaksOf, stem } from '../shared/remedy.ts';
import { syntaxAt } from './syntax.ts';
import { CHANGES, callsIn, changes } from './changes.ts';

export interface DescribedContext {
  client: ModelClient; session: Session; brief: string; budget: Budget;
  /** First versions made, and looks at the best of them. */
  drafts: number; looks: number;
  /** It is to move (the words of the brief say so). */
  moving: boolean;
  /** A change the user asked for, to the scene that stands. */
  change?: string;
  /** What is told of a movement that was read from the clip that came with it (movement.ts). */
  movement?: string;
  /** Carry on from the scene that stands, with no change asked for. */
  stands?: boolean;
  /** Pictures that came with the request (PNG, base64), where the session does not keep them itself. */
  pictures?: string[];
  /** The model sees pictures; one that does not mends what the checks say and no more. */
  sees: boolean;
  /** It can tell which of two versions of one picture is the better (keenEyes in models.ts); without, what is mended after the first versions is what was measured, and what was measured says whether it is better. */
  keen?: boolean;
  log(event: Record<string, unknown>): void; shouldStop(): boolean; retryWaits?: number[]; maxOutput?: number; seed?: number;
  /** Wraps every run (the app reads the session between them, never during one), and is told when one has ended. */
  around?: <T>(work: () => Promise<T>) => Promise<T>; passed?(): void;
}
/** First versions made and looks at the best of them. A model that sees what is better in its own picture gains by looking (Sonnet 4.6: 3.9 of 10 before two looks, 4.7 after) and by choosing: of its
 * versions the best has four of fifty-five more than the first. Two versions and one look cost what one version and two looks did. One that does not see it gains nothing by looking (Haiku 4.5: 3.5 before, 3.6
 * after) and more by choosing: it makes three versions, keeps the best, and mends what was measured in it. One that sees nothing makes one, and mends what was measured. */
/** Of fifty-five (marksOf: twice the likeness, one and a half times what is there, soundness, the picture), as whoever builds gives it to a picture they are told nothing of: they are hard on themselves, and a blind judge agrees with their order.
 * In 37 builds with three first versions the best was 6 marks above the first where that had less than 16, 1 or 2 where it had 16 to 24, and nothing above 24: from there on the others only cost. */
const GOOD = 24;
/** From here on a first version is built on without rivals: what the others gained was one or two of fifty-five for twice the money, and a look that is told how to make what is missing gains more. */
const ALONE = 16;
/** From 0 to 10 for "is everything that was asked for there and happening": up to here something is missing, whatever the picture is given besides (roses round a cottage that was given 30). */
const SHORT = 4;
export const effort = (deep: boolean, keen: boolean, sees = true): { drafts: number; looks: number } => (!sees ? { drafts: 1, looks: deep ? 4 : 2 } : keen ? (deep ? { drafts: 3, looks: 4 } : { drafts: 2, looks: 1 }) : deep ? { drafts: 5, looks: 2 } : { drafts: 3, looks: 1 });
const text = (t: string): Part => ({ type: 'text', text: t }), picture = (png: string): Part => ({ type: 'image', png });
const WHITE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC';

const SYSTEM = 'You are an experienced 3D artist who builds finished, realistic scenes by describing them to Armature.';
/** Whoever asked for the picture, and has not seen how it was made: eyes that know the program see what it means and not what is there. A small model that was asked
 * to look at its own work found it good; asked like this, of a picture alone, it named the faults a person names. */
export const CRITIC = 'You are the art director who asked for a picture. You are exact, fair and hard to please, and you say only what you see.';
/** The sentences of a request and of a plan that say what goes on: "Father's arms open, waiting to catch her." Long ones are left out: they tell of a mood, not of who does what. */
export function happenings(brief: string, plan: string): string[] {
  const tidy = (s: string): string => s.replace(/[*_`#]+/g, '').replace(/^\s*(?:[-•]|\(?\d+[.)])\s*/, '').replace(/\s+/g, ' ').trim(), cut = (s: string): string[] => s.split(/(?<=[.!?;])\s+|\n+/).map(tidy).flatMap(l => (/^\W*(?:photo\W+)?shows?\b/i.test(l) && /['"“‘]/.test(l) ? [...l.matchAll(/['"“‘]([^'"“”‘’]{6,120})['"”’]/g)].map(m => m[1]) : [l])).map(l => l.replace(/[.!?;:,]+$/, '')).filter(l => { const n = l.split(' ').length; return n >= 3 && n <= 18 && !/[{}=:]|=>|\b(?:camera|photo|viewers?|fill|lens)\b/i.test(l); });
  const goes = /\bHAPPENING\b[^A-Za-z0-9]*([\s\S]*?)(?=\n\s*[*#]*\s*(?:THINGS|LIGHT|VIEW|CLOSE UP|MEASURES|KNOWN BY|BASE|CAMERA)\b|\n\s*```|\n\s*---|$)/.exec(plan)?.[1] ?? '';
  return [...cut(brief).slice(0, 4), ...cut(goes).slice(0, 6)];
}
/** What a thing may go by in a program instead of the word that was used for it. */
const ALIKE: string[][] = [['boot', 'boots', 'wellington', 'wellingtons', 'shoe', 'shoes'], ['person', 'human', 'man', 'woman', 'boy', 'girl', 'child', 'kid', 'people', 'lady', 'guy', 'friend', 'brother', 'sister', 'mother', 'father', 'son', 'daughter', 'couple', 'family'], ['dog', 'puppy', 'hound', 'sheepdog'], ['cat', 'kitten'], ['car', 'vehicle', 'automobile'], ['ship', 'boat', 'vessel'], ['plane', 'aircraft', 'jet', 'airliner'], ['house', 'building', 'home', 'cottage'], ['flame', 'fire', 'blaze'], ['lights', 'aurora'], ['sea', 'ocean', 'water', 'waves', 'wave'], ['river', 'stream', 'water'], ['lake', 'pond', 'water', 'pool'], ['street', 'road', 'way', 'city', 'town'], ['forest', 'wood', 'woods', 'trees', 'jungle', 'tree'], ['field', 'meadow', 'grass', 'land', 'lawn', 'pasture'], ['hill', 'hills', 'hillside', 'mountain', 'mountains', 'slope', 'relief'], ['beach', 'shore', 'sand', 'coast'], ['petals', 'blossom', 'flower', 'flowers'], ['smoke', 'steam', 'mist', 'fog', 'vapour'], ['stone', 'rock', 'rocks', 'stones', 'boulder'], ['cup', 'mug'], ['sofa', 'couch'], ['chair', 'seat', 'stool', 'armchair'], ['desk', 'table', 'counter'], ['cushion', 'pillow'], ['umbrella', 'parasol'], ['snow', 'snowy'], ['night', 'moonlight', 'moon'], ['lamp', 'light', 'lantern']];
/** Nouns of a request that name no thing: how many, which part of a day or a side, what it is like. */
const NOTHING = /^(?:pair|row|rows|lot|lots|number|group|bit|piece|kind|sort|front|back|side|sides|top|bottom|middle|end|edge|corner|inside|outside|background|foreground|distance|day|morning|evening|afternoon|night|noon|midnight|dawn|dusk|sunset|sunrise|winter|summer|autumn|spring|age|time|hour|moment|air|sky|sun|view|scene|picture|style|colou?r|way|place|world|hand|hands|head|face|eyes?|mouth|arms?|legs?|foot|feet|hair|back|lap|shoulders?|finger|speed|size|height|work|rest|look|half|others?|one|ones|thing|things|something|someone|plains?|prairie|grasslands?|countryside|landscape|surface|patch|handful|tangle|heap|row|mess|love|fun|joy|silence|darkness|weather|wind|breeze|storm|rain|shower|downpour|season|fire ?light|sunlight|daylight|glow|shade|shadow|swim|walk|ride|flight|jump|steps?|look|smile|laugh|kick|throw|turn|dance|song|music|story|game|party|wedding|bed ?time)$/i;
/** Words that stand where a noun could and are none: "a black frying pan", "a jar full of pencils", "a six wheeled rover". */
const LIKE_WHAT = /^(?:full|empty|big|small|large|little|tiny|huge|giant|tall|short|long|wide|narrow|high|low|old|new|young|ancient|vintage|antique|modern|bright|dark|light|soft|hard|warm|cold|hot|wet|dry|muddy|dusty|snowy|sandy|rocky|grassy|misty|foggy|stormy|rainy|sunny|windy|cosy|cozy|busy|quiet|crowded|colou?rful|asleep|awake|alone|together|among|amid|made|built|worn|torn|broken|open|closed|round|square|flat|steep|deep|shallow|clear|happy|sad|angry|proud|shy|brave|fast|slow|heavy|fresh|ripe|rusty|shiny|glossy|smooth|rough|striped|spotted|wooden|metal|brass|gold(?:en)?|silver|copper|iron|steel|stone|glass|paper|plastic|leather|wool(?:len)?|black|white|gr[ae]y|red|orange|yellow|green|blue|purple|pink|brown|rose|cream|beige|turquoise|scarlet|crimson|one|two|three|four|five|six|seven|eight|nine|ten|many|several|both|half|very|too|such|same|other)$/i;
/** Whether a line of the book shows what it was looked up for, or only something a little like it ("magnifying glass -> microscope"). `kin` is the answer to the question what to look up, in pairs. */
export function shows(line: { name: string }, kin: string, brief: string): boolean {
  if (!kin.includes('->') && lookUp(kin, 12).some(l => l.name === line.name)) return true;   // picked by its name alone: whoever picked it knows what for
  const stem = (w: string): string => w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1'), words = (s: string): string[] => (s.toLowerCase().match(/[a-z]{3,}/g) ?? []).map(stem).filter(w => !/^(?:with|and|the|its|for|from|open|closed|old|new|red|blue|green|black|white|wooden|metal|small|large|big|stand|pair|under|over|lying|sitting|standing|machine|device|tool|instrument|equipment|apparatus|kit|set|holder|object|toy)$/.test(w)), names = line.name.toLowerCase().split('/').map(n => n.trim());
  const other = kin.split(/[;|\n]+|,(?=[^,]*->)/).filter(s => s.includes('->')).flatMap(s => { const [a, b] = [s.slice(0, s.indexOf('->')), s.slice(s.indexOf('->') + 2)], in1 = (q: string): boolean => names.some(n => q.toLowerCase().includes(n)); return in1(a) && in1(b) ? [`${a} ${b}`] : in1(b) ? [a] : in1(a) ? [b] : []; }), asked = new Set(words(other.length ? other.join(' ') : brief)), own = words(names.join(' '));
  return own.some(w => asked.has(w) || (w.length > 2 && [...asked].some(x => x.length > w.length + 1 && x.endsWith(w))) || ALIKE.some(l => l.map(stem).includes(w) && l.some(x => asked.has(stem(x)))));
}
/** What a request names with "a", "the", "her" or a number before it, and no word of the program answers to: "a hose" where nothing is called so. Only nouns that are plain to see in the sentence are taken. */
export function absent(brief: string, code: string): string[] {
  const own = code.replace(/\b(?:story|shows)\s*:\s*\[[^\]]*\]/g, '').replace(/^\s*\/\/.*$/gm, '').toLowerCase().replace(/[^a-z]+/g, ' '), has = (w: string): boolean => { const stem = w.replace(/(?:ies|y)$/, '').replace(/(?:es|s)$/, ''); return new RegExp(`\\b(?:[a-z]+)?${stem.length > 2 ? stem : w}`).test(own); }, out: string[] = [];
  for (const m of brief.replace(/['\u2019]s\b/g, ' of').matchAll(/\b(?:an?|the|his|her|its|their|two|three|four|five|six|some|several|many|both)\s+((?:[a-z][a-z-]*\s+){0,4}?)([a-z][a-z-]*)(?=\s+(?:of|on|in|at|to|with|for|from|by|onto|into|out|off|up|down|over|under|above|below|beside|behind|before|after|against|across|along|around|round|through|towards?|near|and|or|but|who|which|that|while|as|is|are|has|have|whose|[a-z]+ing|[a-z]+ed)\b|\s*[,.;:!?]|\s*$)/gi)) {
    // What the sentence begins with is what the picture is of, and there under a name of its own.
    const noun = m[2].toLowerCase(); if ((m.index ?? 0) < 1 && !/^(?:his|her|its|their)\b/i.test(m[0])) continue; if (noun.length < 3 || NOTHING.test(noun) || LIKE_WHAT.test(noun) || /(?:ing|ed|ly|est)$/.test(noun) && !/(?:ring|king|wing|string|building|ceiling|painting|clothing|wedding|bed|shed|sled|seed|weed|reed|steed|nest|chest|vest|forest|belly|jelly|fly|lily|butterfly|dolly|trolley|holly)$/.test(noun)) continue;
    const one = noun.replace(/([^s])s$/, '$1'), names = [noun, one, ...ALIKE.filter(l => l.includes(noun) || l.includes(one)).flat()]; if (names.some(has) || out.includes(noun)) continue; out.push(noun);
  }
  return out.slice(0, 4);
}
/** What is asked for next, as sentences about the scene as it is to be: of a globe, "put it on a wooden desk, with a pile of old books beside it" is "the globe on a wooden desk" and "a pile of old books beside the globe". `of` is the name of what the picture is of. */
export function wanted(change: string, of: string | null): string[] {
  const who = of ? `the ${of.replace(/[-_\d]+/g, ' ').trim().split(' ').pop()}` : null, out: string[] = [];
  for (const s of change.split(/(?<=[.!?;])\s+|,?\s+(?:and|then)\s+(?=(?:put|place|set|add|give|make|turn|move|let|take|hang|stand|lay|remove|replace|paint|show)\b)/i)) {
    let l = s.trim().replace(/[.!?;,]+$/, '').replace(/^(?:(?:please|now|then|and|also|can you|could you)\s+)+/i, ''); if (!/^(?:put|place|set|stand|lay|add|hang|sit|seat|have|give|let|show|replace)\b/i.test(l)) continue;
    l = l.replace(/^replace\s+.*?\bwith\s+/i, '').replace(/^give\s+(?:her|him|it|them)\s+/i, who ? `${who} holds ` : 'someone holds ').replace(/^(?:put|place|set|stand|lay|add|hang|sit|seat|have|let|show)\s+/i, ''); const by = 'on|onto|in|into|inside|under|beside|behind|before|of|to|with|near|by|at|around|round|over|above|from|for|against'; if (who) l = l.replace(new RegExp(`\\b(${by})\\s+(?:it|him|them|her(?=\\s*(?:[,.]|$)))(?=\\W|$)`, 'gi'), `$1 ${who}`).replace(new RegExp(`^(?:it|him|her|them)\\s+(?=(?:${by}|next)\\b)`, 'i'), `${who} `);
    for (const q of l.split(/,\s*(?:with\s+|and\s+)?|\s+with\s+(?=(?:an?|the|some|two|three)\b)|\s+and\s+(?=(?:an?|the|some|two|three)\s)/i)) { const n = q.trim().split(/\s+/).length; if (n >= 3 && n <= 18 && !/^(?:night|day|winter|summer|it|they|he|she|there)\b/i.test(q.trim())) out.push(q.trim()); }
  }
  return out.slice(0, 5);
}
/** A program with those sentences as the story of its picture, where it does not say them itself: a small model has them right in its plan and leaves them out of the program, and what is said there is held against the scene (src/page/meant.ts). */
export function telling(code: string, says: string[], more = false): string {
  const call = /\bphoto\(\s*\{/.exec(code); if (!call || !says.length) return code; const words = (s: string): Set<string> => new Set(s.toLowerCase().match(/[a-z]{3,}/g)?.filter(w => !/^(the|and|with|her|his|its|their|from|into|onto|for|are|has)$/.test(w)) ?? []);
  /** Where a bracket closes that opens at `i`, past strings and comments. */
  const closes = (i: number): number => { let deep = 0; for (let k = i; k < code.length; k++) { const c = code[k]; if (c === '/' && code[k + 1] === '/') { k = code.indexOf('\n', k); if (k < 0) return -1; } else if (c === '"' || c === "'" || c === '`') { for (k++; k < code.length && code[k] !== c; k++) if (code[k] === '\\') k++; } else if ('{[('.includes(c)) deep++; else if ('}])'.includes(c) && !--deep) return k; } return -1; };
  const from = call.index + call[0].length - 1, to = closes(from); if (to < 0) return code; const inside = code.slice(from, to); const told = /\bstory\s*:\s*\[/.exec(inside); if (/\bstory\s*:/.test(inside) && !(more && told)) return code;
  const had = [...inside.matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g)].map(q => q[2]), out: string[] = []; for (const s of says) { const w = words(s); if (!w.size || [...had, ...out].some(h => { const q = words(h); return [...w].filter(x => q.has(x)).length >= 0.75 * w.size; })) continue; out.push(s); }
  // What is asked for after the first request goes before what was told already.
  if (out.length && told) { const at = from + told.index + told[0].length; return `${code.slice(0, at)}${out.map(s => `'${s.replace(/\\/g, '').replace(/'/g, "\\'")}'`).join(', ')}, ${code.slice(at)}`; }
  return out.length ? `${code.slice(0, to).replace(/[\s,]+$/, '')}, story: [${out.map(s => `'${s.replace(/\\/g, '').replace(/'/g, "\\'")}'`).join(', ')}] ${code.slice(to)}` : code;
}
export const FAULTS = `Name what is wrong with it, at most six faults, the one that costs the picture most first, one short line each. Go through these in turn: (1) what you asked for that is not there or not happening (who does what with what); (2) the features by which anybody knows such a thing, that are missing or wrong in shape or marking; (3) proportion: which part is too large, small, long, short, thick or thin beside the others, and by about how much; (4) what is broken, floats, goes through something else or is held by nobody; (5) what is plain where a close look at the real one shows detail; (6) what is turned away, cut off, too small, too dark or bare. For each say where in the picture it is and what should be there instead. No praise, and nothing you are not sure to see.

Then four marks from 0 to 10, each on a line of its own, beside what a good professional would have handed over:
LIKENESS: is the main subject known at once for what it is, right in shape and proportion?
THERE: is everything that was asked for there and happening?
SOUND: is nothing broken, floating, buried or going through something else?
PICTURE: is it large enough, well lit, rich and finished?`;
/** What such a reply gives a picture, from 0 to 55: likeness counts most. Of two pictures of one request a mark or more apart (58 of them, marked blind by a much stronger judge) this puts
 * Haiku 4.5 right in 2 of 3 and wrong in 1 of 4, and Sonnet 4.6 right in 4 of 5; asked which of two is better, both favour the one they are shown last. */
/** Asked as well of a scene that is to move, of which six moments are shown: a still says nothing of it. */
const GOES = `\n\nIt is to move, and the small pictures are moments of it in their order. Look from one to the next: does what you asked for move at all, and as it does in life (legs in their order, a foot that stays where it is put, weight, wings that beat, wheels that turn as far as they roll)? Does anything jump, slide, tear or stand still that should not? Name that among the faults, and add a fifth line:\nMOVES: does it move as was asked, and as it would?`;
export function marksOf(said: string, moving = false): number | null { const m = moving ? Number(/MOVES[^0-9\n]{0,40}(\d+(?:\.\d)?)/.exec(said)?.[1] ?? 0) : 0, q = ['LIKENESS', 'THERE', 'SOUND', 'PICTURE'].map(k => Number(new RegExp(`${k}[^0-9\\n]{0,40}(\\d+(?:\\.\\d)?)`).exec(said)?.[1] ?? NaN)); return q.every(v => v >= 0) ? 2 * Math.min(10, q[0]) + 1.5 * Math.min(10, q[1]) + Math.min(10, q[2]) + Math.min(10, q[3]) + 1.5 * Math.min(10, m) : null; }
/** The reference book (shared/cookbook.ts): a build is shown the names in it, group by group, and gets the few lines that are nearest to what it needs. A small model knows what a cow looks
 * like and not how the kit wants it said; one line about another cow tells it. */
/** What else a page is called by who needs it. */
const LIKE: Record<string, string> = { animals: 'bodies|body|animal|creatures?|mammals?|beasts?|pets?', people: 'person|persons|humans?|figures?', birds: 'bird', fish: 'fishes|sea life|marine', insects: 'insect|bugs?|spiders?|crabs?|lobsters?|crayfish|prawns?|shrimps?|scorpions?|crustaceans?|arachnids?|centipedes?|beetles?|butterfl(?:y|ies)|bees?', nature: 'land|landscape|terrain|plants|trees|water|sky|weather', flowers: 'flower|blossoms?', places: 'place|rooms?|interiors?|furniture|streets?|structures?', buildings: 'building|houses?|architecture', vehicles: 'vehicle|cars?|trains?|bicycles?', craft: 'crafts|boats?|ships?|aircraft|aeroplanes?|airplanes?', things: 'thing|objects?|machines?|tools?|props?' };
/** Whether one thing is asked for by itself, with nothing round it. */
export const byItself = (brief: string): boolean => /\b(?:by itself|on its own|isolated|no (?:background|scene|scenery|surroundings|setting|environment)|without (?:a |any )?(?:background|scene|scenery|surroundings|setting|environment)|nothing (?:else|around it|round it)|(?:just|only|nothing but) (?:the|a|an|one) (?:[\w'-]+ ){0,4}[\w'-]+\s*(?:[.,;:!]|$)|(?:game|3d) asset|asset for|single (?:object|model|prop)|product (?:shot|render|model)|turntable)/i.test(brief);
/** The steps that are answered with a program or changes to one; the others are questions. */
const WRITES = new Set(['first', 'mend', 'look', 'change', 'checks', 'form']);
const NEAREST = 6, SOMEBODY = /\b(she|he|her|his|him|man|men|woman|women|boys?|girls?|child|children|people|person|couple|family|lady|gentleman|baby|crowd|(?:danc|sing|farm|work|paint|play|fight|bak|teach|driv|garden|fire)er|soldier|sailor|king|queen|doctor|nurse|chef|[a-z]+(?:keeper|smith|maker|monger|wright))\b/i;
const EDITS = `Reply with nothing but edits, one \`\`\`edit block for each place: the line that changes as it stands in the program, copied exactly, then a line =====, then what takes its place. One or two lines a block, in which something changes: never copy lines that stay as they are, and never the program. A new call goes in behind a line that is repeated. Two lines that read the same are told apart by the line before them.`;

/** The program in a reply: its longest fenced block, or the reply itself when it is nothing but a program. */
export function programIn(reply: string): string | null {
  const blocks = [...reply.matchAll(/```(?:js|javascript|ts|typescript|mjs)?[ \t]*\r?\n([\s\S]*?)(?:\r?\n```|$)/g)].map(m => m[1]).filter(b => /export\s+default/.test(b)).sort((a, b) => b.length - a.length);
  if (blocks.length) return blocks[0]; const bare = reply.indexOf('import * as THREE'), at = bare >= 0 ? bare : reply.search(/export\s+default\s+(async\s+)?function/); return at >= 0 && !/```edit/.test(reply) ? reply.slice(at).replace(/\n```[\s\S]*$/, '') : null;
}
const squeeze = (s: string) => s.replace(/\s+/g, ' ').trim();
/** The edits of a reply put into a program: found word for word, or else by their words with the spaces between them left out of it. */
export function applyEdits(program: string, reply: string): { code: string; done: number; lost: string[] } {
  let code = program, done = 0; const lost: string[] = [];
  for (const m of reply.matchAll(/```edit[ \t]*\r?\n([\s\S]*?)\r?\n?```/g)) {
    const cut = /\r?\n?={4,}[ \t]*(?:\r?\n|$)/.exec(m[1]); if (!cut) { lost.push(m[1].split('\n')[0].slice(0, 80)); continue; } const from = m[1].slice(0, cut.index); let to = m[1].slice(cut.index + cut[0].length);
    if (!from.trim()) { const end = code.search(/\n[ \t]*(await\s+solve\(\)|photo\()/); if (end > 0 && to.trim()) { code = `${code.slice(0, end)}\n${to}${code.slice(end)}`; done++; } continue; }
    // Word for word; or else by its words and signs with whatever spaces stand between them here. What stands in two places is asked for again.
    let at = code.indexOf(from), long = from.length, many = at >= 0 && code.indexOf(from, at + 1) >= 0;
    if (at < 0) { const signs = from.match(/[\w$.#-]+|[^\s\w$.#-]/g) ?? [], like = new RegExp(signs.map(s => s.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&')).join('\\s*'), 'g'), found = signs.length ? [...code.matchAll(like)] : []; if (found.length) { at = found[0].index; long = found[0][0].length; many = found.length > 1; to = to.trimStart(); } }
    if (at < 0 || many) { lost.push(from.trim().split('\n')[0].slice(0, 80)); continue; } code = code.slice(0, at) + to + code.slice(at + long); done++;
  }
  return { code, done, lost };
}
/** The sentences a program tells in its photo(), and the program without them. */
const STORY = /,?\s*\bstory\s*:\s*\[((?:[^[\]'"`]|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)*)\]/;
export const storyOf = (code: string): string[] => [...(STORY.exec(code)?.[1] ?? '').matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g)].map(q => q[2].replace(/\\(['"`])/g, '$1'));
/** Edits to a program that was given sentences after it was written (telling): a line is found as its author knows it, without them, and they are there again afterwards. */
export function edited(program: string, reply: string): { code: string; done: number; lost: string[] } {
  let e = applyEdits(program, reply); const told = storyOf(program); if (!told.length) return e;
  if (e.lost.length) { const b = applyEdits(program.replace(STORY, ' '), reply); if (b.lost.length < e.lost.length) e = b; }
  return e.done && !storyOf(e.code).length ? { ...e, code: telling(e.code, told) } : e;
}

/** The same, and what would break the program is left out: one bracket too few in the third of four edits cost the other three, and the look at the picture they came from. */
export async function soundly(program: string, reply: string): Promise<{ code: string; done: number; lost: string[] }> {
  const all = edited(program, reply); if (!all.done || !(await syntaxAt(all.code))) return all; let code = program, done = 0; const lost = [...all.lost];
  for (const block of reply.match(/```edit[ \t]*\r?\n[\s\S]*?\r?\n?```/g) ?? []) { const e = edited(code, block); if (!e.done) continue; if (await syntaxAt(e.code)) { lost.push(block.split('\n')[1]?.trim().slice(0, 80) ?? ''); continue; } code = e.code; done += e.done; }
  return done ? { code, done, lost } : all;
}

/** What a reply changes in a program, said by name (changes.ts) or line by line; what would break it is left out, and the sentences the harness told it with stay. */
export async function altered(program: string, reply: string): Promise<{ code: string; done: number; lost: string[] }> {
  let named = changes(program, reply); if (!named.done && !named.lost.length) return soundly(program, reply);
  if (named.done && (await syntaxAt(named.code))) { const said = [...reply.matchAll(/```[a-z]*[ \t]*\r?\n([\s\S]*?)(?:\r?\n```|$)/g)].map(m => m[1]).filter(b => !/export\s+default/.test(b)).join('\n'); let code = program, done = 0; const lost = [...named.lost]; for (const c of callsIn(said)) { const e = changes(code, `\`\`\`js\n${said.slice(c.from, c.to)}\n\`\`\``); if (!e.done) continue; if (await syntaxAt(e.code)) lost.push(c.id ?? c.name); else { code = e.code; done += e.done; } } named = { code, done, lost }; }
  if (/```edit/.test(reply)) { const e = await soundly(named.code, reply); if (e.done) named = { code: e.code, done: named.done + e.done, lost: [...named.lost, ...e.lost] }; }
  const told = storyOf(program); return told.length && !storyOf(named.code).length ? { ...named, code: telling(named.code, told) } : named;
}
/** A program whose photograph is taken from that side: `side` is the member it already has, or a new one. */
export function seenFrom(code: string, side: number, high: boolean): string {
  const call = /\bphoto\(\s*(?:(['"`])[\w-]+\1\s*,\s*)?\{/.exec(code); if (!call) return code; const at = call.index + call[0].length, rest = code.slice(at), put = (r: string, name: string, value: string): string => { const m = new RegExp(`^((?:[^{}\\[\\]'"\`]|\\[[^\\]]*\\]|'[^']*'|"[^"]*"|\`[^\`]*\`)*?[\\s,{]|)${name}\\s*:\\s*(?:'[^']*'|"[^"]*"|-?[\\w.]+)`).exec(r); return m ? `${m[1]}${name}: ${value}${r.slice(m[0].length)}` : ` ${name}: ${value},${r}`; };
  const turned = put(rest, 'side', String(side)); return `${code.slice(0, at)}${high ? put(turned, 'height', "'high'") : turned}`;
}
/** Where a picture is taken from beside where the program takes it: round to both sides, and from higher up. */
const ROUND: { round: number; high?: boolean }[] = [{ round: 38 }, { round: -38 }, { round: 76 }, { round: -76 }, { round: 14, high: true }];

interface Standing { code: string; rev: number; png: string | null; /** Moments of what moves, in their order. */ moments?: { at: number; png: string }[]; /** The same, smaller: enough to tell which of two is better. */ small?: string | null; failing: string[]; /** Nothing but ground and sky is in its picture. */ empty?: boolean; /** What is where in its picture, measured (page/pictured.ts). */ seen: string[]; /** What the kit did not know or took otherwise than it was written. */ put: string[]; /** How large it is, by its parts. */ sizes?: string[]; /** What is seen to move in it and what stays as it is, measured. */ going?: string; /** From behind, where it is one thing by itself. */ back?: string | null; /** Where everything in it stands, and what of it nobody sees. */ stands?: { name: string; unseen: boolean; line: string }[] }
/** What a check says, for a program that describes: it is offered no exception to write, only what would put it right. */
export const plainly = (message: string): string => message.replace(/,? or (if (?:it is|they are) mounted, )?declare arm\.allow\.(\w+)\([^)]*\)/g, (_, hung: string | undefined, kind: string) => (hung ? ', or put its back against a wall' : kind === 'floating' ? ', or give it air: true if it is really meant to be in the air' : ''));
/** Whether nothing but ground and sky is in the picture, by what the checks say: whatever else was done for it, nobody got what they asked for. */
export const showsNothing = (gates: { gate: string; ok: boolean; message?: string }[]): boolean => gates.some(g => !g.ok && g.gate === 'frame' && /objects other than the ground fill/.test(g.message ?? ''));
/** How often an empty picture is mended after everything else, over the once that any check that fails is. */
const EMPTY_TOO = 2;
/** What was measured wrong in a version, as one number: what fails, what was to be so and is not, what the picture is of being small, hidden or turned away, things that are not in it, bareness, bad light. */
export const trouble = (x: { failing: string[]; seen: string[] }): number => 3 * Math.min(4, x.failing.length) + x.seen.reduce((n, l) => { const main = /what photo\(\) is of/.test(l), hid = Number(/(\d+)% of it hidden/.exec(l)?.[1] ?? 0); return n + (/^NOT MADE/.test(l) ? 2.5 : /^NOT SO/.test(l) ? 2 : /NOT IN THE PICTURE|NOT TO BE SEEN/.test(l) ? (main ? 4 : 1) : /^BARE/.test(l) ? 1 : /hand is empty/.test(l) ? 1 : /^light:/.test(l) ? 1.5 : main ? (hid > 35 ? 3 : 0) + (/SMALL/.test(l) ? 2 : 0) + (/seen from behind/.test(l) ? 1 : 0) + (/cut off/.test(l) ? 0.5 : 0) : hid > 70 ? 0.5 : 0); }, 0);
/** Whether what goes by this name in the program is named in the request: by its last word, which says what it is ("garden-bench" is a bench, and no garden). */
export function namedIn(name: string, brief: string): boolean { const w = name.replace(/[-_\d]+/g, ' ').trim().split(/\s+/).pop() ?? ''; return w.length > 2 && askedFor(w, brief); }
const GOING = /\b(?:bounc|roll|fall|drop|swing|turn|spin|rotat|tip|toppl|pour|flap|flutter|sway|wav|waddl|walk|run|trot|gallop|crawl|creep|slid|hop|jump|climb|fly|flies|drift|rock|puff|billow|tick|clos|open|curl)\w*/;
/** Of what stands still, the first thing that the request itself has going: "a ball bounces", "its gears turning". What is between the two words names nothing else. */
export function stoodStill(brief: string, still: string[]): string | null {
  const words = brief.toLowerCase().match(/[a-z]+|[,.;]/g) ?? []; for (const name of still) { const w = stem(name.replace(/[-_\d]+/g, ' ').trim().split(/\s+/).pop() ?? ''); if (w.length < 3) continue; for (let i = 0; i < words.length; i++) if (stem(words[i]) === w) { const next = words.slice(i + 1, i + 3), stop = next.findIndex(x => /^(?:[,.;]|and|on|in|at|by|from|under|over|beside|with|of|to|into|is|are|being)$/.test(x) && !/^(?:is|are|being|and)$/.test(x)), near = stop < 0 ? next : next.slice(0, stop); if (near.some(x => GOING.test(x))) return name; } } return null;
}
/** What they asked for and the kit made far smaller or larger than it was written: where that was a guess, whoever wrote it says so. */
export const shrunk = (notes: string[], brief: string): string[] => notes.flatMap(n => { const m = /^put right: (?:thing "([^"]+)"|([\w-]+)):/.exec(n), k = /(\d+(?:\.\d+)?) times (smaller|larger)/.exec(n), name = m?.[1] ?? m?.[2]; return name && k && Number(k[1]) >= 2.5 && namedIn(name, brief) ? [`NOT SO: ${name} was made ${k[1]} times ${k[2]} than it was written; if it is the wrong size now, give real: [wide, high, deep] for all of it, and parts that add up to that`] : []; }).slice(0, 2);
/** Of what was measured in a picture, what somebody would object to. */
const amiss = (seen: string[]): string[] => seen.filter(l => /NOT MADE|NOT SO|NOT IN THE PICTURE|NOT TO BE SEEN|SMALL|BARE|cut off|hidden|hand is empty|seen from behind|^light:/.test(l));

export async function described(c: DescribedContext): Promise<{ stop: Stop; usage: Usage; error?: string }> {
  const s = c.session; s.described = true; s.goes = c.moving ? c.brief : null; const total = noUsage(), started = Date.now(), minutes = () => (Date.now() - started) / 60000; let error: string | undefined, pages: string[] = [], system = '';
  const over = (): Stop | null => (c.shouldStop() ? 'stopped' : total.turns >= c.budget.maxTurns ? 'turns' : minutes() >= c.budget.maxMinutes ? 'time' : total.input + total.output >= c.budget.maxTokens ? 'tokens' : null);
  const refs = s.references(), size = s.referenceSize(), shape = s.shape ?? (size ? size.width / size.height : 1.5); s.shape = shape; const refPart: Part[] = !c.sees ? [] : (refs.length ? refs.slice(-4).map(f => readFileSync(f).toString('base64')) : c.pictures ?? []).map(picture);
  const unseen = !c.sees && (refs.length || c.pictures?.length) ? '\n\nA picture came with it, but this run cannot see pictures: go by the words. The harness holds every run against the picture and its REFERENCE lines say where the two differ.' : '';
  const reply = async (kind: string, sys: string, messages: Message[]): Promise<string | null> => {
    if (over()) return null; let t: Turn; try { t = await chatWithRetry(c.client, { system: sys, messages, ...(WRITES.has(kind) ? { writes: true } : {}), ...(c.maxOutput ? { maxTokens: c.maxOutput } : {}) }, { waits: c.retryWaits, log: c.log, shouldStop: c.shouldStop }); } catch (e) { error = String((e as Error)?.message ?? e); c.log({ event: kind, error: error.slice(0, 200) }); return null; }
    count(total, t); c.log({ event: 'turn', n: total.turns, about: kind, text: t.text, calls: [], stop: t.stop, usage: t.usage }); return t.stop === 'refusal' ? null : t.text;
  };
  const ended = (stop: Stop) => ({ stop: error ? 'error' as const : over() ?? stop, usage: { ...total, minutes: minutes() }, error });

  /** The picture that would be handed over, in its own shape. */
  const shoot = async (pixels = 780_000): Promise<string | null> => { try { const p = await s.ensurePage(), h = Math.round(60 / shape), wide = Math.round(Math.sqrt(pixels * shape)), r = await p.call('referenceFrame', refs.length ? readFileSync(refs.at(-1)!).toString('base64') : WHITE, 60, Math.max(8, h), wide); return r.png.replace(/^data:image\/png;base64,/, ''); } catch { return null; } };
  /** Moments of a scene that is to move, small, over its first round. */
  const moments = async (): Promise<{ at: number; png: string }[]> => { if (!c.moving || !c.sees) return []; const p = await s.ensurePage(), out: { at: number; png: string }[] = []; try { for (const at of await p.call('moments', 6, 9)) { await p.call('renderAt', at); const png = await shoot(130_000); if (png) out.push({ at, png }); } } catch { /* what there is */ } finally { await p.call('renderAt', 0).catch(() => null); } return out; };
  /** What is wrong with its movement, by looking at it go: nothing moves, or nobody would see it. What goes and what stands still is kept for whoever judges it. */ let going = '';
  const still = async (): Promise<string[]> => { if (!c.moving) return []; try { const p = await s.ensurePage(); if (!(await p.call('renderAt', 0)).moves) { going = ''; return ['NOT SO: it is to move, and nothing in it does (move: in the call that makes it, or arm.sdk.animate())']; } const q = await p.call('stirs', shape); going = q.line; if (q.fault) return [`NOT SO: ${q.fault}`]; const stands = stoodStill(c.brief, q.still ?? []); return stands ? [`NOT SO: they asked that ${stands} moves, and it is what stands still (move: in the call that makes it)`] : []; } catch { return []; } };
  /** What stands before the thing the picture is of, and nobody asked for: it is not enough to say how much it hides. */
  const strays = (lines: string[]): string[] => lines.map(l => { const m = /what photo\(\) is of\).*?(\d+)% of it hidden behind ([\w-]+)/.exec(l); return m && Number(m[1]) >= 15 && !speaksOf(`${c.brief} ${c.change ?? ''}`, m[2]) ? `${l} (nobody asked for ${m[2]} there: take it away, or put it where it covers nothing)` : l; });
  /** One thing by itself is seen from behind as well. */
  const lone = !c.change && byItself(c.brief), behind = async (): Promise<string | null> => { if (!lone || !c.sees) return null; try { const h = Math.round(Math.sqrt(260_000 / shape)), q = await (await s.ensurePage()).call('round', 160, Math.round(h * shape), h); return q ? q.replace(/^data:image\/png;base64,/, '') : null; } catch { return null; } };
  /** How large what the picture is of came out, by its parts, and where everything stands; as it was last measured. */ let sized: string[] = [], stood: NonNullable<Standing['stands']> = [];
  const measured = async (): Promise<string[]> => { try { const q = await (await s.ensurePage()).call('pictured', shape); sized = q.sizes; stood = q.stands ?? []; return [...strays(q.lines), ...await still()]; } catch { return []; } };
  /** What they asked for by name, was made, and is in the picture at no moment of it: whatever else is right, it is not what they asked for. */
  const outOfSight = async (): Promise<string[]> => {
    if (c.change) return []; const asked = stood.filter(q => q.unseen && namedIn(q.name, c.brief)); if (!asked.length || !c.moving) return asked.map(q => q.line);
    try { const p = await s.ensurePage(); let left = asked; try { for (const at of await p.call('moments', 4, 6)) { if (!left.length) break; await p.call('renderAt', at); const now = new Map(((await p.call('pictured', shape)).stands ?? []).map((q: { name: string; unseen: boolean }) => [q.name, q.unseen])); left = left.filter(q => now.get(q.name) !== false); } } finally { await p.call('renderAt', 0).catch(() => null); } return left.map(q => q.line); } catch { return []; }
  };
  const changed = (notes: string[]): string[] => notes.filter(n => /^put right: /.test(n)).map(n => n.slice(11, 250)).slice(0, 7);
  const lacks = (code: string): string[] => (c.change ? [] : absent(c.brief, code)).map(n => `NOT MADE: they ask for "${n}", and nothing in the program is called so; if it is there under another name, leave it; if not, make it`);
  // The form of every thing the program only says the looks of, modelled by itself and once for all versions (forms.ts); one whose own program stopped is asked for again.
  const made = new Map<string, Form>(), left = { n: c.keen ? 7 : 6 }; let loose = false;
  const run = async (plain: string): Promise<{ ran: boolean; st: Standing; said: string }> => {
    const ask = (words: string): Promise<string | null> => reply('form', MODELLER, [{ role: 'user', parts: [text(words)] }]), with1 = await formed(plain, { brief: c.change ? `${c.brief} (${c.change})` : c.brief, ask, made, left, loose }); if (with1.asked.length) c.log({ event: 'forms', of: with1.asked });
    const r = await tried(with1.code), hurt = over() ? new Map<string, string>() : hurtOf(r.notes); if (!hurt.size) return r; const again = await formed(with1.code, { brief: c.brief, ask, made, left, loose, hurt }); if (!again.asked.length) return r; c.log({ event: 'forms', of: again.asked, again: true }); const r2 = await tried(again.code); return r2.ran || !r.ran ? r2 : r;
  };
  const tried = async (code: string): Promise<{ ran: boolean; st: Standing; said: string; notes: string[] }> => {
    const r = await (c.around ?? (<T>(w: () => Promise<T>) => w()))(() => s.run(code, { seed: c.seed ?? 1 })), failing = r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${plainly(g.message ?? '').slice(0, 420)}`), put = r.notes.filter(n => n.startsWith('put right')).slice(0, 6), own = s.program(r.revision); if (r.facts) { const [bad] = await still(); if (bad) failing.unshift(/nothing in it does/.test(bad) ? 'moves: it is to move, and nothing in it does; say it in the call that makes what moves (move: ..., as the page on MOVEMENT has it)' : `moves: ${bad.slice(8)}`); }
    const seen = r.facts ? [...lacks(own), ...shrunk(r.notes, c.brief), ...await measured()] : []; if (r.facts) for (const l of (await outOfSight()).slice(0, 2)) failing.unshift(`shown: they asked for it and nobody sees it. ${l}`);
    c.log({ event: 'tool', name: 'arm_run', isError: !r.facts, text: r.digest.slice(0, 6000), images: 0, revision: r.revision }); c.passed?.();
    const slow = !r.facts && failing.some(f => /timed out after/.test(f));   // no fault of the program's words: it asks for more than can be measured in the time
    return { notes: r.notes, ran: !!r.facts, st: { code: own, rev: r.revision, png: r.facts && c.sees ? await shoot() : null, small: r.facts && c.sees ? await shoot(360_000) : null, moments: r.facts ? await moments() : [], failing, empty: showsNothing(r.gates), seen, sizes: sized, stands: stood, put: changed(r.notes), ...(going ? { going } : {}), ...(lone && r.facts ? { back: await behind() } : {}) }, said: slow ? 'It is right as it is written, but there is too much of it to be made and measured in the time there is. Take what is heaviest and ask for less of it (fewer copies, a smaller amount, less far), and leave everything else exactly as it is.' : [...failing.map(f => `FAIL ${f}`), ...put].join('\n') };
  };

  /** One version from nothing: the program, and its mending until it runs. */
  const opened = (n: number): Message[] => {
    const other = n > 1 ? `\n\nSomebody else has made a version already, which you do not see. Make yours differ in what is up to you: another moment, another side, other surroundings or light, as good as you can.` : '';
    return [{ role: 'user', parts: [text(`THE REQUEST: ${c.brief}${c.movement ?? ''}${lone ? '\n\nThey want this one thing BY ITSELF: no room, no land, no furniture and nobody round it, only the plain ground of a studio. It is turned round and looked at from every side, so its back, its sides and its top are made as well as its front.' : ''}${refPart.length ? `\n\nThe picture${refPart.length > 1 ? 's' : ''} that came with it ${refPart.length > 1 ? 'are' : 'is'} below${refPart.length > 1 ? '; the last is the one to match' : ''}: make what it shows, seen from where it was taken, with its proportions, colours and light.` : ''}${unseen}${other}\n\nFirst a plan, in at most ${built.length ? 260 : 230} words. KNOWN BY: the four or five things by which anybody knows the main subject at a glance (its build, its markings and colours, the parts nothing else has), each with the member of the call that makes it. ${built.length ? 'BASE: the line of the reference book the main subject starts from, and what you change in it so that it becomes this one, part by part and with the numbers; then the lines the other things start from. ' : ''}MEASURES: how large the real one is, in metres, as a reference book or a shop gives it, and how large its main parts are beside the whole; the numbers in the program follow from these. CLOSE UP: five small things that a close look at the real one shows, and what makes each. HAPPENING: what goes on, in a sentence or two, and what touches what when it does: hands and what they hold or do, the end of a tool and its work, mouths, feet, what somebody sits or leans on (each of these goes into photo's touches).${c.moving ? ' MOVES: it is to move: each thing that moves, how, and the move: that does it.' : ''} WHERE: the place it goes on in, which is made too (room(), street(), land()); the plain ground of a studio is for a single object. THINGS: every other thing, one line each: the call that makes it, how large, where it stands (x right, z nearer to the viewer, minus z farther away). Then the light, and from where it is seen. After it the whole program in one \`\`\`js block that does what the plan says, and nothing more.`), ...refPart] }];
  };
  const draft = async (talk: Message[], opening: string | null): Promise<{ st: Standing; talk: Message[] } | null> => {
    let says: string[] = [], stands: Standing | null = null;
    for (let k = 0; k < 4; k++) {
      const said = k || opening === null ? await reply(k ? 'mend' : 'first', system, talk) : opening; if (said === null) return null; talk.push({ role: 'assistant', text: said, calls: [] });
      const last = k && s.revisions().length ? s.program(s.revisions().at(-1)!) : '', code = programIn(said) ?? (last ? (e => (e.done ? e.code : null))(await altered(last, said)) : null), page = turned(said, code);
      if (page) { talk.push({ role: 'user', parts: [text(`${newly()}Now answer with the whole program in one \`\`\`js block.`)] }); continue; }
      if (!code) { talk.push({ role: 'user', parts: [text('There is no program in that. Answer with the whole program in one ```js block.')] }); continue; }
      if (!k) says = happenings(c.brief, said); const r = await run(telling(code, says));
      // One that stands still is asked for its movement before anybody looks at it: that is a few lines, and a still says nothing of it.
      if (r.ran && c.moving && !stands && k < 3 && r.st.failing.some(f => f.startsWith('moves:'))) { stands = r.st; talk.push({ role: 'user', parts: [text(`${newly()}It runs, and nothing in it moves. It is to move: they asked for "${c.brief}". Say of everything that moves in that how it does, in the call that makes it (move: ..., as the page on MOVEMENT has it), and leave the rest as it is. ${EDITS}`)] }); continue; }
      if (r.ran) return { st: r.st, talk };
      talk.push({ role: 'user', parts: [text(`${newly()}It does not run.\n${r.said}\n\nPut that right. ${EDITS}`)] });
    }
    return stands ? { st: stands, talk } : null;
  };
  /** What whoever asked says of a version's picture, who has not seen how it is made, and what they give it. Asked once for each. */
  type Word = { faults: string | null; marks: number | null; /** What it is given for everything that was asked for being there and happening, from 0 to 10. */ there: number; /** Of the faults named before, how much is put right: one for each, a half for what is so in part. */ right: number }; const words = new Map<number, Word>(), nothing: Word = { faults: null, marks: null, there: 10, right: 0 };
  const heard = async (x: Standing, before: string[] = []): Promise<Word> => {
    const had = words.get(x.rev); if (had) return had; if (!x.png) return nothing;
    const said = await reply('critic', CRITIC, [{ role: 'user', parts: [text(`You asked for: ${c.brief}`), ...(refPart.length ? [text('This is the picture it was to match:'), refPart.at(-1)!] : []), text('This is what came:'), picture(x.png), ...(x.back ? [text('And from behind:'), picture(x.back)] : []), ...(x.moments?.length ? [text('And as it moves:'), ...x.moments.flatMap(m => [text(`${m.at.toFixed(1)} s`), picture(m.png)]), ...(x.going ? [text(`Measured: ${x.going}.`)] : [])] : []), text(`${before.length ? `Of an earlier version of it you said:\n${before.map((l, i) => `${i + 1}. ${l}`).join('\n')}\nAnswer first for each of these, on a line of its own, whether it is put right in this picture, by what you see in it: "RIGHT 1: yes", "RIGHT 1: partly" or "RIGHT 1: no". Then judge this picture for itself.\n\n` : ''}${c.moving ? `${FAULTS}${GOES}` : FAULTS}`)] }]); if (said === null) return nothing;
    const faults = said.split('\n').filter(l => !/^\W*(LIKENESS|THERE|SOUND|PICTURE|MOVES|RIGHT\s*\d)\b/.test(l)).join('\n').trim().slice(0, 2600), right = before.reduce((n, _l, i) => { const a = new RegExp(`RIGHT\\W*${i + 1}\\W+(yes|partly|no)\\b`, 'i').exec(said)?.[1]?.toLowerCase(); return n + (a === 'yes' ? 1 : a === 'partly' ? 0.5 : 0); }, 0), w: Word = { faults: faults || null, marks: marksOf(said, c.moving), there: Number(/THERE[^0-9\n]{0,40}(\d+(?:\.\d)?)/.exec(said)?.[1] ?? 10), right }; words.set(x.rev, w); c.log({ event: 'marks', revision: x.rev, marks: w.marks, ...(before.length ? { right, of: before.length } : {}) }); return w;
  };
  const facts = (x: Standing): string => { const l = amiss(x.seen); return l.length ? ` (measured in it: ${l.slice(0, 5).join('. ')})` : ''; };
  /** Whether one version is better than another: by what they are given, and by what was measured in them. An answer to faults that were named has the benefit of the doubt. */
  const better = async (now: Standing, next: Standing, answers: string[] | null = null): Promise<boolean> => {
    if (!now.png || !next.png) return next.failing.length <= now.failing.length; if (now.png === next.png) return next.failing.length < now.failing.length;
    if (answers && !answers.length && !c.keen && !c.change) return trouble(next) < trouble(now);
    if (!c.change) {
      const a = (await heard(now)).marks, w = await heard(next, answers ?? []), b = w.marks, off = (x: Standing) => 2.5 * Math.min(3, x.failing.length) + 1.5 * Math.min(3, x.seen.filter(l => /^NOT SO|NOT IN THE PICTURE/.test(l)).length); if (a === null || b === null) return next.failing.length <= now.failing.length;
      return b - off(next) + 3 * w.right > a - off(now) - (answers && !answers.length ? 2 : 0);   // what was missing and is there now may cost a little elsewhere
    }
    // After a change the two are held side by side, told in no fixed order: is it done, and is the rest as it was? What is new has to win twice.
    for (const swap of [false, true]) {
      const [a, b] = swap ? [next, now] : [now, next], said = await reply('review', 'You judge pictures of 3D scenes for the person who asked for them. You are hard to please and fair.', [{ role: 'user', parts: [text(`The request: ${c.brief}\nThen they asked: ${c.change}`), ...(refPart.length ? [text('The picture to match:'), refPart.at(-1)!] : []), text(`Picture 1:${facts(a)}`), picture(a.small ?? a.png!), text(`Picture 2:${facts(b)}`), picture(b.small ?? b.png!), text('Which is the better picture of what was asked for: the one with what was asked in it, whole and well placed, believable, finished? Answer with its number first, 1 or 2, then one short sentence why.')] }]);
      const pick = /\b([12])\b/.exec(said ?? '')?.[1]; if (!pick || (pick === '1') !== swap) return false;
    }
    return true;
  };

  /** From which side the picture is best taken, chosen among small views of the scene that stands: guessed before there was anything to see, the blade of a plough hid the plough. Asked twice, in another order, for a small model leans to where it looks first;
   * the camera goes only where both answers send it. */
  const placed = async (x: Standing): Promise<Standing> => {
    if (!x.png || !c.keen || refPart.length || c.moving || over()) return x;   // one without a keen eye takes whichever stands first, or third, whatever it shows (Haiku 4.5: in four of its first five answers)
    const h = Math.round(Math.sqrt(66_000 / shape)), v = await (async () => { try { return (await (await s.ensurePage()).call('views', ROUND, Math.round(h * shape), h)).map(q => ({ ...q, png: q.png.replace(/^data:image\/png;base64,/, '') })); } catch { return []; } })(); if (v.length < 2) return x; const picks: number[] = [];
    for (const order of [v.map((_, i) => i), v.map((_, i) => (i + Math.ceil(v.length / 2)) % v.length).reverse()]) {
      const said = await reply('view', CRITIC, [{ role: 'user', parts: [text(`You asked for: ${c.brief}\n\nThe same scene, taken from ${v.length} places:`), ...order.flatMap((i, k) => [text('ABCDEFGH'[k]), picture(v[i].png)]), text('Which one do you take? The one in which the main thing is known at once and seen from the side that tells most of it, what it does and everything you asked for can be seen, and nothing stands in the way. Answer with its letter first, then why in a few words.')] }]), k = /\b([A-H])\b/.exec(said ?? '')?.[1]; if (!k || !order['ABCDEFGH'.indexOf(k)] && order['ABCDEFGH'.indexOf(k)] !== 0) return x; picks.push(order['ABCDEFGH'.indexOf(k)]);
    }
    c.log({ event: 'view', of: v.map(q => `${q.side}${q.high ? ' high' : ''}`), picks }); if (picks[0] !== picks[1] || picks[0] === 0) return x; const to = v[picks[0]], r = await run(seenFrom(x.code, to.side, to.high)); if (r.ran && r.st.failing.length <= x.failing.length && trouble(r.st) <= trouble(x) + 1) { const a = words.get(x.rev)?.marks ?? null, b = a === null ? null : (await heard(r.st)).marks; if (a === null || b === null || b > a - 3) return r.st; } if (s.standing() !== x.rev) await s.revert(x.rev); return x;
  };

  /** The pages this scene needs, named by the model from their titles: a goat on a rock needs none on vehicles, and pays for none. */
  const read = async (program: string): Promise<void> => {
    const names = Object.keys(PAGES).filter(n => n !== LAST && n !== BOOKISH), had = pagesOf(program); let more: string[] = [];
   
    if (names.length > 3) {
      const said = await reply('pages', 'You plan 3D scenes.', [{ role: 'user', parts: [text(`${c.change ? `A scene that stands was asked for so: ${c.brief}\nNow they ask: ${c.change}` : `The request: ${c.brief}`}\n\nThese pages say how to describe things:\n${names.map(n => `${n}: ${PAGES[n].about}`).join('\n')}\n\nThere is a reference book too, in which these have been worked out and can be looked up:\n${SHELF}\n\nAnswer in two lines and nothing else.\nPAGES: the names of the pages that ${c.change ? 'the change needs' : 'the scene needs, with everything that should be round the subject'}\nLOOK UP: up to ${NEAREST} pairs, what ${c.change ? 'the change brings' : 'the scene has'} -> the name in the lists above of what is built most like it, copied exactly. ${c.change ? '' : 'First the main subject, then what stands round it. '}What is asked for itself is seldom in the lists, and a name that is not in them helps nobody: then take the nearest in build that is, whatever it is for (unicycle -> bicycle; sphinx -> lion lying; samovar -> lever coffee machine); or none`), ...refPart] }]);
      const [first, kin] = ((s: string) => { const at = s.search(/LOOK\s*UP/i); return at < 0 ? [s, ''] : [s.slice(0, at), s.slice(at)]; })(said ?? ''); more = names.filter(n => new RegExp(`\\b(?:${n}${LIKE[n] ? `|${LIKE[n]}` : ''})\\b`, 'i').test(first.replace(/\([^)]*\)/g, ''))); if (more.includes('buildings')) more.push('places');   // what it shows is made with the calls that page tells of
      built = lookUp(kin, NEAREST); built.push(...siblings(c.change ?? c.brief, built, 2)); /* a thing that is only something like it holds the builder to that thing's parts: its own form comes out better */ built = built.filter(b => b.family !== 'things' || !/\bparts\s*:\s*\[/.test(b.code) || shows(b, kin, c.change ?? c.brief));
      // What the lines call has to be known, for the first of them at least; and somebody in the request is somebody, whatever the answer forgot.
      more.push(...pagesOf(built.slice(0, 2).map(b => b.code).join('\n')).filter(n => n !== LAST)); if (SOMEBODY.test(c.change ?? c.brief)) more.push('people');
    }
    // Nearly every scene has some object in it: that page is always there, and asked for later it would cost more than it does now.
    pages = Object.keys(PAGES).filter(n => had.includes(n) || more.includes(n) || n === 'things'); if ((!had.length && !more.length) || names.length <= 3) pages = names; tell(); c.log({ event: 'pages', pages, about: pages.map(n => PAGES[n].about), built: built.map(b => b.name) });
  };
  let built: Line[] = [];
  const tell = () => { const rest = Object.keys(PAGES).filter(n => !pages.includes(n) && n !== BOOKISH); system = `${SYSTEM}\n\n${book(pages, true)}${built.length ? `\n\nFROM THE REFERENCE BOOK, run and looked at, to start from. ${HOW}\n${built.map(shown).join('\n')}` : ''}${rest.length ? `\n\nThere are pages on other things too, not given here since this scene seemed to need none of them: ${rest.map(n => `${n} (${PAGES[n].about})`).join('; ')}. If it does, answer with the one line PAGE and its name, and you get it.` : ''}${c.moving ? `\n\n${MOVES_TOO}` : ''}`; };
  /** A page asked for, or needed by a call the program makes without having read about it: it is there from the next reply on. */
  const turned = (said: string, code: string | null): string | null => { const asked = /^\W*PAGE\W+([a-z]+)/im.exec(said)?.[1]?.toLowerCase(), want = [...(asked && PAGES[asked] ? [asked] : []), ...(code ? pagesOf(code).filter(n => n !== LAST) : [])].filter(n => !pages.includes(n)); if (!want.length) return null; pages.push(...want); due.push(...want); return asked && !code ? asked : null; };
  /** The pages that have been asked for since the last word, to go before the next one. In the instructions they would make everything that was sent so far be paid for again. */
  let due: string[] = []; const newly = (): string => { const l = due; due = []; return l.length ? `${l.map(n => `THE PAGE ON ${n} (${PAGES[n].about}):\n${PAGES[n].text}`).join('\n\n')}\n\n` : ''; };

  // ---------- a change to what stands ----------
  let now: Standing, talk: Message[];
  await read(c.change || c.stands ? (s.standing() ? s.program(s.standing()!) : '') : '');
  if (c.change) {
    const rev = s.standing(); if (!rev) return ended('gave-up'); const code = s.program(rev); known(code, made); now = { code, rev, png: c.sees ? await shoot() : null, seen: await measured(), put: [], empty: showsNothing(s.record(rev).gates), failing: s.record(rev).gates.filter(g => !g.ok).map(g => `${g.gate}: ${plainly(g.message ?? '').slice(0, 420)}`) };
    talk = [{ role: 'user', parts: [text(`A scene stands. It was asked for so: ${c.brief}\n\nIts program:\n\`\`\`js\n${folded(code, made)}\n\`\`\`${now.png ? '\n\nIts picture:' : ''}`), ...(now.png ? [picture(now.png)] : []), ...(now.seen.length ? [text(`What is where in it, by the names the program has:\n${now.seen.map(l => `- ${l}`).join('\n')}`)] : []), ...(refPart.length ? [text('Sent with the request:'), ...refPart] : []), text(`NOW THEY ASK: ${c.change}${c.movement ?? ''}${unseen}\n\nThey speak of what they see, in their own words; the program may call it something else, and may have another of the kind that is not in the picture. Find out first which one they mean. Do that, all of it, with what it brings along (winter bares the trees and changes grass, water and light; night lights every lamp and window; a bigger thing needs more room), and leave everything else exactly as it is. ${CHANGES}`)] }];
    let changed: Standing | null = null;
    for (let k = 0; k < 4 && !changed; k++) {
      const said = await reply(k ? 'mend' : 'change', system, talk); if (said === null) return ended('gave-up'); talk.push({ role: 'assistant', text: said, calls: [] });
      const base = k ? s.program(s.revisions().at(-1) ?? rev) : code, whole = programIn(said), e = whole ? null : await altered(base, said), next = whole ?? (e!.done && !e!.lost.length ? e!.code : null), page = turned(said, next);
      if (page) { talk.push({ role: 'user', parts: [text(`${newly()}${CHANGES}`)] }); continue; }
      if (!next) { talk.push({ role: 'user', parts: [text(e?.lost.length ? `Nothing in the program goes by ${e.lost.map(l => `"${l}"`).join(', ')}. Its calls are: ${callsIn(base).map(q => q.id ?? q.name).filter(n => n !== 'solve').join(', ')}. Say all your changes again, by these names.` : `There is no change and no program in that. ${CHANGES}`)] }); continue; }
      const main = /\bphoto\(\s*\{[\s\S]*?\bof\s*:\s*\[?\s*['"`]?([A-Za-z][\w-]*)/.exec(next)?.[1] ?? null, r = await run(telling(next, wanted(c.change, main), true)); if (r.ran) changed = r.st; else talk.push({ role: 'user', parts: [text(`${newly()}It does not run now.\n${r.said}\n\nPut that right. ${CHANGES}`)] });
    }
    if (!changed) { await s.revert(rev); return ended('gave-up'); } now = changed;
  } else if (c.stands && s.standing()) {
    const rev = s.standing()!, code = s.program(rev); known(code, made); now = { code, rev, png: c.sees ? await shoot() : null, seen: await measured(), put: [], empty: showsNothing(s.record(rev).gates), failing: s.record(rev).gates.filter(g => !g.ok).map(g => `${g.gate}: ${plainly(g.message ?? '').slice(0, 420)}`) };
    talk = [{ role: 'user', parts: [text(`A scene stands, not finished. It was asked for so: ${c.brief}\n\nIts program:\n\`\`\`js\n${folded(code, made)}\n\`\`\``), ...(refPart.length ? [text('Sent with the request:'), ...refPart] : [])] }, { role: 'assistant', text: 'I know it now.', calls: [] }];
  } else {
    // ---------- first versions, and the best of them ----------
    const first = await draft(opened(1), null); if (!first && (c.drafts < 2 || error || over())) return ended('gave-up'); let best = first;
    // The others are asked for all at once, when the first has left the instructions in the provider's cache, and tried one after another.
    // What is good at once needs no rival: where a first version was given this much, none of those made after it was the better, and each costs as much as it did. A deep build looks further all the same.
    const alone = !!first && c.drafts > 1 && c.drafts <= 3 && !first.st.failing.length && !first.st.seen.some(l => /NOT IN THE PICTURE|NOT TO BE SEEN|NOT MADE/.test(l)) && ((await heard(first.st)).marks ?? 0) >= (c.keen ? GOOD : ALONE); if (alone) c.log({ event: 'enough', revision: first!.st.rev });
    const others = Array.from({ length: alone ? 0 : Math.max(0, c.drafts - 1) }, (_, k) => opened(k + 2)), said = over() ? [] : await Promise.all(others.map(t => reply('first', system, t)));
    loose = true;   // another version of the scene has the same things in it
    for (const [k, t] of others.entries()) { if (over()) break; if (!said[k]) continue; c.log({ event: 'part', name: 'whole', round: 0, draft: k + 2 }); const d = await draft(t, said[k]); if (d && (!best || await better(best.st, d.st))) best = d; }
    loose = false; if (!best) return ended('gave-up'); now = best.st; talk = best.talk; const seen = await placed(now);
    if (seen !== now) { now = seen; talk = [...talk, { role: 'user', parts: [text(`The picture is taken from another side now, from which more of it is seen: ${/\bphoto\([^\n]*/.exec(now.code)?.[0].slice(0, 160) ?? 'photo()'}`)] }, { role: 'assistant', text: 'Good.', calls: [] }]; }
  }

  /** The one thing that happens in what was asked for, looked for before anything else is bettered, by somebody who sees only the request and the picture: things that are all there and do nothing are not it. */
  const missed = async (x: Standing): Promise<string | null> => {
    if (!x.png || !c.keen || c.change || lone) return null; const said = await reply('event', CRITIC, [{ role: 'user', parts: [text(`Somebody asked for this: ${c.brief}`), text('This is what they got:'), picture(x.png), ...(x.moments?.length ? [text('And as it moves:'), ...x.moments.map(m => picture(m.png))] : []), text('What happens in the request: who or what does what, to what? Name it in at most ten words. Then look only for that. Is it to be seen, plainly, by somebody who does not know the request? A thing that is there and does not do it is a no. End with one line:\nHAPPENS: yes, or HAPPENS: no, and after a no one sentence on what is to be seen instead.')] }]);
    const m = /HAPPENS:\W*(yes|no|partly)\b\W*([^\n]*)/i.exec(said ?? ''); if (!m || m[1].toLowerCase() === 'yes') return null; const what = (said ?? '').split('\n').map(l => l.replace(/[*#>-]+/g, ' ').trim()).find(l => l && !/HAPPENS:/i.test(l))?.slice(0, 160) ?? ''; c.log({ event: 'missed', revision: x.rev, what, seen: m[2].slice(0, 200) }); return `${what}${m[2] ? ` Seen instead: ${m[2].trim().slice(0, 220)}` : ''}`;
  };

  // ---------- looks ----------
  let lost = 0, quiet: boolean = false; const given: string[] = [];
  const large = () => (now.sizes?.length ? `\n\nHow large it came out, in metres (wide x high x deep). Compare each with the real one as you know it, and its parts with each other; what is off by more than a quarter is put right in its numbers:\n${now.sizes.map(l => `- ${l}`).join('\n')}` : '');
  /** What somebody misses may be there and hidden: more of it in the same place helps nobody. */
  const hid = (faults: string[]) => (now.stands ?? []).filter(q => q.unseen && faults.some(l => speaksOf(l, q.name))).slice(0, 4);
  const places = (faults: string[]) => { const there = hid(faults), rest = (now.stands ?? []).filter(q => !there.includes(q)).slice(0, 8); return `${there.length ? `\n\nThis is in the program already, and nobody sees it. Move it to where it is seen, and make no more of it:\n${there.map(q => `- ${q.line}`).join('\n')}` : ''}${rest.length ? `\n\nWhere everything stands now, in metres (x to the right, z towards the viewer; some of it was moved from where it was written):\n${rest.map(q => `- ${q.line}`).join('\n')}` : ''}`; };
  const where = () => (now.seen.length ? `\n\nMeasured in the picture:\n${now.seen.map(l => `- ${l}`).join('\n')}` : '');
  const other = () => (now.put.length ? `\n\nWhat the kit did not know, or took otherwise than you wrote it (is it what you meant? if not, say it in the words of the pages):\n${now.put.map(l => `- ${l}`).join('\n')}` : '');
  const wrong = () => (now.failing.length ? `\n\nThe harness measured this:\n${now.failing.slice(0, 5).map(f => `FAIL ${f}`).join('\n')}` : '');
  for (let k = 1; k <= c.looks + 1 + (now.empty ? EMPTY_TOO : 0) && !over(); k++) {
    // Beyond the looks that were asked for only what the checks say is mended: a build does not end on a scene that fails them.
    const only = k > c.looks; if (only && !now.failing.length) break; if (!only && lost >= 2) { k = c.looks; continue; } if (!c.sees && !trouble(now)) break;
    const event = only || k > 2 ? null : await missed(now); if (over()) break; const word: Word | null = only || !c.sees || !now.png || c.change ? null : quiet ? words.get(now.rev) ?? null : await heard(now); if (over()) break; const all: string | null = word?.faults && !/^\W*GOOD\W*$/i.test(word.faults) ? word.faults : null;
    // What is not there or does not happen, and how the pages and the book say it: named alone it was seen in 97 of 98 looks and mended in few. A model without a keen eye is given only what the request itself names, and what was measured: told of taste as well, Haiku 4.5 put dots on a cake for its crumb and folded cloth between its layers for cream.
    const named: string[] = all ? lacking(all).filter(l => c.keen || askedFor(l, c.brief)).map(l => l.replace(/^\W*\d*\W*/, '').replace(/\*+/g, '').slice(0, 260)).slice(0, 3) : [], help: ReturnType<typeof remedies> = named.length ? remedies(named.filter(l => !hid([l]).length), c.brief, given, 4, 2, pagesOf(now.code)) : [], blind: boolean = !c.change && !c.keen && !help.length && !hid(named).length; if (!only && blind && !trouble(now)) break; quiet = blind;   // where nothing was missing that there is a word for, it is not looked at again after what was measured is mended
    const faults = all && !c.keen ? named.map((l, i) => `${i + 1}. ${l}`).join('\n') : all; if (word && !all && !event && !now.failing.length && !amiss(now.seen).length) break; if (word && !event && !blind && c.looks <= 2 && (word.marks ?? 0) >= GOOD + 2 && !now.failing.length && !(help.length && word.there <= SHORT) && !(c.stands && k === 1)) break;   // looks at what was given this much, with all there that was asked for, made it no better
    c.log({ event: 'part', name: only ? 'checks' : 'look', round: k, of: c.looks, ...(help.length ? { help: help.map(h => `${h.fault} -> ${h.found.map(q => (q.page === 'book' ? q.text.split('\n')[0].slice(3, 50) : q.page)).join(', ')}`) } : {}) });
    for (const h of help) for (const [i, q] of h.found.entries()) { given.push(q.text); /* a whole page only where the best line for it stands on one that was not given */ if (!i && !due.length && PAGES[q.page] && q.page !== LAST && !pages.includes(q.page)) { pages.push(q.page); due.push(q.page); } }
    const how = help.length ? `\n\nSo the pages and the reference book say such things. Take over how it is said, with the sizes, colours and places of this scene; what does not fit is left:\n${help.map(h => `For "${h.fault}":\n${h.found.map(q => (q.text.length > 620 ? `${q.text.slice(0, 600)} ...` : q.text)).join('\n')}`).join('\n')}` : '';
    const ask = only ? `${now.empty ? `THE PICTURE IS EMPTY: ground and sky, and nothing of what they asked for (${c.brief}).${k > c.looks + 1 ? ' It was so before the last change, too: mend it in another way, by where things stand or by photo().' : ''} Nothing else matters until it is seen.` : 'Put right what the checks say and change nothing else.'}${wrong()}${now.empty ? places([]) : ''}\n\nThe program as it stands:\n\`\`\`js\n${folded(now.code, made)}\n\`\`\`\n\n${CHANGES}`
      : c.change ? `Is what they asked for (${c.change}) plainly done, and does everything else look as it did? Put right what is not, or what got worse by it. If nothing is, answer with the one word DONE.${places([])}${where()}${wrong()}\n\n${CHANGES}`
      : faults && !blind && !c.keen ? `They asked for: ${c.brief}\n\nIn the picture your program makes this is missing, or does not happen:\n${faults}${how}${places(named)}${where()}${other()}${wrong()}\n\nBring that in and nothing more. ${CHANGES}`
      : faults && !blind ? `They asked for: ${c.brief}\n\n${event ? `FIRST OF ALL: what is to happen does not happen in the picture. ${event}\nMend that before anything else, whatever has to be moved, turned, bent, opened or taken apart for it: who does it, what it is done to, where they meet.\n\n` : ''}Whoever asked has looked at the picture, without knowing how it is made, and says:\n${faults}${how}${places(named)}${where()}${large()}${other()}${wrong()}\n\nPut these right, the first ones first, in the words of the pages: change proportions, markings, parts, poses, places, light; make what is missing; let what is to happen be seen to happen. A fault that is none, or that no word of the pages can mend, is left. Everything else stays exactly as it is. ${CHANGES}`
      : blind ? `They asked for: ${c.brief}\n\nThis was measured in the picture your program makes:\n${[...now.failing.slice(0, 5).map(f => `FAIL ${f}`), ...amiss(now.seen)].map(l => `- ${l}`).join('\n')}${large()}${other()}\n\nPut that right, the first ones first, and leave everything else exactly as it is. ${CHANGES}`
      : `They asked for: ${c.brief}\n\nLook at the picture as they will. What looks wrong in shape, size or colour? What is missing, bare, dark, small, cut off or hidden? Put right the two or three things that matter most, worst first, and leave the rest as it is.${where()}${other()}${wrong()}\n\n${CHANGES}`;
    const message: Message = { role: 'user', parts: [...(now.png && !only && !blind ? [text('This is the picture it makes:'), picture(now.png)] : []), text(newly() + ask)] }, said = await reply(only ? 'mend' : 'look', system, only ? [message] : [...talk, message]); if (said === null) break;
    if (/^\W*DONE\W*$/i.test(said.trim())) { if (!now.failing.length) break; continue; }
    const whole = (w => (w ? telling(w, storyOf(now.code)) : null))(programIn(said)), e = whole ? null : await altered(now.code, said), code = whole ?? (e!.done ? e!.code : null), page = turned(said, code); if (page) { talk = [...talk, message, { role: 'assistant', text: said, calls: [] }, { role: 'user', parts: [text(newly())] }, { role: 'assistant', text: 'Good.', calls: [] }]; continue; } talk = [...talk, message, { role: 'assistant', text: said, calls: [] }];
    if (!code || squeeze(code) === squeeze(now.code)) { lost++; talk.push({ role: 'user', parts: [text(`Nothing in the program was changed by that${e?.lost.length ? `: nothing in it goes by ${e.lost.map(l => `"${l}"`).join(', ')}` : ''}. The program stands as it was.`)] }, { role: 'assistant', text: 'Understood.', calls: [] }); continue; }
    const r = await run(code), keep = r.ran && (only ? now.empty !== r.st.empty ? !!now.empty : r.st.failing.length < now.failing.length : r.st.failing.length < now.failing.length && !r.st.failing.length && c.change ? !(await better(r.st, now)) : await better(now, r.st, only || blind || c.change ? [] : named));
    c.log({ event: 'review', revision: now.rev, against: r.st.rev, kept: keep ? r.st.rev : now.rev, wrong: [] });
    if (keep) { now = r.st; lost = 0; talk.push({ role: 'user', parts: [text('That was kept.')] }, { role: 'assistant', text: 'Good.', calls: [] }); }
    else { lost++; talk.push({ role: 'user', parts: [text(`That was not kept: ${r.ran ? blind ? 'as much was wrong in its picture as before' : 'beside the earlier picture it was judged no better' : `it does not run (${r.said.slice(0, 300)})`}. The program is again as it was before it. Something else is needed.`)] }, { role: 'assistant', text: 'Understood.', calls: [] }); if (s.standing() !== now.rev) await s.revert(now.rev); }
  }
  if (s.standing() !== now.rev) await s.revert(now.rev);
  c.log({ event: 'kept', revision: now.rev, tokens: total.input + total.output }); return ended('complete');
}
