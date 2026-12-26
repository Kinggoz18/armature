// The flesh on the bones of whatever goes on legs. A body is one line and not a barrel with parts stuck to it: the back runs from the withers over a loin that is a little arched
// down the croup to the tail, the breast is deepest between the elbows and the belly rises from there to the flank. Shoulder blade, upper arm and the muscle behind it lie flat on
// the ribs and stand out no further than they do; the thigh is broad from the side and flat from behind, and runs on over the calf into one tendon that ends at the heel. The shape
// is told by where the skin is, above and below and to the side, at nine places along the trunk: read off photographs of hounds, wolves and cattle seen straight from the side.
import * as THREE from 'three';
import type { Mass } from '../geo/form.ts';
import type { Bones, Leg, V3 } from './bones.ts';

const v3 = (p: THREE.Vector3): V3 => [p.x, p.y, p.z], mix = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t), smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** What a foot looks like and how the legs under a body are made go together: a hunter on paws, a grazer on hooves, a giant on pads. */
type Make = 'paws' | 'hooves' | 'pads';
export const makeOf = (b: Bones): Make => (b.build.legs.feet === 'pads' ? 'pads' : b.build.legs.feet === 'hooves' || b.build.legs.feet === 'cloven' ? 'hooves' : 'paws');

/** Nine places along the trunk, from the seat to the front of the breast, as shares of its length. */
const AT = [-0.43, -0.36, -0.27, -0.14, 0, 0.13, 0.25, 0.34, 0.42];
/** How far the back is under the height of the withers there, in depths of the chest. */
const TOP: Record<Make, number[]> = { paws: [0.2, 0.12, 0.062, 0.045, 0.066, 0.052, 0.012, 0.1, 0.27], hooves: [0.13, 0.062, 0.022, 0.032, 0.056, 0.045, 0.004, 0.09, 0.25], pads: [0.2, 0.09, 0.03, 0.005, 0, 0.02, 0.03, 0.1, 0.24] };
/** Half its breadth there, as a share of the chest's; the second number is what a full belly makes of it. */
const WIDE: Record<Make, [number, number][]> = {
  paws: [[0.34, 0.4], [0.54, 0.66], [0.68, 0.86], [0.74, 0.96], [0.92, 1], [1, 1], [0.92, 0.94], [0.76, 0.8], [0.44, 0.48]],
  hooves: [[0.4, 0.46], [0.68, 0.78], [0.84, 0.96], [0.84, 1], [0.97, 1.03], [1, 1], [0.9, 0.92], [0.74, 0.78], [0.44, 0.48]],
  pads: [[0.5, 0.56], [0.78, 0.84], [0.92, 0.98], [0.98, 1.04], [1, 1.04], [1, 1], [0.94, 0.96], [0.8, 0.84], [0.5, 0.54]],
};
/** Where the skin of the trunk is at each of the nine places: its height above and below, and half its breadth, in metres, of the animal as it stands. */
export function linesOf(b: Bones, H: number, D: number, W: number): { z: number; top: number; low: number; half: number }[] {
  const B = b.build, L = B.trunk.length * H, make = makeOf(b), wa = B.trunk.waist, full = smooth(0.74, 1.02, wa), rise = [1, 1, 0.94, 0.6, 0.25, 0.05, 0, 0, 0];
  const under = [0.2 + 0.24 * wa, 0.27 + 0.42 * wa, 0.98 * wa, 1.03 * wa, lerp(1.03 * wa, 0.94, 0.55), 0.95, 0.99, 0.84, 0.5];
  return AT.map((q, i) => { const top = H * (1 + B.trunk.rump * rise[i]) - TOP[make][i] * D; return { z: q * L, top, low: top - under[i] * D, half: 0.5 * W * lerp(...WIDE[make][i], full) }; });
}

function trunkOf(b: Bones, H: number, D: number, W: number): Mass[] {
  const B = b.build, L = B.trunk.length * H, T = (z: number, y: number, x = 0) => v3(b.trunk(z, y, x)), up = v3(b.up), turn = (z: number) => -THREE.MathUtils.radToDeg(b.pitch + b.bent(z).pitch), list: Mass[] = [], top = H * (1 + B.trunk.rump);
  // Upright on its hind legs with small arms it is a pear: all its weight in the hips, the breast narrow.
  const pear = B.trunk.pitch > 34 && B.legs.fore < 0.75 ? [1.2, 1.26, 1.24, 1.16, 1.04, 0.92, 0.82, 0.76, 0.74] : null, lines = linesOf(b, H, D, W);
  list.push({ path: lines.map(q => T(q.z, (q.top + q.low) / 2)), r: lines.map((q, i): [number, number] => [q.half * (pear?.[i] ?? 1), ((q.top - q.low) / 2) * (pear?.[i] ?? 1)]), up, blend: 0.1 * D });
  // Between the shoulder blades the back stands up a little, and the breastbone comes down between the forelegs.
  list.push({ path: [T(0.14 * L, H - 0.13 * D), T(0.24 * L, H - 0.085 * D), T(0.33 * L, H - 0.2 * D)], r: [[0.09 * W, 0.06 * D], [0.11 * W, 0.07 * D], [0.12 * W, 0.09 * D]], up, blend: 0.14 * D });
  list.push({ path: [T(0.17 * L, H - 0.86 * D), T(0.31 * L, H - 0.8 * D), T(0.42 * L, H - 0.6 * D)], r: [[0.17 * W, 0.13 * D], [0.2 * W, 0.15 * D], [0.16 * W, 0.13 * D]], up, blend: 0.16 * D });
  // Cattle, goats and sheep carry their hips on the outside: the points of the hips beside the loin, and those of the seat on both sides of the tail, with the rump all but level between them.
  if (makeOf(b) === 'hooves' && B.neck.thick < 0.44 && B.legs.thick > 0.069 && !b.haunch) for (const s of [1, -1]) list.push({ at: T(-0.24 * L, top - 0.12 * D, s * 0.32 * W), size: [0.08 * W, 0.06 * D, 0.055 * L], turn: [turn(-0.24 * L), 0, 0], blend: 0.1 * D }, { at: T(-0.45 * L, top - 0.18 * D, s * 0.13 * W), size: [0.08 * W, 0.1 * D, 0.045 * L], turn: [turn(-0.45 * L), 0, 0], blend: 0.1 * D });
  // A hump stands on the back, broad where it begins and rounded off above; one over the shoulders runs on into the neck.
  if (B.trunk.hump > 0) for (let k = 0; k < B.trunk.humps; k++) { const z = (B.trunk.humpAt + (B.trunk.humps > 1 ? 0.19 - 0.4 * k : 0)) * L, h = B.trunk.hump * 0.62 * D, y = H * (1 + 0.5 * B.trunk.rump * Math.max(0, -B.trunk.humpAt * 2)) - 0.06 * D, long = (B.trunk.humps > 1 ? 0.13 : B.trunk.humpAt > 0.15 ? 0.24 : 0.2) * L; list.push({ at: T(z, y), size: [0.34 * W, 0.62 * h + 0.06 * D, long * 1.15], turn: [turn(z), 0, 0], blend: 0.16 * D }, { at: T(z - 0.01 * L, y + 0.5 * h), size: [0.19 * W, 0.56 * h, long * 0.62], turn: [turn(z), 0, 0], blend: 0.14 * D }); }
  if (B.trunk.belly > 0) list.push({ at: T(-0.02 * L, H - D * (0.62 + 0.12 * B.trunk.belly)), size: [0.46 * W * (1 + 0.16 * B.trunk.belly), D * 0.42, 0.27 * L], turn: [turn(0), 0, 0], blend: 0.16 * D });
  return list;
}
/** The neck comes out of the whole front of the trunk, from the withers to the breast, and is thinnest just behind the head. */
function neckOf(b: Bones, D: number, W: number, H: number, end: number): Mass[] {
  const nr = (b.build.neck.thick * H) / 2, [n0, n1, n2, n3] = b.neck, k = b.level, up = v3(b.neckOver);
  return [{ path: [v3(n0), v3(n1), v3(n2), v3(n3)], r: [[0.32 * W, 0.36 * D], [Math.max(nr * 0.9, 0.28 * W), lerp(Math.max(nr * 1.1, 0.31 * D), Math.min(0.42 * D, Math.max(nr * 1.05, 0.35 * D)), k)], [(nr + end) * 0.42, (nr + end) * (0.5 + 0.03 * k)], [end * 0.84, end]], up, blend: 0.14 * D }];
}
export type FootOf = (l: Leg, t: number) => Mass[];
/** The legs of an elephant are columns from the belly down: no knob at the elbow or the knee, and hardly thinner under them. */
const pillared = (b: Bones): boolean => makeOf(b) === 'pads' && b.build.legs.thick > 0.09;
function foreleg(l: Leg, b: Bones, t: number, H: number, D: number, W: number, L: number, foot: FootOf): Mass[] {
  const s = l.side, S = l.root, E = l.bend, A = l.ankle, F = l.ball, full = l.free ? Math.max(0.45, l.k) : 1, make = makeOf(b), post = pillared(b), T = (z: number, y: number, x: number) => b.trunk(z * L + l.dz, H - y * D, s * x * W);
  // Behind the way of the forearm, square to it, in the plane it moves in.
  const d = A.clone().sub(E), q = new THREE.Vector3(0, d.z, -d.y).normalize(); if (q.z > 0 && d.y < 0) q.negate(); const heel = E.clone().addScaledVector(mix(S, E, 1).sub(S).normalize(), (post ? 0 : 0.35) * t).addScaledVector(q, (post ? 0.25 : 0.95) * t), arm: [number, number][] = post ? [[1.32 * t, 1.56 * t], [1.22 * t, 1.36 * t], [1.04 * t, 1.08 * t], [0.98 * t, 1.0 * t]] : make === 'pads' ? [[1.5 * t, 1.6 * t], [1.36 * t, 1.42 * t], [1.12 * t, 1.16 * t], [1.06 * t, 1.08 * t]] : make === 'hooves' ? [[1.3 * t, 1.7 * t], [1.2 * t, 1.6 * t], [0.78 * t, 0.94 * t], [0.72 * t, 0.8 * t]] : [[1.2 * t, 1.72 * t], [1.18 * t, 1.66 * t], [0.78 * t, 0.9 * t], [0.72 * t, 0.66 * t]];
  return [
    // The blade slopes from beside the withers forwards to the point of the shoulder; the upper arm comes back from there to the elbow, and the muscle behind them fills the corner.
    { path: [v3(T(0.215, 0.2, 0.2)), v3(T(0.305, 0.4, 0.3)), v3(mix(S, T(0.36, 0.56, 0.31), 0.35))], r: [[0.07 * W * full, 0.115 * D * full], [0.115 * W * full, 0.16 * D * full], [0.14 * W * full, 0.15 * D * full]], blend: 0.15 * D },
    { path: [v3(S), v3(mix(S, E, 0.5)), v3(E)], r: [[0.14 * W * full, 0.155 * D * full], [0.13 * W * full, 0.15 * D * full], arm[0]], blend: 0.12 * D * full },
    { path: [v3(T(0.16, 0.5, 0.36)), v3(mix(T(0.17, 0.72, 0.36), heel, 0.3)), v3(heel)], r: [[0.075 * W * full, 0.12 * D * full], post ? [0.075 * W, 0.1 * D] : [0.085 * W * full, 0.125 * D * full], [0.7 * t, 0.85 * t]], blend: 0.13 * D * full },
    // Below the elbow it is muscle for a third of the way, and from there bone and sinew.
    { path: [v3(E), v3(mix(E, A, 0.24)), v3(mix(E, A, 0.64)), v3(A)], r: arm, blend: 0.8 * t },
    { at: v3(A.clone().add(new THREE.Vector3(0, 0, 0.08 * t))), size: make === 'hooves' ? [0.8 * t, 1.0 * t, 0.86 * t] : make === 'pads' ? [1.0 * t, 1.0 * t, 1.0 * t] : [0.8 * t, 0.85 * t, 0.7 * t], blend: 0.4 * t },
    { path: [v3(A), v3(mix(A, F, 0.5)), v3(F)], r: post ? [0.98 * t, 0.96 * t, 1.16 * t] : make === 'pads' ? [1.04 * t, 1.02 * t, 1.12 * t] : make === 'hooves' ? [[0.62 * t, 0.7 * t], [0.44 * t, 0.54 * t], [0.6 * t, 0.68 * t]] : [[0.74 * t, 0.66 * t], [0.74 * t, 0.62 * t], [0.9 * t, 0.74 * t]], blend: 0.4 * t },
    ...foot(l, t),
  ];
}
function hindleg(l: Leg, b: Bones, t: number, H: number, D: number, W: number, L: number, foot: FootOf): Mass[] {
  const s = l.side, R = l.root, K = l.bend, A = l.ankle, F = l.ball, make = makeOf(b), post = pillared(b), top = H * (1 + b.build.trunk.rump), T = (z: number, y: number, x: number) => b.trunk(z * L, top - y * D, s * x * W), /* what bounds away has its strength in its thighs */ ham = 1 + Math.max(0.2 * (b.build.hunch ?? 0), b.build.trunk.pitch > 34 && b.build.legs.fore < 0.75 ? 0.42 : 0), back = b.ahead.clone().negate();
  const behind = (a: THREE.Vector3, c: THREE.Vector3): THREE.Vector3 => { const d = c.clone().sub(a), q = new THREE.Vector3(0, d.z, -d.y); if (q.lengthSq() < 1e-12) return new THREE.Vector3(0, 0, -1); return q.normalize(); };
  // Behind the shin is where the thigh comes from, and behind the thigh is away from the shin.
  const qs = behind(K, A), qt = behind(R, K); if (qs.dot(R.clone().sub(K)) < 0 === qs.dot(F.clone().sub(A)) > 0 && qs.z > 0) qs.negate(); if (qt.dot(A.clone().sub(K)) < 0) qt.negate(); const sole = A.clone().sub(F).normalize(), heel = A.clone().addScaledVector(sole, 0.72 * t).addScaledVector(qs, 0.82 * t);
  const shin: (number | [number, number])[] = post ? [[1.36 * t, 1.78 * t], [1.26 * t, 1.5 * t], [1.08 * t, 1.16 * t], 1.02 * t] : make === 'pads' ? [1.5 * t, 1.36 * t, 1.12 * t, 1.05 * t] : make === 'hooves' ? [[1.4 * t, 1.85 * t], [1.2 * t, 1.75 * t], [0.7 * t, 0.94 * t], [0.64 * t, 0.9 * t]] : [[1.3 * t, 1.85 * t], [1.14 * t, 1.8 * t], [0.66 * t, 0.9 * t], [0.58 * t, 0.68 * t]];
  const lower: Mass[] = [
    { path: [v3(K), v3(mix(K, A, 0.26).addScaledVector(qs, 0.5 * t)), v3(mix(K, A, 0.64).addScaledVector(qs, 0.08 * t)), v3(A)], r: shin, blend: 0.8 * t },
    ...(make === 'pads' ? [] : [{ path: [v3(mix(K, A, 0.36).addScaledVector(qs, 1.25 * t)), v3(mix(K, A, 0.7).addScaledVector(qs, 1.1 * t)), v3(heel)], r: [[0.4 * t, 0.46 * t], [0.3 * t, 0.34 * t], [0.36 * t, 0.4 * t]], blend: 0.5 * t } as Mass, { path: [v3(heel), v3(A.clone().addScaledVector(qs, 0.3 * t).addScaledVector(sole, -0.5 * t))], r: [[0.34 * t, 0.36 * t], [0.5 * t, 0.46 * t]], blend: 0.4 * t } as Mass, { at: v3(A), size: [0.66 * t, 0.74 * t, 0.7 * t] as V3, blend: 0.35 * t }]),
    { path: [v3(A), v3(mix(A, F, 0.5)), v3(F)], r: post ? [1.02 * t, 0.98 * t, 1.18 * t] : make === 'pads' ? [1.05 * t, 1.04 * t, 1.12 * t] : make === 'hooves' ? [[0.62 * t, 0.84 * t], [0.46 * t, 0.62 * t], [0.6 * t, 0.68 * t]] : [[0.6 * t, 0.72 * t], [0.58 * t, 0.62 * t], [0.84 * t, 0.72 * t]], blend: 0.4 * t },
    ...foot(l, t),
  ];
  if (b.haunch) return [
    { path: [v3(mix(R, K, 0.16).addScaledVector(b.up, 0.03 * D)), v3(mix(R, K, 0.45)), v3(K)], r: [[0.2 * W * ham, 0.28 * D * ham], [0.22 * W * ham, 0.3 * D * ham], [1.5 * t * ham, 2.1 * t * ham]], blend: 0.18 * D },
    { path: [v3(mix(R, K, 0.3).add(new THREE.Vector3(s * 0.03 * W, -0.12 * D, 0))), v3(mix(R, K, 0.75).add(new THREE.Vector3(s * 0.05 * W, -0.1 * D, 0)))], r: [[0.17 * W * ham ** 2, 0.3 * D * ham], [0.16 * W * ham ** 2, 0.2 * D * ham]], blend: 0.1 * D }, { at: v3(new THREE.Vector3(0, Math.max(0.3 * D, R.y * 0.86), R.z - 0.03 * L)), size: [0.36 * W, 0.27 * D, 0.11 * L], blend: 0.16 * D },
    { at: v3(K.clone().add(new THREE.Vector3(0, 0.2 * t, 0.3 * t))), size: [1.15 * t, 1.5 * t, 1.2 * t], blend: 0.8 * t }, ...lower,
  ];
  void back; const beef = make === 'pads' ? 1.1 : 1;
  return [
    // From the hip bone down to the knee, broad from the side and flat from behind; and what comes down behind it from the seat, and goes over into the calf.
    { path: [v3(T(-0.35, 0.36, 0.19)), v3(mix(R, K, 0.34).addScaledVector(qt, 0.04 * D)), v3(mix(R, K, 0.72).addScaledVector(qt, 0.05 * D)), v3(K)], r: [[0.12 * W * ham * beef, 0.16 * D * ham], [0.15 * W * ham * beef, 0.25 * D * ham], post ? [0.14 * W, 0.21 * D] : [0.13 * W * ham * beef, 0.21 * D * ham], post ? [1.4 * t, 1.85 * t] : [1.36 * t * ham, 1.95 * t * ham]], blend: 0.2 * D },
    { path: [v3(T(-0.43, 0.4, 0.15)), v3(mix(R, K, 0.46).addScaledVector(qt, (post ? 0.16 : 0.24) * D)), v3(mix(R, K, 0.82).addScaledVector(qt, (post ? 0.1 : 0.26) * D)), v3(mix(K, A, 0.34).addScaledVector(qs, (post ? 0.3 : 1.1) * t))], r: [[0.1 * W * beef, 0.13 * D], [0.125 * W * ham * beef, 0.15 * D * ham], [0.1 * W * ham * beef, 0.115 * D * ham], [0.6 * t, 0.8 * t]], blend: 0.17 * D },
    ...(post ? [] : [{ at: v3(K.clone().addScaledVector(qt, -0.35 * t)), size: [1.05 * t, 1.3 * t, 1.1 * t] as V3, blend: 1.0 * t }]),
    ...lower,
  ];
}
/** All of it: the trunk with the neck, and the legs that carry it. `end`: half the depth of the neck where the head is set on. */
export function fleshOn(b: Bones, H: number, D: number, W: number, end: number, foot: FootOf): Mass[] {
  const t = (b.build.legs.thick * H) / 2, L = b.build.trunk.length * H, beef = makeOf(b) === 'pads' ? 1.12 : 1;
  return [...trunkOf(b, H, D, W), ...neckOf(b, D, W, H, end), ...b.legs.flatMap(l => (l.fore ? foreleg(l, b, t * beef * l.k, H, D, W, L, foot) : hindleg(l, b, t * beef * (l.hook ? l.k : 1), H, D, W, L, foot)))];
}
