// The finishing pass: weld, normals, UVs, tangents, levels of detail, in
// that order. part() runs it on geometry made by geo.* and on nothing else, so shapes.* and raw
// three.js geometry reach the scene exactly as before.
import * as THREE from 'three';
import { mergeVertices, toCreasedNormals, computeMikkTSpaceTangents } from 'three/addons/utils/BufferGeometryUtils.js';
import { unwrapUVs } from 'three/addons/utils/unwrapUVs.js';
import * as MikkTSpace from 'three/addons/libs/mikktspace.module.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { fail, num, oneOf, options, geometry, extent, triangles, provenance, restamp, type Provenance } from './check.ts';
import { weld, weldTolerance, shade, build, bare, type Soup, type Shading } from './mesh.ts';
import { shadingOf } from './deform.ts';
import { VIEW } from './auto.ts';

export interface FinishOptions {
  normals?: 'auto' | Shading; creaseAngle?: number;
  uv?: 'auto' | 'box' | 'cylinder' | 'planar' | 'atlas' | false;
  /** 'auto' is decided by part(): tangents are made when the material has a normal map or anisotropy. */
  tangents?: 'auto' | boolean;
  /** 'auto' makes levels for a part of more than 5,000 triangles; true always; false never. */
  lod?: 'auto' | boolean;
}
export interface Level { geometry: THREE.BufferGeometry; triangles: number; share: number; error: number; distance: number }
/** An unwrap is tried only up to this many triangles (it solves a system per chart); beyond it the part gets box projection and a note. */
const ATLAS_MAX = 20_000;
const LOD_FROM = 5000, LOD_SHARES = [0.5, 0.25, 0.1];
const LEVELS = new WeakMap<THREE.BufferGeometry, Level[]>(), DONE = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry>>();
let simplifierReady = false;
/** The simplifier is WebAssembly and starts asynchronously; the page waits for it before a program runs. */
export async function initFinish(): Promise<void> { if (MeshoptSimplifier.supported) { await MeshoptSimplifier.ready; simplifierReady = true; } }
/** The levels of detail the finishing pass made for a geometry, nearest first (level 0 is the geometry itself). */
export const levelsOf = (g: THREE.BufferGeometry): Level[] => LEVELS.get(g) ?? [];

/** Fewer triangles within `error` metres of the surface, or null if the simplifier is not loaded.
 * Used on level-set meshes, which come out with far more triangles than their shape needs. */
export function simplifyWithin(positions: Float32Array, index: Uint32Array, error: number): { positions: Float32Array; index: Uint32Array } | null {
  if (!simplifierReady) return null;
  const [simplified] = MeshoptSimplifier.simplify(index, positions, 3, 0, error, ['ErrorAbsolute', 'Prune']);
  if (simplified.length < 12) return null;
  const [remap, unique] = MeshoptSimplifier.compactMesh(simplified), P = new Float32Array(unique * 3);
  for (let i = 0; i < remap.length; i++) { const to = remap[i]; if (to !== 0xffffffff) { P[3 * to] = positions[3 * i]; P[3 * to + 1] = positions[3 * i + 1]; P[3 * to + 2] = positions[3 * i + 2]; } }
  return { positions: P, index: simplified };
}

// ---------- UVs ----------
const faceNormal = (s: Soup, t: number, out: THREE.Vector3) => {
  const P = s.P, a = s.tri[3 * t] * 3, b = s.tri[3 * t + 1] * 3, c = s.tri[3 * t + 2] * 3;
  return out.set((P[b + 1] - P[a + 1]) * (P[c + 2] - P[a + 2]) - (P[b + 2] - P[a + 2]) * (P[c + 1] - P[a + 1]), (P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]), (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a])).normalize();
};
/** Each face is projected along the axis its normal is closest to; every face shares one scale, so texels are the same size all over. */
function boxUV(s: Soup, box: THREE.Box3, only?: 0 | 1 | 2): Float32Array {
  const uv = new Float32Array(s.tri.length * 2), n = new THREE.Vector3(), sz = box.getSize(new THREE.Vector3()), scale = 1 / (Math.max(sz.x, sz.y, sz.z) || 1), m = box.min;
  for (let t = 0; t < s.tri.length / 3; t++) {
    faceNormal(s, t, n);
    const ax = only ?? (Math.abs(n.x) >= Math.abs(n.y) && Math.abs(n.x) >= Math.abs(n.z) ? 0 : Math.abs(n.y) >= Math.abs(n.z) ? 1 : 2);
    for (let k = 0; k < 3; k++) {
      const p = s.tri[3 * t + k] * 3, x = (s.P[p] - m.x) * scale, y = (s.P[p + 1] - m.y) * scale, z = (s.P[p + 2] - m.z) * scale, c = 2 * (3 * t + k);
      if (ax === 0) { uv[c] = z; uv[c + 1] = y; } else if (ax === 1) { uv[c] = x; uv[c + 1] = z; } else { uv[c] = x; uv[c + 1] = y; }
    }
  }
  return uv;
}
/** Round the +Y axis with the seam at the back (-Z); faces that look along the axis (caps) are laid flat. */
function cylinderUV(s: Soup, box: THREE.Box3): Float32Array {
  const uv = new Float32Array(s.tri.length * 2), n = new THREE.Vector3(), c0 = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()), h = sz.y || 1, R = Math.max(sz.x, sz.z) || 1;
  const u = (p: number) => (Math.atan2(s.P[p] - c0.x, s.P[p + 2] - c0.z) + Math.PI) / (2 * Math.PI);
  for (let t = 0; t < s.tri.length / 3; t++) {
    const a = s.tri[3 * t] * 3, b = s.tri[3 * t + 1] * 3, c = s.tri[3 * t + 2] * 3, cap = Math.abs(faceNormal(s, t, n).y) > 0.7;
    // A face across the seam: bring its corners to the side of the seam the face's middle is on.
    const mid = (Math.atan2((s.P[a] + s.P[b] + s.P[c]) / 3 - c0.x, (s.P[a + 2] + s.P[b + 2] + s.P[c + 2]) / 3 - c0.z) + Math.PI) / (2 * Math.PI);
    for (let k = 0; k < 3; k++) {
      const p = s.tri[3 * t + k] * 3, o = 2 * (3 * t + k);
      if (cap) { uv[o] = 0.5 + (s.P[p] - c0.x) / R; uv[o + 1] = 0.5 + (s.P[p + 2] - c0.z) / R; continue; }
      let v = u(p); if (v - mid > 0.5) v -= 1; else if (mid - v > 0.5) v += 1;
      uv[o] = Math.min(1, Math.max(0, v)); uv[o + 1] = Math.min(1, Math.max(0, (s.P[p + 1] - box.min.y) / h));
    }
  }
  return uv;
}

// ---------- levels of detail ----------
/** Levels at about 50, 25 and 10 per cent of the triangles, by the meshoptimizer simplifier that
 * three bundles. Normals weigh 0.5 and UVs 1 in the error. The spec also names an ErrorClamped
 * flag, which this build of the simplifier does not have; Prune (drop loose slivers) is used. Each
 * level switches in where its geometric error is under a pixel in a 40 degree, 1024 px view. */
function makeLevels(g: THREE.BufferGeometry, notes: string[]): Level[] {
  if (!simplifierReady) { notes.push('levels of detail were not made: the simplifier is not loaded'); return []; }
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined, n = pos.count, total = g.index!.count;
  const P = new Float32Array(n * 3), stride = 3 + (uv ? 2 : 0), A = new Float32Array(n * stride);
  for (let i = 0; i < n; i++) { P[3 * i] = pos.getX(i); P[3 * i + 1] = pos.getY(i); P[3 * i + 2] = pos.getZ(i); A[stride * i] = nor.getX(i); A[stride * i + 1] = nor.getY(i); A[stride * i + 2] = nor.getZ(i); if (uv) { A[stride * i + 3] = uv.getX(i); A[stride * i + 4] = uv.getY(i); } }
  const index = Uint32Array.from(g.index!.array), scale = MeshoptSimplifier.getScale(P, 3), pixel = 2 * Math.tan(THREE.MathUtils.degToRad(VIEW.fovy) / 2) / VIEW.height;
  const out: Level[] = []; let last = 0;
  for (const share of LOD_SHARES) {
    const target = Math.max(3, Math.floor((total * share) / 3) * 3);
    const [simplified, relative] = MeshoptSimplifier.simplifyWithAttributes(index, P, 3, A, stride, uv ? [0.5, 0.5, 0.5, 1, 1] : [0.5, 0.5, 0.5], null, target, 1, ['Prune']);
    if (simplified.length < 3) break;
    const [remap, unique] = MeshoptSimplifier.compactMesh(simplified), lg = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const src = g.getAttribute(name) as THREE.BufferAttribute | undefined; if (!src) continue;
      const dst = new Float32Array(unique * src.itemSize);
      for (let i = 0; i < remap.length; i++) { const to = remap[i]; if (to !== 0xffffffff) for (let k = 0; k < src.itemSize; k++) dst[to * src.itemSize + k] = src.getComponent(i, k); }
      lg.setAttribute(name, new THREE.BufferAttribute(dst, src.itemSize));
    }
    lg.setIndex(new THREE.BufferAttribute(unique > 65535 ? simplified : new Uint16Array(simplified), 1)); lg.computeBoundingBox(); lg.computeBoundingSphere();
    // Further away than the level before it, even when the simplifier reports no error at all.
    const error = relative * scale, distance = Math.max(error / pixel, last * 1.5, scale * 2); last = distance;
    out.push({ geometry: lg, triangles: simplified.length / 3, share: simplified.length / total, error, distance });
  }
  return out;
}

export function finisher() {
  /** Weld, normals, UVs, tangents and levels of detail. Returns a new geometry; the one given is not changed. */
  const finish = (g: THREE.BufferGeometry, opts?: FinishOptions): THREE.BufferGeometry => {
    geometry('geo.finish', 'the shape', g);
    const o = options<FinishOptions>('geo.finish', opts, ['normals', 'creaseAngle', 'uv', 'tangents', 'lod']);
    const normals = oneOf('geo.finish', 'normals', o.normals ?? 'auto', ['auto', 'creased', 'smooth', 'weighted'] as const);
    const uvMode = o.uv === false ? false : oneOf('geo.finish', 'uv', o.uv ?? 'auto', ['auto', 'box', 'cylinder', 'planar', 'atlas'] as const);
    const tangents = o.tangents === undefined || o.tangents === 'auto' ? false : typeof o.tangents === 'boolean' ? o.tangents : fail(`geo.finish: tangents must be 'auto', true or false`);
    const lod = o.lod === undefined || o.lod === 'auto' ? 'auto' : typeof o.lod === 'boolean' ? o.lod : fail(`geo.finish: lod must be 'auto', true or false`);
    const prov = provenance(g), args = prov?.args ?? {}, bevelled = !!prov && ((prov.op === 'box' && (args.radius as number) > 0) || (prov.op === 'cylinder' && (args.edge as number) > 0) || (prov.op === 'extrude' && (args.bevel as number) > 0));
    // A bevel of one or two segments turns 45 degrees a step: creasing it at 30 would facet it, so a
    // bevelled primitive is creased at 50 unless the program says otherwise.
    const crease = o.creaseAngle === undefined ? (bevelled ? 50 : 30) : num('geo.finish', 'creaseAngle', o.creaseAngle, 0, 180, 'degrees');
    const key = JSON.stringify([normals, crease, uvMode, tangents, lod]), cached = DONE.get(g)?.get(key); if (cached) return cached;

    const notes: string[] = [], e = extent(g), s = weld(g, weldTolerance(g));
    if (!s.tri.length) fail('geo.finish: the shape has no triangles left after welding');
    // 1 and 2. Weld, then normals.
    const mode: Shading = normals === 'auto' ? shadingOf(g) : normals;
    const N = mode === 'creased' ? Float32Array.from((toCreasedNormals(bare(s), THREE.MathUtils.degToRad(crease)).getAttribute('normal') as THREE.BufferAttribute).array) : shade(s, mode, crease);
    // 3. UVs: analytic where that is exact, else an unwrapped atlas.
    let uv: string = uvMode === false ? 'kept' : uvMode;
    if (uvMode === 'auto') uv = prov?.op === 'box' ? 'box' : prov?.op === 'cylinder' || prov?.op === 'lathe' ? 'cylinder' : e.min <= 1e-6 ? 'planar' : 'atlas';
    if (uv === 'atlas' && s.tri.length / 3 > ATLAS_MAX) { notes.push(`UVs are a box projection: an unwrap is made only up to ${ATLAS_MAX} triangles and this has ${s.tri.length / 3}`); uv = 'box'; }
    let out: THREE.BufferGeometry, atlas: Record<string, number> | undefined;
    if (uv === 'atlas') {
      const mesh = new THREE.Mesh(build(s, N));
      let r = unwrapUVs(mesh, { attribute: 'uv', mode: 'normal', resolution: 1024, padding: 4 });
      if (!r) r = unwrapUVs(mesh, { attribute: 'uv', mode: 'normal', resolution: 2048, padding: 4 });
      if (r) { out = mesh.geometry; atlas = { resolution: r.resolution, charts: r.charts.length, excludedFaces: r.warnings.excludedFaces, tinyFaces: r.warnings.tinyFaces, singleTriangleCharts: r.warnings.singleTriangleCharts }; }
      else { notes.push('UVs are a box projection: the unwrapped charts did not fit an atlas of 2048 px'); uv = 'box'; out = build(s, N, boxUV(s, e.box)); }
    } else if (uv === 'kept') {
      const have = g.getAttribute('uv') as THREE.BufferAttribute | undefined, kept = have ? new Float32Array(s.tri.length * 2) : null;
      if (have && kept) for (let c = 0; c < s.src.length; c++) { kept[2 * c] = have.getX(s.src[c]); kept[2 * c + 1] = have.getY(s.src[c]); }
      out = build(s, N, kept);
    } else {
      const sz = e.size, thin = sz.x <= sz.y && sz.x <= sz.z ? 0 : sz.y <= sz.z ? 1 : 2;
      out = build(s, N, uv === 'cylinder' ? cylinderUV(s, e.box) : boxUV(s, e.box, uv === 'planar' ? thin : undefined));
    }
    out.computeBoundingBox(); out.computeBoundingSphere();
    // 4. Tangents (MikkTSpace wants unindexed triangles; the result is indexed again).
    const hasUV = !!out.getAttribute('uv');
    if (tangents && !hasUV) notes.push('tangents were not made: the part has no UVs');
    if (tangents && hasUV) { const t = mergeVertices(computeMikkTSpaceTangents(out, MikkTSpace), 1e-6); t.computeBoundingBox(); t.computeBoundingSphere(); out = t; }
    // 5. Levels of detail.
    const levels = lod === true || (lod === 'auto' && triangles(out) > LOD_FROM) ? makeLevels(out, notes) : [];
    if (levels.length) LEVELS.set(out, levels);
    const finished: Provenance['finished'] = { normals: mode, uv, tangents: tangents && hasUV, lod: levels.map(l => ({ triangles: l.triangles, error: +l.error.toPrecision(3), distance: +l.distance.toPrecision(3) })), notes, ...(atlas ? { atlas } : {}) };
    restamp(out, { ...(prov ?? { op: 'raw', args: {}, seed: 0 }), finished });
    if (!DONE.has(g)) DONE.set(g, new Map()); DONE.get(g)!.set(key, out);
    return out;
  };
  return { finish, lods: (g: THREE.BufferGeometry) => levelsOf(geometry('geo.lods', 'the shape', g)).map(l => ({ ...l })) };
}

/** The object part() adds when a part has levels of detail: a THREE.LOD whose first level is the
 * part's own mesh. The other levels have no transform or material of their own; they follow the
 * part's mesh, so moving, attaching or re-skinning the part moves and re-skins every level. */
export class PartLOD extends THREE.LOD {
  constructor(mesh: THREE.Mesh, levels: Level[]) {
    super();
    this.addLevel(mesh, 0);
    // A lower level stands where the part stands and stays hidden until a render chooses it. Left visible at the origin
    // (as they were), the levels counted as part of whatever a shot framed before the first render: the camera was
    // solved for a subject that was not there, and the frame check could not pass (a real run lost nine revisions, 2026-12-20).
    for (const l of levels) { const m = new THREE.Mesh(l.geometry, mesh.material); m.name = ''; m.visible = false; m.position.copy(mesh.position); m.quaternion.copy(mesh.quaternion); m.scale.copy(mesh.scale); this.addLevel(m, l.distance); }
    this.userData.armatureLodOf = mesh;
  }
  /** The lower levels stand where the part stands, whenever positions are read: a solver may have moved the part since the
   * last render, and a box taken from this object would otherwise hold the part's old place too. */
  override updateMatrixWorld(force?: boolean): void {
    const first = this.levels[0]?.object;
    if (first) for (let i = 1; i < this.levels.length; i++) { const o = this.levels[i].object; o.position.copy(first.position); o.quaternion.copy(first.quaternion); o.scale.copy(first.scale); }
    super.updateMatrixWorld(force);
  }
  override update(camera: THREE.Camera): void {
    const lv = this.levels, first = lv[0]?.object as THREE.Mesh | undefined; if (!first || lv.length < 2) return;
    const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), d = eye.distanceTo(first.getWorldPosition(new THREE.Vector3())) / ((camera as THREE.PerspectiveCamera).zoom || 1);
    let show = 0; for (let i = 1; i < lv.length; i++) if (d >= lv[i].distance) show = i;
    for (let i = 0; i < lv.length; i++) {
      const o = lv[i].object as THREE.Mesh; o.visible = i === show;
      if (i > 0) { o.position.copy(first.position); o.quaternion.copy(first.quaternion); o.scale.copy(first.scale); o.material = first.material; o.castShadow = first.castShadow; o.receiveShadow = first.receiveShadow; }
    }
  }
}
