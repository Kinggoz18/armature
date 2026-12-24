// What an animal is doing, in words that are the name of no pose: "charging", "preening", "drying its wings", "looking back". Each says how one of its kind holds itself, and what else of it goes with
// that where the description says nothing. What is not here either is read as a sentence is (sentence.ts), and only then taken for the pose with the nearest name.
import { asSaid } from './sentence.ts';

type Bag = Record<string, unknown>; type Is = string | [string, Bag];
/** On legs; without any; a frog and its like; and those with wings or fins. */
export type Doer = 'body' | 'long' | 'squat' | 'bird' | 'fish' | 'insect';
const back = { look: 'back' }, half = { hold: 'half', beat: 0.4 }, wide = { hold: 'spread' }, preens: Is = ['standing', { head: { turn: 128, nod: 26 } }];
const DOING = ([
  ['settl', { bird: 'landing', insect: 'landing' }],
  ['land|alight|touch(?:es|ing)?-?down|descend|com(?:es|ing)-in', { body: 'leap', long: 'crawl', squat: 'leap', bird: 'landing', insect: 'landing', fish: 'swimming' }],
  ['tumbl|fall|toppl|somersault', { insect: ['flying', { roll: 52, pitch: -26 }] }],
  ['surfac|emerg|com(?:e|es|ing)-up|snorkel', { body: ['swim', { head: { look: 'up' } }], long: 'swim', squat: 'swim', bird: 'swimming', fish: 'upright' }],
  ['breach', { body: 'leap', long: 'loops', squat: 'leap', bird: 'swimming' }],
  ['chas|flee|rac(?:e|es|ing)\\b|sprint|dash|pursu|stamped|bolt|hurtl|escap|rush|scurr|scamper|scuttl', { body: 'gallop', long: 'crawl', squat: 'leap', insect: 'walking' }],
  ['charg|attack|lung|ram|butt|strik|bit(?:e|es|ing)\\b|snap', { body: 'gallop', long: 'strike', squat: 'leap', bird: 'chasing', insect: 'walking' }],
  ['prowl|roam|patrol|pac(?:e|es|ing)\\b|march|stroll|wander|limp|trudg|plod|waddl|stray|advanc|approach|mov|travel|migrat|strut|parad|carr|haul|drag|pull|push|explor|amble|ambl|strid|step|toddl|lumber|tiptoe|follow|return', { body: 'walk', long: 'crawl', squat: 'crawl', bird: 'walking', insect: 'walking' }],
  ['wad(?:e|es|ing)\\b', { body: 'walk', long: 'swim', squat: 'sit', bird: 'wading', insect: 'walking' }],
  ['stalk|creep|sneak|slink|hunt|lurk|ambush', { body: 'crouch', long: 'crawl', squat: 'sit', bird: ['walking', { neck: { hold: 'forward' } }], fish: 'still', insect: 'walking' }],
  ['sniff|smell|track|forag|feed|eat|drink|lap|nibbl|dig|burrow|scaveng|root|gnaw|chew|munch|graz|pollinat|sip', { body: 'graze', long: 'crawl', squat: 'sit', bird: 'pecking', insect: 'feeding' }],
  ['scratch|clean|groom|wash|lick|preen', { body: 'sit', long: 'coiled', squat: 'sit', bird: preens, insect: 'standing' }],
  ['look(?:s|ing)?-(?:back|behind|over)|glanc|turn(?:s|ing|ed)?-(?:back|round|around)', { body: ['stand', { head: back }], bird: ['standing', { head: { turn: 140 } }], long: 'raised' }],
  ['look|gaz|star(?:e|es|ing)\\b|scan|search|curious|inquisit|perk|attentiv|listen', { body: 'stand', long: 'raised', squat: 'sit', bird: '', insect: 'standing', fish: 'still' }],
  ['play-?bow|bow', { body: 'bow', long: 'crawl', squat: 'sit', bird: ['standing', { head: { nod: 42 } }], insect: 'standing' }],
  ['play|stretch|down-dog', { body: 'bow', long: 'crawl', squat: 'leap', bird: ['standing', { wings: { hold: 'spread', beat: 0.3 } }], insect: 'standing', fish: 'turning' }],
  ['roll|belly-up', { body: 'back' }],
  ['peek|peep|peer|hid(?:e|es|ing|den)\\b|cower|duck|hunker|huddl|shiver|shelter|crawl|cringe|cautio|timid|squeez', { body: 'crouch', long: 'crawl', squat: 'sit', bird: ['', { neck: { hold: 'tucked' }, fluff: 0.6 }], insect: 'walking', fish: 'still' }],
  ['nurs|cuddl|snuggl|nest|brood|incubat|bask|sun(?:s|ning|bath\\w*)?\\b|loung|reclin|sprawl|laz|relax|settl|wallow|roost|flop|chill|lay|laid|lying|lies?\\b|tuck|sleep', { body: 'lie', long: 'coiled', squat: 'sit', bird: 'sitting', insect: 'resting', fish: 'still' }],
  ['bath', { body: 'lie', long: 'swim', squat: 'sit', bird: ['sitting', { fluff: 0.8, wings: half }], insect: 'resting' }],
  ['hop|bounc|skip', { body: 'leap', long: 'crawl', squat: 'leap', bird: 'walking', insect: 'walking' }],
  ['leap|jump|bound|spring|pounc|vault', { body: 'leap', long: 'strike', squat: 'leap', bird: 'landing', fish: 'leaping', insect: 'flying' }],
  ['fall|plummet|swoop|stoop|plung', { body: 'leap', long: 'crawl', squat: 'leap', bird: 'diving', insect: 'flying', fish: 'swimming' }],
  ['tak(?:e|es|ing)-?off|lift|launch|ascend|flap|flutter|fl(?:y|ies|ying|ight)\\b|in-(?:the-)?(?:air|flight)|air|mid-air|hover|glid|soar|circl|cruis|sail', { body: 'leap', squat: 'leap', long: 'crawl', bird: 'flapping', insect: 'flying', fish: 'swimming' }],
  ['danc', { body: 'rear', long: 'raised', squat: 'climb', bird: ['walking', { wings: half }], insect: 'flying', fish: 'turning' }],
  ['buck|kick|stand(?:s|ing)?-(?:up|tall|on)|on-(?:its-)?hind|box|ris(?:e|es|ing)\\b|rais|rear', { body: 'rear', long: 'raised', squat: 'climb', bird: ['standing', { upright: 60 }], insect: 'standing', fish: 'upright' }],
  ['paw', { body: 'stand' }],
  ['dead|dying|die|injur|wound|hurt|lifeless|faint|trapped', { body: 'side', long: 'crawl', squat: 'sit', bird: 'sitting', insect: 'resting', fish: 'lying' }],
  ['float|drift|div(?:e|es|ing)\\b|paddl|submerg|swim|dart|school|shoal', { body: 'swim', long: 'swim', squat: 'swim', bird: 'swimming', insect: 'flying', fish: 'swimming' }],
  ['dry|air-dry', { bird: ['standing', { wings: wide }] }],
  ['display|court|show|fan|puff|fluff|ruffl|shak|proud', { body: 'stand', long: 'raised', squat: 'sit', bird: ['standing', { fluff: 0.85 }], insect: 'standing', fish: 'swimming' }],
  ['defen|aggress|threat|menac|warn|fight|battl|spar|wrestl|guard|protect|hiss|snarl', { body: ['crouch', { mouth: 'wide' }], long: 'raised', squat: 'sit', bird: 'threatening', insect: 'standing', fish: 'turning' }],
  ['coil|curl|wrap|knot|entwin|twin(?:e|ed|ing)\\b', { long: 'coiled', body: 'lie', squat: 'sit', bird: 'sitting', fish: 'turning' }],
  ['climb|hang|cling|swing|dangl|scal|grip', { long: 'hang', squat: 'climb', bird: 'clinging', insect: 'walking' }],
  ['turn|twist|spin|whirl|wheel|curv|writh', { body: 'leap', long: 'crawl', squat: 'leap', bird: 'gliding', insect: 'flying', fish: 'turning' }],
  ['call|sing|crow|squawk|screech|chirp|hoot|honk|cackl|cry|cri(?:es|ed)|beg', { bird: 'calling', body: 'sit', long: 'raised', squat: 'sit', insect: 'standing' }],
  ['nod', { bird: ['standing', { head: { nod: 40 } }], body: 'stand' }],
  ['perch|balanc|watch|wait|alert|idl|read|pos(?:e|es|ed|ing)\\b|still|lean|paus|froz|freez|nuzzl|kiss|brows|rest|stationary|normal|natural|default|relaxed|neutral|calm|shy|sit|stand|upright|vertical', { body: 'stand', long: 'coiled', squat: 'sit', bird: '', insect: 'standing', fish: 'still' }],
] as [string, Partial<Record<Doer, Is>>][]).map(([s, q]) => [new RegExp(`^(?:${s})`), q] as const);
const worded = (p: unknown): string => String(p && typeof p === 'object' ? (p as Bag).name ?? '' : p ?? '').trim().toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');

/** The description with a pose that its kind has, for one that was said in another word; null where the word is the name of a pose already, or nothing here says what it is. */
export function doing(kind: Doer, spec: Bag, known: (word: string) => boolean): Bag | null {
  const word = worded(spec.pose); if (!word || known(word)) return null;
  const had = DOING.find(([r, q]) => r.test(word) && q[kind] !== undefined)?.[1][kind], own = spec.pose && typeof spec.pose === 'object' ? spec.pose as Bag : null, set = (pose: string, more: Bag): Bag => { const o: Bag = { ...more, ...spec }; if (pose) o.pose = own ? { ...own, name: pose } : pose; else if (own) o.pose = { ...own, name: undefined }; else delete o.pose; return o; };
  // A fan or a train that is shown stands up behind its bird as a wheel.
  if (kind === 'bird' && /^(?:display|court|show|fan|strut|proud)/.test(word)) { const t = spec.tail as Bag | undefined, shape = String(t && typeof t === 'object' ? t.shape ?? '' : t ?? ''); if (/fan|train/.test(shape) && (typeof t !== 'object' || t.spread === undefined)) spec = { ...spec, tail: { ...(typeof t === 'object' ? t : { shape }), spread: /train/.test(shape) ? 200 : 150 } }; }
  if (had !== undefined) return typeof had === 'string' ? set(had, {}) : set(had[0], had[1]);
  if (kind === 'long' || kind === 'squat') return null; const { pose: _p, ...rest } = spec, said = asSaid(kind, word.replace(/-/g, ' '), rest); void _p; if (!said || said.pose === undefined || worded(said.pose) === word) return null; const { pose, ...more } = said; return { ...more, ...rest, pose };
}
