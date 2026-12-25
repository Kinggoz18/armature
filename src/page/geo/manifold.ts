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

// ---------- parts that are to be made (making/) ----------
type P3 = [number, number, number]; type P2 = [number, number];
/** A solid as it is described: forms, each about its own middle with y up, moved, turned and put together. In whatever unit the numbers are. */
export type Shape = { is: 'box'; size: P3; round: number; corners: number; bevel: number; along: 'x' | 'y' | 'z' } | { is: 'ball'; r: number; sides: number } | { is: 'prism'; outline: P2[]; holes: P2[][]; long: number; twist: number; steps: number; top: number } | { is: 'turned'; section: P2[]; sides: number } | { is: 'screw'; crest: number; foot: number; pitch: number; long: number; inside: boolean }
  | /** What drills a hole: `tool` stands with its mouth at 0 and goes down; which way it goes along its axis is found out from where the material is, unless it was said. */ { is: 'drill'; tool: Shape; r: number; at: P3; axis: 0 | 1 | 2; way: 1 | -1 | 0 }
  | { is: 'move' | 'turn' | 'size'; of: Shape; by: P3 } | { is: 'mirror'; of: Shape; across: P3 } | { is: 'add' | 'cut' | 'keep' | 'hull'; of: Shape[] };
/** A screw thread about y, or what is cut out of a nut for one, as a mesh: slice over slice, each turned a little further, so that its edges run along the thread itself. The flanks stand at 60
 * degrees to each other, with a flat on top and a wider one at the foot. It begins thin, to find its way in, and a nut is wider at its mouth: what cuts one
 * goes a millimetre past the thread at either end. */
function screw(s: Extract<Shape, { is: 'screw' }>): Arrays {
  const n = 64, per = Math.max(20, Math.min(40, Math.ceil(Math.PI / Math.acos(1 - 0.03 / Math.max(s.crest, 0.5))))), rows = Math.max(8, Math.min(1600, Math.ceil((s.long / s.pitch) * per))), y = s.long / 2, lead = s.crest - s.foot, pos = new Float32Array(3 * (n * (rows + 1) + 2)), idx: number[] = [];
  for (let k = 0; k <= rows; k++) { const h = -y + (s.long * k) / rows, end = y - Math.abs(h); for (let i = 0; i < n; i++) { const f = Math.min(i, n - i) / n, w = Math.max(0, Math.min(1, (f - 1 / 16) / (5 / 16))), own = s.crest - lead * w, r0 = s.inside ? Math.max(own, Math.min(s.crest + 0.1, s.crest + 0.1 - (end - 1))) : Math.min(own, s.foot + end), a = (i / n) * 2 * Math.PI + ((h + y) / s.pitch) * 2 * Math.PI, o = 3 * (k * n + i); pos[o] = r0 * Math.cos(a); pos[o + 1] = h; pos[o + 2] = -r0 * Math.sin(a); } }
  const low = n * (rows + 1), high = low + 1; pos.set([0, -y, 0], 3 * low); pos.set([0, y, 0], 3 * high);
  for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + ((i + 1) % n); idx.push(a, b, a + n, b, b + n, a + n); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(low, j, i, high, rows * n + i, rows * n + j); }
  return { positions: pos, index: new Uint32Array(idx) };
}
export interface Carved extends Arrays { volume: number; /** Its separate pieces, the largest first, as volumes. */ pieces: number[] }
/** The whole of a description worked out in one go, inside the kernel: nothing is welded, rounded or handed back in between. */
export function carve(where: string, shape: Shape): Carved {
  return scoped(keep => {
    const { Manifold: M, CrossSection: C } = kernel(), up = (m: Manifold): Manifold => keep(m.rotate([-90, 0, 0])), sound = (m: Manifold, what: string): Manifold => { const st = m.status(); if (st !== 'NoError') throw new Error(`${where}: ${what} is no solid (${st})`); return m; };
    const make = (s: Shape): Manifold => {
      switch (s.is) {
        case 'box': {
          const [w, h, d] = s.size, r = s.round, b = s.bevel;
          if (r > 0) { const ball = keep(M.sphere(r, Math.max(16, 4 * Math.ceil(Math.PI / Math.acos(Math.max(0, 1 - 0.01 / Math.max(r, 0.02))) / 4)))), at: Manifold[] = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) at.push(keep(ball.translate([x * (w / 2 - r), y * (h / 2 - r), z * (d / 2 - r)]))); return keep(M.hull(at)); }
          if (b > 0) return keep(M.hull([keep(M.cube([w, h - 2 * b, d - 2 * b], true)), keep(M.cube([w - 2 * b, h, d - 2 * b], true)), keep(M.cube([w - 2 * b, h - 2 * b, d], true))]));
          if (s.corners > 0) { const c = s.corners, [u, v, long] = s.along === 'y' ? [w, d, h] : s.along === 'z' ? [w, h, d] : [d, h, w], n = Math.max(16, 4 * Math.ceil(Math.PI / Math.acos(Math.max(0, 1 - 0.01 / Math.max(c, 0.02))) / 4)), flat = keep(keep(C.square([u - 2 * c, v - 2 * c], true)).offset(c, 'Round', 2, n)), m = keep(flat.extrude(long, 0, 0, [1, 1], true)); return s.along === 'z' ? m : s.along === 'y' ? up(m) : keep(m.rotate([0, 90, 0])); }
          return keep(M.cube([w, h, d], true));
        }
        case 'ball': return keep(M.sphere(s.r, s.sides));
        // An outline as it is seen from its front, x to the right and y up, drawn out along z.
        case 'prism': { const c = keep(new C([s.outline, ...s.holes], 'EvenOdd')); return sound(keep(c.extrude(s.long, s.steps, s.twist, [s.top, s.top], true)), 'the outline'); }
        case 'turned': return up(sound(keep(M.revolve(keep(new C([s.section], 'EvenOdd')), s.sides)), 'the section'));
        case 'screw': return need(keep, screw(s), where, 'the thread');
        case 'move': return keep(make(s.of).translate(s.by)); case 'turn': return keep(make(s.of).rotate(s.by)); case 'size': return keep(make(s.of).scale(s.by)); case 'mirror': return keep(make(s.of).mirror(s.across));
        case 'hull': return keep(M.hull(s.of.map(make)));
        case 'drill': return make({ is: 'move', of: s.axis === 1 ? (s.way > 0 ? { is: 'turn', of: s.tool, by: [180, 0, 0] } : s.tool) : { is: 'turn', of: s.tool, by: s.axis === 0 ? [0, 0, s.way > 0 ? 90 : -90] : [s.way > 0 ? -90 : 90, 0, 0] }, by: s.at });
        case 'add': return keep(M.union(s.of.map(make))); case 'cut': { const [body, ...rest] = s.of, b = make(body); return keep(M.difference([b, ...rest.map(q => make(intoIt(q, b, x => x)))])); } case 'keep': return keep(M.intersection(s.of.map(make)));
      }
    };
    /** A drill goes into the side of its mouth that has the material: a disc on either side of it is tried. */
    const intoIt = (s: Shape, body: Manifold, chain: (s: Shape) => Shape): Shape => {
      if (s.is === 'drill') { if (s.way) return s; const side = (w: 1 | -1): number => { const c: P3 = [0, 1, 2].map(i => s.at[i] + (i === s.axis ? w * 0.4 : 0)) as P3, half: P3 = [0, 1, 2].map(i => (i === s.axis ? 0.6 : 2 * s.r + 2)) as P3; const m = keep(make(chain({ is: 'move', of: { is: 'box', size: half, round: 0, corners: 0, bevel: 0, along: 'y' }, by: c })).intersect(body)); return m.isEmpty() ? 0 : m.volume(); }, up = side(1), down = side(-1); return { ...s, way: up > down * 1.02 + 1e-6 ? 1 : -1 }; }
      if (s.is === 'move' || s.is === 'turn' || s.is === 'size') return { ...s, of: intoIt(s.of, body, q => chain({ ...s, of: q })) }; if (s.is === 'mirror') return { ...s, of: intoIt(s.of, body, q => chain({ ...s, of: q })) }; return s.is === 'add' ? { ...s, of: s.of.map(q => intoIt(q, body, chain)) } : s;
    };
    const m = make(shape); if (m.isEmpty()) throw new Error(`${where}: nothing is left of it`); return { ...done(m, where), volume: m.volume(), pieces: m.decompose().map(p => keep(p).volume()).sort((p, q) => q - p) };
  });
}
/** How much of one solid is inside another one that has been turned about y and moved, for each such place, as a volume. */
export function overlaps(where: string, a: Arrays, b: Arrays, places: { by: P3; turn?: number }[]): number[] {
  return scoped(keep => { const p = need(keep, a, where, 'the part'), q = need(keep, b, where, 'the other part'); return places.map(({ by, turn }) => { const m = keep(keep((turn ? keep(q.rotate([0, turn, 0])) : q).translate(by)).intersect(p)); return m.isEmpty() ? 0 : m.volume(); }); });
}
/** How much of one solid is in the material of another when it is turned about y, in slices across both at these heights: for each turn the worst of the slices, as an area. `up` is how far the second is lifted. */
export function screwed(where: string, a: Arrays, b: Arrays, up: number, heights: number[], turns: number[]): number[] {
  return scoped(keep => { const p = keep(need(keep, a, where, 'the part').rotate([90, 0, 0])), q = keep(need(keep, b, where, 'the other part').rotate([90, 0, 0])), flat = heights.map(h => [keep(p.slice(h)), keep(q.slice(h - up))] as const); return turns.map(t => Math.max(...flat.map(([u, v]) => keep(u.intersect(keep(v.rotate(t)))).area()))); });
}
/** Several solids as one, with nothing inside it: what overlaps is joined, what does not stays beside it. Those that are no closed solids are told by their place in the list. */
export function joined(where: string, list: Arrays[]): { solid: Arrays | null; open: number[] } {
  return scoped(keep => { const ms: Manifold[] = [], open: number[] = []; list.forEach((a, i) => { const s = solid(keep, a); if (s.status !== 'NoError' || !s.m) { open.push(i); return; } /* inside out: turned the right way */ ms.push(s.m.volume() < 0 ? keep(new (kernel().Manifold)(new (kernel().Mesh)({ numProp: 3, vertProperties: a.positions, triVerts: a.index.slice().reverse() }))) : s.m); }); return { solid: ms.length ? done(keep(kernel().Manifold.union(ms)), where) : null, open }; });
}
