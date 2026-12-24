// The small things every description here needs: numbers kept to what makes sense, words taken for the nearest there is, curves through a
// few points, colours as a screen shows them and as light adds them.
import * as THREE from 'three';
import { mended, nearest, brief } from '../mend.ts';

export type V3 = [number, number, number];
/** A colour as a screen shows it, each part 0 to 1. */
export type RGB = [number, number, number];
export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a || 1e-9)); return t * t * (3 - 2 * t); };
/** A number from 0 to 1 that belongs to a place in a list, always the same one. */
export const chance = (i: number, k = 0): number => { let h = Math.imul((i | 0) + 1, 374761393) ^ Math.imul((k | 0) + 1, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** A smooth curve through [at, value] points that never swings past them. */
export function curve(p: readonly (readonly [number, number])[]): (t: number) => number {
  const n = p.length, s = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => (i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : (2 * s[i - 1] * s[i]) / (s[i - 1] + s[i])));
  return t => { if (t <= p[0][0]) return p[0][1]; if (t >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (t > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], u = (t - p[i][0]) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * p[i + 1][1] + (u3 - u2) * h * m[i + 1]; };
}

/** Said, but said to be none: a crest of kind 'none' is no crest. */
export const none = (x: unknown): boolean => x === false || x === null || x === 0 || (typeof x === 'string' && /^(none|no|nothing|off|plain|solid|absent|bald|without)$/i.test(x.trim())) || (!!x && typeof x === 'object' && !Array.isArray(x) && ['shape', 'kind', 'length', 'height', 'amount'].some(k => k in (x as object) && none((x as Record<string, unknown>)[k])));
/** Measures given in metres where shares of the body were asked for: the head says so, which no animal has a twentieth as long as itself.
 * Gives the description back in shares, and says it; `at`, angles and what counts are left as they are. */
export function inShares<T extends object>(what: string, g: T, head: unknown, least: number, length: unknown, long: (l: number) => number, keys: readonly string[]): T {
  if (typeof head !== 'number' || typeof length !== 'number' || head >= least || length > 0.8 || head > length) return g; const k = 1 / Math.max(1e-4, long(length)), turn = (o: unknown, depth: number): unknown => (Array.isArray(o) ? o.map(q => turn(q, depth)) : o && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype && depth < 4 ? Object.fromEntries(Object.entries(o).map(([n, v]) => [n, typeof v === 'number' && keys.includes(n) ? v * k : turn(v, depth + 1)])) : o);
  mended(`${what}: its measures are in metres; they are taken as shares of the body, which is what they are to be`); const { length: l, ...rest } = turn(g, 0) as Record<string, unknown>; void l; return { ...rest, length } as unknown as T;
}
/** Sizes told in metres where shares of the body are meant. Each is held both ways against what is usual there, and the whole description together: who writes one length out of a book in metres
 * writes them all so. `unit`: how long the body is, in metres; `usual`: what each size is on most, by where it stands in the description. */
export function inOwn<T extends object>(what: string, g: T, unit: number | undefined, usual: readonly (readonly [RegExp, number])[]): T {
  if (!unit || !(unit > 0) || unit > 0.8 || !g || typeof g !== 'object') return g; const off = (v: number, u: number) => Math.min(9, Math.log(v / u) ** 2 / 2); let all = 0;
  const walk = (o: unknown, path: string, f: (v: number, u: number, p: string) => number): unknown => (Array.isArray(o) ? o.map(q => walk(q, path, f)) : o && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype ? Object.fromEntries(Object.entries(o).map(([k, v]) => { const p = path ? `${path}.${k}` : k; if (/^(real|at|on|move|hold|school)$/.test(p)) return [k, v]; const u = typeof v === 'number' && v > 0 ? usual.find(([re]) => re.test(p))?.[1] : undefined; return [k, u !== undefined ? f(v as number, u, p) : walk(v, p, f)]; })) : o);
  walk(g, '', (v, u) => { all += off(v, u) - off(v / unit, u); return v; });
  const out = walk(g, '', (v, u, p) => { const e = off(v, u) - off(v / unit, u); /* the rest of the description weighs more the surer it is: a dragonfly's thin tail among nine shares is a share too */ if (e + 3 * Math.tanh(0.4 * (all - e)) <= 0.05) return v; return v / unit; }) as T; void what; return out;
}
/** A whole description by the names its members have here. One that is no member is taken as the nearest that was not given; `like` says of some words
 * which that is, 'legs.color' and 'real.span' what of a member it is, '' that it says nothing here. A colour under a name of its own (`breast`, `wingColor`) goes to that
 * place's paint. What is left over is left out, and told: a word nobody reads and nobody speaks of is said again the next time. */
export function members<T extends object>(what: string, spec: T, known: readonly string[], like: Record<string, string>): T {
  if (!spec || typeof spec !== 'object') return {} as T; const own = spec as Record<string, unknown>, out: Record<string, unknown> = {}, over: string[] = [], bag = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x); for (const k of known) if (own[k] !== undefined) out[k] = own[k];
  for (const [k, v] of Object.entries(own)) {
    if (known.includes(k) || v === undefined || v === null) continue; const flat = k.toLowerCase().replace(/[^a-z0-9]/g, ''), tint = typeof v === 'string' && (/^\s*(#|rgb|hsl)/i.test(v) || v.toLowerCase().replace(/\s+/g, '') in THREE.Color.NAMES), bare = flat.replace(/colou?rs?$/, '');
    let to: string | null = like[flat] ?? null; if (to === null && tint && bare) { const m = like[bare]?.split('.')[0] || nearest(bare, known); to = m && TINTED.includes(m) ? `${m}.color` : known.includes('paint') ? `paint.${k.replace(/[-_ ]?colou?rs?$/i, '').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()}` : m; } to ??= nearest(k, known); if (to === '') continue;
    const [a, b] = (to ?? '').split('.'), had = out[a]; if (!to || (b ? had !== undefined && !bag(had) || (bag(had) && had[b] !== undefined) : had !== undefined)) { over.push(k.slice(0, 24)); continue; }
    out[a] = b ? { ...(bag(had) ? had : {}), [b]: v } : v; mended(`${what}: ${k.slice(0, 24)} is taken as ${to}`);
  }
  if (over.length) mended(`${what} has no ${over.join(', ')}, left out; it has ${known.filter(k => k !== 'colour').join(', ')}`); return out as T;
}
/** For each part of a description the members that take a word, the words, and what else is said for them; the first of them says of what kind the part is. */
export type Takes = Record<string, readonly (readonly [member: string, words: readonly string[], like?: Readonly<Record<string, string>>])[]>;
/** Words that are measures too: tail: { thick: 0.08 } is how thick it is, tail: { thick: true } what kind it is. */
const MEASURES = /^(out|thick|thin|spread|wide|broad|long|short|high|low|deep|up|down|back|open|level|round)$/, KINDS = /^(kind|shape|type|style|form|sort|curve)$/, HAS_LENGTH = /^(horns|mane|ears|tail|dewlap|crest|bill|antennae|jaws)$/;
/** Members that only say how a part is: which it is, says their word. */
const STATE = /^(position|pose|posture|state|stance|status|carriage|carried|attitude|setting|manner|how|action)$/;
/** A word told as if it were a member, horns: { branched: true }, two that say one thing, wings: { half: 'spread' }, or tail: { brush: 0.4 }, says of what kind that part is: it goes to the member that takes such words, with what was told of it. So does a kind under another name, horns: { shape: 'branched' }. */
export function wordsIn<T extends object>(what: string, g: T, takes: Takes): T {
  const bag = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x) && Object.getPrototypeOf(x) === Object.prototype; if (!bag(g)) return g; const out: Record<string, unknown> = { ...g };
  const read = (part: string, p: unknown): unknown => {
    if (Array.isArray(p)) return p.map(q => read(part, q)); if (!bag(p)) return p; const q = { ...p }, by = takes[part], first = by[0];
    for (const [k, v] of Object.entries(p)) {
      if (by.some(([m]) => m === k) || !v || none(v)) continue; const word = k.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().replace(/[\s_]+/g, '-'), of = (w: string) => by.map(([m, words, like]) => [m, words.includes(w) ? w : like?.[w]] as const).find(([m, w]) => w !== undefined && q[m] === undefined);
      if (typeof v === 'string' && KINDS.test(k)) { if (q[first[0]] === undefined && (KINDS.test(first[0]) || of(v.toLowerCase())?.[0] === first[0])) { q[first[0]] = v; delete q[k]; } continue; }
      const tint = typeof v === 'string' && (/^\s*(#|rgb|hsl)/i.test(v) || v.toLowerCase().replace(/\s+/g, '') in THREE.Color.NAMES), said = typeof v === 'string' && !tint ? v.trim().toLowerCase().replace(/[\s_]+/g, '-') : '', how = STATE.test(word), hit = (said ? of(`${word}-${said}`) ?? of(`${said}-${word}`) ?? (how ? of(said) : undefined) : undefined) ?? of(word);
      // A word that only says how it is, position: 'halfway up', is of the member for that, and read there as the nearest there is.
      if (!hit && said && how && by.some(([m]) => m === 'hold') && q.hold === undefined) { delete q[k]; q.hold = v; mended(`${what} ${part}: ${k.slice(0, 24)} is read as hold`); continue; }
      if (!hit || (v !== true && !said && MEASURES.test(word))) continue;
      delete q[k]; q[hit[0]] = hit[1]; if (typeof v === 'number' && v !== 1 && v < 6 && HAS_LENGTH.test(part)) q.length ??= v; else if (tint) q.color ??= v; else if (bag(v)) for (const [a, b] of Object.entries(v)) q[a] ??= b; mended(`${what} ${part}: ${k.slice(0, 24)} is read as ${hit[0]}: '${hit[1]}'`);
    }
    return q;
  };
  for (const part of Object.keys(takes)) if (part in out) out[part] = read(part, out[part]); return out as T;
}
/** A word for one part alone, told for the whole animal: branched: true is what its horns are, ruff: '#5b3820' its mane. */
export function wordsUp<T extends object>(what: string, g: T, known: readonly string[], like: Readonly<Record<string, string>>, takes: Takes): T {
  if (!g || typeof g !== 'object') return g; const out = { ...g } as Record<string, unknown>, bag = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x) && Object.getPrototypeOf(x) === Object.prototype;
  for (const [k, v] of Object.entries(g)) {
    if (!v || none(v) || known.includes(k) || k.toLowerCase().replace(/[^a-z0-9]/g, '') in like || nearest(k, known)) continue; const word = k.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().replace(/[\s_]+/g, '-'); if (MEASURES.test(word)) continue;
    const hits = Object.entries(takes).flatMap(([part, by]) => by.filter(([, words]) => words.includes(word)).map(([m]) => [part, m] as const)); if (hits.length !== 1) continue; const [[part, m]] = hits, own = out[part]; if (own !== undefined && !bag(own)) continue;
    const tint = typeof v === 'string' && /^\s*(#|rgb|hsl)/i.test(v); delete out[k]; out[part] = { [m]: word, ...(bag(v) ? v : tint ? { color: v } : typeof v === 'number' && v !== 1 && v < 6 && HAS_LENGTH.test(part) ? { length: v } : {}), ...(own as object | undefined ?? {}) }; mended(`${what}: ${k.slice(0, 24)} is read as ${part}: { ${m}: '${word}' }`);
  }
  return out as T;
}
/** What one part of a description takes: its members, what else those are called, and where a colour told of it goes if it has none of its own. */
export interface Part { has: readonly string[]; like?: Readonly<Record<string, string>>; paint?: string }
/** The members of each part by the names they have here: a near name is taken for the one it is near, a colour goes to the paint of that place, and what is left over is told. */
export function partsSaid<T extends object>(what: string, g: T, parts: Readonly<Record<string, Part>>): T {
  const bag = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x) && Object.getPrototypeOf(x) === Object.prototype, out = { ...g } as Record<string, unknown>, paint: Record<string, unknown> = {};
  for (const [part, { has, like = {}, paint: place }] of Object.entries(parts)) {
    const p = out[part]; if (!bag(p)) continue; const q: Record<string, unknown> = {}, over: string[] = []; for (const [k, v] of Object.entries(p)) if (has.includes(k)) q[k] = v;
    for (const [k, v] of Object.entries(p)) {
      if (has.includes(k) || v === undefined || v === null) continue; const flat = k.toLowerCase().replace(/[^a-z0-9]/g, ''), tint = typeof v === 'string' && (/^\s*(#|rgb|hsl)/i.test(v) || v.toLowerCase().replace(/\s+/g, '') in THREE.Color.NAMES);
      const to = like[flat] ?? (/^(colou?rs?|tint|tone|main|base)$/.test(flat) && tint ? (has.includes('color') ? 'color' : place ? `paint.${place}` : null) : nearest(k, has)); if (to?.startsWith('paint.')) { if (tint) { paint[to.slice(6)] ??= v; mended(`${what} ${part}.${k.slice(0, 24)} is taken as ${to === 'paint.*' ? 'color' : `paint: { ${to.slice(6)} }`}`); } else over.push(k.slice(0, 24)); continue; }
      if (to === '') continue; if (to && q[to] === undefined) { q[to] = v; mended(`${what} ${part}: ${k.slice(0, 24)} is taken as ${to}`); } else over.push(k.slice(0, 24));
    }
    if (over.length) mended(`${what} ${part} has no ${over.join(', ')}, left out; it has ${has.join(', ')}`); out[part] = q;
  }
  const { '*': all, ...places } = paint; if (all !== undefined && out.color === undefined && out.colour === undefined) out.color = all; if (Object.keys(places).length) out.paint = { ...places, ...(bag(out.paint) ? out.paint : {}) }; return out as T;
}
/** Members that have a colour of their own. */
const TINTED = ['bill', 'eyes', 'legs', 'comb', 'wattle', 'crest', 'antennae', 'jaws', 'mouth'];
/** What was put right is said with the name of the thing it was said of. */
export interface Reader {
  num(name: string, x: unknown, lo: number, hi: number, d: number): number;
  word<T extends string>(name: string, x: unknown, all: readonly T[], d: T, like?: Record<string, T>): T;
  color(name: string, x: unknown, d: string): string;
  /** The members of one part of a description; a word or a number alone stands for the member it most plainly means. */
  part<T extends object>(name: string, x: unknown, known: readonly string[], alone?: Partial<Record<'string' | 'number' | 'boolean', string>>): T;
}
export function reader(what: string): Reader {
  const said = (t: string) => mended(`${what} ${t}`);
  return {
    num(name, x, lo, hi, d) { const v = typeof x === 'string' && x.trim() !== '' && Number.isFinite(Number(x)) ? Number(x) : x; if (typeof v !== 'number' || !Number.isFinite(v)) return d; const k = clamp(v, lo, hi); if (k !== v) said(`${name} is from ${lo} to ${hi} and was ${brief(v)}; ${k} is used`); return k; },
    word(name, x, all, d, like) {
      if (x === undefined || x === null || x === true) return d; const s = String(x).trim().toLowerCase().replace(/[\s_]+/g, '-'); if (all.includes(s as typeof d)) return s as typeof d;
      const l = like?.[s]; if (l) return l; const n = nearest(s, all) as typeof d | null; said(`${name}: there is no "${s.slice(0, 30)}"; "${n ?? d}" is used (there are ${all.join(', ')})`); return n ?? d;
    },
    color(name, x, d) { if (x === undefined || x === null || x === true) return d; if (typeof x === 'string' && /^#([0-9a-f]{4}|[0-9a-f]{8})$/i.test(x.trim())) x = x.trim().slice(0, x.trim().length === 5 ? 4 : 7);   // how clear it is belongs to the thing, not to its colour
      try { const c = new THREE.Color(x as THREE.ColorRepresentation); if ([c.r, c.g, c.b].every(Number.isFinite) && (typeof x !== 'string' || /^#|^rgb|^hsl/.test(x) || x.toLowerCase().replace(/\s+/g, '') in THREE.Color.NAMES)) return `#${c.getHexString()}`; } catch { /* below */ } said(`${name}: ${String(x).slice(0, 30)} is no colour (one is '#8a5a3c'); ${d} is used`); return d; },
    part(name, x, known, alone) {
      if (x === undefined || x === null || x === true) return {} as never; const kind = typeof x as 'string' | 'number' | 'boolean'; if (kind !== ('object' as never)) { const k = alone?.[kind]; if (k) return { [k]: x } as never; return {} as never; }
      const out: Record<string, unknown> = {}, over: string[] = []; for (const [k, v] of Object.entries(x as object)) { if (known.includes(k)) out[k] = v; else { const like = known.filter(q => k.length > 2 && (q.startsWith(k.toLowerCase()) || k.toLowerCase().startsWith(q))), n = nearest(k, known) ?? (like.length === 1 ? like[0] : null); if (n && !(n in (x as object))) { out[n] = v; said(`${name}: ${k.slice(0, 24)} is taken as ${n}`); } else over.push(k.slice(0, 24)); } }
      if (over.length) said(`${name} has no ${over.join(', ')}, left out; it has ${known.join(', ')}`); return out as never;
    },
  };
}

const C = new THREE.Color();
export const rgb = (c: string | number): RGB => { C.set(c as THREE.ColorRepresentation); C.getHex(); const h = C.getHex(THREE.SRGBColorSpace); return [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]; };
export const toLight = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const toScreen = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const light = (c: RGB): RGB => [toLight(c[0]), toLight(c[1]), toLight(c[2])];
export const mixed = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const bright = (c: RGB): number => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
/** The colour turned round the wheel, and made stronger or lighter. */
export const shifted = (c: RGB, turn: number, sat = 1, lum = 1): RGB => { const h = { h: 0, s: 0, l: 0 }; C.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace).getHSL(h, THREE.SRGBColorSpace); C.setHSL((h.h + turn / 360 + 1) % 1, clamp(h.s * sat), clamp(h.l * lum), THREE.SRGBColorSpace); return rgb(C.getHex()); };
export const v3 = (p: THREE.Vector3): V3 => [p.x, p.y, p.z];
export const vec = (p: readonly number[]): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);
export const deg = THREE.MathUtils.degToRad;
