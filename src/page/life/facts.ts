// An animal's proportions from what a reference book says of it: how long it is from the nose to the root of the tail, how high at the
// shoulder, how long its tail, and what it weighs. A model that knows those four of nearly every animal does not know how deep its chest is
// for its height, and gives a red panda the legs of a deer. Weight is volume, and the volume of a trunk of known length says how thick it is; how
// thick a leg has to be to carry a weight has been measured on everything from mice to elephants (Anderson, Hall-Martin and Russell, 1985).
import { brief, mended } from '../mend.ts';

export interface Facts { /** Nose to the root of the tail, in metres. */ body?: number; /** At the shoulder. */ height?: number; tail?: number; /** In kilograms. */ weight?: number }
export interface Measures { height: number; torso?: { length: number; deep?: number; wide?: number }; neck?: { length: number; thick?: number }; head?: { length: number }; legs?: { thick: number }; tail?: number }

/** A number however it was written: 0.6, '60 cm', [0.5, 0.7] for from and to. */
const num = (x: unknown, grams = false): number | undefined => {
  if (Array.isArray(x)) { const l = x.map(v => num(v, grams)).filter((v): v is number => v !== undefined); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : undefined; }
  if (typeof x === 'number') return Number.isFinite(x) && x > 0 ? x : undefined; if (typeof x !== 'string') return undefined;
  const l = [...x.matchAll(/(\d+(?:\.\d+)?)\s*(kg|g|t|mm|cm|m)?\b/gi)].map(m => Number(m[1]) * ({ g: grams ? 0.001 : 1, t: 1000, mm: 0.001, cm: 0.01 }[(m[2] ?? '').toLowerCase()] ?? 1)).filter(v => v > 0); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : undefined;
};

/** Everything but the height is a share of the height, as the rest of a description is. `neck` and `head` are what the program said of them, where it did. */
export function measured(where: string, given: unknown, feet: 'paws' | 'hooves' | 'cloven' | 'pads' | 'claws', said: { height?: unknown; neck?: unknown; head?: unknown; wide?: unknown; deep?: unknown; /** Its nose hangs, and was measured with the rest. */ nosed?: boolean; /** It stands on its hind legs, and its height is that of its head. */ upright?: boolean }): Measures | null {
  if (!given || typeof given !== 'object') return null; const g = given as Record<string, unknown>, hoofed = feet === 'hooves' || feet === 'cloven';
  let long = num(g.body ?? g.length ?? g.headBody ?? g.bodyLength ?? g.headAndBody), tall = num(g.height ?? g.shoulder ?? g.shoulderHeight) ?? num(said.height), tail = num(g.tail ?? g.tailLength), kg = num(g.weight ?? g.mass ?? g.kg, true);
  // Centimetres, given as such: nothing that is a metre high and more is a hundred times as long as an elephant.
  if (long !== undefined && long > 25) { long /= 100; if (tall !== undefined && tall > 12) tall /= 100; if (tail !== undefined && tail > 8) tail /= 100; mended(`${where} real: taken as centimetres; it is in metres`); }
  if (tall === undefined && long !== undefined) tall = long * (hoofed ? 0.62 : 0.52); if (tall === undefined) return null; const H = tall, share = (v: number) => v / H, out: Measures = { height: H, ...(tail !== undefined ? { tail: share(tail) } : {}) };
  if (long === undefined) return out;
  // Four facts of one animal have to fit one another. Asked for a cow, a small model said 1.4 m long, 0.95 m high and 650 kg: it had measured the trunk without the head and
  // the neck, and guessed the weight of a larger one, and what came of it was a barrel. Weight over height, height and length is between 29 (a giraffe) and 208 (a pig)
  // on hooves, 260 (a wombat, a dachshund) on paws, and for what lies along the ground it says nothing. Beyond that the length is taken for the trunk's, and the weight for that of
  // a middling animal of its size.
  if (!said.nosed && !said.upright) {
    const squat = tall / long, was = { long, kg }, tell: string[] = []; if (squat > 0.8) { long = Math.max(long * 1.3, tall / (hoofed ? 0.66 : 0.62)); tell.push(`${brief(was.long)} m is too short for the height`); }
    const flat = squat < 0.27, most = flat ? Infinity : hoofed ? 235 : feet === 'pads' ? 225 : squat > 0.42 ? 260 : 300, usual = hoofed ? 135 : feet === 'pads' ? 140 : squat > 0.42 ? 115 : 185, of = () => kg! / (tall! * tall! * long!);
    if (kg !== undefined && (of() > most || of() < 24)) { const heavy = of() > most; if (heavy && squat <= 0.8) long *= Math.min(1.42, of() / usual); if (of() > 1.3 * usual || !heavy) kg = usual * tall * tall * long; tell.push(`${brief(was.kg!)} kg is too ${heavy ? 'much' : 'little'} for it`); }
    if (tell.length) mended(`${where} real: these do not belong to one animal (${tell.join('; ')}); body is from the nose to the root of the tail, the head and the neck with it. Taken as ${brief(long)} m long, ${brief(tall)} m high${kg === undefined ? '' : `, ${brief(Math.round(kg * 10) / 10)} kg`}`);
  }
  if (said.nosed) long *= 0.72;
  const own = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x * H : undefined), 
    // Small beasts are nearly all head and trunk; the heavier one of the same height is, the shorter its neck.
    tiny = kg === undefined || hoofed ? 0 : Math.max(0, Math.min(1, (5 - kg) / 4.5)), stout = kg === undefined ? 0 : Math.max(0, Math.min(1, (kg / (H * H * long) - 60) / 80)), bulk = kg === undefined || hoofed ? 0 : Math.max(0, Math.min(1, (kg - 60) / 120)),
    head = own(said.head) ?? (hoofed ? 0.19 : 0.2 + 0.045 * tiny) * long, neck = own(said.neck) ?? (hoofed ? 0.27 - 0.09 * stout : feet === 'pads' ? 0.12 : 0.2 - 0.085 * tiny - 0.04 * bulk) * long;
  // The neck begins inside the shoulders, so a part of it lies in the trunk's length.
  const trunk = Math.max(0.42 * long, Math.min(0.76 * long, long - 0.9 * head - (hoofed ? 0.6 : 0.8) * neck));
  out.torso = { length: share(trunk) }; out.head = { length: share(head) }; out.neck = { length: share(neck) };
  if (kg !== undefined) {
    const small = Math.max(0, Math.min(1, (8 - kg) / 7)), part = 0.62 - 0.05 * small,
      // Long legs go with a waist drawn up, short ones with a trunk that is as thick behind as before.
      full = Math.max(0.62, Math.min(0.8, 0.8 - (0.18 * (H / long - 0.42)) / 0.2)) + 0.08 * Math.max(0, Math.min(1, (kg - 150) / 250)), area = (kg * 0.001 * part * 4) / (Math.PI * full * trunk), ratio = typeof said.wide === 'number' && typeof said.deep === 'number' && said.deep > 0 ? Math.max(0.35, Math.min(1.25, said.wide / said.deep)) : hoofed ? 0.66 : feet === 'pads' ? 0.78 : H / long > 0.56 ? 0.64 : 0.72;
    const deep = Math.sqrt(area / ratio); out.torso.deep = Math.max(0.2, Math.min(0.82, share(deep))); out.torso.wide = share((deep * ratio * Math.min(1, out.torso.deep / share(deep))));
    if (out.torso.deep) out.neck.thick = out.torso.deep * (hoofed ? 0.52 : feet === 'pads' ? 0.72 : 0.62);
    const bone = ((kg * 1000) / 0.078) ** (1 / 2.73) / 2 / Math.PI / 1000; out.legs = { thick: share(bone * (hoofed ? 2.42 : feet === 'pads' ? 4.2 : 3.4)) };
  }
  return out;
}
