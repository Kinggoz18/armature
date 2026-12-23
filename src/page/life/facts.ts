// An animal's proportions from what a reference book says of it: how long it is from the nose to the root of the tail, how high at the
// shoulder, how long its tail, and what it weighs. A model that knows those four of nearly every animal does not know how deep its chest is
// for its height, and gives a red panda the legs of a deer. Weight is volume, and the volume of a trunk of known length says how thick it is; how
// thick a leg has to be to carry a weight has been measured on everything from mice to elephants (Anderson, Hall-Martin and Russell, 1985).
import { brief, mended } from '../mend.ts';

export interface Facts { /** Nose to the root of the tail, in metres. */ body?: number; /** At the shoulder. */ height?: number; tail?: number; /** In kilograms. */ weight?: number }
export interface Measures { height: number; torso?: { length: number; deep?: number; wide?: number; waist?: number }; neck?: { length: number; thick?: number; rise?: number }; head?: { length: number }; legs?: { thick: number }; tail?: number;
  /** What it weighs, and that over its height, its height and its length: 25 a giraffe, 60 a deer or a wolf, 130 a cow, 190 a rhinoceros. */ kg?: number; stout?: number;
  /** Its length was not said. */ guessed?: boolean;
  /** What else the book says of its parts, in metres. */ sizes?: { ear?: number; tuft?: number; horn?: number; hair?: number; tailThick?: number; foot?: number; nose?: number; tusk?: number; mane?: number; span?: number; beard?: number; dewlap?: number; frill?: number; whisker?: number } }
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x)), lerp = (a: number, b: number, t: number): number => a + (b - a) * t, smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** A number however it was written: 0.6, '60 cm', [0.5, 0.7] for from and to. */
const num = (x: unknown, grams = false): number | undefined => {
  if (Array.isArray(x)) { const l = x.map(v => num(v, grams)).filter((v): v is number => v !== undefined); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : undefined; }
  if (typeof x === 'number') return Number.isFinite(x) && x > 0 ? x : undefined; if (typeof x !== 'string') return undefined;
  const l = [...x.matchAll(/(\d+(?:\.\d+)?)\s*(kg|g|t|mm|cm|m)?\b/gi)].map(m => Number(m[1]) * ({ g: grams ? 0.001 : 1, t: 1000, mm: 0.001, cm: 0.01 }[(m[2] ?? '').toLowerCase()] ?? 1)).filter(v => v > 0); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : undefined;
};

/** Everything but the height is a share of the height, as the rest of a description is. `neck` and `head` are what the program said of them, where it did. */
export function measured(where: string, given: unknown, feet: 'paws' | 'hooves' | 'cloven' | 'pads' | 'claws', said: { height?: unknown; neck?: unknown; head?: unknown; wide?: unknown; deep?: unknown; waist?: unknown; rise?: unknown; muzzle?: unknown; /** Its nose hangs, and was measured with the rest. */ nosed?: boolean; /** Its nose is a disc to dig with: its long head sits low on its shoulders, however light it is. */ digs?: boolean; /** It stands on its hind legs, its trunk raised by so many degrees, and its height is that of its head. */ upright?: number; /** Its trunk slopes up to its shoulders and it goes on its hands, as an ape does: it may be higher than it is long. */ tilted?: boolean; /** Low on legs that go out sideways, or under a shell: its weight says nothing of its height. */ low?: boolean }): Measures | null {
  if (!given || typeof given !== 'object') return null; const g = given as Record<string, unknown>, hoofed = feet === 'hooves' || feet === 'cloven';
  let long = num(g.body ?? g.length ?? g.headBody ?? g.bodyLength ?? g.headAndBody), tall = num(g.height ?? g.shoulder ?? g.shoulderHeight) ?? num(said.height), tail = num(g.tail ?? g.tailLength), kg = num(g.weight ?? g.mass ?? g.kg, true);
  // Centimetres, given as such: nothing that is a metre high and more is a hundred times as long as an elephant.
  if (long !== undefined && long > 25) { long /= 100; if (tall !== undefined && tall > 12) tall /= 100; if (tail !== undefined && tail > 8) tail /= 100; mended(`${where} real: taken as centimetres; it is in metres`); }
  if (tall === undefined && long !== undefined) tall = long * (hoofed ? 0.62 : 0.52); if (tall === undefined) return null; const H = tall, share = (v: number) => v / H, out: Measures = { height: H, ...(tail !== undefined ? { tail: share(tail) } : {}) };
  { const f = (...n: string[]) => { for (const q of n) { const v = num(g[q]); if (v !== undefined) return v; } return undefined; }; out.sizes = { ear: f('ear', 'ears', 'earLength'), tuft: f('tuft', 'tufts', 'earTuft', 'earTufts'), horn: f('horn', 'horns', 'antler', 'antlers', 'hornLength'), hair: f('hair', 'fur', 'coat', 'furLength'), tailThick: f('tailThick', 'tailThickness', 'tailWide', 'tailWidth'), foot: f('foot', 'feet', 'paw', 'hindFoot', 'hoof'), nose: f('trunk', 'nose', 'proboscis'), tusk: f('tusk', 'tusks'), mane: f('mane'), span: f('span', 'wingspan', 'wings'), beard: f('beard'), dewlap: f('dewlap', 'throat', 'throatFold', 'bell'), frill: f('frill'), whisker: f('whisker', 'whiskers', 'bristle', 'bristles') }; }
  // Only the height is known: one built as most of its kind are, and what the program said of its parts stands.
  if (long === undefined) { long = tall / (hoofed ? 0.62 : feet === 'pads' ? 0.6 : tall < 0.35 ? 0.5 : 0.62); out.guessed = true; }
  // What is small and light runs close to the ground: a squirrel "15 cm high" was measured sitting up, ears and all.
  if (!hoofed && feet !== 'pads' && kg !== undefined && kg < 1.6 && tall > 0.56 * long) { const was = tall; tall = 0.48 * long; mended(`${where} real.height: ${brief(was)} m is how high it is sitting up; at the shoulder one ${brief(long)} m long and of ${brief(kg)} kg has about ${brief(tall)} m`); return measured(where, { ...g, height: tall }, feet, said); }
  // Four facts of one animal have to fit one another. Asked for a cow, a small model said 1.4 m long, 0.95 m high and 650 kg: it had measured the trunk without the head and
  // the neck, and guessed the weight of a larger one, and what came of it was a barrel. Weight over height, height and length is between 29 (a giraffe) and 208 (a pig)
  // on hooves, 260 (a wombat, a dachshund) on paws, and for what lies along the ground it says nothing. Beyond that the length is taken for the trunk's, and the weight for that of
  // a middling animal of its size.
  if (!said.nosed && said.upright === undefined && !said.low) {
    // Too high for its length, and far too light for its height, while its length and its weight go together: the height is what was guessed. A sloth has none that anybody measured.
    if (kg !== undefined && tall / long > 0.8 && !said.tilted) { const h2 = Math.sqrt(kg / ((hoofed ? 135 : feet === 'pads' ? 140 : 115) * long)); if (h2 / long > 0.3 && h2 / long < 0.74 && kg / (tall * tall * long) < 40) { mended(`${where} real.height: ${brief(tall)} m is too high for one ${brief(long)} m long and of ${brief(kg)} kg; ${brief(h2)} m is used`); tall = h2; } }
    const squat = tall / long, was = { long, kg }, tell: string[] = []; if (squat > (said.tilted ? 1.35 : 0.8)) { long = Math.max(long * 1.3, tall / (hoofed ? 0.66 : 0.62)); tell.push(`${brief(was.long)} m is too short for the height`); }
    const flat = squat < 0.27, most = flat ? Infinity : hoofed ? 235 : feet === 'pads' ? 225 : squat > 0.42 ? 260 : 340, usual = hoofed ? 135 : feet === 'pads' ? 140 : squat > 0.42 ? 115 : 185, of = () => kg! / (tall! * tall! * long!);
    if (kg !== undefined && (of() > most || of() < 24)) { const heavy = of() > most; if (heavy && squat <= 0.8) long *= Math.min(1.42, of() / usual); if (of() > 1.3 * usual || !heavy) kg = usual * tall * tall * long; tell.push(`${brief(was.kg!)} kg is too ${heavy ? 'much' : 'little'} for it`); }
    if (tell.length) mended(`${where} real: these do not belong to one animal (${tell.join('; ')}); body is from the nose to the root of the tail, the head and the neck with it. Taken as ${brief(long)} m long, ${brief(tall)} m high${kg === undefined ? '' : `, ${brief(Math.round(kg * 10) / 10)} kg`}`);
  }
  if (said.nosed) long *= 0.72;
  if (kg === undefined) kg = (hoofed ? 115 : feet === 'pads' ? 130 : tall / long > 0.42 ? 80 : 170) * H * H * long;
  // Four laws, held against nineteen animals from a squirrel to a rhinoceros; none is off by more than a fifth on more than one or two of them.
  const heavy = hoofed || feet === 'pads', S = kg / (H * H * long), build = said.digs ? Math.max(S, 178) : S, /* a young one is light and yet no giraffe */ lean = clamp((95 - build) / 70) * smooth(3, 34, heavy ? kg : 34), m = typeof said.muzzle === 'number' ? clamp(said.muzzle, 0.2, 0.8) : heavy ? 0.57 : 0.45; out.kg = kg; out.stout = S;
  // A head grows with the cube root of the weight and hardly with anything else: a mouse is a quarter head, a cow a fifth, a giraffe a seventh. Long faces are longer, those of horses most.
  /** `head` and `neck` out of the book stand, within what a neck can be. */
  const usualHead = 0.0746 * kg ** 0.317 * (feet === 'hooves' ? 1.14 : heavy ? 1 : clamp(1 + 0.9 * (m - 0.42), 0.8, 1.12)) * (kg < 2.5 ? 1.1 : 1) * (said.digs ? 1.16 : 1);
  /** What the program said is taken where it is near what an animal of that size has, and brought there where it is not. */
  const near = (what: string, x: unknown, usual: number, a: number, b: number, fact?: number): number => { if (fact !== undefined) return clamp(fact, 0.5 * usual, (what === 'neck.length' ? 6 : 2.2) * usual); if (typeof x !== 'number' || !Number.isFinite(x) || x <= 0) return usual; const off = (q: number) => Math.abs(Math.log(q / usual)), v = off(x) + 0.12 < off(x * H) ? x : x * H, k = clamp(v, a * usual, b * usual); if (Math.abs(k - v) > 0.02 * v) mended(`${where} ${what}: ${brief(x)} of the height is ${brief(v)} m, and one of its size and weight has about ${brief(usual)} m; ${brief(share(k))} is used`); return k; };
  const head = near('head.length', said.head, clamp(usualHead, 0.13 * long, 0.36 * long), 0.75, 1.5, num(g.head ?? g.headLength ?? g.skull)), trunk = long * (heavy ? 0.69 - 0.33 * lean ** 1.3 : 0.65 + 0.04 * clamp((8 - kg) / 7) - 0.1 * lean ** 1.3);
  // What is left of the length is neck; what grazes has one that brings its mouth to the ground, unless it is as low as a pig.
  const usualNeck = said.nosed ? 0.16 * H : Math.max(long - trunk - 0.92 * head, (heavy ? lerp(0.4, 0.16, smooth(110, 175, build)) : 0.17) * H), neck = near('neck.length', said.neck, usualNeck, 0.7, 1.5, num(g.neck ?? g.neckLength)) + 0.1 * trunk;
  const small = clamp((8 - kg) / 7), part = 0.62 - 0.05 * small, full = lerp(0.68, 0.8, smooth(60, 150, S)), ratio = typeof said.wide === 'number' && typeof said.deep === 'number' && said.deep > 0 ? clamp(said.wide / said.deep, 0.35, 1.25) : heavy ? lerp(0.6, 0.88, smooth(60, 180, S)) : lerp(0.58, 0.86, smooth(60, 140, S));
  const deep = Math.sqrt((kg * 0.001 * part * 4) / (Math.PI * full * trunk * ratio)), D = clamp(share(deep), 0.2, 0.84);
  // The light and the fast are drawn up behind the ribs, the heavy carry their belly low. A program that says 0.8 has copied what stands on the page: what it says counts from there.
  const waist0 = heavy ? lerp(0.74, 1.05, smooth(20, 130, S)) : Math.max(lerp(0.69, 1, smooth(50, 165, S)), 0.69 + 0.25 * smooth(100, 240, kg)), waist = clamp(waist0 + (typeof said.waist === 'number' ? 0.6 * (said.waist - 0.8) : 0), 0.5, 1.2);
  // Deer and horses carry their heads high, cattle low, a pig or a rhinoceros below its back.
  const rise0 = said.nosed ? 14 : heavy ? lerp(52, -4, smooth(55, 185, build)) + 8 * smooth(45, 28, build) : lerp(6, 30, smooth(0.4, 0.54, H / long)) - 20 * smooth(120, 280, kg), r = said.rise, rise = typeof r !== 'number' || !Number.isFinite(r) ? rise0 : r > 54 || r < 0 ? r : (r + rise0) / 2;
  // What stands upright was measured to the top of its head: its legs are what the trunk, the neck and the head leave of that.
  if (said.upright !== undefined) { const s1 = (a: number) => Math.sin((a * Math.PI) / 180), most = 0.84 * H, thick = Math.min(deep, most), legs = Math.max(0.24 * H, H - s1(said.upright) * 0.9 * trunk - Math.max(0, s1(rise)) * neck * 0.9 - 0.42 * head), tall2 = legs + 0.98 * thick * Math.cos((said.upright * Math.PI) / 180) + 0.3 * thick * s1(said.upright), k = H / tall2; if (Math.abs(k - 1) > 0.02) {
    const bone2 = ((kg * 1000) / 0.078) ** (1 / 2.73) / 2 / Math.PI / 1000; return { ...out, height: tall2, ...(tail !== undefined ? { tail: tail / tall2 } : {}), torso: { length: trunk / tall2, deep: Math.min(0.84, deep / tall2), wide: (deep * ratio) / tall2, waist }, head: { length: head / tall2 }, neck: { length: neck / tall2, thick: Math.min(0.84, deep / tall2) * 0.5, rise }, legs: { thick: (bone2 * (hoofed ? 2.42 : 3.4)) / tall2 } }; } }
  out.torso = { length: share(trunk), deep: D, wide: share(deep * ratio * Math.min(1, D / share(deep))), waist }; out.head = { length: share(head) };
  out.neck = { length: share(neck), thick: D * (said.nosed ? 0.62 : heavy ? 0.42 - 0.12 * lean ** 2 + 0.46 * smooth(100, 180, S) : 0.52 + 0.16 * smooth(60, 240, kg) + 0.14 * smooth(90, 170, S)), rise };
  const bone = ((kg * 1000) / 0.078) ** (1 / 2.73) / 2 / Math.PI / 1000; /* a heavy one on pads stands on pillars: a foot of an elephant is as far round as half its height, old or young; a camel is slender */ out.legs = { thick: feet === 'pads' ? Math.max(share(bone * 2.3), lerp(0.05, 0.12, smooth(56, 84, S))) : share(bone * (hoofed ? 2.42 : 3.4)) };
  return out;
}
