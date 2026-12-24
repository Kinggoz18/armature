// What the rest of this folder shares: words and numbers put right, noise, colours, and a heap of triangles to fill.
import * as THREE from 'three';
import { mended, nearest, brief, asPoint } from '../mend.ts';
import { seeded } from '../geo/noise.ts';

export { seeded };
export type V3 = [number, number, number];
export type V2 = [number, number];
/** A colour in linear light, as the renderer reckons. */
export type RGB = [number, number, number];

export const TAU = Math.PI * 2, GOLDEN = Math.PI * (3 - Math.sqrt(5)), rad = THREE.MathUtils.degToRad;
export const clamp = (x: number, lo = 0, hi = 1): number => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a || 1e-9)); return t * t * (3 - 2 * t); };

/** A number kept to what makes sense, and said when it was not. */
export const held = (where: string, x: unknown, lo: number, hi: number, d: number): number => {
  if (typeof x === 'string' && x.trim() !== '' && Number.isFinite(Number(x))) x = Number(x);
  if (typeof x !== 'number' || !Number.isFinite(x)) { if (x !== undefined && x !== null) mended(`${where} is a number from ${lo} to ${hi}; ${brief(d)} is used`); return d; }
  if (x <= 0 && lo > 0) { mended(`${where} is above 0 and was ${brief(x)}; ${brief(d)} is used`); return d; }   // a size of nothing says nothing
  const k = clamp(x, lo, hi); if (k !== x) mended(`${where} is from ${lo} to ${hi} and was ${brief(x)}; ${brief(k)} is used`); return k;
};
/** One of the words there are; `like` turns what else people say into them. */
export const named = <T extends string>(where: string, x: unknown, all: readonly T[], d: T, like: Record<string, T> = {}): T => {
  if (x === undefined || x === null || x === true) return d; const s = String(x).trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (all.includes(s as T)) return s as T; const n = like[s] ?? (nearest(s, all) as T | null) ?? like[nearest(s, Object.keys(like)) ?? ''];
  if (!n || !like[s]) mended(`${where}: there is no "${String(x).slice(0, 30)}"; "${n ?? d}" is used (there are ${all.join(', ')})`); return n ?? d;
};
/** Members a call does not have are said, so that a guess is not lost in silence. */
export const known = (where: string, spec: object, all: readonly string[]): void => {
  const over = Object.keys(spec).filter(k => !all.includes(k) && (spec as Record<string, unknown>)[k] !== undefined); if (over.length) mended(`${where}: it has no ${over.slice(0, 5).map(k => `"${k.slice(0, 24)}"`).join(', ')}, left out (it has ${all.join(', ')})`);
};
/** Two numbers, however they were given: one number is both, a list is its least and its most. */
export const span = (where: string, x: unknown, lo: number, hi: number, d: V2): V2 => {
  if (typeof x === 'number') { const v = held(where, x, lo, hi, d[0]); return [v, v]; }
  if (Array.isArray(x) && x.length >= 2) { const a = held(where, x[0], lo, hi, d[0]), b = held(where, x[1], lo, hi, d[1]); return a <= b ? [a, b] : [b, a]; } return d;
};
/** Places on the ground: one [x, z], a list of them, or points in space read from above. */
export const spots = (where: string, x: unknown): V2[] => {
  if (x === undefined || x === null) return []; const one = (p: unknown): V2 | null => { if (Array.isArray(p) && p.every(v => typeof v === 'number')) return p.length === 2 ? [p[0], p[1]] : p.length >= 3 ? [p[0], p[2]] : null; const q = asPoint(p); return q ? [q[0], q[2] ?? q[1]] : null; };
  const single = one(x); if (single) return [single]; const out = Array.isArray(x) ? x.map(one).filter((p): p is V2 => !!p && p.every(Number.isFinite)) : []; if (!out.length) mended(`${where} is [x, z] in metres, or a list of them; what was given is left out`); return out;
};

/** A colour as the renderer reckons it; what is no colour is said and `d` is used. */
export const lin = (c: unknown, d = '#888888'): RGB => { const k = new THREE.Color(); try { k.set(c as THREE.ColorRepresentation); if (![k.r, k.g, k.b].every(Number.isFinite) || (typeof c !== 'string' && typeof c !== 'number' && !(c as THREE.Color)?.isColor)) k.set(d); } catch { k.set(d); } return [k.r, k.g, k.b]; };
export const colours = (c: unknown, d: string[]): RGB[] => { const l = (Array.isArray(c) ? c : c === undefined || c === null ? d : [c]).filter(v => typeof v === 'string' || typeof v === 'number'); return (l.length ? l : d).map(v => lin(v)); };
export const mixed = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const times = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
export const luma = (c: RGB): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/** A colour turned a little: lighter or darker, warmer or cooler, as no two leaves are the same. */
export const varied = (c: RGB, light: number, warm: number): RGB => [c[0] * light * (1 + warm), c[1] * light, c[2] * light * (1 - warm)];

/** Seeded noise that never repeats within a scene: a smooth field from about -1 to 1. (three's ImprovedNoise has one fixed table and is three times slower.) */
export class Noise {
  private readonly cx = Float32Array.from({ length: 256 }, (_, i) => Math.cos((i / 256) * TAU)); private readonly cy = Float32Array.from({ length: 256 }, (_, i) => Math.sin((i / 256) * TAU));
  private readonly p = new Uint8Array(1024); private readonly gx = new Float32Array(256); private readonly gy = new Float32Array(256); private readonly gz = new Float32Array(256);
  constructor(seed: number) {
    const r = seeded(seed * 7919 + 17), t = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; }
    for (let i = 0; i < 1024; i++) this.p[i] = t[i & 255];
    for (let i = 0; i < 256; i++) { const a = r() * TAU, z = r() * 2 - 1, q = Math.sqrt(1 - z * z); this.gx[i] = Math.cos(a) * q; this.gy[i] = z; this.gz[i] = Math.sin(a) * q; }
  }
  /** On the plane. */
  at(x: number, y: number): number {
    const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = X & 255, b = Y & 255, p = this.p, su = u * u * u * (u * (u * 6 - 15) + 10), sv = v * v * v * (v * (v * 6 - 15) + 10);
    const A = p[a] + b, B = p[a + 1] + b, h0 = p[A], h1 = p[B], h2 = p[A + 1], h3 = p[B + 1], gx = this.cx, gy = this.cy, n00 = gx[h0] * u + gy[h0] * v, n10 = gx[h1] * (u - 1) + gy[h1] * v, n01 = gx[h2] * u + gy[h2] * (v - 1), n11 = gx[h3] * (u - 1) + gy[h3] * (v - 1);
    return (n00 + su * (n10 - n00) + sv * (n01 + su * (n11 - n01) - n00 - su * (n10 - n00))) * 1.5;
  }
  /** In space. */
  in(x: number, y: number, z: number): number {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = x - X, v = y - Y, w = z - Z, a = X & 255, b = Y & 255, c = Z & 255, p = this.p, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), sw = w * w * (3 - 2 * w);
    const g = (h: number, du: number, dv: number, dw: number) => this.gx[h] * du + this.gy[h] * dv + this.gz[h] * dw, A = p[a] + b, B = p[a + 1] + b, x0 = p[A] + c, x1 = p[B] + c, x2 = p[A + 1] + c, x3 = p[B + 1] + c;
    const l = (s: number, t: number, k: number) => s + (t - s) * k, lo = l(l(g(p[x0], u, v, w), g(p[x1], u - 1, v, w), su), l(g(p[x2], u, v - 1, w), g(p[x3], u - 1, v - 1, w), su), sv), hi = l(l(g(p[x0 + 1], u, v, w - 1), g(p[x1 + 1], u - 1, v, w - 1), su), l(g(p[x2 + 1], u, v - 1, w - 1), g(p[x3 + 1], u - 1, v - 1, w - 1), su), sv);
    return l(lo, hi, sw) * 1.6;
  }
  /** Layers of it, each about twice as fine and half as strong. */
  sum(x: number, y: number, octaves: number, gain = 0.5): number { let v = 0, a = 1, n = 0, f = 1; for (let o = 0; o < octaves; o++) { v += a * this.at(x * f + o * 17.3, y * f - o * 9.7); n += a; a *= gain; f *= 2.03; } return v / n; }
  sumIn(x: number, y: number, z: number, octaves: number, gain = 0.5): number { let v = 0, a = 1, n = 0, f = 1; for (let o = 0; o < octaves; o++) { v += a * this.in(x * f + o * 17.3, y * f + o * 5.1, z * f - o * 9.7); n += a; a *= gain; f *= 2.03; } return v / n; }
  /** Sharp crests with valleys between, 0 to 1: the shape running water leaves. */
  ridge(x: number, y: number, octaves: number, gain = 0.5): number { let v = 0, a = 0.5, w = 1, f = 1, n = 0; for (let o = 0; o < octaves; o++) { let k = 1 - Math.abs(this.at(x * f + o * 31.7, y * f + o * 11.3)); k *= k; v += k * a * w; n += a; w = clamp(k * 1.9); f *= 2.07; a *= gain * 1.02; } return v / n; }
}

/** Triangles being gathered: points with their way out, their place in a picture and their colour. */
/** How what was heaped up gives in the wind, for a geometry made before it was known whether there is any. */
export const SWAY = new WeakMap<THREE.BufferGeometry, Float32Array>();
export class Heap {
  /** Whether there is wind: not known until the light is set, and then for all that is made after. */ static wind: 'unknown' | 'none' | 'some' = 'unknown';
  /** How high the root of what is being put in lies; how tall all of it is, how far it bends (radians in a full wind; below 0 it stands in water), how much it flutters (metres). */ root = 0; sway: V3 = [1, 0, 0]; private S = new Float32Array(Heap.wind === 'none' ? 0 : 4 * 4096); private any = false;
  /** Where flowers are on what is grown, and the way each looks: a bee is set there. */ readonly heads: { at: V3; way: V3 }[] = [];
  private P = new Float32Array(3 * 4096); private N = new Float32Array(3 * 4096); private U = new Float32Array(2 * 4096); private C = new Float32Array(3 * 4096); private I = new Uint32Array(3 * 4096); n = 0; private m = 0;
  /** What hangs on it and has a skin of its own: fruit among leaves. It goes wherever this goes. */ with: Heap | null = null; beside(): Heap { return (this.with ??= new Heap()); }
  at(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, r: number, g: number, b: number): number {
    const i = this.n; if (3 * i + 3 > this.P.length) { const more = <T extends Float32Array>(a: T): T => { const q = new Float32Array(a.length * 2) as T; q.set(a); return q; }; this.P = more(this.P); this.N = more(this.N); this.U = more(this.U); this.C = more(this.C); if (this.S.length) this.S = more(this.S); }
    const o = 3 * i; this.P[o] = x; this.P[o + 1] = y; this.P[o + 2] = z; this.N[o] = nx; this.N[o + 1] = ny; this.N[o + 2] = nz; this.U[2 * i] = u; this.U[2 * i + 1] = v; this.C[o] = r; this.C[o + 1] = g; this.C[o + 2] = b; if (this.S.length) { const q = 4 * i, w = this.sway; this.S[q] = y - this.root; this.S[q + 1] = w[0]; this.S[q + 2] = w[1]; this.S[q + 3] = w[2]; } this.n = i + 1; return i;
  }
  tri(a: number, b: number, c: number): void { if (this.m + 3 > this.I.length) { const q = new Uint32Array(this.I.length * 2); q.set(this.I); this.I = q; } this.I[this.m++] = a; this.I[this.m++] = b; this.I[this.m++] = c; }
  /** Whether three of its points, in this order, show their upper side to whoever looks down on them. */
  faces(a: number, b: number, c: number): boolean { const P = this.P, [i, j, k] = [3 * a, 3 * b, 3 * c]; return (P[j + 2] - P[i + 2]) * (P[k] - P[i]) - (P[j] - P[i]) * (P[k + 2] - P[i + 2]) > 0; }
  quad(a: number, b: number, c: number, d: number): void { this.tri(a, b, c); this.tri(a, c, d); }
  get triangles(): number { return this.m / 3; }
  /** Another heap put in as it stands, moved, turned about the upright and sized, its colours times one; `grain` takes the place of where its points are in a picture. */
  put(h: Heap, x: number, y: number, z: number, turn: number, size: number, tint: RGB = [1, 1, 1], tall = size, lean?: { x: number; z: number }, grain?: number): void {
    if (h.any) this.any = true; if (h.with) this.beside().put(h.with, x, y, z, turn, size, tint, tall, lean, grain);
    const c = Math.cos(turn), s = Math.sin(turn), o = this.n, lx = lean?.x ?? 0, lz = lean?.z ?? 0;
    for (let i = 0; i < h.n; i++) { const k = 3 * i, px = h.P[k] * size, py = h.P[k + 1] * tall, pz = h.P[k + 2] * size, nx = h.N[k], nz = h.N[k + 2], X = c * px + s * pz + lx * py, Z = -s * px + c * pz + lz * py; this.at(x + X, y + py, z + Z, c * nx + s * nz, h.N[k + 1], -s * nx + c * nz, grain ?? h.U[2 * i], grain ?? h.U[2 * i + 1], h.C[k] * tint[0], h.C[k + 1] * tint[1], h.C[k + 2] * tint[2]); if (this.S.length) { const q = 4 * (this.n - 1), e = 4 * i; if (h.S.length) { this.S[q] = h.S[e] * tall; this.S[q + 1] = h.S[e + 1] * tall; this.S[q + 2] = h.S[e + 2]; this.S[q + 3] = h.S[e + 3]; } else this.S[q] = py; } }
    for (let i = 0; i < h.m; i += 3) this.tri(h.I[i] + o, h.I[i + 1] + o, h.I[i + 2] + o);
  }
  /** All that is in it drawn in towards the upright, by as much as is said for each height. */
  squeeze(by: (y: number) => number): void { for (let i = 0; i < this.n; i++) { const k = by(this.P[3 * i + 1]); this.P[3 * i] *= k; this.P[3 * i + 2] *= k; } }
  /** Each of its points, or some of them, and the way its skin looks there, put where `fn` says; what hangs on it with a skin of its own is another heap. */
  warp(fn: (p: V3, n: V3, i: number) => void, from = 0, to = this.n): void { const p: V3 = [0, 0, 0], n: V3 = [0, 0, 0]; for (let i = Math.max(0, from); i < Math.min(to, this.n); i++) { const k = 3 * i; for (let z = 0; z < 3; z++) { p[z] = this.P[k + z]; n[z] = this.N[k + z]; } fn(p, n, i); for (let z = 0; z < 3; z++) { this.P[k + z] = p[z]; this.N[k + z] = n[z]; } } }
  /** All of it lower by so much. */ sink(by: number): void { for (let i = 0; i < this.n; i++) this.P[3 * i + 1] -= by; }
  /** How far it reaches: across from the upright, and up. */
  reach(): { r: number; top: number; low: number } { let r = 0, top = -Infinity, low = Infinity; for (let i = 0; i < this.n; i++) { r = Math.max(r, Math.hypot(this.P[3 * i], this.P[3 * i + 2])); top = Math.max(top, this.P[3 * i + 1]); low = Math.min(low, this.P[3 * i + 1]); } return { r, top, low }; }
  /** How it gives in the wind from here on; nothing said, it stands still. */
  gives(root = 0, tall = 1, bend = 0, flutter = 0): this { this.root = root; this.sway = [Math.max(1e-3, tall), bend, flutter]; if (bend || flutter) this.any = true; return this; }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); if (this.S.length && this.any) { const s = this.S.slice(0, 4 * this.n); if (Heap.wind === 'some') g.setAttribute('sway', new THREE.BufferAttribute(s, 4)); else SWAY.set(g, s); } g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, 3 * this.n), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, 3 * this.n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.U.slice(0, 2 * this.n), 2)); g.setAttribute('color', new THREE.BufferAttribute(this.C.slice(0, 3 * this.n), 3)); g.setIndex(new THREE.BufferAttribute(this.I.slice(0, this.m), 1)); return g;
  }
}
/** What programs call the members of these descriptions besides their own names: taken for what they mean, where the member itself was not given. */
const AKA: Record<'land' | 'trees' | 'plants' | 'rocks', string> = {
  land: 'terrain:relief shape:relief ground:cover surface:cover covers:cover road:path track:path background:far distance:far horizon:far rocks:rock rockColor:rock precipitation:falling weather:falling',
  trees: 'leafColor:color leavesColor:color foliageColor:color foliage:color leaves:leaf trunkColor:barkColor trunkWidth:trunk trunkThickness:trunk spread:width crownWidth:width spacing:each every:each position:at blossoms:blossom blossomColor:blossom flowerColor:blossom fruits:fruit shape:crown canopy:crown snowy:snow number:count twist:bend twisted:bend gnarled:bend crooked:bend curve:bend curved:bend',
  plants: 'flowerColor:flower petalColor:flower bloom:flower leafColor:color stemColor:color foliage:color kind:form type:form spacing:each every:each position:at fruits:fruit rowSpacing:rows spread:width number:count pot:in',
  rocks: 'kind:shape type:shape form:shape spacing:each every:each position:at mossy:moss snowy:snow number:count sharpness:sharp',
};
export function renamed<T>(what: keyof typeof AKA, given: T): T {
  if (!given || typeof given !== 'object' || Array.isArray(given)) return given; const o = { ...given } as Record<string, unknown>; for (const pair of AKA[what].split(' ')) { const [from, to] = pair.split(':'); if (o[from] === undefined) continue; if (o[to] === undefined) o[to] = o[from]; delete o[from]; } return o as T;
}
