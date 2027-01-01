// The sense: measured facts about the live scene. Geometry queries use three-mesh-bvh with
// the patched closest-point search; visibility uses the object-ID pass.
import * as THREE from 'three';
import { provenance } from './geo/check.ts';
import { GROWN, HORIZON, LAID, LIVES, STREWN, WATER, SCATTER, SOFT, wholeOf } from './marks.ts';
import { MeshBVH, ExtendedTriangle, StaticGeometryGenerator } from 'three-mesh-bvh';
import type { Passes } from './passes.ts';
import type { Arm, OrbitRange } from './arm.ts';

export const CONTACT = 0.002; // metres: closer than this counts as touching
/** Ids as the program may write them: trimmed, lower case, spaces as hyphens. */
export const normaliseId = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '-');

/** Why a group was unwrapped and its children judged one by one. */
export type Unwrapped = { group: string; why: 'ground' | 'wrapper' | 'only' };

export interface Body {
  id: string; assembly: string; mesh: THREE.Mesh; instance: number; geometry: THREE.BufferGeometry; bvh: MeshBVH;
  matrix: THREE.Matrix4; box: THREE.Box3; tris: number; finite: boolean;
  /** A sky dome or surrounding shell: left out of overlap, support, bounds and framing. */
  backdrop: boolean;
  /** The innermost group above it that was unwrapped, if any. */
  unwrapped?: Unwrapped;
}
export type V3 = [number, number, number];
export interface ObjectFact {
  id: string; assembly: string; type: string; tris: number; finite: boolean; scale: V3;
  size: V3; centre: V3; min: V3; max: V3; facing: { axis: string; offDeg: number };
  /** restsOn: touching supports below it; leansOn: touching neighbours beside or above it. */
  restsOn: string[]; leansOn: string[]; gap: number | null; support: 'ground' | 'below' | 'side' | 'none' | 'backdrop';
}
export interface PairFact { a: string; b: string; distance: number; depth?: number; direction?: string }
export interface ViewObject { id: string; inFrame: number; unoccluded: number; frameShare: number; position: string; occluders: { id: string; share: number }[] }
export interface ViewFact {
  camera: string; type: string; fovDeg?: number; near: number; far: number; position: V3; lookDir: string;
  objects: ViewObject[]; depthOrder: string[]; objectShare: number;
  /** Measured on pixels covered by objects; the empty background is excluded. */
  exposure: { meanLuminance: number; clippedHigh: number; clippedLow: number; pixels: number };
}
export interface Facts {
  objects: ObjectFact[]; contacts: PairFact[]; penetrations: PairFact[]; views: ViewFact[]; stage: { ground: boolean; bounds?: V3 };
  /** Per object id and assembly id: its longer and shorter sides in plan, whichever way it is
   * turned, and its height (the facts gate compares these with researched sizes). */
  spans?: Record<string, V3>;
}

const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const v3 = (v: THREE.Vector3): V3 => [r4(v.x), r4(v.y), r4(v.z)];
const AXES: [string, THREE.Vector3][] = [['+X', new THREE.Vector3(1, 0, 0)], ['-X', new THREE.Vector3(-1, 0, 0)], ['+Y', new THREE.Vector3(0, 1, 0)], ['-Y', new THREE.Vector3(0, -1, 0)], ['+Z', new THREE.Vector3(0, 0, 1)], ['-Z', new THREE.Vector3(0, 0, -1)]];
export function axisWord(d: THREE.Vector3): { axis: string; offDeg: number } {
  let best = AXES[0], dot = -2;
  for (const a of AXES) { const k = a[1].dot(d); if (k > dot) { dot = k; best = a; } }
  return { axis: best[0], offDeg: Math.round(THREE.MathUtils.radToDeg(Math.acos(Math.min(1, dot)))) };
}
/** In raw three.js a group is one assembly (the parts of one object), except a container, which
 * is unwrapped so its children are judged separately: a group holding a ground-like mesh; a
 * wrapper, whose only mesh-holding child is another group; or the only mesh-holding group at its
 * level with two or more mesh-holding children (one group around the whole scene). A group the
 * program marks with arm.assembly(group) is never unwrapped. */
export function assemblyRoot(mesh: THREE.Object3D, ground: Set<THREE.Object3D>, marked: Set<THREE.Object3D>): { root: THREE.Object3D; unwrapped?: Unwrapped } {
  if (ground.has(mesh)) return { root: mesh };
  const path: THREE.Object3D[] = [];
  for (let o: THREE.Object3D | null = mesh; o && o.type !== 'Scene'; o = o.parent) path.unshift(o);
  const isMesh = (o: THREE.Object3D) => !!(o as THREE.Mesh).isMesh;
  const holdsMeshes = (o: THREE.Object3D) => { let n = false; o.traverse(c => { if (isMesh(c)) n = true; }); return n; };
  const why = (o: THREE.Object3D): Unwrapped['why'] | null => {
    if (isMesh(o) || marked.has(o)) return null;
    let g = false; o.traverse(c => { if (ground.has(c)) g = true; });
    if (g) return 'ground';
    const kids = o.children.filter(holdsMeshes);
    if (kids.length === 1 && !isMesh(kids[0])) return 'wrapper';
    // Every level above this one was a container, so "only at its level" means the whole scene.
    const siblings = o.parent ? o.parent.children.filter(holdsMeshes) : [];
    return siblings.length === 1 && kids.length >= 2 ? 'only' : null;
  };
  let i = 0, unwrapped: Unwrapped | undefined;
  for (let w; i < path.length - 1 && (w = why(path[i])); i++) unwrapped = { group: path[i].name, why: w };
  return { root: path[i], unwrapped };
}

/** Backdrops surround the scene instead of standing in it: a mesh the program declares with
 * arm.backdrop(mesh), one drawn only from inside (BackSide), or one whose box holds every other
 * object and every camera. A sky sphere broke three gates. */
function markBackdrops(all: Body[], arm: Arm, declared: Set<THREE.Object3D>): void {
  const live = all.filter(b => b.finite), members = new Map<string, number>(); for (const b of live) members.set(b.assembly, (members.get(b.assembly) ?? 0) + 1);
  const cams = [...arm.cameras.values()].map(c => c.camera.getWorldPosition(new THREE.Vector3()));
  // The box round all but one is the one round those before it and those after it.
  const after = new Array<THREE.Box3>(live.length + 1); after[live.length] = new THREE.Box3(); for (let i = live.length - 1; i >= 0; i--) after[i] = after[i + 1].clone().union(live[i].box); const before = new THREE.Box3();
  for (const [i, b] of live.entries()) {
    const mats = Array.isArray(b.mesh.material) ? b.mesh.material : [b.mesh.material];
    const rest = before.clone().union(after[i + 1]); before.union(b.box);
    const surrounds = !rest.isEmpty() && b.box.containsBox(rest) && cams.length > 0 && cams.every(p => b.box.containsPoint(p));
    // A valley whose hills stand above the houses holds everything in its box too, and is the ground.
    b.backdrop = declared.has(b.mesh) || mats.every(m => m.side === THREE.BackSide) || (surrounds && !isLand(b.mesh));
    if (b.backdrop) b.mesh.userData.armatureBackdrop = true;
  }
}

/** Drawn only from inside, or declared or measured a backdrop: left out of framing as well. */
export function isBackdropMesh(o: THREE.Object3D): boolean {
  const m = (o as THREE.Mesh).material; if (!m) return false;
  return o.userData.armatureBackdrop === true || (Array.isArray(m) ? m : [m]).every(x => x.side === THREE.BackSide);
}

/** Objects named in arm.assembly or arm.backdrop, by reference or by id. */
function resolveNamed(arm: Arm, list: Iterable<THREE.Object3D | string>): Set<THREE.Object3D> {
  const out = new Set<THREE.Object3D>();
  for (const t of list) { if (typeof t !== 'string') out.add(t); else { const id = normaliseId(t); arm.scene.traverse(o => { if (o.name === id) out.add(o); }); } }
  return out;
}
/** A THREE.LOD holds every level in the scene graph. The harness measures an LOD as one object, at
 * its most detailed level: that level is shown, the others are hidden and marked, and the LOD no
 * longer switches by distance while it is measured. */
// Kept by the harness, not on the object: a program that writes the mark itself hides nothing from measurement.
const offLevels = new WeakSet<THREE.Object3D>();
export function pinLods(scene: THREE.Object3D): void {
  scene.traverse(o => {
    const lod = o as THREE.LOD; if (!lod.isLOD || !lod.levels.length) return;
    lod.autoUpdate = false;
    // three keeps levels sorted by distance, nearest first.
    lod.levels.forEach((l, i) => { l.object.visible = i === 0; l.object.userData.armatureLodLevel = i; if (i > 0) offLevels.add(l.object); else offLevels.delete(l.object); });
  });
}
/** Whether an object belongs to a level of detail other than the most detailed one. */
export function offLevel(o: THREE.Object3D): boolean { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (offLevels.has(p)) return true; return false; }
export function shown(o: THREE.Object3D): boolean { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false; return true; }
const finiteMatrix = (m: THREE.Matrix4) => m.elements.every(Number.isFinite);

/** Of a crowd, a meadow or a gravel path of tens of thousands of copies in one InstancedMesh, so many are measured, evenly spread over it. Each held against the ground by itself they took minutes, and nothing in the scene was measured at all. */
const PICKED = 200;
/** Every how manieth copy of a mesh is measured: 1 is each of them. */
export const stepOf = (mesh: THREE.Object3D): number => { const n = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1; return n > 2 * PICKED ? Math.ceil(n / PICKED) : 1; };
/** The name of a copy, or of the measured one that stands for it. */
export const copyOf = (mesh: THREE.Object3D, instance: number): string => (instance < 0 ? mesh.name : `${mesh.name}#${instance - (instance % stepOf(mesh))}`);
/** One body per visible mesh, and per instance of an InstancedMesh. Skinned meshes are posed. */
const trees = new WeakMap<THREE.BufferGeometry, { tree: MeshBVH; points: ArrayLike<number>; version: number; order: string; count: number }>();
/** Building a tree puts a mesh's triangles into another order; another one built on it since would leave the first one wrong. A look at some of them tells. */
const orderOf = (g: THREE.BufferGeometry): string => { const i = g.index; if (!i) return '-'; let s = `${i.count}`; const step = Math.max(1, Math.floor(i.count / 24)); for (let k = 0; k < i.count; k += step) s += `,${i.getX(k)}`; return s; };
export function bodies(meshes: THREE.Mesh[]): Body[] {
  const out: Body[] = [];
  const bvhs = new Map<THREE.BufferGeometry, MeshBVH>();
  // A tree of bounds and a box are kept with the mesh they were made of, until its points or its place change: a scene is measured several times over.
  const bvhOf = (g: THREE.BufferGeometry) => { let b = bvhs.get(g); if (!b) { const p = g.getAttribute('position') as THREE.BufferAttribute, had = trees.get(g); if (had && had.points === p.array && had.version === p.version && had.count === p.count && had.order === orderOf(g)) b = had.tree; else { b = new MeshBVH(g); trees.set(g, { tree: b, points: p.array, version: p.version, order: orderOf(g), count: p.count }); } g.boundsTree = b; bvhs.set(g, b); } return b; };
  for (const mesh of meshes) {
    if (!shown(mesh)) continue;
    let geometry = mesh.geometry;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh || mesh.morphTargetInfluences?.length) {
      const gen = new StaticGeometryGenerator(mesh); gen.applyWorldTransforms = false; gen.attributes = ['position'];
      geometry = gen.generate();
    }
    const pos = geometry.attributes.position;
    if (!pos || pos.count < 3) continue;
    const okGeometry = (pos.array as ArrayLike<number>).length > 0 && Array.prototype.every.call(pos.array, Number.isFinite);
    const tris = (geometry.index ? geometry.index.count : pos.count) / 3;
    const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
    const n = inst ? inst.count : 1, step = stepOf(mesh);
    const bvh = okGeometry ? bvhOf(geometry) : null;
    for (let i = 0; i < n; i += step) {
      const matrix = mesh.matrixWorld.clone();
      if (inst) { const im = new THREE.Matrix4(); inst.getMatrixAt(i, im); matrix.multiply(im); }
      const finite = okGeometry && finiteMatrix(matrix);
      const box = new THREE.Box3();
      if (finite) { const v = new THREE.Vector3(); for (let k = 0; k < pos.count; k++) box.expandByPoint(v.fromBufferAttribute(pos, k).applyMatrix4(matrix)); }
      out.push({ id: inst ? `${mesh.name}#${i}` : mesh.name, assembly: inst ? `${mesh.name}#${i}` : mesh.name, mesh, instance: inst ? i : -1, geometry, bvh: bvh!, matrix, box, tris, finite: finite && !!bvh, backdrop: false });
    }
  }
  return out;
}

/** Closed (watertight) meshes: every edge shared by exactly two triangles after welding by
 * position. Ray parity only tells inside from outside for these; an open lampshade has no inside. */
const closedCache = new WeakMap<THREE.BufferGeometry, boolean>();
export function isClosed(g: THREE.BufferGeometry): boolean {
  let c = closedCache.get(g); if (c !== undefined) return c;
  const p = g.attributes.position, idx = g.index, n = idx ? idx.count : p.count, key = new Map<string, number>(), id = (i: number) => { const k = `${Math.round(p.getX(i) * 1e5)},${Math.round(p.getY(i) * 1e5)},${Math.round(p.getZ(i) * 1e5)}`; let v = key.get(k); if (v === undefined) { v = key.size; key.set(k, v); } return v; };
  const edges = new Map<string, number>();
  for (let t = 0; t < n; t += 3) { const v = [0, 1, 2].map(k => id(idx ? idx.getX(t + k) : t + k)); for (let e = 0; e < 3; e++) { const a = v[e], b = v[(e + 1) % 3]; if (a === b) continue; const k = a < b ? `${a}_${b}` : `${b}_${a}`; edges.set(k, (edges.get(k) ?? 0) + 1); } }
  c = edges.size > 0 && [...edges.values()].every(x => x === 2); closedCache.set(g, c); return c;
}

const rel = (a: Body, b: Body) => new THREE.Matrix4().copy(b.matrix).invert().multiply(a.matrix);
const RAY = new THREE.Vector3(0.31, 0.53, 0.79).normalize();
export function inside(b: Body, worldPoint: THREE.Vector3): boolean {
  if (!isClosed(b.geometry)) return false;
  const p = worldPoint.clone().applyMatrix4(new THREE.Matrix4().copy(b.matrix).invert());
  return b.bvh.raycast(new THREE.Ray(p, RAY), THREE.DoubleSide).length % 2 === 1;
}
function firstVertex(a: Body): THREE.Vector3 { return new THREE.Vector3().fromBufferAttribute(a.geometry.attributes.position, 0).applyMatrix4(a.matrix); }

/** Triangles intersect, or one body is wholly inside the other. */
export function overlaps(a: Body, b: Body, offset?: THREE.Vector3): boolean {
  const am = offset ? { ...a, matrix: new THREE.Matrix4().makeTranslation(offset.x, offset.y, offset.z).multiply(a.matrix) } as Body : a;
  if (b.bvh.intersectsGeometry(am.geometry, rel(am, b))) return true;
  return inside(b, firstVertex(am)) || inside(am, firstVertex(b));
}
const apart = (a: Body, b: Body): number => Math.hypot(...(['x', 'y', 'z'] as const).map(k => Math.max(0, a.box.min[k] - b.box.max[k], b.box.min[k] - a.box.max[k])));
/** Two fine meshes far apart: about how far, and the way across. The points of each nearest the other's box are put on the other, and the best pair is walked
 * back and forth until it settles. The exact search opens both meshes whole when nothing is near: 177 seconds for the tiers of one round hall, for a line of advice. */
const FINE = 1e6, FAR = 0.15;
function roughGap(a: Body, b: Body): { distance: number; way: THREE.Vector3 } | null {
  const onto = (t: Body) => { const inv = new THREE.Matrix4().copy(t.matrix).invert(), hit = {} as { point: THREE.Vector3 }; return (w: THREE.Vector3) => (t.bvh.closestPointToPoint(w.clone().applyMatrix4(inv), hit as never) ? hit.point.clone().applyMatrix4(t.matrix) : null); };
  const some = (t: Body, box: THREE.Box3) => { const p = t.geometry.getAttribute('position'), step = Math.max(1, Math.floor(p.count / 6000)), all: { v: THREE.Vector3; d: number }[] = []; for (let i = 0; i < p.count; i += step) { const v = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(t.matrix); all.push({ v, d: box.distanceToPoint(v) }); } const near = [...all].sort((x, y) => x.d - y.d).slice(0, 40), each = Math.max(1, Math.floor(all.length / 40)); return [...near, ...all.filter((_, i) => i % each === 0)].map(x => x.v); };
  const onA = onto(a), onB = onto(b); let best: { p: THREE.Vector3; q: THREE.Vector3; d: number } | null = null;
  const see = (p: THREE.Vector3 | null, q: THREE.Vector3 | null) => { if (p && q) { const d = p.distanceTo(q); if (!best || d < best.d) best = { p, q, d }; } };
  for (const v of some(a, b.box)) see(v, onB(v)); for (const v of some(b, a.box)) see(onA(v), v);
  for (let i = 0; i < 12 && best; i++) { const was: number = (best as { d: number }).d, q = onB((best as { p: THREE.Vector3 }).p), p = q && onA(q); see(p, q); if (was - (best as { d: number }).d < 1e-6) break; }
  const f = best as { p: THREE.Vector3; q: THREE.Vector3; d: number } | null; return f ? { distance: f.d, way: f.q.clone().sub(f.p) } : null;
}
/** The nearest of several bodies and how far it is: nearest boxes first, and none looked at that cannot be nearer. The
 * same answer as measuring every pair, which took minutes for a street of tiled houses. */
export function nearestOf(a: Body, others: Body[], from = Infinity): { distance: number; body: Body | null } {
  let best = from, body: Body | null = null;
  for (const [o, d] of others.map(o => [o, apart(a, o)] as const).sort((x, y) => x[1] - y[1])) { if (d >= best) break; const rough = a.tris * o.tris > FINE ? roughGap(a, o) : null, e = rough && rough.distance > FAR ? rough.distance : distance(a, o, rough ? Math.min(best, rough.distance * (1 + 1e-6) + 1e-7) : best); if (e < best) { best = e; body = o; } if (best <= 0) break; }
  return { distance: best, body };
}
/** How far a thing would fall before it met one of these: from its lowest points straight down. What an exact distance between two meshes of tens of thousands of triangles took seconds to say. */
function straightDown(a: Body, others: Body[]): number {
  if (!others.length) return Infinity; const p = a.geometry.getAttribute('position'), low = a.box.min.y + (a.box.max.y - a.box.min.y) * 0.1, v = new THREE.Vector3(), pts: THREE.Vector3[] = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(a.matrix); if (v.y <= low) pts.push(v.clone()); }
  let best = Infinity; const step = Math.max(1, Math.floor(pts.length / 80)); for (const t of others) { const inv = new THREE.Matrix4().copy(t.matrix).invert(), down = new THREE.Vector3(0, -1, 0).transformDirection(inv); for (let i = 0; i < pts.length; i += step) { const q = pts[i]; if (q.x < t.box.min.x || q.x > t.box.max.x || q.z < t.box.min.z || q.z > t.box.max.z) continue; const hit = t.bvh.raycastFirst(new THREE.Ray(q.clone().applyMatrix4(inv), down), THREE.DoubleSide); if (hit) best = Math.min(best, hit.point.clone().applyMatrix4(t.matrix).distanceTo(q)); } }
  return best;
}
let pair: [ExtendedTriangle, ExtendedTriangle] | null = null;   // made when first asked for, so an export that never measures does not carry it
/** The distance between two surfaces if it is under `within` (a few millimetres), else Infinity: only triangles whose
 * boxes come that near are measured. For parts that touch or nearly do, which most pairs in a built object are asked. */
export function closeBy(a: Body, b: Body, within: number): number {
  const [q, t] = a.tris <= b.tris ? [a, b] : [b, a], inv = new THREE.Matrix4().copy(q.matrix).invert(), toT = new THREE.Matrix4().copy(t.matrix).invert();
  const [triA, triB] = (pair ??= [new ExtendedTriangle(), new ExtendedTriangle()]);
  const region = q.box.clone().expandByScalar(within).applyMatrix4(toT), local = new THREE.Box3(), world = new THREE.Box3(); let best = Infinity;
  t.bvh.shapecast({
    intersectsBounds: box => box.intersectsBox(region),
    intersectsTriangle: tt => {
      triA.a.copy(tt.a).applyMatrix4(t.matrix); triA.b.copy(tt.b).applyMatrix4(t.matrix); triA.c.copy(tt.c).applyMatrix4(t.matrix); triA.needsUpdate = true;
      world.makeEmpty().expandByPoint(triA.a).expandByPoint(triA.b).expandByPoint(triA.c).expandByScalar(Math.min(within, best)); if (!world.intersectsBox(q.box)) return false; local.copy(world).applyMatrix4(inv);
      q.bvh.shapecast({ intersectsBounds: box => box.intersectsBox(local), intersectsTriangle: qt => {
        triB.a.copy(qt.a).applyMatrix4(q.matrix); triB.b.copy(qt.b).applyMatrix4(q.matrix); triB.c.copy(qt.c).applyMatrix4(q.matrix); triB.needsUpdate = true;
        const d = triA.distanceToTriangle(triB); if (d < best) best = d; return best < 1e-6; } });
      return best < 1e-6;
    },
  });
  return best <= within ? best : Infinity;
}
/** Closest surface distance, exact up to `within`; anything farther comes back as some larger number. The smaller mesh is the query (patched path). */
export function distance(a: Body, b: Body, within = Infinity): number {
  const [q, t] = a.tris <= b.tris ? [a, b] : [b, a];
  // The search runs in the target's own space: in a scaled one its answer is put back into metres from the two points it found.
  const k = [0, 1, 2].map(i => new THREE.Vector3().setFromMatrixColumn(t.matrix, i).length()), plain = k.every(v => Math.abs(v - 1) < 1e-6), p = {} as { point: THREE.Vector3 }, r = {} as { point: THREE.Vector3 };
  // A first bound from a few of its points, each found at once, keeps the search from opening the whole of a large target.
  const P = q.geometry.attributes.position, m = rel(q, t), v = new THREE.Vector3(), near = {} as { distance: number }; let first = plain ? within : within / Math.max(1e-9, Math.min(...k));
  if (q.tris + t.tris > 200) for (let i = 0; i < 24; i++) { const h = t.bvh.closestPointToPoint(v.fromBufferAttribute(P, Math.floor((i * P.count) / 24)).applyMatrix4(m), near as never, 0, first); if (h) first = Math.min(first, h.distance * (1 + 1e-6) + 1e-7); }
  const hit = t.bvh.closestPointToGeometry(q.geometry, rel(q, t), p as never, r as never, 0, first);
  if (!hit) return Infinity; return plain || !p.point || !r.point ? hit.distance : p.point.clone().applyMatrix4(t.matrix).distanceTo(r.point.clone().applyMatrix4(q.matrix));
}
/** The shortest way from one body's surface to another's, as a move in the scene's axes; null when it cannot be told. */
export function wayTo(a: Body, b: Body): THREE.Vector3 | null {
  const rough = a.tris * b.tris > FINE ? roughGap(a, b) : null; if (rough && rough.distance > FAR) return rough.way;
  const p = {} as { point: THREE.Vector3 }, r = {} as { point: THREE.Vector3 }, hit = b.bvh.closestPointToGeometry(a.geometry, rel(a, b), p as never, r as never);
  if (!hit || !p.point || !r.point) return null;
  const v = p.point.clone().applyMatrix4(b.matrix).sub(r.point.clone().applyMatrix4(a.matrix)); return Number.isFinite(v.x + v.y + v.z) ? v : null;
}
const DIRS: THREE.Vector3[] = (() => {
  const d: THREE.Vector3[] = [];
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) d.push(new THREE.Vector3(x, y, z).normalize());
  const n = 64, g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y); d.push(new THREE.Vector3(Math.cos(g * i) * r, y, Math.sin(g * i) * r)); }
  return d;
})();
const SIX = DIRS.filter(d => Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z) < 1.0001);
/** Penetration depth: the smallest translation of `a` that separates it from `b`. Coarse looks along the axes and the line
 * between the two only, to a millimetre: enough to say which way to move a detailed part, at a tenth of the work. */
export function penetration(a: Body, b: Body, tol = 1e-5, coarse = false): { depth: number; dir: THREE.Vector3 } {
  const ca = a.box.getCenter(new THREE.Vector3()), cb = b.box.getCenter(new THREE.Vector3());
  const dirs = [ca.clone().sub(cb).normalize(), ...(coarse ? SIX : DIRS)].filter(v => Number.isFinite(v.x) && v.lengthSq() > 0.5);
  let best = a.box.getSize(new THREE.Vector3()).length() + b.box.getSize(new THREE.Vector3()).length(), bestDir = new THREE.Vector3(0, 1, 0);
  const off = new THREE.Vector3();
  // The small ways out first, from the least. What stands on the floor of a room made in one piece is free once it is lifted a hair, and meets the ceiling farther up:
  // looked for from afar only, the way out of the room was found, and a bed on its floor was said to be a metre deep in it.
  // As exact as a sixteenth of the step: what only touches is not lifted by a whole one.
  for (const d of [0.001, 0.004, 0.016, 0.06, 0.24]) {
    if (d >= best) break; const u = SIX.find(v => !overlaps(a, b, off.copy(v).multiplyScalar(d))); if (!u) continue;
    let lo = 0, hi = d; while (hi - lo > d / 16) { const mid = (lo + hi) / 2; if (overlaps(a, b, off.copy(u).multiplyScalar(mid))) lo = mid; else hi = mid; }
    best = hi; bestDir = u.clone(); break;
  }
  for (const u of dirs) {
    if (overlaps(a, b, off.copy(u).multiplyScalar(best))) continue;
    let lo = 0, hi = best;
    while (hi - lo > tol) { const mid = (lo + hi) / 2; if (overlaps(a, b, off.copy(u).multiplyScalar(mid))) lo = mid; else hi = mid; }
    if (hi < best) { best = hi; bestDir = u.clone(); }
  }
  return { depth: best, dir: bestDir };
}

/** Ground-like: the lowest, flat object spanning at least half the scene's footprint, and (with
 * the stage ground on) sitting at y = 0. A lone object at 3 m is not the ground. */
export function groundBodies(all: Body[], arm: Arm): Set<Body> {
  const live = all.filter(b => b.finite && b.instance < 0);
  if (!live.length) return new Set();
  const lowest = Math.min(...live.map(b => b.box.min.y));
  const foot = new THREE.Box3(); for (const b of all.filter(x => x.finite)) foot.union(b.box);
  const footArea = Math.max(1e-9, (foot.max.x - foot.min.x) * (foot.max.z - foot.min.z));
  const atZero = (b: Body) => arm.stageOptions.ground === false || b.box.min.y <= CONTACT;
  // Flat as well: a 30 m wall is not the ground, however wide its footprint.
  // Inside a named group only something as flat as a floor: a pair of shoes was taken for the ground its wearer stood on.
  const grouped = (b: Body) => { for (let o = b.mesh.parent; o; o = o.parent) if (o !== arm.scene && ((o as THREE.Group).isGroup || arm.assemblies.has(o.name))) return true; return false; };
  // Nor what is strewn at the foot of a house: grass and stones all round it are wide and low, and are the house's.
  /* and the plinth of a statue that was brought in is the statue's, while a whole room may bring its floor */ const flat = (b: Body) => !b.mesh.userData.armatureUpon && !(b.mesh.parent?.userData.armatureAsset && b.box.max.x - b.box.min.x < 3 && b.box.max.z - b.box.min.z < 3) && b.box.max.y - b.box.min.y < (grouped(b) ? 0.12 : 0.5) * Math.min(b.box.max.x - b.box.min.x, b.box.max.z - b.box.min.z);
  // Land made as such is ground, wherever it lies and however hilly it is.
  const land = live.filter(b => isLand(b.mesh));
  if (land.length) {
    // A floor of one's own is still ground beside a distant range: judged among what is not land.
    const rest = live.filter(b => !land.includes(b) && !laid(b) && !SCATTER.has(b.mesh)), own = new THREE.Box3(); for (const b of rest) own.union(b.box); const area = Math.max(1e-9, (own.max.x - own.min.x) * (own.max.z - own.min.z)), low = Math.min(...rest.map(b => b.box.min.y));
    return new Set([...land, ...rest.filter(b => b.box.min.y <= low + CONTACT && atZero(b) && flat(b) && ((b.box.max.x - b.box.min.x) * (b.box.max.z - b.box.min.z)) / area >= 0.5)]);
  }
  return new Set(live.filter(b => b.box.min.y <= lowest + CONTACT && atZero(b) && flat(b) && ((b.box.max.x - b.box.min.x) * (b.box.max.z - b.box.min.z)) / footArea >= 0.5));
}

/** A touching partner supports from below when its top is under the object's middle and it
 * reaches lower than the object by more than the contact distance; otherwise the object leans on
 * it. Without that margin a nightstand against a 2.6 m wall counted as holding the wall up: the
 * wall's bottom sat a float32 hair above 0. Something lying within the
 * object's bounds (fruit in a bowl) never supports it. */
const supportsFromBelow = (p: Body, a: Body) => !a.box.clone().expandByScalar(CONTACT).containsBox(p.box) &&
  (p.box.max.y <= a.box.min.y + 0.01 || (p.box.max.y < (a.box.min.y + a.box.max.y) / 2 && p.box.min.y < a.box.min.y - CONTACT));

function objectFacts(all: Body[], arm: Arm, pairs: Map<string, number>, touching: Map<string, Set<string>>, ground: Set<Body>): ObjectFact[] {
  const stageGround = arm.onStage, mem = memory(arm), stamp = new Map(all.map(b => [b, `${b.id}@${stampOf(b)}`])), wholes = new Map(all.map(b => [b, wholeOf(b.mesh)])); if (mem.gaps.size > 6000) mem.gaps.clear();
  const key = (a: Body, b: Body) => (a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`);
  const byId = new Map(all.map(b => [b.id, b])), round = overOneAnother(all);
  return all.map((a, at) => {
    const geoBox = a.geometry.boundingBox ?? (a.geometry.computeBoundingBox(), a.geometry.boundingBox!);
    // Scale from the matrix columns: three r187 decompose() returns (1, 1, 1) when the determinant is 0.
    const s = new THREE.Vector3(...[0, 1, 2].map(i => new THREE.Vector3().setFromMatrixColumn(a.matrix, i).length()) as V3);
    if (a.matrix.determinant() < 0) s.x = -s.x;
    const q = new THREE.Quaternion(); if (a.matrix.determinant() !== 0) a.matrix.decompose(new THREE.Vector3(), q, new THREE.Vector3());
    const size = geoBox.getSize(new THREE.Vector3()).multiply(new THREE.Vector3(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)));
    const centre = geoBox.getCenter(new THREE.Vector3()).applyMatrix4(a.matrix);
    const facing = axisWord(new THREE.Vector3(0, 0, 1).applyQuaternion(q));
    let restsOn: string[] = [], leansOn: string[] = [], gap: number | null = null, support: ObjectFact['support'] = 'none';
    if (a.backdrop) support = 'backdrop';
    else if (ground.has(a) || laid(a)) { gap = 0; support = 'ground'; }
    else if (a.finite) {
      // Objects resting on it (a mug on a table) are neither its support nor something it leans on.
      for (const id of touching.get(a.id) ?? []) { const p = byId.get(id)!; if (supportsFromBelow(p, a) || holds(p, a) || bears(p, a, all) || floors(p, a)) restsOn.push(id); else if (!supportsFromBelow(a, p)) leansOn.push(id); }
      // Gap: the nearest surface among objects below it (including the stage ground at y = 0).
      // Pieces of one thing the kit made are not what holds it up, and how far apart they are is no gap.
      const mine = wholes.get(a), cands = round[at].filter(b => b !== a && b.finite && !b.backdrop && !(mine && wholes.get(b) === mine) && b.box.min.y <= a.box.min.y + CONTACT &&
        b.box.min.x <= a.box.max.x + 0.01 && b.box.max.x >= a.box.min.x - 0.01 && b.box.min.z <= a.box.max.z + 0.01 && b.box.max.z >= a.box.min.z - 0.01);
      let least = Infinity;
      if (stageGround && a.box.min.y >= -CONTACT) { least = a.box.min.y; if (a.box.min.y <= CONTACT && !restsOn.length) restsOn.push('ground'); }
      const known = cands.map(b => pairs.get(key(a, b))).filter((d): d is number => d !== undefined); least = Math.min(least, ...known); if (!SCATTER.has(a.mesh) && ((all.length <= 80 && !mine) || !touching.get(a.id)?.size)) { const k = `${stamp.get(a)}<${cands.map(b => `${stamp.get(b)}:${fromTo(a, b)}`).join(',')}<${Number.isFinite(least) ? r4(least) : ''}`, had = mem.gaps.get(k); if (had !== undefined) least = Math.min(least, had); else { const heavy = cands.filter(b => a.tris + b.tris > 12_000), light = cands.filter(b => a.tris + b.tris <= 12_000); mem.gaps.set(k, least = Math.min(nearestOf(a, light, least).distance, straightDown(a, heavy))); } }   // in a large scene, only for what touches nothing; a strewn copy was stood on its ground by the kit
      gap = Number.isFinite(least) ? r4(least) : null;
      support = restsOn.length ? 'below' : leansOn.length ? 'side' : 'none';
    }
    return {
      id: a.id, assembly: a.assembly, type: a.mesh.type, tris: a.tris, finite: a.finite, scale: v3(s),
      size: v3(size), centre: v3(centre), min: v3(a.box.min), max: v3(a.box.max), facing, restsOn, leansOn, gap, support,
    };
  });
}

/** Land and what is strewn over it: a terrain, a scatter. Things are rooted in land and pushed into it by its slope, so a
 * depth of overlap there means nothing, and working one out between two meshes of 100,000 triangles took the whole time
 * a check is given (a hillside with trees timed out). Meeting land counts as touching it. */
export const isLand = (o: THREE.Object3D): boolean => provenance((o as THREE.Mesh).geometry)?.op === 'terrain' || LAID.has(o);
/** A flat part of water: a boat floats in it, a post, a rock or an animal's legs stand in it. Meeting it is not a collision, and it holds up what is in it. */
export const isWater = (o: THREE.Object3D): boolean => WATER.has(o);
/** The ground the kit lays out to the horizon: feet and foundations sink into it as into any land. */
const laid = (b: Body) => HORIZON.has(b.mesh);
const rooted = (a: Body, b: Body) => laid(a) || laid(b) || isWater(a.mesh) || isWater(b.mesh) || isLand(a.mesh) || isLand(b.mesh) || (SCATTER.has(a.mesh) && SCATTER.has(b.mesh));
const opOf = (b: Body) => provenance(b.mesh.geometry)?.op;
/** Land holds up what is rooted in it, however steep; a wall holds the frames and panes set in its openings, and carries the roof laid on it. */
const holds = (p: Body, a: Body): boolean => (isLand(p.mesh) && !isLand(a.mesh)) || (isWater(p.mesh) && !isLand(a.mesh) && !isWater(a.mesh)) || (opOf(p) === 'wall' && ['frames', 'panes', 'roof'].includes(opOf(a) ?? '')) || (opOf(p) === 'frames' && opOf(a) === 'panes');
/** A floor and the walls round it are often one part, whose box says nothing: what touches it stands on it where it has a level surface just under its foot. */
const floors = (p: Body, a: Body): boolean => {
  if (p.box.max.y < a.box.min.y + 0.02 || p.box.min.y > a.box.min.y + 0.01 || a.box.min.x < p.box.min.x - 0.01 || a.box.max.x > p.box.max.x + 0.01 || a.box.min.z < p.box.min.z - 0.01 || a.box.max.z > p.box.max.z + 0.01) return false;
  const inv = new THREE.Matrix4().copy(p.matrix).invert(), c = a.box.getCenter(new THREE.Vector3()), s = a.box.getSize(new THREE.Vector3()), up = 0.03; let n = 0;
  for (const [x, z] of [[0, 0], [0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]]) { const ray = new THREE.Ray(new THREE.Vector3(c.x + x * s.x, a.box.min.y + up, c.z + z * s.z), new THREE.Vector3(0, -1, 0)).applyMatrix4(inv), h = p.bvh.raycastFirst(ray, THREE.DoubleSide); if (!h) continue; const y = h.point.applyMatrix4(p.matrix).y; if (Math.abs(a.box.min.y - y) < CONTACT + 0.0005 && Math.abs(h.face?.normal.clone().transformDirection(p.matrix).y ?? 0) > 0.8) n++; }
  return n > 1;
};
/** What an animal's feet are on, though they stand at different heights: a rock with its hind feet lower than its top. */
const bears = (p: Body, a: Body, all: Body[]): boolean => {
  const w = wholeOf(a.mesh); if (!w || !LIVES.has(w) || wholeOf(p.mesh) === w) return false; const box = new THREE.Box3(); for (const b of all) if (wholeOf(b.mesh) === w && !SOFT.has(b.mesh)) box.union(b.box);
  // Its feet, and what it sits on, with a surface of the other just under one of them: a floor and the walls round it are one part, whose box says nothing.
  const rests = w.userData.armatureRests as [number, number, number][] | undefined, near = 0.02 + 0.03 * (box.max.y - box.min.y);
  if (rests?.length) { const inv = new THREE.Matrix4().copy(p.matrix).invert(), at = new THREE.Vector3(), q = new THREE.Vector3(), hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }; for (const r of rests) { at.set(...r); if (p.box.distanceToPoint(at) > near) continue; const h = p.bvh.closestPointToPoint(q.copy(at).applyMatrix4(inv), hit); if (h) { q.copy(h.point).applyMatrix4(p.matrix); if (q.distanceTo(at) < near && q.y < at.y + 0.5 * near) return true; } } }
  return p.box.max.y < box.min.y + 0.45 * (box.max.y - box.min.y);
};
/** Above this many triangles between them, two parts of one object are only asked whether they meet, not how deeply. */
const DEEP_MAX = 3000, CROWD = 60, MANY = 24;
/** One of many: placed by scatter, or a copy in a large InstancedMesh. Two trees of a wood may touch; nobody asks how deeply. */
const strewn = (b: Body) => SCATTER.has(b.mesh) || (b.instance >= 0 && (b.mesh as THREE.InstancedMesh).count > CROWD);
function between(a: Body, b: Body, one: boolean, many: boolean, had: number | undefined): Between {
  if ((rooted(a, b) || holds(a, b) || holds(b, a)) && overlaps(a, b)) return { contact: 0 };
  // How deep two parts of one object sit in each other is allowed and never reported: that they do is enough, and a car of 35 parts
  // spent its whole 90 s on it. (Simple shapes are still measured, so touching faces are told from an overlap.)
  const cross = overlaps(a, b); if (one && (a.tris + b.tris > DEEP_MAX || many) && cross) return { into: { a: a.id, b: b.id, distance: 0, depth: 0, direction: '+Y' } };
  const big = a.tris + b.tris > DEEP_MAX;
  if (cross) {
    const [x, y] = a.tris <= b.tris ? [a, b] : [b, a], { depth, dir } = penetration(x, y, big ? 1e-3 : 1e-5, big);
    // Touching faces register as intersecting; a separating move under 0.1 mm is a contact.
    return depth <= 1e-4 ? { contact: 0 } : { into: { a: x.id, b: y.id, distance: 0, depth: r4(depth), direction: axisWord(dir).axis } };
  }
  // The ground the kit lays out to the horizon lies a few millimetres low, so that it never flickers against a floor: what stands on it touches it.
  const reach = laid(a) || laid(b) ? 0.006 : CONTACT, d = had ?? (a.tris + b.tris > 200 ? closeBy : distance)(a, b, reach * 1.01);
  return d <= reach ? { contact: r4(d), near: d } : null;
}
/** What two bodies are to each other, kept while neither moves: a scene is measured again after a few of its parts were put right, and again
 * by the checks, and nothing between the others has changed. */
type Between = { contact?: number; into?: PairFact; near?: number } | null;
const remembered = new WeakMap<Arm, { pairs: Map<string, Between>; gaps: Map<string, number> }>();
const memory = (arm: Arm) => remembered.get(arm) ?? remembered.set(arm, { pairs: new Map(), gaps: new Map() }).get(arm)!;
/** What a body is and how it is turned, without where it is. */
const stampOf = (b: Body): string => `${b.geometry.uuid}.${(b.geometry.getAttribute('position') as THREE.BufferAttribute | undefined)?.version ?? 0}/${b.matrix.elements.slice(0, 12).map(x => Math.fround(x)).join(',')}`;
/** Where one body is from another, to a thousandth of a millimetre: a scene that is set down on the ground as a whole is what it was. */
const fromTo = (a: Body, b: Body): string => { const p = a.matrix.elements, q = b.matrix.elements, r = (k: number) => Math.round((q[k] - p[k]) * 1e6); return `${r(12)},${r(13)},${r(14)}`; };
/** Which of them come near one another, told from their boxes: for each, those after it. Held each against each, twenty thousand blades of grass took minutes; along a line, only what lies beside it is looked at.
 * `reach`: how near, for each of them; two are near when one of them reaches the other. `crowds`: the copies in a crowd are held against each other too. */
export function beside(live: Body[], reach: number | ((i: number) => number), crowds = false): number[][] {
  const far = typeof reach === 'number' ? live.map(() => reach) : live.map((_, i) => reach(i)), widest = far.reduce((a, v) => Math.max(a, v), 0);
  const out: number[][] = live.map(() => []), order = live.map((_, i) => i).sort((p, q) => live[p].box.min.x - live[q].box.min.x), crowd = live.map(b => !crowds && b.instance >= 0 && (b.mesh as THREE.InstancedMesh).count > CROWD); let open: number[] = [];
  for (const q of order) {
    const b = live[q].box, still: number[] = []; for (const p of open) { const a = live[p].box; if (a.max.x + widest < b.min.x) continue; still.push(p); const near = Math.max(far[p], far[q]); if (a.max.x + near < b.min.x || crowd[p] && crowd[q] && live[p].mesh === live[q].mesh) continue; if (a.min.y <= b.max.y + near && b.min.y <= a.max.y + near && a.min.z <= b.max.z + near && b.min.z <= a.max.z + near) out[Math.min(p, q)].push(Math.max(p, q)); }
    still.push(q); open = still;
  }
  for (const l of out) l.sort((a, b) => a - b); return out;
}
/** For each of them those whose shadows on the ground come within a centimetre of its own, in the order they came in. */
export function overOneAnother(all: Body[]): Body[][] {
  const out: number[][] = all.map(() => []), order = all.map((_, i) => i).filter(i => all[i].finite && !all[i].backdrop).sort((p, q) => all[p].box.min.x - all[q].box.min.x); let open: number[] = [];
  for (const q of order) { const b = all[q].box, still: number[] = []; for (const p of open) { const a = all[p].box; if (a.max.x + 0.011 < b.min.x) continue; still.push(p); if (a.min.z <= b.max.z + 0.011 && b.min.z <= a.max.z + 0.011) { out[p].push(q); out[q].push(p); } } still.push(q); open = still; }
  return out.map(l => l.sort((a, b) => a - b).map(i => all[i]));
}
/** What touches and what goes into what. `of` leaves out the pairs nobody asks about. */
export function pairFacts(all: Body[], pairs: Map<string, number>, arm?: Arm, of?: (a: Body, b: Body) => boolean): { contacts: PairFact[]; penetrations: PairFact[] } {
  const sections = arm?.sections ?? [], part = new Map<Body, string>(); if (sections.length) for (const b of all) if (b.instance < 0) { const n = sections.find(s => b.id === s || b.id.startsWith(`${s}-`)); if (n) part.set(b, n); }
  const known = arm ? memory(arm).pairs : null, stamps = new Map<Body, string>(), stamp = (b: Body) => stamps.get(b) ?? stamps.set(b, `${b.id}@${stampOf(b)}`).get(b)!; if (known && known.size > 60_000) known.clear();
  const contacts: PairFact[] = [], penetrations: PairFact[] = [], wholes = new Map<Body, THREE.Object3D | null>(), whole = (b: Body) => { let w = wholes.get(b); if (w === undefined) wholes.set(b, w = wholeOf(b.mesh)); return w; };
  const live = all.filter(b => b.finite), members = new Map<string, number>(); for (const b of live) members.set(b.assembly, (members.get(b.assembly) ?? 0) + 1);
  const near = beside(live, 0.0061); for (let i = 0; i < live.length; i++) for (const j of near[i]) {
    const a = live[i], b = live[j]; if (of && !of(a, b)) continue;
    if (!a.box.clone().expandByScalar(laid(a) || laid(b) ? 0.006 : CONTACT).intersectsBox(b.box)) continue;
    if (strewn(a) && strewn(b) && (a.mesh !== b.mesh || SCATTER.has(a.mesh))) continue; if (a.mesh !== b.mesh && GROWN.has(a.mesh) && GROWN.has(b.mesh)) continue;   // two plants side by side reach into each other
    if ((STREWN.has(a.mesh) && !isWater(a.mesh) && !isLand(b.mesh)) || (STREWN.has(b.mesh) && !isWater(b.mesh) && !isLand(a.mesh))) continue;
    // Hair gives way to what it touches, and every hair of one coat was tried against every hair of another for a minute and more: the skin under it is measured.
    if (SOFT.has(a.mesh) || SOFT.has(b.mesh)) continue; const w0 = whole(a); if (w0 && w0 === whole(b)) continue;
    // Copies in a crowd (grass, leaves, gravel as one InstancedMesh) are not judged against each other.
    if (a.mesh === b.mesh && a.instance >= 0 && (a.mesh as THREE.InstancedMesh).count > CROWD) continue;
    const k = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`, one = a.assembly === b.assembly || (part.has(a) && part.get(a) === part.get(b)), key = known ? `${stamp(a)}|${stamp(b)}|${fromTo(a, b)}|${one ? (a.assembly !== b.assembly || members.get(a.assembly)! > MANY ? 2 : 1) : 0}` : '';
    let w = known?.get(key); if (w === undefined) { w = between(a, b, one, a.assembly !== b.assembly || members.get(a.assembly)! > MANY, pairs.get(k)); known?.set(key, w); }
    if (w?.near !== undefined && !pairs.has(k)) pairs.set(k, w.near); if (w?.contact !== undefined) contacts.push({ a: a.id, b: b.id, distance: w.contact }); if (w?.into) penetrations.push({ ...w.into });
  }
  // Surfaces that meet are no distance apart; nothing asks again (the gap under each object is read from these).
  for (const p of [...contacts, ...penetrations]) { const k = p.a < p.b ? `${p.a}|${p.b}` : `${p.b}|${p.a}`; if (!pairs.has(k)) pairs.set(k, p.distance); }
  return { contacts, penetrations };
}

function positionWord(cx: number, cy: number, size: number): string {
  const h = cx < size / 3 ? 'left' : cx > (2 * size) / 3 ? 'right' : 'centre';
  const v = cy < size / 3 ? 'upper' : cy > (2 * size) / 3 ? 'lower' : 'middle';
  return v === 'middle' && h === 'centre' ? 'centre' : `${v} ${h}`.replace('middle ', '');
}

function viewFacts(name: string, camera: THREE.Camera, arm: Arm, passes: Passes, idOf: Map<THREE.Object3D, number>, byId: Map<number, { mesh: THREE.Object3D; instance: number }>, all: Body[], size = 256): ViewFact {
  const full = passes.ids(arm.scene, camera, idOf, size);
  const key = (id: number) => { const h = byId.get(id); return h ? copyOf(h.mesh, h.instance) : null; };
  const visible = new Map<string, number>(), sx = new Map<string, number>(), sy = new Map<string, number>();
  let objectPixels = 0;
  for (let i = 0; i < full.length; i++) {
    const k = full[i] ? key(full[i]) : null; if (!k) continue;
    objectPixels++; visible.set(k, (visible.get(k) ?? 0) + 1);
    sx.set(k, (sx.get(k) ?? 0) + (i % size)); sy.set(k, (sy.get(k) ?? 0) + Math.floor(i / size));
  }
  const depth = passes.depth(arm.scene, camera, size);
  const meshes = [...idOf.keys()];
  const objects: ViewObject[] = [];
  const medianDepth = new Map<string, number>();
  for (const mesh of meshes) {
    if (!shown(mesh)) continue;
    // Projected pixels: the mesh alone; occluders: what covers those pixels in the full pass.
    const saved = meshes.map(m => [m, m.visible] as const);
    for (const m of meshes) if (m !== mesh) m.visible = false;
    let alone: Uint32Array;
    try { alone = passes.ids(arm.scene, camera, new Map([[mesh, idOf.get(mesh)!]]), size); } finally { for (const [m, v] of saved) m.visible = v; }
    const projected = new Map<string, number>(), occ = new Map<string, Map<string, number>>(), depths = new Map<string, number[]>();
    for (let i = 0; i < alone.length; i++) {
      if (!alone[i]) continue;
      const k = key(alone[i])!; projected.set(k, (projected.get(k) ?? 0) + 1);
      if (full[i] !== alone[i]) { const o = full[i] ? key(full[i]) : null; if (o && o !== k) { if (!occ.has(k)) occ.set(k, new Map()); occ.get(k)!.set(o, (occ.get(k)!.get(o) ?? 0) + 1); } }
      else if (depth[i] > 0) { if (!depths.has(k)) depths.set(k, []); depths.get(k)!.push(depth[i]); }
    }
    for (const b of all.filter(x => x.mesh === mesh)) {
      const proj = projected.get(b.id) ?? 0, vis = visible.get(b.id) ?? 0;
      const d = depths.get(b.id); if (d && d.length) { d.sort((x, y) => x - y); medianDepth.set(b.id, d[d.length >> 1]); }
      objects.push({
        id: b.id, inFrame: r4(inFrame(b, camera)), unoccluded: proj ? r4(vis / proj) : 0, frameShare: r4(vis / (size * size)),
        position: vis ? positionWord((sx.get(b.id)! / vis), (sy.get(b.id)! / vis), size) : 'not visible',
        occluders: [...(occ.get(b.id) ?? new Map()).entries()].sort((x, y) => y[1] - x[1]).slice(0, 2).map(([id, n]) => ({ id, share: r4(n / proj) })),
      });
    }
  }
  const n = size * size;
  const cam = camera as THREE.PerspectiveCamera;
  return {
    camera: name, type: camera.type, fovDeg: cam.isPerspectiveCamera ? cam.fov : undefined, near: cam.near, far: cam.far,
    position: v3(camera.getWorldPosition(new THREE.Vector3())), lookDir: axisWord(camera.getWorldDirection(new THREE.Vector3())).axis,
    objects, depthOrder: [...medianDepth.entries()].sort((x, y) => x[1] - y[1]).map(e => e[0]), objectShare: r4(objectPixels / n),
    exposure: exposureStats(passes.beauty(arm.scene, camera, size).rgba, full),
  };
}

/** Exposure on the pixels objects cover (the empty background is excluded): mean luminance of the
 * sRGB-encoded image with Rec. 709 weights, and the shares at or above 0.98 and at or below 0.02.
 * The digest and the exposure solver both use this. */
export function exposureStats(rgba: Uint8Array, ids: Uint32Array): { meanLuminance: number; clippedHigh: number; clippedLow: number; pixels: number; /** What nine in ten of the pixels are darker than. */ bright: number } {
  let lum = 0, hi = 0, lo = 0, px = 0; const count = new Uint32Array(256);
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i]) continue;
    const y = (0.2126 * rgba[4 * i] + 0.7152 * rgba[4 * i + 1] + 0.0722 * rgba[4 * i + 2]) / 255;
    px++; lum += y; count[Math.min(255, Math.round(y * 255))]++; if (y >= 0.98) hi++; if (y <= 0.02) lo++;
  }
  const e = Math.max(1, px); let k = 255, over = 0; while (k > 0 && (over += count[k]) < 0.1 * px) k--;
  return { meanLuminance: r4(lum / e), clippedHigh: r4(hi / e), clippedLow: r4(lo / e), pixels: px, bright: r4(k / 255) };
}

/** Share of the body's projected bounding-box rectangle that lies inside the frame (approximate). */
function inFrame(b: Body, camera: THREE.Camera): number {
  if (!b.finite) return 0;
  const pts: THREE.Vector3[] = [];
  for (const x of [b.box.min.x, b.box.max.x]) for (const y of [b.box.min.y, b.box.max.y]) for (const z of [b.box.min.z, b.box.max.z]) {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    if (v.z < 0) pts.push(new THREE.Vector3(x, y, z).project(camera));
  }
  if (!pts.length) return 0;
  const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x)), minY = Math.min(...pts.map(p => p.y)), maxY = Math.max(...pts.map(p => p.y));
  const area = Math.max(1e-9, (maxX - minX) * (maxY - minY));
  const ix = Math.max(0, Math.min(1, maxX) - Math.max(-1, minX)), iy = Math.max(0, Math.min(1, maxY) - Math.max(-1, minY));
  return Math.min(1, (ix * iy) / area) * (pts.length / 8);
}

export function measure(arm: Arm, passes: Passes, idOf: Map<THREE.Object3D, number>, byId: Map<number, { mesh: THREE.Object3D; instance: number }>, cameras: string[]): { facts: Facts; bodies: Body[] } {
  const all = bodies([...idOf.keys()] as THREE.Mesh[]);
  markBackdrops(all, arm, resolveNamed(arm, arm.backdrops));
  const solid = all.filter(b => !b.backdrop);
  // A deck chair on a beach that falls away to the sea stood at height 0, a forearm over the sand, and was said to stand on the ground. Where land lies under everything, it is what bears.
  const lands = solid.filter(b => b.finite && provenance((b.mesh as THREE.Mesh).geometry)?.op === 'terrain'), over = (b: Body): boolean => { const c = b.box.getCenter(new THREE.Vector3()); return lands.some(l => c.x > l.box.min.x && c.x < l.box.max.x && c.z > l.box.min.z && c.z < l.box.max.z); }, rest = solid.filter(b => b.finite && !lands.includes(b) && !SCATTER.has(b.mesh) && !GROWN.has(b.mesh) && !HORIZON.has(b.mesh));
  arm.landed = lands.length > 0 && rest.length > 0 && rest.every(over);
  const ground = groundBodies(solid, arm);
  const groundMeshes = new Set<THREE.Object3D>([...ground].map(b => b.mesh));
  const marked = resolveNamed(arm, arm.assemblies.keys());
  for (const b of solid) if (b.instance < 0) { const { root, unwrapped } = assemblyRoot(b.mesh, groundMeshes, marked); b.assembly = root === b.mesh ? b.mesh.name : root.name; b.unwrapped = unwrapped; const t = arm.together.get(b.mesh); if (t && b.assembly === b.mesh.name) b.assembly = t; }
  const pairs = new Map<string, number>();
  const { contacts, penetrations } = pairFacts(solid, pairs, arm);
  const touching = new Map<string, Set<string>>();
  for (const p of [...contacts, ...penetrations]) { if (!touching.has(p.a)) touching.set(p.a, new Set()); if (!touching.has(p.b)) touching.set(p.b, new Set()); touching.get(p.a)!.add(p.b); touching.get(p.b)!.add(p.a); }
  const objects = objectFacts(all, arm, pairs, touching, ground);
  const views = cameras.map(n => viewFacts(n, arm.cameras.get(n)!.camera, arm, passes, idOf, byId, all));
  return { facts: { objects, contacts, penetrations, views, stage: { ground: arm.onStage, bounds: arm.stageOptions.bounds }, spans: planSpans(solid) }, bodies: all };
}

/** The smallest rectangle in plan around each object and each assembly, from the corners of its
 * meshes' own boxes: a car turned 30 degrees still measures its own length. */
function planSpans(solid: Body[]): Record<string, V3> {
  const points = new Map<string, THREE.Vector3[]>();
  const im = new THREE.Matrix4(), m = new THREE.Matrix4();
  for (const b of solid) {
    const g = (b.mesh as THREE.Mesh).geometry; if (!g) continue;
    if (!g.boundingBox) g.computeBoundingBox();
    const box = g.boundingBox!; if (box.isEmpty()) continue;
    m.copy(b.mesh.matrixWorld);
    if (b.instance >= 0) { (b.mesh as THREE.InstancedMesh).getMatrixAt(b.instance, im); m.multiply(im); }
    const corners: THREE.Vector3[] = [];
    for (let k = 0; k < 8; k++) corners.push(new THREE.Vector3(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).applyMatrix4(m));
    if (!corners.every(c => Number.isFinite(c.x + c.y + c.z))) continue;
    for (const key of new Set([b.id, b.assembly])) { let list = points.get(key); if (!list) points.set(key, (list = [])); list.push(...corners); }
  }
  const out: Record<string, V3> = {};
  for (const [key, pts] of points) {
    let minY = Infinity, maxY = -Infinity; for (const p of pts) { minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
    let best: [number, number] = [Infinity, Infinity], area = Infinity;
    for (let d = 0; d < 90; d++) {
      const c = Math.cos((d * Math.PI) / 180), s = Math.sin((d * Math.PI) / 180);
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const p of pts) { const u = p.x * c + p.z * s, v = p.z * c - p.x * s; a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
      const w = a1 - a0, h = b1 - b0;
      if (w * h < area - 1e-12) { area = w * h; best = [Math.max(w, h), Math.min(w, h)]; }
    }
    out[key] = [r4(best[0]), r4(best[1]), r4(maxY - minY)];
  }
  return out;
}
export type { OrbitRange };
