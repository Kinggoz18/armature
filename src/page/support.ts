// The `supported` and `connected` gates. Support comes from the sense's facts: an assembly is
// held from below when one of its parts rests on something outside it (or on the ground),
// and leans when it only touches neighbours from the side. Assemblies held from below get a
// settle test; groups must be one connected piece.
import * as THREE from 'three';
import { HORIZON, SCATTER, LIVES, SOFT, wholeOf } from './marks.ts';
import type { Arm } from './arm.ts';
import { type Body, type Facts, CONTACT, nearestOf, wayTo, isClosed, isLand, isWater } from './sense.ts';
import type { GateResult } from './gates.ts';
import type { MotionSystem } from './motion.ts';
import { provenance } from './geo/check.ts';
import { type Advice, frameFor, frameNote, lowestFirst } from './frames.ts';

type Allowed = (gate: string, ...ids: string[][]) => boolean;
type Item = { msg: string; ids: string[]; /** How low what is to move stands, for the order it is said in. */ y?: number };
const mm = (x: number) => (x < 0.01 ? `${(x * 1000).toFixed(1)} mm` : `${x.toFixed(3)} m`);
const fail = (gate: string, items: Item[], details?: unknown): GateResult =>
  items.length ? { gate, ok: false, message: items.slice(0, 4).map(i => i.msg).join(' | ') + (items.length > 4 ? ` | +${items.length - 4} more` : ''), ids: [...new Set(items.flatMap(i => i.ids))], details } : { gate, ok: true, details };

/** Thin objects (10 cm or less in their smallest size) may be held by a side contact alone: a
 * picture on a wall, a sign, a shelf, if what they hang on is itself held up. Anything thicker
 * touching only from the side is floating. */
const THIN = 0.1;

/** Smallest size of an assembly measured in its own orientation (that of its largest part), not
 * the world's axes: a 3 cm picture tilted 20 deg from a wall is 27 cm deep in world terms. */
function thickness(members: Body[]): number {
  const big = members.reduce((a, b) => (b.box.getSize(new THREE.Vector3()).lengthSq() > a.box.getSize(new THREE.Vector3()).lengthSq() ? b : a));
  const q = new THREE.Quaternion(); if (big.matrix.determinant() !== 0) big.matrix.decompose(new THREE.Vector3(), q, new THREE.Vector3());
  const inv = q.invert(), box = new THREE.Box3(), v = new THREE.Vector3();
  for (const m of members) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrix).applyQuaternion(inv)); }
  const size = box.getSize(new THREE.Vector3());
  return Math.min(size.x, size.y, size.z);
}

/** Whether a thing goes at least 1 cm into the land under some part of its footprint. */
function sunk(box: THREE.Box3, land: Body): boolean {
  const inv = new THREE.Matrix4().copy(land.matrix).invert(), down = new THREE.Vector3(0, -1, 0).transformDirection(inv), top = Math.max(land.box.max.y, box.max.y) + 1;
  for (const u of [0.02, 0.25, 0.5, 0.75, 0.98]) for (const w of [0.02, 0.25, 0.5, 0.75, 0.98]) {
    const o = new THREE.Vector3(box.min.x + u * (box.max.x - box.min.x), top, box.min.z + w * (box.max.z - box.min.z)), hit = land.bvh.raycastFirst(new THREE.Ray(o.applyMatrix4(inv), down), THREE.DoubleSide);
    if (hit && hit.point.clone().applyMatrix4(land.matrix).y - box.min.y >= 0.01) return true;
  }
  return false;
}
/** Whether somebody was put on a seat that is still under them, their hips no higher over it than hips are. */
function seated(arm: Arm, asm: string): boolean {
  const o = arm.scene.getObjectByName(asm) as (THREE.Object3D & { places?: Record<string, number[]> }) | undefined, on = o?.userData.armatureOn as THREE.Object3D[] | undefined, h = o?.places?.hips; if (!o || !LIVES.has(o) || !on?.length || !h) return false; const k = (Number(o.userData.armatureTall) || 1.7) / 1.7, x = h[0] + o.position.x, y = h[1] + o.position.y, z = h[2] + o.position.z;
  return on.some(q => { if (!q.parent) return false; const b = new THREE.Box3().setFromObject(q); return x > b.min.x - 0.06 && x < b.max.x + 0.06 && z > b.min.z - 0.06 && z < b.max.z + 0.06 && y - b.max.y < 0.2 * k && b.max.y - y < 0.6; });
}
/** Whether one who goes somewhere is only between two steps. Who runs has both feet off the ground at one moment and one of them on it a quarter of a second later; who hangs over the ground comes down on it at no moment. So their lowest
 * point is looked for a little before and after the moment in question, and what lies under it is the ground they stand on. */
export function strides(arm: Arm, sys: MotionSystem, at: number, bodies: Body[]): (assembly: string) => boolean {
  return asm => {
    const who = arm.scene.getObjectByName(asm); if (!who || !LIVES.has(who) || !Array.isArray(who.userData.armatureWay)) return false;
    const v = new THREE.Vector3(), low = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0), inv = new THREE.Matrix4(), ray = new THREE.Ray(), end = sys.duration(), others = bodies.filter(b => b.finite && !b.backdrop && b.assembly !== asm);
    try {
      for (const by of [0.08, 0.16, 0.24, 0.32, 0.4]) for (const t of [at + by, at - by]) {
        if (t < 0 || t > end) continue; sys.renderAt(t); who.updateMatrixWorld(true); low.y = Infinity;
        who.traverseVisible(o => { const m = o as THREE.Mesh, n = m.isMesh ? m.geometry.getAttribute('position')?.count ?? 0 : 0; for (let i = 0; i < n; i++) if (m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).y < low.y) low.copy(v); });
        for (const b of others) {
          if (low.x < b.box.min.x || low.x > b.box.max.x || low.z < b.box.min.z || low.z > b.box.max.z || b.box.min.y > low.y + STEP) continue;
          inv.copy(b.matrix).invert(); ray.set(v.copy(low).setY(low.y + STEP), down).applyMatrix4(inv); const hit = b.bvh.raycastFirst(ray, THREE.DoubleSide);
          if (hit && Math.abs(hit.point.applyMatrix4(b.matrix).y - low.y) <= STEP) return true;
        }
        if (arm.onStage && Math.abs(low.y) <= STEP) return true;
      }
    } finally { sys.renderAt(at); }
    return false;
  };
}
/** How near a foot comes to the ground it treads on: the sole gives, and the land is felt every few steps only. */
const STEP = 0.02;
export async function supportedGate(arm: Arm, facts: Facts, bodies: Body[], allowed: Allowed, notes: string[], /** Whether it is taken along by one that goes about. */ riding?: (assembly: string) => boolean, /** Whether it is between two steps. */ stepping?: (assembly: string) => boolean, /** Told of every move that is advised. */ advised?: (a: Advice) => void): Promise<GateResult> {
  const items: Item[] = [];
  const fact = new Map(facts.objects.map(o => [o.id, o]));
  const byAsm = new Map<string, Body[]>();
  for (const b of bodies) if (b.finite && !b.backdrop) { if (!byAsm.has(b.assembly)) byAsm.set(b.assembly, []); byAsm.get(b.assembly)!.push(b); }
  const penetrating = new Set(facts.penetrations.map(p => fact.get(p.a)!.assembly).concat(facts.penetrations.map(p => fact.get(p.b)!.assembly)));
  const settleList: string[] = [];
  for (const [asm, members] of byAsm) {
    const mf = members.map(m => fact.get(m.id)!);
    if (mf.some(f => f.support === 'ground')) continue;
    if (allowed('supported', [asm, ...members.map(m => m.id)])) continue;
    const outside = (id: string) => id === 'ground' || fact.get(id)?.assembly !== asm;
    const below = mf.some(f => f.restsOn.some(outside)), side = mf.some(f => f.leansOn.some(outside));
    const box = new THREE.Box3(); for (const m of members) box.union(m.box);
    // An object under 1 mm (a pop-in starting from near zero scale) is held by what it rests on;
    // the settle test cannot simulate it (a 30 micrometre cube slid 3.4 m).
    // What is sunk into land is founded or rooted in it: a hall on a rising street does not slide down it. What only rests on
    // it (a crate on its edge) is tested like anything else. In water a thing floats or stands on what is under it.
    const inLand = mf.some(f => f.restsOn.some(id => { const b = bodies.find(x => x.id === id); return !!b && (isWater(b.mesh) || ((isLand(b.mesh) || HORIZON.has(b.mesh)) && sunk(box, b))); }));
    if (below) { if (!inLand && !penetrating.has(asm) && Math.max(...box.getSize(new THREE.Vector3()).toArray()) >= 0.001) settleList.push(asm); continue; }
    const leanOn = [...new Set(mf.flatMap(f => f.leansOn.filter(outside)))];
    if (side && thickness(members) <= THIN) {
      // A thin object hangs on something held up from below, not on another hanging object.
      if (leanOn.some(id => ['ground', 'below'].includes(fact.get(id)?.support ?? ''))) continue;
      items.push({ msg: `${asm}: hangs only on ${leanOn.join(', ')}, which ${leanOn.length > 1 ? 'are' : 'is'} not held up from below either. Rest one of them on a surface, or if they are mounted, declare arm.allow.floating(${asm}, reason).`, ids: [asm] });
      continue;
    }
    // Whoever sits on something has their clothes and their flesh between it and the bones: a finger's breadth of air under a sleeve is no fall, though their hands lie on what is before them.
    if (side && seated(arm, asm)) continue;
    // Whoever rides sits between what is before them and behind them, on the coat: the one they ride holds them.
    if (side && riding?.(asm)) continue;
    if (side) { items.push({ msg: `${asm}: touches ${leanOn.join(', ')} only from the side, and nothing holds it up. Rest it on a surface, or if it is mounted, declare arm.allow.floating(${asm}, reason).`, ids: [asm] }); continue; }
    // Floating. Advice uses the straight-down drop: the nearest surface may be beside it.
    let drop = Infinity, dropId = '';
    const down = new THREE.Vector3(0, -1, 0);
    for (const m of members) for (const u of [0.1, 0.5, 0.9]) for (const w of [0.1, 0.5, 0.9]) {
      const o = new THREE.Vector3(m.box.min.x + u * (m.box.max.x - m.box.min.x), m.box.min.y + 1e-4, m.box.min.z + w * (m.box.max.z - m.box.min.z));
      for (const t of bodies) {
        // A line straight down meets only what lies under it: a meadow of a hundred thousand blades was tried against everything there is, and took minutes.
        if (!t.finite || t.backdrop || t.assembly === asm || t.box.min.y > o.y || o.x < t.box.min.x || o.x > t.box.max.x || o.z < t.box.min.z || o.z > t.box.max.z) continue;
        const inv = new THREE.Matrix4().copy(t.matrix).invert();
        const hit = t.bvh.raycastFirst(new THREE.Ray(o.clone().applyMatrix4(inv), down.clone().transformDirection(inv)), THREE.DoubleSide);
        if (hit) { const d = hit.point.clone().applyMatrix4(t.matrix).distanceTo(o) - 1e-4; if (d < drop) { drop = Math.max(0, d); dropId = t.id; } }
      }
    }
    if (facts.stage.ground && box.min.y >= -CONTACT && box.min.y < drop) { drop = box.min.y; dropId = 'the ground'; }
    if (drop <= CONTACT && dropId) continue; // it lies on it: on the coat of an animal, which is no surface of its own
    if (drop < 0.3 * box.getSize(new THREE.Vector3()).y && stepping?.(asm)) continue;
    if (drop === Infinity) { items.push({ msg: `${asm}: nothing below it. Rest it on a surface, or declare arm.allow.floating(${asm}, reason).`, ids: [asm] }); continue; }
    const move = new THREE.Vector3(0, -drop, 0), msg = `${asm}: ${mm(drop)} above ${dropId} directly below. Move it -Y ${mm(drop)}${frameNote(frameFor(arm.scene, asm, members.map(m => m.mesh)), move)}, or declare arm.allow.floating(${asm}, reason).`;
    items.push({ msg, ids: [asm], y: box.min.y });
    advised?.({ key: asm, id: asm, gate: 'supported', move, on: fact.get(dropId)?.assembly ?? 'ground', msg });
  }
  const settle = settleList.length ? await settleTest(arm, facts, bodies, byAsm, settleList, notes) : [];
  for (const s of settle) {
    const leans = [...new Set(byAsm.get(s.assembly)!.flatMap(m => fact.get(m.id)!.leansOn))];
    if (s.drop > SETTLE.drop || s.slide > SETTLE.slide || (!s.round && s.rotationDeg > SETTLE.tipDeg))
      items.push({ msg: `${s.assembly}: in a 2 s settle test${leans.length ? ` (leaning on ${leans.join(', ')})` : ''} it drops ${mm(Math.max(0, s.drop))}, slides ${mm(s.slide)} and tips ${s.rotationDeg.toFixed(1)} deg. Widen its base, move its centre over its support, or lean it further onto its support.`, ids: [s.assembly] });
    else if (s.nudge && s.nudge.drop > s.nudge.limit)
      items.push({ msg: `${s.assembly}: balanced on an edge or a point. It stays put at rest, but a slight push tips it ${s.nudge.tipDeg.toFixed(1)} deg and drops it ${mm(s.nudge.drop)} in 2 s. Rest it on a face, widen its base, or move its centre over its support.`, ids: [s.assembly] });
  }
  // Piles, tested whole; reported only if none of their members already failed on its own.
  const failed = new Set(items.flatMap(i => i.ids));
  const piles = pileCheck(facts, byAsm, settleList);
  for (const p of piles) {
    if (p.load.some(a => failed.has(a))) continue;
    const names = `${p.load.slice(0, 6).join(', ')}${p.load.length > 6 ? `, +${p.load.length - 6} more` : ''}`;
    items.push({ msg: `the pile ${names}: each piece is supported alone, but the centre of mass of ${p.base} and everything on it is ${mm(p.beyond)} beyond what holds ${p.base} up, so the pile topples. Move the upper pieces back over ${p.base}, or widen ${p.base}.`, ids: p.load });
  }
  return fail('supported', lowestFirst(items), { settle, piles });
}

/** Settle limits. Falling is judged by the centre of mass dropping, not by any movement: a
 * ball on a flat floor is in neutral balance and, with no rolling resistance in Rapier, a dense
 * one rolled 8.9 mm while dropping 0.6 mm. Sliding down a slope also drops, so the slide limit only
 * catches gross misbehaviour: on flat tops, contact noise slid a kettle 2.3 cm and a round side
 * table 3.8 cm with drops under 1.2 mm. It was 2 cm once; 10 cm now. */
const SETTLE = { drop: 0.005, slide: 0.1, tipDeg: 5 };
/** A balanced but unstable support (a cube on an edge, a cone on its tip) does not move from rest.
 * An assembly that settles but whose centre of mass is not inside its contact polygon is started
 * four more times with a slight turn (rad/s) about a horizontal axis, and fails if it then drops:
 * toppling always lowers the centre of mass, while a nudged ball only rolls. */
const NUDGE = 0.2;
/** Toppling is a coarse question, so the pushed body keeps only each part's extreme point in 642
 * fixed directions (straight down among them). With a strided sample dense balls "dropped" 20 mm
 * (likely their lowest points were missed); all 5,000 points took six balls past the time budget. */
const DIRECTIONS: THREE.Vector3[] = (() => {
  const ico = new THREE.IcosahedronGeometry(1, 7).attributes.position, seen = new Map<string, THREE.Vector3>();
  for (let i = 0; i < ico.count; i++) { const d = new THREE.Vector3().fromBufferAttribute(ico, i).normalize(); seen.set(d.toArray().map(x => x.toFixed(5)).join(), d); }
  for (const d of [[0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) { const v = new THREE.Vector3(...d); seen.set(v.toArray().map(x => x.toFixed(5)).join(), v); }
  return [...seen.values()];
})();
const coarse = (h: Float32Array) => {
  const n = h.length / 3; if (n <= DIRECTIONS.length) return h;
  const keep = new Set<number>();
  for (const d of DIRECTIONS) { let best = -Infinity, at = 0; for (let i = 0; i < n; i++) { const t = h[3 * i] * d.x + h[3 * i + 1] * d.y + h[3 * i + 2] * d.z; if (t > best) { best = t; at = i; } } keep.add(at); }
  return Float32Array.from([...keep].flatMap(i => [h[3 * i], h[3 * i + 1], h[3 * i + 2]]));
};

/** True when the centre of mass lies inside the polygon of the body's solver contact points, at
 * least 2 mm from every edge: a slight push cannot tip it, so the nudge runs are skipped. */
function firmlyBased(world: import('rapier').World, body: import('rapier').RigidBody, colliders: import('rapier').Collider[]): boolean {
  const pts: [number, number][] = [];
  for (const col of colliders) world.contactPairsWith(col, other => world.contactPair(col, other, m => {
    for (let i = 0; i < m.numSolverContacts(); i++) { const p = m.solverContactPoint(i); if (p) pts.push([p.x, p.z]); }
  }));
  // Convex hull (monotone chain), counter-clockwise in (x, z).
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: [number, number][]) => { const h: [number, number][] = []; for (const p of list) { while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 1e-12) h.pop(); h.push(p); } h.pop(); return h; };
  const hull = pts.length < 3 ? [] : [...half(pts), ...half([...pts].reverse())];
  if (hull.length < 3) return false;
  const c = body.worldCom();
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L > 1e-9 && cross(a, b, [c.x, c.z]) / L < CONTACT) return false;
  }
  return true;
}

let rapierReady: Promise<typeof import('rapier')> | null = null;
const MAX_STATIC_TRIS = 300_000;
/** Rapier's hull builder panics on tens of thousands of near-coplanar points (a 98k-triangle
 * sphere); 5,000 evenly strided points keep a dense hull within a fraction of a millimetre. */
const MAX_HULL_POINTS = 5_000;

export type Rapier = typeof import('rapier');
type SettleResult = { assembly: string; against: string[]; drop: number; slide: number; rotationDeg: number; round?: boolean; nudge?: { drop: number; tipDeg: number; limit: number } };
const worldVerts = (b: Body) => { const p = b.geometry.attributes.position, out = new Float32Array(p.count * 3), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(b.matrix); out.set([v.x, v.y, v.z], 3 * i); } return out; };
const indices = (b: Body) => (b.geometry.index ? new Uint32Array(b.geometry.index.array) : Uint32Array.from({ length: b.geometry.attributes.position.count }, (_, i) => i));
/** Tilt: how far the body's up axis leans from vertical. A turn about the vertical is not tipping:
 * a ring lying flat on a table turned 5.5 degrees in place and failed as "tipped". */
const tiltOf = (r: { x: number; y: number; z: number; w: number }) => { const up = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w)); return (Math.acos(Math.min(1, Math.max(-1, up.y))) * 180) / Math.PI; };
/** Whether anything has asked for the physics engine yet (an export bundles it only if the program did). */
export const rapierUsed = (): boolean => rapierReady !== null;
export const rapier = async (): Promise<Rapier> => { rapierReady ??= import('rapier').then(async R => { await R.init(); return R; }); return rapierReady; };

/** Convex hull points for each part of an assembly, shrunk 0.5 mm towards the assembly's vertex
 * centroid so faces that touch exactly do not start overlapping. */
export function hullsOf(members: Body[]): Float32Array[] {
  const c = new THREE.Vector3(); let count = 0;
  for (const m of members) { const v = worldVerts(m); for (let i = 0; i < v.length; i += 3) { c.x += v[i]; c.y += v[i + 1]; c.z += v[i + 2]; count++; } }
  c.divideScalar(Math.max(1, count));
  return members.map(m => {
    const v = worldVerts(m), step = Math.max(1, Math.ceil(v.length / 3 / MAX_HULL_POINTS));
    // Geometry from geo.* has bevels a fraction of a millimetre across. Points that close on a body
    // metres long make Rapier's hull builder give no shape at all (a 1.4 m desk top with a 0.8 mm
    // bevel), and a settle test has no use for them: for those bodies, points within 0.2% of the
    // body's size count as one. Every other geometry keeps the micron grid it always had.
    const sz = m.box.getSize(new THREE.Vector3()), grid = provenance(m.geometry) ? Math.max(1e-6, 0.002 * Math.max(sz.x, sz.y, sz.z)) : 1e-6, inv = 1 / grid;
    // Duplicate points (seams, the pole of a lathe) give the hull degenerate faces and wrong
    // contact normals; a bowl rocked 6 deg with them and 1 deg without.
    const pts: number[] = [], seen = new Set<string>();
    for (let i = 0; i < v.length; i += 3 * step) {
      const k = `${Math.round(v[i] * inv)},${Math.round(v[i + 1] * inv)},${Math.round(v[i + 2] * inv)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const p = new THREE.Vector3(v[i], v[i + 1], v[i + 2]), d = p.clone().sub(c), L = d.length();
      if (L > 0.001) p.addScaledVector(d, -0.0005 / L);
      pts.push(p.x, p.y, p.z);
    }
    return new Float32Array(pts);
  });
}

/** A cuboid collider for a box 2 cm thick or less, when its transform has no shear. The box is
 * the geometry's own bounding box, and only if every vertex is one of its corners: a rug whose
 * geometry was translated or rotated to move its pivot put a cuboid built from the parameters in
 * the wrong place. */
export function thinBox(R: Rapier, b: Body, anyThickness = false) {
  // Measured now, not read from the geometry's own cached box: a program can move the vertices after the box was taken.
  const g = b.geometry, pos = g.attributes.position, bb = new THREE.Box3().setFromBufferAttribute(pos as THREE.BufferAttribute), v = new THREE.Vector3(), eps = 1e-6;
  // A geo.box is a box by construction, bevelled inwards: its collider is its box, as a plain box's is
  // (unless the program turned the geometry afterwards, when its box is no longer the one it was made with).
  const made = provenance(g), dims = made?.op === 'box' ? [made.args.w, made.args.h, made.args.d] as number[] : null, own = bb.getSize(new THREE.Vector3());
  const isBox = !!dims && dims.every((d, k) => Math.abs(own.getComponent(k) - d) <= 1e-6 * Math.max(1, d));
  if (!isBox) for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if ([0, 1, 2].some(k => Math.abs(v.getComponent(k) - bb.min.getComponent(k)) > eps && Math.abs(v.getComponent(k) - bb.max.getComponent(k)) > eps)) return null;
  }
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  b.matrix.decompose(p, q, s);
  const size = bb.getSize(new THREE.Vector3()), half = [size.x * Math.abs(s.x) / 2, size.y * Math.abs(s.y) / 2, size.z * Math.abs(s.z) / 2];
  if (!anyThickness && Math.min(...half) * 2 > 0.02) return null;
  const check = new THREE.Matrix4().compose(p, q, s);
  if (!check.elements.every((x, i) => Math.abs(x - b.matrix.elements[i]) < 1e-6)) return null;
  const c = bb.getCenter(new THREE.Vector3()).applyMatrix4(b.matrix);
  return R.ColliderDesc.cuboid(half[0], half[1], half[2]).setTranslation(c.x, c.y, c.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
}

/** A world holding the statics: exact triangle meshes of the given objects, and the stage ground.
 * For bakes (sliding): statics lying wholly at or below the ground plane are left out, since the
 * stage ground holds up everything above them. A crate dragged along a floor part 0.1 mm above
 * the ground hopped up to 8 mm and was kicked 38 mm sideways (as a mesh or a cuboid floor, and
 * 65 mm with the ground exactly coplanar); with the ground alone it slid level. */
export function staticWorld(R: Rapier, arm: Arm, statics: Body[], opts: { sliding?: boolean; solidBoxes?: boolean } = {}) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 }); world.timestep = 1 / 60;
  const fixed = world.createRigidBody(R.RigidBodyDesc.fixed());
  // Supports are exact triangle meshes. Measured alternatives, both worse: convex colliders for
  // convex supports (a crate slid 16 cm on a box floor) and Rapier's FIX_INTERNAL_EDGES flag
  // (round bodies drifted on flat floors, and a dense mesh crashed the solver).
  // Thin boxes (a rug, a mat: 2 cm or less) are exact cuboids instead: a table on a 1 cm rug mesh sank
  // 5.2 mm, on a cuboid 0.2 mm. Thicker ones stay meshes: a kettle slid 27 mm on a cuboid counter.
  const ground = arm.onStage;
  for (const b of statics) {
    if (opts.sliding && ground && b.box.max.y <= 1e-3) continue;
    const thin = thinBox(R, b, opts.solidBoxes);
    // A mesh the engine will not take (nothing but slivers) bears as the box it fills.
    try { world.createCollider((thin ?? R.ColliderDesc.trimesh(worldVerts(b), indices(b))).setFriction(0.8), fixed); } catch { const c = b.box.getCenter(new THREE.Vector3()), s = b.box.getSize(new THREE.Vector3()); world.createCollider(R.ColliderDesc.cuboid(Math.max(1e-3, s.x / 2), Math.max(1e-3, s.y / 2), Math.max(1e-3, s.z / 2)).setTranslation(c.x, c.y, c.z).setFriction(0.8), fixed); }
  }
  // The stage ground sits 0.1 mm low: a floor mesh and the ground with exactly coplanar tops
  // made a crate on the floor's diagonal slide 15 cm (either alone holds it still), and 1 mm low
  // made a wall standing beside a floor rock 2 deg.
  if (ground) world.createCollider(R.ColliderDesc.cuboid(1000, 1, 1000).setTranslation(0, -1 - 1e-4, 0).setFriction(0.8), fixed);
  return world;
}

// Damping settles rocking on round, faceted bases (Rapier has no rolling resistance). Sleeping
// stays on for quiet runs: with it off, balls and logs on a flat floor kept rolling (6 cm, 1.4 cm
// in 2 s) from the first contact.
export const dynamicDesc = (R: Rapier) => R.RigidBodyDesc.dynamic().setLinearDamping(1).setAngularDamping(1);

/** What an assembly (or a stack of them) is simulated against: the objects its members touch,
 * minus the ones resting on it and the ones lying inside one of its members (fruit in a bowl),
 * whose convex hull would bury them. Objects it does not touch (a pole through a ring) stay out. */
function staticsFor(fact: Map<string, Facts['objects'][number]>, byId: Map<string, Body>, members: Body[]): Body[] {
  const ids = new Set(members.map(m => m.id)), contacts = new Set<string>();
  for (const m of members) for (const id of [...fact.get(m.id)!.restsOn, ...fact.get(m.id)!.leansOn]) if (!ids.has(id) && id !== 'ground') contacts.add(id);
  const within = members.map(m => m.box.clone().expandByScalar(CONTACT));
  return [...contacts].map(id => byId.get(id)!).filter(b => b && !fact.get(b.id)!.restsOn.some(r => ids.has(r)) && !within.some(w => w.containsBox(b.box)));
}

/** Each assembly held from below is simulated alone for 2 s against its statics, damped. If it
 * stays put but its centre of mass is not inside its contact polygon, it is pushed four ways. */
async function settleTest(arm: Arm, facts: Facts, bodies: Body[], byAsm: Map<string, Body[]>, list: string[], notes: string[]): Promise<SettleResult[]> {
  const R = await rapier();
  const fact = new Map(facts.objects.map(o => [o.id, o]));
  const byId = new Map(bodies.map(b => [b.id, b]));
  const out: SettleResult[] = [];
  for (const asm of list) {
    const members = byAsm.get(asm)!;
    // A scatter is many separate things in one mesh, each stood on the ground where it was placed. Dropped as one
    // rigid hull it would be a slab over everything between its copies, which is not what is there.
    if (members.some(m => SCATTER.has(m.mesh))) continue;
    // An animal in mid-stride or on its hind legs holds itself up. That it touches what bears it was measured above.
    if (members.every(m => { const w = wholeOf(m.mesh); return !!w && (LIVES.has(w) || w.userData.armatureUpright === true); })) continue;
    const statics = staticsFor(fact, byId, members);
    const tris = statics.reduce((s, b) => s + b.tris, 0);
    if (tris > MAX_STATIC_TRIS) { notes.push(`supported: ${asm} was not settle-tested; its supports have ${tris} triangles (limit ${MAX_STATIC_TRIS}). Its gap to them was checked.`); continue; }
    // Rapier's tolerances (allowed penetration, contact prediction, the most it corrects per step,
    // the sleep threshold) are in units of lengthUnit, 1 m by default. A body under 1 m that moves
    // at the default is simulated again with lengthUnit set to its size, and fails only if it moves
    // both times. Measured: a 16 by 90 mm cylinder on a 0.4 m board tipped 92 to
    // 137 degrees at the default and 0.8 to 0.9 sized; but sized, a 5 cm ball on a floor rolled
    // 14 mm (16 degrees) and a 1 cm one 20 degrees where the default holds them, so neither
    // setting alone serves both. More solver iterations or a 1/240 s step did not help.
    const extent = new THREE.Box3(); for (const m of members) extent.union(m.box);
    const sz = extent.getSize(new THREE.Vector3()), unit = Math.min(1, Math.max(sz.x, sz.y, sz.z, 1e-3));
    const firm = members.filter(m => !SOFT.has(m.mesh)), hulls = hullsOf(firm.length ? firm : members);
    // A ball rolls instead of tipping, and a flat body (a coin, a ring, a plate, a book lying down)
    // cannot topple, only slide or drop: both are judged on drop and slide only. A 3 cm ball
    // "tipped" 52 degrees while rolling 13 mm, and a coin jittered 4.5 degrees (found in review).
    // Round: every hull point within 3% of the mean distance from the centroid. Flat: under a
    // quarter as tall as the narrower side of its footprint.
    const flat = sz.y < 0.25 * Math.min(sz.x, sz.z);
    const round = flat || (() => { const pts: THREE.Vector3[] = []; for (const h of hulls) for (let i = 0; i < h.length; i += 3) pts.push(new THREE.Vector3(h[i], h[i + 1], h[i + 2])); if (pts.length < 20) return false; const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(pts.length); const d = pts.map(p => p.distanceTo(c)), m = d.reduce((a, x) => a + x, 0) / d.length; return d.every(x => Math.abs(x - m) <= 0.03 * m); })();
    const attempt = (lengthUnit: number, solidBoxes = false) => {
      const world = staticWorld(R, arm, statics, { solidBoxes }); world.lengthUnit = lengthUnit;
      const body = world.createRigidBody(dynamicDesc(R).setCcdEnabled(true)), own: import('rapier').Collider[] = [];
      // A hull Rapier cannot build (points that nearly coincide) gives a description with no shape, and making a
      // collider from it throws: that part is left out, as one with no description is.
      for (const h of hulls) { const d = R.ColliderDesc.convexHull(h); if (!d) continue; try { own.push(world.createCollider(d.setFriction(0.8).setRestitution(0), body)); } catch { /* no shape */ } }
      if (!own.length) return { world, body, own, res: null };
      // Drift is measured at the centre of mass, not the body origin (which sits at the world origin).
      const c0 = body.worldCom();
      for (let i = 0; i < 120; i++) world.step();
      const c1 = body.worldCom();
      const res: SettleResult = { assembly: asm, against: statics.map(b => b.id), drop: c0.y - c1.y, slide: Math.hypot(c1.x - c0.x, c1.z - c0.z), rotationDeg: tiltOf(body.rotation()), round };
      return { world, body, own, res };
    };
    const still = (r: SettleResult) => r.drop <= SETTLE.drop && r.slide <= SETTLE.slide && (round || r.rotationDeg <= SETTLE.tipDeg);
    // A body under 1 m that moves at the default is tried again at the larger of its size and
    // 0.1 m, with the supports as triangle meshes and then as solid boxes (a mesh is only a surface:
    // a 2 mm coin fell through a 4 cm tabletop; solid boxes held it). It fails only if it moves in
    // every world. Finer than 0.1 m the solid-box world was chaotic: the same ring
    // tilted 4.7 degrees in one scene and fell over in another.
    let run = attempt(1);
    if (run.res && !still(run.res) && unit < 1) for (const solid of [false, true]) {
      const fine = attempt(Math.max(unit, 0.1), solid);
      if (fine.res && still(fine.res)) { run.world.free(); run = fine; break; }
      fine.world.free();
    }
    // A flat body that moves in every world is judged by its centre of mass over what holds it up
    // instead, as the pile check judges piles: the simulations are not reliable for it (a 7 mm ring
    // on a tabletop dropped 1.0 mm in one page and 17.6 mm in another with byte-identical inputs).
    if (run.res && !still(run.res) && unit < 1 && flat) {
      const com = new THREE.Vector3(); let w = 0;
      for (const m of members) { const p = massOf(m); com.addScaledVector(p.c, p.w); w += p.w; }
      com.divideScalar(Math.max(w, 1e-12));
      const held = new THREE.Box3(); for (const b of statics) held.union(b.box);
      // In plan (x and z) only: a body resting on a surface touches it, so their boxes share no height.
      const x0 = Math.max(extent.min.x, held.min.x), x1 = Math.min(extent.max.x, held.max.x), z0 = Math.max(extent.min.z, held.min.z), z1 = Math.min(extent.max.z, held.max.z);
      if (!held.isEmpty() && com.x >= x0 + CONTACT && com.x <= x1 - CONTACT && com.z >= z0 + CONTACT && com.z <= z1 - CONTACT) {
        run.res = { ...run.res, drop: 0, slide: 0, rotationDeg: 0 };
        notes.push(`${asm} is flat and was judged by its centre of mass over ${statics.map(b => b.id).join(', ')}: the physics settle test is not reliable for a body this flat and small`);
      }
    }
    const { world, body, own, res } = run;
    if (res) {
      if (still(res) && !firmlyBased(world, body, own)) {
        // A rolling faceted ball dips by its facets' depth, which grows with its size: a 3 m boulder
        // dipped 8.5 mm. The limit is 0.5% of the largest size, at least 5 mm.
        res.nudge = { drop: 0, tipDeg: 0, limit: Math.max(SETTLE.drop, 0.005 * Math.max(sz.x, sz.y, sz.z)) };
        // A fresh body that cannot sleep (a precaution: the quiet body may be asleep). A body under
        // 1 m is pushed at the larger of its size and 0.2 m: at the default a 3 cm cube balanced on
        // an edge was not tipped, and at its own size a flat ring sank through its support. It is
        // pushed with mesh supports and with solid boxes and fails only if it drops in both; the
        // cube on its edge drops 6.6 mm in each (measured).
        const worlds = unit < 1 ? [false, true].map(solid => { const w = staticWorld(R, arm, statics, { solidBoxes: solid }); w.lengthUnit = Math.max(unit, 0.2); return w; }) : [world];
        if (unit >= 1) world.removeRigidBody(body);
        let best: { drop: number; tipDeg: number } | null = null;
        for (const pw of worlds) {
          const pushed = pw.createRigidBody(dynamicDesc(R).setCanSleep(false).setCcdEnabled(true));
          for (const h of hulls) { const d = R.ColliderDesc.convexHull(coarse(h)); if (d) try { pw.createCollider(d.setFriction(0.8).setRestitution(0), pushed); } catch { /* no shape, as above */ } }
          const n = { drop: 0, tipDeg: 0 };
          for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            pushed.setTranslation({ x: 0, y: 0, z: 0 }, true); pushed.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
            pushed.setLinvel({ x: 0, y: 0, z: 0 }, true); pushed.setAngvel({ x: x * NUDGE, y: 0, z: z * NUDGE }, true);
            const n0 = pushed.worldCom();
            for (let i = 0; i < 120; i++) pw.step();
            n.drop = Math.max(n.drop, n0.y - pushed.worldCom().y); n.tipDeg = Math.max(n.tipDeg, tiltOf(pushed.rotation()));
          }
          if (!best || n.drop < best.drop) best = n;
          if (pw !== world) pw.free();
        }
        res.nudge.drop = best!.drop; res.nudge.tipDeg = best!.tipDeg;
      }
      out.push(res);
    }
    world.free();
  }
  return out;
}

/** Centre of mass and weight of one part: the volume centroid of a closed mesh (divergence
 * theorem), or the centre and volume of its box for an open one (a plane, a lathe bowl). */
function massOf(b: Body): { c: THREE.Vector3; w: number } {
  const size = b.box.getSize(new THREE.Vector3()), boxW = Math.max(1e-9, size.x * size.y * size.z);
  if (!isClosed(b.geometry)) return { c: b.box.getCenter(new THREE.Vector3()), w: boxW };
  const v = worldVerts(b), idx = indices(b), c = new THREE.Vector3(); let vol = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = 3 * idx[t], p = 3 * idx[t + 1], q = 3 * idx[t + 2];
    const d = (v[a] * (v[p + 1] * v[q + 2] - v[p + 2] * v[q + 1]) - v[a + 1] * (v[p] * v[q + 2] - v[p + 2] * v[q]) + v[a + 2] * (v[p] * v[q + 1] - v[p + 1] * v[q])) / 6;
    vol += d; c.x += d * (v[a] + v[p] + v[q]) / 4; c.y += d * (v[a + 1] + v[p + 1] + v[q + 1]) / 4; c.z += d * (v[a + 2] + v[p + 2] + v[q + 2]) / 4;
  }
  return Math.abs(vol) > 1e-12 ? { c: c.divideScalar(vol), w: Math.abs(vol) } : { c: b.box.getCenter(new THREE.Vector3()), w: boxW };
}

/** Piles are checked as a whole too: six boxes, each 40% past the one below, pass one by one
 * while the tower falls. At every level of a pile, the combined centre of
 * mass of an object and everything resting on it, transitively, must lie over the region where
 * that object is held up: the overlap, in plan, of its box with the boxes of what it rests on (its
 * own footprint on the ground), 2 mm in from the edge. A static check, not a simulation: a pile
 * simulated as moving convex hulls false-alarmed on a bowl, a ring stack and a lamp. Boxes in plan
 * are generous for turned objects, so a pile of turned pieces may pass when it should not. */
function pileCheck(facts: Facts, byAsm: Map<string, Body[]>, list: string[]): { base: string; load: string[]; beyond: number }[] {
  const fact = new Map(facts.objects.map(o => [o.id, o]));
  const tested = new Set(list);
  const riders = new Map<string, Set<string>>(), under = new Map<string, Set<string>>();
  // An object resting on more than one other object (a ceiling on four walls, a shelf board on two
  // sides) is not the load of any one of them: it is judged itself, against all of them, by the
  // settle test. Counted whole on each wall, a closed room's ceiling made every wall a toppling
  // pile (found in review).
  const holders = new Map<string, Set<string>>();
  for (const [asm, members] of byAsm) for (const m of members) for (const id of fact.get(m.id)!.restsOn) {
    const s = id === 'ground' ? 'ground' : fact.get(id)?.assembly;
    if (!s || s === asm || s === 'ground') continue;
    if (!holders.has(asm)) holders.set(asm, new Set()); holders.get(asm)!.add(s);
  }
  for (const [asm, members] of byAsm) for (const m of members) for (const id of fact.get(m.id)!.restsOn) {
    const s = id === 'ground' ? 'ground' : fact.get(id)?.assembly;
    if (!s || s === asm) continue;
    if (!under.has(asm)) under.set(asm, new Set()); under.get(asm)!.add(id === 'ground' ? 'ground' : id);
    if (s !== 'ground' && tested.has(asm) && (holders.get(asm)?.size ?? 0) <= 1) { if (!riders.has(s)) riders.set(s, new Set()); riders.get(s)!.add(asm); }
  }
  const boxOf = (asm: string) => { const b = new THREE.Box3(); for (const m of byAsm.get(asm)!) b.union(m.box); return b; };
  const mass = new Map<string, { c: THREE.Vector3; w: number }>();
  const massOfAsm = (asm: string) => {
    let r = mass.get(asm); if (r) return r;
    const c = new THREE.Vector3(); let w = 0;
    for (const m of byAsm.get(asm)!) { const p = massOf(m); c.addScaledVector(p.c, p.w); w += p.w; }
    r = { c: c.divideScalar(Math.max(w, 1e-12)), w }; mass.set(asm, r); return r;
  };
  const failures: { base: string; load: string[]; beyond: number; y: number }[] = [];
  for (const base of list) {
    if (!riders.has(base)) continue;
    const load = [base];
    for (let i = 0; i < load.length; i++) for (const r of riders.get(load[i]) ?? []) if (!load.includes(r)) load.push(r);
    const c = new THREE.Vector3(); let w = 0;
    for (const a of load) { const m = massOfAsm(a); c.addScaledVector(m.c, m.w); w += m.w; }
    c.divideScalar(Math.max(w, 1e-12));
    // Where the base is held up, in plan: rectangles, combined into their convex hull.
    const own = boxOf(base), pts: [number, number][] = [];
    for (const id of under.get(base) ?? []) {
      const s = id === 'ground' ? own : byAsm.get(fact.get(id)!.assembly)!.find(b => b.id === id)!.box.clone().expandByScalar(CONTACT);
      const x0 = Math.max(own.min.x, s.min.x), x1 = Math.min(own.max.x, s.max.x), z0 = Math.max(own.min.z, s.min.z), z1 = Math.min(own.max.z, s.max.z);
      if (x1 >= x0 && z1 >= z0) pts.push([x0, z0], [x1, z0], [x1, z1], [x0, z1]);
    }
    const beyond = outsideBy(pts, c.x, c.z);
    if (beyond > -CONTACT) failures.push({ base, load, beyond: Math.max(0, beyond), y: own.min.y });
  }
  // One message per pile, at its lowest failing level.
  failures.sort((a, b) => a.y - b.y);
  const covered = new Set<string>(), out: { base: string; load: string[]; beyond: number }[] = [];
  for (const f of failures) { if (covered.has(f.base)) continue; f.load.forEach(a => covered.add(a)); out.push({ base: f.base, load: f.load, beyond: f.beyond }); }
  return out;
}

/** Signed distance of a point outside the convex hull of `pts` in plan (negative inside). */
function outsideBy(pts: [number, number][], x: number, z: number): number {
  if (pts.length < 3) return Infinity;
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: [number, number][]) => { const h: [number, number][] = []; for (const p of list) { while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 1e-12) h.pop(); h.push(p); } h.pop(); return h; };
  const hull = [...half(pts), ...half([...pts].reverse())];
  if (hull.length < 3) return Infinity;
  let d = -Infinity;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L > 1e-9) d = Math.max(d, -cross(a, b, [x, z]) / L);
  }
  return d;
}

/** Parts of one group must form one connected piece (contact or overlap). */
export function connectedGate(arm: Arm, facts: Facts, bodies: Body[], allowed: Allowed): GateResult {
  const items: Item[] = [];
  const byAsm = new Map<string, Body[]>();
  for (const b of bodies) if (b.finite && !b.backdrop) { if (!byAsm.has(b.assembly)) byAsm.set(b.assembly, []); byAsm.get(b.assembly)!.push(b); }
  const linked = new Map<string, string[]>();
  for (const p of [...facts.contacts, ...facts.penetrations]) { (linked.get(p.a) ?? linked.set(p.a, []).get(p.a)!).push(p.b); (linked.get(p.b) ?? linked.set(p.b, []).get(p.b)!).push(p.a); }
  for (const [asm, members] of byAsm) {
    // A scatter is hundreds of separate things (a trunk layer and a crown layer): nothing joins them, or should.
    if (members.length < 2 || members.every(m => SCATTER.has(m.mesh))) continue;
    const ids = new Set(members.map(m => m.id)), seen = new Set<string>(), parts: string[][] = [];
    // What the kit made as one thing is one piece, however many meshes it has.
    const made = new Map<string, string[]>(); { const by = new Map<unknown, string[]>(); for (const m of members) { const w = wholeOf(m.mesh); if (w) (by.get(w) ?? by.set(w, []).get(w)!).push(m.id); } for (const l of by.values()) for (const id of l) made.set(id, l); }
    for (const m of members) {
      if (seen.has(m.id)) continue;
      const part: string[] = [], stack = [m.id]; seen.add(m.id);
      while (stack.length) { const id = stack.pop()!; part.push(id); for (const n of [...(linked.get(id) ?? []), ...(made.get(id) ?? [])]) if (ids.has(n) && !seen.has(n)) { seen.add(n); stack.push(n); } }
      parts.push(part);
    }
    if (parts.length < 2) continue;
    parts.sort((a, b) => b.length - a.length);
    const main = parts[0].map(id => members.find(m => m.id === id)!);
    for (const part of parts.slice(1)) {
      if (part.every(id => allowed('connected', [id]) ) || allowed('connected', [asm])) continue;
      let best = Infinity, near = '', pair: [Body, Body] | null = null;
      for (const id of part) { const b = members.find(m => m.id === id)!; const n = nearestOf(b, main, best); if (n.body) { best = n.distance; near = n.body.id; pair = [b, n.body]; } }
      // How far is not enough to go on: a chimney was moved six times, never towards its roof.
      const way = pair ? wayTo(...pair) : null, meshes = part.map(id => members.find(m => m.id === id)!), frames = way ? meshes.map(b => frameFor(arm.scene, b.id, [b.mesh])) : [], frame = frames.every(f => f && f.world.equals(frames[0]!.world)) ? frames[0] ?? null : null, r3 = (n: number) => +n.toFixed(Math.abs(n) < 0.1 ? 4 : 3) || 0;
      items.push({ msg: `${asm}: ${part.join(', ')} ${part.length > 1 ? 'are' : 'is'} not connected to the rest of ${asm} (${mm(best)} gap to ${near}${way ? `; moving ${part.length > 1 ? 'them' : 'it'} by [${way.toArray().map(r3).join(', ')}] closes it${frameNote(frame, way)}` : ''}). Attach it, take it out of the group if it is a separate object, or declare arm.allow.detached(${part[0]}, reason).`, ids: part });
    }
  }
  return fail('connected', items);
}
