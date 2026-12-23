// Every Manifold call in Armature goes through this file, so a move off
// the pinned 3.5.5 touches nothing else: 4.0 removes smoothOut, Manifold.smooth, ofMesh, compose,
// tolerance and the global circular-segment setters. Programs never see a Manifold object: each
// function takes and returns plain arrays or three.js geometry, and frees what it made.
//
// It runs in two places: the page (where the module comes through the import map) and the geo
// worker (which loads the same file by its address), so whoever starts it hands in the module.
import type ManifoldModule from '../../../vendor/manifold-3d-3.5.5/manifold.js';
import type { Manifold } from '../../../vendor/manifold-3d-3.5.5/manifold.js';

type Top = Awaited<ReturnType<typeof ManifoldModule>>;
export type Factory = (config?: Record<string, unknown>) => Promise<Top>;
export interface Arrays { positions: Float32Array; index: Uint32Array }
export type Join = 'Round' | 'Square' | 'Miter';

let top: Top | null = null, used = false;
/** Start the kernel. `wasm` is the binary itself, for an export that has no server to fetch it from. */
export async function initManifold(factory: Factory, wasm?: Uint8Array): Promise<void> {
  if (top) return;
  const t = await factory(wasm ? { wasmBinary: wasm, locateFile: () => 'manifold.wasm' } : undefined);
  t.setup(); top = t;
}
export const manifoldReady = (): boolean => !!top;
/** Whether anything since the page loaded needed the kernel: an export carries it only then. */
export const manifoldUsed = (): boolean => used;
function kernel(): Top { if (!top) throw new Error('geo: the solid kernel is not loaded in this page'); used = true; return top; }

/** Runs `fn`, then frees every Manifold object it registered with `keep`, whether it threw or not. */
function scoped<T>(fn: (keep: <O extends { delete(): void }>(o: O) => O) => T): T {
  const live: { delete(): void }[] = [];
  try { return fn(o => { live.push(o); return o; }); }
  finally { for (const o of live) { try { o.delete(); } catch { /* already freed */ } } }
}
type Keep = <O extends { delete(): void }>(o: O) => O;

/** A solid from welded positions and triangles, or the reason it is not one. (The constructor
 * throws on a mesh that is not manifold; operations that fail later report through status().) */
function solid(keep: Keep, a: Arrays): { m: Manifold | null; status: string } {
  const { Mesh, Manifold: M } = kernel();
  const mesh = new Mesh({ numProp: 3, vertProperties: a.positions, triVerts: a.index });
  mesh.merge(); // closes seams the grid weld left open (a lathe's seam, an extrusion's cap)
  let m: Manifold;
  try { m = keep(new M(mesh)); } catch (e) { return { m: null, status: String((e as { code?: string }).code ?? 'NotManifold') }; }
  return { m, status: m.status() === 'NoError' && m.isEmpty() ? 'Empty' : m.status() };
}
function need(keep: Keep, a: Arrays, where: string, name: string): Manifold {
  const s = solid(keep, a);
  if (s.status !== 'NoError' || !s.m) throw new Error(`${where}: ${name} is not a closed solid (${s.status === 'NotManifold' ? 'it has open edges or faces that share more than two triangles' : s.status}); solids come from geo.box, geo.cylinder, geo.extrude, capped lofts and sweeps, closed lathes, geo.sdf and other solid operations`);
  return s.m;
}
function arrays(m: Manifold): Arrays {
  const mesh = m.getMesh(), np = mesh.numProp, n = mesh.vertProperties.length / np;
  let positions: Float32Array;
  if (np === 3) positions = new Float32Array(mesh.vertProperties);
  else { positions = new Float32Array(n * 3); for (let i = 0; i < n; i++) { positions[3 * i] = mesh.vertProperties[np * i]; positions[3 * i + 1] = mesh.vertProperties[np * i + 1]; positions[3 * i + 2] = mesh.vertProperties[np * i + 2]; } }
  return { positions, index: new Uint32Array(mesh.triVerts) };
}
function done(m: Manifold, where: string): Arrays {
  const status = m.status();
  if (status !== 'NoError') throw new Error(`${where}: the kernel reported ${status}`);
  if (m.isEmpty()) throw new Error(`${where}: nothing is left; the shapes do not overlap, or one removes the other entirely`);
  return arrays(m);
}

export type BooleanOp = 'union' | 'subtract' | 'intersect';
export function boolean(op: BooleanOp, where: string, parts: Arrays[]): Arrays {
  return scoped(keep => {
    const { Manifold: M } = kernel(), ms = parts.map((p, i) => need(keep, p, where, parts.length > 1 ? `shape ${i + 1}` : 'the shape'));
    return done(keep(op === 'union' ? M.union(ms) : op === 'subtract' ? M.difference(ms) : M.intersection(ms)), where);
  });
}
/** The convex hull of points; the inputs need not be solids. */
export function hull(where: string, pts: Float32Array): Arrays {
  return scoped(keep => {
    const list: [number, number, number][] = []; for (let i = 0; i + 2 < pts.length; i += 3) list.push([pts[i], pts[i + 1], pts[i + 2]]);
    return done(keep(kernel().Manifold.hull(list)), where);
  });
}
/** smoothOut then refineToTolerance: edges that turn more than `sharpDeg` keep a crease,
 * softened by `smoothness`; the rest are blended. A flat face of three or more triangles stays
 * flat and a face of two bulges: that is Manifold's rule, not a choice made here. With `pieces`,
 * every edge is split into that many instead (the calibration script's even mesh). */
export function smooth(where: string, a: Arrays, sharpDeg: number, smoothness: number, tolerance: number, pieces?: number): Arrays {
  return scoped(keep => {
    const tangents = keep(need(keep, a, where, 'the shape').smoothOut(sharpDeg, smoothness));
    return done(keep(pieces ? tangents.refine(pieces) : tangents.refineToTolerance(tolerance)), where);
  });
}
/** Split edges longer than `length` (for deformers, which need vertices to move). */
export function refine(where: string, a: Arrays, length: number): Arrays {
  return scoped(keep => done(keep(need(keep, a, where, 'the shape').refineToLength(length)), where));
}

/** A level set of a signed distance function that is NEGATIVE inside (the usual convention, and
 * the harness's). Manifold.levelSet wants positive inside, so the sign is flipped here, once. The
 * mesh is made at `edge`, then smoothOut(60, 0).refineToTolerance(edge / 8) (on a
 * level set that step changed nothing when measured: same triangles, same volume). */
export function levelSet(where: string, distance: (x: number, y: number, z: number) => number, min: [number, number, number], max: [number, number, number], edge: number): Arrays {
  return scoped(keep => {
    const raw = keep(kernel().Manifold.levelSet(p => -distance(p[0], p[1], p[2]), { min, max }, edge, 0));
    if (raw.status() !== 'NoError' || raw.isEmpty()) throw new Error(`${where}: the shape has no surface inside its bounds`);
    return done(keep(keep(raw.smoothOut(60, 0)).refineToTolerance(edge / 8)), where);
  });
}
/** Offset a closed 2D outline by `delta` (outwards when positive). Returns every contour that results. */
export function offset(outline: [number, number][], delta: number, join: Join, segments: number): [number, number][][] {
  return scoped(keep => {
    const cs = keep(new (kernel().CrossSection)([outline], 'Positive'));
    return keep(cs.offset(delta, join, 2, segments)).toPolygons().map(poly => poly.map(p => [p[0], p[1]] as [number, number]));
  });
}

export interface SolidFacts { status: string; volume: number; area: number; genus: number; triangles: number }
/** Whether the mesh is a closed solid, and if so its volume, area and genus. */
export function facts(a: Arrays): SolidFacts {
  return scoped(keep => {
    const s = solid(keep, a);
    return s.status === 'NoError' && s.m ? { status: 'NoError', volume: s.m.volume(), area: s.m.surfaceArea(), genus: s.m.genus(), triangles: s.m.numTri() } : { status: s.status, volume: 0, area: 0, genus: 0, triangles: a.index.length / 3 };
  });
}
/** Gaussian and mean curvature at each vertex of a solid (calculateCurvature), with the mesh they
 * belong to. Manifold's mean curvature is the SUM of the two principal curvatures, not their average. */
export function curvature(a: Arrays): { positions: Float32Array; index: Uint32Array; gaussian: Float32Array; mean: Float32Array } | null {
  return scoped(keep => {
    const s = solid(keep, a); if (s.status !== 'NoError' || !s.m) return null;
    // The channels are counted after x, y, z: channel 0 is the fourth number of a vertex.
    const mesh = keep(s.m.calculateCurvature(0, 1)).getMesh(), np = mesh.numProp, n = mesh.vertProperties.length / np;
    const positions = new Float32Array(n * 3), gaussian = new Float32Array(n), mean = new Float32Array(n);
    for (let i = 0; i < n; i++) { positions.set(mesh.vertProperties.subarray(np * i, np * i + 3), 3 * i); gaussian[i] = mesh.vertProperties[np * i + 3]; mean[i] = mesh.vertProperties[np * i + 4]; }
    return { positions, index: new Uint32Array(mesh.triVerts), gaussian, mean };
  });
}

/** A constant-radius round by morphology: opening with a sphere rounds convex edges,
 * closing rounds concave ones. A Minkowski call cannot be interrupted, so the page runs this in
 * the geo worker and ends the worker when a step takes too long; `step` reports each one. */
export function roundExact(a: Arrays, radius: number, segments: number, step: (n: number) => void = () => {}): Arrays {
  return scoped(keep => {
    const { Manifold: M } = kernel(), s = need(keep, a, 'geo.roundExact', 'the shape'), ball = keep(M.sphere(radius, segments));
    const settle = (m: Manifold, n: number) => { const st = m.status(); if (st !== 'NoError') throw new Error(`geo.roundExact: the kernel reported ${st}`); m.numTri(); step(n); return m; };
    const inner = settle(keep(s.minkowskiDifference(ball)), 1);
    if (inner.isEmpty()) throw new Error(`geo.roundExact: radius ${radius} m is more than half the thinnest part of the shape; nothing would be left`);
    const opened = settle(keep(inner.minkowskiSum(ball)), 2);
    // A convex solid has no concave edge to round, and closing a convex solid returns it unchanged.
    const convex = opened.volume() >= keep(opened.hull()).volume() * (1 - 1e-6);
    if (convex) { step(3); step(4); return done(opened, 'geo.roundExact'); }
    const grown = settle(keep(opened.minkowskiSum(ball)), 3);
    return done(settle(keep(grown.minkowskiDifference(ball)), 4), 'geo.roundExact');
  });
}
