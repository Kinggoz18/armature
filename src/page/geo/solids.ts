// Booleans and finishing on solids. Each takes geometry, hands
// welded positions to the kernel (manifold.ts), and returns geometry with hard-surface normals.
import * as THREE from 'three';
import { fail, num, options, geometry, extent, stamp, triangles, MAX_TRIANGLES } from './check.ts';
import { weld, weldTolerance, fromArrays } from './mesh.ts';
import { boolean, hull as hullOf, smooth, manifoldReady, roundExact as roundInline, type Arrays, type BooleanOp } from './manifold.ts';
import { measure } from './measure.ts';
import { autoSegments } from './auto.ts';
import TABLE from './round-table.json' with { type: 'json' };

export const arraysOf = (g: THREE.BufferGeometry): Arrays => { const s = weld(g, weldTolerance(g)); return { positions: s.P, index: s.tri }; };
const result = (where: string, a: Arrays): THREE.BufferGeometry => {
  if (a.index.length / 3 > MAX_TRIANGLES) fail(`${where}: the result has ${a.index.length / 3} triangles; the limit is ${MAX_TRIANGLES}`);
  return fromArrays(a.positions, a.index);
};

/** minSmoothness is not a radius: this table, made by scripts/calibrate-round.ts on a cube,
 * gives the edge radius each value reaches as a share of the cube's side. Rows the mesh could not
 * resolve are left out. */
const ROUND = (TABLE as { rows: { smoothness: number; ratio: number; resolved: boolean }[] }).rows.filter(r => r.resolved).sort((a, b) => a.ratio - b.ratio);
/** The mesh follows the smoothed surface to within this share of the radius. The spec's quarter of
 * the radius leaves one flat per edge (creases of 70 to 80 degrees, measured), so it is finer. */
const ROUND_TOLERANCE = 1 / 200, ROUND_MAX = 20_000;
export function smoothnessFor(ratio: number): number {
  const lo = ROUND[0], hi = ROUND[ROUND.length - 1];
  if (ratio <= lo.ratio) return lo.smoothness; if (ratio >= hi.ratio) return hi.smoothness;
  const i = ROUND.findIndex(r => r.ratio >= ratio), a = ROUND[i - 1], b = ROUND[i];
  return a.smoothness + ((b.smoothness - a.smoothness) * (ratio - a.ratio)) / (b.ratio - a.ratio);
}

export interface RoundExactJob { positions: Float32Array; index: Uint32Array; radius: number; segments: number }
/** How roundExact runs: in the page's geo worker with a time limit, or in line where there is none (an export). */
export type RoundExactRunner = (job: RoundExactJob) => Promise<Arrays>;

export function solids(seed: number, runExact: RoundExactRunner | null) {
  const many = (where: string, gs: THREE.BufferGeometry[], least: number): THREE.BufferGeometry[] => {
    if (gs.length < least || gs.length > 64) fail(`${where}: give ${least} to 64 shapes, got ${gs.length}`);
    gs.forEach((g, i) => geometry(where, `shape ${i + 1}`, g));
    // The limit holds for the shapes together, so 64 large ones cannot ask for 64 times the work.
    const total = gs.reduce((n, g) => n + triangles(g), 0);
    if (total > MAX_TRIANGLES) fail(`${where}: the shapes have ${total} triangles together; the limit is ${MAX_TRIANGLES}`);
    return gs;
  };
  const combine = (op: BooleanOp, gs: THREE.BufferGeometry[]) => {
    const where = `geo.${op}`; many(where, gs, 2);
    return stamp(result(where, boolean(op, where, gs.map(arraysOf))), op, { shapes: gs.length }, seed, gs);
  };
  const union = (...g: THREE.BufferGeometry[]) => combine('union', g);
  const subtract = (a: THREE.BufferGeometry, ...b: THREE.BufferGeometry[]) => combine('subtract', [a, ...b]);
  const intersect = (...g: THREE.BufferGeometry[]) => combine('intersect', g);

  /** The convex hull of every vertex of the shapes (they need not be solids). */
  const hull = (...g: THREE.BufferGeometry[]) => {
    many('geo.hull', g, 1);
    const n = g.reduce((s, x) => s + x.getAttribute('position').count, 0), pts = new Float32Array(n * 3); let at = 0;
    for (const x of g) { const p = x.getAttribute('position'); for (let i = 0; i < p.count; i++) { pts[at++] = p.getX(i); pts[at++] = p.getY(i); pts[at++] = p.getZ(i); } }
    return stamp(result('geo.hull', hullOf('geo.hull', pts)), 'hull', { shapes: g.length }, seed, g);
  };

  /** Blend a faceted solid into a smooth one. Edges that turn more than `sharpAngle` degrees
   * between their faces keep a crease, softened to about `radius`; gentler edges are blended away.
   * Manifold keeps a flat face of three or more triangles flat and bulges a face of two, so a plain
   * box swells: the size it ends at and the radius it reached are in the result's record. For a
   * constant radius on hard edges use geo.box, geo.cylinder and geo.extrude's own bevels, or roundExact. */
  const round = (g: THREE.BufferGeometry, opts: { radius: number; sharpAngle?: number }) => {
    geometry('geo.round', 'the shape', g);
    const o = options<{ radius: number; sharpAngle?: number }>('geo.round', opts ?? fail('geo.round: give { radius }'), ['radius', 'sharpAngle']);
    const e = extent(g), lo = +(ROUND[0].ratio * e.min).toPrecision(3), hi = +(ROUND[ROUND.length - 1].ratio * e.min).toPrecision(3);
    // radius 0 leaves the creases as they are and only blends the gentler edges.
    const radius = o.radius === 0 ? 0 : num('geo.round', 'radius', o.radius, lo, hi, 'm for a part this size (or 0 to leave creases sharp)');
    const sharpAngle = o.sharpAngle === undefined ? 60 : num('geo.round', 'sharpAngle', o.sharpAngle, 0, 180, 'degrees');
    // Refining is the kernel's and cannot be stopped, so what it is asked for is bounded: a coarse shape in, and a tolerance no finer than a 20,000th of the part.
    if (triangles(g) > ROUND_MAX) fail(`geo.round: the shape has ${triangles(g)} triangles; the limit for a round is ${ROUND_MAX} (it is for blending a coarse form)`);
    const input = arraysOf(g), tolerance = Math.max((radius || lo) * ROUND_TOLERANCE, e.max / 20000), at = (ratio: number) => { const o = result('geo.round', smooth('geo.round', input, sharpAngle, ratio ? smoothnessFor(ratio) : 0, tolerance)); return { o, m: measure(o) }; };
    let best = at(radius / e.min);
    // The table was measured on a cube; on another shape, or at this tolerance, the radius reached is
    // off by a sixth to a third (measured). One correction: ask again in proportion, and keep the nearer.
    const off = (r: number | null) => (r ? Math.abs(r - radius) / radius : Infinity);
    if (radius && best.m.edgeRadiusMin && off(best.m.edgeRadiusMin) > 0.05) { const again = at((radius / e.min) * (radius / best.m.edgeRadiusMin)); if (off(again.m.edgeRadiusMin) < off(best.m.edgeRadiusMin)) best = again; }
    const out = best.o, m = best.m, grew = m.size.map((s, i) => +(s - e.size.getComponent(i)).toPrecision(3));
    return stamp(out, 'round', { radius, sharpAngle }, seed, [g], { radius: m.edgeRadiusMin ?? 0, creases: m.sharpEdges, grewX: grew[0], grewY: grew[1], grewZ: grew[2] });
  };

  /** A constant radius on every edge, by opening and closing with a sphere. Slower than
   * round, and a promise: the work runs off the page's thread so it can be stopped after 10 s a step. */
  const roundExact = async (g: THREE.BufferGeometry, opts: { radius: number }): Promise<THREE.BufferGeometry> => {
    geometry('geo.roundExact', 'the shape', g);
    const o = options<{ radius: number }>('geo.roundExact', opts ?? fail('geo.roundExact: give { radius }'), ['radius']);
    const e = extent(g), radius = num('geo.roundExact', 'radius', o.radius, +(e.max / 2000).toPrecision(3), +(e.min / 2).toPrecision(3), 'm (for a part this size)');
    if (triangles(g) > 20_000) fail(`geo.roundExact: the shape has ${triangles(g)} triangles; the limit for an exact round is 20000. Use geo.round`);
    // Enough segments for the ball's own silhouette, but no more than 32: the cost grows with them.
    const job: RoundExactJob = { ...arraysOf(g), radius, segments: Math.min(32, autoSegments(radius)) };
    if (!manifoldReady()) fail('geo.roundExact: the solid kernel is not loaded in this page');
    const a = runExact ? await runExact(job) : roundInline(job, job.radius, job.segments);
    const out = result('geo.roundExact', a), m = measure(out);
    return stamp(out, 'roundExact', { radius, segments: job.segments }, seed, [g], { radius: m.edgeRadiusMin ?? 0, creases: m.sharpEdges });
  };
  return { union, subtract, intersect, hull, round, roundExact };
}
