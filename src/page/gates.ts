// Page-side gates. Each failure says what, which ids, how
// much, and a direction that fixes it. Declared exceptions (arm.allow.*, arm.decal) are
// honoured; `runs` and `hygiene` are checked on the host. Tolerances are first guesses, corrected where a scene showed them wrong.
import * as THREE from 'three';
import { batchStatic, unbatch } from './batch.ts';
import { MeshBVH } from 'three-mesh-bvh';
import { COUNTRY, GROWN, SOFT, wholeOf } from './marks.ts';
import type { Arm, OrbitRange } from './arm.ts';
import { PROFILES } from './arm.ts';
import type { Passes } from './passes.ts';
import { type Body, type Facts, type Unwrapped, beside, CONTACT, normaliseId, measure, offLevel, isLand } from './sense.ts';
import type { MotionSystem } from './motion.ts';
import { supportedGate, connectedGate, strides } from './support.ts';
import { liveRelations } from './solve.ts';
import { type Advice, frameFor, frameNote, lowestFirst, restack, restackNote, riderNote, riders } from './frames.ts';
import { checkClaims, type ClaimResult } from './claims.ts';
import { motionGate } from './motiongate.ts';

export interface GateResult { gate: string; ok: boolean; message?: string; ids?: string[]; details?: unknown; /** It does not hold, and is only told: the scene was modelled freely. */ noted?: string }
import { runMeasures } from './quality/index.ts';
import { MAX_VERTICES, TIER_LIMITS, type TierLimits } from '../shared/tiers.ts';
import type { Measure } from '../shared/quality.ts';
interface Ctx { arm: Arm; passes: Passes; idOf: Map<THREE.Object3D, number>; byId: Map<number, { mesh: THREE.Object3D; instance: number }>; facts: Facts; bodies: Body[]; /** Whether enough time has gone into measuring: what is only told is then left out. */ late?: () => boolean; /** Every move the checks advise. */ advice?: Advice[] }

const mm = (x: number) => (x < 0.01 ? `${(x * 1000).toFixed(1)} mm` : `${x.toFixed(3)} m`);
/** Small lengths to two significant figures, so a 0.004 mm gap does not print as 0.0 mm. */
const fine = (x: number) => (x < 0.01 ? `${+(x * 1000).toPrecision(2)} mm` : mm(x));
const fail = (gate: string, items: { msg: string; ids: string[] }[], details?: unknown): GateResult =>
  items.length ? { gate, ok: false, message: items.slice(0, 4).map(i => i.msg).join(' | ') + (items.length > 4 ? ` | +${items.length - 4} more` : ''), ids: [...new Set(items.flatMap(i => i.ids))], details } : { gate, ok: true, details };

/** Ids given to arm.allow.* are normalised the way object names are; unknown ones are noted. */
export function exceptions(arm: Arm, known: Set<string>, notes: string[]) {
  const ex = arm.resolvedExceptions().map(e => ({ ...e, ids: e.ids.map(normaliseId) }));
  // The name of an InstancedMesh stands for every copy in it.
  const crowd = (id: string) => id.replace(/#\d+$/, ''); for (const id of [...known]) known.add(crowd(id));
  for (const e of ex) for (const id of e.ids) if (!known.has(id)) notes.push(`arm.allow for ${e.gate}: no object or group named "${id}"; ids are the names in the OBJECTS table.`);
  return (gate: string, ...ids: string[][]) => ex.some(e => e.gate === gate && ids.every(alts => alts.some(id => e.ids.includes(id) || e.ids.includes(crowd(id)))) && (ids.length < 2 || e.ids.length >= 2));
}

// ---------- finite ----------
function finiteGate({ idOf, facts, bodies }: Ctx, allowed: ReturnType<typeof exceptions>): GateResult {
  const items: { msg: string; ids: string[] }[] = [];
  for (const o of facts.objects) {
    if (!o.finite) { items.push({ msg: `${o.id}: non-finite transform or geometry. Replace NaN or Infinity in its position, rotation, scale or vertices.`, ids: [o.id] }); continue; }
    const zero = o.scale.map((v, i) => (Math.abs(v) < 1e-9 ? 'XYZ'[i] : '')).join('');
    if (zero) items.push({ msg: `${o.id}: zero scale on ${zero}. Give it a non-zero scale.`, ids: [o.id] });
  }
  for (const b of bodies) if (b.finite && b.matrix.determinant() < 0 && !allowed('finite', [b.id, b.assembly])) items.push({ msg: `${b.id}: negative scale mirrors it. Use positive scale, or declare arm.allow.mirror(${b.id}, reason).`, ids: [b.id] });
  const measured = new Set(bodies.map(b => b.mesh));
  for (const m of idOf.keys()) if (!measured.has(m as THREE.Mesh) && m.visible) items.push({ msg: `${m.name}: empty geometry (fewer than 3 vertices). Give it geometry or remove it.`, ids: [m.name] });
  return fail('finite', items);
}

// ---------- frame ----------
function frameGate({ facts, arm }: Ctx): GateResult {
  const items: { msg: string; ids: string[] }[] = [];
  // Declared shots and exposure must hold as the scene stands.
  const kit = arm.usedKit(); if (kit) items.push(...kit.levelThreeProblems());
  // The ground does not count as the subject: a floor can fill the frame with nothing on it in view.
  const ground = new Set(facts.objects.filter(o => o.support === 'ground' || o.support === 'backdrop').map(o => o.id)); let country = false; arm.scene.traverse(o => { if (COUNTRY.has(o)) country = true; });
  if (country && facts.objects.every(o => ground.has(o.id))) ground.clear();   // a picture of a described land, with nothing put on it
  for (const v of facts.views) {
    const share = v.objects.filter(o => !ground.has(o.id)).reduce((s, o) => s + o.frameShare, 0);
    const missing = v.objects.filter(o => !ground.has(o.id) && o.inFrame < 0.5).map(o => o.id);
    if (share < 0.005) items.push({ msg: `camera "${v.camera}": objects other than the ground fill ${(share * 100).toFixed(1)}% of the frame${missing.length ? ` (${missing.slice(0, 4).join(', ')} ${missing.length > 1 ? 'are' : 'is'} mostly or wholly out of frame)` : ''}. Point it at the subject or move it closer.`, ids: missing.slice(0, 4) });
    else if (v.exposure.meanLuminance < 0.03) items.push({ msg: `camera "${v.camera}": the subject is nearly black (mean luminance ${v.exposure.meanLuminance.toFixed(2)}). Add or strengthen lights.`, ids: [] });
    else if (v.exposure.meanLuminance > 0.97) items.push({ msg: `camera "${v.camera}": the subject is nearly white (mean luminance ${v.exposure.meanLuminance.toFixed(2)}). Reduce light or exposure.`, ids: [] });
  }
  return fail('frame', items);
}

const hasWater = (scene: THREE.Scene): boolean => { let w = false; scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (!Array.isArray(m) && m?.userData?.armatureSurface?.kind === 'water') w = true; }); return w; };
/** The whole that a part belongs to. */
const topOf = (o: THREE.Object3D, scene: THREE.Object3D): THREE.Object3D => { let q = o; while (q.parent && q.parent !== scene) q = q.parent; return q; };
// ---------- no-overlap ----------
const UNWRAPPED_BECAUSE: Record<Unwrapped['why'], string> = { ground: 'it holds the ground', wrapper: 'it only wraps another group', only: 'it holds the whole scene' };

function overlapGate({ arm, facts, bodies, advice }: Ctx, allowed: ReturnType<typeof exceptions>): GateResult {
  const byId = new Map(facts.objects.map(o => [o.id, o]));
  const decalPair = (a: string, b: string) => [...arm.decals].some(d => { const on = d.userData.armatureDecalOn as THREE.Object3D; return (d.name === a && on?.name === b) || (d.name === b && on?.name === a); });
  const items: { msg: string; ids: string[]; y?: number }[] = [];
  const frame = (id: string) => frameFor(arm.scene, id, bodies.filter(b => b.id === id).map(b => b.mesh));
  for (const p of facts.penetrations) {
    const a = byId.get(p.a)!, b = byId.get(p.b)!;
    if (a.assembly === b.assembly) continue;                         // parts of one assembly
    if (allowed('no-overlap', [a.id, a.assembly], [b.id, b.assembly]) || decalPair(a.id, b.id)) continue;
    const tol = Math.max(0.002, 0.005 * Math.min(Math.max(...a.size), Math.max(...b.size)));
    if (p.depth! <= tol) continue;
    if (p.depth! < 0.3 && [p.a, p.b].some(id => { const o = arm.scene.getObjectByName(id); return !!o && SOFT.has(o); })) continue;   // fur lies against what it touches
    const opposite = p.direction!.replace(/^[+-]/, s => (s === '+' ? '-' : '+'));
    const groupHint = a.assembly !== a.id && b.assembly === b.id ? ` If ${b.id} is part of ${a.assembly}, add it to that group (parts of one group may overlap).` : b.assembly !== b.id && a.assembly === a.id ? ` If ${a.id} is part of ${b.assembly}, add it to that group (parts of one group may overlap).` : '';
    const by = (direction: string) => new THREE.Vector3().setComponent('XYZ'.indexOf(direction[1]), direction[0] === '+' ? p.depth! : -p.depth!);
    const msg = `${a.id} x ${b.id}: ${mm(p.depth!)} deep. Move ${a.id} ${p.direction}${frameNote(frame(a.id), by(p.direction!))} or ${b.id} ${opposite}${frameNote(frame(b.id), by(opposite))} by ${mm(p.depth!)}, or declare arm.allow.overlap(${a.id}, ${b.id}, reason).${groupHint}`;
    items.push({ msg, ids: [a.id, b.id], y: Math.min(a.min[1], b.min[1]) });
    // Where one is to be lifted out of the other, it is the one that stands on it.
    if (p.direction![1] === 'Y') { const [up, down] = p.direction === '+Y' ? [a, b] : [b, a]; advice?.push({ key: up.assembly, id: up.id, gate: 'no-overlap', move: by('+Y'), on: down.assembly, msg }); }
  }
  return fail('no-overlap', lowestFirst(items));
}

// ---------- in-bounds ----------
function boundsGate({ arm, facts, bodies, advice }: Ctx, allowed: ReturnType<typeof exceptions>): GateResult {
  const items: { msg: string; ids: string[]; y?: number }[] = [];
  const hasGround = facts.objects.some(o => o.support === 'ground');
  for (const o of facts.objects) {
    if (!o.finite || o.support === 'ground' || o.support === 'backdrop' || allowed('in-bounds', [o.id, o.assembly])) continue;
    const say = (axis: number, by: number, what: string, rest: string) => {
      const move = new THREE.Vector3().setComponent(axis, by), msg = `${o.id}: ${what}. Move it ${by > 0 ? '+' : '-'}${'XYZ'[axis]} ${mm(Math.abs(by))}${frameNote(frameFor(arm.scene, o.id, bodies.filter(b => b.id === o.id).map(b => b.mesh)), move)}${rest}`;
      items.push({ msg, ids: [o.id], y: o.min[1] });
      advice?.push({ key: o.assembly, id: o.id, gate: 'in-bounds', move, msg });
    };
    if (facts.stage.ground && !hasGround && o.min[1] < -CONTACT) say(1, -o.min[1], `sinks ${mm(-o.min[1])} below the ground (y = 0)`, '.');
    const B = facts.stage.bounds;
    if (B) {
      const lo = [-B[0] / 2, 0, -B[2] / 2], hi = [B[0] / 2, B[1], B[2] / 2];
      for (let k = 0; k < 3; k++) {
        const allow = `, or declare arm.allow.outside(${o.id}, reason).`;
        if (o.max[k] > hi[k] + CONTACT) say(k, hi[k] - o.max[k], `${mm(o.max[k] - hi[k])} beyond the stage on +${'XYZ'[k]}`, allow);
        if (k !== 1 && o.min[k] < lo[k] - CONTACT) say(k, lo[k] - o.min[k], `${mm(lo[k] - o.min[k])} beyond the stage on -${'XYZ'[k]}`, allow);
      }
    }
  }
  return fail('in-bounds', lowestFirst(items));
}

// ---------- depth-conflict ----------
interface Candidate { a: string; b: string; centroid: THREE.Vector3; normal: THREE.Vector3; gap: number; area: number; samples: THREE.Vector3[] }
const depthStep = (cam: THREE.Camera, z: number) => { const c = cam as THREE.PerspectiveCamera; return c.isPerspectiveCamera ? ((c.far - c.near) * z * z) / (c.far * c.near * 2 ** 24) : (c.far - c.near) / 2 ** 24; };

function triangles(b: Body): { v: THREE.Vector3[]; n: THREE.Vector3; box: THREE.Box3 }[] {
  const p = b.geometry.attributes.position, idx = b.geometry.index, n = idx ? idx.count : p.count, out = [];
  for (let i = 0; i < n; i += 3) {
    const v = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(p, idx ? idx.getX(i + k) : i + k).applyMatrix4(b.matrix));
    const nrm = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0]));
    if (nrm.lengthSq() < 1e-20) continue;
    if (b.matrix.determinant() < 0) nrm.negate(); // mirrored: winding is reversed
    out.push({ v, n: nrm.normalize(), box: new THREE.Box3().setFromPoints(v) });
  }
  return out;
}
/** Area of triangle B projected onto triangle A's plane and clipped to A, with the clipped
 * polygon's corners (on A's plane). */
function overlapArea(A: THREE.Vector3[], n: THREE.Vector3, B: THREE.Vector3[]): { area: number; corners: THREE.Vector3[] } {
  const u = new THREE.Vector3().subVectors(A[1], A[0]).normalize(), w = new THREE.Vector3().crossVectors(n, u);
  const to2 = (p: THREE.Vector3) => [p.clone().sub(A[0]).dot(u), p.clone().sub(A[0]).dot(w)];
  const orient = (t: number[][]) => ((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) < 0 ? t.reverse() : t);
  const clip = orient(A.map(to2)); let poly = orient(B.map(to2));
  for (let i = 0; i < 3 && poly.length; i++) {
    const P = clip[i], Q = clip[(i + 1) % 3], inp = poly; poly = [];
    const side = (x: number[]) => (Q[0] - P[0]) * (x[1] - P[1]) - (Q[1] - P[1]) * (x[0] - P[0]);
    for (let j = 0; j < inp.length; j++) {
      const a = inp[j], c = inp[(j + 1) % inp.length], sa = side(a), sc = side(c);
      if (sa >= 0) poly.push(a);
      if ((sa >= 0) !== (sc >= 0)) { const t = sa / (sa - sc); poly.push([a[0] + t * (c[0] - a[0]), a[1] + t * (c[1] - a[1])]); }
    }
  }
  let s = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], c = poly[(i + 1) % poly.length]; s += a[0] * c[1] - c[0] * a[1]; }
  return { area: Math.abs(s) / 2, corners: poly.map(p => A[0].clone().addScaledVector(u, p[0]).addScaledVector(w, p[1])) };
}

/** Faces another object lies flat on (a roof on the tops of walls that overlap at a corner) are
 * hidden from every camera. Covered means a third surface within 2 mm in front of the overlap's
 * centre and of each of its corners pulled 20% inwards. */
function covered(k: Candidate, bodies: Body[]): boolean {
  return k.samples.every(p => bodies.some(t => {
    if (t.id === k.a || t.id === k.b || !t.box.clone().expandByScalar(CONTACT).containsPoint(p)) return false;
    const inv = new THREE.Matrix4().copy(t.matrix).invert();
    const o = p.clone().addScaledVector(k.normal, -1e-4).applyMatrix4(inv), end = p.clone().addScaledVector(k.normal, CONTACT).applyMatrix4(inv);
    const dir = end.clone().sub(o), len = dir.length();
    const hit = t.bvh.raycastFirst(new THREE.Ray(o, dir.normalize()), THREE.DoubleSide);
    return !!hit && hit.distance <= len;
  }));
}

/** Cameras across the orbit and zoom range the scene's controls allow (extremes and current). */
export function sampleCameras(camera: THREE.Camera, orbit?: OrbitRange): THREE.Camera[] {
  if (!orbit) return [camera];
  const target = new THREE.Vector3(...(orbit.target ?? [0, 0, 0]));
  const sph = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
  const d2r = THREE.MathUtils.degToRad;
  const dist = [orbit.minDistance ?? sph.radius, orbit.maxDistance ?? sph.radius];
  const polar = [orbit.minPolarAngle !== undefined ? d2r(orbit.minPolarAngle) : sph.phi, orbit.maxPolarAngle !== undefined ? d2r(orbit.maxPolarAngle) : sph.phi];
  const azim = [orbit.minAzimuthAngle !== undefined ? d2r(orbit.minAzimuthAngle) : sph.theta, orbit.maxAzimuthAngle !== undefined ? d2r(orbit.maxAzimuthAngle) : sph.theta];
  const out: THREE.Camera[] = [camera];
  for (const r of dist) for (const phi of polar) for (const theta of azim) {
    const c = camera.clone(); c.position.copy(target).add(new THREE.Vector3().setFromSphericalCoords(r, Math.max(0.01, Math.min(Math.PI - 0.01, phi)), theta));
    c.lookAt(target); c.updateMatrixWorld(); out.push(c);
  }
  return out;
}

export interface Conflict { a: string; b: string; area: number; gap: number; step: number; normal: THREE.Vector3 }
/** Faces that lie in one plane, or so near it that a camera cannot tell which is in front: which two, how near, and which way they face. */
export function conflicts(arm: Arm, bodies: Body[]): { hits: Conflict[]; cams: THREE.Camera[]; candidates: number; covered: number } {
  // A hair has no face to share with anything, and a coat has a hundred thousand of them; what the kit made as one thing is not tried against itself.
  const live = bodies.filter(b => b.finite && !b.backdrop && !SOFT.has(b.mesh)), wholes = new Map(live.map(b => [b, wholeOf(b.mesh)]));
  const cams = [...arm.cameras.values()].flatMap(e => sampleCameras(e.camera, e.orbit));
  // Widest gap any sampled camera could fail to resolve inside a box: 3 depth steps at its farthest point. Taken over the
  // whole scene first, then over the region two objects share: one distant hill used to make every pair of parts on a
  // table be compared at the hill's gap, and an object of forty rounded parts ran past the time limit.
  const gapIn = (box: THREE.Box3) => Math.max(...cams.map(c => { const p = c.position, far = (k: 'x' | 'y' | 'z'): number => Math.max(Math.abs(box.min[k] - p[k]), Math.abs(box.max[k] - p[k])); return 3 * depthStep(c, Math.hypot(far('x'), far('y'), far('z'))); }));
  const sceneBox = new THREE.Box3(); for (const b of live) sceneBox.union(b.box);
  const sceneGap = gapIn(sceneBox);
  const facesOf = new Map<Body, ReturnType<typeof triangles>>(), faces = (b: Body) => { let f = facesOf.get(b); if (!f) facesOf.set(b, f = triangles(b)); return f; };
  const w = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3(), local = new THREE.Box3();
  const decalOk = (a: Body, b: Body) => [a, b].some(x => arm.decals.has(x.mesh) && (Array.isArray(x.mesh.material) ? x.mesh.material[0] : x.mesh.material).polygonOffset);
  // The gap that counts between two is never wider than the wider of their own.
  const candidates: Candidate[] = [], near = beside(live, i => Math.min(sceneGap, gapIn(live[i].box)) + 1e-6, true);
  for (let i = 0; i < live.length; i++) for (const j of near[i]) {
    const a = live[i], b = live[j]; if (wholes.get(a) && wholes.get(a) === wholes.get(b)) continue;
    const grown = (x: Body, y: Body) => GROWN.has(x.mesh) && (GROWN.has(y.mesh) || isLand(y.mesh)); if (grown(a, b) || grown(b, a)) continue;
    const region = a.box.clone().expandByScalar(sceneGap); if (!region.intersectsBox(b.box) || decalOk(a, b)) continue;
    // What two faces share lies on one of the smaller mesh's, so in its box, and no farther than the gap from the other's: and the gap that counts is the one there.
    // Taken again from that place it only gets smaller, and still holds. Land out to the horizon was compared with every feather and hair of a small animal on it
    // at a gap of metres, which took minutes; and with a greenhouse, from a step away from a watering can, at one of four kilometres.
    const [q, t] = a.tris <= b.tris ? [a, b] : [b, a]; let maxGap = Math.min(sceneGap, gapIn(q.box)), apart = false;
    for (let k = 0; k < 14; k++) { region.copy(t.box).expandByScalar(maxGap).intersect(q.box); if (region.isEmpty()) { apart = true; break; } const g = Math.min(maxGap, gapIn(region)), settled = g > maxGap * 0.9; maxGap = g; if (settled) break; }
    if (apart || !a.box.clone().expandByScalar(maxGap).intersectsBox(b.box)) continue;
    const toT = new THREE.Matrix4().copy(t.matrix).invert();
    const bvh: MeshBVH = t.bvh, tMirrored = t.matrix.determinant() < 0;
    for (const tri of faces(q)) {
      if (!tri.box.intersectsBox(region)) continue;
      local.copy(tri.box).expandByScalar(maxGap).applyMatrix4(toT);
      bvh.shapecast({
        intersectsBounds: box => box.intersectsBox(local),
        intersectsTriangle: (tt) => {
          w[0].copy(tt.a).applyMatrix4(t.matrix); w[1].copy(tt.b).applyMatrix4(t.matrix); w[2].copy(tt.c).applyMatrix4(t.matrix);
          n.crossVectors(e1.subVectors(w[1], w[0]), e2.subVectors(w[2], w[0]));
          if (n.lengthSq() < 1e-20) return false; n.normalize(); if (tMirrored) n.negate();
          if (n.dot(tri.n) < 1 - 1e-6) return false;
          const gap = Math.abs(tri.n.dot(e1.subVectors(w[0], tri.v[0])));
          if (gap >= maxGap) return false;
          const { area, corners } = overlapArea(tri.v, tri.n, w);
          if (area > 1e-6) {
            const centroid = corners.reduce((c, p) => c.add(p), new THREE.Vector3()).divideScalar(corners.length);
            candidates.push({ a: q.id, b: t.id, centroid, normal: tri.n, gap, area, samples: [centroid, ...corners.map(p => p.clone().lerp(centroid, 0.2))] });
          }
          return false;
        },
      });
    }
  }
  const exposed = candidates.filter(k => !covered(k, live));
  const hits = new Map<string, Conflict>();
  for (const c of cams) {
    const fwd = c.getWorldDirection(new THREE.Vector3());
    for (const k of exposed) {
      if (k.normal.dot(c.position.clone().sub(k.centroid)) <= 0) continue;
      const z = k.centroid.clone().sub(c.position).dot(fwd); if (z <= 0) continue;
      const step = depthStep(c, z);
      if (k.gap >= 3 * step) continue;
      const key = `${k.a}|${k.b}`, h = hits.get(key);
      if (!h) hits.set(key, { a: k.a, b: k.b, area: k.area, gap: k.gap, step, normal: k.normal.clone() }); else { h.area = Math.max(h.area, k.area); h.step = Math.max(h.step, step); }
    }
  }
  return { hits: [...hits.values()], cams, candidates: candidates.length, covered: candidates.length - exposed.length };
}
function depthConflictGate({ arm, passes, idOf, bodies }: Ctx): GateResult {
  const { hits, cams, candidates, covered } = conflicts(arm, bodies);
  // Pixel backup: winners that change when the draw order is reversed, at each sampled camera.
  const nameOf = new Map<number, string>(); for (const [m, base] of idOf) { const n = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1; for (let i = 0; i < n; i++) nameOf.set(base + i, n > 1 ? `${m.name}#${i}` : m.name); }
  let worstShare = 0, worstCam = -1, worstPair = '';
  // Glass that leaves no depth behind it is in front or behind by where it is, whatever is drawn first: it has nothing to share.
  const clear = [...idOf.keys()].filter(o => { const m = (o as THREE.Mesh).material; return o.visible && (Array.isArray(m) ? m : [m]).every(k => k?.transparent && !k.depthWrite); }); for (const o of clear) o.visible = false;
  try { cams.forEach((c, i) => {
    const f = passes.ids(arm.scene, c, idOf, 256, 256, 'forward'), r = passes.ids(arm.scene, c, idOf, 256, 256, 'reverse');
    // Count flips only where all four neighbours agree in both renders: a tie along a shared
    // edge between adjacent faces is a 1-pixel seam, not an area that z-fights.
    let n = 0; const W = 256;
    for (let k = W; k < f.length - W; k++) { if (f[k] === r[k] || k % W === 0 || k % W === W - 1) continue; if (f[k - 1] === f[k] && f[k + 1] === f[k] && f[k - W] === f[k] && f[k + W] === f[k] && r[k - 1] === r[k] && r[k + 1] === r[k] && r[k - W] === r[k] && r[k + W] === r[k]) n++; }
    if (n / f.length > worstShare) {
      worstShare = n / f.length; worstCam = i;
      const pairs = new Map<string, number>(); for (let k = 0; k < f.length; k++) if (f[k] !== r[k]) { const key = [nameOf.get(f[k]) ?? 'background', nameOf.get(r[k]) ?? 'background'].sort().join(' and '); pairs.set(key, (pairs.get(key) ?? 0) + 1); }
      worstPair = [...pairs.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? '';
    }
  }); } finally { for (const o of clear) o.visible = true; }
  const items = hits.map(h => ({ msg: `${h.a} and ${h.b}: ` + (h.gap < 5e-5 ? `coplanar faces over ${h.area.toFixed(4)} m2 share depth from every camera. ` : `parallel faces ${fine(h.gap)} apart over ${h.area.toFixed(4)} m2, closer than 3 depth steps (${fine(3 * h.step)}) from a camera in the allowed range. `) +
    (3 * h.step > 0.01 ? `The depth buffer is too coarse there: raise the camera near plane, lower its far plane or reduce the maximum zoom distance; or declare a decal with arm.decal(mesh, on).` : `Offset one along its normal by at least ${mm(Math.max(3 * h.step, 0.001))}, merge them, or declare a decal with arm.decal(mesh, on).`), ids: [h.a, h.b] }));
  if (worstShare > 0.0005) { const p = cams[worstCam].position; items.push({ msg: `${worstPair}: ${(worstShare * 100).toFixed(2)}% of pixels change object when the draw order is reversed, seen from (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}) within the allowed camera range. They share depth there.`, ids: worstPair.split(' and ').filter(x => x !== 'background') }); }
  return fail('depth-conflict', items, { cameraSamples: cams.length, candidates, covered, reversedOrderShare: worstShare });
}

// ---------- relations ----------
/** Relations declared with arm.sdk.rel, measured on the live scene as the program left it. An
 * unmet one blocks completion and names what it conflicts with, from the last solve. */
function relationsGate({ arm }: Ctx): GateResult {
  const kit = arm.usedKit();
  if (!kit || (!kit.relations.length && !kit.contract)) return { gate: 'relations', ok: true };
  const live = liveRelations(kit), solved = new Map((kit.lastSolve?.relations ?? []).map(r => [r.text, r]));
  const items = live.filter(r => !r.met).map(r => {
    const was = solved.get(r.text), amount = r.unit === 'm' ? `${r.residual.toFixed(3)} m` : r.unit === 'deg' ? `${r.residual.toFixed(1)} deg` : `${(r.residual * 100).toFixed(0)}% hidden`;
    const why = !kit.lastSolve ? ' Call await solve() after declaring relations.' : !was ? ' It was declared after the last solve(); call await solve() again.' : !was.met ? ` Conflicts with: ${was.conflicts.join('; ')}.` : ' It was met by solve(); something moved afterwards.';
    return { msg: `${r.text}: off by ${amount}.${why}`, ids: [] as string[] };
  });
  // The part contract: every planned part exists, at its planned size, attached as planned.
  const plan = kit.planProblems();
  return fail('relations', [...items, ...plan], { relations: live, ...(kit.contract ? { plan: { parts: kit.contract.parts.length, unmet: plan.length } } : {}) });
}

// ---------- budget ----------
function budgetGate({ arm, passes }: Ctx, notes: string[] = []): GateResult {
  const b = { ...PROFILES['desktop-web'], ...arm.stageOptions.budget };
  // Every limit says where it came from, and a program that replaces the brief's profile is noted.
  const from = arm.budgetFrom === 'profile' ? `the brief's ${arm.profile} profile` : arm.budgetFrom === 'program' ? 'the program\'s arm.stage({ budget })' : 'the default, desktop-web';
  if (arm.budgetFrom === 'program' && arm.profile && PROFILES[arm.profile]) {
    const p = PROFILES[arm.profile], looser = (['triangles', 'drawCalls', 'textureMB'] as const).filter(k => b[k] > p[k]);
    if (looser.length) notes.push(`budget: the program's arm.stage({ budget }) replaces the brief's ${arm.profile} profile and is looser on ${looser.join(', ')}; the gate uses the program's limits`);
  }
  const info = arm.renderer.info; info.autoReset = false; info.reset();
  const cam = arm.cameras.values().next().value!.camera;
  const joined = arm.batch ? batchStatic(arm) : null;
  try { passes.beauty(arm.scene, cam, 256); } finally { if (joined) unbatch(arm, joined); }
  const calls = info.render.calls, triangles = info.render.triangles; info.autoReset = true;
  const textures = new Map<string, number>();
  arm.scene.traverse(o => {
    const mats = (o as THREE.Mesh).material; if (!mats) return;
    for (const m of Array.isArray(mats) ? mats : [mats]) for (const v of Object.values(m)) {
      const t = v as THREE.Texture;
      // Counted by the picture, not the texture object: several textures may show one picture at different sizes (mat.surface).
      const key = t && t.isTexture ? (t.source?.uuid ?? t.uuid) : '';
      if (key && !textures.has(key)) { const img = t.image as { width?: number; height?: number } | undefined; textures.set(key, (img?.width ?? 0) * (img?.height ?? 0) * 4 * (t.generateMipmaps ? 4 / 3 : 1)); }
    }
  });
  const textureMB = [...textures.values()].reduce((s, x) => s + x, 0) / 2 ** 20;
  const items: { msg: string; ids: string[] }[] = [];
  if (triangles > b.triangles) {
    // Where the triangles are: the heaviest objects by name, so the fix is aimed (a real model hit this with no idea
    // which of 232 parts to thin; the answer was the tree crowns).
    const heavy: [string, number][] = [];
    arm.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || !m.visible || !m.geometry) return; const g = m.geometry, n = (g.index ? g.index.count : g.getAttribute('position')?.count ?? 0) / 3; heavy.push([m.name || m.type, Math.round(n * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1))]); });
    heavy.sort((x, y) => y[1] - x[1]);
    const twice = arm.renderer.shadowMap.enabled ? ' A light that casts shadows draws every caster a second time, which is counted.' + (hasWater(arm.scene) ? ' Water that mirrors draws the scene once more too: keep what lies out of its reach light, or make it plain mat.pbr.' : '') : '';
    items.push({ msg: `${triangles} triangles drawn, over the limit of ${b.triangles} (${from}). The heaviest: ${heavy.slice(0, 4).map(([n, t]) => `${n} ${t}`).join(', ')}.${twice} Give those fewer segments or less subdivision, use levels of detail, or instancing.`, ids: heavy.slice(0, 4).map(h => h[0]) });
  }
  if (calls > b.drawCalls) items.push({ msg: `${calls} draw calls, over the limit of ${b.drawCalls} (${from}). ${arm.batch ? 'Parts that share one material object are drawn together already: make fewer materials (one const for each, used by many parts), or draw repeated things with scatter.' : 'Merge static meshes or use instancing.'}`, ids: [] });
  if (textureMB > b.textureMB) items.push({ msg: `${textureMB.toFixed(1)} MB of textures, over the limit of ${b.textureMB} MB (${from}). Resize or compress textures.`, ids: [] });
  // The brief's asset tier limits each subject on its own; the profile above limits the scene.
  const tier = arm.tier && (TIER_LIMITS as Record<string, TierLimits>)[arm.tier] ? (TIER_LIMITS as Record<string, TierLimits>)[arm.tier] : null;
  const subjects: Record<string, { triangles: number; texture: number; vertices: number }> = {};
  if (tier) {
    const wanted = new Set(arm.tierSubjects.map(normaliseId)), ownerOf = new Map<THREE.Object3D, string>();
    arm.scene.traverse(o => {
      const mesh = o as THREE.Mesh; if (!mesh.isMesh || !mesh.geometry || offLevel(o)) return;
      // A mesh belongs to the nearest named ancestor (or itself) that is one of the brief's subjects.
      let owner: string | null = null; for (let p: THREE.Object3D | null = o; p && !owner; p = p.parent) if (wanted.has(normaliseId(p.name))) owner = normaliseId(p.name);
      if (!owner) return;
      ownerOf.set(o, owner);
      const s = (subjects[owner] ??= { triangles: 0, texture: 0, vertices: 0 }), g = mesh.geometry, vertices = g.getAttribute('position')?.count ?? 0;
      s.triangles += ((g.index ? g.index.count : vertices) / 3) * ((mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1);
      s.vertices = Math.max(s.vertices, vertices);
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) for (const v of Object.values(m ?? {})) { const t = v as THREE.Texture; if (t && t.isTexture) { const img = t.image as { width?: number; height?: number } | undefined; s.texture = Math.max(s.texture, img?.width ?? 0, img?.height ?? 0); } }
    });
    if (!wanted.size) notes.push(`budget: the brief sets the ${arm.tier} tier but names no subject, so nothing was held to it; set subjects with arm_brief`);
    for (const id of wanted) if (!subjects[id]) notes.push(`budget: the brief's subject "${id}" is not an object in the scene, so the ${arm.tier} tier could not be checked on it; name the object or set subjects[].object`);
    for (const [id, s] of Object.entries(subjects)) {
      if (s.triangles > tier.triangles) items.push({ msg: `${id} has ${Math.round(s.triangles)} triangles, over the ${arm.tier} tier's ${tier.triangles} (${tier.what}; ${tier.source}). Reduce detail or add levels of detail.`, ids: [id] });
      if (s.texture > tier.texture) items.push({ msg: `${id} has a ${s.texture} px texture, over the ${arm.tier} tier's ${tier.texture} px. Resize it.`, ids: [id] });
      if (s.vertices > MAX_VERTICES) items.push({ msg: `${id} has a mesh of ${s.vertices} vertices, over ${MAX_VERTICES} (16-bit indices). Split or simplify it.`, ids: [id] });
    }
    // Draw calls are counted for each subject on its own: everything else is hidden for one render.
    if (tier.drawCalls !== undefined) {
      const drawn: THREE.Object3D[] = []; arm.scene.traverse(o => { if ((o as THREE.Mesh).isMesh || (o as THREE.Line).isLine || (o as THREE.Points).isPoints) drawn.push(o); });
      const was = drawn.map(o => o.visible);
      try {
        for (const [id, s] of Object.entries(subjects)) {
          drawn.forEach((o, i) => { o.visible = was[i] && ownerOf.get(o) === id; });
          info.autoReset = false; info.reset(); passes.beauty(arm.scene, cam, 64);
          // One of the calls is the harness's own output pass.
          const own = Math.max(0, info.render.calls - 1); (s as { drawCalls?: number }).drawCalls = own;
          if (own > tier.drawCalls) items.push({ msg: `${id} takes ${own} draw calls, over the ${arm.tier} tier's ${tier.drawCalls}. Merge its static meshes or share materials.`, ids: [id] });
        }
      } finally { drawn.forEach((o, i) => { o.visible = was[i]; }); info.autoReset = true; }
    }
  }
  return fail('budget', items, { triangles, drawCalls: calls, textureMB: +textureMB.toFixed(2), limits: b, ...(tier ? { tier: arm.tier, subjects } : {}) });
}

/** Says which groups were checked part by part, and flags arm.assembly or arm.backdrop names that
 * match nothing. */
function structureNotes({ arm, bodies }: Ctx, notes: string[]): void {
  const seen = new Map<string, Unwrapped['why']>();
  for (const b of bodies) if (b.unwrapped && b.unwrapped.why !== 'wrapper' && !seen.has(b.unwrapped.group)) seen.set(b.unwrapped.group, b.unwrapped.why);
  for (const [g, why] of [...seen].slice(0, 3)) notes.push(`group ${g} was checked part by part because ${UNWRAPPED_BECAUSE[why]}. Only if its parts are joined by design (a house's walls, a chair's legs), declare arm.assembly(${g}, reason); an object sunk into another is a fault either way.`);
  const names = new Set<string>(); arm.scene.traverse(o => names.add(o.name));
  for (const [kind, list] of [['assembly', [...arm.assemblies.keys()]], ['backdrop', [...arm.backdrops]]] as const)
    for (const t of list) if (typeof t === 'string' && !names.has(normaliseId(t))) notes.push(`arm.${kind}: no group or mesh named "${normaliseId(t)}".`);
  const back = bodies.filter(b => b.backdrop).map(b => b.id);
  if (back.length) notes.push(`${back.slice(0, 3).join(', ')} ${back.length > 1 ? 'are' : 'is a'} backdrop${back.length > 1 ? 's' : ''} (drawn from inside, or around everything): left out of overlap, support, bounds and framing.`);
}

/** Every declaration the program made, with its reason, shown in the digest so the owner sees what
 * was excused: a program can give any reason. */
function declarations(arm: Arm): string[] {
  const name = (t: THREE.Object3D | string) => (typeof t === 'string' ? normaliseId(t) : t.name);
  const allow: Record<string, string> = { 'no-overlap': 'overlap', supported: 'floating', 'in-bounds': 'outside', finite: 'mirror', connected: 'detached' };
  return [
    ...arm.resolvedExceptions().map(e => `allow.${allow[e.gate] ?? e.gate}(${e.ids.map(normaliseId).join(', ')}): "${e.reason.slice(0, 120)}"`),
    ...[...arm.assemblies].filter(([t]) => typeof t === 'string' || !t.userData.armatureAssembly).map(([t, reason]) => `assembly(${name(t)}): "${reason.slice(0, 120)}"`),
    ...[...arm.backdrops].map(t => `backdrop(${name(t)})`),
    ...[...arm.decals].map(d => `decal(${d.name} on ${(d.userData.armatureDecalOn as THREE.Object3D | undefined)?.name ?? '?'})`),
  ];
}

/** Support where motion is involved. Everything that moves is judged at
 * t = 0 and where the scene ends; free and pulled baked bodies, which start where the simulation
 * starts (often in the air), only where it ends. An object counts as moving only if it does. */
async function supportedOverTime(ctx: Ctx, sys: MotionSystem | null, allowed: ReturnType<typeof exceptions>, notes: string[]): Promise<GateResult> {
  const hit = (set: Set<string>) => (ids: string[][]) => ids.some(alts => alts.some(id => set.has(id)));
  const moved = sys?.motions.length ? sys.movedNames() : new Set<string>();
  const late = new Set([...(sys?.settlingNames() ?? [])].filter(n => moved.has(n)));
  const D = sys?.duration() ?? 0;
  if (late.size) notes.push(`${[...late].slice(0, 4).join(', ')}${late.size > 4 ? ' and others' : ''}: baked physics starts them where the simulation starts, so their support is judged where the scene ends (t = ${D.toFixed(2)} s), not at t = 0`);
  const first = await supportedGate(ctx.arm, ctx.facts, ctx.bodies, (gate, ...ids) => (gate === 'supported' && hit(late)(ids)) || allowed(gate, ...ids), notes, n => { const o = ctx.arm.scene.getObjectByName(n); return !!o && !!sys?.rides(topOf(o, ctx.arm.scene)); }, sys?.motions.length ? strides(ctx.arm, sys, 0, ctx.bodies) : undefined, a => ctx.advice?.push(a));
  if (!sys || !sys.motions.length || ctx.late?.()) return first;
  let last: GateResult = { gate: 'supported', ok: true };
  // Who sits on somebody that goes was looked at where they set out; from there on they are carried.
  const carried = (ids: string[]): boolean => ids.some(n => { const o = ctx.arm.scene.getObjectByName(n); return !!o && sys.rides(topOf(o, ctx.arm.scene)); });
  if (moved.size) {
    sys.renderAt(D);
    try { const m = measure(ctx.arm, ctx.passes, ctx.idOf, ctx.byId, []); last = await supportedGate(ctx.arm, m.facts, m.bodies, (gate, ...ids) => !hit(moved)(ids) || carried(ids.flat()) || allowed(gate, ...ids), [], undefined, strides(ctx.arm, sys, D, m.bodies)); }
    finally { sys.renderAt(0); }
  }
  // Objects hidden at t = 0 or at the end are judged where they first show.
  const shows = new Map<number, Set<string>>();
  for (const [n, t] of sys.appearances()) if (t > 0 && t < D) { if (!shows.has(t)) shows.set(t, new Set()); shows.get(t)!.add(n); }
  const mid: string[] = [], midIds: string[] = [];
  for (const [t, names] of [...shows].sort((a, b) => a[0] - b[0]).slice(0, 3)) {
    sys.renderAt(t);
    try { const m = measure(ctx.arm, ctx.passes, ctx.idOf, ctx.byId, []); const g = await supportedGate(ctx.arm, m.facts, m.bodies, (gate, ...ids) => !hit(names)(ids) || allowed(gate, ...ids), []); if (!g.ok) { mid.push(`at t = ${t.toFixed(2)} s, where it first shows: ${g.message}`); midIds.push(...(g.ids ?? [])); } }
    finally { sys.renderAt(0); }
  }
  const parts = [first.ok ? null : first.message, last.ok ? null : `where the scene ends (t = ${D.toFixed(2)} s): ${last.message}`, ...mid].filter(Boolean);
  if (!parts.length) return first;
  return { gate: 'supported', ok: false, message: parts.join(' | '), ids: [...new Set([...(first.ok ? [] : first.ids ?? []), ...(last.ok ? [] : last.ids ?? []), ...midIds])] };
}

/** Added once every check has spoken: a move given to what stands on something that is itself to move. */
function sayWhatStandsOnWhat({ arm, facts, bodies, advice }: Ctx, gates: GateResult[]): void {
  const assembly = new Map(facts.objects.map(o => [o.id, o.assembly]));
  const under = (key: string) => facts.objects.filter(o => o.assembly === key).flatMap(o => o.restsOn.flatMap(id => { const a = assembly.get(id); return a && a !== key ? [a] : []; }));
  const meshes = (id: string) => bodies.filter(b => b.id === id || b.assembly === id).map(b => b.mesh), frame = (id: string) => frameFor(arm.scene, id, meshes(id));
  const add = (msg: string, note: string) => { const gate = gates.find(g => g.message?.includes(msg)); if (gate) gate.message = gate.message!.replace(msg, () => `${msg} ${note}`); };
  // Each goes straight after its message, so what is added last is read first.
  for (const r of riders(advice ?? [], under, [...new Set(assembly.values())])) add(r.msg, riderNote(r, frame));
  for (const s of restack(advice ?? [], under)) add(s.msg, restackNote(s, frame(s.id)));
}

/** Every gate runs in isolation: one that cannot run fails with a reason instead of aborting the check. */
/** Claims (except responds, which the host runs in fresh pages): fails if any measured claim fails. */
function claimsGate(results: ClaimResult[]): GateResult {
  const bad = results.filter(r => !r.ok && !r.pending);
  return bad.length ? { gate: 'claims', ok: false, message: bad.slice(0, 4).map(r => `${r.text}: ${r.detail}`).join(' | ') + (bad.length > 4 ? ` | +${bad.length - 4} more` : ''), details: { claims: results } } : { gate: 'claims', ok: true, details: { claims: results } };
}

export async function check(ctx: Ctx): Promise<{ gates: GateResult[]; notes: string[]; declared: string[]; solve: string[]; claims: ClaimResult[]; responds: number; measures: Measure[] }> {
  const notes: string[] = [...ctx.arm.notes];
  // Quality measures are computed once, here, before the gates that will read them.
  // A delivery camera the scene does not have cannot be measured from, and that is said.
  const missing = ctx.arm.delivery.filter(n => !ctx.arm.cameras.has(n));
  if (missing.length) notes.push(`delivery: the brief names ${missing.map(n => `"${n}"`).join(', ')}, which ${missing.length > 1 ? 'are not cameras' : 'is not a camera'} in the scene (cameras: ${[...ctx.arm.cameras.keys()].slice(0, 6).join(', ')}); register ${missing.length > 1 ? 'them' : 'it'} with arm.camera`);
  const quality = runMeasures({ arm: ctx.arm, passes: ctx.passes, facts: ctx.facts, idOf: ctx.idOf }); notes.push(...quality.notes);
  const kit = ctx.arm.usedKit(); let claims: ClaimResult[] = [];
  const known = new Set([...ctx.facts.objects.flatMap(o => [o.id, o.assembly])]);
  const allowed = exceptions(ctx.arm, known, notes);
  structureNotes(ctx, notes);
  ctx.advice = [];
  const runs: [string, () => GateResult | Promise<GateResult>][] = [
    ['finite', () => finiteGate(ctx, allowed)], ['frame', () => frameGate(ctx)], ['no-overlap', () => overlapGate(ctx, allowed)],
    ['depth-conflict', () => depthConflictGate(ctx)], ['supported', () => supportedOverTime(ctx, kit?.motion ?? null, allowed, notes)],
    ['connected', () => connectedGate(ctx.arm, ctx.facts, ctx.bodies, allowed)], ['in-bounds', () => boundsGate(ctx, allowed)], ['relations', () => relationsGate(ctx)], ['budget', () => budgetGate(ctx, notes)],
    ['motion', () => motionGate(ctx.arm, ctx.arm.usedKit()?.motion ?? null, ctx.late)],
    ['claims', () => { claims = kit ? checkClaims({ arm: ctx.arm, passes: ctx.passes, idOf: ctx.idOf, byId: ctx.byId, facts: ctx.facts, motion: kit.motion, ledger: kit.ledger }) : []; return claimsGate(claims); }],
  ];
  const gates: GateResult[] = [], left: string[] = [], needed = new Set(['finite', 'frame', 'claims', 'motion', 'relations', 'budget', 'in-bounds']);
  for (const [gate, run] of runs) {
    if (ctx.late?.() && !needed.has(gate)) { left.push(gate); gates.push({ gate, ok: true }); continue; }
    try { gates.push(await run()); }
    catch (e) { gates.push({ gate, ok: false, message: `the ${gate} check could not run: ${String((e as Error)?.message ?? e).slice(0, 300)}` }); }
  }
  sayWhatStandsOnWhat(ctx, gates);
  if (ctx.late?.()) notes.push(`not looked into any further, since measuring it takes too long: ${ctx.facts.objects.length} separate pieces${left.length ? ` (left out: ${left.join(', ')})` : ''}. Many of one thing are better one InstancedMesh, which also runs far better`);
  return { gates, notes: [...new Set(notes)], declared: declarations(ctx.arm), solve: kit?.reportLines() ?? [], claims, responds: claims.filter(c => c.pending).length, measures: quality.measures };
}
