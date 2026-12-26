// The bones of anything that stands on legs: where its joints are, from its proportions and what it is doing. A program says how long
// the trunk is for the animal's height, how deep the chest, how the neck is carried, and names a pose; the feet are then put where that
// pose has them, on the ground, and the joints between found by the lengths of the bones. No kind of animal is known here: a hare and a
// horse differ only in their numbers.
import type { Hook } from './grip.ts';
import * as THREE from 'three';
import { finnedBones, type Blades } from './flippers.ts';
import { uprightBones, type Foot, type Hand, type Upright } from './upright.ts';

export type V3 = [number, number, number];
export const POSES = ['stand', 'walk', 'trot', 'gallop', 'leap', 'sit', 'sit-up', 'lie', 'side', 'back', 'crouch', 'rear', 'graze', 'swim', 'hang', 'cling', 'bow', 'ball'] as const;
export type Pose = (typeof POSES)[number];
export type Feet = 'paws' | 'hooves' | 'cloven' | 'pads' | 'claws' | 'flippers';
export interface Build {
  /** Height at the top of the shoulder when it stands, in metres. */
  height: number;
  /** All of these are shares of the height. */
  trunk: { length: number; deep: number; wide: number; /** The depth at the waist as a share of the chest's. */ waist: number; /** How much higher (or lower) the rump is than the shoulder. */ rump: number; hump: number; /** Where along the trunk: 0.24 over the shoulders, 0 in the middle; and how many. */ humpAt: number; humps: number; belly: number; /** Degrees nose up, for what carries its front off the ground. */ pitch: number };
  neck: { length: number; thick: number; /** Degrees above level. */ rise: number; /** Its chin lies on what is under it, this high above the ground, as it sleeps. */ rest?: number };
  /** How far it sits back on folded hind legs with a round back, as a rabbit or a mouse does whenever it stands still: 0 to 1. */ hunch?: number;
  legs: { thick: number; feet: Feet; /** Legs that come out sideways, as a lizard's do: 0 to 1. */ sprawl: number; /** Straight forelegs put wide apart, as somebody long-legged does to reach the ground: 0 to 1. */ splay?: number; /** Pairs: 2 on nearly everything. */ pairs: number; /** The forelegs' length beside what reaches the ground: small arms are 0.3. */ fore: number; /** How long the hind feet are, where a book gives it: a hare's are half its height. */ foot?: number; /** Folded under the breast when it lies, which hooves are by themselves. */ fold?: boolean; /** Broad furred paws with long claws, as a bear's or a badger's, and not the thin toes of a lizard or a mouse. */ broad?: boolean };
  /** Flippers in place of legs (flippers.ts). */ blades?: Blades; /** Upright on two legs, with arms (upright.ts). */ man?: Upright;
  /** On something narrow: how far out from its middle a foot may be, in metres. */ narrow?: number;
  /** Rolled up: how far it is shut, from 0 to 1, and how long and how deep its head is, in heights. */ ball?: { shut: number; head: number; deep: number };
}
/** One leg from the body down: shoulder or hip, elbow or knee, wrist or hock, the ball of the foot, and where it touches the ground. */
export interface Leg { side: 1 | -1; fore: boolean; /** Its thickness beside the others'. */ k: number; /** Off the ground: hands, not feet. */ free: boolean; /** Along the trunk from the usual place, for a pair in the middle. */ dz: number; root: THREE.Vector3; bend: THREE.Vector3; ankle: THREE.Vector3; ball: THREE.Vector3; foot: THREE.Vector3; /** Degrees its toes hang down, off the ground. */ tip?: number; /** Half the width of what this forepaw has hold of. */ grip?: number; /** Laid round what it hangs from or climbs (grip.ts). */ hook?: Hook; /** A hand at its end, and a foot that is on its whole sole (upright.ts). */ hand?: Hand; stands?: Foot }
export interface Bones {
  build: Build; pose: Pose; /** It is down on its hind legs, folded beside it. */ haunch: boolean; legs: Leg[]; hip: THREE.Vector3; pitch: number;
  /** A place on the trunk as the animal stands (z along, y up), taken to where the pose has it. */
  trunk(z: number, y: number, x?: number): THREE.Vector3;
  /** The trunk's own way forward and up. */
  ahead: THREE.Vector3; up: THREE.Vector3;
  /** How the back is turned at a place along it, beside the whole trunk: nose up, to its left and over to its right, in radians. */
  bent(z: number): { pitch: number; yaw: number; roll?: number };
  /** Of one that is rolled up: the middle of the ring its back goes round, how far the back's middle line is from it, and how long that line is from the hips to the shoulders. */
  ring?: { mid: THREE.Vector3; radius: number; long: number };
  /** And where a place on it would be if it stood: along the back from the hips and up from them, with the ways the back goes there. */
  flat?(p: THREE.Vector3): { a: number; h: number; up: THREE.Vector3; ahead: THREE.Vector3 };
  /** How low the neck is carried: 1 level or hanging, 0 upright. Then its top runs on from the back, and does not stand up on it. */ level: number;
  neck: THREE.Vector3[]; neckEnd: THREE.Vector3; neckWay: THREE.Vector3;
  /** Out of the top of the neck, and to its left. */
  neckOver: THREE.Vector3; neckSide: THREE.Vector3;
}

const deg = THREE.MathUtils.degToRad;
interface Step { /** Where the foot is, ahead of or behind where it stands, and how high, in heights. */ z?: number; y?: number; /** How the last bone leans, in degrees from how it stands: the foot ahead of the joint above it. */ lean?: number; /** Degrees the toes hang down. */ tip?: number }
export interface Posture { pitch?: number; hip?: number; fore: [Step, Step]; hind: [Step, Step]; neck?: number; round?: number; /** Feet given from the shoulder, not from the ground. */ free?: boolean; /** How the back is bent as it goes, in degrees at each end: rounded with the rump tucked under (+), stretched and hollow (-). */ flex?: number; /** Bent sideways, in degrees at each end: the hips to its left and the shoulders to its right (+). */ sway?: number }
export const POSTURES: Record<Pose, Posture> = {
  stand: { fore: [{ z: 0.02 }, { z: -0.03 }], hind: [{ z: -0.03 }, { z: 0.06 }] },
  walk: { fore: [{ z: 0.19, lean: 14 }, { z: -0.17, lean: -26 }], hind: [{ z: -0.17, lean: -20 }, { z: 0.18, lean: 10 }], hip: 0.985 },
  trot: { fore: [{ z: 0.2, y: 0.2, lean: -62, tip: 62 }, { z: -0.12, lean: -20 }], hind: [{ z: -0.24, y: 0.05, lean: -38, tip: 46 }, { z: 0.2, y: 0.02, lean: 8 }], hip: 1.0, neck: 6 },
  gallop: { fore: [{ z: 0.44, y: 0.26, lean: 26, tip: 24 }, { z: 0.3, y: 0.15, lean: -8, tip: 34 }], hind: [{ z: -0.46, y: 0.12, lean: -58, tip: 70 }, { z: -0.36, y: 0, lean: -46, tip: 34 }], hip: 1.0, pitch: 7, neck: -14 },
  sit: { fore: [{ z: 0.0 }, { z: -0.02 }], hind: [{}, {}], neck: 8, round: 0.05 },
  lie: { fore: [{}, {}], hind: [{}, {}], neck: 6, round: 0.02 },
  crouch: { fore: [{ z: 0.12, lean: 6 }, { z: -0.04, lean: -14 }], hind: [{ z: -0.06, lean: -6 }, { z: 0.12, lean: 6 }], hip: 0.74, pitch: -7, neck: -26 },
  // Down in front and up behind, to play or to stretch.
  // Rolled up, its back outwards all round: how it is bent goes by its proportions (rolledUp).
  ball: { fore: [{}, {}], hind: [{}, {}] },
  bow: { fore: [{ z: 0.3, lean: 52 }, { z: 0.24, lean: 48 }], hind: [{ z: -0.03 }, { z: 0.05 }], hip: 1.0, pitch: -24, neck: 30 },
  rear: { pitch: 56, hip: 0.9, fore: [{ z: 0.32, y: -0.1, lean: -70 }, { z: 0.24, y: -0.24, lean: -58 }], hind: [{ z: 0.2 }, { z: 0.1 }], free: true, neck: 4 },
  graze: { fore: [{ z: 0.1, lean: 8 }, { z: -0.1, lean: -14 }], hind: [{ z: -0.05 }, { z: 0.08 }], pitch: -3 },
  // Off the ground, stretched out: the forelegs reach, the hind legs have just pushed.
  leap: { fore: [{ z: 0.46, y: 0.34, lean: 44, tip: 18 }, { z: 0.36, y: 0.26, lean: 28, tip: 26 }], hind: [{ z: -0.52, y: 0.1, lean: -64, tip: 78 }, { z: -0.44, y: 0.04, lean: -56, tip: 74 }], hip: 1.0, pitch: 11, neck: -10 },
  // On its haunches with the trunk upright and the forepaws free.
  'sit-up': { fore: [{}, {}], hind: [{}, {}], neck: 12, round: 0.03 },
  // On its flank, the legs before it, as it sleeps in the sun; built standing at ease and laid down whole.
  side: { fore: [{ z: 0.16, lean: 10, tip: 72 }, { z: 0.04, lean: -16, tip: 78 }], hind: [{ z: 0.02, lean: -8, tip: 76 }, { z: 0.16, lean: 6, tip: 70 }], neck: -24 },
  // On its back, the paws folded over the chest; built the right way up and turned over whole.
  back: { fore: [{}, {}], hind: [{}, {}], neck: -52 },
  swim: { fore: [{ z: 0.14, y: 0.16, lean: 16, tip: 30 }, { z: -0.06, y: 0.06, lean: -34, tip: 60 }], hind: [{ z: -0.1, y: 0.12, lean: -30, tip: 60 }, { z: 0.1, y: 0.05, lean: 4, tip: 30 }], hip: 1.0, pitch: 7, neck: 6 },
  // Held by its feet over a rod that runs under it, and turned over or stood up with it (grip.ts).
  hang: { fore: [{}, {}], hind: [{}, {}], neck: -8, round: 0.035 },
  cling: { fore: [{}, {}], hind: [{}, {}], neck: 8, round: 0.02 },
};

/** What has hooves bounds: up in front with its forelegs tucked under it, off hind legs that have just pushed. Only paws reach out for where they will come down. */
const BOUND: Posture = { fore: [{ z: 0.22, y: 0.36, lean: -74, tip: 66 }, { z: 0.3, y: 0.27, lean: -48, tip: 54 }], hind: [{ z: -0.36, y: -0.02, lean: -42, tip: 58 }, { z: -0.26, y: -0.07, lean: -30, tip: 46 }], hip: 1.0, pitch: 19, neck: -4 };
/** Up on its hind legs with hooves: the trunk leans, over hind feet that come well forward under it; the forelegs hang bent before the breast, the hooves down. */
const UP: Posture = { pitch: 43, hip: 0.97, fore: [{ z: 0.29, y: -0.37, lean: -14, tip: 42 }, { z: 0.17, y: -0.49, lean: -32, tip: 50 }], hind: [{ z: 0.34 }, { z: 0.16 }], free: true, neck: 6 };
/** The joint between two bones, in the upright plane they lie in; `back`: it points behind the way from root to end (an elbow), or before it (a knee). */
function between(root: THREE.Vector3, end: THREE.Vector3, a: number, b: number, back: boolean): THREE.Vector3 {
  const dz = end.z - root.z, dy = end.y - root.y, d = Math.max(1e-6, Math.hypot(dz, dy)); if (d > (a + b) * 0.995) { const k = d / ((a + b) * 0.995); a *= k; b *= k; } else if (d < Math.abs(a - b) * 1.02) { const k = (Math.abs(a - b) * 1.02) / d; void k; }
  const along = Math.max(-a, Math.min(a, (a * a - b * b + d * d) / (2 * d))), out = Math.sqrt(Math.max(0, a * a - along * along)) * (back ? 1 : -1), uz = dz / d, uy = dy / d;
  return new THREE.Vector3(root.x + (end.x - root.x) * (along / d), root.y + uy * along - uz * out, root.z + uz * along + uy * out);
}

/** Where along the trunk the legs hang on it, the shoulder and the hip, as shares of its length. */
export const ends = (b: Build): [number, number] => (b.legs.feet !== 'pads' ? [0.44, -0.37] : b.legs.thick > 0.09 ? [0.37, -0.365] : [0.385, -0.33]);
/** One that rolls itself up shuts the ring with its own length: back, neck and head go once round, and the nose comes to the tail. In degrees, but for the ring, which is in heights. */
export function rolledUp(b: Build): { ring: number; flex: number; pitch: number; rise: number; nod: number } {
  const { shut, head } = b.ball ?? { shut: 1, head: 0.4 }, N = b.neck.length, long = (ends(b)[0] - ends(b)[1]) * b.trunk.length, ring = Math.max((1.25 * long + 0.8 * N + 0.72 * head) / (2 * Math.PI * 0.96), 0.3 * b.trunk.deep + 0.03) / Math.max(0.35, shut), flex = THREE.MathUtils.radToDeg(long / 2 / ring), pitch = 52, from = pitch - 0.93 * flex, round = (l: number): number => THREE.MathUtils.radToDeg(l / ring);
  return { ring, flex, pitch, rise: from - round(0.5 * N), nod: from - round(N + 0.3 * head) };
}
export function bonesOf(b: Build, pose: Pose, raise?: { leg: string; by: number }, bow = 0, moving?: Posture, /** Half the width of what is held between the forepaws, or how far apart they are with nothing in them. */ grasp: number | null = null, /** Which side is down of one that lies on its flank: 1 its left. */ under: 1 | -1 = 1): Bones {
  if (b.blades) return finnedBones(b, pose, bow, moving); if (b.man) return uprightBones(b, grasp, bow);
  const H = b.height, L = b.trunk.length * H, D = b.trunk.deep * H, W = b.trunk.wide * H, shut = pose === 'ball' ? rolledUp(b) : null, P: Posture = shut ? { ...POSTURES.ball, pitch: shut.pitch, flex: shut.flex } : moving ?? ((b.legs.feet === 'hooves' || b.legs.feet === 'cloven') && pose === 'leap' ? BOUND : (b.legs.feet === 'hooves' || b.legs.feet === 'cloven') && pose === 'rear' ? UP : POSTURES[pose]), paws = b.legs.feet === 'paws' || b.legs.feet === 'claws', padded = b.legs.feet === 'pads', thick = b.legs.thick * H;
  const low = Math.max(H * 0.16, H - 0.98 * D), top = H * (1 + b.trunk.rump);
  // As it stands: measured on dogs, cats, cattle, horses and elephants alike, for their own depth of chest.
  // What stands on pillars has them right under it: the knee of an elephant is at two fifths of its height and hangs below the belly, its ankle is a hand above the sole, and its elbow is no higher than its knee. Measured on twenty-four
  // photographs of one that walks (Muybridge, 1887, plate 733): from the elbow and the knee down each leg is one straight post, and what bends lies above, inside the body. With the knee up at the belly and a heel like a cow's it went
  // like a large dog.
  const pillar = padded && b.legs.thick > 0.09, wrist = low * (paws ? 0.34 : pillar ? 0.38 : padded ? 0.44 : 0.5), hock = low * (paws ? 0.52 : pillar ? 0.3 : padded ? 0.42 : 0.63), ball = Math.min(low * 0.2, thick * (paws ? 0.5 : pillar ? 0.5 : padded ? 0.7 : 1.25));
  // The point of the shoulder is the very front of the trunk, and the hip lies only a hand before the seat: with both drawn in, the legs of everything were set too close together.
  const [zs, zp] = ends(b), S0 = { z: zs * L, y: H - (pillar ? 0.7 : padded ? 0.62 : 0.66) * D }, E0 = { z: (pillar ? 0.335 : padded ? 0.25 : 0.252) * L, y: low * (pillar ? 0.9 : 1) }, W0 = { z: (pillar ? 0.35 : padded ? 0.275 : 0.285) * L, y: wrist }, F0 = { z: (pillar ? 0.36 : padded ? 0.29 : 0.3) * L, y: 0 }, P0 = { z: zp * L, y: top - (pillar ? 0.44 : 0.36) * D }, K0 = { z: (pillar ? -0.338 : padded ? -0.2 : -0.22) * L, y: pillar ? low * 0.87 : low + 0.02 * H }, T0 = { z: (paws ? -0.495 : pillar ? -0.385 : padded ? -0.36 : -0.46) * L, y: hock }, G0 = { z: (paws ? -0.455 : pillar ? -0.378 : padded ? -0.35 : -0.435) * L, y: 0 };
  const far = (p: { z: number; y: number }, q: { z: number; y: number }) => Math.hypot(p.z - q.z, p.y - q.y), arm = far(S0, E0), fore = far(E0, W0), palm = far(W0, F0), thigh = far(P0, K0), shin = far(K0, T0), sole = far(T0, G0), reach = Math.hypot(S0.z - P0.z, S0.y - P0.y);
  // Where the hips are, and how far the trunk is tilted about them.
  let hipY = P0.y * (P.hip ?? 1), pitch = deg((P.pitch ?? 0) + b.trunk.pitch); const a0 = S0.z - P0.z, b0 = S0.y - P0.y, tilt = Math.atan2(b0, a0);
  // A trunk that slopes up to the shoulders has them where its height says, and its hips lower.
  if (b.trunk.pitch > 10 && b.trunk.pitch <= 36 && b.legs.fore >= 0.75 && ['stand', 'walk', 'trot', 'gallop', 'graze'].includes(pose)) hipY = Math.max(0.62 * D, S0.y * (P.hip ?? 1) - reach * Math.sin(deg(b.trunk.pitch) + tilt));
  if (pose === 'sit') { hipY = 0.4 * D; pitch = Math.asin(Math.max(-0.95, Math.min(0.95, (S0.y * 0.99 - hipY) / reach))) - tilt; }
  // Sitting up, what is small folds its back into a bow over big haunches, and a bear slumps into a round one; a dog sits like a post.
  const bent = pose === 'sit-up' ? Math.max(b.hunch ?? 0, b.legs.broad ? 0.7 : 0) : 0; if (pose === 'sit-up') { hipY = 0.42 * D; pitch = deg(66 - 10 * bent) - tilt; }
  if (pose === 'lie') { hipY = 0.4 * D; pitch = Math.asin(Math.max(-0.95, Math.min(0.95, (0.42 * D - hipY) / reach))) - tilt; }
  // What is small stands low: the hind feet flat on the ground, the knees up beside the belly, which is all but on the ground itself, the back round.
  const hunch = pose === 'stand' || pose === 'graze' ? b.hunch ?? 0 : 0; if (hunch > 0) { const low0 = Math.max(0.42 * D, P0.y - 0.74 * low), front = Math.max(0.4 * D, S0.y - 0.82 * low * hunch - (pose === 'graze' ? 0.06 * low : 0)); hipY = hipY + (low0 - hipY) * hunch; pitch = Math.asin(Math.max(-0.95, Math.min(0.95, (front - hipY) / reach))) - tilt; }
  // A neck that cannot reach the ground brings it there by the legs: they are put wide apart, and the breast comes down between them.
  let splay = pose === 'graze' || pose === 'stand' || pose === 'crouch' ? b.legs.splay ?? 0 : 0; if (pose === 'graze' && !hunch) { const N0 = b.neck.length * H, lack = S0.y + 0.2 * D - 0.2 * H - 0.97 * N0; if (lack > 0) { splay = Math.max(splay, Math.min(1, lack / (0.4 * H))); pitch -= Math.asin(Math.min(0.6, Math.min(lack, 0.42 * H) / reach)); } }
  const hip = new THREE.Vector3(0, hipY, P0.z), ahead = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch)), up = new THREE.Vector3(0, Math.cos(pitch), -Math.sin(pitch)), round = ((P.round ?? 0) + 0.13 * hunch + 0.13 * bent + (pose === 'gallop' ? 0.07 * (b.hunch ?? 0) : 0)) * H, cloven = !paws;
  // A back that bends is an arc about its middle: each end turned the other way, and the ends drawn together a little, as a bow's are.
  const flex = deg(P.flex ?? 0), sway = deg(P.sway ?? 0), arch = (z: number): { pitch: number; yaw: number } => { const u = Math.max(-1.25, Math.min(1.25, (2 * (z - P0.z)) / a0 - 1)); return { pitch: -flex * u, yaw: sway * u }; };
  const lift = flex ? ((1 - Math.cos(flex)) / flex) * (a0 / 2) * 0.45 : 0, ring = shut ? { mid: hip.clone().addScaledVector(ahead, a0 / 2).addScaledVector(up, 0.5 * b0 + lift - a0 / 2 / flex), radius: a0 / 2 / flex, long: a0 } : null;
  const flat = (p: THREE.Vector3): { a: number; h: number; up: THREE.Vector3; ahead: THREE.Vector3 } => { const d = p.clone().sub(ring!.mid), f = d.dot(ahead), g = d.dot(up), q = Math.atan2(f, g); return { a: (a0 / 2) * (1 + q / flex), h: Math.hypot(f, g) - ring!.radius + 0.5 * b0, up: up.clone().multiplyScalar(Math.cos(q)).addScaledVector(ahead, Math.sin(q)), ahead: ahead.clone().multiplyScalar(Math.cos(q)).addScaledVector(up, -Math.sin(q)) }; };
  const trunk = (z: number, y: number, x = 0): THREE.Vector3 => {
    const t = Math.max(0, Math.min(1, (z - P0.z) / a0)), rise = y - P0.y + round * Math.sin(Math.PI * t); if (!flex && !sway) return hip.clone().addScaledVector(ahead, z - P0.z).addScaledVector(up, rise).setX(x);
    const half = a0 / 2, u = Math.max(-1.25, Math.min(1.25, (z - P0.z) / half - 1)), over = (z - P0.z) / half - 1 - u, q = arch(z), arc = (f: number, v: number): [number, number] => (Math.abs(f) < 1e-5 ? [v * half, 0] : [(Math.sin(f * v) / f) * half, ((1 - Math.cos(f * v)) / f) * half]), [along, sinks] = arc(flex, u), aside = arc(sway, u)[1];
    // Out from the line of the back, square to it where it is.
    const o = rise - b0 * 0.5, c = Math.cos(q.pitch), s = Math.sin(q.pitch); return hip.clone().addScaledVector(ahead, half + along + over * half * c - o * s).addScaledVector(up, 0.5 * b0 - sinks + lift + over * half * s + o * c).setX(x + aside);
  };
  const spreadF = 0.34 * W, spreadH = 0.34 * W, legs: Leg[] = [];
  /* One that carries its front a little high still goes on its hands, and its arms are as long as that asks for: an ape's. */ const lifted = b.legs.fore < 0.75 || b.trunk.pitch > 36 || pose === 'sit-up', haunch = pose === 'sit' || pose === 'sit-up' || pose === 'lie' || hunch > 0.5, pairs: { front: boolean; dz: number; turn: number }[] = []; for (let k = 0; k < b.legs.pairs; k++) pairs.push(b.legs.pairs === 1 || k === b.legs.pairs - 1 ? { front: false, dz: 0, turn: 0 } : { front: true, dz: k ? -(0.62 * L * k) / (b.legs.pairs - 1) : 0, turn: k % 2 });
  for (const { front, dz, turn } of pairs) for (const [i, side] of ([1, -1] as const).entries()) {
    const free = front && lifted && !dz, k = free ? Math.max(0.35, Math.min(1, b.legs.fore ** 0.7)) : 1, hands = free ? Math.min(1, b.legs.fore) : 1;
    const q = (front ? P.fore : P.hind)[turn ? 1 - i : i], root = front ? trunk(S0.z + dz, S0.y, side * 0.34 * W) : trunk(P0.z, P0.y, side * 0.24 * W), lift = raise && raise.leg === `${front ? 'fore' : 'hind'}-${side > 0 ? 'left' : 'right'}` ? raise.by * H : 0;
    const x = side * Math.min(front ? spreadF : spreadH, b.narrow ?? Infinity), bone = front ? palm : sole, stand = front ? Math.atan2(W0.y - F0.y, W0.z - F0.z) : Math.atan2(T0.y - G0.y, T0.z - G0.z); let foot: THREE.Vector3, ankle: THREE.Vector3;
    if (ring) {
      // Drawn in before the belly, the feet together in the opening between its chin and its tail.
      const out = up.clone().negate(), R = ring.radius, near = Math.min(bone, 0.55 * R); foot = ring.mid.clone().addScaledVector(out, (front ? 0.62 : 0.5) * (b.ball && b.ball.shut > 0.9 ? 0.3 : 1) * R).addScaledVector(ahead, (front ? 0.2 : -0.34) * R).setX(side * (front ? 0.17 : 0.24) * W); ankle = foot.clone().addScaledVector(out, -0.7 * near).addScaledVector(ahead, (front ? 0.3 : -0.3) * near);
      const a = front ? arm : thigh, c = front ? fore : shin, k2 = Math.min(1, ankle.distanceTo(root) / (0.8 * (a + c))), bend = between(root, ankle, a * k2, c * k2, front); bend.x = side * 0.34 * W; legs.push({ side, fore: front, k: 1, free: false, dz, root, bend, ankle, foot, ball: ankle.clone().lerp(foot, 0.6), tip: 40 }); continue;
    }
    if (free) {
      // Arms that hang before the chest, bent at the elbow, the palms down.
      const A = arm * hands, B = fore * hands, C = palm * hands, elbow = root.clone().add(new THREE.Vector3(side * 0.06 * W, -A * 0.86, -A * 0.42)), wrist2 = elbow.clone().add(new THREE.Vector3(-side * 0.02 * W, -B * 0.2 + (q.z ?? 0) * 0.1 * H, B * 0.97)), end = wrist2.clone().add(new THREE.Vector3(0, -C * 0.86, C * 0.5));
      if (grasp !== null) {
        // Both paws on what is held, before the breast: the elbows give, and stand off to the sides.
        const breast = (pose === 'sit-up' || b.trunk.pitch > 40 ? trunk(0.36 * L, H - 0.98 * D) : trunk(0.5 * L, H - 0.52 * D)).add(new THREE.Vector3(side * (grasp + 0.5 * thick * k), 0, grasp * 0.8 + 0.5 * thick)), far2 = breast.distanceTo(root), long2 = (A + B) * 0.97; if (far2 > long2) breast.lerp(root, 1 - long2 / far2); const e = between(root, breast, A, B, true); e.x = side * Math.max(0.5 * W, Math.abs(breast.x)); const paw = breast.clone().add(new THREE.Vector3(-side * 0.2 * C, 0.2 * C, 0.42 * C)); legs.push({ side, fore: true, k, free, dz, root, bend: e, ankle: breast, foot: paw, ball: breast.clone().lerp(paw, 0.55), grip: grasp }); continue;
      }
      legs.push({ side, fore: true, k, free, dz, root, bend: elbow, ankle: wrist2, foot: end, ball: wrist2.clone().lerp(end, 0.55) }); continue;
    }
    if (pose === 'back') {
      // Built the right way up and turned over: what is under the breast here lies on it then.
      const low2 = H - D, g = grasp ?? 0.12 * W; if (front) { ankle = new THREE.Vector3(side * (g + 0.6 * thick), low2 - 0.55 * thick - (grasp ?? 0) * 0.5, root.z - 0.05 * L + dz); foot = ankle.clone().add(new THREE.Vector3(-side * 0.25 * bone, -0.1 * bone, 0.7 * bone)); }
      // The hind legs fall open: the thigh out and a little up, the shin back along the body, the toes in the air.
      else { const knee = root.clone().addScaledVector(new THREE.Vector3(side * 0.62, -0.5, -0.34).normalize(), thigh * 0.92); ankle = knee.clone().addScaledVector(new THREE.Vector3(side * 0.06, -0.42, -0.86).normalize(), shin * 0.94); foot = ankle.clone().addScaledVector(new THREE.Vector3(side * 0.16, -0.92, 0.3).normalize(), bone); const down = foot.clone().sub(ankle), n = down.length(); legs.push({ side, fore: false, k: 1, free: false, dz, root, bend: knee, ankle, foot, ball: ankle.clone().addScaledVector(down, Math.max(0.3, 1 - ball / Math.max(n, 1e-6))), tip: 28 }); continue; }
      const bend = between(root, ankle, front ? arm : thigh, front ? fore : shin, front), down = foot.clone().sub(ankle), n = down.length(); bend.x = side * (front ? 0.52 : 0.6) * W; bend.y = Math.min(bend.y, H - 0.3 * D); legs.push({ side, fore: front, k: 1, free: false, dz, root, bend, ankle, foot, ball: ankle.clone().addScaledVector(down, Math.max(0.3, 1 - ball / Math.max(n, 1e-6))), tip: front ? 24 : 34 }); continue;
    }
    if (!front && haunch) { // The whole foot is on the ground. Sitting, the knee stands up beside the belly, so the heel is ahead of the hip; lying, the thigh is flat along the flank.
      const heel = hip.z + (pose === 'sit' ? 0.2 : pose === 'sit-up' ? 0.06 : hunch > 0.5 ? 0.02 : -0.02) * H; ankle = new THREE.Vector3(x * 1.4, Math.max(thick * 0.55, 0.05 * H), heel); foot = new THREE.Vector3(x * 1.5, 0, heel + (b.legs.foot ? b.legs.foot * 0.72 * H : bone * 0.97)); }
    // What has hooves or round feet lies with its forelegs folded under the breast: down on the knees, the feet turned back beside the elbows.
    else if (front && pose === 'lie' && (cloven || b.legs.fold)) { ankle = new THREE.Vector3(x * 1.2, thick * 0.62, root.z + 0.62 * fore - 0.12 * arm); foot = new THREE.Vector3(x * 1.32, thick * 0.5, ankle.z - 0.86 * bone); }
    else if (front && pose === 'lie') { foot = new THREE.Vector3(x * 1.05, 0, root.z + (dz ? 0.1 * L : (fore + palm) * 0.9 - arm * 0.35)); ankle = new THREE.Vector3(x * 1.1, thick * 0.62, foot.z - bone * 0.98); }
    else {
      const from = P.free && front ? new THREE.Vector3(x * 0.8, root.y + (q.y ?? 0) * H, root.z + (q.z ?? 0) * H) : new THREE.Vector3(x, (q.y ?? 0) * H, (pose === 'sit' && front ? root.z - 0.1 * L : front ? (flex || sway ? hip.z + ahead.z * (S0.z + dz - P0.z) + up.z * b0 : trunk(S0.z + dz, S0.y).z) + (F0.z - S0.z) : hip.z + (G0.z - P0.z)) + (q.z ?? 0) * H);
      // Toes that hang down as it pushes off do not go into the ground, however thick they are.
      if (q.tip && !P.free && pose !== 'side') from.y = Math.max(from.y, 1.18 * thick * Math.sin(deg(Math.min(90, q.tip))));
      foot = from; const lean = stand + deg(q.lean ?? 0) + (lift ? deg(front ? -58 : -30) : 0); if (lift) { foot.y += lift; foot.z += lift * 0.5; } ankle = new THREE.Vector3(x + (root.x - x) * 0.3, foot.y + Math.sin(lean) * bone, foot.z + Math.cos(lean) * bone);
    }
    const fold = !front && haunch ? 0.84 : 1, bend = between(root, ankle, (front ? arm : thigh) * fold, (front ? fore : shin) * fold, front); if (front && pose === 'lie') bend.y = Math.max(bend.y, thick * 0.8);   // knees that turn outwards are nearer than their bones are long
    // The thigh of what lies is along its flank: long legs fold forwards and outwards, and no knee stands up over the back.
    if (haunch && !front && pose === 'lie') { const over = bend.y - hip.y * 1.12; if (over > 0) { bend.y -= over; bend.z += over * 0.55; } }
    if (haunch) { if (!front) bend.x = side * (0.42 * W + thick * 0.2 + (pose === 'lie' ? Math.max(0, bend.z - hip.z - 0.3 * L) * 0.3 : 0)); } else bend.x = side * (front ? 0.36 * W : 0.38 * W);
    if (splay > 0 && front && !dz) { const w = side * splay * 0.2 * H, z = (i ? -0.1 : 0.12) * splay * H; foot.x += w; foot.z += z; ankle.x += 0.86 * w; ankle.z += 0.8 * z; ankle.y -= 0.03 * splay * H; const e = between(root, ankle, arm, fore, true); bend.set(root.x + (ankle.x - root.x) * 0.5, e.y, e.z); }
    if (b.legs.sprawl > 0) { const s = b.legs.sprawl; bend.x += side * s * 0.45 * H; ankle.x += side * s * 0.5 * H; foot.x += side * s * 0.55 * H; bend.y = Math.max(bend.y, root.y * (0.4 + 0.5 * s)); }
    // Laid on its flank, the legs come down on one another.
    if (pose === 'side') { const x = under * (side === under ? 0.5 * W - 0.55 * thick : 0.5 * W - 1.75 * thick); for (const [v, k] of [[bend, 0.55], [ankle, 0.9], [foot, 1]] as const) v.x += (x - v.x) * k; }
    const down = foot.clone().sub(ankle), n = down.length(); legs.push({ side, fore: front, k: 1, free: false, dz, root, bend, ankle, foot, ball: ankle.clone().addScaledVector(down, Math.max(0.3, 1 - ball / Math.max(n, 1e-6))), tip: front && pose === 'lie' && (cloven || b.legs.fold) ? 128 : haunch && !front ? 0 : haunch && pose === 'lie' ? 0 : lift ? (front ? 58 : 34) : P.free && front ? q.tip ?? 60 : q.tip ?? 0 });
  }
  // The neck leaves the front of the chest and goes the way it is carried, whatever the trunk does.
  const lies = pose === 'back'; let rise = lies ? -64 : shut ? shut.rise : b.neck.rise + (P.neck ?? 0) + (pose === 'rear' ? 18 : 0) - 14 * bent;   // on its back it lifts its head, and looks over its breast
  const N = Math.max(b.neck.length * H, lies ? (0.5 * D + 0.17 * H) / Math.sin(deg(64)) : 0), level = lies ? 0 : shut || pose === 'graze' || b.neck.rest !== undefined ? 1 : Math.max(0, Math.min(1, (34 - rise) / 34)), from = lies ? trunk(0.42 * L, H - 0.5 * D) : trunk(0.36 * L, H - (0.27 + 0.15 * level) * D), inside = trunk(0.2 * L, H - 0.4 * D);
  if (b.neck.rest !== undefined && pose !== 'side' && !lies) rise = -THREE.MathUtils.radToDeg(Math.asin(Math.max(-0.5, Math.min(0.9, (from.y - b.neck.rest) / Math.max(N, 1e-6)))));
  else if (pose === 'graze') { const need = (from.y - 0.16 * H) / Math.max(N, 1e-6); rise = -THREE.MathUtils.radToDeg(Math.asin(Math.min(0.94, need))); }
  // A head that is turned takes the neck with it, more the further along it.
  const about = (v: THREE.Vector3, f: number) => v.applyAxisAngle(new THREE.Vector3(0, 1, 0), deg(bow) * f), way = new THREE.Vector3(0, Math.sin(deg(rise)), Math.cos(deg(rise))), over = new THREE.Vector3(0, Math.cos(deg(rise)), -Math.sin(deg(rise))), sag = rise > 20 ? -0.07 : rise < -10 ? 0.06 : -0.03;
  const half = about(way.clone().multiplyScalar(N * 0.5).addScaledVector(over, N * sag), 0.45), neck = [inside, from, from.clone().add(half), from.clone().add(half).add(about(way.clone().multiplyScalar(N * 0.5).addScaledVector(over, -N * sag), 1))], end = about(way.clone(), 0.9);
  return { build: b, pose, haunch, legs, hip, pitch, trunk, bent: arch, ...(ring ? { ring, flat } : {}), ahead, up, level, neck, neckEnd: neck[3], neckWay: end, neckOver: about(over.clone(), 0.9), neckSide: about(new THREE.Vector3(1, 0, 0), 0.9) };
}
