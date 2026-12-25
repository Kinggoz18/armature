// The bones a skin hangs on when a body moves, and which of them each place of it follows. The chest is one bone and the loin is five, so that a back bends where a back bends; between the two bones of
// every shoulder, elbow, knee, wrist and heel stands a third, turned half as far, or the skin would fold in like a drinking straw. How far a place follows a leg and how far the trunk is told by where it lies
// on both, and goes over from one to the other across the whole breadth of the shoulder and the thigh. A hair goes with the place it grows from.
import * as THREE from 'three';
import { linesOf } from './flesh.ts';
import type { Bones, Build } from './bones.ts';

/** What a body does at a moment: its joints, where its head is turned, how its tail is carried. */
export interface Moment { bones: Bones; turn: number; nod: number; breath: number; /** How each foot is tipped about its toe, in degrees. */ tip: number[]; /** Sideways swing of the tail, in degrees at its root, where nothing says more of it. */ tail: number; /** How it is carried at a share of its length: `much` of the way from how it hangs to so many degrees above level, a wave on top of that, and to its left. */ tailAt?: (f: number) => { up: number; much: number; wave: number; aside: number }; /** The top of each shoulder blade. */ blades?: (THREE.Vector3 | null)[]; /** How far its ears are laid back, how far those that hang fly up, and which of them, left and right, is just flicked: each 0 to 1. */ ears?: { laid: number; lift: number; flick: [number, number] } }
export interface Rest { bones: Bones; /** The tail's line as it was built, from inside the rump. */ tail: THREE.Vector3[]; turn: number; nod: number; tilt: number; /** What stands or hangs at its head: where that is made, the half breadth and depth of the skull and its length, and how the ears are. */ ears?: { place: THREE.Matrix4; wx: number; hy: number; skull: number; shape: string } }
export type Holds = ('trunk' | 'neck' | 'head' | 'ears' | 'leg' | 'tail')[] | 'head';

const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x)), smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Where the bones of the back are, as shares of the trunk's length: one for the hips, five for the loin, one for the chest. */
const BACK: [string, number][] = [['hips', -0.4], ['loin', -0.27], ['loin-2', -0.2], ['loin-3', -0.13], ['loin-4', -0.055], ['ribs', 0.03], ['chest', 0.2]];
const NECK = 4, TAIL = 9, ONE = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(1, 0, 0);
/** A piece of a limb: where it begins, which way and how far it goes, how thick it is and which bone it is. */
interface Run { x: number; y: number; z: number; dx: number; dy: number; dz: number; l2: number; r: number; bone: number }
interface Limb { side: number; fore: boolean; runs: Run[]; /** The bone between a piece and the one after it. */ joints: number[]; /** How many of its pieces lie on the trunk. */ high: number }
interface Can { trunk: boolean; neck: boolean; leg: boolean; tail: boolean; ears: boolean }
const run = (a: THREE.Vector3, c: THREE.Vector3, r: number, bone: number): Run => ({ x: a.x, y: a.y, z: a.z, dx: c.x - a.x, dy: c.y - a.y, dz: c.z - a.z, l2: Math.max(1e-12, a.distanceToSquared(c)), r, bone });
/** How far a place is from a piece, in its thicknesses; `flat`: how much of what is sideways counts. */
const apart = (s: Run, x: number, y: number, z: number, flat = 1): number => { const ax = x - s.x, ay = y - s.y, az = z - s.z, t = clamp((ax * s.dx + ay * s.dy + az * s.dz) / s.l2), ex = (ax - s.dx * t) * flat, ey = ay - s.dy * t, ez = az - s.dz * t; return Math.sqrt(ex * ex + ey * ey + ez * ez) / s.r; };
const nearestOn = (l: Run[], x: number, y: number, z: number): { u: number; d: number } => { let d = Infinity, u = 0; l.forEach((s, k) => { const ax = x - s.x, ay = y - s.y, az = z - s.z, t = clamp((ax * s.dx + ay * s.dy + az * s.dz) / s.l2), e = Math.hypot(ax - s.dx * t, ay - s.dy * t, az - s.dz * t); if (e < d) { d = e; u = k + t; } }); return { u, d }; };

export class Rig {
  readonly names: string[] = []; readonly rest: THREE.Matrix4[]; readonly bones: THREE.Bone[]; readonly skeleton: THREE.Skeleton;
  private readonly r: Rest; private readonly build: Build; private readonly H: number; private readonly L: number; private readonly D: number; private readonly W: number; private readonly limbs: Limb[] = []; private readonly neckRuns: Run[]; private readonly tailLine: THREE.Vector3[]; private readonly tailRuns: Run[]; private readonly at0: { neck: number; head: number; tail: number; ears: number }; private readonly intoHead: THREE.Matrix4 | null = null; /** Which way its face looks as it lies at rest. */ private readonly face0: THREE.Vector3; private readonly lines: ReturnType<typeof linesOf>;
  constructor(r: Rest, H: number) {
    this.r = r; const B = r.bones.build, b = r.bones, t = (B.legs.thick * H) / 2; this.build = B; this.H = H; this.L = B.trunk.length * H; this.D = B.trunk.deep * H; this.W = B.trunk.wide * H; this.lines = linesOf(b, H, this.D, this.W); const { D } = this;
    this.names.push(...BACK.map(k => k[0])); const neck = this.names.length; for (let k = 0; k < NECK; k++) this.names.push(k ? `neck-${k + 1}` : 'neck'); const head = this.names.length; this.names.push('head');
    b.legs.forEach((l, i) => {
      const n = `leg-${i + 1}`, runs: Run[] = [], joints: number[] = [], add = (name: string, a: THREE.Vector3, c: THREE.Vector3, w: number): void => { runs.push(run(a, c, w, this.names.length)); this.names.push(`${n}-${name}`); }, joint = (name: string): void => { joints.push(this.names.length); this.names.push(`${n}-${name}`); };
      if (l.fore) { add('blade', this.bladeTop(b, l.side, l.dz), l.root, 0.24 * D); joint('shoulder'); }
      add('upper', l.root, l.bend, l.fore ? 0.24 * D : 0.33 * D); joint(l.fore ? 'elbow' : 'knee'); add('lower', l.bend, l.ankle, 1.6 * t); joint(l.fore ? 'wrist' : 'heel'); add('shank', l.ankle, l.ball, 1.15 * t); joints.push(-1); add('foot', l.ball, l.foot.clone().add(new THREE.Vector3(0, 0, 2 * t)), 1.2 * t); this.limbs.push({ side: l.side, fore: l.fore, runs, joints, high: l.fore ? 2 : 1 });
    });
    const ears = r.ears && r.ears.shape !== 'none' && r.ears.shape !== 'fan' ? this.names.length : -1; if (ears >= 0) { this.names.push('ear-left', 'ear-right'); this.intoHead = r.ears!.place.clone().invert(); }
    const tail = this.names.length; this.tailLine = r.tail.length > 2 ? new THREE.CatmullRomCurve3(r.tail.slice(1), false, 'centripetal').getSpacedPoints(TAIL) : []; for (let k = 0; k < TAIL && this.tailLine.length; k++) this.names.push(`tail-${k + 1}`);
    this.face0 = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(-THREE.MathUtils.degToRad(r.nod), THREE.MathUtils.degToRad(r.turn), THREE.MathUtils.degToRad(r.tilt), 'YXZ')); { const N = this.along(b), T = this.tailLine; this.neckRuns = N.slice(1).map((q, k) => run(N[k], q, 1, 0)); this.tailRuns = T.slice(1).map((q, k) => run(T[k], q, 1, 0)); } this.at0 = { neck, head, tail, ears }; const still: Moment = { bones: b, turn: 0, nod: 0, tail: 0, breath: 0, tip: [] };
    this.rest = this.frames(still, true); this.bones = this.names.map((n, i) => { const o = new THREE.Bone(); o.name = n; this.rest[i].decompose(o.position, o.quaternion, o.scale); return o; }); this.skeleton = new THREE.Skeleton(this.bones, this.rest.map(m => m.clone().invert()));
  }
  private bladeTop(b: Bones, side: number, dz: number): THREE.Vector3 { return b.trunk(0.215 * this.L + dz, this.H - 0.16 * this.D, side * 0.2 * this.W); }
  /** The line of the neck, from where it leaves the chest to the head. */
  private along(b: Bones): THREE.Vector3[] { return new THREE.CatmullRomCurve3(b.neck.slice(1), false, 'centripetal').getSpacedPoints(NECK); }
  /** Where every bone is at a moment. */
  private frames(m: Moment, still = false): THREE.Matrix4[] {
    const b = m.bones, out: THREE.Matrix4[] = [], { H, L, D } = this, k = m.breath * 0.012;
    // Down a bone, square to it and to the side of the body.
    const turnTo = (a: THREE.Vector3, c: THREE.Vector3, side = X): THREE.Quaternion => { const y = c.clone().sub(a); if (y.lengthSq() < 1e-16) y.set(0, -1, 0); y.normalize(); const x = side.clone().addScaledVector(y, -side.dot(y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); }, put = (o: THREE.Vector3, q: THREE.Quaternion, s = ONE) => { out.push(new THREE.Matrix4().compose(o, q, s)); };
    const back = (z: number): THREE.Quaternion => { const q = b.bent(z), up = b.up.clone().multiplyScalar(Math.cos(q.pitch)).addScaledVector(b.ahead, -Math.sin(q.pitch)), ahead = b.ahead.clone().multiplyScalar(Math.cos(q.pitch)).addScaledVector(b.up, Math.sin(q.pitch)), side = X.clone().multiplyScalar(Math.cos(q.yaw)).addScaledVector(ahead, -Math.sin(q.yaw)).applyAxisAngle(ahead, q.roll ?? 0).normalize(), y = up.applyAxisAngle(ahead, q.roll ?? 0).addScaledVector(side, 0); y.addScaledVector(side, -y.dot(side)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, y, side.clone().cross(y))); };
    BACK.forEach(([, z], n) => put(b.trunk(z * L, H - 0.2 * D), back(z * L), n > 4 ? new THREE.Vector3(1 + k * 1.6, 1 + k, 1) : ONE));
    const N = this.along(b); for (let i = 0; i < NECK; i++) put(N[i], turnTo(N[i], N[i + 1], b.neckSide));
    const face = new THREE.Quaternion().setFromEuler(new THREE.Euler(-THREE.MathUtils.degToRad(this.r.nod + m.nod), THREE.MathUtils.degToRad(this.r.turn + m.turn), THREE.MathUtils.degToRad(this.r.tilt), 'YXZ')); put(b.neckEnd, face);
    b.legs.forEach((l, i) => {
      const a = THREE.MathUtils.degToRad(m.tip[i] ?? 0), toe = new THREE.Quaternion().setFromAxisAngle(X, a), upper = turnTo(l.root, l.bend), lower = turnTo(l.bend, l.ankle), last = turnTo(l.ankle, l.ball); if (l.fore) { const top = m.blades?.[i] ?? this.bladeTop(b, l.side, l.dz), q = turnTo(top, l.root); put(top, q); put(l.root, this.between(q, upper, i, 2, still)); }
      put(l.root, upper); put(l.bend, this.between(upper, lower, i, 0, still)); put(l.bend, lower); put(l.ankle, this.between(lower, last, i, 1, still)); put(l.ankle, last); put(l.ball, toe);
    });
    if (this.at0.ears >= 0) {
      // Each about its root, in the frame the head was made in: back, and out to its side.
      const e = this.r.ears!, was = this.earRoot(1), o = m.ears ?? { laid: 0, lift: 0, flick: [0, 0] as [number, number] }, hangs = e.shape === 'hanging', back = ({ pointed: 34, long: 62, leaf: 40, round: 22, hanging: 14 } as Record<string, number>)[e.shape] ?? 0, onHead = new THREE.Matrix4().compose(b.neckEnd, face, ONE).multiply(this.headRest().invert()).multiply(e.place);
      for (const [i, side] of [1, -1].entries()) { const f = o.flick[i], root = new THREE.Vector3(was.x * side, was.y, was.z), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-THREE.MathUtils.degToRad(back * o.laid + 16 * f), 0, side * THREE.MathUtils.degToRad(hangs ? 40 * o.lift + 22 * f : -5 * o.lift - 14 * f), 'ZXY')); out.push(onHead.clone().multiply(new THREE.Matrix4().compose(root, turn, ONE))); }
    }
    // The tail hangs from the rump and follows it; each piece swings a little later than the one before.
    const T = this.tailLine; if (T.length) {
      const r0 = this.r.bones, root = -0.4 * L, tucked = b.pitch + b.bent(root).pitch - r0.pitch - r0.bent(root).pitch, frame = (q: Bones): THREE.Matrix4 => { const w = q.bent(root), up = q.up.clone().multiplyScalar(Math.cos(w.pitch)).addScaledVector(q.ahead, -Math.sin(w.pitch)), ahead = q.ahead.clone().multiplyScalar(Math.cos(w.pitch)).addScaledVector(q.up, Math.sin(w.pitch)); return new THREE.Matrix4().makeBasis(X, up, ahead).setPosition(q.trunk(root, H - 0.3 * D)); }, own = frame(b).multiply(frame(r0).invert());
      let at = T[0].clone().applyMatrix4(own); for (let q = 0; q < TAIL; q++) {
        const d = T[q + 1].clone().sub(T[q]), long = d.length(), f = q / (TAIL - 1), hold = m.tailAt?.(f), /* it leaves the rump the way the rump is turned, and from there on goes over into how it is carried */ hangs = Math.atan2(d.y, Math.max(1e-9, -d.z)) - tucked, a = hold ? hangs + ((THREE.MathUtils.degToRad(hold.up) - hangs) * hold.much + THREE.MathUtils.degToRad(hold.wave)) * smooth(-0.12, 0.34, f) : 0, yaw = THREE.MathUtils.degToRad(hold ? hold.aside : m.tail * (0.55 + 0.75 * f)), way = hold ? new THREE.Vector3(0, Math.sin(a), -Math.cos(a)).multiplyScalar(long) : d.transformDirection(own).multiplyScalar(long); way.applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw); const next = at.clone().add(way); put(at, turnTo(at, next)); at = next;
      }
    }
    return out;
  }
  /** Where the head's bone is at rest. */
  private headRest(): THREE.Matrix4 { const r = this.r; return new THREE.Matrix4().compose(r.bones.neckEnd, new THREE.Quaternion().setFromEuler(new THREE.Euler(-THREE.MathUtils.degToRad(r.nod), THREE.MathUtils.degToRad(r.turn), THREE.MathUtils.degToRad(r.tilt), 'YXZ')), ONE); }
  /** Where an ear is set on, in the frame the head was made in. */
  private earRoot(side: number): THREE.Vector3 { const e = this.r.ears!; return e.shape === 'hanging' ? new THREE.Vector3(side * 0.9 * e.wx, 0.6 * e.hy, -0.1 * e.skull) : new THREE.Vector3(side * 0.6 * e.wx, 0.74 * e.hy, -0.16 * e.skull); }
  /** How much of a place on the head belongs to an ear, and to which: 1 the left, -1 the right. */
  private earOf(px: number, py: number, pz: number): number {
    const e = this.r.ears!, q = this.p0.set(px, py, pz).applyMatrix4(this.intoHead!), x = Math.abs(q.x) / e.wx, y = q.y / e.hy, z = q.z / e.skull, side = q.x >= 0 ? 1 : -1; if (z > 0.3 || z < -0.9) return 0;
    return side * (e.shape === 'hanging' ? smooth(0.93, 1.07, x) * (y < 0.75 ? 1 : 0) : smooth(0.86, 1.2, y + 0.35 * Math.max(0, x - 0.55)));
  }
  private readonly p0 = new THREE.Vector3();
  /** Halfway between two bones: from how they stood to one another at rest, half of what has come to it. */
  private readonly half: THREE.Quaternion[][] = [];
  private between(a: THREE.Quaternion, c: THREE.Quaternion, limb: number, joint: number, still: boolean): THREE.Quaternion {
    const own = (this.half[limb] ??= []); if (still) { own[joint] = a.clone().invert().multiply(c); return a.clone().slerp(c, 0.5); }
    // The turn the lower one has made beside the upper one since it was at rest, halved, on top of how the middle one stood.
    const rest = own[joint], now = a.clone().invert().multiply(c), since = now.multiply(rest.clone().invert()), midRest = new THREE.Quaternion().slerp(rest, 0.5); return a.clone().multiply(new THREE.Quaternion().slerp(since, 0.5)).multiply(midRest);
  }
  at(m: Moment): void { this.frames(m).forEach((f, i) => f.decompose(this.bones[i].position, this.bones[i].quaternion, this.bones[i].scale)); }

  /** How far a place of the skin follows each bone, as it lies at rest. */
  private follows(px: number, py: number, pz: number, can: Can, w: Float64Array): void {
    w.fill(0); const b = this.r.bones, { H, L, D, W, at0, lines: line } = this, ry = py - b.hip.y, rz = pz - b.hip.z, z = ry * b.ahead.y + rz * b.ahead.z + b.hip.z, y = ry * b.up.y + rz * b.up.z + H * (1 + this.build.trunk.rump) - 0.36 * D; let left = 1;
    if (can.tail && this.tailRuns.length) {
      const q = nearestOn(this.tailRuns, px, py, pz), whole = !can.trunk, share = whole ? 1 : smooth(-0.44 * L, -0.56 * L, z);
      if (share > 0) { const k = clamp(q.u - 0.5, 0, TAIL - 1), i = Math.floor(k), f = k - i, into = whole ? smooth(0, 0.9, q.u) : 1; w[at0.tail + i] += share * (1 - f) * into; w[at0.tail + Math.min(TAIL - 1, i + 1)] += share * f * into; w[0] += share * (1 - into); left -= share; if (left <= 1e-6) return; }
    }
    // Where it is on the neck, and how much of the neck it is.
    let nu = 0, isNeck = 0; if (can.neck) { const q = nearestOn(this.neckRuns, px, py, pz), r = (this.build.neck.thick * H) / 2; nu = q.u; isNeck = can.trunk ? 1 - smooth(1.6, 2.5, q.d / r) : 1; }
    if (can.leg) {
      // How far out on the trunk it lies: 1 on its skin.
      let i = 0; while (i < line.length - 2 && z > line[i + 1].z) i++; const A = line[i], C = line[i + 1], f = clamp((z - A.z) / (C.z - A.z)), top = A.top + (C.top - A.top) * f, low = A.low + (C.low - A.low) * f, wide = A.half + (C.half - A.half) * f, past = Math.max(0, line[0].z - z, z - line[line.length - 1].z) / (0.12 * L), out = Math.hypot(px / wide, (y - (top + low) / 2) / Math.max(1e-6, (top - low) / 2), past), on = Math.max(1 - smooth(1.08, 1.5, out), isNeck * smooth(-0.1, 0.7, nu));
      let best = -1, near = Infinity; for (let n = 0; n < this.limbs.length; n++) { const q = this.limbs[n]; if (px * q.side < -0.02 * W) continue; let m = Infinity; for (let j = 0; j < q.runs.length; j++) { const e = apart(q.runs[j], px, py, pz, j < q.high ? 0.45 : 1); if (e < m) m = e; } if (m < near) { near = m; best = n; } }
      if (best >= 0 && near < 4) {
        const q = this.limbs[best], x = (px * q.side) / (W / 2), v = q.runs.map((s, j) => { const e = apart(s, px, py, pz, j < q.high ? 0.45 : 1); return 1 / (e * e * e * e + 0.004); }); let hi = 0; for (let j = 1; j < v.length; j++) if (v[j] > v[hi]) hi = j;
        // Below the elbow and the knee all of it is leg. Above, what lies on the trunk is as much of it as it is over the muscle and to the side, and what is off the trunk is leg, but for the middle between
        // both; over the hip and at the top of the blade it is trunk again. All of it goes over slowly: skin is one sheet, and where it was shared out at a line the thigh stood on the body like a cap.
        const s0 = q.runs[0], along = ((px - s0.x) * s0.dx + (py - s0.y) * s0.dy + (pz - s0.z) * s0.dz) / s0.l2, /* the flank before the thigh does not turn with it, it stretches: turned with it, it swung down into a paunch whenever the leg went back */ ahead = q.fore ? 0 : ((py - s0.y) * s0.dz - (pz - s0.z) * s0.dy) / Math.sqrt(s0.l2) / s0.r, before = Math.max(0, ahead - 0.1), seat = clamp(-ahead - 0.1), root = hi > 0 && q.fore ? 1 : q.fore ? smooth(-0.3, 0.75, along) : smooth(-0.42 - 0.35 * seat, 0.42 + 0.3 * seat, along - 0.62 * before) * (1 - smooth(0.2, 0.85, before) * (1 - smooth(0.72, 0.95, along) * (1 - smooth(0.4, 0.8, near))));
        const own = hi >= q.high ? 1 - smooth(2.6, 4, near) : root * Math.max(smooth(0.1, 0.6, x) * (1 - smooth(q.fore ? 0.45 : 0.5 - 0.15 * Math.min(1, before), q.fore ? 2.1 : 2 - 0.5 * Math.min(1, before), near)) * (q.fore && hi === 0 ? 0.85 : 1), (1 - on) * smooth(0.04, 0.3, x) * (1 - smooth(1.2, 2.6, near)));
        // Of the piece it is on and the better of its neighbours; and what they have in common goes to the joint between them.
        const lo = hi === 0 ? 1 : hi === v.length - 1 ? hi - 1 : v[hi - 1] > v[hi + 1] ? hi - 1 : hi + 1, a = Math.min(hi, lo), c = Math.max(hi, lo), sum = v[a] + v[c], E = v[a] / sum, G = v[c] / sum, j = q.joints[a], both = j >= 0 ? Math.min(E, G) : 0, give = left * own; w[q.runs[a].bone] += give * (E - both); w[q.runs[c].bone] += give * (G - both); if (j >= 0) w[j] += give * 2 * both; left -= give;
      }
    }
    if (isNeck > 0) {
      const share = can.trunk ? smooth(-0.1, 2.5, nu) * isNeck : 1, k = Math.max(0, nu - 0.5), give = left * share, /* skull and neck are two skins that lie in one another: both go over from neck to head in the same place */ last = smooth(-1, 0.05, ((px - b.neckEnd.x) * this.face0.x + (py - b.neckEnd.y) * this.face0.y + (pz - b.neckEnd.z) * this.face0.z) / (0.45 * this.build.neck.thick * H)), i = Math.min(NECK - 1, Math.floor(k)), f = i >= NECK - 1 ? 0 : k - i;
      const ear = can.ears && last > 0 ? this.earOf(px, py, pz) : 0, own = Math.abs(ear); w[at0.head] += give * last * (1 - own); if (own > 0) w[at0.ears + (ear > 0 ? 0 : 1)] += give * last * own; w[at0.neck + i] += give * (1 - last) * (1 - f); w[at0.neck + Math.min(NECK - 1, i + 1)] += give * (1 - last) * f; left -= give;
    }
    // Along the back: from one bone to the next.
    if (left > 0) { const s = z / L, n = BACK.length, at = (k: number) => (k === 0 ? BACK[1][1] - 0.075 : k === n - 1 ? BACK[n - 1][1] - 0.095 : BACK[k][1]); if (s <= at(0)) w[0] += left; else if (s >= at(n - 1)) w[n - 1] += left; else { let i = 0; while (i < n - 2 && s > at(i + 1)) i++; const f = clamp((s - at(i)) / (at(i + 1) - at(i))); w[i] += left * (1 - f); w[i + 1] += left * f; } }
  }
  /** `only`: what a piece may follow. `hairs`: it is made of many small pieces, one after the other, each beginning where it grows, and the whole of one follows what its root does. */
  weigh(g: THREE.BufferGeometry, only: Holds, hairs = false): void {
    const P = g.getAttribute('position'), n = P.count, idx = new Uint16Array(4 * n), wt = new Float32Array(4 * n), p = new THREE.Vector3(), I = g.index?.array;
    if (only === 'head') for (let i = 0; i < n; i++) { idx[4 * i] = this.at0.head; wt[4 * i] = 1; }
    else {
      const w = new Float64Array(this.names.length), has = (k: 'trunk' | 'neck' | 'head' | 'ears' | 'leg' | 'tail') => only.includes(k), can: Can = { trunk: has('trunk'), neck: has('neck') || has('head'), leg: has('leg'), tail: has('tail'), ears: this.at0.ears >= 0 && has('ears') }, put = (i: number): void => { this.follows(p.x, p.y, p.z, can, w); let sum = 0; for (let q = 0; q < 4; q++) { let best = -1, v = 1e-5; for (let k = 0; k < w.length; k++) if (w[k] > v) { v = w[k]; best = k; } if (best < 0) break; idx[4 * i + q] = best; wt[4 * i + q] = v; sum += v; w[best] = 0; } if (sum > 0) for (let q = 0; q < 4; q++) wt[4 * i + q] /= sum; else { idx[4 * i] = 0; wt[4 * i] = 1; } };
      const starts = I && hairs ? this.strands(I, n) : null;
      if (starts) for (let s = 0; s < starts.length; s++) { const from = starts[s], to = starts[s + 1] ?? n; p.set(P.getX(from), P.getY(from), P.getZ(from)); if (to - from > 1) p.add(new THREE.Vector3(P.getX(from + 1), P.getY(from + 1), P.getZ(from + 1))).multiplyScalar(0.5); put(from); for (let i = from + 1; i < to; i++) for (let q = 0; q < 4; q++) { idx[4 * i + q] = idx[4 * from + q]; wt[4 * i + q] = wt[4 * from + q]; } }
      else for (let i = 0; i < n; i++) { p.fromBufferAttribute(P, i); put(i); }
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4));
  }
  private strands(I: ArrayLike<number>, n: number): number[] { const out = [0]; let most = -1; for (let t = 0; t < I.length; t += 3) { const lo = Math.min(I[t], I[t + 1], I[t + 2]), hi = Math.max(I[t], I[t + 1], I[t + 2]); if (lo > most && most >= 0) out.push(lo); most = Math.max(most, hi); } return out.filter(v => v < n); }
}
