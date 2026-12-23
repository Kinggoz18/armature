// Units, number words and number patterns: one table for the plan, both extractors, validation and
// the facts gate (two copies of the unit table made the gate print NaN).
export type Kind = 'length' | 'count' | 'mass' | 'time' | 'angle' | 'text';

const UNITS: Record<string, { kind: Kind; to: number; canon: string }> = {};
const add = (canon: string, kind: Kind, to: number, names: string[]) => { for (const n of [canon, ...names]) UNITS[n] = { kind, to, canon }; };
add('m', 'length', 1, ['metre', 'metres', 'meter', 'meters']);
add('cm', 'length', 0.01, ['centimetre', 'centimetres', 'centimeter', 'centimeters']);
add('mm', 'length', 0.001, ['millimetre', 'millimetres', 'millimeter', 'millimeters']);
add('km', 'length', 1000, ['kilometre', 'kilometres', 'kilometer', 'kilometers']);
add('ft', 'length', 0.3048, ['foot', 'feet']);
add('in', 'length', 0.0254, ['inch', 'inches']);
add('kg', 'mass', 1, ['kilogram', 'kilograms']);
add('g', 'mass', 0.001, ['gram', 'grams']);
add('t', 'mass', 1000, ['tonne', 'tonnes']);
add('lb', 'mass', 0.45359237, ['lbs', 'pound', 'pounds']);
add('s', 'time', 1, ['second', 'seconds']);
add('min', 'time', 60, ['minute', 'minutes']);
add('h', 'time', 3600, ['hour', 'hours']);
add('deg', 'angle', 1, ['degree', 'degrees', '°']);

export const unitOf = (u: string) => UNITS[String(u).trim().toLowerCase()] ?? null;
/** Every spelling the plan accepts, longest first (for matching in text). */
export const UNIT_NAMES = Object.keys(UNITS).sort((a, b) => b.length - a.length);
export const SHORT_UNITS = [...new Set(Object.values(UNITS).map(u => u.canon))];
/** Convert a value from one unit to another of the same kind (null if they differ). */
export function convert(v: number, from: string, to: string): number | null {
  const a = unitOf(from), b = unitOf(to);
  return a && b && a.kind === b.kind ? (v * a.to) / b.to : null;
}

export const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, sixteen: 16, twenty: 20, single: 1, twin: 2, pair: 2 };
/** A number as pages write it: 1,234.5 · 4 500 (a space or thin space between thousands) · 12,5 · 12.5 · 12 */
export const NUM = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{1,3}(?:[ \u00a0\u2009\u202f]\d{3})+(?:[.,]\d+)?|\d+,\d{1,2}(?!\d)|\d+(?:\.\d+)?)`;
/** The value of a number matched by NUM. */
export function parseNumber(text: string): number {
  const t = text.trim();
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(t)) return Number(t.replace(/,/g, ''));
  if (/^\d{1,3}(?:[ \u00a0\u2009\u202f]\d{3})+(?:[.,]\d+)?$/.test(t)) return Number(t.replace(/[ \u00a0\u2009\u202f]/g, '').replace(',', '.'));
  if (/^\d+,\d{1,2}$/.test(t)) return Number(t.replace(',', '.'));
  return Number(t);
}
