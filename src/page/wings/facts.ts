// The proportions of what flies and swims from what a reference book says of it: how long it is, how far its wings reach, what it weighs. Everybody
// knows that of nearly every bird and fish; that a barn owl's wing is two and eight tenths of its body nobody does. Weight is volume, and
// the volume of a body of known build says how long and thick it is. On a bird the feathers come over that, a layer thick for its size on a small one: that
// is why a robin is a ball and a swan is not. How a skull and a bone of the leg grow with weight has been measured (Campbell and Marcus, 1992, for the leg).
import { mended } from '../mend.ts';
import { clamp, lerp, smooth } from './words.ts';

const UNIT: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, metre: 1, metres: 1, meter: 1, meters: 1, in: 0.0254, inch: 0.0254, inches: 0.0254, ft: 0.3048, feet: 0.3048, g: 0.001, grams: 0.001, kg: 1, t: 1000, tonnes: 1000, tons: 1000, lb: 0.4536, lbs: 0.4536, oz: 0.02835 };
/** A number however it was written: 0.34, '34 cm', '33-39 cm', [0.33, 0.39] for from and to; and whether it named its unit. */
export function amount(x: unknown): { v: number; named: boolean } | undefined {
  if (Array.isArray(x)) { const l = x.map(amount).filter(q => q !== undefined); return l.length ? { v: l.reduce((a, b) => a + b.v, 0) / l.length, named: l.every(q => q.named) } : undefined; }
  if (typeof x === 'number') return Number.isFinite(x) && x > 0 ? { v: x, named: false } : undefined; if (typeof x !== 'string') return undefined;
  const l = [...x.toLowerCase().replace(/(\d),(\d{3})\b/g, '$1$2').matchAll(/(\d+(?:\.\d+)?)\s*([a-z]+)?/g)].map(m => ({ n: Number(m[1]), u: m[2] !== undefined && m[2] in UNIT ? UNIT[m[2]] : undefined })).filter(q => q.n > 0); if (!l.length) return undefined;
  // In '33-39 cm' the unit stands once, behind the last.
  for (let i = l.length - 2; i >= 0; i--) l[i].u ??= l[i + 1].u; const k = l.slice(0, 2); return { v: k.reduce((a, b) => a + b.n * (b.u ?? 1), 0) / k.length, named: k.every(q => q.u !== undefined) };
}
/** Reads the facts by whatever name they go, and takes centimetres and grams for what they plainly are. `most`: nothing of the family is longer, or heavier. */
function read(where: string, real: unknown, names: Record<string, string[]>, most: { long: number; heavy: number; small?: number }): Record<string, number> {
  const g = real && typeof real === 'object' ? (real as Record<string, unknown>) : {}, out: Record<string, number> = {}, low = Object.fromEntries(Object.entries(g).map(([k, v]) => [k.toLowerCase().replace(/[\s_-]/g, ''), v])); let cm = false, gr = false;
  for (const [k, l] of Object.entries(names)) for (const n of [k, ...l]) { const a = amount(low[n]); if (!a) continue; let v = a.v; if (!a.named) { if (k === 'weight' && v > most.heavy) { v /= 1000; gr = true; } if (k !== 'weight' && v > most.long) { v *= most.small ?? 0.01; cm = true; } } out[k] = v; break; }
  // One that was in centimetres and small enough to pass for metres goes with the others.
  if (cm) for (const k of Object.keys(out)) { const a = amount(low[k]); if (k !== 'weight' && a && !a.named && out[k] === a.v) out[k] *= most.small ?? 0.01; }
  if (cm || gr) mended(`${where} real: ${cm ? `taken as ${most.small === 0.001 ? 'millimetres' : 'centimetres'}` : ''}${cm && gr ? ' and ' : ''}${gr ? 'taken as grams' : ''}; it is in metres and kilograms`); return out;
}

/** A size however it was meant: a share of the body, so many times what is usual (a neck 1.1 thick, a head 1.05 large), or metres out of a book. The reading nearest to what one of its size
 * and weight has is taken, and brought within reach of that: taken at their word, a head and a neck "1.1" were as long as the whole body, and the bird was a ball with a torn hole for a face. */
export function meant(x: unknown, usual: number, unit: number | null, lo: number, hi: number): number | undefined {
  if (typeof x !== 'number' || !Number.isFinite(x) || x <= 0) return undefined; const tries: [number, number][] = [[x, 0], [x * usual, x > 0.55 && x < 2 ? 0.1 : 0.6]]; if (unit !== null) tries.push([x / unit, 0.08]);
  let best = x, off = Infinity; for (const [v, more] of tries) { const e = Math.abs(Math.log(v / usual)) + more; if (e < off) { off = e; best = v; } } return clamp(best, lo * usual, hi * usual);
}
export interface BirdMeasures { /** Metres out of the book, as shares of the body: how deep the bill is at its root, and how long the toes are. */ billDeep?: number; toes?: number; /** How long its body is, from the breast to the root of the tail, in metres: everything else is a share of it. */ unit: number; deep: number; wide: number; head: number; neck: number; bill: number; tail: number; legs: number; thick: number; wing: number; /** From the bend to the tip when folded. */ fold: number; breadth: number; /** How tall it stands, where that was said and the length of its legs was not. */ height: number | null; /** No measure says how long its neck is: it goes with its legs, as it has to reach the ground, and the tail takes the `rest` of the length. */ loose: boolean; rest: number | null; weight: number }
export interface BirdSaid { length?: number; height?: number; deep?: number; wide?: number; plump?: number; head?: number; flat: number; neck?: number; bill?: number; tail?: number; legs?: number; wing?: number; breadth?: number; feet: 'perching' | 'webbed' | 'wading' | 'talons' | 'running'; tip: 'pointed' | 'rounded' | 'fingered' | 'flipper'; fluff: number; /** How much of its tail counts in its length: about half of one that bends over. */ counts?: number }
/** How deep and how broad the flesh is for its length: a songbird's is stout, a diver's drawn out. */
const BUILD: Record<string, [number, number]> = { perching: [0.5, 0.47], talons: [0.46, 0.46], running: [0.47, 0.44], wading: [0.44, 0.41], webbed: [0.385, 0.37], flipper: [0.335, 0.335] };
/** Neck and tail where nobody said them, and which of the two takes up what the length leaves over. */
const REST: Record<string, [number, number, number]> = { perching: [0.1, 1, 0.2], talons: [0.24, 0.72, 0.3], running: [0.42, 0.6, 0.4], wading: [1.2, 0.6, 0.88], webbed: [0.5, 0.34, 0.85], flipper: [0.16, 0.14, 0.7] };
/** Of those with webbed feet, the ones whose wings are more than twice as wide as they are long live on the wing: they have a gull's short neck, not a goose's. */
const SEABIRD = [0.2, 0.62, 0.28];

const boneOf = (kg: number): number => 10 ** ((Math.log10(kg * 1000) - 0.076) / 2.424) / Math.PI / 1000, skullOf = (kg: number): number => 0.0225 * (kg / 0.018) ** 0.25;   // without the bill
/** `real`: what the book says, or nothing; then what the program said is taken as it is, and only what it left out comes from here. */
export function birdMeasures(where: string, real: unknown, said: BirdSaid): BirdMeasures {
  const f = read(where, real, { length: ['totallength', 'bodylength', 'long', 'size'], span: ['wingspan', 'wings', 'wing'], weight: ['mass', 'kg', 'bodymass'], height: ['tall', 'standingheight'], tail: ['taillength'], leg: ['tarsus', 'legs', 'leglength', 'tarsuslength'], bill: ['beak', 'billlength', 'culmen', 'beaklength'], neck: ['necklength'], deepBill: ['billdeep', 'billdepth', 'beakdeep', 'beakdepth', 'billheight', 'billthick'], head: ['headlength', 'headsize', 'skull'], toes: ['toe', 'foot', 'feet', 'middletoe'] }, { long: 6.5, heavy: 170 }), told = Object.keys(f).length > 0;
  const kind = said.tip === 'flipper' ? 'flipper' : said.feet, [kd, kw] = BUILD[kind], owl = said.flat, L = f.length ?? said.length, H = f.height ?? (L === undefined ? said.height : undefined);
  const layer = (kg: number) => 0.02 * kg ** 0.2 * (0.7 + 0.75 * said.fluff) * lerp(1, 1.6, owl) * (kind === 'flipper' ? 0.5 : 1), flesh = (kg: number) => ((0.84 * kg) / (518 * kd * kw)) ** (1 / 3), bodyOf = (kg: number) => flesh(kg) + layer(kg), headOf = (kg: number) => (skullOf(kg) * (kind === 'running' ? 0.8 : 1) + layer(kg) * (kind === 'webbed' || kind === 'running' ? 0.4 : kind === 'wading' ? 0.5 : lerp(0.7, 1.05, owl))) / bodyOf(kg);
  const roams = kind === 'webbed' && f.span !== undefined && f.length !== undefined ? smooth(1.88, 2.2, f.span / f.length) : 0, [n0, t0, toNeck] = REST[kind].map((v, i) => lerp(v, SEABIRD[i], roams)), neck0 = owl > 0.5 ? 0.04 : n0, bill0 = kind === 'wading' ? 0.45 : kind === 'webbed' ? 0.22 : owl > 0.5 ? 0.12 : 0.2, billAt = (u: number) => (f.bill !== undefined ? f.bill / u : said.bill ?? bill0);
  // Not weighed: as heavy as makes its parts, laid end to end, as long as it is; or from the reach of its wings; or from how tall it stands.
  let kg = f.weight; if (kg === undefined) { const sum = (w: number) => { const u = bodyOf(w); return u * (0.87 + 0.9 * (said.head ?? headOf(w)) + billAt(u) + (f.tail !== undefined ? f.tail / u : said.tail ?? t0) * (said.counts ?? 1) + (f.neck !== undefined ? f.neck / u : said.neck ?? neck0)); }, solve = (g: (w: number) => number, to: number) => { let a = 1e-4, b = 400; for (let i = 0; i < 60; i++) { const m = Math.sqrt(a * b); if (g(m) < to) a = m; else b = m; } return Math.sqrt(a * b); }; kg = L !== undefined ? solve(sum, L) : f.span !== undefined ? (f.span / 1.17) ** 2.54 : H !== undefined ? solve(w => bodyOf(w) * (0.7 + 1.1 * (said.legs ?? (kind === 'wading' ? 1.1 : 0.45)) + 0.9 * (said.neck ?? neck0) + 0.5 * headOf(w)), H) : 0.06; }
  kg = clamp(kg, 0.0015, 400); const u = bodyOf(kg), t = layer(kg), fat = clamp(said.plump ?? 1, 0.86, 1.22), lean = told && said.deep && said.wide ? clamp(said.deep / said.wide / (kd / kw), 0.75, 1.35) ** 0.5 : 1, fits = (v: number) => Math.min(v, lerp(0.8, 0.63, smooth(0.04, 0.3, kg))), deep = fits(((flesh(kg) * kd + 2 * t) / u) * fat * lean), wide = fits(((flesh(kg) * kw + 2 * t) / u) * fat / lean);   // small ones are round with feathers, larger ones an egg
  const own = headOf(kg), head = f.head !== undefined ? clamp(f.head / u, 0.76 * own, 1.32 * own) : said.head === undefined ? own : told ? clamp(said.head, 0.76 * own, 1.32 * own) : said.head, bill = clamp(billAt(u), 0.03, 3.2);
  const part = said.counts ?? 1; let neck = f.neck !== undefined ? f.neck / u : said.neck ?? neck0, tail = f.tail !== undefined ? f.tail / u : said.tail ?? t0 / part, over: number | null = null;
  // The length runs from the tip of the bill, along the neck stretched out, to the tip of the tail; its root lies under the feathers of the rump.
  if (told && L !== undefined) { const rest = L / u - 0.87 - 0.9 * head - bill; over = rest; if (f.tail !== undefined && f.neck === undefined) neck = rest - tail * part; else if (f.neck !== undefined && f.tail === undefined) tail = (rest - neck) / part; else if (f.tail === undefined) { const d = rest - neck - tail * part; if (d > 0) { neck += d * toNeck; tail += (d * (1 - toNeck)) / part; } else { const k = Math.max(0.1, rest) / (neck + tail * part); neck *= k; tail *= k; } } // Measured laid out flat it has hardly a neck; standing it has one that is seen: the head is a head and not the top of a ball.
    neck = clamp(neck, owl > 0.5 ? 0.04 : { perching: 0.06 + 0.1 * smooth(0.12, 0.35, kg), talons: 0.1, running: 0.26, wading: 0.5, webbed: 0.2, flipper: 0.1 }[kind] ?? 0.06, 3.6); tail = clamp(tail, kind === 'flipper' ? 0.08 : 0.2, 6); }
  // What shows of a leg is little more than the bone the book gives, but on the long-legged the bare shin above the heel as well.
  const shown = (bone: number) => bone * (1.15 + 0.8 * smooth(0.3, 0.75, bone)), legs = f.leg !== undefined ? shown(f.leg / u) : said.legs ?? shown({ perching: 0.36, talons: 0.3, running: 0.42, wading: 0.62, webbed: 0.18, flipper: 0.06 }[kind] ?? 0.36), thick = (boneOf(kg) * (kind === 'talons' ? 1.9 : kind === 'wading' ? 1.4 : 1.5)) / u;
  const S = f.span, wing = S !== undefined && kind !== 'flipper' ? clamp(S / u / 2 - 0.35 * wide, 0.5, 7) : said.wing ?? (kind === 'flipper' ? 0.62 : 1.9), long = S ?? 2 * (wing + 0.35 * wide) * u, fold = clamp(((0.7 - 0.17 * Math.log10(Math.max(0.05, long) / 0.2)) * long) / 2 / u, 0.45, 3.4), slim = said.tip === 'pointed' ? 9 : said.tip === 'fingered' ? 7 : lerp(5.6, 6.9, smooth(0.2, 1, long)), broad = kind === 'flipper' ? 0.2 : (1.35 * long) / slim / u;
  return { ...(f.deepBill !== undefined ? { billDeep: f.deepBill / u } : {}), ...(f.toes !== undefined ? { toes: f.toes / u } : {}), unit: u, deep, wide, head, neck, bill, tail, legs: clamp(legs, 0.04, 4), thick, wing, fold, breadth: said.breadth === undefined ? broad : told ? clamp(said.breadth, 0.75 * broad, 1.3 * broad) : said.breadth, height: H !== undefined && f.leg === undefined && (f.height !== undefined || said.legs === undefined) ? H : null, loose: told && f.neck === undefined && said.neck === undefined && !(L !== undefined && f.tail !== undefined), rest: over, weight: kg };
}

/** The facts of something that swims. How heavy it is for its length says at once whether a number was in centimetres or in grams. */
export function fishFacts(where: string, real: unknown, length?: number): { length?: number; weight?: number; depth?: number; span?: number } {
  const f = read(where, real, { length: ['totallength', 'bodylength', 'long', 'size', 'forklength'], weight: ['mass', 'kg', 'bodymass'], depth: ['height', 'deep', 'bodydepth', 'tall'], span: ['discwidth', 'wingspan', 'width'] }, { long: 36, heavy: 2.2e5 }) as { length?: number; weight?: number; depth?: number; span?: number }; f.length ??= length;
  if (f.length !== undefined && f.weight !== undefined) {
    const stout = () => f.weight! / (12 * f.length! ** 3), put: string[] = [];
    if (stout() < 2e-3 && f.length > 1) { f.length /= 100; if (f.depth !== undefined && f.depth > f.length) f.depth /= 100; if (f.span !== undefined && f.span > 4 * f.length) f.span /= 100; put.push('centimetres'); }
    if (stout() > 250) { f.weight /= 1000; put.push('grams'); } if (put.length) mended(`${where} real: taken as ${put.join(' and ')}; it is in metres and kilograms`);
  }
  return f;
}
/** The facts of an insect: how long it is, and from tip to tip of its wings, in metres; millimetres are taken for what they are. */
export function insectFacts(where: string, real: unknown): { length?: number; span?: number } { return read(where, real, { length: ['bodylength', 'long', 'size', 'body'], span: ['wingspan', 'wings', 'legspan'] }, { long: 0.6, heavy: 1, small: 0.001 }); }
