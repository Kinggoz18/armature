// The colours of a bird by the names its places have in a field guide. Somebody who describes one knows that its throat is red and its
// rump white; where in metres the rump of a leaning bird is, they do not. The stance knows. Broad places lie under narrow ones, whatever
// the order they were said in, and an edge between two falls between feathers, so it is ragged by itself.
import * as THREE from 'three';
import { mended, nearest } from '../mend.ts';
import { clamp, curve, mixed, none, rgb, smooth, type RGB, type Reader } from './words.ts';
import type { Mark } from './plume.ts';
import type { Stance } from './stance.ts';
import type { Skull } from './face.ts';
import type { Line } from './flesh.ts';

/** How deep a place lies: 0 the broad ones, 3 the lines and spots on top of all. */
const DEPTH = {
  upperparts: 0, underparts: 0, head: 0.5, neck: 0.6, back: 1, breast: 1, belly: 1.1, flanks: 1.2, vent: 1.3, rump: 1.3, shoulders: 1.2, thighs: 1.4, face: 1, crown: 1.2, nape: 1.1, cheek: 1.5, throat: 1.4, chin: 1.6, forehead: 1.6, disc: 1.7, 'disc-rim': 2.2, collar: 2, 'breast-band': 2, moustache: 2.4, 'eye-stripe': 2.5, eyebrow: 2.6, lores: 2.7, 'eye-ring': 2.9,
  wings: 1, coverts: 1.5, 'greater-coverts': 1.7, 'wing-bar': 2.5, flight: 1.5, primaries: 1.8, secondaries: 1.8, speculum: 2.4, 'wing-tips': 2.5, underwing: 1.5, tail: 1, 'tail-tip': 2, 'tail-edges': 2, 'tail-coverts': 1.5, undertail: 1.5, crest: 1.5,
} as const;
export type Place = keyof typeof DEPTH;
export const PLACES = Object.keys(DEPTH) as Place[];
const LIKE: Record<string, Place> = { mantle: 'back', upperpart: 'upperparts', upper: 'upperparts', top: 'upperparts', underpart: 'underparts', under: 'underparts', below: 'underparts', body: 'underparts', chest: 'breast', bib: 'throat', gorget: 'throat', foreneck: 'throat', hindneck: 'nape', cap: 'crown', cheeks: 'cheek', ears: 'cheek', auriculars: 'cheek', mask: 'eye-stripe', eyestripe: 'eye-stripe', eyeline: 'eye-stripe', 'eye-line': 'eye-stripe', supercilium: 'eyebrow', brow: 'eyebrow', malar: 'moustache', 'facial-disc': 'disc', 'facial-disk': 'disc', disk: 'disc', scapulars: 'shoulders', shoulder: 'shoulders', sides: 'flanks', side: 'flanks', stomach: 'belly', 'under-tail': 'undertail', wing: 'wings', 'wing-coverts': 'coverts', 'lesser-coverts': 'coverts', 'median-coverts': 'coverts', 'flight-feathers': 'flight', remiges: 'flight', rectrices: 'tail', 'wing-tip': 'wing-tips', wingtips: 'wing-tips', wingtip: 'wing-tips', 'wing-bars': 'wing-bar', 'wing-patch': 'speculum', 'outer-tail': 'tail-edges', 'tail-sides': 'tail-edges', legs: 'thighs', trousers: 'thighs', leggings: 'thighs', necklace: 'collar', ring: 'collar', 'neck-ring': 'collar', 'breast-stripe': 'breast-band', 'underwings': 'underwing' };
export const MARKS = ['bars', 'spots', 'streaks', 'scales', 'speckles', 'tips', 'eyes', 'patches'] as const;
const MARK_LIKE: Record<string, (typeof MARKS)[number]> = { barred: 'bars', barring: 'bars', stripes: 'bars', bands: 'bars', dots: 'spots', stars: 'spots', streaked: 'streaks', scaled: 'scales', scalloped: 'scales', edges: 'scales', fringes: 'scales', mottled: 'speckles', mottle: 'speckles', freckles: 'speckles', vermiculation: 'speckles', vermiculated: 'speckles', eyespots: 'eyes', ocelli: 'eyes', tipped: 'tips', patchy: 'patches', pied: 'patches' };
export interface Pattern<K extends string = Place, M extends string = (typeof MARKS)[number]> { kind: M; color: RGB; /** From one to the next, as a share of the body. */ size: number; amount: number; on: K[] | null; /** What else was said of it. */ more: Record<string, unknown> }
export interface Plan<K extends string = Place, M extends string = (typeof MARKS)[number]> { base: RGB; paint: Map<K, RGB>; patterns: Pattern<K, M>[]; order: K[] }
/** The places of one kind of animal by name, how deep each lies and what else each is called; and the markings there are for it. */
export interface Book<K extends string, M extends string> { places: K[]; placeOf(what: string, k: string): K | null; planOf(what: string, r: Reader, base: string, paint: unknown, pattern: unknown, more?: [K, string | undefined][]): Plan<K, M> }
export function bookOf<K extends string, M extends string>(depth: Record<K, number>, like: Record<string, K>, marks: readonly M[], markLike: Record<string, M>, usual: M, extra: string[] = []): Book<K, M> {
  const places = Object.keys(depth) as K[], placeOf = (r: string, k: string): K | null => { const s = k.trim().toLowerCase().replace(/([a-z])([A-Z])/g, '$1-$2').replace(/[\s_]+/g, '-'), p = (places as string[]).includes(s) ? s as K : like[s] ?? nearest(s, [...places, ...Object.keys(like)]), q = p ? like[p] ?? p as K : null; if (!q) mended(`${r} has no place "${k.slice(0, 30)}" (there are ${places.join(', ')})`); return q; };
  return { places, placeOf, planOf(what, r, base, paint, pattern, more = []) {
    const map = new Map<K, RGB>(); for (const [k, v] of Object.entries((paint && typeof paint === 'object' ? paint : {}) as Record<string, unknown>)) { const p = placeOf(`${what} paint`, k); if (p && v !== undefined && v !== null) map.set(p, rgb(r.color(`paint.${k}`, v, base))); } for (const [k, v] of more) if (v && !map.has(k)) map.set(k, rgb(v));
    const list = (Array.isArray(pattern) ? pattern : pattern ? [pattern] : []).map(p => (typeof p === 'string' ? { kind: p } : p)).filter(p => p && typeof p === 'object' && !none(p) && !/gloss|irid|shee?n|shin/i.test(String((p as { kind?: unknown }).kind))).slice(0, 8).map((p0, i): Pattern<K, M> => { const p = r.part<Record<string, unknown>>(`pattern ${i + 1}`, p0, ['kind', 'color', 'size', 'amount', 'on', 'scale', ...extra]), on = p.on === undefined || p.on === null ? null : (Array.isArray(p.on) ? p.on : [p.on]).map(q => placeOf(`${what} pattern.on`, String(q))).filter((q): q is K => !!q); return { kind: r.word('pattern.kind', p.kind, marks, usual, markLike), color: rgb(r.color('pattern.color', p.color, '#2a2018')), size: r.num('pattern.size', p.size ?? p.scale, 0.01, 1, 0.07), amount: r.num('pattern.amount', p.amount, 0, 1, 0.4), on: on?.length ? on : null, more: p }; });
    return { base: rgb(base), paint: map, patterns: list, order: [...map.keys()].sort((a, b) => depth[a] - depth[b]) };
  } };
}
export const { placeOf, planOf } = bookOf<Place, (typeof MARKS)[number]>(DEPTH, LIKE, MARKS, MARK_LIKE, 'spots');

export type Weights = Partial<Record<Place, number>>;
/** How much a place on the skin belongs to each named place. */
export type Belongs = (p: THREE.Vector3) => Weights;
export function placesOn(s: Stance, k: Skull, line: Line[]): Belongs {
  const away = s.head.clone().invert(), h = new THREE.Vector3(), d = new THREE.Vector3(), n = line.length, long = smooth(0.35, 0.9, s.shape.neck.length), f = k.flat, ey = { x: k.eye.x / k.wx, y: k.eye.y / k.hy, z: k.eye.z / k.lz }, ring = lerp1(0.42, 0.72, smooth(0.3, 1, s.shape.neck.length)), thin = 0.032 / Math.max(0.12, line.reduce((a, l, i) => a + (i ? l.p.distanceTo(line[i - 1].p) : 0), 0)), edge = curve([[0, 0.66], [0.45, 0.88], [0.9, 1.0], [1.57, 0.98], [2.2, 0.9], [2.8, 0.94], [3.15, 1.0]]), band = (x: number, a: number, b: number, e: number) => smooth(a - e, a + e, x) * (1 - smooth(b - e, b + e, x));
  return p => {
    h.copy(p).applyMatrix4(away); const x = Math.abs(h.x) / k.wx, y = h.y / k.hy, z = h.z / k.lz, hd = Math.hypot(x, y, z * 0.92), head = 1 - smooth(1.12, 1.42, hd);
    let q = 0, best = Infinity, ri = 0; for (let i = 0; i < n; i++) { const e = line[i].p.distanceToSquared(p); if (e < best) { best = e; ri = i; } } q = ri / (n - 1); const rib = line[ri]; d.copy(p).sub(rib.p); const nu = d.dot(rib.up) / Math.max(1e-6, Math.sqrt(Math.max(1e-12, d.lengthSq() - d.dot(rib.t) ** 2))), by = Math.sqrt(best) / Math.max(1e-4, rib.r);   // 1 on the nape, -1 at the throat; how far off the neck
    d.copy(p).sub(s.C); const t = d.dot(s.A) + 0.5, tc = clamp(t), v = d.dot(s.U) - (s.top(tc) - s.bottom(tc)) / 2, dors = v / Math.max(0.02, (s.top(tc) + s.bottom(tc)) / 2), flank = Math.abs(p.x) / Math.max(0.02, s.half(tc));
    const neck = (1 - head) * smooth(0.04, 0.3, q) * (1 - smooth(0.9, 0.8, t) * smooth(1.35, 1.0, Math.hypot(dors, flank))), trunk = Math.max(0, 1 - head - neck), belowN = smooth(0.1, -0.45, nu), throatN = smooth(0.24, -0.3, nu), aboveN = smooth(-0.05, 0.5, nu), fore = 0.5 * smooth(0.62, 0.95, t) * smooth(0.3, 0.8, flank), up = smooth(0.0, 0.42, dors - 0.12 * flank + fore), low = 1 - up, wide = 1 - smooth(0.12, 0.52, dors - 0.12 * flank + fore), beside = smooth(0.62, 0.9, flank);
    const strip = (x0: number, y0: number, x1: number, y1: number, w: number) => { const dx = x1 - x0, dy = y1 - y0, u = clamp(((z - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)), e = Math.hypot(z - x0 - dx * u, y - y0 - dy * u); return 1 - smooth(w * 0.75, w * 1.15, e); };
    const heart = Math.hypot(x, y + 0.06) / edge(Math.atan2(x, y + 0.06)), disc = f > 0.3 ? head * smooth(0.02, 0.2, z) * (1 - smooth(0.88, 0.96, heart)) : 0, rim = f > 0.3 ? head * band(heart, 0.9, 1.06, 0.035) * smooth(-0.05, 0.12, z) : 0, chin = head * smooth(-0.25, -0.5, y) * smooth(-0.2, 0.15, z), foot = 0.55 + 0.25 * long;
    const out: Weights = {
      upperparts: trunk * up + neck * aboveN + head * smooth(0.1, 0.35, y - 0.25 * z), underparts: trunk * low + neck * belowN + head * smooth(-0.4, -0.62, y) * smooth(-0.4, 0, z), head: Math.max(head, (1 - head) * smooth(ring + thin * 0.4, ring + thin * 1.4, q) * smooth(1.6, 1.3, by)), neck,
      back: trunk * up * smooth(0.2, 0.34, t), rump: trunk * smooth(0.02, 0.35, dors) * smooth(0.34, 0.22, t), shoulders: trunk * band(t, 0.5, 0.9, 0.05) * band(dors, 0.12, 0.72, 0.1) * smooth(0.3, 0.6, flank), breast: trunk * wide * smooth(0.54, 0.66, t) + neck * throatN * smooth(foot, foot - 0.25, q), belly: trunk * smooth(-0.12, -0.42, dors) * smooth(0.66, 0.56, t) * smooth(0.1, 0.2, t), flanks: trunk * beside * smooth(0.28, 0.05, Math.abs(dors + 0.16)) * smooth(0.72, 0.6, t), vent: trunk * smooth(0.05, -0.25, dors) * smooth(0.24, 0.15, t), 'breast-band': trunk * smooth(0.15, -0.1, dors) * band(t, 0.74, 0.86, 0.03),
      nape: head * smooth(-0.35, -0.62, z) * smooth(-0.62, -0.3, y) * smooth(0.75, 0.45, y) + neck * aboveN * smooth(0.12, 0.35, q), throat: Math.max(chin, head * smooth(-0.42, -0.62, y) * smooth(-0.5, -0.1, z)) + neck * throatN * smooth(0.3 + 0.1 * long, 0.5 + 0.1 * long, q), collar: (1 - head) * band(q, ring - thin, ring + thin, 0.02) * smooth(1.5, 1.25, by),
      face: head * smooth(-0.5, -0.2, z + 0.25 * y) * smooth(0.6, 0.46, y + 0.25 * Math.max(0, -z)), crown: head * smooth(0.36, 0.52, y + 0.12 * Math.min(0, z)) * smooth(-0.95, -0.7, z), forehead: head * smooth(0.3, 0.45, z) * smooth(0.12, 0.26, y), cheek: head * band(z, -0.42, 0.36, 0.09) * band(y, -0.5, 0.06, 0.09) * smooth(0.4, 0.62, x), chin: head * smooth(-0.2, -0.36, y) * smooth(0.34, 0.5, z), lores: head * strip(0.95, -0.02, ey.z + 0.16, ey.y - 0.03, 0.15) * smooth(0.2, 0.34, x + 0.4 * (1 - z)), 'eye-stripe': head * strip(0.92, -0.02, ey.z, ey.y, 0.14) + head * strip(ey.z, ey.y, -0.62, ey.y - 0.1, 0.15), eyebrow: head * strip(0.72, 0.24, ey.z - 0.05, ey.y + 0.34, 0.1) + head * strip(ey.z - 0.05, ey.y + 0.34, -0.7, 0.3, 0.1), moustache: head * strip(0.72, -0.24, -0.05, -0.72, 0.13) * smooth(0.25, 0.4, x), 'eye-ring': head * (1 - smooth(1.75, 2.15, Math.hypot((h.x - Math.sign(h.x) * k.eye.x * 0) * 0, h.y - k.eye.y, h.z - k.eye.z) / k.eye.r)) * (f > 0.5 ? 0 : smooth(0.35, 0.5, x)), disc, 'disc-rim': rim,
    };
    return out;
  };
}
const lerp1 = (a: number, b: number, t: number) => a + (b - a) * t;

/** The colour somewhere, all that was said laid over one another in order, and the named place on top there. */
export function colourAt<K extends string>(plan: Plan<K, string>, w: Partial<Record<K, number>>): { c: RGB; top: K | null } { let c = plan.base, top: K | null = null; for (const k of plan.order) { const t = smooth(0.3, 0.6, w[k] ?? 0); if (t > 0) { c = mixed(c, plan.paint.get(k)!, t); if (t > 0.5) top = k; } } return { c, top }; }
/** The markings a feather there has: those on places it belongs to, or on all of it when no place was said. */
export function marksAt(plan: Plan, w: Weights, long: number): Mark[] { const out: Mark[] = []; for (const p of plan.patterns) { if (p.kind === 'patches') continue; if (p.on && !p.on.some(k => (w[k] ?? 0) > 0.5)) continue; out.push({ kind: p.kind, color: p.color, step: p.size / Math.max(long, 1e-3), amount: p.amount }); } return out; }
/** The colour of a place that is known by name alone (a wing's feathers), by what it is part of. */
export function named<K extends string>(plan: Plan<K, string>, ...chain: K[]): RGB { for (const k of chain) { const c = plan.paint.get(k); if (c) return c; } return plan.base; }
