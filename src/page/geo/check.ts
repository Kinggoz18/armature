// Shared by every geo helper: argument checks that name the argument and
// its range, the size limits that keep a program from asking for unbounded work, and provenance.
import * as THREE from 'three';

export const fail = (msg: string): never => { throw new Error(msg); };
/** Sizes are metres. Nothing smaller than a tenth of a millimetre or larger than a kilometre. */
export const MIN_SIZE = 1e-4, MAX_SIZE = 1000;
/** No helper returns, and no solid operation accepts, more triangles than this. */
export const MAX_TRIANGLES = 400_000;
const show = (x: unknown) => (typeof x === 'number' ? String(x) : typeof x === 'string' ? JSON.stringify(x.slice(0, 24)) : Array.isArray(x) ? 'an array' : typeof x);

/** A finite number from lo to hi, or an error naming the argument and the range. */
export function num(where: string, name: string, x: unknown, lo: number, hi: number, unit = ''): number {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < lo || x > hi) fail(`${where}: ${name} must be a number from ${lo} to ${hi}${unit ? ` ${unit}` : ''}, got ${show(x)}`);
  return x as number;
}
export const size = (where: string, name: string, x: unknown): number => num(where, name, x, MIN_SIZE, MAX_SIZE, 'm');
export function int(where: string, name: string, x: unknown, lo: number, hi: number): number {
  if (!Number.isInteger(x) || (x as number) < lo || (x as number) > hi) fail(`${where}: ${name} must be a whole number from ${lo} to ${hi}, got ${show(x)}`);
  return x as number;
}
export function oneOf<T extends string>(where: string, name: string, x: unknown, allowed: readonly T[]): T {
  if (typeof x !== 'string' || !allowed.includes(x as T)) fail(`${where}: ${name} must be one of ${allowed.join(', ')}, got ${show(x)}`);
  return x as T;
}
/** Unknown option keys are errors, as everywhere in the SDK. */
export function options<T extends object>(where: string, opts: unknown, allowed: readonly string[]): T {
  if (opts === undefined) return {} as T;
  if (opts === null || typeof opts !== 'object' || Array.isArray(opts)) fail(`${where}: options must be an object such as { ${allowed[0] ?? ''} }`);
  for (const k of Object.keys(opts as object)) if (!allowed.includes(k)) fail(`${where}: unknown option "${k}"; ${allowed.length ? `use ${allowed.join(', ')}` : 'it takes no options'}`);
  return opts as T;
}
/** A list of points, each `dims` finite numbers within ±MAX_SIZE. */
export function points<P extends number[]>(where: string, name: string, x: unknown, dims: number, min: number, max = 4096): P[] {
  if (!Array.isArray(x) || x.length < min || x.length > max) fail(`${where}: ${name} must be a list of ${min} to ${max} [${'xyz'.slice(0, dims).split('').join(', ')}] points, got ${Array.isArray(x) ? `${x.length} points` : show(x)}`);
  return (x as unknown[]).map((p, i) => {
    if (!Array.isArray(p) || p.length !== dims) fail(`${where}: ${name}[${i}] must be ${dims} numbers, got ${show(p)}`);
    return (p as unknown[]).map((v, k) => num(where, `${name}[${i}][${k}]`, v, -MAX_SIZE, MAX_SIZE, 'm')) as P;
  });
}
export const vec3 = (where: string, name: string, x: unknown, lo = -MAX_SIZE, hi = MAX_SIZE): [number, number, number] => {
  if (!Array.isArray(x) || x.length !== 3) fail(`${where}: ${name} must be [x, y, z], got ${show(x)}`);
  return (x as unknown[]).map((v, k) => num(where, `${name}[${k}]`, v, lo, hi)) as [number, number, number];
};
export type Axis = 'x' | 'y' | 'z';
export const AXES = ['x', 'y', 'z'] as const;
export const axis = (where: string, x: unknown, name = 'axis'): 0 | 1 | 2 => AXES.indexOf(oneOf(where, name, x, AXES)) as 0 | 1 | 2;

export function geometry(where: string, name: string, g: unknown): THREE.BufferGeometry {
  if (!(g instanceof THREE.BufferGeometry) || !g.getAttribute('position')) fail(`${where}: ${name} must be a geometry from geo.* or shapes.*, got ${show(g)}`);
  const n = triangles(g as THREE.BufferGeometry);
  if (n < 1 || n > MAX_TRIANGLES) fail(`${where}: ${name} has ${n} triangles; the limit is ${MAX_TRIANGLES}`);
  return g as THREE.BufferGeometry;
}
export const triangles = (g: THREE.BufferGeometry): number => Math.floor((g.index ? g.index.count : g.getAttribute('position')?.count ?? 0) / 3);
export function extent(g: THREE.BufferGeometry): { box: THREE.Box3; size: THREE.Vector3; min: number; max: number } {
  g.computeBoundingBox(); const box = g.boundingBox!.clone(), s = box.getSize(new THREE.Vector3());
  return { box, size: s, min: Math.min(s.x, s.y, s.z), max: Math.max(s.x, s.y, s.z) };
}
/** Centre a geometry on its own bounding box, as shapes.* are. */
export function centre<G extends THREE.BufferGeometry>(g: G): G {
  g.computeBoundingBox(); const c = g.boundingBox!.getCenter(new THREE.Vector3());
  g.translate(-c.x, -c.y, -c.z); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}

// ---------- provenance ----------
/** What made a geometry: read by the finishing pass now and by the mesh and form gates later
 * (7.2), which need to know which edges were meant to be sharp. */
export interface Provenance {
  op: string; args: Record<string, unknown>; seed: number;
  /** What the helper measured about its own result (round reports the radius it reached). */
  measured?: Record<string, number | string | boolean>;
  /** The operations this one was applied to, innermost first, at most eight. */
  of?: string[];
  /** Set by the finishing pass. */
  finished?: { normals: string; uv: string; tangents: boolean; lod: { triangles: number; error: number; distance: number }[]; notes: string[];
    /** What unwrapUVs reported, when the UVs are an atlas. */
    atlas?: Record<string, number> };
}
// Kept by the harness, not only on the object: userData is the program's to write, and whether a
// geometry really came from geo.* decides whether part() finishes it.
const MADE = new WeakMap<THREE.BufferGeometry, Provenance>();
/** Text from a program (a text string, an option) is cleaned before it is recorded anywhere. */
export const clean = (s: unknown, n = 80): string => String(s).replace(/[^\x20-\x7e]/g, '?').slice(0, n);
function plain(v: unknown, depth = 0): unknown {
  if (typeof v === 'number') return Number.isFinite(v) ? +v.toPrecision(9) : null;
  if (typeof v === 'boolean' || v === null) return v;
  if (typeof v === 'string') return clean(v);
  if (depth > 3 || v === undefined) return undefined;
  if (Array.isArray(v)) return v.length > 64 ? `${v.length} items` : v.map(x => plain(x, depth + 1));
  if (v instanceof THREE.BufferGeometry) return MADE.get(v)?.op ?? 'raw';
  if (typeof v === 'object') return Object.fromEntries(Object.entries(v as object).slice(0, 24).map(([k, x]) => [clean(k, 24), plain(x, depth + 1)]).filter(([, x]) => x !== undefined));
  return undefined;
}
export function stamp<G extends THREE.BufferGeometry>(g: G, op: string, args: Record<string, unknown>, seed: number, from: THREE.BufferGeometry[] = [], measured?: Provenance['measured']): G {
  const of = from.flatMap(f => { const p = MADE.get(f); return p ? [...(p.of ?? []), p.op] : ['raw']; }).slice(-8);
  const p: Provenance = { op, args: plain(args) as Record<string, unknown>, seed, ...(of.length ? { of } : {}), ...(measured ? { measured } : {}) };
  MADE.set(g, p); g.userData.armature = p;
  if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingSphere) g.computeBoundingSphere();
  return g;
}
export const provenance = (g: THREE.BufferGeometry): Provenance | undefined => MADE.get(g);
/** Carry a record to a geometry derived from another (the finishing pass returns a new one). */
export function restamp(to: THREE.BufferGeometry, p: Provenance): void { MADE.set(to, p); to.userData.armature = p; }
