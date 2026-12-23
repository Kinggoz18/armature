// The piece of a worked example that shows how one kind of part is made. The examples in docs.ts were
// run and looked at whole; here each is cut by the headings it already has, so nothing is written twice. A weak model
// that has a whole person in its instructions still draws a blob when it comes to the hand: it is given the hand then.
import { DOCS } from './docs.ts';

/** Topic, the words that name such a part, and where its text starts and ends in the topic (up to the end without one). */
type Piece = [topic: string, words: RegExp, from: string, to: string | null];
const PIECES: Piece[] = [
  ['anatomy', /\b(heads?|faces?|beard|moustache|hair|eyes?|ears?|nose|cap|hat|skull)\b/, '  // 4. THE HEAD', '  const man = assembly'],
  ['anatomy', /\b(hands?|fingers?|fists?|grip|arms?|forearms?|gloves?|palms?)\b/, '  // 3. ARMS AND HANDS', '  // 4. THE HEAD'],
  ['anatomy', /\b(jacket|coat|collar|lapels?|blazer|uniform|waistcoat|vest|pockets?|zip|apron)\b/, 'A JACKET over a shirt', null],
  ['anatomy', /\b(jumper|shirt|jacket|coat|torso|sweater|body|chest|trunk|trousers|legs?|boots?|shoes?|braces|clothes|clothing|collar|sleeves?|dress|skirt|robe|waistcoat|vest)\b/, '  // 2. CLOTHES', '  // 3. ARMS AND HANDS'],
  ['bird', /\b(wings?|feathers?|plumage|quills?|tail|bill|beak|breast|body|head|legs?|feet|perch\w*|branch)\b/, 'A SMALL BIRD', null],
  ['traced', /\b(mane|tails?|hair|locks|bristles|fur|beard|tuft)\b/, '  // LOCKS', '  const lion = assembly'],
  ['traced', /\b(heads?|face|snout|muzzle|ears?|eyes?|jaw|mouth|neck)\b/, '    // the head: skull', '    run([[.705'],
  ['traced', /\b(body|trunk|barrel|torso|back|belly|shoulders?|rump|haunch\w*|legs?|forelegs?|hindlegs?|foreleg|hindleg|fore|hind|feet|foot|hooves|hoof|paws?|knees?|hocks?|horse|animal)\b/, '  const run = (pts', '    // the head: skull'],
  ['dog', /\b(body|trunk|neck|legs?|forelegs?|hindlegs?|paws?|feet|heads?|face|muzzle|snout|ears?|eyes?|tail|fur|coat)\b/, '  const body = part(\'dog-body\'', null],
  ['animal', /\b(legs?|forelegs?|hindlegs?|foreleg|hindleg|feet|foot|hooves|hoof|paws?|knees?|hocks?)\b/, '    // fore leg:', '    // head: poll'],
  ['animal', /\b(heads?|face|snout|muzzle|ears?|eyes?|jaw|mouth|horns?|antlers?)\b/, '    // head: poll', '  const tail = part'],
  ['animal', /\b(tails?|mane|hair|bristles|fur)\b/, '  const horns = part', 'OTHERS from it'],
  ['animal', /\b(body|trunk|barrel|neck|torso|back|belly|shoulders?|rump|haunch\w*)\b/, '  const body = part', '    // fore leg:'],
  ['animal', /\b(plates?|scales|armour|armor|shell|spines?|mud)\b/, '  Armour, plates, scales', null],
  ['vehicle', /\b(wheels?|tyres?|tires?|spokes?|hubs?)\b/, 'WHEELS stand', 'DETAIL, each'],
  ['vehicle', /\b(body|bodywork|bonnet|hood|wings?|fenders?|doors?|boot|tail|nose|chassis|shell|arch(es)?)\b/, 'BODY: one geo.form', '  const cabin = part'],
  ['vehicle', /\b(cabin|cab|roof|pillars?)\b/, '  const cabin = part', 'WHEELS stand'],
  ['vehicle', /./, 'DETAIL, each', '  Put all in one assembly'],
  ['building', /\b(house|home|hall|tower|cottage|shop|inn|barn|gatehouse|building|keep|houses|buildings|towers|shops|cottages)\b/, '  // A HOUSE:', '  // GREEN:'],
  ['building', /\b(walls?|windows?|doors?|gates?|roofs?|panes?|frames?|gateway|arch)\b/, 'PIECES. All stand', 'A PLACE, whole'],
  ['building', /\b(chair|armchair|sofa|cushions?|books?|bookcase|bookshelf|shelf|lamp|curtains?|rug|table|room|floorboards|teapot|cup)\b/, 'A ROOM: do not frame', null],
  ['building', /\b(street|road|path|ground|terrain|steps|stairs|paving|square)\b/, '  // THE GROUND:', '  // A HOUSE:'],
  ['building', /\b(trees?|bushes|hedges?|woods?|forest|greenery|foliage)\b/, '  // GREEN:', 'A ROOM: do not frame'],
  ['product', /\b(straps?|bands?|cables?|handles?|cords?|belt)\b/, '  // A STRAP or cable', '  const radio = assembly'],
  ['product', /\b(knobs?|dials?|buttons?|levers?|wheels?|crown)\b/, '  // KNOBS', '  // A STRAP or cable'],
  ['product', /\b(lens|barrel|tube|eyepiece|ring|rings|nozzle|spout)\b/, '  // KNOBS', null],
  ['product', /\b(front|face|grille|windows?|viewfinder|screen|scale|panel|display|dial-plate)\b/, '  // FRONT', '  // KNOBS'],
  ['product', /\b(body|case|shell|top|bottom|plate|housing|base|trim|leather\w*)\b/, '  // BODY', '  // FRONT'],
  ['nature', /\b(trees?|pines?|conifers?|firs?|spruces?|forest|woods?|bushes|shrubs?|foliage|leaves|hedges?)\b/, '  const R = i =>', '  const rockOf ='],
  ['nature', /\b(rocks?|stones?|boulders?|pebbles)\b/, '  const rockOf =', '  const tuft ='],
  ['nature', /\b(grass|meadow|reeds?|tufts?|ground|bank|shore|land|terrain|field)\b/, '  const tuft =', '  look.outdoor('],
  ['nature', /\b(mountains?|peaks?|ridge|skyline|range|hills?)\b/, '  Mountains:', '  A lake or sea'],
  ['nature', /\b(water|lake|sea|river|pond)\b/, '  A lake or sea', '  Mud with puddles'],
  ['nature', /\b(mud|marsh|swamp|puddles?)\b/, '  Mud with puddles', '  A cliff:'],
  ['nature', /\b(cliffs?|crags?)\b/, '  A cliff:', null],
];
// The person from a picture is the same text in another order: its pieces are found by the same headings.
PIECES.push(...PIECES.filter(p => p[0] === 'anatomy').map(([, words, from, to]): Piece => ['posed', words, from === 'A JACKET over a shirt' || from === '  // 2. CLOTHES' ? '  // 1. THE POSE' : from, from === 'A JACKET over a shirt' || from === '  // 2. CLOTHES' ? "  put('man-trousers'" : to]));
export function cut([topic, , from, to]: Piece): string | null {
  const t = DOCS[topic] ?? '', a = t.indexOf(from); if (a < 0) return null;
  const b = to === null ? t.length : t.indexOf(to, a + 1); return b < 0 ? null : t.slice(a, b).trimEnd();
}
/** The piece for a part, from the topics the brief is about (in their order), by the part's name and then by what it is said to be; null when no example has it. */
export function pieceFor(part: { name: string; what: string }, topics: string[]): { topic: string; text: string } | null {
  const asked = [...new Set([...topics, ...(topics.length ? ['product', 'nature'] : [])])], name = part.name.replace(/-/g, ' '), what = part.what.toLowerCase().split(/[,.;:(]/)[0];
  for (const said of [name, what]) for (const topic of asked) for (const p of PIECES) if (p[0] === topic && p[1].test(said) && (said === name || p[1].source !== '.')) { const text = cut(p); if (text) return { topic, text }; }
  return null;
}
export const allPieces = () => PIECES;
