// Solved shots: the program names a subject, a framing and a fill;
// the harness searches the camera's direction and distance against measured terms.
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import { Meter, meshesUnder, silhouettePoints, defaultSubject } from './meter.ts';
import { minimizeBox, bisect, rng } from '../shared/optim.ts';
import { bodies, inside, isBackdropMesh, normaliseId, type Body } from './sense.ts';
import { COUNTRY, GROWN, LAID, LIVES, STREWN, WATER, type Country } from './marks.ts';
import { mended } from './mend.ts';

export type Framing = 'front' | 'three-quarter' | 'side' | 'back' | 'high' | 'low' | 'top';
type Span = [number, number];
/** Preferred and allowed angles in degrees: azimuth about the subject's front (+Z), positive towards
 * its +X side; elevation above the horizontal through the aim point. Mirrored framings are searched
 * on both sides. Guesses from common photographic practice. */
export const FRAMINGS: Record<Framing, { pref: { az: Span; el: Span }; hard: { az: Span; el: Span }; mirror: boolean }> = {
  front: { pref: { az: [-10, 10], el: [5, 20] }, hard: { az: [-35, 35], el: [-5, 40] }, mirror: false },
  'three-quarter': { pref: { az: [30, 55], el: [10, 30] }, hard: { az: [15, 75], el: [0, 50] }, mirror: true },
  side: { pref: { az: [80, 100], el: [5, 20] }, hard: { az: [60, 120], el: [-5, 40] }, mirror: true },
  back: { pref: { az: [170, 190], el: [5, 25] }, hard: { az: [145, 215], el: [-5, 45] }, mirror: false },
  high: { pref: { az: [25, 60], el: [40, 60] }, hard: { az: [0, 90], el: [30, 75] }, mirror: true },
  low: { pref: { az: [20, 50], el: [-15, 0] }, hard: { az: [0, 80], el: [-30, 5] }, mirror: true },
  // Seen from above, the subject's front faces the bottom of the frame unless something is in the way.
  top: { pref: { az: [0, 0], el: [80, 88] }, hard: { az: [-180, 180], el: [65, 89] }, mirror: false },
};
/** The angles from which somebody standing before it sees a thing that is larger than they are: from the height of their eyes, or from a little higher before something wide, so that the ground it stands on is seen too. What stands on a rise says how far below its foot the land is. */
function standing(base: (typeof FRAMINGS)[Framing], spec: ShotSpec, objs: THREE.Object3D[], land: boolean): (typeof FRAMINGS)[Framing] {
  const box = new THREE.Box3(); for (const m of meshesUnder(objs)) box.expandByObject(m); if (box.isEmpty()) return base;
  const s = box.getSize(new THREE.Vector3()), d = Math.max(s.y / 2, Math.hypot(s.x, s.z) * 0.42) / (Math.tan(deg(fovFor(spec.lens) / 2)) * spec.fill) + Math.min(s.x, s.z) / 2, eye = 1.75 + 0.11 * Math.max(0, Math.max(s.x, s.y, s.z) - 7) - 0.8 * Math.max(...objs.map(o => o.userData.armatureSeen as number)), el = THREE.MathUtils.radToDeg(Math.asin(Math.max(-0.4, Math.min(0.4, (eye - s.y / 2) / d))));
  return { ...base, pref: { az: base.pref.az, el: [el - 0.3, el + 0.8] }, hard: { az: base.hard.az, el: [el - 0.8, el + (land ? 20 : 5)] } };
}
/** In a described land the eye is at about the height of what it looks at: from above there is no sky, no wood and no distance in the picture. */
const LEVEL: Partial<Record<Framing, { pref: Span; hard: Span }>> = { front: { pref: [2, 7], hard: [-2, 24] }, 'three-quarter': { pref: [3, 9], hard: [0, 28] }, side: { pref: [2, 7], hard: [-2, 24] }, back: { pref: [3, 9], hard: [-2, 26] } };
/** The framing's angles, or the ones the program asked for in their place. */
function framingOf(spec: ShotSpec, land = false, objs: THREE.Object3D[] = []): (typeof FRAMINGS)[Framing] {
  // A building is looked at from where people stand, not from above it as a cup is.
  const g = FRAMINGS[spec.framing], l = land ? LEVEL[spec.framing] : undefined, stood = objs.length > 0 && objs.every(o => typeof o.userData.armatureSeen === 'number') && !['high', 'low', 'top'].includes(spec.framing);
  const f = stood ? standing(g, spec, objs, land) : l ? { ...g, pref: { ...g.pref, el: l.pref }, hard: { ...g.hard, el: l.hard } } : g, a = spec.from; if (!a || (a.side === undefined && a.height === undefined)) return f;
  const near = (v: number | undefined, d: number, was: Span): Span => (v === undefined ? was : [v - d, v + d]);
  return { pref: { az: near(a.side, 1, f.pref.az), el: near(a.height, 1, f.pref.el) }, hard: { az: near(a.side, 6, f.hard.az), el: near(a.height, 4, f.hard.el) }, mirror: a.side === undefined && f.mirror };
}
/** Vertical field of view for a full-frame equivalent focal length (24 mm sensor height). */
export const fovFor = (lens: number) => THREE.MathUtils.radToDeg(2 * Math.atan(12 / lens));
const SEARCH_PX = 96, REPORT_PX = 256, CLEARANCE = 0.05;
const v3 = (p: THREE.Vector3) => `${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}`;
const deg = THREE.MathUtils.degToRad;

export interface ShotSpec {
  name: string; camera: THREE.PerspectiveCamera; subject: (THREE.Object3D | string)[] | null;
  framing: Framing; fill: number; lens: number; solved?: ShotResult;
  /** Which of the subject's own axes is its front (default +z); a model often builds facing -Z,
   * the way three.js cameras look. */
  front: Axis;
  /** The direction the program asked for, in degrees: side round from the subject's front towards its +X, height above level. */
  from?: { side?: number; height?: number };
  /** A photograph (photo()): the viewer stands at +Z whichever way the subject faces; the camera is held where a photographer would
   * hold it for a thing of that size; the picture's own shape is what it fills; and what looks to one side has room before it. */
  photo?: { /** The side it was asked for from, where that was a word. */ asked?: string; view: View; shape: number; lead?: [number, number]; /** Points that have to be seen as well: what the request names beside what the picture is of (the fire of a room, somebody at a window). */ seen?: THREE.Vector3[]; /** It lives: it is met at its own height, however small, with what is behind it behind it. */ alive?: boolean; /** Nobody said how much of the picture it fills. */ open?: boolean; /** Nor what stands where in it (at), nor with what lens. */ loose?: { at: boolean; lens: boolean }; /** How far down the rock it stands on is seen, in metres. */ below?: number;
    /** The picture's lower edge cuts its subject here: a head and shoulders, a half figure. */ crop?: Crop };
}
export type View = 'eye' | 'low' | 'high' | 'above' | number;
/** The height a subject is cut at, and, for a head and shoulders, how far from its middle it is looked at: an arm held out is let go past the edge. */
export interface Crop { y: number; about?: [number, number]; reach?: number }
/** A flower is its head: what lies further down its stem is in the picture too, but does not say how large the picture is. */
function headed(points0: THREE.Vector3[], objs: THREE.Object3D[]): THREE.Vector3[] { /* and with what makes it out: the wall under one that leaps over it, the hole that one looks out of */ const also = objs.flatMap(o => (o.userData.armatureFramed as THREE.Vector3[] | undefined) ?? []), points = also.length ? [...points0, ...also.flatMap(p => [p, p, p, p])] : points0; /* With what sits on it: that is no lower. */ const lows = objs.map(o => o.userData.armatureFrameLow as number | undefined), flower = lows.filter(v => v !== undefined); if (!flower.length) return points; const low = Math.min(...objs.map((o, i) => lows[i] ?? new THREE.Box3().setFromObject(o).min.y), ...flower); const above = points.filter(p => p.y >= low); if (above.length < 60) return points; const tall = Math.max(...above.map(p => p.y)) - low; return [...above, ...above.filter(p => p.y < low + 0.4 * tall).map(p => new THREE.Vector3(p.x, low, p.z))]; }
/** What of a subject is framed: all of it, or what is above the cut, which goes down to it. */
function framed(points: THREE.Vector3[], crop?: Crop): THREE.Vector3[] {
  if (!crop) return points; const { y, about, reach } = crop, up = points.filter(p => p.y >= y && (!about || !reach || Math.hypot(p.x - about[0], p.z - about[1]) < reach)); if (up.length < 8) return points;
  const tall = Math.max(...up.map(p => p.y)) - y; return [...up, ...up.filter(p => p.y < y + 0.25 * tall).map(p => new THREE.Vector3(p.x, y, p.z))];
}
export type Axis = '+x' | '-x' | '+z' | '-z';
export interface ShotResult {
  az: number; el: number; distance: number; fill: number; coverage: number; occlusion: number;
  occluders: { id: string; share: number }[]; cropped: number; clearance: number; evaluations: number;
  problems: string[]; lines: string[]; cost: number; position: THREE.Vector3; aim: THREE.Vector3;
}
/** Extra terms from the rest of the program: visible claims and objectives on this camera, and
 * relations drawn in its frame. Each returns a cost of 0 when satisfied. */
export interface ShotTerms {
  soft: { label: string; cost: (m: { counts: Map<THREE.Object3D, number>; pixels: number; camera: THREE.Camera }) => number }[];
  /** Must hold. `unmet` says, on the final camera, why it does not (null when it holds). */
  hard: { label: string; cost: (m: { counts: Map<THREE.Object3D, number>; pixels: number; camera: THREE.Camera }) => number; unmet?: (m: { counts: Map<THREE.Object3D, number>; pixels: number; camera: THREE.Camera }) => string | null }[];
}

/** How far above level a photographer looks down on it: a small thing from above, an animal or a person from its own height, a building
 * from where somebody stands. */
/** `over`: what is broad and low, a crab, a coiled snake, is seen from this much above it: level with it only its front would show, and what it stands on would hide that. */
function heightFor(view: View, box: THREE.Box3, away: number, alive = false, over = 0): number {
  if (typeof view === 'number') return view; if (view === 'high') return 24; if (view === 'above') return 52;
  const h = box.max.y - box.min.y, up = (y: number) => THREE.MathUtils.radToDeg(Math.atan2(y - h / 2, Math.max(1e-3, away)));
  const eye = alive && h < 1.2 ? 4.5 : h < 0.4 ? 16 - 20 * Math.max(0, h - 0.2) : h < 4 ? Math.max(3.5, up(h * 0.72)) : Math.max(-14, up(2.1)); return view === 'low' ? Math.max(-16, Math.min(eye, 0) - 5, over ? 0.4 * over : -16) : Math.max(eye, over || -90);
}

export function resolveObjects(arm: Arm, list: (THREE.Object3D | string)[], what: string): THREE.Object3D[] {
  return list.map(t => {
    if (t instanceof THREE.Object3D) return t;
    const id = normaliseId(String(t)); let hit: THREE.Object3D | undefined;
    arm.scene.traverse(o => { if (!hit && o.name === id) hit = o; });
    if (!hit) throw new Error(`${what}: no object named "${id}"`);
    return hit;
  });
}
export function subjectOf(arm: Arm, spec: ShotSpec): THREE.Object3D[] { return spec.subject ? resolveObjects(arm, spec.subject, `shot "${spec.name}" subject`) : defaultSubject(arm); }
export const subjectLabel = (objs: THREE.Object3D[]) => (objs.length === 1 ? objs[0].name || 'the subject' : objs.length <= 3 ? objs.map(o => o.name || '?').join(' + ') : `${objs.length} objects`);

/** The subject's front: the given axis of its own frame when it is one object, else that world axis.
 * Flattened to the ground. */
function frontOf(objs: THREE.Object3D[], axis: Axis = '+z'): THREE.Vector3 {
  const local = new THREE.Vector3(axis[1] === 'x' ? 1 : 0, 0, axis[1] === 'z' ? 1 : 0).multiplyScalar(axis[0] === '-' ? -1 : 1);
  // What was made already turned (its corners stand where they are in the scene) says itself which way it faces.
  const turned = objs.length ? objs[0].userData.armatureFacing as number | undefined : undefined, f = turned !== undefined ? local.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(turned)) : objs.length === 1 ? local.transformDirection(objs[0].matrixWorld) : local;
  f.y = 0; return f.lengthSq() < 1e-6 ? new THREE.Vector3(0, 0, 1) : f.normalize();
}

/** Projects a cloud of points for a camera at `eye` looking at `aim` (as Object3D.lookAt does). */
class Projector {
  readonly xs: Float64Array; readonly ys: Float64Array; readonly zs: Float64Array;
  constructor(points: THREE.Vector3[]) { this.xs = new Float64Array(points.map(p => p.x)); this.ys = new Float64Array(points.map(p => p.y)); this.zs = new Float64Array(points.map(p => p.z)); }
  /** Normalised device box of the points, or null when any point is behind the near plane. */
  box(eye: THREE.Vector3, aim: THREE.Vector3, t: number, shape = 1, cropped = false) {
    const z = eye.clone().sub(aim).normalize(), x = new THREE.Vector3(0, 1, 0).cross(z);
    if (x.lengthSq() < 1e-12) x.set(1, 0, 0); x.normalize();
    const y = z.clone().cross(x);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < this.xs.length; i++) {
      const qx = this.xs[i] - eye.x, qy = this.ys[i] - eye.y, qz = this.zs[i] - eye.z;
      const depth = -(qx * z.x + qy * z.y + qz * z.z); if (depth < 1e-3) return null;
      const u = (qx * x.x + qy * x.y + qz * x.z) / (depth * t * Math.max(1, shape)), v = ((qx * y.x + qy * y.y + qz * y.z) / (depth * t)) * Math.min(1, shape);
      if (u < minX) minX = u; if (u > maxX) maxX = u; if (v < minY) minY = v; if (v > maxY) maxY = v;
    }
    return { fill: Math.max((maxX - minX) / 2, (maxY - minY) / 2), cx: (minX + maxX) / 2, cy: cropped ? minY + 1.01 : (minY + maxY) / 2, edge: Math.max(-minX, maxX, cropped ? 0 : -minY, maxY), x, y };
  }
}

function direction(front: THREE.Vector3, az: number, el: number): THREE.Vector3 {
  const h = Math.atan2(front.x, front.z) + deg(az), e = deg(el);
  return new THREE.Vector3(Math.sin(h) * Math.cos(e), Math.sin(e), Math.cos(h) * Math.cos(e));
}

/** Place the camera along `dir` from the subject so that it fills `fill` of the frame, centred.
 * Distance by bisection on the projected points; aim moved to centre them (no renders). */
function frame(P: Projector, centre: THREE.Vector3, radius: number, dir: THREE.Vector3, fill: number, t: number, shape = 1, lead: [number, number] = [0, 0], cropped = false) {
  const aim = centre.clone(), eye = new THREE.Vector3();
  let d = radius / Math.max(0.05, Math.sin(Math.atan(t)));
  for (let k = 0; k < 3; k++) {
    // On the log of the distance: 26 halvings of a 1:20,000 range leave under 0.02% error.
    d = Math.exp(bisect(ld => { const b = P.box(eye.copy(aim).addScaledVector(dir, Math.exp(ld)), aim, t, shape, cropped); return b ? b.fill : 1e9; }, fill, Math.log(radius * 0.02), Math.log(radius * 400 + 1), false, 26));
    const b = P.box(eye.copy(aim).addScaledVector(dir, d), aim, t, shape, cropped), cx = b ? b.cx - lead[0] : 0, cy = b ? b.cy - (cropped ? 0 : lead[1]) : 0;
    if (!b || (Math.abs(cx) < 0.003 && Math.abs(cy) < 0.003)) break;
    aim.addScaledVector(b.x, cx * t * Math.max(1, shape) * d).addScaledVector(b.y, (cy * t * d) / Math.min(1, shape));
  }
  const b = P.box(eye.copy(aim).addScaledVector(dir, d), aim, t, shape, cropped);
  return { aim, eye: eye.clone(), d, fill: b ? b.fill : Infinity, edge: b ? b.edge : Infinity };
}

/** Closest surface to a point, and whether it is inside a closed solid. */
function clearance(solids: Body[], p: THREE.Vector3): { distance: number; inside: string | null } {
  let best = Infinity; const target = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 } as never as { point: THREE.Vector3 };
  const local = new THREE.Vector3(), inv = new THREE.Matrix4();
  for (const b of solids) {
    if (b.box.distanceToPoint(p) >= best) continue;
    inv.copy(b.matrix).invert(); local.copy(p).applyMatrix4(inv);
    const hit = b.bvh.closestPointToPoint(local, target as never) as { point: THREE.Vector3 } | null;
    if (hit) best = Math.min(best, hit.point.clone().applyMatrix4(b.matrix).distanceTo(p));
  }
  for (const b of solids) if (b.box.containsPoint(p) && inside(b, p)) return { distance: best, inside: b.id };
  return { distance: best, inside: null };
}

/** The camera a model types without the solver: the auto camera's world direction, aimed at the
 * subject's box centre, at the distance where its bounding sphere fits the field of view. */
export function defaultPose(camera: THREE.PerspectiveCamera, subject: THREE.Object3D[], lens: number): void {
  const pts = silhouettePoints(meshesUnder(subject));
  const box = new THREE.Box3().setFromPoints(pts.length ? pts : [new THREE.Vector3()]), c = box.getCenter(new THREE.Vector3());
  const r = Math.max(0.01, ...pts.map(p => p.distanceTo(c)));
  camera.fov = fovFor(lens); camera.aspect = 1;
  const d = r / Math.sin(deg(camera.fov / 2));
  camera.position.copy(c).add(new THREE.Vector3(1, 0.7, 1.2).normalize().multiplyScalar(d));
  camera.near = Math.max(0.01, r / 100); camera.far = d + r * 20;
  camera.up.set(0, 1, 0); camera.lookAt(c); camera.updateMatrixWorld(true); camera.updateProjectionMatrix();
}

/** The aimed rule at the asked fill (review, question 2): the fixed default's world direction,
 * aimed at the subject, at the distance that gives the shot's fill, centred. No search. */
export function aimedAtFill(camera: THREE.PerspectiveCamera, subject: THREE.Object3D[], lens: number, fill: number): void {
  const pts = silhouettePoints(meshesUnder(subject), 1500), P = new Projector(pts);
  const box = new THREE.Box3().setFromPoints(pts.length ? pts : [new THREE.Vector3()]), c = box.getCenter(new THREE.Vector3());
  const r = Math.max(0.005, ...pts.map(p => p.distanceTo(c)));
  camera.fov = fovFor(lens); camera.aspect = 1;
  const f = frame(P, c, r, new THREE.Vector3(1, 0.7, 1.2).normalize(), fill, Math.tan(deg(camera.fov / 2)));
  camera.position.copy(f.eye); camera.near = Math.max(0.01, 0.25 * f.d); camera.far = f.d * 20 + r * 20;
  camera.up.set(0, 1, 0); camera.lookAt(f.aim); camera.updateMatrixWorld(true); camera.updateProjectionMatrix();
}

/** A view over a described land: from where somebody stands in it, a little way back from its middle, to the horizon. `side` turns the eye round the middle, `height` lifts it. */
export function overlook(cam: THREE.PerspectiveCamera, height: Country, lens: number, side = 0, up = 0): { position: THREE.Vector3; aim: THREE.Vector3 } {
  height.alone();
  // Water in the middle is what there is to see: the view stands back from its shore and looks down on it a little.
  const sx = Math.sin(deg(side)), sz = Math.cos(deg(side)), fall = height.drop()?.tall ?? 0; if (fall) { const d = 2.3 * fall + 18; cam.fov = fovFor(lens); cam.near = 0.05; cam.far = 6000; cam.position.set(sx * d, -0.45 * fall + d * Math.tan(deg(Math.max(0, up))), sz * d); const aim = new THREE.Vector3(0, -0.32 * fall, 0); cam.up.set(0, 1, 0); cam.lookAt(aim); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return { position: cam.position.clone(), aim }; }   // it is seen from over what it falls to
  // From high up, but not so steeply that the sky and what stands on the far side are cut off, unless that is asked for in degrees.
  // In a cave the view is from within it, as far back as it is wide, and up as far as takes in the light in its roof.
  const hall = height.hall?.() ?? null; if (hall) { const r = height.reach(sx, sz), d = Math.max(Math.min(20, Math.max(3.2, 0.62 * hall.wide + 2.5)), r ? r * 1.12 + 1.5 : 0), x = sx * d, z = sz * d, y = Math.max(height.over(x, z), height.over(x * 0.6, z * 0.6) - 0.3) + Math.min(1.65, 0.6 * hall.high), half = fovFor(lens) / 2, top = THREE.MathUtils.radToDeg(Math.atan2(hall.high - y, d)), tilt = up ? -Math.min(30, up) * 0.6 : Math.max(-3, Math.min(13, top - (hall.above ? 0.62 : 0.95) * half)), aim = new THREE.Vector3(-x * 0.6, y + 1.6 * d * Math.tan(deg(tilt)), -z * 0.6); cam.fov = fovFor(lens); cam.near = 0.05; cam.far = 6000; cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.lookAt(aim); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return { position: cam.position.clone(), aim }; }
  const put = (x: number, y: number, z: number, aim: THREE.Vector3, tan: number): { position: THREE.Vector3; aim: THREE.Vector3 } => { cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tan)); cam.near = 0.05; cam.far = 9000; cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.lookAt(aim); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return { position: cam.position.clone(), aim }; };
  // One great form is seen whole: with its foot in the lower part of the picture, its top well under the upper edge and sky over it. Where no lens was said, the lens is the one for that. Into a hole one looks from its edge.
  const great = height.great?.() ?? null; if (great) {
    const { top, foot, mid, R } = great, away = Math.hypot(mid[0], mid[1]) || 1, wx = mid[0] / away, wz = mid[1] / away; if (great.hole) { const edge = away - 1.03 * R, x = wx * (edge - 0.1 * R), z = wz * (edge - 0.1 * R), y = height.over(x, z) + 1.65 + (0.22 + 0.012 * Math.max(0, up)) * R, t = Math.tan(deg(fovFor(lens) / 2)); /* the far edge in the upper part, with sky over it */ const down = -Math.atan2(y - height(mid[0] + wx * R, mid[1] + wz * R), 2.1 * R) - 0.5 * Math.atan(t); return put(x, y, z, new THREE.Vector3(x + wx * R, y + R * Math.tan(down), z + wz * R), t); }
    const y = height.over(0, 0) + 1.65 + (up > 0 ? 0.35 * great.tall * Math.sin(deg(Math.min(60, up))) : 0), el = Math.atan2(top[1] - y, Math.hypot(top[0], top[2])), low = Math.atan2(foot[1] - y, Math.hypot(foot[0], foot[2])), span = Math.max(0.05, el - low), half = lens === 30 ? Math.max(deg(4), Math.min(deg(27), Math.max(span / 1.08, Math.atan((1.04 * R) / away) / 1.42))) : deg(fovFor(lens) / 2), tilt = Math.max(Math.min(el - 0.56 * half, low + 0.8 * half), el - 0.92 * half); return put(0, y, 0, new THREE.Vector3(wx * away, y + away * Math.tan(tilt), wz * away), Math.tan(half)); }
  // An island is seen from the water off it, all of it.
  const isle = height.isle?.() ?? null; if (isle) { const t = Math.tan(deg(fovFor(lens) / 2)), d = 0.4 * isle.R + Math.max(isle.R / (1.12 * t), (0.8 * isle.high + 6) / t), y = isle.level + 1.7 + 0.03 * d + d * Math.tan(deg(Math.max(0, Math.min(60, up)))); return put(sx * d, y, sz * d, new THREE.Vector3(0, isle.level + 0.35 * isle.high + 0.06 * d - 0.3 * (y - isle.level), 0), t); }
  // A great wave is looked at from the water before it, near its surface, with where it curls over in the middle.
  const wave = height.wave?.() ?? null; if (wave) { const w = THREE.MathUtils.radToDeg(wave.way), H = wave.high, off = Math.max(-50, Math.min(50, ((((side - w + 540) % 360) + 360) % 360) - 180)), a = deg(w + off), l = [0, 1, 2].map(i => 0.45 * wave.lip[0][i] + 0.55 * wave.lip[1][i]), half = Math.tan(deg(fovFor(lens) / 2)), d = (1.02 * H) / half + 0.8 * H, x = l[0] + Math.sin(a) * d, z = l[2] + Math.cos(a) * d, y = Math.max(wave.level + 0.32 * H + 0.4, height.over(x, z) + 0.4) + d * Math.tan(deg(Math.max(0, Math.min(50, up)))), aim = new THREE.Vector3(l[0], wave.level + 0.55 * H, l[2]); cam.fov = fovFor(lens); cam.near = 0.05; cam.far = 6000; cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.lookAt(aim); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return { position: cam.position.clone(), aim }; }
  // Before the mouth of a tunnel, as far off as takes in the wall round it.
  const mouth = height.mouth?.() ?? null; if (mouth) { const w = THREE.MathUtils.radToDeg(mouth.way), off = Math.max(-55, Math.min(55, ((((side - w + 540) % 360) + 360) % 360) - 180)), a = deg(w + off), half = Math.tan(deg(fovFor(lens) / 2)), d = Math.max(1.5 * mouth.half + 1.1 * mouth.high, 1.25 * mouth.high) / half + 2, x = mouth.x + Math.sin(a) * d, z = mouth.z + Math.cos(a) * d, y = Math.max(height(x, z), height((x + mouth.x) / 2, (z + mouth.z) / 2) - 0.5) + 1.65 + d * Math.tan(deg(Math.max(0, Math.min(50, up)))), aim = new THREE.Vector3(mouth.x, Math.max(1.4, 0.62 * mouth.high), mouth.z); cam.fov = fovFor(lens); cam.near = 0.05; cam.far = 6000; cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.lookAt(aim); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return { position: cam.position.clone(), aim }; }
  // Steps, and what else is known by how it lies, are looked at from over the uppermost of them, down on their treads.
  const lift = height.lift?.(sx, sz) ?? null; if (lift) { const near = lift.back ?? 10, x = sx * near, z = sz * near, y = Math.max(height.over(x, z), height.over(0, 0)) + 1.65 + lift.up, ax = -sx * (lift.far - 10), az = -sz * (lift.far - 10); return put(x, y, z, new THREE.Vector3(ax, (lift.on ?? height.over(ax, az)) + 0.14 * lift.far, az), Math.tan(deg(fovFor(Math.min(lens, 40)) / 2))); }
  const r = height.reach(sx, sz), d = r ? r * 1.15 + 4 : 13, x = sx * d, z = sz * d, tilt = up > 30 ? Math.min(60, up) : Math.min(Math.max(0, up), 0.16 * fovFor(lens)), rise = d * Math.tan(deg(tilt)); let y = (r ? height(x, z) + 0.06 * d : /* Over a canal one stands on a bridge. */ Math.max(height(x, z), height(x * 0.7, z * 0.7) - 0.4, height.over(x, z) > height(x, z) ? height.over(x, z) + 1 : -Infinity)) + 1.65 + (r ? rise : d * Math.tan(deg(Math.max(0, Math.min(60, up)))));
  // Over a field of something tall one looks from a bank beside it, not from among its stems.
  const crop = height.crop?.() ?? 0; if (!r && crop > 0.9 && crop < 4) y = Math.max(y, height(x, z) + 1.18 * crop + 0.55);
  const aim = r ? new THREE.Vector3(0, y - 0.09 * d - 0.92 * rise, 0) : new THREE.Vector3(-x * 0.6, Math.max(y - 1.65 + 1.9 - up * 0.12, height(0, 0) + 0.2), -z * 0.6);
  // The crowns of what stands on the far side come within the picture, the water before them stays in it.
  const tops = r ? height.tops() : 0; if (tops) { y = Math.min(y, height.over(0, 0) + 2 + 0.08 * d + (up ? 0.09 * d : 0)); const D = d + r + 5, half = fovFor(lens) / 2, top = THREE.MathUtils.radToDeg(Math.atan2(tops + height(-sx * (r + 5), -sz * (r + 5)) - y, D)), shore = -THREE.MathUtils.radToDeg(Math.atan2(y - height.over(0, 0), d + r)); aim.set(0, y + d * Math.tan(deg(Math.max(-24, Math.min(top - 0.8 * half, shore + 0.5 * half)))), 0); }
  cam.fov = fovFor(lens); cam.near = 0.05; cam.far = 6000; cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.lookAt(aim); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return { position: cam.position.clone(), aim };
}
export function solveShot(arm: Arm, meter: Meter, spec: ShotSpec, terms: ShotTerms, budget: number, search: 'cmaes' | 'random' = 'cmaes'): ShotResult {
  const cam = spec.camera, objs = subjectOf(arm, spec), subject = meshesUnder(objs), country = objs.length ? COUNTRY.get(objs[0]) : undefined;
  if (country && objs.length === 1) { cam.aspect = 1; const v = overlook(cam, country, spec.lens, spec.from?.side ?? 0, spec.from?.height ?? (spec.framing === 'high' || spec.framing === 'top' ? 22 : 0)); return { az: spec.from?.side ?? 0, el: 0, distance: v.position.length(), fill: spec.fill, coverage: 1, occlusion: 0, occluders: [], cropped: 0, clearance: 1.6, evaluations: 0, problems: [], lines: [`shot "${spec.name}": a view over the land from (${v3(v.position)})`], cost: 0, ...v }; }
  let land = false, fall = 0, set = 0, raised = false, lane = null as ReturnType<NonNullable<Country['lane']>>, hall = null as ReturnType<NonNullable<Country['hall']>>, mouth = null as ReturnType<NonNullable<Country['mouth']>>, wave = null as ReturnType<NonNullable<Country['wave']>>, sky1 = null as Country['skyline'] | null, bends = false, floor = (_x: number, _z: number): number => 0; arm.scene.traverse(o => { const c = COUNTRY.get(o); if (c) { floor = c.over; const d = c.drop(); land = true; fall = d?.show ?? 0; set = d?.set ?? 0; raised = !!d?.open; lane = c.lane?.() ?? null; hall = c.hall?.() ?? null; mouth = c.mouth?.() ?? null; wave = c.wave?.() ?? null; sky1 = c.skyline ?? null; bends = c.yields?.() ?? false; } });
  if (!subject.size) throw new Error(`shot "${spec.name}": the subject has no visible mesh`);
  arm.scene.updateMatrixWorld(true);
  meter.refresh();
  let points = framed(headed(silhouettePoints(subject, spec.photo?.crop ? 6000 : 1500), objs), spec.photo?.crop), emerges = false;
  // Whoever rides a wave is photographed with the wave: its crest over them, and its lip where it goes over behind them; from before it, and from low down.
  let rides: { level: number; high: number } | null = null; if (spec.photo && wave && points.length) { const c = points.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(points.length); if (Math.hypot(c.x - wave.x, c.z - wave.z) < 2 * wave.high) { points = [...points, ...wave.lip.map(p => new THREE.Vector3(...p))]; const w = THREE.MathUtils.radToDeg(wave.way), off = ((((spec.from!.side ?? 0) - w + 540) % 360) + 360) % 360 - 180; spec.from = { ...spec.from!, side: w + Math.max(-66, Math.min(66, off)) }; rides = wave; } }
  // What comes out of a hill is photographed as far as it is out of it, together with the mouth it comes from, and from before that.
  if (spec.photo && mouth) { const s = Math.sin(mouth.way), c = Math.cos(mouth.way), { x, z, half, high } = mouth, out = points.filter(p => (p.x - x) * s + (p.z - z) * c > -0.25); if (points.length - out.length > 0.02 * points.length && points.some(p => (p.x - x) * s + (p.z - z) * c < -0.6 && Math.abs((p.x - x) * c - (p.z - z) * s) < half + 1)) { emerges = true; points = [...out, ...[[-half, 0], [half, 0], [-0.7 * half, high], [0.7 * half, high]].map(([l, y]) => new THREE.Vector3(x + l * c, y, z - l * s))]; } }
  const P = new Projector(points);
  const box = new THREE.Box3().setFromPoints(points), centre = box.getCenter(new THREE.Vector3());
  const radius = Math.max(0.005, ...points.map(p => p.distanceTo(centre)));
  // What stands on a headland is seen with the rock it stands on: smaller than it would be by itself, in the upper part of the picture, from a little below. Said otherwise, it is as it was said.
  const ph = spec.photo, size = box.getSize(new THREE.Vector3()); let below = 0; if (ph && fall > 0) { const S = Math.max(size.y, Math.hypot(size.x, size.z) / Math.max(1, ph.shape)); /* whoever goes along a ridge is looked at on their way; and a size that was asked for is not given up for the drop */ if (ph.open || (raised && ph.below === undefined && !objs.some(o => o.userData.armatureFollowed))) { spec.fill = Math.min(spec.fill, Math.max(0.24, ph.open ? 0 : 0.6 * spec.fill, S / (1.25 * (S + fall)))); const high = S / spec.fill; below = Math.max(0, Math.min(fall, 0.8 * high - S)); ph.lead = [ph.lead?.[0] ?? 0, (2 * (below + S / 2)) / high - 1]; ph.open = false; ph.below = below; } else below = ph.below ?? 0; }
  let t = Math.tan(deg(fovFor(spec.lens) / 2)); if (ph) spec.from = { side: spec.from?.side ?? 0, height: heightFor(ph.view, box, radius / (spec.fill * t * Math.max(1, Math.min(ph.shape, (box.max.x - box.min.x) / Math.max(1e-6, box.max.y - box.min.y)))), ph.alive, ph.alive ? Math.max(0, ...objs.map(o => Number(o.userData.armatureOver) || 0)) : 0) };
  // Who rides a wave is seen from the water, so that its crest stands against the sky.
  if (ph && rides) { const q = rides as { level: number; high: number }, away = radius / (spec.fill * t), up = (y: number): number => THREE.MathUtils.radToDeg(Math.atan2(q.level + y - centre.y, away)), h = spec.from!.height!; spec.from!.height = ph.view === 'eye' ? up(0.22 * q.high + 0.5) : ph.view === 'low' ? up(0.45) : Math.min(h, 26); }
  // What swims at the top of the water is seen from over it, however low that is.
  if (ph) { const lines = objs.map(o => o.userData.armatureSwims as unknown).filter((v): v is number => typeof v === 'number'); if (lines.length) { const away = radius / (spec.fill * t), least = THREE.MathUtils.radToDeg(Math.atan2(Math.max(...lines) + Math.max(0.06, 0.07 * away) - centre.y, away)); if (spec.from!.height! < least) spec.from!.height = least; } }
  // From as low as it can be seen from: the brink before it may hide its foot, no more.
  if (ph && below > 0 && ph.view === 'eye') { const away = radius / (spec.fill * t), low = Math.min(0.45 * below, (0.07 * size.y * Math.max(1, away - set)) / Math.max(0.3, set)); spec.from!.height = Math.max(-13, -THREE.MathUtils.radToDeg(Math.atan2(low + size.y / 2, away))); }
  // What lies in a canal between houses is looked at along the canal, over the water or from its quay, towards where more is built; from the side there are walls. It is seen from no lower than a small bridge is high.
  const canal = lane?.built && ph && Math.abs((centre.x - lane.x) * Math.cos(lane.way) - (centre.z - lane.z) * Math.sin(lane.way)) < lane.half + 0.5 ? lane : null; let end = 0; if (canal) { const a = spec.from!.side ?? 0, w = THREE.MathUtils.radToDeg(canal.way), turn = (x: number, y: number): number => ((((x - y + 180) % 360) + 360) % 360) - 180, [on, back] = canal.built!; end = back > 1.5 * on ? w : on > 1.5 * back ? w + 180 : Math.abs(turn(a, w)) <= 90 ? w : w + 180; let off = turn(a, end); if (Math.abs(off) > 90) off = Math.sign(off) * (180 - Math.abs(off)); if (ph!.open) { spec.fill = Math.min(spec.fill, 0.5); ph!.open = false; } /* As far to the side as the quay goes, and no further: there are walls. */ const away = Math.max(6, (0.55 * radius) / (spec.fill * t)), most = Math.max(8, Math.min(24, THREE.MathUtils.radToDeg(Math.asin(Math.min(1, (canal.half + 0.9) / away))))); spec.from = { side: end + Math.max(-most, Math.min(most, off)), height: Math.max(spec.from!.height ?? 0, THREE.MathUtils.radToDeg(Math.atan2(canal.level + 2.7 - centre.y, away))) }; }
  // The mouth of a tunnel is looked at from before it: to the side as was asked, but not so far that it is a wall seen along its face.
  let face: number | null = null; if (ph && mouth) { const w = THREE.MathUtils.radToDeg(mouth.way), off = ((((spec.from!.side ?? 0) - w + 540) % 360) + 360) % 360 - 180, most = emerges ? 52 : 62; face = w; spec.from = { ...spec.from!, side: w + Math.max(-most, Math.min(most, off)) }; }
  const front = ph ? new THREE.Vector3(0, 0, 1) : frontOf(objs, spec.front);
  // In a hollow in rock nobody steps back further than it is open: nearer, then, and with a wider lens, and no higher than under its roof.
  if (ph && hall) { const far = Math.max(5, Math.min(26, 0.9 * hall.wide + 0.35 * hall.deep + 2)), away = (): number => frame(P, centre, radius, direction(front, spec.from!.side!, spec.from!.height!), spec.fill, t, ph.shape, ph.lead, !!ph.crop).d, d = away(); if (d > far) { const lens = Math.max(14, (spec.lens * far) / d); if (lens < spec.lens - 0.5) { mended(`photo "${spec.name}": a cave ${Math.round(hall.wide)} m wide and ${Math.round(hall.deep)} m deep leaves no room to stand ${Math.round(d)} m back; the camera is nearer, with a ${Math.round(lens)} mm lens`); spec.lens = lens; t = Math.tan(deg(fovFor(lens) / 2)); } } const top = THREE.MathUtils.radToDeg(Math.asin(Math.max(-0.2, Math.min(0.9, (0.72 * hall.high - centre.y) / Math.max(1, away()))))); if (spec.from!.height! > top) spec.from = { ...spec.from!, height: Math.max(-6, top) }; }
  // End on, a long boat that filled as much of the picture as it does from the side would run into the lens: it is seen from a little more than its own length away.
  if (canal) for (let k = 0; k < 9 && spec.fill > 0.3; k++) { if (frame(P, centre, radius, direction(front, spec.from!.side!, spec.from!.height!), spec.fill, t, ph!.shape, ph!.lead, !!ph!.crop).d >= 2.35 * radius) break; spec.fill *= 0.9; }
  // A range that stands behind is seen up to its tops, with some sky over them: what the picture is of stands lower in it, and where that is not enough the view is wider.
  if (ph && !ph.crop && !hall && !canal && !rides && !mouth && sky1 && spec.from) {
    const dir = direction(front, spec.from.side!, spec.from.height!), to = sky1(-dir.x, -dir.z) + 1.2, el = spec.from.height!, deg1 = (v: number): number => THREE.MathUtils.radToDeg(Math.atan(v)), top = (low: number, k: number): number => deg1(low * k) + deg1(k) - el, v = Math.min(0.9, (0.5 * size.y * spec.fill) / Math.max(1e-6, radius)), had = Math.max(0, -(ph.lead?.[1] ?? 0)), most = ph.loose?.at === false ? had : Math.max(had, Math.min(0.5, 0.9 - v)), widest = ph.loose?.lens === false ? spec.lens : Math.max(28, 0.62 * spec.lens);
    if (to > 3 && top(had, t) < to) { let lens = spec.lens, k = t; while (top(most, k) < to && lens > widest) { lens *= 0.94; k = Math.tan(deg(fovFor(lens) / 2)); } if (top(most, k) >= to - 2.5) { let low = had; while (low < most && top(low, k) < to) low += 0.02; ph.lead = [ph.lead?.[0] ?? 0, -low]; if (lens < spec.lens - 0.5) { spec.lens = lens; t = k; } } }
  }
  const F0 = framingOf(spec, land, objs), F = canal ? { ...F0, hard: { az: [end - 34, end + 34] as Span, el: [F0.hard.el[0], F0.hard.el[1] + 8] as Span } } : face !== null ? { ...F0, hard: { az: [face - 66, face + 66] as Span, el: F0.hard.el } } : F0;
  // A camera keeps 5 cm from every surface, or the subject's radius if that is smaller (a ring).
  const room = Math.min(CLEARANCE, radius);
  const all: THREE.Mesh[] = []; arm.scene.traverse(o => { if ((o as THREE.Mesh).isMesh && !isBackdropMesh(o)) all.push(o as THREE.Mesh); });
  const solids = bodies(all).filter(b => b.finite);
  const ground = arm.stageOptions.ground !== false;
  cam.fov = fovFor(spec.lens); cam.aspect = 1; cam.near = 0.01; cam.far = Math.max(100, radius * 400); cam.updateProjectionMatrix();

  const outside = (v: number, [lo, hi]: Span) => (v < lo ? lo - v : v > hi ? v - hi : 0);
  const unpack = (x: number[], side: number) => {
    const az = F.hard.az[0] + x[0] * (F.hard.az[1] - F.hard.az[0]);
    return { az: side * az, rawAz: az, el: F.hard.el[0] + x[1] * (F.hard.el[1] - F.hard.el[0]), s: 0.7 + 0.6 * x[2] };
  };
  const place = (az: number, el: number, s: number) => {
    const f = frame(P, centre, radius, direction(front, az, el), spec.fill * s, t, ph?.shape, ph?.lead, !!ph?.crop);
    cam.position.copy(f.eye); cam.up.set(0, 1, 0); cam.lookAt(f.aim); cam.updateMatrixWorld(true);
    return f;
  };
  let evaluations = 0;
  /** The share of what comes out of a hill that is still in there: nothing stands before that. */
  /** The part of a hull, a swimmer or a post that is under water is not hidden by anything that stands before it, nor are the feet of a bridge, which stand in the bed and in the banks; and land that will bend down out of the way is not in the way. */
  const founded = objs.length > 0 && objs.every(o => o.userData.armatureAside !== undefined || o.userData.armatureBuried !== undefined); /* nor are the feet of a bridge, which stand in the bed and in the banks, or what of an animal is still in the ground it comes out of */
  const line = Math.max(...objs.map(o => (o.userData.armatureBuried as number | undefined) ?? -Infinity)), ground0 = (o: THREE.Object3D): boolean => { if (o.name === 'land') return true; if (line === -Infinity) return false; const q = new THREE.Box3().setFromObject(o); return q.max.y < line + 0.04 && q.max.x - q.min.x > 3 * size.x && q.max.z - q.min.z > 3 * size.z; };
  const under = (v: { occluders: Map<THREE.Object3D, number>; projected: number }): number => { let n = 0; for (const [o, c] of v.occluders) { const s = (o as THREE.Mesh).material as THREE.Material | undefined; if ((!Array.isArray(s) && s?.userData?.armatureSurface?.kind === 'water') || WATER.has(o) || (founded && ground0(o)) || (bends && COUNTRY.has(o))) n += c; } return n / Math.max(1, v.projected); };
  const within = (v: { occluders: Map<THREE.Object3D, number>; projected: number }): number => { if (!emerges) return 0; let n = 0; for (const [o, c] of v.occluders) if (COUNTRY.has(o) || LAID.has(o) || GROWN.has(o)) n += c; return n / Math.max(1, v.projected); };
  const cost = (az: number, rawAz: number, el: number, s: number, px: number) => {
    evaluations++;
    const f = place(az, el, s);
    const c = clearance(solids, f.eye);
    const v = meter.view(cam, subject, px), counts = meter.counts(v.ids), m = { counts, pixels: px * px, camera: cam };
    const hard = (c.inside ? 10 + 1 : 0) + (c.distance < room ? 10 + 100 * (room - c.distance) : 0)
      + (ground && f.eye.y < floor(f.eye.x, f.eye.z) + room ? 10 + 100 * (floor(f.eye.x, f.eye.z) + room - f.eye.y) : 0)
      + (f.edge > 0.97 ? 10 + 100 * (f.edge - 0.97) : 0)
      + terms.hard.reduce((a, h) => { const x = h.cost(m); return a + (x > 0 ? 10 + 100 * x : 0); }, 0);
    const pref = (outside(rawAz, F.pref.az) / 15) ** 2 + (outside(el, F.pref.el) / 15) ** 2;
    const soft = terms.soft.reduce((a, s2) => a + s2.cost(m), 0);
    return { total: Math.abs(f.fill / spec.fill - 1) + 2 * (v.occlusion - within(v) - under(v)) + 0.3 * pref + soft + hard, f, v, c, m };
  };
  const sides = F.mirror ? [1, -1] : [1];
  const start = [F.hard.az[1] === F.hard.az[0] ? 0.5 : ((F.pref.az[0] + F.pref.az[1]) / 2 - F.hard.az[0]) / (F.hard.az[1] - F.hard.az[0]), ((F.pref.el[0] + F.pref.el[1]) / 2 - F.hard.el[0]) / (F.hard.el[1] - F.hard.el[0]), 0.5];
  let best: { x: number[]; side: number; f: number } | null = null;
  sides.forEach((side, k) => {
    const f = (x: number[]) => { const u = unpack(x, side); return cost(u.az, u.rawAz, u.el, u.s, SEARCH_PX).total; };
    const n = Math.floor(budget / sides.length), seed = arm.seed * 977 + k * 31 + spec.name.length;
    // A photograph that is taken as it was asked for, with next to nothing before its subject, is not looked for any further.
    if (ph && search === 'cmaes') { const v = f(start); if (v < 0.07) { if (!best || v < best.f - 1e-12) best = { x: start, side, f: v }; return; } }
    // 'random' is the comparison search for the acceptance report: as many uniform samples.
    const r = search === 'random' ? (() => { const R = rng(seed); let bx = start, bf = f(start); for (let i = 1; i < n; i++) { const x = [R(), R(), R()], v = f(x); if (v < bf) { bf = v; bx = x; } } return { x: bx, best: bf }; })()
      : minimizeBox(f, start, { maxEvals: n, seed, sigma: 0.3 });
    if (!best || r.best < best.f - 1e-12) best = { x: r.x, side, f: r.best };
  });
  const b = best!, u = unpack(b.x, b.side);
  // A photograph is taken from where its subject is seen: with a wall or a trunk in the way the photographer walks round it, or holds the camera
  // higher, by as little as will do.
  if (ph) {
    const eyes = solids.filter(q => !subject.has(q.mesh) && !COUNTRY.has(q.mesh) && !LAID.has(q.mesh) && !GROWN.has(q.mesh) && !STREWN.has(q.mesh)), faces = objs.length === 1 && typeof objs[0].userData.armatureFacing === 'number' ? objs[0].userData.armatureFacing as number : null;
    /** The share of the picture that something much nearer than the subject stands in, floors left out. */
    const barred = (f: { aim: THREE.Vector3; eye: THREE.Vector3; d: number }): number => {
      const m = cam.matrixWorld, x = new THREE.Vector3().setFromMatrixColumn(m, 0), y = new THREE.Vector3().setFromMatrixColumn(m, 1), z = new THREE.Vector3().setFromMatrixColumn(m, 2).negate(), far = Math.max(0.4 * f.d, Math.min(0.75 * f.d, f.d - radius)), ray = new THREE.Ray(), dir = new THREE.Vector3(), inv = new THREE.Matrix4(), hit = new THREE.Vector3(), up = new THREE.Vector3(); let n = 0;
      const about = eyes.filter(q => q.box.distanceToPoint(f.eye) < far); if (!about.length) return 0;
      for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) {
        dir.copy(z).addScaledVector(x, ((i + 0.5) / 6 - 1) * t * Math.max(1, ph.shape)).addScaledVector(y, (((j + 0.5) / 4 - 1) * t) / Math.min(1, ph.shape)).normalize(); ray.set(f.eye, dir);
        for (const q of about) { if (!ray.intersectBox(q.box, hit) || hit.distanceTo(f.eye) > far) continue; inv.copy(q.matrix).invert(); const h = q.bvh.raycastFirst(ray.clone().applyMatrix4(inv), THREE.DoubleSide); if (!h) continue; hit.copy(h.point).applyMatrix4(q.matrix); if (hit.distanceTo(f.eye) > far) continue; if (h.face) { up.copy(h.face.normal).transformDirection(q.matrix); if (Math.abs(up.y) > 0.8 && hit.y < f.eye.y) continue; } n++; break; }
      }
      return n / 96;
    };
    // What else was described is to be seen with it: a street, a wood, a row of houses that lies behind the viewer is not in the picture.
    const with0 = new Set<THREE.Object3D>(), mine = new Set(objs); arm.scene.traverse(o => { if (o.userData.armatureDescribed && !mine.has(o) && !objs.some(q => { for (let p: THREE.Object3D | null = q; p; p = p.parent) if (p === o) return true; return false; })) with0.add(o); });
    const company = [...with0].filter(o => !o.parent || !with0.has(o.parent)).map(o => new THREE.Box3().setFromObject(o)).filter(q => !q.isEmpty() && !q.containsPoint(centre)), seenWith = (f: { eye: THREE.Vector3 }): number => {
      if (company.length < 2) return 1; const m = cam.matrixWorld, x = new THREE.Vector3().setFromMatrixColumn(m, 0), y = new THREE.Vector3().setFromMatrixColumn(m, 1), z = new THREE.Vector3().setFromMatrixColumn(m, 2).negate(), v = new THREE.Vector3(); let n = 0;
      for (const q of company) { /* What is high is seen where it stands before the eye, not only where its middle is. */ q.getCenter(v); v.y = Math.max(q.min.y, Math.min(q.max.y, f.eye.y)); v.sub(f.eye); const deep = v.dot(z); if (deep > 0 && Math.abs(v.dot(x)) < 1.15 * deep * t * Math.max(1, ph.shape) && Math.abs(v.dot(y)) < (1.3 * deep * t) / Math.min(1, ph.shape)) n++; } return n / company.length;
    };
    // What the request names is in the picture and nothing stands before it: a fire that crackles behind the back of a sofa is not seen.
    const named = (ph.seen ?? []).slice(0, 5), unseen = (f: { eye: THREE.Vector3 }): number => {
      if (!named.length) return 0; const m = cam.matrixWorld, x = new THREE.Vector3().setFromMatrixColumn(m, 0), y = new THREE.Vector3().setFromMatrixColumn(m, 1), z = new THREE.Vector3().setFromMatrixColumn(m, 2).negate(), v = new THREE.Vector3(), ray = new THREE.Ray(), inv = new THREE.Matrix4(), hit = new THREE.Vector3(); let n = 0;
      for (const p of named) { v.copy(p).sub(f.eye); const deep = v.dot(z), far = v.length(); if (deep <= 0 || Math.abs(v.dot(x)) > 0.94 * deep * t * Math.max(1, ph.shape) || Math.abs(v.dot(y)) > (0.94 * deep * t) / Math.min(1, ph.shape)) { n++; continue; } ray.set(f.eye, v.clone().normalize()); const near = far - Math.max(0.2, 0.06 * far);
        if (solids.some(q => { if (COUNTRY.has(q.mesh) || GROWN.has(q.mesh) || STREWN.has(q.mesh) || !ray.intersectBox(q.box, hit) || hit.distanceTo(f.eye) > near) return false; inv.copy(q.matrix).invert(); const h = q.bvh.raycastFirst(ray.clone().applyMatrix4(inv), THREE.DoubleSide); return !!h && hit.copy(h.point).applyMatrix4(q.matrix).distanceTo(f.eye) < near; })) n++; }
      return n / named.length; };
    // Whoever photographs a house, a ship or a train stands on the ground: from high up it is a roof, and there is no sky behind it.
    const steep = objs.every(o => Array.isArray(o.userData.armatureSeen)) || box.max.y - box.min.y > 4 || Math.max(size.x, size.z) > 7 ? 0.03 : 0.009;
    // Of several things in one picture none may hide another: a kettle behind the back of its own stove is no picture of a kettle and a stove.
    const each = objs.length > 1 && objs.length < 9 ? objs.map(o => meshesUnder([o])).filter(m => m.size) : [], shut = (): number => { if (each.length < 2) return 0; const l = each.map(m => meter.view(cam, m, SEARCH_PX).occlusion).sort((a, b) => b - a); /* of many, one or two may be half hidden, but not most of them */ return each.length < 5 ? l[0] : 0.4 * l[0] + 0.6 * l[Math.floor(l.length / 2)] * 1.6; };
    // Railings, pickets, a paling between the viewer and who the picture is of: next to nothing is hidden by them, and yet they are what one sees.
    const rails = arm.scene.children.filter(o => Array.isArray(o.userData.armatureAlong) && !objs.includes(o)).map(o => ({ l: o.userData.armatureAlong as number[][], top: new THREE.Box3().setFromObject(o).max.y })), through = (f: { eye: THREE.Vector3 }): number => { let n = 0; for (const { l, top } of rails) for (let i = 0; i + 1 < l.length; i++) { const [ax, az] = l[i], [bx, bz] = l[i + 1], dx = centre.x - f.eye.x, dz = centre.z - f.eye.z, D = dx * (bz - az) - dz * (bx - ax); if (Math.abs(D) < 1e-9) continue; const t0 = ((ax - f.eye.x) * (bz - az) - (az - f.eye.z) * (bx - ax)) / D, s0 = ((ax - f.eye.x) * dz - (az - f.eye.z) * dx) / D; if (t0 > 0.02 && t0 < 0.97 && s0 >= -0.02 && s0 <= 1.02 && f.eye.y + t0 * (centre.y - f.eye.y) < top) { n = 1; break; } } return n; };
    // Several who stand far apart, a file of walkers, a row of lorries: seen across the line they are specks, and from near its end the first is large and the others go back behind it.
    const sizes = objs.length > 1 && objs.length < 12 ? objs.map(o => new THREE.Box3().setFromObject(o)).filter(q => !q.isEmpty()) : [], specks = (f: { eye: THREE.Vector3 }): number => { if (sizes.length < 2) return 0; const z = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 2).negate(), v = new THREE.Vector3(), s = new THREE.Vector3(); let most = 0; for (const q of sizes) { q.getCenter(v).sub(f.eye); q.getSize(s); const deep = v.dot(z); if (deep > 0) most = Math.max(most, (s.y * Math.min(1, ph.shape)) / (2 * deep * t), Math.max(s.x, s.z) / (2 * deep * t * Math.max(1, ph.shape))); } return Math.max(0, 1 - most / 0.24); };
    // Under an open sky the horizon stays in the picture: whoever climbs until it is gone has lost what stands behind there, a range of hills or a storm that comes.
    const open = !hall && !canal && arm.scene.children.some(o => COUNTRY.has(o as THREE.Mesh)), rim = THREE.MathUtils.radToDeg(Math.atan(t / Math.min(1, ph.shape))) - 2;
    const worth = (az: number, el: number): number => { const q = cost(az, az, el, u.s, SEARCH_PX), wrong = q.c.inside !== null || q.c.distance < room || (ground && q.f.eye.y < room), away = faces === null || /* along a canal it is seen from the end where more is built */ canal ? 0 : Math.abs(((az - faces + 540) % 360) - 180); return 2.2 * Math.max(0, q.v.occlusion - under(q.v) - within(q.v) - 0.04) + 1.8 * Math.max(0, barred(q.f) - 0.08) + 1.5 * Math.max(0, shut() - 0.22) + (wrong ? 5 : 0) + 0.0035 * Math.abs(az - u.az) + steep * Math.max(0, el - u.el) + (open && el > u.el && el > rim && u.el <= rim ? 0.45 : 0) + (away > 105 ? 0.3 : 0) + 1.1 * Math.max(0, 0.6 - seenWith(q.f)) + 0.75 * unseen(q.f) + 0.6 * through(q.f) + 0.9 * specks(q.f); };
    // Nobody walks round to where all they see of somebody is a back: what is told of them is on their front. Whoever was to be seen from behind stays so.
    const alive = objs.filter(o => LIVES.has(o) && typeof o.userData.armatureFacing === 'number').map(o => o.userData.armatureFacing as number), backs = (az: number): number => (alive.length ? alive.filter(f => Math.abs(((((az - f + 540) % 360) + 360) % 360) - 180) > 100).length / alive.length : 0), backs0 = backs(u.az), shy = (az: number): number => 0.8 * Math.max(0, backs(az) - backs0);
    const asked = worth(u.az, u.el); if (asked > (canal ? 0.5 : 0.2)) {
      const q0 = cost(u.az, u.az, u.el, u.s, SEARCH_PX), of = new Map<string, number>(); for (const [o, c] of q0.v.occluders) { let w: THREE.Object3D = o; while (w.parent && !(w.parent as THREE.Scene).isScene) w = w.parent; of.set(w.name || o.name, (of.get(w.name || o.name) ?? 0) + c); } const most = [...of].sort((a, b) => b[1] - a[1])[0], why = most && q0.v.occlusion > 0.06 ? `${most[0]} stands before ${subjectLabel(objs)} (${Math.round(q0.v.occlusion * 100)}% hidden)` : barred(q0.f) > 0.1 ? `something close to the viewer fills ${Math.round(barred(q0.f) * 100)}% of the picture` : specks(q0.f) > 0.2 ? `${subjectLabel(objs)} stand so far apart that each is a speck` : seenWith(q0.f) < 0.55 ? `what stands round ${subjectLabel(objs)} lies behind the viewer` : `${subjectLabel(objs)} hide each other, or something that was named is not to be seen`;
      let at = { az: u.az, el: u.el }, least = asked; for (const up of [0, 8, 18, 30]) for (const round of [0, 12, -12, 25, -25, 40, -40, 58, -58, 80, -80, 110, -110, 150, -150, 180]) { if (!up && !round) continue; const dear = shy(u.az + round); if (0.0035 * Math.abs(round) + steep * up + dear >= least) continue; const w = worth(u.az + round, u.el + up) + dear; if (w < least - 0.03) { least = w; at = { az: u.az + round, el: u.el + up }; } }
      if (at.az !== u.az || at.el !== u.el) { mended(`photo "${spec.name}": from side ${Math.round(u.az)} ${why}; the camera has gone round to side ${Math.round(((at.az + 540) % 360) - 180)}${at.el > u.el ? `, ${Math.round(at.el)} degrees up` : ''}`); u.az = at.az; u.rawAz = at.az; u.el = at.el; }
    }
  }
  const fin = cost(u.az, u.rawAz, u.el, u.s, REPORT_PX); evaluations--;
  // Near and far: clear of the nearest surface, and past the farthest point of the scene.
  const sceneBox = new THREE.Box3(); for (const s of solids) sceneBox.union(s.box);
  // What is behind the scene has to be drawn too: a range of hills declared a backdrop was cut off here.
  arm.scene.traverse(o => { if ((o as THREE.Mesh).isMesh && isBackdropMesh(o) && o.visible) sceneBox.expandByObject(o); });
  let far = 0; if (!sceneBox.isEmpty()) for (const x of [sceneBox.min.x, sceneBox.max.x]) for (const y of [sceneBox.min.y, sceneBox.max.y]) for (const z of [sceneBox.min.z, sceneBox.max.z]) far = Math.max(far, fin.f.eye.distanceTo(new THREE.Vector3(x, y, z)));
  cam.near = Math.max(0.01, Math.min(0.5 * fin.c.distance, 0.25 * fin.f.d)); cam.far = Math.max(far * 1.5 + 1, fin.f.d * 4);
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);

  const occluders = [...fin.v.occluders.entries()].sort((a, b2) => b2[1] - a[1]).slice(0, 3).map(([m, n]) => ({ id: m.name || m.type, share: fin.v.projected ? n / fin.v.projected : 0 }));
  const problems: string[] = [];
  const name = subjectLabel(objs);
  if (fin.c.inside) problems.push(`the camera is inside ${fin.c.inside}`);
  else if (fin.c.distance < room) problems.push(`the camera is ${(fin.c.distance * 1000).toFixed(0)} mm from a surface; give it room`);
  // A wider lens is the usual way out of a tight interior (an 18 mm lens solved a
  // closed room that hid the sofa from 35 mm).
  const wider = spec.lens > 18 ? `; try a wider lens (lens: ${spec.lens > 24 ? 24 : 18}) or a lower fill` : '; try a lower fill';
  if (fin.f.edge > 1.0) problems.push(`${name} runs off the frame; lower fill`);
  // Only a subject that is too small is a problem; larger and whole is noted.
  if (fin.f.fill < 0.75 * spec.fill) problems.push(`${name} fills ${fin.f.fill.toFixed(2)} of the frame, under three quarters of ${spec.fill.toFixed(2)}; something keeps the camera from coming closer${wider}`);
  if (fin.v.occlusion > 0.5) problems.push(`${name} is ${(fin.v.occlusion * 100).toFixed(0)}% hidden${occluders.length ? ` by ${occluders.map(o => o.id).join(', ')}` : ''} from every angle tried; move or hide the occluder, or choose another framing${wider}`);
  for (const h of terms.hard) { const why = h.unmet ? h.unmet(fin.m) : h.cost(fin.m) > 0 ? `${h.label} is unmet from the solved camera` : null; if (why) problems.push(why); }
  const notes = fin.f.fill > 1.25 * spec.fill && fin.f.edge <= 1.0 ? [` NOTE ${name} fills ${fin.f.fill.toFixed(2)}, more than the ${spec.fill.toFixed(2)} asked, and fits whole: the camera could not stand farther back`] : [];
  const left: Record<Axis, [string, string]> = { '+z': ['+X', '-X'], '-z': ['-X', '+X'], '+x': ['-Z', '+Z'], '-x': ['+Z', '-Z'] };
  const side = u.az === 0 ? '' : ` towards its ${left[spec.front][u.az > 0 ? 0 : 1]} side`;
  const lines = [
    `SOLVE shot "${spec.name}" (${spec.framing}, fill ${spec.fill.toFixed(2)}, ${spec.lens} mm) on ${name}: ${problems.length ? 'UNMET' : 'MET'}${terms.hard.length ? ` with ${terms.hard.map(h => h.label).join(', ')}` : ''} · ${evaluations} evaluations`,
    ` camera at ${v3(fin.f.eye)} aiming at ${v3(fin.f.aim)}, vertical field of view ${fovFor(spec.lens).toFixed(1)} deg`,
    ` camera ${Math.abs(u.az).toFixed(0)} deg round from ${name}'s front (its ${spec.front.toUpperCase()})${side}, ${u.el.toFixed(0)} deg ${u.el >= 0 ? 'above' : 'below'} its centre, ${fin.f.d.toFixed(2)} m away · fills ${fin.f.fill.toFixed(2)} · ${(fin.v.occlusion * 100).toFixed(0)}% hidden${occluders.length ? ` (by ${occluders.map(o => `${o.id} ${(o.share * 100).toFixed(0)}%`).join(', ')})` : ''} · ${(fin.v.coverage * 100).toFixed(1)}% of the frame`,
    ...problems.map(p => ` UNMET ${p}`), ...notes,
  ];
  return { az: u.az, el: u.el, distance: fin.f.d, fill: fin.f.fill, coverage: fin.v.coverage, occlusion: fin.v.occlusion, occluders, cropped: Math.max(0, fin.f.edge - 1), clearance: fin.c.distance, evaluations, problems, lines, cost: b.f, position: fin.f.eye.clone(), aim: fin.f.aim.clone() };
}

interface Seen { occluders: Map<THREE.Object3D, number>; projected: number }
/** The share of something that is not seen because it is in the water, or in ground that it stands in or that will give way. */
function veiled(v: Seen, founded: boolean, bends: boolean): number { let n = 0; for (const [o, c] of v.occluders) { const s = (o as THREE.Mesh).material as THREE.Material | undefined; if ((!Array.isArray(s) && s?.userData?.armatureSurface?.kind === 'water') || WATER.has(o) || (founded && o.name === 'land') || (bends && COUNTRY.has(o as THREE.Mesh))) n += c; } return n / Math.max(1, v.projected); }
/** Coverage and occlusion of a shot's subject from its camera now (for the frame gate and the
 * acceptance comparison), plus how much of the subject is past the frame edge. */
export function measureShot(arm: Arm, meter: Meter, spec: ShotSpec, camera: THREE.Camera = spec.camera, px = REPORT_PX) {
  const objs = subjectOf(arm, spec), subject = meshesUnder(objs); if (objs.length === 1 && COUNTRY.has(objs[0])) return { coverage: 1, occlusion: 0, fill: spec.fill, edge: 0.9, subject: subjectLabel(objs) };   // a land is looked over, not framed
  arm.scene.updateMatrixWorld(true); meter.refresh();
  const v = meter.view(camera, subject, px);
  const crop = spec.photo?.crop, P = new Projector(framed(headed(silhouettePoints(subject, crop ? 6000 : undefined), objs), crop)), eye = camera.getWorldPosition(new THREE.Vector3());
  const aim = eye.clone().add(camera.getWorldDirection(new THREE.Vector3()));
  const b = P.box(eye, aim, Math.tan(deg((camera as THREE.PerspectiveCamera).fov / 2)), spec.photo?.shape, !!crop);
  return { coverage: v.coverage, occlusion: Math.max(0, v.occlusion - veiled(v, false, false)), fill: b ? b.fill : Infinity, edge: b ? b.edge : Infinity, subject: subjectLabel(objs) };
}
