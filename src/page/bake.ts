// Baked motion: physics is simulated once, with Rapier's
// deterministic build, and recorded as tracks; it is never run live. Four ways to drive a body
// (after Jolt's categories, built on Rapier): keyed (kinematic, follows a function of time and
// pushes others), pulled (dynamic, its velocity pulled towards a function of time), motor (a
// hinge whose motor drives it towards an angle over time), and free (simulated). The character
// mover walks a path by collision queries outside the physics step (Rapier's kinematic
// character controller), the brief's default for authored motion.
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import type { MotionSystem } from './motion.ts';
import { matterOf, pullOf, MATTERS, EARTH, type Matter } from './matter.ts';
import { bodies, type Body } from './sense.ts';
import { rapier, hullsOf, staticWorld, thinBox, type Rapier } from './support.ts';
import { SOFT } from './marks.ts';

const fail = (msg: string): never => { throw new Error(msg); };
/** Two decimals, without a minus sign on zero. */
const f2 = (x: number) => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2);
type Vec3 = [number, number, number];
export interface BodySpec {
  object: THREE.Object3D;
  mode?: 'free' | 'keyed' | 'pulled' | 'motor';
  /** keyed and pulled: where the body should be at time t (world metres; yaw in degrees). */
  target?: (t: number) => { position: Vec3; yaw?: number };
  /** motor: a hinge to another baked body or to the world. */
  hinge?: { to?: THREE.Object3D; anchor: Vec3; axis: Vec3; angle: (t: number) => number; stiffness?: number; damping?: number };
  /** What it is made of: its weight, friction and bounce start from that. */
  of?: string;
  /** kg, for all of it. */
  weight?: number;
  friction?: number;
  /** Share of its speed it keeps when it rebounds, 0 to 1. */
  bounce?: number;
  /** How fast it goes at the start, m/s. */
  velocity?: Vec3;
}
/** One end of a rope or a spring: a body (at its middle), a place on a body, any other object, or a point that stays where it is. */
export type End = THREE.Object3D | Vec3 | { body: THREE.Object3D; at: Vec3 };
export interface LinkSpec { from: End; to: End; length?: number; stiffness?: number; damping?: number }
export interface PhysicsSpec { name?: string; bodies: (THREE.Object3D | BodySpec)[]; duration?: number; fps?: number; gravity?: number | 'earth' | 'moon' | 'mars'; /** What the floor and all that stays put is made of. */ ground?: string; ropes?: LinkSpec[]; springs?: LinkSpec[] }
/** Friction and bounce of what nobody said anything of, and of the floor. */
const ROUGH = 0.8, DEAD = 0.1;
/** As heavy as wood: what a rope or a spring holds when nothing says what it weighs. */
const HELD_DENSITY = 600;
/** Steps to one recorded frame where something rebounds or hangs: at one, a ball lost a third of its rebound. */
const FINE = 4;

/** FNV-1a over the recorded numbers, as hex: the bake's snapshot hash. */
function hashFrames(frames: { p: Float64Array; q: Float64Array }[]): string {
  let h = 0x811c9dc5;
  const bytes = (a: Float64Array) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  for (const f of frames) for (const a of [f.p, f.q]) for (const b of bytes(a)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

const meshesOf = (o: THREE.Object3D) => { const out: THREE.Mesh[] = []; o.traverse(c => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); }); return out; };

/** A true ball for a mesh all of whose points are as far from its middle. */
function ballDesc(R: Rapier, b: Body) {
  const p = b.geometry.attributes.position, c = b.box.getCenter(new THREE.Vector3()), v = new THREE.Vector3(); let lo = Infinity, hi = 0;
  for (let i = 0; i < p.count; i++) { const d = v.fromBufferAttribute(p, i).applyMatrix4(b.matrix).distanceTo(c); lo = Math.min(lo, d); hi = Math.max(hi, d); }
  return p.count > 40 && hi - lo < 0.01 * hi ? R.ColliderDesc.ball(hi).setTranslation(c.x, c.y, c.z) : null;
}

/** Every mesh in the scene that is not part of the given objects, as statics. */
function staticsExcept(arm: Arm, moving: THREE.Object3D[]): Body[] {
  const skip = new Set<THREE.Object3D>(); for (const o of moving) o.traverse(c => skip.add(c));
  const list: THREE.Mesh[] = []; arm.scene.updateMatrixWorld(true);
  arm.scene.traverse(c => { if ((c as THREE.Mesh).isMesh && !skip.has(c)) list.push(c as THREE.Mesh); });
  return bodies(list).filter(b => b.finite && !b.backdrop);
}

export async function bakePhysics(arm: Arm, motion: MotionSystem, spec: PhysicsSpec) {
  const name = spec.name ?? 'physics', duration = spec.duration ?? 3, fps = spec.fps ?? 60;
  if (!Array.isArray(spec.bodies) || !spec.bodies.length) fail('bake.physics: bodies must list at least one object');
  if (!(duration > 0 && duration <= 30)) fail('bake.physics: duration must be over 0 and at most 30 s');
  if (!(fps >= 30 && fps <= 240)) fail('bake.physics: fps must be between 30 and 240');
  const specs: BodySpec[] = spec.bodies.map(b => (b instanceof THREE.Object3D ? { object: b } : b));
  for (const b of specs) {
    if (!(b.object instanceof THREE.Object3D) || !b.object.name) fail('bake.physics: every body needs a named object');
    const mode = b.mode ?? 'free';
    if (!['free', 'keyed', 'pulled', 'motor'].includes(mode)) fail(`bake.physics: ${b.object.name}: unknown mode "${mode}"; use free, keyed, pulled or motor`);
    if ((mode === 'keyed' || mode === 'pulled') && typeof b.target !== 'function') fail(`bake.physics: ${b.object.name}: mode ${mode} needs target: t => ({ position: [x, y, z], yaw })`);
    if (mode === 'motor' && (!b.hinge || typeof b.hinge.angle !== 'function')) fail(`bake.physics: ${b.object.name}: mode motor needs hinge: { anchor, axis, angle: t => degrees }`);
  }
  const g = spec.gravity === undefined ? EARTH : pullOf(spec.gravity) ?? fail(`bake.physics: gravity is a number in m/s² (0 or more), 'earth', 'moon' or 'mars', not ${JSON.stringify(spec.gravity)}`);
  if (g > 100) fail('bake.physics: gravity must be at most 100 m/s²');
  const known = (of: string | undefined, who: string): Matter | null => (of === undefined ? null : matterOf(of) ?? fail(`bake.physics: ${who}: unknown material "${of}"; use ${MATTERS.join(', ')}`));
  const matter = specs.map(b => known(b.of, b.object.name)), ground = known(spec.ground, 'ground');
  specs.forEach(b => {
    if (b.weight !== undefined && !(b.weight > 0 && Number.isFinite(b.weight))) fail(`bake.physics: ${b.object.name}: weight is in kg, over 0`);
    for (const k of ['friction', 'bounce'] as const) if (b[k] !== undefined && !(b[k]! >= 0 && b[k]! <= (k === 'bounce' ? 1 : 2))) fail(`bake.physics: ${b.object.name}: ${k} must be between 0 and ${k === 'bounce' ? 1 : 2}`);
    if (b.velocity !== undefined && !(Array.isArray(b.velocity) && b.velocity.length === 3 && b.velocity.every(Number.isFinite))) fail(`bake.physics: ${b.object.name}: velocity is [x, y, z] in m/s`);
  });
  const R = await rapier();
  const objects = specs.map(b => b.object);
  // The starting transforms are captured now, so a second bake (the motion gate's replay) starts
  // from the same place even after the first one has played.
  arm.scene.updateMatrixWorld(true);
  const start = objects.map(o => ({ m: o.matrixWorld.clone() }));
  // Every input is captured once, so the motion gate's second bake replays exactly these inputs
  // (rebuilding them from the scene at a later sampled time gave a different snapshot).
  const links = linksOf(arm, spec, objects);
  const statics = staticsExcept(arm, objects);
  const hulls = specs.map(b => hullsOf(bodies(meshesOf(b.object))));
  // Where friction, rebounds and swings are to be right, what is round is a true ball and what is a box a true box: with hulls a ball
  // lost a fifth of its rebound, and a flat puck of rubber on ice stopped at two thirds of its way.
  const meshes = specs.map(b => bodies(meshesOf(b.object)));
  const exact = links.length > 0 || !!ground || specs.some((b, i) => !!matter[i] || b.friction !== undefined || b.bounce !== undefined || b.velocity !== undefined);
  const startCentre = specs.map(b => new THREE.Box3().setFromObject(b.object).getCenter(new THREE.Vector3()));
  const run = (): { p: Float64Array; q: Float64Array }[] => {
    const sub = exact ? FINE : 1;
    const world = staticWorld(R, arm, statics, { sliding: true }); world.timestep = 1 / fps / sub; world.gravity = { x: 0, y: -g, z: 0 };
    // The slipperier of two surfaces decides (ice slides on a rough floor), and the livelier one the rebound.
    if (ground) world.forEachCollider(c => { c.setFriction(ground.friction); c.setFrictionCombineRule(ground.friction < ROUGH ? R.CoefficientCombineRule.Min : R.CoefficientCombineRule.Average); c.setRestitution(ground.bounce); });
    const rbs = specs.map((b, i) => {
      const mode = b.mode ?? 'free';
      // No damping: the settle test's damping made a 5 m fall land 0.4 s late.
      // Pulled bodies stay upright and turn only about the vertical: free to pitch, a dragged
      // crate hopped 12 mm with 4 to 5 degrees of tilt every 1.4 s.
      const desc = mode === 'keyed' ? R.RigidBodyDesc.kinematicPositionBased() : mode === 'pulled' ? R.RigidBodyDesc.dynamic().setCanSleep(false).enabledRotations(false, true, false) : R.RigidBodyDesc.dynamic().setCanSleep(false);
      const rb = world.createRigidBody(desc);
      // Hulls in world coordinates at the start pose, attached to a body at the origin.
      // Pulled bodies slide: with friction, the pull at the centre rolled a box along the floor.
      const pulled = mode === 'pulled';
      const own = matter[i], friction = b.friction ?? own?.friction, bounce = b.bounce ?? own?.bounce, colliders = [];
      for (const [k, h] of hulls[i].entries()) {
        const d = (exact && !pulled ? ballDesc(R, meshes[i][k]) ?? thinBox(R, meshes[i][k], true) : null) ?? R.ColliderDesc.convexHull(h); if (!d) continue;
        if (pulled) d.setFriction(0).setFrictionCombineRule(R.CoefficientCombineRule.Min).setRestitution(0).setRestitutionCombineRule(R.CoefficientCombineRule.Min);
        else {
          d.setFriction(friction ?? ROUGH).setRestitution(bounce ?? DEAD);
          if (friction !== undefined && friction < ROUGH) d.setFrictionCombineRule(R.CoefficientCombineRule.Min);
          if (bounce !== undefined) d.setRestitutionCombineRule(R.CoefficientCombineRule.Max);
        }
        colliders.push(world.createCollider(d, rb));
      }
      // Weight: as said, or from what it is made of; else one for all, which falls and rests the same.
      const density = own?.density ?? (links.some(l => l.a.body === i || l.b.body === i) ? HELD_DENSITY : 1);
      for (const c of colliders) c.setDensity(density);
      rb.recomputeMassPropertiesFromColliders();
      if (b.weight !== undefined && rb.mass() > 0) { const k = b.weight / rb.mass(); for (const c of colliders) c.setDensity(density * k); rb.recomputeMassPropertiesFromColliders(); }
      if (b.velocity) rb.setLinvel({ x: b.velocity[0], y: b.velocity[1], z: b.velocity[2] }, true);
      return rb;
    });
    // Motors: a revolute joint at a world anchor, to another baked body or a fixed point.
    const fixedRb = world.createRigidBody(R.RigidBodyDesc.fixed());
    const joints = specs.map((b, i) => {
      if ((b.mode ?? 'free') !== 'motor') return null;
      const h = b.hinge!, other = h.to ? rbs[objects.indexOf(h.to)] ?? fail(`bake.physics: ${b.object.name}: hinge.to must be another body in this bake`) : fixedRb;
      const a = { x: h.anchor[0], y: h.anchor[1], z: h.anchor[2] }, axis = new THREE.Vector3(...h.axis).normalize();
      const j = world.createImpulseJoint(R.JointData.revolute(a, a, { x: axis.x, y: axis.y, z: axis.z }), other, rbs[i], true) as unknown as { configureMotorPosition(target: number, stiffness: number, damping: number): void };
      return { j, h };
    });
    // Ropes and springs. A body's own frame is the world as it was at the start, so a place on it is given in world metres.
    for (const l of links) {
      const xyz = (p: THREE.Vector3) => ({ x: p.x, y: p.y, z: p.z }), end = (e: Tie) => (e.body === null ? fixedRb : rbs[e.body]);
      const data = l.spring ? R.JointData.spring(l.length, l.stiffness, l.damping, xyz(l.a.at), xyz(l.b.at)) : R.JointData.rope(l.length, xyz(l.a.at), xyz(l.b.at));
      world.createImpulseJoint(data, end(l.a), end(l.b), true);
    }
    const frames: { p: Float64Array; q: Float64Array }[] = [];
    const record = () => {
      const p = new Float64Array(3 * rbs.length), q = new Float64Array(4 * rbs.length);
      rbs.forEach((rb, k) => {
        // The body sits at the origin with world-space hulls, so the object's world transform is
        // the body's transform applied to the start transform.
        const t = rb.translation(), r = rb.rotation();
        const m = new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y, t.z), new THREE.Quaternion(r.x, r.y, r.z, r.w), new THREE.Vector3(1, 1, 1)).multiply(start[k].m);
        const wp = new THREE.Vector3(), wq = new THREE.Quaternion(); m.decompose(wp, wq, new THREE.Vector3());
        p.set([wp.x, wp.y, wp.z], 3 * k); q.set([wq.x, wq.y, wq.z, wq.w], 4 * k);
      });
      frames.push({ p, q });
    };
    const dt = 1 / fps, steps = Math.round(duration * fps);
    const centreOf = (k: number) => { const t = rbs[k].translation(), r = rbs[k].rotation(); return startCentre[k].clone().applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w)).add(new THREE.Vector3(t.x, t.y, t.z)); };
    record();
    for (let s = 1; s <= steps; s++) {
      const t = s * dt;
      specs.forEach((b, k) => {
        const mode = b.mode ?? 'free';
        if (mode === 'keyed' || mode === 'pulled') {
          const g = b.target!(t);
          if (mode === 'keyed') {
            // The body sits at the origin with world-space hulls, so a turn about the object's own
            // centre c needs the translation target - R c.
            const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(g.yaw ?? 0));
            const tr = new THREE.Vector3(...g.position).sub(startCentre[k].clone().applyQuaternion(q));
            rbs[k].setNextKinematicTranslation({ x: tr.x, y: tr.y, z: tr.z }); rbs[k].setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
          }
          else {
            // Pulled: the body's centre is steered towards the target across, at most PULL_G of
            // acceleration (a harder yank tips a box); upwards only when the target is above it,
            // otherwise gravity and contact decide (pushing a box down onto the floor tipped it).
            // The body frame sits at the world origin, so the centre is T + R c, not T: steering T
            // made a tilted box climb.
            const c = centreOf(k), want = new THREE.Vector3(...g.position).sub(c).divideScalar(0.1), lv = rbs[k].linvel();
            const dv = new THREE.Vector2(want.x - lv.x, want.z - lv.z), cap = PULL_G * EARTH * dt; if (dv.length() > cap) dv.setLength(cap);
            rbs[k].setLinvel({ x: lv.x + dv.x, y: g.position[1] - c.y > 0.005 ? want.y : lv.y, z: lv.z + dv.y }, true);
          }
        }
      });
      for (const j of joints) if (j) j.j.configureMotorPosition(THREE.MathUtils.degToRad(j.h.angle(t)), j.h.stiffness ?? 400, j.h.damping ?? 40);
      for (let k = 0; k < sub; k++) world.step();
      record();
    }
    // A pulled body that ends far from its target was not following it.
    specs.forEach((b, k) => {
      if (b.mode !== 'pulled') return;
      const end = new THREE.Vector3(...b.target!(steps * dt).position), at = centreOf(k);
      if (at.distanceTo(end) > 0.3) fail(`bake.physics: ${b.object.name} ends ${at.distanceTo(end).toFixed(2)} m from its target; the pull cannot hold it there (an obstacle in the way, or a target too fast)`);
    });
    world.free();
    return frames;
  };
  const frames = run();
  const m = motion.baked(name, objects, 1 / fps, frames, hashFrames(frames), async () => hashFrames(run()), true);
  m.driven = specs.filter(b => (b.mode ?? 'free') !== 'keyed').map(b => b.object);
  // What hangs is not to be found standing on anything at the end.
  const held = new Set(links.flatMap(l => [l.a.body, l.b.body]).filter(k => k !== null));
  m.settling = specs.filter((b, i) => !held.has(i) && ((b.mode ?? 'free') === 'free' || b.mode === 'pulled')).map(b => b.object);
  if (links.length) drawLinks(arm, motion, m.name, links, objects, duration);
  return m;
}

/** One end as it is at the start: which body (null: it stays put), where in the world, and the object, if it is one. */
interface Tie { body: number | null; at: THREE.Vector3; of: THREE.Object3D | null }
interface Link { spring: boolean; a: Tie; b: Tie; length: number; stiffness: number; damping: number }
function linksOf(arm: Arm, spec: PhysicsSpec, objects: THREE.Object3D[]): Link[] {
  const tie = (e: End, who: string): Tie => {
    const q = e as { body?: unknown; at?: unknown };
    const of = e instanceof THREE.Object3D ? e : q && q.body instanceof THREE.Object3D ? q.body : null;
    const point = Array.isArray(e) ? e : of && !(e instanceof THREE.Object3D) ? q.at : undefined;
    if (point !== undefined && !(Array.isArray(point) && point.length === 3 && point.every(Number.isFinite))) fail(`bake.physics: ${who}: a point is [x, y, z]`);
    if (!of && !point) fail(`bake.physics: ${who}: an end is a body, { body, at: [x, y, z] } or a point [x, y, z]`);
    const k = of ? objects.indexOf(of) : -1;
    return { body: k < 0 ? null : k, of, at: point ? new THREE.Vector3(...(point as Vec3)) : new THREE.Box3().setFromObject(of!).getCenter(new THREE.Vector3()) };
  };
  const read = (l: LinkSpec, spring: boolean, i: number): Link => {
    const who = `${spring ? 'springs' : 'ropes'}[${i}]`, a = tie(l?.from, who), b = tie(l?.to, who);
    if (a.body === b.body) fail(`bake.physics: ${who}: from and to must be two bodies, or a body and something that stays put`);
    const apart = a.at.distanceTo(b.at), length = l.length ?? apart, stiffness = l.stiffness ?? 100;
    if (!(length >= 0 && Number.isFinite(length))) fail(`bake.physics: ${who}: length is in metres`);
    if (!spring && length < apart - 0.005) fail(`bake.physics: ${who}: it is ${length} m long and its ends are ${f2(apart)} m apart; place the body nearer or make it longer`);
    if (spring && !(stiffness > 0)) fail(`bake.physics: ${who}: stiffness is in N/m, over 0`);
    if (l.damping !== undefined && !(l.damping >= 0)) fail(`bake.physics: ${who}: damping is in N s/m, 0 or more`);
    return { spring, a, b, length, stiffness, damping: l.damping ?? 1 };
  };
  const list = (v: unknown, what: string): LinkSpec[] => (v === undefined ? [] : Array.isArray(v) ? v as LinkSpec[] : fail(`bake.physics: ${what} must be a list of { from, to }`));
  return [...list(spec.ropes, 'ropes').map((l, i) => read(l, false, i)), ...list(spec.springs, 'springs').map((l, i) => read(l, true, i))];
}

/** The ropes and springs, so they are seen: each a line of one length, laid between its ends at any time and drawn out to fit. A slack rope is shown straight. */
function drawLinks(arm: Arm, motion: MotionSystem, name: string, links: Link[], objects: THREE.Object3D[], duration: number): void {
  arm.scene.updateMatrixWorld(true);
  const lines = links.map((l, i) => {
    // Turned from the way it lay at the start: from straight up, one that hangs was half a turn off, and span about itself.
    const lies = new THREE.Vector3(0, l.b.at.y < l.a.at.y ? -1 : 1, 0);
    // Where each end is on its body, in the body's own frame.
    const ends = [l.a, l.b].map(e => (e.body === null ? () => e.at.clone() : (() => { const o = objects[e.body!], local = o.worldToLocal(e.at.clone()); return () => { o.updateWorldMatrix(true, false); return o.localToWorld(local.clone()); }; })()));
    const r = 0.008, coil = 0.035, geometry = l.spring
      ? new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 145 }, (_, k) => { const u = k / 144, a = u * 2 * Math.PI * 9, w = k < 8 || k > 136 ? 0 : coil; return new THREE.Vector3(w * Math.cos(a), u - 0.5, w * Math.sin(a)); })), 288, r * 0.7, 6)
      : new THREE.CylinderGeometry(r, r, 1, 8);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial(l.spring ? { color: '#9aa0a6', metalness: 0.9, roughness: 0.35 } : { color: '#8a6a43', roughness: 0.9 }));
    let n = i + 1; while (arm.scene.getObjectByName(`${name}-${l.spring ? 'spring' : 'rope'}-${n}`)) n++;
    mesh.name = `${name}-${l.spring ? 'spring' : 'rope'}-${n}`; mesh.castShadow = true; mesh.userData.armatureLink = true;
    arm.scene.add(mesh);
    arm.allow.floating(mesh, 'it is tied at its ends');
    for (const e of [l.a, l.b]) if (e.of) { arm.allow.overlap(mesh, e.of, 'it is tied to it'); if (e.body !== null) arm.allow.floating(e.of, `it hangs on a ${l.spring ? 'spring' : 'rope'}`); }
    return () => { const a = ends[0](), b = ends[1](), d = b.clone().sub(a), L = Math.max(1e-4, d.length()); mesh.position.copy(a).addScaledVector(d, 0.5); mesh.quaternion.setFromUnitVectors(lies, d.divideScalar(L)); mesh.scale.set(1, L, 1); mesh.updateMatrixWorld(true); };
  });
  const lay = () => { for (const f of lines) f(); };
  lay();
  motion.animate(`${name}-lines`, lay, { duration, loop: 'once', objects: arm.scene.children.filter(o => o.userData.armatureLink && o.name.startsWith(`${name}-`)) });
}

/** Most acceleration a pull gives a body, in g. */
const PULL_G = 0.5;

/** Walk an object along a path by collision queries (Rapier's kinematic character controller). */
export async function bakeMover(arm: Arm, motion: MotionSystem, object: THREE.Object3D, spec: { path: [number, number][]; speed?: number; name?: string; face?: boolean; fps?: number }) {
  if (!(object instanceof THREE.Object3D) || !object.name) fail('mover(object, { path }): object must be a named part or group');
  const path = spec?.path;
  if (!Array.isArray(path) || path.length < 2 || !path.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) fail('mover: path must be at least two [x, z] points');
  const speed = spec.speed ?? 1.2, fps = spec.fps ?? 60, face = spec.face ?? true;
  if (!(speed > 0 && speed <= 14)) fail('mover: speed must be over 0 and at most 14 m/s (the motion gate flags moves over 15 m/s as jumps)');
  const R: Rapier = await rapier();
  arm.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object), size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  const radius = Math.max(0.02, Math.min(size.x, size.z) / 2), half = Math.max(0, size.y / 2 - radius);
  const startPos = object.getWorldPosition(new THREE.Vector3()), offset = startPos.clone().sub(centre);
  const startQ = object.getWorldQuaternion(new THREE.Quaternion()), statics = staticsExcept(arm, [object]);
  const run = () => {
    const world = staticWorld(R, arm, statics); world.timestep = 1 / fps;
    const rb = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(path[0][0], centre.y, path[0][1]));
    const col = world.createCollider(R.ColliderDesc.capsule(half, radius), rb);
    // The controller keeps a small gap between the capsule and what it touches; on the ground the
    // recorded pose is lowered by the measured gap so the object stands on the floor.
    const kcc = world.createCharacterController(0.01);
    kcc.enableSnapToGround(0.3); kcc.enableAutostep(0.25, 0.1, false); kcc.setUp({ x: 0, y: 1, z: 0 });
    world.step();
    const frames: { p: Float64Array; q: Float64Array }[] = [];
    let seg = 1, yaw = 0, stall = 0, grounded = false;
    const push = () => {
      const t = rb.translation();
      if (grounded) { const hit = world.castRay(new R.Ray({ x: t.x, y: t.y - half - radius + 0.05, z: t.z }, { x: 0, y: -1, z: 0 }), 0.1, true, undefined, undefined, col); if (hit && hit.timeOfImpact > 0.05 && hit.timeOfImpact < 0.07) t.y -= hit.timeOfImpact - 0.05; }
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(startQ);
      const p = new THREE.Vector3(t.x, t.y, t.z).add(offset.clone().applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)));
      frames.push({ p: Float64Array.from([p.x, p.y, p.z]), q: Float64Array.from([q.x, q.y, q.z, q.w]) });
    };
    push();
    for (let s = 0; s < fps * 120 && seg < path.length; s++) {
      const here = rb.translation(), goal = new THREE.Vector3(path[seg][0], here.y, path[seg][1]), d = goal.clone().sub(new THREE.Vector3(here.x, here.y, here.z));
      if (d.length() < speed / fps) { seg++; if (seg >= path.length) break; continue; }
      d.setLength(speed / fps);
      if (face) yaw = Math.atan2(d.x, d.z);
      kcc.computeColliderMovement(col, { x: d.x, y: -9.81 / fps / fps * 10, z: d.z });
      const mv = kcc.computedMovement(); grounded = kcc.computedGrounded();
      stall = Math.hypot(mv.x, mv.z) < speed / fps * 0.05 ? stall + 1 : 0;
      rb.setNextKinematicTranslation({ x: here.x + mv.x, y: here.y + mv.y, z: here.z + mv.z });
      world.step(); push();
      if (stall > fps) fail(`mover ${object.name}: blocked near (${f2(here.x)}, ${f2(here.z)}) on the way to point ${seg} of the path for over a second; move the path off the obstacle`);
    }
    world.free();
    return frames;
  };
  const frames = run();
  return motion.baked(spec.name ?? `mover-${object.name}`, [object], 1 / fps, frames, hashFrames(frames), async () => hashFrames(run()));
}

export interface ClothSpec {
  /** A mesh, or a group of them, with enough corners to fold: new THREE.PlaneGeometry(1.2, 0.8, 30, 20). */
  object: THREE.Object3D;
  /** What is held where it is: an edge by its side ('left' is the least x), the two upper corners, places (each holds the corner nearest to it), or a test of a corner. Nothing: [] drops it. */
  pins?: 'top' | 'bottom' | 'left' | 'right' | 'corners' | Vec3[] | ((x: number, y: number, z: number) => boolean);
  /** m/s: a number blows towards +x. With wind the film goes round without a seam; without, it falls into place once. */
  wind?: number | Vec3;
  /** What it lies over and does not go through: balls, cylinders, and anything else as the box round it. */
  colliders?: THREE.Object3D[];
  duration?: number; name?: string;
}
/** Steps to one frame of a 60th of a second, and rounds over the threads in each. */
const CLOTH_STEPS = 12, CLOTH_ROUNDS = 4, SKIN = 0.008;

/** How one solid pushes a corner out of itself, in world metres. */
function pushOut(o: THREE.Object3D): ((p: Float64Array, i: number) => boolean)[] {
  return meshesOf(o).map(m => {
    const g = m.geometry; g.computeBoundingBox();
    const b = g.boundingBox!, mid = b.getCenter(new THREE.Vector3()), a = g.getAttribute('position'), v = new THREE.Vector3(), M = m.matrixWorld, inv = M.clone().invert(), s = new THREE.Vector3().setFromMatrixScale(M);
    let lo = Infinity, hi = 0; for (let k = 0; k < a.count; k++) { const d = v.fromBufferAttribute(a, k).sub(mid).length(); lo = Math.min(lo, d); hi = Math.max(hi, d); }
    const ball = a.count > 40 && hi - lo < 0.02 * hi, round = /Cylinder|Capsule/.test(g.type), h = b.getSize(new THREE.Vector3()).multiplyScalar(0.5), pad = [SKIN / s.x, SKIN / s.y, SKIN / s.z];
    return (p: Float64Array, i: number): boolean => {
      v.fromArray(p, i).applyMatrix4(inv).sub(mid);
      if (ball) { const r = hi + pad[0], d = v.length(); if (d >= r) return false; v.multiplyScalar(r / (d || 1e-9)); }
      else {
        const out = Math.max(h.x + pad[0], 0), over = h.y + pad[1] - Math.abs(v.y);
        if (over <= 0) return false;
        if (round) { const d = Math.hypot(v.x, v.z), r = out; if (d >= r) return false; if (over < r - d) v.y = Math.sign(v.y || 1) * (h.y + pad[1]); else { v.x *= r / (d || 1e-9); v.z *= r / (d || 1e-9); } }
        else { const x = h.x + pad[0] - Math.abs(v.x), z = h.z + pad[2] - Math.abs(v.z); if (x <= 0 || z <= 0) return false; if (over <= x && over <= z) v.y = Math.sign(v.y || 1) * (h.y + pad[1]); else if (x <= z) v.x = Math.sign(v.x || 1) * (h.x + pad[0]); else v.z = Math.sign(v.z || 1) * (h.z + pad[2]); }
      }
      v.add(mid).applyMatrix4(M).toArray(p, i); return true;
    };
  });
}

/** Cloth, worked out once: corners with threads between them (position-based), gravity, a gusting wind on every face, pins that hold, solids it lies over. It does not collide with itself. */
export function bakeCloth(arm: Arm, motion: MotionSystem, spec: ClothSpec) {
  const object = spec?.object; if (!(object instanceof THREE.Object3D) || !object.name) fail('bake.cloth: object must be a named part or group');
  const duration = spec.duration ?? 6; if (!(duration >= 0.5 && duration <= 20)) fail('bake.cloth: duration must be between 0.5 and 20 s');
  const W = new THREE.Vector3(...(typeof spec.wind === 'number' ? [spec.wind, 0, 0] as Vec3 : spec.wind ?? [0, 0, 0])), blows = W.length();
  if (!Number.isFinite(blows) || blows > 30) fail('bake.cloth: wind is a speed in m/s or [x, y, z], at most 30 m/s');
  arm.scene.updateMatrixWorld(true);
  // Corners at one place are one corner.
  const ids = new Map<string, number>(), rest: number[] = [], tris: number[] = [], v = new THREE.Vector3();
  const sheets = meshesOf(object).map(m => {
    const g = m.geometry.clone(), a = g.getAttribute('position'), of = new Int32Array(a.count); m.geometry = g; m.frustumCulled = false;
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); const k = `${Math.round(v.x * 2e4)},${Math.round(v.y * 2e4)},${Math.round(v.z * 2e4)}`; let n = ids.get(k); if (n === undefined) { ids.set(k, n = rest.length / 3); rest.push(v.x, v.y, v.z); } of[i] = n; }
    const I = g.getIndex(); for (let i = 0, n = I ? I.count : a.count; i + 2 < n; i += 3) { const t = [0, 1, 2].map(k => of[I ? I.getX(i + k) : i + k]); if (t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0]) tris.push(...t); }
    const sided = (q: THREE.Material): THREE.Material => { const c = q.clone(); c.side = THREE.DoubleSide; c.userData = q.userData; return c; }; m.material = Array.isArray(m.material) ? m.material.map(sided) : sided(m.material);
    return { m, g, of, back: m.matrixWorld.clone().invert() };
  });
  const n = rest.length / 3; if (n < 9 || !tris.length) fail(`bake.cloth: ${object.name} has too few corners to fold (${n}); give it segments, new THREE.PlaneGeometry(w, h, 30, 20)`);
  if (n > 4000) fail(`bake.cloth: ${object.name} has ${n} corners, at most 4000`);
  const x0 = Float64Array.from(rest), box = new THREE.Box3(); for (let i = 0; i < n; i++) box.expandByPoint(v.fromArray(x0, 3 * i));
  const size = box.getSize(new THREE.Vector3()), eps = 0.01 * Math.max(size.x, size.y, size.z), pinned = new Uint8Array(n), pins = spec.pins ?? 'top';
  const nearest = (p: THREE.Vector3): number => { let best = 0, d = Infinity; for (let i = 0; i < n; i++) { const q = v.fromArray(x0, 3 * i).distanceToSquared(p); if (q < d) { d = q; best = i; } } return best; };
  if (pins === 'corners') for (const x of [box.min.x, box.max.x]) pinned[nearest(new THREE.Vector3(x, box.max.y, (box.min.z + box.max.z) / 2))] = 1;
  else if (Array.isArray(pins)) for (const p of pins) { if (!(Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))) fail('bake.cloth: a pin is [x, y, z]'); pinned[nearest(new THREE.Vector3(...p))] = 1; }
  else {
    const test = typeof pins === 'function' ? pins : ({ top: (_x: number, y: number) => y > box.max.y - eps, bottom: (_x: number, y: number) => y < box.min.y + eps, left: (x: number) => x < box.min.x + eps, right: (x: number) => x > box.max.x - eps } as Record<string, (x: number, y: number, z: number) => boolean>)[pins] ?? fail(`bake.cloth: pins is 'top', 'bottom', 'left', 'right', 'corners', a list of [x, y, z] or (x, y, z) => true, not "${String(pins)}"`);
    for (let i = 0; i < n; i++) if (test(x0[3 * i], x0[3 * i + 1], x0[3 * i + 2])) pinned[i] = 1;
  }
  // Threads along every edge, and weaker ones across each pair of faces, so it does not fold to nothing.
  const threads: [number, number, number, number][] = [], seen = new Map<number, number>(), far = (a: number, b: number): number => Math.hypot(x0[3 * a] - x0[3 * b], x0[3 * a + 1] - x0[3 * b + 1], x0[3 * a + 2] - x0[3 * b + 2]);
  for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) { const a = tris[t + k], b = tris[t + ((k + 1) % 3)], c = tris[t + ((k + 2) % 3)], key = Math.min(a, b) * n + Math.max(a, b), other = seen.get(key); if (other === undefined) { seen.set(key, c); threads.push([a, b, far(a, b), 1]); } else if (other !== c) threads.push([c, other, far(c, other), 0.03]); }
  // Nothing is further from a pin than the cloth between them is long: that keeps a heavy sheet from stretching.
  const held = [...pinned.keys()].filter(i => pinned[i]), leash = Array.from({ length: n }, (_, i) => { let best = -1, d = Infinity; for (const p of held) { const q = far(i, p); if (q < d) { d = q; best = p; } } return [best, d] as const; });
  const solids = (spec.colliders ?? []).flatMap(o => (o instanceof THREE.Object3D ? pushOut(o) : fail('bake.cloth: colliders is a list of parts'))), floor = box.min.y > -0.001 ? SKIN / 2 : -Infinity;
  const fps = 60, dt = 1 / fps / CLOTH_STEPS, frames: Float32Array[] = [], frameCount = Math.round(duration * fps), blend = blows ? Math.round(Math.min(1.5, duration / 3) * fps) : 0, lead = blows ? 3 * fps : 0;
  const x = Float64Array.from(x0), was = Float64Array.from(x0), push = new Float64Array(3 * n), dir = blows ? W.clone().divideScalar(blows) : new THREE.Vector3(1, 0, 0), side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(); if (!side.lengthSq()) side.set(0, 0, 1);
  const damp = Math.exp(-1.2 * dt), TAU = 2 * Math.PI;
  for (let f = -lead; f <= frameCount + blend; f++) {
    if (f >= 0) frames.push(Float32Array.from(x));
    for (let s = 0; s < CLOTH_STEPS; s++) {
      const t = (f + s / CLOTH_STEPS) / fps;
      push.fill(0);
      // Each face takes the wind square on it; the gusts come round with the film, and run along the cloth.
      if (blows) for (let k = 0; k < tris.length; k += 3) {
        const a = 3 * tris[k], b = 3 * tris[k + 1], c = 3 * tris[k + 2];
        const ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], wx = x[c] - x[a], wy = x[c + 1] - x[a + 1], wz = x[c + 2] - x[a + 2];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        const along = x[a] * dir.x + x[a + 1] * dir.y + x[a + 2] * dir.z, phase = along * 7 + x[a + 1] * 3, g = 1 + 0.3 * Math.sin((TAU * 3 * t) / duration - phase * 0.3), q = blows * (0.3 * Math.sin((TAU * Math.round(1.3 * duration) * t) / duration - phase) + 0.15 * Math.sin((TAU * Math.round(2.3 * duration) * t) / duration - phase * 1.7));
        const rx = W.x * g + side.x * q - (x[a] - was[a]) / dt, ry = W.y * g + side.y * q - (x[a + 1] - was[a + 1]) / dt, rz = W.z * g + side.z * q - (x[a + 2] - was[a + 2]) / dt, into = 2.2 * (rx * nx + ry * ny + rz * nz);
        for (const i of [a, b, c]) { push[i] += (into * nx + 0.15 * rx) / 2; push[i + 1] += (into * ny + 0.15 * ry) / 2; push[i + 2] += (into * nz + 0.15 * rz) / 2; }
      }
      for (let i = 0; i < n; i++) { if (pinned[i]) continue; for (let k = 0; k < 3; k++) { const j = 3 * i + k, p = x[j]; x[j] += (p - was[j]) * damp + (push[j] - (k === 1 ? EARTH : 0)) * dt * dt; was[j] = p; } }
      for (let r = 0; r < CLOTH_ROUNDS; r++) for (const [a, b, len, stiff] of threads) {
        const i = 3 * a, j = 3 * b, dx = x[j] - x[i], dy = x[j + 1] - x[i + 1], dz = x[j + 2] - x[i + 2], d = Math.hypot(dx, dy, dz), wa = pinned[a] ? 0 : 1, wb = pinned[b] ? 0 : 1;
        if (d < 1e-9 || !(wa + wb)) continue; const k = (stiff * (d - len)) / d / (wa + wb);
        x[i] += wa * k * dx; x[i + 1] += wa * k * dy; x[i + 2] += wa * k * dz; x[j] -= wb * k * dx; x[j + 1] -= wb * k * dy; x[j + 2] -= wb * k * dz;
      }
      for (let i = 0; i < n; i++) {
        if (pinned[i]) continue; const j = 3 * i, [p, most] = leash[i];
        if (p >= 0) { const dx = x[j] - x[3 * p], dy = x[j + 1] - x[3 * p + 1], dz = x[j + 2] - x[3 * p + 2], d = Math.hypot(dx, dy, dz); if (d > most * 1.01) { const k = (most * 1.01) / d; x[j] = x[3 * p] + dx * k; x[j + 1] = x[3 * p + 1] + dy * k; x[j + 2] = x[3 * p + 2] + dz * k; } }
        let lies = false; for (const solid of solids) lies = solid(x, j) || lies; if (x[j + 1] < floor) { x[j + 1] = floor; lies = true; }
        // What lies on something is held a little by it.
        if (lies) for (let k = 0; k < 3; k++) was[j + k] += 0.2 * (x[j + k] - was[j + k]);
      }
    }
  }
  // Its end runs into its beginning: the first stretch is what would have come after the last, going over into what did come.
  const out = frames.slice(0, frameCount);
  for (let i = 0; i < blend; i++) { const k = i / blend, s = k * k * (3 - 2 * k), a = frames[frameCount + i], b = frames[i]; out[i] = a.map((q, j) => q + (b[j] - q) * s); }
  if (!blows) out.push(frames[frameCount]); else out.push(out[0]);
  const p = new THREE.Vector3(), lay = (t: number): void => {
    const u = Math.max(0, Math.min(t * fps, out.length - 1)), i = Math.min(out.length - 2, Math.floor(u)), k = u - i, a = out[i], b = out[i + 1];
    for (const q of sheets) { const at = q.g.getAttribute('position') as THREE.BufferAttribute; for (let c = 0; c < at.count; c++) { const j = 3 * q.of[c]; p.set(a[j] + (b[j] - a[j]) * k, a[j + 1] + (b[j + 1] - a[j + 1]) * k, a[j + 2] + (b[j + 2] - a[j + 2]) * k).applyMatrix4(q.back); at.setXYZ(c, p.x, p.y, p.z); } at.needsUpdate = true; q.g.computeVertexNormals(); q.g.computeBoundingBox(); q.g.computeBoundingSphere(); }
  };
  lay(0);
  for (const q of sheets) SOFT.add(q.m);
  arm.allow.floating(object, 'cloth hangs from its pins or lies over what is under it');
  for (const o of spec.colliders ?? []) arm.allow.overlap(object, o, 'the cloth lies on it');
  let name = spec.name ?? `cloth-${object.name}`; while (motion.motions.some(m => m.name === name)) name += '-2';
  motion.animate(name, lay, { duration, loop: blows ? 'repeat' : 'once', objects: [object] });
  return { name, duration, corners: n, pinned: held.length };
}
