// How a description is read: numbers kept to what makes sense, words taken for the nearest there is, colours by the names people give
// them. What was put right is said (mend.ts); nothing here throws for something whose meaning is plain.
import * as THREE from 'three';
import { mended, nearest, brief, asPoint } from '../mend.ts';
import { rgb, type RGB, type V2, type V3 } from './bench.ts';

export type Say = Record<string, unknown>;
/** The object that was given, or an empty one: a single word stands for { made: word }, true for "as it comes". */
export const said = (x: unknown, word = 'made'): Say => (x && typeof x === 'object' && !Array.isArray(x) ? x as Say : typeof x === 'string' ? { [word]: x } : {});
/** A number from lo to hi, and said when it was outside. */
export function held(where: string, x: unknown, lo: number, hi: number, d: number): number {
  if (typeof x === 'string' && x.trim() && Number.isFinite(Number(x))) x = Number(x); if (typeof x !== 'number' || !Number.isFinite(x)) return d;
  const k = Math.max(lo, Math.min(hi, x)); if (k !== x) mended(`${where} is from ${brief(lo)} to ${brief(hi)} and was ${brief(x)}; ${brief(k)} is used`); return k;
}
export const whole = (where: string, x: unknown, lo: number, hi: number, d: number): number => Math.round(held(where, x, lo, hi, d));
/** One of the words there are: itself, what else it is called, or the nearest. */
export function named<T extends string>(where: string, x: unknown, all: readonly T[], d: T, like: Record<string, T> = {}): T {
  const by = (q: string): T | undefined => (Object.prototype.hasOwnProperty.call(like, q) ? like[q] : undefined); if (typeof x === 'boolean') return by(String(x)) ?? (x || !all.includes('none' as T) ? d : 'none' as T); if (x === undefined || x === null || x === '') return d; const w = String(x).trim().toLowerCase().replace(/[\s_]+/g, '-'); if (all.includes(w as T)) return w as T;
  // Another word for one of them is understood and not remarked upon; a guess is said.
  const meant = by(w) ?? w.split('-').reverse().map(q => (all.includes(q as T) ? q as T : by(q))).find(q => q); if (meant) return meant; const near = nearest(w, all) as T | null ?? by(nearest(w, Object.keys(like)) ?? '');
  mended(`${where}: there is no "${String(x).slice(0, 30)}"; "${near ?? d}" is used (there are ${all.join(', ')})`); return near ?? d;
}
/** What people call colours that no browser knows. */
const COLOURS: Record<string, string> = { cream: '#efe4c8', ivory: '#f1ead8', 'off-white': '#eeeae0', white: '#f2f0ea', chalk: '#ece9e1', bone: '#e3dac5', ochre: '#c9913f', ocher: '#c9913f', mustard: '#c8992f', terracotta: '#b85f3e', brick: '#a0523c', rust: '#9a4a28', sand: '#d3bd92', sandstone: '#cbb182', stone: '#a89e8c', limestone: '#d6cbb2', granite: '#8b8a88', slate: '#59616b', charcoal: '#3a3b3d', graphite: '#434548', sage: '#93a184', olive: '#6d6f3c', moss: '#68713c', forest: '#2f4d38', emerald: '#2c6e52', mint: '#a9cdb6', teal: '#2f6f73', navy: '#24344f', sky: '#8fb7d3', 'duck-egg': '#a9c6bf', aqua: '#7db6b3', burgundy: '#6b2430', wine: '#6e2636', oxblood: '#6a2622', crimson: '#a22a34', rose: '#c98f8c', blush: '#dcb7a6', salmon: '#d5907a', peach: '#e2b48f', apricot: '#dfa86c', coral: '#d6735c', lavender: '#a79bc0', plum: '#6a3f58', aubergine: '#4b2c42', oak: '#a67c4e', walnut: '#5f3f28', mahogany: '#6b3424', pine: '#c79f67', teak: '#8f5f38', ebony: '#2c2420', honey: '#c4873e', caramel: '#a9713c', chestnut: '#7b4227', chocolate: '#4d3224', coffee: '#5b4131', tan: '#c1996b', camel: '#b98e5c', beige: '#d9ccb0', taupe: '#8f8272', brass: '#b0893f', gold: '#c39a45', bronze: '#7d5a34', copper: '#a9653f', verdigris: '#6fa595', silver: '#b6babd', iron: '#4a4c4f', steel: '#8d949a', black: '#1f1f20', grey: '#8b8b88', gray: '#8b8b88', red: '#a5372c', green: '#4f7446', blue: '#3f6791', yellow: '#dbb551', orange: '#cd7336', brown: '#6f4e35', pink: '#d9a1a0', purple: '#6d4f80', natural: '#c8b78f', weathered: '#8d8373', thatch: '#a88f58', straw: '#c4aa66', adobe: '#c08e62' };
const LIGHTER = /^(pale|light|soft|faded|washed|bleached|whitewashed)$/, DARKER = /^(dark|deep|smoky|sooty|old|aged)$/;
/** A colour, however it was said. */
export function colour(where: string, x: unknown, d: string): RGB {
  if (x === undefined || x === null || x === true || x === '') return rgb(d); if (typeof x === 'number' && Number.isFinite(x)) return rgb(x); if (x instanceof THREE.Color) return [x.r, x.g, x.b]; if (Array.isArray(x) && x.length === 3 && x.every(v => typeof v === 'number')) { const k = x.some(v => v > 1) ? 255 : 1; return rgb(new THREE.Color().setRGB(x[0] / k, x[1] / k, x[2] / k, THREE.SRGBColorSpace)); }
  const w = String(x).trim().toLowerCase(); if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(w)) return rgb(w); if (/^(0x)[0-9a-f]{6}$/.test(w)) return rgb(Number(w)); if (/^(rgb|hsl)a?\(/.test(w)) return rgb(w);
  const key = w.replace(/[\s_]+/g, '-'), css = (THREE.Color.NAMES as Record<string, number>)[key.replace(/-/g, '')]; if (COLOURS[key]) return rgb(COLOURS[key]); if (css !== undefined) return rgb(css);
  // "Faded sage green": the colour that is named last and best, made lighter or darker as it says.
  const words = key.split('-'), hit = words.filter(q => COLOURS[q] || (THREE.Color.NAMES as Record<string, number>)[q] !== undefined); if (hit.length) { const base = hit[0] === 'off' ? hit[1] : hit.length > 1 && /^(green|blue|red|brown|grey|gray|white|yellow|pink|purple|orange|black)$/.test(hit[hit.length - 1]) ? hit[hit.length - 2] : hit[hit.length - 1]; let c = rgb(COLOURS[base] ?? (THREE.Color.NAMES as Record<string, number>)[base]); const to = (t: RGB, k: number) => { c = [c[0] + (t[0] - c[0]) * k, c[1] + (t[1] - c[1]) * k, c[2] + (t[2] - c[2]) * k]; }; if (words.some(q => LIGHTER.test(q))) to([0.86, 0.83, 0.76], 0.42); if (words.some(q => DARKER.test(q))) to([0.02, 0.018, 0.015], 0.45); return c; }
  mended(`${where}: "${String(x).slice(0, 30)}" is no colour known here (one is '#a0523c'); ${d} is used`); return rgb(d);
}
/** Where a thing stands: [x, z], [x, y, z], or an object with x and z. A height that was given is kept. */
export function spot(where: string, x: unknown, d: V3 = [0, 0, 0]): { at: V3; high: boolean } {
  if (Array.isArray(x) && x.length === 2 && x.every(v => typeof v === 'number' && Number.isFinite(v))) return { at: [x[0], 0, x[1]], high: false }; if (x && typeof x === 'object' && !Array.isArray(x) && typeof (x as { x?: unknown }).x === 'number' && typeof (x as { z?: unknown }).z === 'number') { const q = x as { x: number; y?: number; z: number }; return { at: [q.x, q.y ?? 0, q.z], high: typeof q.y === 'number' && q.y !== 0 }; }
  const p = asPoint(x); if (p && p.length >= 3) return { at: [p[0], p[1], p[2]], high: p[1] !== 0 }; if (x !== undefined && x !== null) mended(`${where}: at is [x, z] on the ground or [x, y, z]; ${JSON.stringify(x)?.slice(0, 40)} is neither, and ${d.map(brief).join(', ')} is used`); return { at: d, high: false };
}
/** Two numbers: [2, 3], or one for both. */
export const pair = (where: string, x: unknown, lo: number, hi: number, d: V2): V2 => (typeof x === 'number' ? [held(where, x, lo, hi, d[0]), held(where, x, lo, hi, d[1])] : Array.isArray(x) ? [held(where, x[0], lo, hi, d[0]), held(where, x[1] ?? x[0], lo, hi, d[1])] : d);
/** What a call was given that it does not take is said once, with what it does take. */
export function known(where: string, given: Say, all: readonly string[], also: Record<string, string> = {}): Say {
  const out: Say = {}, over: string[] = []; for (const [k, v] of Object.entries(given)) { if (v === undefined) continue; if (all.includes(k)) { out[k] = v; continue; } const n = also[k] ?? (k === 'colour' ? 'color' : nearest(k, all)); if (n && given[n] === undefined && out[n] === undefined) { out[n] = v; if (k !== 'colour') mended(`${where}: "${k.slice(0, 30)}" is taken for ${n}`); } else over.push(k); }
  if (over.length) mended(`${where}: it has no ${over.map(k => `"${k.slice(0, 30)}"`).join(', ')}, left out; it has ${all.join(', ')}`); return out;
}
