// The bones of a person: how long and how thick each is for a height, an age and a build, and where they are for what the person is doing.
// A program names a stance and says in plain words what an arm or a leg does instead; feet are then put on the ground, hands where they
// were sent, and the joints between are found from the lengths of the bones. Weight is on one leg and nothing is quite level, as in anybody
// who stands and is not a dummy. +Z is where the person faces, +X is their left.
import { core, paunch } from './flesh.ts';
import { add3, sub3, by, back, both, clamp, cross3, dot3, field, inverse, len3, lerp3, mix, smooth, turned, unit3, UPRIGHT, type Turn, type V3 } from './field.ts';

export const STANCES = ['stand', 'walk', 'run', 'sit', 'kneel', 'crouch', 'lean'] as const;
export type Stance = (typeof STANCES)[number];
export interface Build { height: number; age: number; /** 0 a man's proportions, 1 a woman's. */ woman: number; heads?: number; shoulders: number; chest: number; waist: number; hips: number; muscle: number; fat: number; legs: number; neck: number; /** A belly of its own, over what the weight gives: 0.5 a paunch, 0.8 a child soon to be born. */ belly?: number }
/** Everything that is a size, in metres. */
export interface Size extends Build {
  child: number; head: number; hip: number; knee: number; ankle: number; upper: number; fore: number; hand: number; foot: number; footWide: number; sx: number; hx: number; shoulderUp: number; neckUp: number; atlas: number;
  chestW: number; chestD: number; waistW: number; waistD: number; hipW: number; hipD: number; belly: number; neckW: number; neckD: number;
  rArm: number; rElbow: number; rFore: number; rWrist: number; rThigh: number; rKnee: number; rCalf: number; rAnkle: number;
}
const along = (x: number, pts: [number, number][]): number => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return mix(pts[i - 1][1], pts[i][1], (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])); return pts[pts.length - 1][1]; };
export const usualHeight = (age: number, woman: number): number => along(age, [[1, 0.76], [2, 0.87], [4, 1.03], [6, 1.16], [8, 1.28], [10, 1.39], [12, 1.5], [15, mix(1.68, 1.61, woman)], [18, mix(1.77, 1.65, woman)], [60, mix(1.76, 1.64, woman)], [85, mix(1.7, 1.57, woman)]]);
/** How much fat somebody carries, 0 to 1.2, from what they weigh, for how tall, how old and how muscular they are: a weight is known, a share of fat is not. */
export const fatOf = (kilos: number, height: number, age: number, muscle: number): number => { const usual = along(age, [[1, 17.5], [2, 16.5], [5, 15.4], [8, 16], [11, 17.6], [14, 19.6], [17, 21.2], [20, 22.2]]), index = (kilos / (height * height)) * (22.2 / usual) - (4.5 * (muscle - 0.4)) / 0.6; return along(index, [[14.5, 0], [17, 0.045], [19, 0.13], [22.2, 0.28], [25, 0.42], [28, 0.6], [32, 0.85], [37, 1.08], [42, 1.2], [52, 1.42], [66, 1.66]]); };
/** Measured on people: shares of the height for lengths, and girths that go with a build. */
export function sizesOf(b: Build): Size {
  // The very young are short in the leg and the arm, narrow in the shoulder and round in the belly: one of four is no small ten year old.
  const H = b.height, w = b.woman, c = smooth(17, 4, b.age), y = smooth(8.5, 2.2, b.age), heads = b.heads ?? (b.age >= 17 ? H / (mix(0.232, 0.219, w) * (H / mix(1.77, 1.65, w)) ** 0.4) : along(b.age, [[1, 4.2], [2, 4.7], [4, 5.2], [6, 5.8], [8, 6.2], [10, 6.5], [12, 6.8], [15, 7.2], [17, 7.5]])), m = (b.muscle - 0.4) / 0.6, f = b.fat - 0.3, fat = Math.max(0, f), thin = Math.min(0, f), k = (man: number, woman: number, child: number) => mix(mix(man, woman, w), child, c) * H, L = b.legs;
  const hip = k(0.525, 0.521, 0.492 - 0.05 * y) * L, up = H - hip, was = H - k(0.525, 0.521, 0.492), t = up / was, girth = 1 + 0.16 * m * (1 - 0.35 * w) + 0.5 * fat + 0.55 * thin + 0.13 * y;
  return {
    ...b, child: c, head: H / heads, hip, knee: hip * 0.54, ankle: 0.045 * H, upper: k(0.172, 0.17, 0.163 - 0.011 * y), fore: k(0.146, 0.143, 0.14 - 0.012 * y), hand: k(0.108, 0.106, 0.108 - 0.004 * y), foot: k(0.152, 0.146, 0.15 - 0.004 * y), footWide: k(0.056, 0.052, 0.058),
    sx: k(0.0935, 0.0885, 0.085 - 0.004 * y) * b.shoulders * (1 + 0.05 * m), hx: k(0.05, 0.0545, 0.047) * mix(1, b.hips, 0.6), shoulderUp: k(0.283, 0.285, 0.276) * t, neckUp: k(0.322, 0.322, 0.31) * t, atlas: (H - hip) - (H / heads) * 0.602,
    chestW: k(0.093, 0.086, 0.084) * b.chest * (1 + 0.08 * m + 0.22 * fat + 0.12 * thin), chestD: k(0.0655, 0.0625, 0.062) * b.chest * (1 + 0.08 * m + 0.35 * fat + 0.12 * thin), waistW: k(0.084, 0.0762, 0.079 + 0.005 * y) * b.waist * (1 + 0.62 * fat + 0.24 * thin), waistD: k(0.059, 0.052, 0.06) * b.waist * (1 + 0.55 * fat + 0.24 * thin),
    hipW: k(0.097, 0.1055, 0.089) * b.hips * (1 + 0.42 * fat + 0.2 * thin), hipD: k(0.066, 0.07, 0.062) * b.hips * (1 + 0.42 * fat + 0.2 * thin), belly: Math.max(0, fat * 0.075 * H + 0.006 * H * c + 0.016 * H * y + 0.0035 * H * (b.waist - 1) * 4, (b.belly ?? 0) * 0.088 * H),
    neckW: k(0.0312, 0.0246, 0.0268) * b.neck * (1 + 0.16 * m + 0.42 * fat + 0.12 * thin), neckD: k(0.0338, 0.0276, 0.0288) * b.neck * (1 + 0.12 * m + 0.42 * fat + 0.12 * thin),
    rArm: k(0.0268, 0.0252, 0.0262) * girth * (1 + 0.08 * m), rElbow: k(0.0208, 0.0196, 0.0212) * (1 + 0.05 * m + 0.3 * fat + 0.25 * thin), rFore: k(0.0248, 0.0222, 0.0232 + 0.0016 * y) * (1 + 0.14 * m + 0.3 * fat + 0.4 * thin), rWrist: k(0.0156, 0.0146, 0.0162) * (1 + 0.04 * m + 0.2 * fat + 0.15 * thin),
    rThigh: k(0.0505, 0.054, 0.05) * mix(girth, 1, 0.15), rKnee: k(0.0335, 0.0335, 0.0345) * (1 + 0.05 * m + 0.36 * fat + 0.2 * thin), rCalf: k(0.0335, 0.0335, 0.033) * mix(girth, 1, 0.3), rAnkle: k(0.0196, 0.0192, 0.0206) * (1 + 0.03 * m + 0.3 * fat + 0.15 * thin),
  };
}

export interface Joint { at: V3; turn: Turn }
export interface Arm { side: 1 | -1; shoulder: V3; elbow: V3; wrist: V3; upper: Turn; fore: Turn; hand: Turn; /** How far the arm is raised, 0 hanging to 1 straight up. */ raised: number; bend: number; /** The palm, in the middle of the grip. */ palm: V3 }
export interface Leg { side: 1 | -1; hip: V3; knee: V3; ankle: V3; thigh: Turn; shin: Turn; foot: Turn; /** Degrees the toes are bent up against the foot. */ toes: number; bend: number; flat: boolean }
export interface Bones { size: Size; pelvis: Joint; waist: Joint; chest: Joint; neck: Joint; head: Joint; arms: [Arm, Arm]; legs: [Leg, Leg]; stance: Stance; seat: number | null; /** How far the upper back is rounded, in degrees. */ stoop: number }

export interface ArmPose { reach?: string; to?: unknown; bend?: number; palm?: string; elbow?: string; hand?: string; wrist?: number; swing?: number; /** What is held: how thick it is in the hand and which way it points; null: up, or ahead from an arm that hangs. */ thing?: { r: number; way: V3 | null }; /** Where the wrist is and how the hand is turned, when what is held says so; and which way the elbow goes, from the chest. */ exact?: { wrist: V3; hand: Turn; elbow: V3 }; /** An arm that swings: how far forward and how far out it is from hanging, and the bend of the elbow, in degrees. */ angles?: { swing: number; out: number; bend: number }; /** Which way its two bones point, as they face: how somebody was seen to move it. */ ways?: { upper: V3; fore: V3 } }
export interface LegPose { raise?: string; by?: number; bend?: number; to?: unknown; turn?: number; apart?: number; /** Which way its knee points while the foot is at a place, as they face. */ knee?: V3; /** How far the toes of a foot that is at a place point down, in degrees; up, below nothing. */ pitch?: number; /** It is in the air, however little it is raised. */ air?: boolean; /** Where the ankle is and how the foot is turned, at a moment of a stride. */ exact?: { ankle: V3; foot: Turn; toes: number; /** Which way its knee goes; nothing: as the foot points. */ knee?: V3 } }
/** A leg on the ground: with the knee up and the foot flat, stretched out, folded in with the knee out to the side, or folded back beside the hips. */
export type Lay = 'up' | 'long' | 'folded' | 'back';
export interface PoseSpec { /** How hips, waist, chest and head are turned, where all of that is known: nothing about them is worked out then. */ turns?: { pelvis: Turn; waist: Turn; chest: Turn; head: Turn }; name: Stance; spine: { bend?: number; side?: number; twist?: number }; head: { turn?: number; nod?: number; tilt?: number }; arms: [ArmPose, ArmPose]; legs: [LegPose, LegPose]; weight?: 'left' | 'right' | 'both'; seat?: number; /** How far before them the edge of the seat is. */ front?: number; /** With the knees together, as in a skirt. */ close?: boolean; /** Kneeling on the right knee only, the left foot before them. */ one?: boolean; /** How each leg lies when somebody sits on the ground, right and left. */ lay?: [Lay, Lay]; /** Flat on their back, the feet the way they face. */ lies?: boolean; /** Leaning back in a seat: the hips stay well back in it, the feet go out before it. */ rests?: boolean; /** Where both feet stand, right and left, when the work or a stride says so; how far the hips tip, how far the knee that carries is bent and where the hips are over the feet, in metres. */ feet?: [Step, Step]; tip?: number; knee?: number; hips?: [number, number]; /** For a moment of a movement: how high the hips are, how they are turned and which side of them is lower, in metres and degrees. */ up?: number; yaw?: number; list?: number; stoop?: number; /** How far clothes stand off the trunk and the legs, for hands that are laid on them. */ pad?: { trunk: number; legs: number; knees?: number; /** At the hips, where arms hang. */ sides?: number } }

/** One foot in a stance: ahead and aside of the hips' middle in heights, how far it is turned out, its heel up in degrees, off the ground in heights. */
export interface Step { z: number; x?: number; out?: number; heel?: number; y?: number; pitch?: number }
interface Posture { /** Bend of the knee that carries, in degrees. */ knee: number; steps: [Step, Step]; tip?: number; bend?: number; roll?: number; shift?: number; twist?: number; arms: [Partial<ArmPose>, Partial<ArmPose>]; low?: number; back?: number; nod?: number }
// The first of each pair is the leg that carries (for a stance with two feet down: the one the weight is on).
const POSTURES: Record<Stance, Posture> = {
  stand: { knee: 3, steps: [{ z: 0, x: 0.036, out: 8 }, { z: 0.026, x: 0.078, out: 24 }], roll: 3.6, shift: 0.02, arms: [{ reach: 'down', bend: 13 }, { reach: 'down', bend: 22 }] },
  walk: { knee: 6, steps: [{ z: 0.125, x: 0.036, out: 6, pitch: -12 }, { z: -0.165, x: 0.036, out: 8, heel: 38 }], tip: 2, twist: 7, arms: [{ reach: 'down', bend: 12, swing: -24 }, { reach: 'down', bend: 34, swing: 26 }] },
  run: { knee: 18, steps: [{ z: -0.2, x: 0.02, out: 3, heel: 52 }, { z: 0.02, x: 0.03, y: 0.29, pitch: 34 }], tip: 9, bend: 6, twist: 13, arms: [{ reach: 'down', bend: 92, swing: 36 }, { reach: 'down', bend: 84, swing: -44 }] },
  sit: { knee: 90, steps: [{ z: 0.262, x: 0.066, out: 9 }, { z: 0.234, x: 0.072, out: 13 }], tip: -7, bend: 9, arms: [{ to: 'thigh' }, { to: 'thigh' }] },
  kneel: { knee: 0, steps: [{ z: 0, x: 0.05 }, { z: 0, x: 0.05 }], tip: 0, bend: 5, arms: [{ to: 'thigh' }, { to: 'thigh' }] },
  crouch: { knee: 0, low: 0.2, steps: [{ z: 0.085, x: 0.075, out: 16 }, { z: 0.02, x: 0.075, out: 14, heel: 38 }], tip: 24, bend: 26, nod: -22, arms: [{ to: 'knee' }, { to: 'knee' }] },
  lean: { knee: 8, steps: [{ z: 0.19, x: 0.03, out: 8 }, { z: 0.235, x: 0.035, out: 12 }], tip: -11, bend: 9, roll: 2, arms: [{ reach: 'down', bend: 26 }, { reach: 'down', bend: 34 }] },
};
const WAYS: Record<string, V3> = { down: [0.13, -1, 0.05], forward: [0.02, -0.1, 1], front: [0.02, -0.1, 1], side: [1, -0.04, 0.08], out: [1, -0.04, 0.08], sideway: [1, -0.04, 0.08], wide: [1, -0.04, 0.08], apart: [1, -0.04, 0.08], up: [0.16, 1, 0.1], back: [0.16, -0.66, -0.75], behind: [0.16, -0.66, -0.75], across: [-0.85, -0.12, 0.62], in: [-0.85, -0.12, 0.62] };
/** A way said in words, one or several joined ('forward-up'), as a direction with x away from the body. */
export function wayOf(text: string): V3 | null { const bits = text.toLowerCase().split(/[^a-z]+/).filter(Boolean), got = bits.map(b => WAYS[b] ?? WAYS[b.replace(/(wards?|s)$/, '')]).filter(Boolean); if (!got.length) return null; return unit3(got.reduce((a, b) => add3(a, b), [0, 0, 0] as V3)); }

const X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1];
/** A frame whose y runs up a bone and whose z looks as near as can be to a given way. */
export function frame(up: V3, front: V3): Turn { const y = unit3(up); let z = add3(front, y, -dot3(front, y)); if (len3(z) < 1e-4) z = add3(Math.abs(y[1]) < 0.9 ? Y : Z, y, -(Math.abs(y[1]) < 0.9 ? y[1] : y[2])); z = unit3(z); return [cross3(y, z), y, z]; }
/** The joint between two bones that have to reach from a to b, bent towards `pole`. Too far: b is brought within reach. */
function joint(a: V3, b: V3, l1: number, l2: number, pole: V3): { mid: V3; end: V3 } {
  let d = sub3(b, a), l = len3(d); const most = (l1 + l2) * 0.9985, least = Math.abs(l1 - l2) + 0.12 * Math.min(l1, l2); if (l < 1e-6) { d = [0, -least, 0]; l = least; } const k = clamp(l, least, most); d = [(d[0] * k) / l, (d[1] * k) / l, (d[2] * k) / l]; const u = unit3(d), t = (l1 * l1 - l2 * l2 + k * k) / (2 * k), h = Math.sqrt(Math.max(0, l1 * l1 - t * t)); let p = add3(pole, u, -dot3(pole, u)); if (len3(p) < 1e-4) p = add3(Z, u, -u[2]); p = unit3(p);
  return { mid: add3(add3(a, u, t), p, h), end: add3(a, d) };
}
const degs = (v: number) => (v * 180) / Math.PI, reach = (a: number, b: number, bend: number) => Math.sqrt(a * a + b * b + 2 * a * b * Math.cos((bend * Math.PI) / 180));
const angle = (a: V3, b: V3) => degs(Math.acos(clamp(dot3(unit3(a), unit3(b)), -1, 1)));

export interface Asked { /** A point of the scene, in the person's own frame. */ point: V3 }
/** Where everything is. `lean` is what a hand does by default; nothing in here is random: the seed only picks the leg that carries. */
/** How far from where they were put the hips of somebody are on a seat that ends so far before them. */
export const restsAt = (s: Size, front: number, rests: boolean): number => clamp(front + 0.012 * s.height - ((s.hip - s.knee) * 0.97 - s.rCalf) - (rests ? 0.075 * s.height : 0), 0, (rests ? 0.08 : 0.17) * s.height);
export function bonesOf(s: Size, p: PoseSpec, seed: number, say: (text: string) => void = () => {}): Bones {
  const H = s.height, P = POSTURES[p.name], heavy = p.weight === 'left' ? 1 : p.weight === 'right' ? -1 : seed % 2 ? 1 : -1, order: [1 | -1, 1 | -1] = [heavy as 1 | -1, -heavy as 1 | -1], stoop = p.stoop ?? 26 * smooth(62, 90, s.age), even = p.weight === 'both' || !!p.feet;
  const spine = { bend: (p.spine.bend ?? P.bend ?? 0), side: p.spine.side ?? 0, twist: p.spine.twist ?? 0 };
  // What the back cannot do the hips do: past forty degrees a person folds at the hip.
  const lies = p.name === 'sit' && !!p.lies; if (lies) spine.bend = clamp(p.spine.bend ?? 0, -8, 26); const own = clamp(spine.bend, -26, 42), hinge = spine.bend - own, tip = lies ? -88 : (p.tip ?? P.tip ?? 0) + hinge, roll = even ? 0 : (P.roll ?? 0) * heavy, twist = (P.twist ?? 0) * -heavy;
  const pelvisTurn = p.turns?.pelvis ?? turned(tip, p.yaw ?? -twist * 0.4, -(p.list ?? roll)), hipsAt: V3 = [(even ? 0 : (P.shift ?? 0) * H * heavy) + (p.hips?.[0] ?? 0), 0, (hinge > 0 ? -0.0016 * hinge * H : 0) + (p.hips?.[1] ?? 0)];
  const thigh = s.hip - s.knee, shin = s.knee - s.ankle, legs: Leg[] = [], raised = order.map((side, i) => {
    let l = p.legs[side > 0 ? 1 : 0], step = p.feet ? p.feet[side > 0 ? 1 : 0] : P.steps[i]; const way = l.raise === undefined || l.to !== undefined ? null : wayOf(String(l.raise));
    // A leg moved less than a step stands on the ground there: it is put, not raised.
    if (way && !l.air && (l.by ?? 60) <= 24 && (l.bend ?? 0) <= 25 && p.name !== 'sit' && p.name !== 'kneel' && p.name !== 'crouch') { const far = Math.sin(((l.by ?? 0) * Math.PI) / 180) * (s.hip - s.ankle) / H, out = way[0] > 0.5 ? far : 0, z = way[2] > 0.5 ? far : way[2] < -0.4 ? -far : 0; step = { ...step, y: undefined, heel: z < -0.05 ? 24 : undefined, pitch: undefined, x: Math.max(step.x ?? 0.05, 0.036) + out, z: out ? 0 : z }; l = { ...l }; delete l.raise; delete l.by; }
    return { side, l, step, lift: l.raise !== undefined || l.to !== undefined || l.exact !== undefined };
  });
  const sizeFoot = { ball: 0.5 * s.foot, heel: 0.22 * s.foot };
  /** Where the ankle is for a foot that stands on the ground at x, z: on its heel, flat, or on its toes. */
  const ankleOf = (x: number, z: number, out: number, heel: number, pitch: number): { at: V3; foot: Turn; toes: number } => {
    const flat = turned(0, out); if (heel > 0) { const f = both(flat, turned(heel, 0)), ball = add3([x, 0, z], flat[2], sizeFoot.ball), a = add3(ball, by(f, [0, s.ankle, -sizeFoot.ball])); return { at: a, foot: f, toes: heel }; }
    if (pitch < 0) { const f = both(flat, turned(pitch, 0)), h = add3([x, 0, z], flat[2], -sizeFoot.heel); return { at: add3(h, by(f, [0, s.ankle, sizeFoot.heel])), foot: f, toes: 0 }; } return { at: [x, s.ankle, z], foot: flat, toes: 0 };
  };
  const hipJoint = (side: number, at: V3): V3 => add3(at, by(pelvisTurn, [side * s.hx, 0, 0]));
  if (p.close && (p.name === 'sit' || p.name === 'crouch')) for (const r of raised) if (r.l.apart === undefined && r.l.turn === undefined) r.step = { ...r.step, x: 0.024, out: 2 };
  const stance = raised.map(({ side, l, step }) => { const apart = l.apart ?? 0; return ankleOf(side * ((step.x ?? 0.05) * H + (s.hx - 0.05 * H) * 0.6 + apart * 0.5) + (p.name === 'stand' && !even ? hipsAt[0] * 0.55 : 0), (step.z) * H, side * (l.turn ?? step.out ?? 8), step.heel ?? 0, step.pitch !== undefined && step.y === undefined ? step.pitch : 0); });
  // How high the hips are: as high as the leg that carries lets them, with its knee bent as much as this stance has it.
  let up: number, seat: number | null = null;
  if (p.name === 'sit') { seat = p.seat ?? s.knee * 0.955; up = seat + (lies ? Math.max(0.93 * s.hipD, 0.97 * s.chestD) + 0.004 * H : 0.9 * s.hipD * 0.86); }
  else if (p.name === 'kneel') up = s.rKnee * 0.9 + thigh * 0.985;
  else if (P.low !== undefined) up = P.low * H;
  else {
    const carry = (i: number, bend: number) => { const h = hipJoint(raised[i].side, hipsAt), a = stance[i].at, d = reach(thigh, shin, bend), flat = Math.hypot(h[0] - a[0], h[2] - a[2]); return a[1] + Math.sqrt(Math.max(0.01, d * d - flat * flat)) - h[1]; };
    const first = raised[0].lift && !raised[1].lift ? 1 : 0, bend = p.legs[raised[first].side > 0 ? 1 : 0].bend ?? p.knee ?? P.knee; up = carry(first, bend); const other = 1 - first; if (!raised[other].lift && raised[other].step.y === undefined) up = Math.min(up, carry(other, 1.5));
  }
  if (p.up !== undefined) up = p.up;
  // On a deep seat one sits so far forward that the knees are past its edge; on a high one the feet come off the floor, toes last.
  if (p.name === 'sit' && p.front !== undefined) hipsAt[2] += restsAt(s, p.front, !!p.rests);
  const over = seat === null ? 0 : clamp(seat + s.rKnee * 0.92 - (s.knee - 0.006 * H), 0, 0.3 * H), slides = p.name === 'sit' && !p.rests && s.child < 0.35 && over > 0.012 * H && over < 0.2 * H && !raised.some(r => r.lift), dangle = slides ? 0 : over;
  // Whoever is a little short for a seat sits on its edge, thighs sloping, and has both feet on the floor; a child lets them hang.
  if (slides) { const edge = clamp((p.front ?? 0.13 * H) - 0.045 * H, 0, 0.3 * H); hipsAt[2] = p.front === undefined ? hipsAt[2] + edge : Math.max(hipsAt[2], (p.hips?.[1] ?? 0) + edge); const d = reach(thigh, shin, 74), fall = up - s.ankle, ahead = clamp(Math.sqrt(Math.max(0.0004, d * d - fall * fall)), 0.1 * H, 0.25 * H); stance.forEach((q, i) => { q.at = [q.at[0], q.at[1], ahead * (i ? 1 : 1.12)]; }); } if (dangle > 0) stance.forEach((q, i) => { if (raised[i].lift) return; const tip2 = clamp((dangle / (0.62 * s.foot)) * 57, 0, 38), a2 = (tip2 * Math.PI) / 180; q.at = [q.at[0], Math.max(q.at[1] + dangle, s.ankle * Math.cos(a2) + 0.83 * s.foot * Math.sin(a2)) /* the tip of a shoe on the floor and not in it */, q.at[2]]; q.foot = both(q.foot, turned(tip2, 0)); });
  if (p.name === 'sit') stance.forEach((q, i) => { q.at = [q.at[0], q.at[1], q.at[2] + hipsAt[2]]; if (p.rests && !raised[i].lift) q.at[2] = Math.max(q.at[2] + 0.045 * H, (p.front ?? 0) + (i ? 0.115 : 0.085) * H); });
  // On the ground: where each foot comes to lie. Of two folded legs the one lies before the other.
  const low = p.name === 'sit' && seat !== null && seat < 0.13 * H && p.lay ? p.lay : null, layOf = (side: number): Lay | null => (low ? low[side > 0 ? 1 : 0] : null), both2 = !!low && low[0] === 'folded' && low[1] === 'folded';
  let pelvisAt: V3 = [hipsAt[0], up, hipsAt[2]]; const place2 = (said: boolean) => raised.forEach(({ side, l, step }, i) => {
    const h = hipJoint(side, pelvisAt), out = side * (l.turn ?? step.out ?? 8), ahead = by(turned(0, out), Z); let ankle = stance[i].at, foot = stance[i].foot, toes = stance[i].toes, pole = add3(ahead, by(pelvisTurn, Z), 0.6), flat = !toes && !(step.pitch ?? 0);
    if (l.exact) { ankle = l.exact.ankle; foot = l.exact.foot; toes = l.exact.toes; flat = false; pole = l.exact.knee ?? add3(by(l.exact.foot, Z), by(pelvisTurn, Z), 1.4); } else if (Array.isArray(l.to)) { ankle = l.to as V3; flat = ankle[1] <= s.ankle * 1.3; foot = turned(l.pitch ?? (flat ? 0 : l.knee ? 8 : 20), out); if (l.pitch !== undefined) flat = false; toes = 0; if (l.knee) pole = by(pelvisTurn, l.knee); }
    else if (l.raise !== undefined) {
      const way = wayOf(String(l.raise)) ?? [0, -0.1, 1], b = l.by ?? 60, a = clamp(b, 0, 175), dir = unit3([way[0], 0, way[2]]), d: V3 = [dir[0] * Math.sin((a * Math.PI) / 180) * side, -Math.cos((a * Math.PI) / 180), dir[2] * Math.sin((a * Math.PI) / 180)], bend = l.bend ?? (way[2] > 0.5 ? 55 : 8);
      // The leg is raised by that much at the hip and bent by that much at the knee.
      const kneeAt = add3(h, d, thigh), front = unit3(way[2] < -0.3 ? cross3(X, d).map(v => -v) as V3 : Math.abs(d[2]) > 0.9 ? Y : add3(way[0] > 0.5 ? [0, 0.4, 1] : [0, 0.6, 0.8], d, -dot3(way[0] > 0.5 ? [0, 0.4, 1] : [0, 0.6, 0.8], d)));
      const back2 = add3([d[0] * Math.cos((bend * Math.PI) / 180), d[1] * Math.cos((bend * Math.PI) / 180), d[2] * Math.cos((bend * Math.PI) / 180)], front, -Math.sin((bend * Math.PI) / 180)); ankle = add3(kneeAt, back2, shin); pole = front; const pointed = l.bend === undefined || l.bend < 40 ? 58 : 30; foot = both(frame([-back2[0], -back2[1], -back2[2]], front), turned(pointed, 0)); toes = -12; flat = false;
    } else if (step.y !== undefined) { const kneeAt = add3(h, by(turned(-66, side * 4), [0, -thigh, 0])); ankle = add3(kneeAt, by(turned(46, 0), [0, -shin, 0])); foot = turned(step.pitch! + 22, 0); pole = [0, 0.4, 1]; toes = -6; flat = false; }
    else if (p.name === 'kneel') { const kneeAt: V3 = [h[0] + side * 0.012 * H, s.rKnee * 0.92, h[2] + thigh * 0.16]; if (p.one && side > 0) { ankle = [h[0] + 0.022 * H, s.ankle, h[2] + thigh * 0.96]; foot = turned(0, 8); toes = 0; pole = [0.1, 0.4, 1]; flat = true; } else {
      // The feet lie behind with the toes back and the upper side on the floor, and the ankle is as high as that takes.
      const back2 = 150, c = Math.cos((back2 * Math.PI) / 180), sn = Math.sin((back2 * Math.PI) / 180), y = -Math.min(...([[-s.ankle + 0.03 * H, 0.72 * s.foot], [-s.ankle, 0.72 * s.foot], [-s.ankle + 0.055 * H, 0.36 * s.foot], [0.012 * H, 0.1 * s.foot]] as [number, number][]).map(([a, b]) => a * c - b * sn)), up2 = y - kneeAt[1];
      ankle = [kneeAt[0] - side * 0.006 * H, y, kneeAt[2] - 0.997 * Math.sqrt(Math.max(0.01, shin * shin - up2 * up2))]; foot = both(turned(0, side * -6), turned(back2, 0)); toes = 0; pole = Z; flat = false; } }
    let laid = 0; const lie = l.exact || Array.isArray(l.to) ? null : layOf(side); if (lie && lie !== 'up') {
      const near = seat! + s.rCalf * 0.9; flat = false; toes = 0; const first = side < 0;
      if (lie === 'long') { const o = side * 7, far = (thigh + shin) * 0.988, y = seat! < 0.03 * H ? 0.235 * s.foot : Math.max(0.235 * s.foot, near - 0.02 * H), drop = h[1] - y, r = Math.sqrt(Math.max(0.01, far * far - drop * drop)); ankle = add3([h[0], y, h[2]], by(turned(0, o), Z), r); foot = both(turned(0, o * 1.6), turned(-66, 0)); pole = [0, 1, 0]; }
      else if (lie === 'folded') { ankle = [h[0] * 0.1 - side * (both2 ? 0.035 : 0.03) * H, (both2 && !first ? 0.052 : 0.027) * H, h[2] + (both2 ? (first ? 0.155 : 0.225) : 0.2) * H]; pole = [side, 0.3, 0.12]; laid = 42; }
      else { ankle = [h[0] + side * 0.15 * H, 0.03 * H, h[2] - 0.02 * H]; pole = [-side * 0.22, 0.12, 1]; laid = 50; }
    }
    for (let pass = 0; pass < 2; pass++) { const J = joint(h, ankle, thigh, shin, pole); if (len3(sub3(J.end, ankle)) > 0.004 * H) { if (l.to && said) say(`the ${side > 0 ? 'left' : 'right'} foot cannot reach [${(l.to as V3).map(v => +v.toFixed(2)).join(', ')}]; it goes as far as the leg does`); ankle = J.end; }
    const u1 = unit3(sub3(h, J.mid)), u2 = unit3(sub3(J.mid, ankle)), bend = angle(u1, u2); let f1 = add3([-u2[0], -u2[1], -u2[2]], u1, dot3(u2, u1)); f1 = len3(f1) > 0.05 ? [-f1[0], -f1[1], -f1[2]] : pole; const T1 = frame(u1, f1), T2: Turn = [T1[0], u2, cross3(T1[0], u2)];
    // A foot that lies on its side lies on the ground and not in it.
    if (laid) { foot = both(T2, turned(laid, 0)); const low2 = Math.min(...[-0.2, 0.3, 0.74].flatMap(z => [-1, 1].flatMap(x => [-s.ankle, -s.ankle + 0.03 * H].map(y => add3(ankle, by(foot, [x * 0.028 * H, y, z * s.foot]))[1])))) - seat!; if (!pass && low2 < 0) { ankle = add3(ankle, Y, Math.min(-low2, 0.035 * H)); continue; } }
    legs[side > 0 ? 1 : 0] = { side, hip: h, knee: J.mid, ankle, thigh: T1, shin: T2, foot, toes, bend, flat }; break; }
  }); place2(true);
  // Who has both legs in the air stands on the lower of the two all the same.
  if (seat === null && p.name !== 'kneel' && raised.every(r => r.l.raise !== undefined)) { const sole = Math.min(...legs.flatMap(l => [-0.2, 0.3, 0.74].map(z => add3(l.ankle, by(l.foot, [0, -s.ankle, z * s.foot]))[1]))); pelvisAt = [pelvisAt[0], pelvisAt[1] - sole, pelvisAt[2]]; place2(false); }
  // The back: three bends one above the other, against the tilt of the hips so that the head stays over the feet.
  // A hand that reaches for a place on the other side takes the chest along a little.
  const along3 = p.spine.twist !== undefined || p.turns || lies ? 0 : [0, 1].reduce((sum, i) => { const a = p.arms[i], q = i ? 1 : -1; return sum + (Array.isArray(a.to) && !a.exact && !a.thing ? -q * 18 * smooth(-0.02 * H, 0.17 * H, -q * dot3(sub3(a.to as V3, pelvisAt), pelvisTurn[0])) : 0); }, 0);
  const chestTurnWish = { x: own, z: roll * 1.75 - spine.side, y: spine.twist + along3 + twist * 0.9 }, waistTurn = p.turns?.waist ?? both(pelvisTurn, turned(own * 0.45 - 2, chestTurnWish.y * 0.4, chestTurnWish.z * 0.5)), chestTurn = p.turns?.chest ?? both(pelvisTurn, turned(own - 3 + stoop * 0.55, chestTurnWish.y, chestTurnWish.z));
  const t = s.shoulderUp / (0.283 * H), waistAt = add3(pelvisAt, by(pelvisTurn, [0, 0.085 * H * t, -0.004 * H])), chestAt = add3(waistAt, by(waistTurn, [0, 0.085 * H * t, -0.002 * H])), neckAt = add3(chestAt, by(chestTurn, [0, s.neckUp - 0.17 * H * t, -0.022 * H - 0.0003 * stoop * H]));
  const level = back(chestTurn, Y), nod0 = -degs(Math.atan2(level[2], level[1])), neckLong = s.atlas - s.neckUp, headTurn = { y: p.head.turn ?? (p.name === 'stand' ? -7 * heavy : 0), x: p.head.nod ?? 0, z: p.head.tilt ?? (p.name === 'stand' ? 2.2 * heavy : 0) };
  // A head looks ahead whatever the back does; the neck shares what is between them.
  const chestYaw = degs(Math.atan2(chestTurn[2][0], chestTurn[2][2])), headWay = p.turns ? p.turns.head : lies ? both(chestTurn, turned(16 - headTurn.x, headTurn.y, -headTurn.z)) : turned(-headTurn.x + (P.nod ?? 0) * 0, clamp(headTurn.y + chestYaw * 0.35, -88 + chestYaw, 88 + chestYaw), -headTurn.z), neckTurn = p.turns ? between(chestTurn, p.turns.head, 0.42) : both(chestTurn, turned((lies ? 4 : -nod0 * 0.55) + 13 + stoop * 0.35 - headTurn.x * 0.3, (headTurn.y - chestYaw * 0.65) * 0.35, -headTurn.z * 0.4)), headAt = add3(neckAt, by(neckTurn, [0, neckLong, 0]));
  let told = false; const arms = ([-1, 1] as const).map((side): Arm => {
    const a: ArmPose = { ...P.arms[order[0] === side ? 0 : 1], ...p.arms[side > 0 ? 1 : 0] }, given = p.arms[side > 0 ? 1 : 0]; if (given.reach !== undefined && given.to === undefined) delete a.to; if (given.to !== undefined) delete a.reach; if (given.reach !== undefined && given.swing === undefined) delete a.swing; if (given.reach !== undefined && given.bend === undefined) a.bend = /up/.test(given.reach) ? 24 : /down|back/.test(given.reach) ? 16 : 28;
    const local = (v: V3): V3 => add3(add3(chestAt, by(chestTurn, [0, s.shoulderUp - 0.17 * H * t, -0.012 * H])), by(chestTurn, [v[0] * side, v[1], v[2]])), S0 = local([s.sx, 0, 0]), place = a.to === undefined ? null : Array.isArray(a.to) ? { at: a.to as V3, exact: true, word: '' } : { at: S0, exact: false, word: String(a.to) };
    // Whoever sits and is to hold on to what is much too far away puts the hands down before them, and not out into the air.
    if (place?.exact && seat !== null && !given.thing && len3(sub3(place.at, S0)) > 1.3 * (s.upper + s.fore)) { say(`what the ${side > 0 ? 'left' : 'right'} hand is to hold on to is ${(len3(sub3(place.at, S0)) - s.upper - s.fore).toFixed(2)} m too far away; it lies before them instead`); place.at = [side * 0.075 * H, seat + 0.035 * H, 0.27 * H]; }
    let wrist: V3, pole: V3, palmWay: V3 | null = null, elbow = a.elbow, along2: V3 | null = null;
    const chestWay = (v: V3): V3 => by(chestTurn, [v[0] * side, v[1], v[2]]), grip = 0.42 * s.hand; let S = S0;
    const ex = given.exact, an = given.angles, ways = given.ways; if (ex) { wrist = ex.wrist; pole = chestWay(ex.elbow); }
    else if (ways) { const E = add3(S0, ways.upper, s.upper); wrist = add3(E, ways.fore, s.fore); pole = sub3(E, lerp3(S0, wrist, 0.5)); /* an arm that is all but straight has no way for its elbow: behind it and down */ const l = len3(pole), f = smooth(0.035 * H, 0.008 * H, l); if (f > 0) pole = add3(lerp3(pole, [0, 0, 0], f), by(chestTurn, [side * 0.35, -0.35, -1]), 0.03 * H * f); }
    else if (an) {
      // From hanging: forward or back at the shoulder, a little out, and the forearm brought up before it.
      const t3 = turned(-an.swing, 0, side * an.out), E = add3(S0, by(both(chestTurn, t3), [0, -s.upper, 0])), fw = by(both(chestTurn, both(t3, turned(-an.bend, side * -12))), [0, -1, 0]); wrist = add3(E, fw, s.fore); pole = sub3(E, lerp3(S0, wrist, 0.5)); if (len3(pole) < 1e-3) pole = by(chestTurn, [side * 0.3, 0, -1]);
    }
    else if (place && !place.exact) { const got = bodyPlace(place.word, side, s, { pelvisAt, pelvisTurn, chestAt, chestTurn, headAt, headTurn: headWay, legs: legs as [Leg, Leg], waistAt, waistTurn, S0, pad: p.pad ?? { trunk: 0, legs: 0 } }); wrist = got.wrist; palmWay = got.palm; pole = got.pole; along2 = got.fingers ?? null; if (!got.known) say(`there is no place "${place.word.slice(0, 30)}" for a hand to go; it hangs down (there are hip, thigh, knee, chest, belly, chin, cheek, mouth, brow, head, ear, neck, shoulder, elbow, back, pocket, foot, shin, together, pray, or a point [x, y, z])`); }
    else if (place) { const g = place.at, d = unit3(sub3(g, S0)); wrist = add3(g, d, -grip); pole = chestWay(d[1] > 0.55 ? [0.9, 0.05, -0.1] : [0.55, -0.9, -0.35]); }
    else {
      const asked = a.reach ?? 'down', words = /^(at )?(the |his |her |their |both )?sides?$/i.test(asked.trim()) ? 'down' : asked; if (words !== asked && !told) { told = true; say(`reach: '${asked}' is an arm that hangs at the side; one held out to the side is 'out'`); } const known = wayOf(words); if (!known) say(`an arm does not reach "${words.slice(0, 30)}"; it hangs down (reach is down, forward, side, up, back, across, or two of them: 'forward-up')`); let v = known ?? WAYS.down; if (v[1] < -0.9) v = [Math.max(v[0], (s.hipW + 1.7 * s.rWrist + Math.max(p.pad?.trunk ?? 0, p.pad?.sides ?? 0) + 0.004 * H - s.sx) / (0.93 * (s.upper + s.fore)) + (side * roll > 0 ? 0.035 : -0.01)), v[1], v[2]]; if (a.swing) v = [v[0], v[1] * Math.cos((a.swing * Math.PI) / 180) - 0, Math.sin((a.swing * Math.PI) / 180) + v[2] * 0.2];
      const hangs = v[1] < -0.7, far = reach(s.upper, s.fore, clamp(a.bend ?? 20, 2, 150)), dir = unit3(v); if (hangs && (a.bend ?? 0) > 50 && a.swing) { const el = by(chestTurn, [0.16 * side, -Math.cos((a.swing * Math.PI) / 180), -Math.sin((a.swing * Math.PI) / 180) * -1]), E = add3(S0, unit3([el[0], el[1], el[2]]), s.upper), q = turned(-(a.bend!) - a.swing * -1 * 0, side * -14), fw = by(both(chestTurn, q), [0, -1, 0]); wrist = add3(E, unit3(fw), s.fore); pole = sub3(E, lerp3(S0, wrist, 0.5)); }
      else { /* an arm hangs straight down from a back that is bent */ wrist = add3(S0, hangs && lies ? by(chestTurn, unit3([(dir[0] + 0.17) * side, -1, -0.09])) : hangs ? by(both(chestTurn, turned(-nod0 * 0.88 * smooth(6, 20, Math.abs(nod0)))), [dir[0] * side, dir[1], dir[2]]) : chestWay(dir), far); pole = chestWay(hangs ? [0.42, 0, -1] : dir[1] > 0.5 ? [1, -0.1, 0.12] : dir[0] > 0.7 ? [0.1, -0.8, -0.7] : dir[2] < -0.4 ? [0.3, 0, -1] : [0.62, -0.95, -0.2]); }
    }
    if (elbow && !ex) { const e = wayOf(elbow); if (e) pole = chestWay(e); }
    // The shoulder goes along with an arm that is raised or reaches forward.
    const lift = back(chestTurn, unit3(sub3(wrist, S0))), rise = smooth(-0.35, 1, lift[1]); S = local([s.sx * (1 - 0.06 * rise - 0.1 * Math.max(0, lift[2]) * (1 - rise)), 0.026 * H * rise, 0.014 * H * Math.max(0, lift[2]) - 0.008 * H * Math.max(0, -lift[2])]);
    if (ways || (!ex && !an && !place && lift[1] > -0.7)) wrist = add3(wrist, sub3(S, S0)); /* it is as far from the shoulder as it was told, wherever that has gone */
    // What the hand closes on lies in front of the wrist and beside it, and where that is depends on how the hand is turned: found in a few steps.
    const word = given.palm ?? a.palm, W: Record<string, V3> = { in: chestWay([-1, 0, 0]), out: chestWay([1, 0, 0]), down: [0, -1, 0], up: [0, 1, 0], forward: by(chestTurn, Z), front: by(chestTurn, Z), back: by(chestTurn, [0, 0, -1]) }; if (word && W[word]) palmWay = W[word]; else if (word) say(`a palm faces in, out, down, up, forward or back, not "${String(word).slice(0, 20)}"`);
    const solve = (at: V3) => {
      const J = joint(S, at, s.upper, s.fore, pole), u1 = unit3(sub3(S, J.mid)), u2 = unit3(sub3(J.mid, J.end)), bend = angle(u1, u2); let f = add3([-u2[0], -u2[1], -u2[2]], u1, dot3(u2, u1)); if (len3(f) < 0.05) f = [-pole[0], -pole[1], -pole[2]]; const T1 = frame(u1, f), T2: Turn = [T1[0], u2, cross3(T1[0], u2)];
      // The hand: thumb forward when it hangs, thumb up when it reaches, or the palm the way it is told, as far as a forearm turns.
      let twist2 = 0; if (palmWay) { const q = add3(palmWay, u2, -dot3(palmWay, u2)); if (len3(q) > 0.12) { const n = unit3(q), x = dot3(n, T2[0]) * -side, z = dot3(n, T2[2]); twist2 = clamp(degs(Math.atan2(z, x)) * side, -115, 115); } } else twist2 = side * (lift[1] < -0.6 ? -16 : 0);
      let hand = both(T2, turned(0, twist2)); if (along2) { const y: V3 = [-along2[0], -along2[1], -along2[2]], lim = clamp(angle(y, u2), 0, 74), ax = cross3(u2, y); if (len3(ax) > 1e-3) hand = both(spin(unit3(ax), lim), hand); } else if (ways) hand = both(hand, turned(-5, 0, side * 6)); /* it goes on from the forearm, as it was not seen to do otherwise */ else hand = both(hand, turned(lift[1] < -0.6 ? -4 : -8, 0, side * (a.wrist !== undefined ? clamp(a.wrist, -70, 80) : lift[1] < -0.6 ? 7 : -14)));
      if (ex) {
        // As it has to be held, but no further from the forearm than a wrist bends.
        hand = ex.hand; const F: V3 = [-u2[0], -u2[1], -u2[2]], f2: V3 = [-hand[1][0], -hand[1][1], -hand[1][2]], off = angle(f2, F); if (off > 74) { const ax = cross3(f2, F); if (len3(ax) > 1e-3) hand = both(spin(unit3(ax), off - 74), hand); }
      } else if (given.thing) {
        // Turned so that the thing points where it should, the fingers going on from the forearm as nearly as a wrist allows.
        const F: V3 = [-u2[0], -u2[1], -u2[2]], G = given.thing.way ?? (Math.abs(F[1]) > 0.72 && F[1] < 0 ? unit3(add3(by(chestTurn, Z), Y, 0.35)) : Y); let D = add3(F, G, -dot3(F, G)); D = len3(D) < 0.2 ? unit3(add3(add3(by(chestTurn, Z), G, -dot3(by(chestTurn, Z), G)), chestWay([-0.5, 0, 0]), 0.4)) : unit3(D); const off = angle(D, F), most = 68; if (off > most) { const ax = cross3(F, D); if (len3(ax) > 1e-3) D = by(spin(unit3(ax), most), F); } const Z2 = unit3(add3(G, D, -dot3(G, D))), Y2: V3 = [-D[0], -D[1], -D[2]]; hand = both([cross3(Y2, Z2), Y2, Z2], turned(-6.8));
      } return { J, bend, T1, T2, hand };
    };
    let R = solve(wrist); if (place?.exact && !ex) for (let i = 0; i < 4; i++) { const r = given.thing?.r ?? 0.017; wrist = add3(place.at, by(R.hand, [-side * (0.066 * s.hand + r), -0.41 * s.hand, 0]), -1); R = solve(wrist); }
    // An arm goes round its own body and not through it: on the way to the other side the elbow comes out and forward, by as little as it takes, so that a movement has no jump in it.
    const own2 = { size: s, pelvis: { at: pelvisAt, turn: pelvisTurn }, waist: { at: waistAt, turn: waistTurn }, chest: { at: chestAt, turn: chestTurn } }, body = (place?.exact || ex) && !lies ? [...core(own2, side < 0 ? S : local([-s.sx, 0, 0]), side < 0 ? local([-s.sx, 0, 0]) : S), ...paunch(own2)] : [], worn = p.pad?.trunk ?? 0;
    const armIn = (J: { mid: V3; end: V3 }): number => { let m = 0; for (let k = 0; k <= 5; k++) m = Math.max(m, s.rElbow + worn - field(body, ...lerp3(S, J.mid, 0.56 + 0.088 * k)), (1 - 0.06 * k) * s.rFore + worn - field(body, ...lerp3(J.mid, J.end, k / 6))); return m; };
    /* an arm may lean on a body, and cloth gives */ const gives = 0.007 * H + 0.5 * worn; if (body.length && armIn(R.J) > gives) {
      const pole0 = unit3(pole), w0 = wrist, ahead = dot3(sub3(wrist, S0), chestTurn[2]) > -0.02 * H, n = chestWay([0.6, 0.15, ahead ? 1 : -1]);
      const tried = (k: number): { R: typeof R; wrist: V3; deep: number } => { pole = add3(pole0, n, k); let w = w0, q = solve(w); if (place?.exact && !ex) for (let i = 0; i < 4; i++) { const r = given.thing?.r ?? 0.017; w = add3(place.at, by(q.hand, [-side * (0.066 * s.hand + r), -0.41 * s.hand, 0]), -1); q = solve(w); } return { R: q, wrist: w, deep: armIn(q.J) }; };
      let lo = 0, best = { R, wrist, deep: armIn(R.J) }; for (const k of [0.3, 0.7, 1.4, 3, 8]) { const q = tried(k); if (q.deep <= gives) { let hi = k; best = q; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2, o = tried(m); if (o.deep <= gives) { hi = m; best = o; } else lo = m; } break; } lo = k; if (q.deep < best.deep - 1e-4) best = q; }
      ({ R, wrist } = best);
    }
    const { J } = R;
    if (place?.exact && !ex && len3(sub3(J.end, wrist)) > 0.012 * H) say(`the ${side > 0 ? 'left' : 'right'} hand cannot reach [${place.at.map(v => +v.toFixed(2)).join(', ')}] from where the person is (it is ${len3(sub3(J.end, wrist)).toFixed(2)} m too far${len3(sub3(place.at, S0)) < 0.2 * H ? ' in' : ''}); it goes as far as the arm does`); wrist = J.end;
    const palm = add3(wrist, by(R.hand, [-side * 0.13 * s.hand, -grip, 0.03 * s.hand])); return { side, shoulder: S, elbow: J.mid, wrist, upper: R.T1, fore: R.T2, hand: R.hand, raised: rise, bend: R.bend, palm };
  }) as [Arm, Arm];
  return { size: s, pelvis: { at: pelvisAt, turn: pelvisTurn }, waist: { at: waistAt, turn: waistTurn }, chest: { at: chestAt, turn: chestTurn }, neck: { at: neckAt, turn: neckTurn }, head: { at: headAt, turn: headWay }, arms, legs: legs as [Leg, Leg], stance: p.name, seat, stoop };
}
/** A share of the way from one turn to another, about the one axis that takes the first to the second. */
export function between(a: Turn, b: Turn, f: number): Turn { const d = both(b, inverse(a)), ax: V3 = [d[1][2] - d[2][1], d[2][0] - d[0][2], d[0][1] - d[1][0]], sn = len3(ax) / 2, cs = (d[0][0] + d[1][1] + d[2][2] - 1) / 2, deg = degs(Math.atan2(sn, cs)); if (sn < 1e-6) return cs > 0 ? a : b; return both(spin(unit3(ax), deg * f), a); }
/** Turned by degrees about any axis. */
export function spin(a: V3, deg: number): Turn { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), t = 1 - c, [x, y, z] = a; return [[t * x * x + c, t * x * y + s * z, t * x * z - s * y], [t * x * y - s * z, t * y * y + c, t * y * z + s * x], [t * x * z + s * y, t * y * z - s * x, t * z * z + c]]; }

interface Where { pelvisAt: V3; pelvisTurn: Turn; chestAt: V3; chestTurn: Turn; headAt: V3; headTurn: Turn; legs: [Leg, Leg]; waistAt: V3; waistTurn: Turn; S0: V3; pad: { trunk: number; legs: number; knees?: number } }
/** Where a wrist is for a hand laid on some place of the body, which way its palm and fingers look, and where the elbow goes. */
function bodyPlace(word: string, side: 1 | -1, s: Size, b: Where): { wrist: V3; palm: V3; pole: V3; fingers?: V3; known: boolean } {
  const H = s.height, h = s.hand, pt = b.pad.trunk, pl = b.pad.legs, w = word.toLowerCase().replace(/[^a-z]/g, ''), leg = b.legs[side > 0 ? 1 : 0], C = (v: V3): V3 => by(b.chestTurn, [v[0] * side, v[1], v[2]]), P = (v: V3): V3 => add3(b.pelvisAt, by(b.pelvisTurn, [v[0] * side, v[1], v[2]])), Q = (v: V3): V3 => add3(b.chestAt, by(b.chestTurn, [v[0] * side, v[1], v[2]])), D = (v: V3): V3 => add3(b.headAt, by(b.headTurn, [v[0] * side, v[1], v[2]])), hh = s.head, low: V3 = C([0.7, -0.8, -0.1]);
  const at = (wrist: V3, palm: V3, fingers: V3, pole: V3 = low) => ({ wrist, palm: unit3(palm), pole, fingers: unit3(fingers), known: true });
  if (/^(hips?|waist|side)$/.test(w)) return at(P([s.hipW * 0.98 + 0.012 * H + pt, 0.074 * H, -0.004 * H]), by(b.pelvisTurn, [-side, -0.3, 0.1]), by(b.pelvisTurn, [-side * 0.62, -0.5, 0.62]), C([0.9, 0.05, -0.45]));
  if (/^(thighs?|laps?|legs?)$/.test(w)) { const q = lerp3(leg.hip, leg.knee, 0.52), n = by(leg.thigh, Z); return at(add3(add3(q, n, s.rThigh * 1.02 + 0.012 * H + pl), leg.thigh[1], 0.35 * h), [-n[0], -n[1], -n[2]], add3([-leg.thigh[1][0], -leg.thigh[1][1], -leg.thigh[1][2]], C([-0.5, 0, 0])), C([0.75, -0.35, -0.6])); }
  // As far down the thigh towards the knee as the arm goes; the fingers lie over the knee.
  if (/^knees?$/.test(w)) { const n = by(leg.thigh, Z), far = (s.upper + s.fore) * 0.965; let q = leg.knee; for (let i = 0; i < 12; i++) { const t = 0.09 + 0.035 * i, r = mix(s.rKnee * 1.02, s.rThigh * 1.04, clamp(t * 1.6, 0, 1)); q = add3(lerp3(leg.knee, leg.hip, t + 0.6 * h / len3(sub3(leg.knee, leg.hip)) * 0.6), n, r + 0.0072 * H + (b.pad.knees ?? pl)); if (len3(sub3(q, b.S0)) < far) break; } return at(q, [-n[0], -n[1], -n[2]], add3([-leg.thigh[1][0], -leg.thigh[1][1], -leg.thigh[1][2]], n, -0.12), C([0.8, -0.3, -0.2])); }
  // At a foot, one hand on either side of where it is laced; which foot may be said.
  if (/(foot|feet|shoes?|boots?|laces?|ankles?|toes?)$/.test(w)) { const l = b.legs[/^left/.test(w) ? 1 : /^right/.test(w) ? 0 : side > 0 ? 1 : 0], F = (v: V3): V3 => by(l.foot, v), k = add3(l.ankle, F([0, 0.012 * H, 0.24 * s.foot])), up2 = unit3(add3(F([0, 1, 0]), Y, 0.5)); return at(add3(add3(k, up2, 0.052 * H), C([1, 0, 0]), 0.026 * H), add3(C([-1, 0, 0]), up2, -0.35), add3(add3([-up2[0], -up2[1], -up2[2]], F([0, 0, 1]), 0.35), C([-1, 0, 0]), 0.3), C([0.9, -0.1, 0.25])); }
  // Round both shins, one hand over the other.
  if (/^shins?$/.test(w)) { const l = b.legs[0], r = b.legs[1], m = lerp3(lerp3(l.knee, l.ankle, 0.42), lerp3(r.knee, r.ankle, 0.42), 0.5), n = by(l.shin, Z); return at(add3(add3(m, n, s.rCalf * 1.1 + 0.02 * H + pl), C([1, 0, 0]), 0.055 * H), [-n[0], -n[1], -n[2]], C([-1, -0.12, 0.05]), C([0.8, -0.3, 0.2])); }
  // Behind the head, where hair is tied.
  if (/^(bun|ponytail|knot|crownback|nape)$/.test(w)) return at(D([0.36 * hh, -0.14 * hh, -0.6 * hh]), D2(b, [-0.3 * side, 0.1, 1]), D2(b, [-0.95 * side, 0.42, -0.12]), C([1, 0.22, 0.25]));
  if (/^(throat|collar|tie|knot)$/.test(w)) return at(Q([0.045 * H, 0.09 * H, s.chestD * 0.8 + 0.045 * H + pt]), C([-0.25, 0, -1]), C([-0.75, 0.62, -0.12]), C([0.75, -0.8, 0.2])); if (/^clap$/.test(w)) return at(Q([0.018 * H, 0.0 * H, s.chestD + 0.12 * H + pt]), C([-1, 0, 0]), C([-0.18, 0.55, 0.78]), C([0.9, -0.7, 0]));
  if (/^(chest|heart|breast)$/.test(w)) return at(Q([0.075 * H, 0.055 * H, s.chestD + 0.03 * H + pt]), C([0, 0.1, -1]), C([-1, 0.35, 0.05]));
  if (/^(belly|stomach|tummy|front)$/.test(w)) return at(add3(b.waistAt, by(b.waistTurn, [side * 0.075 * H, 0.004 * H, s.waistD + s.belly + 0.026 * H + pt])), C([0, 0, -1]), C([-1, 0.05, 0.2]));
  if (/^(together|clasped|folded|joined|hands)$/.test(w)) return at(add3(b.waistAt, by(b.waistTurn, [side * 0.05 * H, 0.0 * H, s.waistD + s.belly + 0.045 * H + pt])), C([-0.5, 0, -0.9]), C([-1, -0.25, 0.3]));
  if (/^(pray|prayer|praying)$/.test(w)) return at(Q([0.008 * H, 0.0 * H, s.chestD + 0.065 * H + pt]), C([-1, 0, 0]), C([-0.1, 1, 0.12]), C([1, -0.55, 0]));
  // Folded arms: the left lies in front, its hand on the other arm; the right goes behind it, its hand tucked in under the arm.
  if (/^(elbows?|crossed|arms?|cross|folded-?arms?|crossedarms?)$/.test(w)) return side > 0 ? at(Q([-0.04 * H, -0.004 * H, s.chestD + 0.094 * H + pt * 1.8]), C([0.15, -0.1, -1]), C([-1, 0.12, -0.42]), C([0.6, -0.9, 0.4])) : at(Q([-0.022 * H, -0.034 * H, s.chestD + 0.035 * H + pt]), C([0, 0, -1]), C([-1, 0.3, -0.1]), C([0.6, -0.9, 0.2]));
  if (/^shoulders?$/.test(w)) return at(Q([-s.sx * 0.78, 0.075 * H + pt * 0.7, s.chestD * 0.75 + pt]), C([0, -0.8, -0.6]), C([-0.75, 0.3, -0.5]), C([0.1, -0.8, 0.6]));
  if (/^(chin|jaw|beard)$/.test(w)) return at(D([0.012 * H, -0.62 * hh, 0.36 * hh]), D2(b, [0, 0.75, -0.6]), D2(b, [-0.2 * side, 0.85, -0.05]), C([0.35, -1, 0.35]));
  // Fists up before the chin, one further out than the other, the elbows by the ribs: the face is seen between them.
  if (/^(guard|fists?|boxing|fight)$/.test(w)) return at(Q([0.062 * H, (side > 0 ? 0.118 : 0.142) * H, s.chestD + (side > 0 ? 0.155 : 0.085) * H + pt * 0.5]), C([-0.85, 0, -0.5]), C([-0.12, 1, 0.16]), C([0.38, -1, -0.05])); if (/^(cheeks?|face)$/.test(w)) return at(D([0.3 * hh, -0.62 * hh, 0.22 * hh]), D2(b, [-side, 0.15, -0.35]), D2(b, [0, 1, -0.06]), C([0.7, -1, 0.35]));
  if (/^(mouth|lips|nose)$/.test(w)) return at(D([0.11 * hh, -0.6 * hh, 0.52 * hh]), D2(b, [-0.35 * side, 0.3, -1]), D2(b, [-0.35 * side, 0.9, -0.1]), C([0.6, -0.9, 0.5]));
  if (/^(brow|forehead|eyes?|salute)$/.test(w)) return at(D([0.52 * hh, 0.14 * hh, 0.3 * hh]), D2(b, [-0.2 * side, -0.9, -0.35]), D2(b, [-side, 0.22, 0.1]), C([1, 0.05, 0.1]));
  if (/^(head|hair|crown|hat|top)$/.test(w)) return at(D([0.42 * hh, 0.4 * hh, 0.02 * hh]), D2(b, [-0.7 * side, -0.7, 0]), D2(b, [-0.75 * side, 0.45, 0.1]), C([1, 0.35, 0.1]));
  if (/^(ears?|temple|phone)$/.test(w)) return at(D([0.4 * hh, -0.42 * hh, 0.1 * hh]), D2(b, [-side, 0, -0.1]), D2(b, [-0.1 * side, 1, -0.1]), C([0.8, -0.8, 0.2]));
  if (/^(neck|scruff)$/.test(w)) return at(D([0.26 * hh, -0.62 * hh, -0.18 * hh]), D2(b, [-0.8 * side, 0.1, 0.2]), D2(b, [-0.6 * side, 0.3, -0.8]), C([1, -0.1, 0.3]));
  if (/^(back|behind)$/.test(w)) return at(P([0.03 * H, 0.05 * H, -s.hipD - 0.028 * H - pt]), by(b.pelvisTurn, [0, 0, -1]), by(b.pelvisTurn, [-side, -0.12, 0]), C([0.9, 0, -0.6]));
  // In a pocket the hand lies on the thigh, under the cloth: the wrist is a third of a hand's length before the opening.
  if (/^(pockets?)$/.test(w)) return at(P([0.93 * s.hipW, 0.05 * H, 0.52 * s.hipD + 0.017 * H]), by(b.pelvisTurn, [-side * 0.68, 0, -0.74]), by(b.pelvisTurn, [-side * 0.52, -0.83, 0.2]), C([0.66, 0, -0.9])); if (/^coat-?pockets?$/.test(w)) return at(P([0.93 * s.hipW, 0.062 * H, 0.55 * s.hipD + 0.02 * H + pt * 0.6]), by(b.pelvisTurn, [-side * 0.75, 0, -0.66]), by(b.pelvisTurn, [-side * 0.12, -0.96, 0.2]), C([0.66, 0, -0.9])); if (/^pouch$/.test(w)) return at(P([0.108 * H, 0.034 * H, 0.42 * s.hipD + 0.026 * H + pt * 0.5]), by(b.pelvisTurn, [-side * 0.35, 0, -1]), by(b.pelvisTurn, [-side * 0.92, -0.2, 0.34]), C([0.75, -0.2, -0.75]));
  return { wrist: add3(b.S0, C(unit3(WAYS.down)), (s.upper + s.fore) * 0.98), palm: C([-1, 0, 0]), pole: C([0.3, 0, -1]), known: false };
}
const D2 = (b: Where, v: V3): V3 => by(b.headTurn, v);

/** As cut from the bolt: standing straight, arms away from the sides, legs a little apart. Clothes are made on this and then follow the bones. */
export function atRest(s: Size, spread = 3.2): Bones {
  const H = s.height, t = s.shoulderUp / (0.283 * H), P: V3 = [0, s.hip, 0], W: V3 = [0, s.hip + 0.085 * H * t, -0.004 * H], C: V3 = [0, s.hip + 0.17 * H * t, -0.006 * H], N: V3 = [0, s.hip + s.neckUp, -0.028 * H], arm = (side: 1 | -1): Arm => { const T = turned(0, 0, side * 42), S: V3 = [side * s.sx, s.hip + s.shoulderUp + 0.004 * H, -0.018 * H], E = add3(S, T[1], -s.upper), R = add3(E, T[1], -s.fore); return { side, shoulder: S, elbow: E, wrist: R, upper: T, fore: T, hand: T, raised: 0.1, bend: 0, palm: add3(R, T[1], -0.42 * s.hand) }; }, leg = (side: 1 | -1): Leg => { const T = turned(0, 0, side * spread), h: V3 = [side * s.hx, s.hip, 0], K = add3(h, T[1], -(s.hip - s.knee)), A = add3(K, T[1], -(s.knee - s.ankle)); return { side, hip: h, knee: K, ankle: A, thigh: T, shin: T, foot: turned(0, side * 8), toes: 0, bend: 0, flat: true }; }, nk = turned(13);
  return { size: s, pelvis: { at: P, turn: UPRIGHT }, waist: { at: W, turn: UPRIGHT }, chest: { at: C, turn: UPRIGHT }, neck: { at: N, turn: nk }, head: { at: add3(N, by(nk, [0, s.atlas - s.neckUp, 0])), turn: UPRIGHT }, arms: [arm(-1), arm(1)], legs: [leg(-1), leg(1)], stance: 'stand', seat: null, stoop: 0 };
}
/** What takes a point fixed to a bone at rest to where it is in the pose. */
export function carried(rest: Joint, now: Joint): { turn: Turn; at: V3 } { const turn = both(now.turn, inverse(rest.turn)); return { turn, at: sub3(now.at, by(turn, rest.at)) }; }
