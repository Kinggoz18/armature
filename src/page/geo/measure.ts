// What a geometry measures: size, whether it is a closed solid, its
// volume, and the smallest radius its rounded edges have. Used by geo.round to report what it
// reached, and by the tests.
import * as THREE from 'three';
import { weld, weldTolerance, edgeCounts, type Soup } from './mesh.ts';
import { curvature, facts, manifoldReady } from './manifold.ts';

/** An edge that turns more than this between its two faces is a crease, not part of a round. */
export const SHARP_DEG = 50;
/** A vertex is on an edge, not a dome, when its smaller principal curvature is under this share of the larger. */
const EDGE_LIKE = 0.25;
export interface Measured {
  triangles: number; vertices: number; size: [number, number, number];
  /** Edges with one triangle (holes) and with more than two. Both are 0 on a closed surface. */
  boundaryEdges: number; nonManifoldEdges: number;
  /** Manifold's verdict: 'NoError' for a closed solid. */
  status: string; solid: boolean; volume: number; area: number;
  /** The radius of the tightest rounded edges (see edgeRadius below); null when the part has no
   * rounded edge or is not a solid. */
  edgeRadiusMin: number | null;
  /** Creases: edges turning more than SHARP_DEG, the largest turn in degrees, and the box they lie in. */
  sharpEdges: number; maxTurn: number; sharpBox: [[number, number, number], [number, number, number]] | null;
  /** With { creases: true }: each crease as [ax, ay, az, bx, by, bz, degrees], at most 5,000. */
  creases?: number[][];
  /** The UVs, if the geometry has them: their range, and the share of the covered UV area that more than one triangle covers. */
  uv: { min: number; max: number; overlap: number } | null;
}
/** The range of a geometry's UVs and how much of what they cover is covered twice, on a 512 px grid. */
function uvFacts(g: THREE.BufferGeometry): Measured['uv'] {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined; if (!uv) return null;
  const R = 512, hits = new Uint8Array(R * R), idx = g.index, n = idx ? idx.count : uv.count; let min = Infinity, max = -Infinity;
  for (let i = 0; i < uv.count; i++) { min = Math.min(min, uv.getX(i), uv.getY(i)); max = Math.max(max, uv.getX(i), uv.getY(i)); }
  // The work is bounded in pixels, whatever the triangles are: a mesh whose every triangle covers the whole square stops early.
  let budget = 40_000_000;
  for (let t = 0; t + 2 < n && budget > 0; t += 3) {
    const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2;
    const ax = uv.getX(a) * R, ay = uv.getY(a) * R, bx = uv.getX(b) * R, by = uv.getY(b) * R, cx = uv.getX(c) * R, cy = uv.getY(c) * R, d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(d) < 1e-9) continue;
    budget -= (Math.min(R - 1, Math.floor(Math.max(ay, by, cy))) - Math.max(0, Math.floor(Math.min(ay, by, cy))) + 1) * (Math.min(R - 1, Math.floor(Math.max(ax, bx, cx))) - Math.max(0, Math.floor(Math.min(ax, bx, cx))) + 1);
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(R - 1, Math.floor(Math.max(ay, by, cy))); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(R - 1, Math.floor(Math.max(ax, bx, cx))); x++) {
      // A pixel belongs to a triangle when its centre is well inside it: pixels on a shared edge are nobody's.
      const px = x + 0.5, py = y + 0.5, u = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / d, v = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / d;
      if (u > 0.02 && v > 0.02 && u + v < 0.98 && hits[y * R + x] < 255) hits[y * R + x]++;
    }
  }
  let covered = 0, twice = 0; for (const h of hits) { if (h) covered++; if (h > 1) twice++; }
  return { min, max, overlap: covered ? twice / covered : 0 };
}

/** The turn across every edge of a closed mesh, in degrees, as (a, b, turn) triples. */
export function turns(P: Float32Array, tri: Uint32Array): { a: number; b: number; deg: number }[] {
  const nv = P.length / 3, nt = tri.length / 3, N = new Float32Array(nt * 3), first = new Map<number, number>(), out: { a: number; b: number; deg: number }[] = [];
  const u = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let t = 0; t < nt; t++) {
    u.fromArray(P, tri[3 * t] * 3); v.fromArray(P, tri[3 * t + 1] * 3).sub(u); w.fromArray(P, tri[3 * t + 2] * 3).sub(u);
    v.cross(w).normalize().toArray(N, 3 * t);
  }
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = tri[3 * t + k], b = tri[3 * t + (k + 1) % 3], key = a < b ? a * nv + b : b * nv + a, other = first.get(key);
    if (other === undefined) { first.set(key, t); continue; }
    const dot = N[3 * t] * N[3 * other] + N[3 * t + 1] * N[3 * other + 1] + N[3 * t + 2] * N[3 * other + 2];
    out.push({ a, b, deg: THREE.MathUtils.radToDeg(Math.acos(Math.max(-1, Math.min(1, dot)))) });
  }
  return out;
}

/** The radius of a solid's tightest rounded edges. Along a rounded edge one principal curvature is
 * about 0 and the other 1/r. Manifold gives the Gaussian curvature K (their product) and the mean
 * curvature H (their SUM, not their average), so the principal curvatures are (|H| +- sqrt(H^2 - 4K)) / 2
 * and r is the inverse of the larger. (The spec's 1 / (2|H|) takes H for the average.)
 *
 * Which vertices count: curved ones (r under the part's largest extent), on an edge rather than a
 * dome (the smaller curvature under a quarter of the larger: at a rounded corner both are 1/r, and
 * on a three-segment corner patch the estimate reads 15 to 45 per cent low), and not on a crease
 * (there the estimate is the mesh spacing, not a radius). What is reported is the tenth percentile
 * of those radii, not the very smallest: a handful of vertices where the triangulation changes
 * direction read a third low on an otherwise exact bevel (measured on RoundedBoxGeometry). */
function edgeRadius(a: { positions: Float32Array; index: Uint32Array }, maxExtent: number, list: boolean) {
  const c = curvature(a); if (!c) return null;
  const nv = c.positions.length / 3, onCrease = new Uint8Array(nv), box = new THREE.Box3();
  let sharpEdges = 0, maxTurn = 0; const p = new THREE.Vector3(), creases: number[][] = [];
  for (const e of turns(c.positions, c.index)) {
    if (e.deg > maxTurn) maxTurn = e.deg;
    if (e.deg <= SHARP_DEG) continue;
    sharpEdges++; onCrease[e.a] = onCrease[e.b] = 1;
    if (list && creases.length < 5000) creases.push([...c.positions.subarray(3 * e.a, 3 * e.a + 3), ...c.positions.subarray(3 * e.b, 3 * e.b + 3), e.deg]); box.expandByPoint(p.fromArray(c.positions, e.a * 3)); box.expandByPoint(p.fromArray(c.positions, e.b * 3));
  }
  const radii: number[] = [];
  for (let i = 0; i < nv; i++) {
    if (onCrease[i]) continue;
    const H = Math.abs(c.mean[i]), root = Math.sqrt(Math.max(0, H * H - 4 * c.gaussian[i])), k = (H + root) / 2;
    if (k > 1 / maxExtent && Math.abs(H - root) / 2 < EDGE_LIKE * k) radii.push(1 / k);
  }
  radii.sort((a, b) => a - b);
  return { edgeRadiusMin: radii.length ? radii[Math.floor(0.1 * (radii.length - 1))] : null, sharpEdges, maxTurn, sharpBox: box.isEmpty() ? null : [box.min.toArray(), box.max.toArray()] as Measured['sharpBox'], creases };
}

export function measure(g: THREE.BufferGeometry, opts: { creases?: boolean } = {}): Measured {
  const s: Soup = weld(g, weldTolerance(g)), { boundary, nonManifold } = edgeCounts(s);
  g.computeBoundingBox(); const size = g.boundingBox!.getSize(new THREE.Vector3());
  const arrays = { positions: s.P, index: s.tri }, f = manifoldReady() ? facts(arrays) : { status: 'kernel not loaded', volume: 0, area: 0, genus: 0, triangles: 0 };
  const r = f.status === 'NoError' ? edgeRadius(arrays, Math.max(size.x, size.y, size.z), !!opts.creases) : null;
  return {
    triangles: s.tri.length / 3, vertices: s.P.length / 3, size: [size.x, size.y, size.z], boundaryEdges: boundary, nonManifoldEdges: nonManifold,
    status: f.status, solid: f.status === 'NoError', volume: f.volume, area: f.area,
    edgeRadiusMin: r?.edgeRadiusMin ?? null, sharpEdges: r?.sharpEdges ?? 0, maxTurn: r?.maxTurn ?? 0, sharpBox: r?.sharpBox ?? null,
    ...(opts.creases ? { creases: r?.creases ?? [] } : {}), uv: uvFacts(g),
  };
}
