// Level 2 hands: the relation solver.
// Movable units (parts, SDK assemblies, and what is attached to them) get an offset in X and Z,
// a turn about +Y when a relation needs one, and a height set by construction: `on` puts a unit
// on its support, and nothing may sink below the ground. Soft relations score residuals in
// metres (degrees count 1 cm each); collisions, stage bounds and staying on a support are hard.
// Each unit in turn is moved by Nelder-Mead while the others hold, with seeded restarts; then
// every unmet relation is explained by a deletion filter that names what it conflicts with.
import * as THREE from 'three';
import { isLand } from './sense.ts';
import type { Kit } from './sdk.ts';

export type RelationKind = 'on' | 'against' | 'near' | 'far' | 'facing' | 'aligned' | 'leftOf' | 'rightOf' | 'inFrontOf' | 'behind' | 'inside' | 'evenly' | 'symmetric' | 'clear' | 'visibleFrom';
export interface Relation { kind: RelationKind; a: THREE.Object3D; b?: THREE.Object3D; c?: THREE.Object3D; items?: THREE.Object3D[]; opts: Record<string, unknown> }
export interface RelationResult { text: string; met: boolean; residual: number; unit: 'm' | 'deg' | 'share'; conflicts: string[] }
export interface SolveReport { relations: RelationResult[]; hard: string[]; evaluations: number; moved: string[]; lines: string[] }

const TOL = { m: 0.005, deg: 2, share: 0.05 };
const HARD = 100;
const DEG_WEIGHT = 0.01;
/** Evaluation budgets (deterministic, unlike a clock). Before them, 20 units took 384,111
 * evaluations and 30 s, past the 20 s load budget, so the program was killed (found in review).
 * Now a 15-unit room solves in about 6 s; past the budget the best layout so far is
 * returned with a note. */
const SEARCH_BUDGET = 250_000, EXPLAIN_BUDGET = 40_000;

/** Weight of the straddle term: soft while searching, hard in the final polish. */
let straddleWeight = 1 / 100;
type Hard = { kind: 'collision'; a: THREE.Object3D; b: THREE.Object3D; value: number } | { kind: 'bounds'; a: THREE.Object3D; value: number } | { kind: 'straddle'; a: THREE.Object3D; b: THREE.Object3D; value: number };

interface Unit { id: string; roots: THREE.Object3D[]; meshes: THREE.Object3D[]; movable: boolean; liftable: boolean; yawFree: boolean; pivot: THREE.Vector3; base: { pos: THREE.Vector3; quat: THREE.Quaternion }[] }
interface Model {
  units: Unit[]; unitOf: Map<THREE.Object3D, number>;
  corners: Map<THREE.Object3D, THREE.Vector3[]>; front: Map<THREE.Object3D, THREE.Vector3>;
  rels: Relation[]; kit: Kit; evaluations: number; limit: number; exhausted: boolean;
  /** Plan outlines (convex hulls of the vertices in X-Z) of objects in `on`, at the start pose. */
  hulls: Map<THREE.Object3D, [number, number][]>; onSubject: Set<number>;
  /** Boxes of fixed low surfaces (rugs, mats: top under 5 cm), constant during a solve. */
  lows: THREE.Box3[];
  /** For each moved unit with `on`, the relation that sets its height. */
  onOf: Map<number, Relation>;
  /** Units whose height follows each unit through `on` (itself included). */
  dependents: Map<number, Set<number>>;
}
/** Per unit: dx, dz, yaw (degrees), and dy derived by construction. */
type State = Float64Array;

export const relationText = (r: Relation): string => {
  const o = Object.entries(r.opts).map(([k, v]) => `${k} ${v instanceof THREE.Object3D ? v.name : v}`).join(', ');
  const args = r.kind === 'evenly' ? r.items!.map(i => i.name).join(', ') : [r.a.name, r.b?.name, r.c ? `about ${r.c.name}` : undefined].filter(Boolean).join(', ');
  return `${r.kind}(${args}${o ? `, ${o}` : ''})`;
};

function cornersOf(o: THREE.Object3D): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  o.updateMatrixWorld(true);
  o.traverse(c => {
    const g = (c as THREE.Mesh).geometry; if (!g) return;
    if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox!;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new THREE.Vector3(x, y, z).applyMatrix4(c.matrixWorld));
  });
  return out;
}

/** Convex hull of points in the X-Z plane, counter-clockwise (monotone chain). */
function hull2(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: [number, number][]) => { const h: [number, number][] = []; for (const q of list) { while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 1e-12) h.pop(); h.push(q); } h.pop(); return h; };
  return p.length < 3 ? p : [...half(p), ...half([...p].reverse())];
}
function planHull(o: THREE.Object3D): [number, number][] {
  const pts: [number, number][] = []; const v = new THREE.Vector3();
  o.updateMatrixWorld(true);
  o.traverse(c => { const g = (c as THREE.Mesh).geometry; if (!g) return; const p = g.attributes.position; const step = Math.max(1, Math.floor(p.count / 20000)); for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(c.matrixWorld); pts.push([v.x, v.z]); } });
  return hull2(pts);
}
/** How far a point lies outside a counter-clockwise convex polygon (negative inside). */
function outside(poly: [number, number][], x: number, z: number): number {
  if (poly.length < 3) return Infinity;
  let d = -Infinity;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > 1e-12) d = Math.max(d, -((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) / L); }
  return d;
}

/** Top-level scene children are units; attachments join a child's unit to its parent's. */
function buildModel(kit: Kit): Model {
  const scene = kit.arm.scene, rels = kit.relations;
  const top = (o: THREE.Object3D) => { let t = o; while (t.parent && t.parent !== scene) t = t.parent; return t; };
  const roots = scene.children.filter(o => { let mesh = false; o.traverse(c => { if ((c as THREE.Mesh).isMesh) mesh = true; }); return mesh; });
  const parent = new Map<THREE.Object3D, THREE.Object3D>(roots.map(r => [r, r]));
  const find = (o: THREE.Object3D): THREE.Object3D => { let r = o; while (parent.get(r) !== r) r = parent.get(r)!; return r; };
  for (const j of kit.joints) { const a = find(top(j.child)), b = find(top(j.parent)); if (a !== b) parent.set(a, b); }
  const groups = new Map<THREE.Object3D, THREE.Object3D[]>();
  for (const r of roots) { const k = find(r); if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(r); }
  const subjects = new Set<THREE.Object3D>();
  for (const r of rels) {
    if (r.kind === 'evenly') r.items!.forEach(i => subjects.add(top(i)));
    else if (r.kind === 'symmetric') { subjects.add(top(r.a)); subjects.add(top(r.b!)); }
    else subjects.add(top(r.a));
  }
  const yawNeed = new Set<THREE.Object3D>();
  for (const r of rels) if (r.kind === 'facing' || (r.kind === 'aligned' && r.opts.axis === 'yaw')) yawNeed.add(top(r.a));
  const units: Unit[] = [], unitOf = new Map<THREE.Object3D, number>();
  for (const members of groups.values()) {
    const fixed = members.some(m => { let f = false; m.traverse(c => { if (kit.fixed.has(c)) f = true; }); return f; });
    const box = new THREE.Box3(); for (const m of members) box.expandByObject(m);
    // SDK objects the solver does not move are still lifted onto the ground or a rug if they sink.
    const sdk = members.some(m => { let p = false; m.traverse(c => { if (c.userData.armaturePart) p = true; }); return p; });
    const meshes: THREE.Object3D[] = []; for (const m of members) m.traverse(c => { if ((c as THREE.Mesh).isMesh) meshes.push(c); });
    const u: Unit = { id: members.map(m => m.name).join('+'), roots: members, meshes, movable: !fixed && members.some(m => subjects.has(m)), liftable: !fixed && sdk, yawFree: members.some(m => yawNeed.has(m)), pivot: box.getCenter(new THREE.Vector3()), base: members.map(m => ({ pos: m.position.clone(), quat: m.quaternion.clone() })) };
    const i = units.push(u) - 1;
    for (const m of members) m.traverse(c => unitOf.set(c, i));
  }
  const corners = new Map<THREE.Object3D, THREE.Vector3[]>(), front = new Map<THREE.Object3D, THREE.Vector3>();
  const note = (o?: THREE.Object3D) => { if (o && !corners.has(o)) { corners.set(o, cornersOf(o)); front.set(o, new THREE.Vector3(0, 0, 1).transformDirection(o.matrixWorld).setY(0).normalize()); } };
  for (const u of units) { for (const m of u.roots) note(m); for (const m of u.meshes) note(m); }
  for (const r of rels) { note(r.a); note(r.b); note(r.c); r.items?.forEach(note); }
  const hulls = new Map<THREE.Object3D, [number, number][]>(), onSubject = new Set<number>();
  for (const r of rels) if (r.kind === 'on') { for (const o of [r.a, r.b!]) if (!hulls.has(o)) hulls.set(o, planHull(o)); onSubject.add(unitOf.get(top(r.a))!); }
  const lows: THREE.Box3[] = [];
  units.forEach(u => { if (u.movable || u.liftable) return; for (const r of u.roots) { const b = new THREE.Box3().setFromPoints(corners.get(r)!); if (b.max.y <= 0.05) lows.push(b); } });
  const onOf = new Map<number, Relation>();
  for (const r of rels) if (r.kind === 'on' && units[unitOf.get(r.a)!].movable) onOf.set(unitOf.get(r.a)!, r);
  const dependents = new Map<number, Set<number>>();
  units.forEach((_, i) => { const d = new Set([i]); let grew = true; while (grew) { grew = false; for (const [ui, r] of onOf) if (!d.has(ui) && d.has(unitOf.get(r.b!)!)) { d.add(ui); grew = true; } } dependents.set(i, d); });
  return { units, unitOf, corners, front, rels, kit, evaluations: 0, limit: Infinity, exhausted: false, hulls, onSubject, lows, onOf, dependents };
}

const yawQ = (degY: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(degY));
function moveCorners(m: Model, s: State, ui: number, pts: THREE.Vector3[], dy: number): THREE.Vector3[] {
  const u = m.units[ui], q = yawQ(s[3 * ui + 2]), off = new THREE.Vector3(s[3 * ui], dy, s[3 * ui + 1]);
  return pts.map(p => p.clone().sub(u.pivot).applyQuaternion(q).add(u.pivot).add(off));
}

/** Boxes of every object under a state; heights resolved in `on` order. */
function boxes(m: Model, s: State): { box: (o: THREE.Object3D) => THREE.Box3; resolveAll: () => number[]; hull: (o: THREE.Object3D) => [number, number][]; dy: number[]; front: (o: THREE.Object3D) => THREE.Vector3 } {
  const dy = new Array(m.units.length).fill(0), done = new Array(m.units.length).fill(false);
  const raw = (o: THREE.Object3D, d: number) => new THREE.Box3().setFromPoints(moveCorners(m, s, m.unitOf.get(o)!, m.corners.get(o)!, d));
  const memo = new Map<THREE.Object3D, THREE.Box3>();
  const onOf = m.onOf;
  const ground = m.kit.arm.stageOptions.ground !== false;
  const resolve = (ui: number, depth = 0): number => {
    if (done[ui]) return dy[ui];
    done[ui] = true;
    const u = m.units[ui];
    if (!u.movable && !u.liftable) return (dy[ui] = 0);
    const on = u.movable ? onOf.get(ui) : undefined;
    if (on && depth < 32) {
      const bi = m.unitOf.get(on.b!)!; resolve(bi, depth + 1);
      const top = raw(on.b!, dy[bi]).max.y, bottom = raw(on.a, 0).min.y;
      dy[ui] = top - bottom;
    } else if (ground) {
      // Without `on`, a unit rests on the ground, or on a low fixed surface under it (a rug, a mat:
      // top under 5 cm), whichever is higher; one that starts above stays where it was put.
      // A slab at or below the ground (a floor not marked fixed) is never lifted. A unit the
      // solver does not move goes onto a rug only if its lowest parts lie wholly on it, so nothing
      // hovers over an edge. A moved unit rides up as soon as a foot is on the rug, so it can
      // slide across, and a soft straddle term moves it off the edge.
      const own = new THREE.Box3(); for (const r of u.roots) own.union(raw(r, 0));
      if (own.max.y <= 0.001 || u.meshes.some(isLand)) return (dy[ui] = 0);   // land may dip below 0
      const feet = u.meshes.map(o => raw(o, 0)).filter(b => b.min.y <= own.min.y + 0.001);
      let floorY = 0;
      // Overlap counts from 1 mm, the same threshold as the straddle term: at 0 a chair touching a
      // rug corner by 1 mm was lifted without counting as straddling.
      const on = (f: THREE.Box3, b: THREE.Box3) => u.movable ? Math.min(f.max.x - b.min.x, b.max.x - f.min.x, f.max.z - b.min.z, b.max.z - f.min.z) > 1e-3 : f.min.x >= b.min.x - 1e-3 && f.max.x <= b.max.x + 1e-3 && f.min.z >= b.min.z - 1e-3 && f.max.z <= b.max.z + 1e-3;
      for (const b of m.lows) if ((u.movable ? feet.some(f => on(f, b)) : feet.every(f => on(f, b)))) floorY = Math.max(floorY, b.max.y);
      dy[ui] = own.min.y < floorY ? floorY - own.min.y : 0;
    }
    return dy[ui];
  };
  return {
    box: o => { let b = memo.get(o); if (!b) { const ui = m.unitOf.get(o)!; resolve(ui); b = raw(o, dy[ui]); memo.set(o, b); } return b; },
    resolveAll: () => { for (let i = 0; i < m.units.length; i++) resolve(i); return dy; },
    hull: o => { const ui = m.unitOf.get(o)!, u = m.units[ui], q = yawQ(s[3 * ui + 2]), v = new THREE.Vector3(); return m.hulls.get(o)!.map(([x, z]) => { v.set(x - u.pivot.x, 0, z - u.pivot.z).applyQuaternion(q); return [v.x + u.pivot.x + s[3 * ui], v.z + u.pivot.z + s[3 * ui + 1]] as [number, number]; }); },
    dy,
    front: o => m.front.get(o)!.clone().applyQuaternion(yawQ(s[3 * m.unitOf.get(o)! + 2])),
  };
}

/** Plan axes of a frame: `right` and `toward` (towards the viewer) as unit vectors in X-Z. */
function frameAxes(m: Model, frame: string): { right: THREE.Vector3; toward: THREE.Vector3 } {
  if (frame === 'world') return { right: new THREE.Vector3(1, 0, 0), toward: new THREE.Vector3(0, 0, 1) };
  const name = frame.slice('camera:'.length), cam = m.kit.arm.cameras.get(name)?.camera;
  if (!cam) throw new Error(`frame "${frame}": no camera named ${name} is registered (register it before declaring relations that use it)`);
  cam.updateMatrixWorld(true);
  const fwd = cam.getWorldDirection(new THREE.Vector3()).setY(0);
  if (fwd.length() < 1e-3) throw new Error(`frame "${frame}": camera ${name} looks straight down or up, so left, right, in front and behind are undefined in its frame; use frame 'world'`);
  fwd.normalize();
  return { right: new THREE.Vector3(-fwd.z, 0, fwd.x), toward: fwd.clone().negate() };
}
const span = (b: THREE.Box3, axis: THREE.Vector3) => {
  const xs = [b.min.x, b.max.x], zs = [b.min.z, b.max.z]; let lo = Infinity, hi = -Infinity;
  for (const x of xs) for (const z of zs) { const t = x * axis.x + z * axis.z; lo = Math.min(lo, t); hi = Math.max(hi, t); }
  return [lo, hi];
};
const gap3 = (a: THREE.Box3, b: THREE.Box3) => { const d = new THREE.Vector3(Math.max(0, b.min.x - a.max.x, a.min.x - b.max.x), Math.max(0, b.min.y - a.max.y, a.min.y - b.max.y), Math.max(0, b.min.z - a.max.z, a.min.z - b.max.z)); return d.length(); };

/** Residual of one relation: 0 when met. */
function residual(m: Model, r: Relation, g: ReturnType<typeof boxes>): { value: number; unit: 'm' | 'deg' | 'share' } {
  const A = g.box(r.a), B = r.b ? g.box(r.b) : null;
  const ca = A.getCenter(new THREE.Vector3()), cb = B?.getCenter(new THREE.Vector3());
  switch (r.kind) {
    case 'on': { // vertical contact by construction; the footprint must lie on the support's top
      // In plan, every point of a's outline must lie within b's outline: a turned desk or a round
      // table is judged by its shape, not its world box.
      const poly = g.hull(r.b!); let over = 0;
      for (const [x, z] of g.hull(r.a)) over = Math.max(over, outside(poly, x, z));
      return { value: over + Math.abs(A.min.y - B!.max.y), unit: 'm' };
    }
    case 'against': { // touching side by side: the smaller plan separation is zero, the other overlaps
      const sx = Math.max(B!.min.x - A.max.x, A.min.x - B!.max.x), sz = Math.max(B!.min.z - A.max.z, A.min.z - B!.max.z);
      return { value: Math.abs(sx > sz ? sx : sz) + Math.max(0, Math.min(sx, sz)), unit: 'm' };
    }
    case 'near': return { value: Math.max(0, gap3(A, B!) - (r.opts.max as number)), unit: 'm' };
    case 'far': return { value: Math.max(0, (r.opts.min as number) - gap3(A, B!)), unit: 'm' };
    case 'facing': {
      // Towards the nearest point of b in plan, so a chair squares up to a table's edge.
      const near = new THREE.Vector3(THREE.MathUtils.clamp(ca.x, B!.min.x, B!.max.x), ca.y, THREE.MathUtils.clamp(ca.z, B!.min.z, B!.max.z));
      const want = (near.distanceToSquared(ca) > 1e-8 ? near : cb!).clone().sub(ca).setY(0); if (want.lengthSq() < 1e-12) return { value: 0, unit: 'deg' };
      return { value: THREE.MathUtils.radToDeg(g.front(r.a).angleTo(want.normalize())), unit: 'deg' };
    }
    case 'aligned': {
      if (r.opts.axis === 'x') return { value: Math.abs(ca.x - cb!.x), unit: 'm' };
      if (r.opts.axis === 'z') return { value: Math.abs(ca.z - cb!.z), unit: 'm' };
      const fa = g.front(r.a), fb = g.front(r.b!);
      return { value: THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(fa.dot(fb), -1, 1))), unit: 'deg' };
    }
    case 'leftOf': case 'rightOf': case 'inFrontOf': case 'behind': {
      const ax = frameAxes(m, r.opts.frame as string), axis = r.kind === 'leftOf' || r.kind === 'rightOf' ? ax.right : ax.toward;
      const [alo, ahi] = span(A, axis), [blo, bhi] = span(B!, axis), gapMin = (r.opts.gap as number | undefined) ?? 0;
      const first = r.kind === 'leftOf' || r.kind === 'behind'; // a lies on the negative side of b along the axis
      return { value: Math.max(0, first ? ahi + gapMin - blo : bhi + gapMin - alo), unit: 'm' };
    }
    case 'inside': return { value: Math.max(0, B!.min.x - A.min.x, A.max.x - B!.max.x, B!.min.y - A.min.y, A.max.y - B!.max.y, B!.min.z - A.min.z, A.max.z - B!.max.z), unit: 'm' };
    case 'evenly': {
      const along = r.opts.along === 'z' ? 'z' : 'x';
      const cs = r.items!.map(i => g.box(i).getCenter(new THREE.Vector3())[along]).sort((x, y) => x - y);
      const gaps = cs.slice(1).map((c, i) => c - cs[i]), mean = gaps.reduce((s, x) => s + x, 0) / gaps.length;
      // Coincident centres are not even spacing: spread at least 1 cm apart.
      return { value: Math.max(...gaps.map(x => Math.abs(x - mean)), 0.01 - mean), unit: 'm' };
    }
    case 'symmetric': {
      const C = g.box(r.c!).getCenter(new THREE.Vector3()), axis = r.opts.axis === 'z' ? 'z' : 'x', other = axis === 'x' ? 'z' : 'x';
      return { value: Math.abs((ca[axis] + cb![axis]) / 2 - C[axis]) + Math.abs(ca[other] - cb![other]), unit: 'm' };
    }
    case 'clear': {
      const f = g.front(r.a), right = new THREE.Vector3(-f.z, 0, f.x);
      const dirs: Record<string, THREE.Vector3> = { front: f, back: f.clone().negate(), right: right.clone().negate(), left: right };
      let worst = 0;
      for (const [side, need] of Object.entries(r.opts) as [string, number][]) {
        const d = dirs[side]; const [, ahi] = span(A, d); const lat = new THREE.Vector3(-d.z, 0, d.x); const [alo2, ahi2] = span(A, lat);
        for (let i = 0; i < m.units.length; i++) {
          if (i === m.unitOf.get(r.a)) continue;
          for (const root of m.units[i].meshes) {
            const O = g.box(root); if (O.max.y <= A.min.y + 1e-3 || O.min.y >= A.max.y - 1e-3) continue;
            const [olo, ohi] = span(O, d), [llo, lhi] = span(O, lat);
            if (lhi <= alo2 || llo >= ahi2 || ohi <= ahi - 1e-6) continue;
            worst = Math.max(worst, need - Math.max(0, olo - ahi));
          }
        }
      }
      return { value: Math.max(0, worst), unit: 'm' };
    }
    case 'visibleFrom': {
      const entry = m.kit.arm.cameras.get(r.opts.camera as string);
      if (!entry) throw new Error(`rel.visibleFrom: no camera named ${String(r.opts.camera)} is registered`);
      const cam = entry.camera; cam.updateMatrixWorld(true); (cam as THREE.PerspectiveCamera).updateProjectionMatrix?.();
      const eye = cam.getWorldPosition(new THREE.Vector3());
      const pts = [ca, ...[0, 1].flatMap(i => [0, 1].map(j => new THREE.Vector3(i ? A.max.x : A.min.x, (A.min.y + A.max.y) / 2, j ? A.max.z : A.min.z).lerp(ca, 0.3)))];
      let hidden = 0;
      for (const p of pts) {
        const ndc = p.clone().project(cam);
        if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1 || ndc.z > 1 || ndc.z < -1) { hidden++; continue; }
        const ray = new THREE.Ray(eye, p.clone().sub(eye).normalize()), dist = eye.distanceTo(p);
        for (let i = 0; i < m.units.length && hidden < 99; i++) {
          if (i === m.unitOf.get(r.a)) continue;
          for (const root of m.units[i].meshes) { const hit = ray.intersectBox(g.box(root), new THREE.Vector3()); if (hit && eye.distanceTo(hit) < dist - 1e-3) { hidden++; break; } }
        }
      }
      return { value: hidden / pts.length, unit: 'share' };
    }
  }
}

/** Hard terms: collisions between meshes of different units, stage bounds, and straddling the
 * edge of a rug or mat (`on` footprints are in `residual`). */
function hardTerms(m: Model, g: ReturnType<typeof boxes>, skip?: Set<string>, focus?: Set<number>): { cost: number; list: Hard[] } {
  let cost = 0; const list: Hard[] = [];
  const insidePairs = new Set(m.rels.filter(r => r.kind === 'inside').map(r => `${m.unitOf.get(r.a)}|${m.unitOf.get(r.b!)}`));
  const key = (a: THREE.Object3D, b: THREE.Object3D) => (a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`);
  // Per mesh, after a per-unit broad phase: a group's box holds what sits inside it (books on a shelf).
  const B = m.units.map(u => u.meshes.map(o => ({ o, box: g.box(o) })));
  const U = B.map(list => list.reduce((acc, x) => acc.union(x.box), new THREE.Box3()));
  const over = (a: THREE.Box3, b: THREE.Box3) => [Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x), Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y), Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z)];
  for (let i = 0; i < m.units.length; i++) for (let j = i + 1; j < m.units.length; j++) {
    if (!m.units[i].movable && !m.units[j].movable) continue;
    if (focus && !focus.has(i) && !focus.has(j)) continue;
    if (insidePairs.has(`${i}|${j}`) || insidePairs.has(`${j}|${i}`)) continue;
    const [ux, uy, uz] = over(U[i], U[j]); if (ux <= 1e-7 || uy <= 1e-6 || uz <= 1e-7) continue;
    for (const a of B[i]) for (const b of B[j]) {
      const [ox, oy, oz] = over(a.box, b.box);
      // Touching is fine; any overlap is not: books 0.7 mm into each other gave coplanar tops.
      if (ox > 1e-7 && oy > 1e-6 && oz > 1e-7) {
        if (skip?.has(key(a.o, b.o))) continue;
        const pen = Math.min(ox, oz); cost += pen * pen; list.push({ kind: 'collision', a: a.o, b: b.o, value: pen });
      }
    }
  }
  // Straddling a rug or mat edge: a moved unit without `on` stands wholly on it or wholly off it.
  m.units.forEach((u, i) => {
    if (!u.movable || m.onSubject.has(i) || (focus && !focus.has(i))) return;
    const low = Math.min(...B[i].map(x => x.box.min.y)), feet = B[i].filter(x => x.box.min.y <= low + 0.011).map(x => x.box);
    m.units.forEach((o, oi) => {
      if (oi === i || o.movable || o.liftable) return;
      for (const r of o.roots) {
        const S = g.box(r); if (S.max.y > 0.05) continue;
        // The feet together: some on the rug and not all wholly on it. Judged foot by foot, a chair
        // with two legs on and two off did not count as straddling.
        const out = Math.max(0, ...feet.map(f => Math.max(S.min.x - f.min.x, f.max.x - S.max.x, S.min.z - f.min.z, f.max.z - S.max.z)));
        const into = Math.max(...feet.map(f => Math.min(f.max.x - S.min.x, S.max.x - f.min.x, f.max.z - S.min.z, S.max.z - f.min.z)));
        const v = Math.min(out, into);
        // Soft while searching: as a hard term it walled a sofa off from the wall beyond the rug.
        // Hard in the final polish, which pushes the last few centimetres on or off.
        if (out > 1e-3 && into > 1e-3 && !skip?.has(key(u.roots[0], r))) { cost += v * v * straddleWeight; list.push({ kind: 'straddle', a: u.roots[0], b: r, value: v }); }
      }
    });
  });
  const bounds = m.kit.arm.stageOptions.bounds;
  if (bounds) m.units.forEach((u, i) => { if (!u.movable || (focus && !focus.has(i))) return; for (const r of u.roots) {
    const b = g.box(r), v = Math.max(0, b.max.x - bounds[0] / 2, -bounds[0] / 2 - b.min.x, b.max.z - bounds[2] / 2, -bounds[2] / 2 - b.min.z, b.max.y - bounds[1]);
    if (v > 1e-3) { cost += v * v; list.push({ kind: 'bounds', a: r, value: v }); }
  } });
  return { cost, list };
}
const hardText = (h: Hard) => h.kind === 'collision' ? `${h.a.name} x ${h.b.name} overlap ${h.value.toFixed(3)} m` : h.kind === 'straddle' ? `${h.a.name} straddles the edge of ${h.b.name} by ${h.value.toFixed(3)} m` : `${h.a.name} is ${h.value.toFixed(3)} m out of bounds`;
const hardName = (h: Hard) => h.kind === 'collision' ? `no-overlap(${h.a.name}, ${h.b.name})` : h.kind === 'straddle' ? `the edge of ${h.b.name} under ${h.a.name}` : `bounds(${h.a.name})`;
const hardKey = (h: Hard) => { const b = h.kind === 'bounds' ? h.a : h.b; return h.a.id < b.id ? `${h.a.id}|${b.id}` : `${b.id}|${h.a.id}`; };

/** The objective; with `focus`, only the terms that change when those units move, which is what
 * one step of the descent needs (a whole-layout evaluation for every step cost 20 units 30 s). */
function cost(m: Model, s: State, active: Relation[], skip?: Set<string>, focus?: Set<number>): number {
  m.evaluations++;
  const g = boxes(m, s);
  let c = HARD * hardTerms(m, g, skip, focus).cost;
  for (const r of active) {
    if (focus && ![r.a, r.b, r.c, ...(r.items ?? [])].some(o => o && focus.has(m.unitOf.get(o)!)) && r.kind !== 'clear' && r.kind !== 'visibleFrom') continue;
    const { value, unit } = residual(m, r, g);
    const v = unit === 'deg' ? value * DEG_WEIGHT : value;
    c += (r.kind === 'on' ? HARD : 1) * v * v;
  }
  return c;
}

/** Nelder-Mead on a few variables (standard coefficients). */
function nelderMead(f: (x: number[]) => number, x0: number[], step: number[], maxEval: number): { x: number[]; f: number } {
  const n = x0.length;
  let simplex = [x0, ...x0.map((_, i) => x0.map((v, j) => (i === j ? v + step[j] : v)))].map(x => ({ x, f: f(x) }));
  let evals = n + 1;
  while (evals < maxEval) {
    simplex.sort((a, b) => a.f - b.f);
    if (Math.abs(simplex[n].f - simplex[0].f) < 1e-12 && Math.max(...simplex.map(p => Math.max(...p.x.map((v, i) => Math.abs(v - simplex[0].x[i]))))) < 1e-5) break;
    const c = x0.map((_, j) => simplex.slice(0, n).reduce((s, p) => s + p.x[j], 0) / n);
    const at = (t: number) => c.map((v, j) => v + t * (simplex[n].x[j] - v));
    const r = at(-1), fr = f(r); evals++;
    if (fr < simplex[0].f) { const e = at(-2), fe = f(e); evals++; simplex[n] = fe < fr ? { x: e, f: fe } : { x: r, f: fr }; }
    else if (fr < simplex[n - 1].f) simplex[n] = { x: r, f: fr };
    else {
      const k = fr < simplex[n].f ? at(-0.5) : at(0.5), fk = f(k); evals++;
      if (fk < Math.min(fr, simplex[n].f)) simplex[n] = { x: k, f: fk };
      else { simplex = simplex.map((p, i) => (i === 0 ? p : (() => { const x = p.x.map((v, j) => simplex[0].x[j] + 0.5 * (v - simplex[0].x[j])); return { x, f: f(x) }; })())); evals += n; }
    }
  }
  simplex.sort((a, b) => a.f - b.f);
  return { x: simplex[0].x, f: simplex[0].f };
}

/** Block coordinate descent: each movable unit in turn, the others held. */
function descend(m: Model, s: State, active: Relation[], passes: number, skip?: Set<string>): number {
  let best = cost(m, s, active, skip);
  for (let pass = 0; pass < passes; pass++) {
    const before = best;
    m.units.forEach((u, i) => {
      if (!u.movable || m.evaluations >= m.limit) return;
      const vars = u.yawFree ? [0, 1, 2] : [0, 1], focus = m.dependents.get(i)!;
      const f = (x: number[]) => { const t = s.slice(); vars.forEach((v, k) => (t[3 * i + v] = x[k])); return cost(m, t, active, skip, focus); };
      const x0 = vars.map(v => s[3 * i + v]), f0 = f(x0);
      const res = nelderMead(f, x0, vars.map(v => (v === 2 ? 30 : 0.3)), 160);
      if (res.f < f0 - 1e-15) vars.forEach((v, k) => (s[3 * i + v] = res.x[k]));
    });
    best = cost(m, s, active, skip);
    if (before - best < 1e-10) break;
    if (m.evaluations >= m.limit) { m.exhausted = true; break; }
  }
  return best;
}

/** A seeded generator (mulberry32), so a layout solves the same way every run. */
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function results(m: Model, s: State, rels: Relation[]): RelationResult[] {
  const g = boxes(m, s);
  return rels.map(r => { const { value, unit } = residual(m, r, g); return { text: relationText(r), met: value <= TOL[unit], residual: value, unit, conflicts: [] }; });
}

/** Contradictions that need no search: opposite directions, near below far, too big to fit. */
function contradictions(m: Model): Map<Relation, string[]> {
  const out = new Map<Relation, string[]>();
  const opp: Record<string, string> = { leftOf: 'rightOf', rightOf: 'leftOf', inFrontOf: 'behind', behind: 'inFrontOf' };
  const add = (r: Relation, s: Relation) => { if (!out.has(r)) out.set(r, []); out.get(r)!.push(relationText(s)); };
  const size = (o: THREE.Object3D) => new THREE.Box3().setFromPoints(m.corners.get(o)!).getSize(new THREE.Vector3());
  for (const r of m.rels) for (const s of m.rels) {
    if (r === s) continue;
    if (opp[r.kind] && r.opts.frame === s.opts.frame && ((s.kind === opp[r.kind] && s.a === r.a && s.b === r.b) || (s.kind === r.kind && s.a === r.b && s.b === r.a))) add(r, s);
    if (r.kind === 'near' && s.kind === 'far' && ((s.a === r.a && s.b === r.b) || (s.a === r.b && s.b === r.a)) && (s.opts.min as number) > (r.opts.max as number)) { add(r, s); add(s, r); }
  }
  // A cycle of `on` (a on b, b on a) can never hold.
  const onRels = m.rels.filter(r => r.kind === 'on');
  for (const r of onRels) {
    const seen = new Set([r.a]); let cur = r.b!, path: Relation[] = [r];
    for (let k = 0; k < onRels.length; k++) { const next = onRels.find(x => x.a === cur); if (!next) break; path.push(next); if (seen.has(next.b!)) { if (next.b === r.a) for (const p of path) if (p !== r) add(r, p); break; } seen.add(cur); cur = next.b!; }
  }
  for (const r of m.rels) {
    if (r.kind === 'inside') { const a = size(r.a), b = size(r.b!); if (a.x > b.x || a.y > b.y || a.z > b.z) out.set(r, [...(out.get(r) ?? []), `the size of ${r.a.name} (${a.toArray().map(v => v.toFixed(2)).join('x')}) against ${r.b!.name} (${b.toArray().map(v => v.toFixed(2)).join('x')})`]); }
    if (r.kind === 'on') { const a = size(r.a), b = size(r.b!); if ((a.x > b.x + 1e-6 || a.z > b.z + 1e-6) && (a.z > b.x + 1e-6 || a.x > b.z + 1e-6)) out.set(r, [...(out.get(r) ?? []), `the footprint of ${r.a.name} (${a.x.toFixed(2)}x${a.z.toFixed(2)}) is larger than the top of ${r.b!.name} (${b.x.toFixed(2)}x${b.z.toFixed(2)})`]); }
  }
  return out;
}

function apply(m: Model, s: State, dy: number[]): string[] {
  const moved: string[] = [];
  m.units.forEach((u, i) => {
    if (!u.movable && !(u.liftable && dy[i])) return;
    const q = yawQ(s[3 * i + 2]), off = new THREE.Vector3(s[3 * i], dy[i], s[3 * i + 1]);
    u.roots.forEach((r, k) => {
      const wp = u.base[k].pos.clone(); if (r.parent) r.parent.localToWorld(wp);
      const np = wp.sub(u.pivot).applyQuaternion(q).add(u.pivot).add(off);
      if (r.parent) r.parent.worldToLocal(np);
      r.position.copy(np); r.quaternion.copy(q.clone().multiply(u.base[k].quat)); r.updateMatrixWorld(true);
    });
    const w = (v: number, axis: string) => (Math.abs(v) >= 0.005 ? `${v > 0 ? '+' : '-'}${axis} ${Math.abs(v).toFixed(2)}` : '');
    const parts = [w(s[3 * i], 'X'), w(dy[i], 'Y'), w(s[3 * i + 1], 'Z'), Math.abs(s[3 * i + 2]) >= 0.5 ? `yaw ${s[3 * i + 2] > 0 ? '+' : ''}${s[3 * i + 2].toFixed(0)} deg` : ''].filter(Boolean);
    if (parts.length) moved.push(`${u.id} ${parts.join(', ')}`);
  });
  return moved;
}

/** After the search, each unit moves as far back towards where the program put it as it can
 * without raising the cost, and a turn within 3 degrees of a quarter turn snaps to it: a met
 * layout stays near the guess and squares up. As terms in the
 * search, the same pulls kept a bed from reaching its wall. */
function pullBack(m: Model, s: State, active: Relation[]): void {
  const base = cost(m, s, active);
  m.units.forEach((u, i) => {
    if (!u.movable) return;
    const x = s[3 * i], z = s[3 * i + 1], ok = (t: number) => { s[3 * i] = x * t; s[3 * i + 1] = z * t; return cost(m, s, active) <= base + 1e-12; };
    if (Math.hypot(x, z) > 1e-3) { let lo = 0, hi = 1; if (!ok(0)) { for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; } ok(hi); } }
    if (u.yawFree) { const y = s[3 * i + 2], q = Math.round(y / 90) * 90; if (Math.abs(y - q) > 1e-6 && Math.abs(y - q) <= 3) { s[3 * i + 2] = q; if (cost(m, s, active) > base + 1e-12) s[3 * i + 2] = y; } }
  });
}

export function solveLayout(kit: Kit): SolveReport {
  const m = buildModel(kit);
  const n = m.units.length, s: State = new Float64Array(3 * n);
  const known = contradictions(m);
  const active = m.rels.filter(r => !known.has(r));
  m.limit = SEARCH_BUDGET;
  let best = descend(m, s, active, 40), bestS = s.slice();
  const g0 = hardTerms(m, boxes(m, bestS));
  if (g0.list.length || results(m, bestS, active).some(r => !r.met)) {
    const rand = rng(kit.arm.seed * 7919 + 17), B = kit.arm.stageOptions.bounds;
    for (let k = 0; k < 8 && m.evaluations < m.limit; k++) {
      // Only the units in an unmet relation or a hard violation move, so the rest keep their fit.
      // (Moving every unit on alternate restarts left a 15-unit room at 17 of 24 relations met.)
      const g1 = boxes(m, bestS), r1 = results(m, bestS, active), trouble = new Set<number>();
      active.forEach((r, k) => { if (!r1[k].met) for (const o of [r.a, r.b, r.c, ...(r.items ?? [])]) if (o) trouble.add(m.unitOf.get(o)!); });
      for (const h of hardTerms(m, g1).list) { trouble.add(m.unitOf.get(h.a)!); if (h.kind !== 'bounds') trouble.add(m.unitOf.get(h.b)!); }
      const t = bestS.slice();
      m.units.forEach((u, i) => { if (u.movable && trouble.has(i)) { t[3 * i] += (rand() - 0.5) * (B ? B[0] / 2 : 2); t[3 * i + 1] += (rand() - 0.5) * (B ? B[2] / 2 : 2); if (u.yawFree) t[3 * i + 2] = (rand() - 0.5) * 360; } });
      const f = descend(m, t, active, 30);
      if (f < best - 1e-12) { best = f; bestS = t; }
    }
  }
  // Polish: straddling a rug edge becomes hard, and the descent runs a few more passes.
  straddleWeight = 1; m.limit = m.evaluations + 20_000;
  descend(m, bestS, active, 8);
  pullBack(m, bestS, active);
  straddleWeight = 1 / 100;
  const res = results(m, bestS, m.rels);
  m.limit = m.evaluations + EXPLAIN_BUDGET;
  // Explain each unmet relation: the known contradiction, else a deletion filter over the
  // relations that share a unit with it, else the hard terms.
  m.rels.forEach((r, i) => {
    if (res[i].met) return;
    if (known.has(r)) { res[i].conflicts = known.get(r)!; return; }
    // The solver moves only the first object; if that one is fixed, say so.
    if (r.kind !== 'evenly' && r.kind !== 'symmetric' && !m.units[m.unitOf.get(r.a)!].movable) { res[i].conflicts = [`${r.a.name} is fixed, so solve() cannot move it; make it the second object of the relation, or drop fixed`]; return; }
    if (m.evaluations >= m.limit) { res[i].conflicts = ['not explained: the solver reached its evaluation budget']; return; }
    const units = new Set([r.a, r.b, r.c, ...(r.items ?? [])].filter(Boolean).map(o => m.unitOf.get(o!)));
    const others = active.filter(o => o !== r && [o.a, o.b, o.c, ...(o.items ?? [])].some(x => x && units.has(m.unitOf.get(x))));
    for (const o of others) {
      if (m.evaluations >= m.limit) break;
      const t = bestS.slice(); descend(m, t, active.filter(x => x !== o), 12);
      const g = boxes(m, t), v = residual(m, r, g);
      if (v.value <= TOL[v.unit]) res[i].conflicts.push(relationText(o));
    }
    if (!res[i].conflicts.length) {
      const hard = hardTerms(m, boxes(m, bestS)).list.filter(h => units.has(m.unitOf.get(h.a)) || (h.kind !== 'bounds' && units.has(m.unitOf.get(h.b))));
      const t = bestS.slice(); const skip = new Set(hard.map(hardKey));
      descend(m, t, active, 12, skip);
      const v = residual(m, r, boxes(m, t));
      if (v.value <= TOL[v.unit] && hard.length) res[i].conflicts.push(...hard.map(hardName));
      else res[i].conflicts.push('no single relation; it may need more room or a different start');
    }
  });
  const g = boxes(m, bestS);
  const hard = hardTerms(m, g).list.map(hardText);
  const moved = apply(m, bestS, g.resolveAll());
  const met = res.filter(r => r.met).length;
  const fmt = (r: RelationResult) => r.unit === 'm' ? r.residual.toFixed(3) : r.unit === 'deg' ? `${r.residual.toFixed(1)} deg` : `${(r.residual * 100).toFixed(0)}% hidden`;
  const lines = [`SOLVE layout: ${met} of ${res.length} relations met · ${hard.length} hard violations · ${m.evaluations} evaluations`];
  for (const r of res) { lines.push(` ${r.met ? 'MET  ' : 'UNMET'} ${r.text.padEnd(40)} residual ${fmt(r)}`); if (!r.met) lines.push(`       conflicts with: ${r.conflicts.join('; ')}`); }
  for (const h of hard) lines.push(` HARD  ${h}`);
  if (m.exhausted) lines.push(` stopped at the evaluation budget (${SEARCH_BUDGET}); give the objects more room or a closer start`);
  if (moved.length) lines.push(` moved: ${moved.join(' · ')}`);
  return { relations: res, hard, evaluations: m.evaluations, moved, lines };
}

/** Residuals of the declared relations on the live scene, as the program left it. */
export function liveRelations(kit: Kit): RelationResult[] {
  if (!kit.relations.length) return [];
  const m = buildModel(kit);
  m.units.forEach(u => { u.movable = false; u.liftable = false; });
  return results(m, new Float64Array(3 * m.units.length), m.rels);
}
