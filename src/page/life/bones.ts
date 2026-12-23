// The bones of anything that stands on legs: where its joints are, from its proportions and what it is doing. A program says how long
// the trunk is for the animal's height, how deep the chest, how the neck is carried, and names a pose; the feet are then put where that
// pose has them, on the ground, and the joints between found by the lengths of the bones. No kind of animal is known here: a hare and a
// horse differ only in their numbers.
import * as THREE from 'three';

export type V3 = [number, number, number];
export const POSES = ['stand', 'walk', 'trot', 'gallop', 'sit', 'lie', 'crouch', 'rear', 'graze'] as const;
export type Pose = (typeof POSES)[number];
export type Feet = 'paws' | 'hooves' | 'cloven' | 'pads' | 'claws';
export interface Build {
  /** Height at the top of the shoulder when it stands, in metres. */
  height: number;
  /** All of these are shares of the height. */
  trunk: { length: number; deep: number; wide: number; /** The depth at the waist as a share of the chest's. */ waist: number; /** How much higher (or lower) the rump is than the shoulder. */ rump: number; hump: number; belly: number; /** Degrees nose up, for what carries its front off the ground. */ pitch: number };
  neck: { length: number; thick: number; /** Degrees above level. */ rise: number };
  legs: { thick: number; feet: Feet; /** Legs that come out sideways, as a lizard's do: 0 to 1. */ sprawl: number; /** Pairs: 2 on nearly everything. */ pairs: number; /** The forelegs' length beside what reaches the ground: small arms are 0.3. */ fore: number };
}
/** One leg from the body down: shoulder or hip, elbow or knee, wrist or hock, the ball of the foot, and where it touches the ground. */
export interface Leg { side: 1 | -1; fore: boolean; /** Its thickness beside the others'. */ k: number; /** Off the ground: hands, not feet. */ free: boolean; /** Along the trunk from the usual place, for a pair in the middle. */ dz: number; root: THREE.Vector3; bend: THREE.Vector3; ankle: THREE.Vector3; ball: THREE.Vector3; foot: THREE.Vector3 }
export interface Bones {
  build: Build; pose: Pose; legs: Leg[]; hip: THREE.Vector3; pitch: number;
  /** A place on the trunk as the animal stands (z along, y up), taken to where the pose has it. */
  trunk(z: number, y: number, x?: number): THREE.Vector3;
  /** The trunk's own way forward and up. */
  ahead: THREE.Vector3; up: THREE.Vector3;
  neck: THREE.Vector3[]; neckEnd: THREE.Vector3; neckWay: THREE.Vector3;
  /** Out of the top of the neck, and to its left. */
  neckOver: THREE.Vector3; neckSide: THREE.Vector3;
}

const deg = THREE.MathUtils.degToRad;
interface Step { /** Where the foot is, ahead of or behind where it stands, and how high, in heights. */ z?: number; y?: number; /** How the last bone leans, in degrees from how it stands: the foot ahead of the joint above it. */ lean?: number }
export interface Posture { pitch?: number; hip?: number; fore: [Step, Step]; hind: [Step, Step]; neck?: number; round?: number; /** Feet given from the shoulder, not from the ground. */ free?: boolean }
export const POSTURES: Record<Pose, Posture> = {
  stand: { fore: [{ z: 0.02 }, { z: -0.03 }], hind: [{ z: -0.03 }, { z: 0.06 }] },
  walk: { fore: [{ z: 0.19, lean: 14 }, { z: -0.17, lean: -26 }], hind: [{ z: -0.17, lean: -20 }, { z: 0.18, lean: 10 }], hip: 0.985 },
  trot: { fore: [{ z: 0.2, y: 0.2, lean: -62 }, { z: -0.12, lean: -20 }], hind: [{ z: -0.24, y: 0.05, lean: -38 }, { z: 0.2, y: 0.02, lean: 8 }], hip: 1.0, neck: 6 },
  gallop: { fore: [{ z: 0.44, y: 0.26, lean: 26 }, { z: 0.3, y: 0.15, lean: -8 }], hind: [{ z: -0.46, y: 0.12, lean: -58 }, { z: -0.36, y: 0, lean: -46 }], hip: 1.0, pitch: 7, neck: -14 },
  sit: { fore: [{ z: 0.0 }, { z: -0.02 }], hind: [{}, {}], neck: 8, round: 0.05 },
  lie: { fore: [{}, {}], hind: [{}, {}], neck: 6, round: 0.02 },
  crouch: { fore: [{ z: 0.12, lean: 6 }, { z: -0.04, lean: -14 }], hind: [{ z: -0.06, lean: -6 }, { z: 0.12, lean: 6 }], hip: 0.74, pitch: -7, neck: -26 },
  rear: { pitch: 56, hip: 0.9, fore: [{ z: 0.32, y: -0.1, lean: -70 }, { z: 0.24, y: -0.24, lean: -58 }], hind: [{ z: 0.2 }, { z: 0.1 }], free: true, neck: 4 },
  graze: { fore: [{ z: 0.1, lean: 8 }, { z: -0.1, lean: -14 }], hind: [{ z: -0.05 }, { z: 0.08 }], pitch: -3 },
};

/** The joint between two bones, in the upright plane they lie in; `back`: it points behind the way from root to end (an elbow), or before it (a knee). */
function between(root: THREE.Vector3, end: THREE.Vector3, a: number, b: number, back: boolean): THREE.Vector3 {
  const dz = end.z - root.z, dy = end.y - root.y, d = Math.max(1e-6, Math.hypot(dz, dy)); if (d > (a + b) * 0.995) { const k = d / ((a + b) * 0.995); a *= k; b *= k; } else if (d < Math.abs(a - b) * 1.02) { const k = (Math.abs(a - b) * 1.02) / d; void k; }
  const along = Math.max(-a, Math.min(a, (a * a - b * b + d * d) / (2 * d))), out = Math.sqrt(Math.max(0, a * a - along * along)) * (back ? 1 : -1), uz = dz / d, uy = dy / d;
  return new THREE.Vector3(root.x + (end.x - root.x) * (along / d), root.y + uy * along - uz * out, root.z + uz * along + uy * out);
}

export function bonesOf(b: Build, pose: Pose, raise?: { leg: string; by: number }, bow = 0, moving?: Posture): Bones {
  const H = b.height, L = b.trunk.length * H, D = b.trunk.deep * H, W = b.trunk.wide * H, P = moving ?? POSTURES[pose], paws = b.legs.feet === 'paws' || b.legs.feet === 'claws', padded = b.legs.feet === 'pads', thick = b.legs.thick * H;
  const low = Math.max(H * 0.16, H - 0.98 * D), top = H * (1 + b.trunk.rump);
  // As it stands: measured on dogs, cats, cattle, horses and elephants alike, for their own depth of chest.
  const wrist = low * (paws ? 0.34 : padded ? 0.44 : 0.5), hock = low * (paws ? 0.52 : padded ? 0.42 : 0.63), ball = Math.min(low * 0.2, thick * (paws ? 0.5 : padded ? 0.7 : 1.25));
  const S0 = { z: 0.385 * L, y: H - 0.62 * D }, E0 = { z: 0.25 * L, y: low }, W0 = { z: 0.275 * L, y: wrist }, F0 = { z: 0.29 * L, y: 0 }, P0 = { z: -0.33 * L, y: top - 0.36 * D }, K0 = { z: -0.2 * L, y: low + 0.02 * H }, T0 = { z: (paws ? -0.455 : padded ? -0.36 : -0.44) * L, y: hock }, G0 = { z: (paws ? -0.42 : padded ? -0.35 : -0.42) * L, y: 0 };
  const far = (p: { z: number; y: number }, q: { z: number; y: number }) => Math.hypot(p.z - q.z, p.y - q.y), arm = far(S0, E0), fore = far(E0, W0), palm = far(W0, F0), thigh = far(P0, K0), shin = far(K0, T0), sole = far(T0, G0), reach = Math.hypot(S0.z - P0.z, S0.y - P0.y);
  // Where the hips are, and how far the trunk is tilted about them.
  let hipY = P0.y * (P.hip ?? 1), pitch = deg((P.pitch ?? 0) + b.trunk.pitch); const a0 = S0.z - P0.z, b0 = S0.y - P0.y, tilt = Math.atan2(b0, a0);
  if (pose === 'sit') { hipY = 0.4 * D; pitch = Math.asin(Math.max(-0.95, Math.min(0.95, (S0.y * 0.99 - hipY) / reach))) - tilt; }
  if (pose === 'lie') { hipY = 0.4 * D; pitch = Math.asin(Math.max(-0.95, Math.min(0.95, (0.42 * D - hipY) / reach))) - tilt; }
  const hip = new THREE.Vector3(0, hipY, P0.z), ahead = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch)), up = new THREE.Vector3(0, Math.cos(pitch), -Math.sin(pitch)), round = (P.round ?? 0) * H;
  const trunk = (z: number, y: number, x = 0): THREE.Vector3 => { const t = Math.max(0, Math.min(1, (z - P0.z) / a0)); return hip.clone().addScaledVector(ahead, z - P0.z).addScaledVector(up, y - P0.y + round * Math.sin(Math.PI * t)).setX(x); };
  const spreadF = 0.34 * W, spreadH = 0.34 * W, legs: Leg[] = [];
  const lifted = b.legs.fore < 0.75 || b.trunk.pitch > 24, pairs: { front: boolean; dz: number; turn: number }[] = []; for (let k = 0; k < b.legs.pairs; k++) pairs.push(b.legs.pairs === 1 || k === b.legs.pairs - 1 ? { front: false, dz: 0, turn: 0 } : { front: true, dz: k ? -(0.62 * L * k) / (b.legs.pairs - 1) : 0, turn: k % 2 });
  for (const { front, dz, turn } of pairs) for (const [i, side] of ([1, -1] as const).entries()) {
    const free = front && lifted && !dz, k = free ? Math.max(0.35, Math.min(1, b.legs.fore ** 0.7)) : 1, hands = free ? Math.min(1, b.legs.fore) : 1;
    const q = (front ? P.fore : P.hind)[turn ? 1 - i : i], root = front ? trunk(S0.z + dz, S0.y, side * 0.34 * W) : trunk(P0.z, P0.y, side * 0.24 * W), lift = raise && raise.leg === `${front ? 'fore' : 'hind'}-${side > 0 ? 'left' : 'right'}` ? raise.by * H : 0;
    const x = side * (front ? spreadF : spreadH), bone = front ? palm : sole, stand = front ? Math.atan2(W0.y - F0.y, W0.z - F0.z) : Math.atan2(T0.y - G0.y, T0.z - G0.z); let foot: THREE.Vector3, ankle: THREE.Vector3;
    if (free) {
      // Arms that hang before the chest, bent at the elbow, the palms down.
      const A = arm * hands, B = fore * hands, C = palm * hands, elbow = root.clone().add(new THREE.Vector3(side * 0.06 * W, -A * 0.86, -A * 0.42)), wrist2 = elbow.clone().add(new THREE.Vector3(-side * 0.02 * W, -B * 0.2 + (q.z ?? 0) * 0.1 * H, B * 0.97)), end = wrist2.clone().add(new THREE.Vector3(0, -C * 0.86, C * 0.5));
      legs.push({ side, fore: true, k, free, dz, root, bend: elbow, ankle: wrist2, foot: end, ball: wrist2.clone().lerp(end, 0.55) }); continue;
    }
    if (!front && (pose === 'sit' || pose === 'lie')) { // The whole foot is on the ground. Sitting, the knee stands up beside the belly, so the heel is ahead of the hip; lying, the thigh is flat along the flank.
      const heel = hip.z + (pose === 'sit' ? 0.2 : -0.02) * H; ankle = new THREE.Vector3(x * 1.4, Math.max(thick * 0.55, 0.05 * H), heel); foot = new THREE.Vector3(x * 1.5, 0, heel + bone * 0.97); }
    else if (front && pose === 'lie') { foot = new THREE.Vector3(x * 1.05, 0, root.z + (dz ? 0.1 * L : (fore + palm) * 0.9 - arm * 0.35)); ankle = new THREE.Vector3(x * 1.1, thick * 0.62, foot.z - bone * 0.98); }
    else {
      const from = P.free && front ? new THREE.Vector3(x * 0.8, root.y + (q.y ?? 0) * H, root.z + (q.z ?? 0) * H) : new THREE.Vector3(x, (q.y ?? 0) * H, (pose === 'sit' && front ? root.z - 0.1 * L : front ? trunk(S0.z + dz, S0.y).z + (F0.z - S0.z) : hip.z + (G0.z - P0.z)) + (q.z ?? 0) * H);
      foot = from; const lean = stand + deg(q.lean ?? 0) + (lift ? deg(front ? -58 : -30) : 0); if (lift) { foot.y += lift; foot.z += lift * 0.5; } ankle = new THREE.Vector3(x + (root.x - x) * 0.3, foot.y + Math.sin(lean) * bone, foot.z + Math.cos(lean) * bone);
    }
    const fold = !front && (pose === 'sit' || pose === 'lie') ? 0.84 : 1, bend = between(root, ankle, (front ? arm : thigh) * fold, (front ? fore : shin) * fold, front);   // knees that turn outwards are nearer than their bones are long if (front && pose === 'lie') bend.y = Math.max(bend.y, thick * 0.8);
    if (pose === 'sit' || pose === 'lie') { if (!front) bend.x = side * (0.42 * W + thick * 0.2); } else bend.x = side * (front ? 0.36 * W : 0.38 * W);
    if (b.legs.sprawl > 0) { const s = b.legs.sprawl; bend.x += side * s * 0.45 * H; ankle.x += side * s * 0.5 * H; foot.x += side * s * 0.55 * H; bend.y = Math.max(bend.y, root.y * (0.4 + 0.5 * s)); }
    const down = foot.clone().sub(ankle), n = down.length(); legs.push({ side, fore: front, k: 1, free: false, dz, root, bend, ankle, foot, ball: ankle.clone().addScaledVector(down, Math.max(0.3, 1 - ball / Math.max(n, 1e-6))) });
  }
  // The neck leaves the front of the chest and goes the way it is carried, whatever the trunk does.
  let rise = b.neck.rise + (P.neck ?? 0) + (pose === 'rear' ? 18 : 0); const N = b.neck.length * H, from = trunk(0.36 * L, H - 0.27 * D), inside = trunk(0.2 * L, H - 0.4 * D);
  if (pose === 'graze') { const need = (from.y - 0.16 * H) / Math.max(N, 1e-6); rise = -THREE.MathUtils.radToDeg(Math.asin(Math.min(0.94, need))); }
  // A head that is turned takes the neck with it, more the further along it.
  const about = (v: THREE.Vector3, f: number) => v.applyAxisAngle(new THREE.Vector3(0, 1, 0), deg(bow) * f), way = new THREE.Vector3(0, Math.sin(deg(rise)), Math.cos(deg(rise))), over = new THREE.Vector3(0, Math.cos(deg(rise)), -Math.sin(deg(rise))), sag = rise > 20 ? -0.07 : rise < -10 ? 0.06 : -0.03;
  const half = about(way.clone().multiplyScalar(N * 0.5).addScaledVector(over, N * sag), 0.45), neck = [inside, from, from.clone().add(half), from.clone().add(half).add(about(way.clone().multiplyScalar(N * 0.5).addScaledVector(over, -N * sag), 1))], end = about(way.clone(), 0.9);
  return { build: b, pose, legs, hip, pitch, trunk, ahead, up, neck, neckEnd: neck[3], neckWay: end, neckOver: about(over.clone(), 0.9), neckSide: about(new THREE.Vector3(1, 0, 0), 0.9) };
}
