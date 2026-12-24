// How a bird holds itself: an egg for a body, set at an angle; a neck of a given length that has to get from the one to the head in the
// curve it is carried in; legs that bend at the ankle (the joint that looks like a knee turned round) and end under the weight; a tail
// that carries the line of the back on. All measures are shares of the body, from the breast to the root of the tail, which is 1 long here
// and lies about the origin; the whole is sized and set down afterwards. It faces +Z, its left is +X. No kind of bird is known.
import * as THREE from 'three';
import { clamp, curve, deg, lerp, smooth } from './words.ts';

export const POSES = ['perched', 'standing', 'one-leg', 'walking', 'running', 'wading', 'sitting', 'swimming', 'gliding', 'flapping', 'hovering', 'diving', 'landing', 'pecking', 'calling', 'sleeping', 'clinging', 'hammering'] as const;
export type Pose = (typeof POSES)[number];
/** What a pose is also called. */
export const POSE_LIKE: Record<string, Pose> = { flying: 'flapping', flight: 'flapping', fly: 'flapping', soaring: 'gliding', soar: 'gliding', floating: 'swimming', paddling: 'swimming', resting: 'sitting', crouch: 'perched', crouching: 'perched', crouched: 'perched', roosting: 'sleeping', asleep: 'sleeping', nesting: 'sitting', brooding: 'sitting', singing: 'calling', crowing: 'calling', screaming: 'calling', feeding: 'pecking', eating: 'pecking', drinking: 'pecking', foraging: 'pecking', run: 'running', chasing: 'running', chase: 'running', charging: 'running', charge: 'running', attacking: 'running', attack: 'running', rushing: 'running', pursuing: 'running', fleeing: 'running', flee: 'running', sprinting: 'running', sprint: 'running', dashing: 'running', racing: 'running', hissing: 'standing', hiss: 'standing', threatening: 'standing', threaten: 'standing', menacing: 'standing', walk: 'walking', strutting: 'walking', waddling: 'walking', stand: 'standing', swim: 'swimming', sleep: 'sleeping', sit: 'sitting', perch: 'perched', call: 'calling', sing: 'calling', crow: 'calling', peck: 'pecking', eat: 'pecking', drink: 'pecking', feed: 'pecking', glide: 'gliding', hover: 'hovering', dive: 'diving', land: 'landing', wade: 'wading', striding: 'walking', stooping: 'diving', plunging: 'diving', alighting: 'landing', 'taking-off': 'landing', 'take-off': 'landing', 'on-one-leg': 'one-leg', 'one-legged': 'one-leg', 'standing-on-one-leg': 'one-leg', gripping: 'perched', climbing: 'clinging', creeping: 'clinging', drumming: 'hammering', alert: 'standing', idle: 'standing' };
export const HOLDS = ['s', 'up', 'forward', 'tucked', 'down'] as const;
export type Hold = (typeof HOLDS)[number];
export type Aloft = 'gliding' | 'flapping' | 'hovering' | 'diving' | 'landing';
export const ALOFT: readonly Pose[] = ['gliding', 'flapping', 'hovering', 'diving', 'landing'];

export interface Shape {
  body: { deep: number; wide: number; full: number }; upright: number;
  neck: { length: number; thick: number; hold: Hold; /** No feathers on it: it is as thin where it leaves the body. */ bare?: boolean };
  head: { size: number; wide: number; deep: number; flat: number; turn: number; nod: number; tilt: number };
  bill: number; legs: { length: number; thick: number }; tail: { hold: number };
}
/** One leg from the body down: where it leaves the belly, the ankle, the foot on what is under it. */
export interface Leg { side: 1 | -1; hip: THREE.Vector3; knee: THREE.Vector3; ankle: THREE.Vector3; foot: THREE.Vector3; /** Which way the middle toe points, and what is up there. */ ahead: THREE.Vector3; up: THREE.Vector3; mode: 'flat' | 'grip' | 'lifted' | 'limp' | 'open' | 'fist'; /** How high the ground is under a foot that is lifted off it. */ floor?: number }
export interface Stance {
  shape: Shape; pose: Pose; /** The way towards the head, up out of the back, and to its left. */ A: THREE.Vector3; U: THREE.Vector3; X: THREE.Vector3; C: THREE.Vector3;
  /** Height of the back's line and depth of the belly's over and under the axis, and half the width, at t: 0 the root of the tail, 1 the front of the breast. */
  top(t: number): number; bottom(t: number): number; half(t: number): number;
  trunk(t: number, y?: number, x?: number): THREE.Vector3;
  /** The neck from the body to the skull, and how thick it is along it. */
  neck: THREE.Vector3[]; thick(q: number): number;
  /** What the neck is strung between: where it leaves the body and which way, where it comes into the skull and which way, and how long it is. */
  line: { base: THREE.Vector3; out: THREE.Vector3; end: THREE.Vector3; into: THREE.Vector3; whole: number };
  head: THREE.Matrix4; face: THREE.Quaternion; middle: THREE.Vector3; legs: Leg[]; tailRoot: THREE.Vector3; tailWay: THREE.Vector3; tailUp: THREE.Vector3;
  /** Where the ground, the perch or the water is. */
  floor: number;
}
interface Posture { upright: number; hold?: Hold; nod: number; legs: 'stand' | 'grip' | 'stride' | 'none' | 'tuck' | 'trail' | 'reach'; /** Degrees the leg under the ankle leans back and the one over it leans forward. */ lean?: [number, number]; tail: number }
const POSTURES: Record<Pose, Posture> = {
  perched: { upright: 44, nod: -4, legs: 'grip', lean: [34, 40], tail: 4 }, standing: { upright: 20, nod: -4, legs: 'stand', lean: [7, 12], tail: 4 }, 'one-leg': { upright: 20, nod: -4, legs: 'stand', lean: [2, 8], tail: 4 }, walking: { upright: 14, nod: -4, legs: 'stride', lean: [7, 14], tail: 4 }, /* its weight on the foot before it, the other thrown up behind */ running: { upright: 8, hold: 'forward', nod: -2, legs: 'stride', lean: [20, 24], tail: 6 }, wading: { upright: 24, nod: -8, legs: 'stride', lean: [6, 12], tail: -4 },
  sitting: { upright: 8, nod: -2, legs: 'none', tail: 6 }, swimming: { upright: 5, nod: -3, legs: 'none', tail: 12 }, gliding: { upright: 2, hold: 'forward', nod: -4, legs: 'tuck', tail: 0 }, flapping: { upright: 10, hold: 'forward', nod: -6, legs: 'tuck', tail: -4 },
  hovering: { upright: 48, nod: -2, legs: 'tuck', tail: -22 }, diving: { upright: -58, hold: 'forward', nod: -4, legs: 'tuck', tail: 0 }, landing: { upright: 58, nod: -20, legs: 'reach', tail: -34 }, pecking: { upright: -6, hold: 'down', nod: -66, legs: 'stand', lean: [12, 22], tail: 8 }, calling: { upright: 34, nod: 20, legs: 'stand', lean: [8, 14], tail: 0 }, sleeping: { upright: 24, hold: 'tucked', nod: -10, legs: 'stand', lean: [46, 54], tail: 0 },
  // On bark as on a floor (clinging in rules/calls.ts turns it up): the legs drawn in, the body close along it, the tail pressed to it; and one that strikes has the tip of its bill there.
  clinging: { upright: 11, nod: 12, legs: 'stand', lean: [60, 64], tail: -16 }, hammering: { upright: 13, hold: 'down', nod: -64, legs: 'stand', lean: [58, 62], tail: -18 },
};
export const postureOf = (p: Pose): Posture => POSTURES[p];

const bez = (p: THREE.Vector3[], t: number) => { const u = 1 - t; return new THREE.Vector3().addScaledVector(p[0], u * u * u).addScaledVector(p[1], 3 * u * u * t).addScaledVector(p[2], 3 * u * t * t).addScaledVector(p[3], t * t * t); };
/** A curve of a given length between two places, that leaves the one and comes into the other in given ways. */
export function strung(a: THREE.Vector3, out: THREE.Vector3, b: THREE.Vector3, into: THREE.Vector3, length: number, n = 24): THREE.Vector3[] {
  const make = (k: number) => { const h = [a, a.clone().addScaledVector(out, k), b.clone().addScaledVector(into, -k), b]; return Array.from({ length: n + 1 }, (_, i) => bez(h, i / n)); }, long = (p: THREE.Vector3[]) => p.reduce((s, q, i) => s + (i ? q.distanceTo(p[i - 1]) : 0), 0);
  // Where it has nowhere to bend to, it stays a little shorter than asked rather than running back on itself.
  const gap = a.distanceTo(b), to = b.clone().sub(a).normalize(), push = Math.max(0, out.dot(to)) + Math.max(0, into.dot(to)); let lo = gap * 0.12, hi = Math.min(Math.max(length * 2.2, gap), (1.25 * gap) / Math.max(push, 0.2)); if (long(make(lo)) >= length) return make(gap * 0.33); for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (long(make(m)) < length) lo = m; else hi = m; } return make(lo);
}

/** What is under a place: where a foot comes down there, and the way out of it. */
export type Stand = (x: number, z: number) => { p: THREE.Vector3; n: THREE.Vector3 } | null;
/** `on`: what the feet are on; `stand`: where exactly, when it is not level ground. */
export function stanceOf(s: Shape, pose: Pose, on: 'ground' | 'perch' | 'water' | 'air', o: { reach?: number; stand?: Stand | null; /** Which way a perch runs. */ along?: THREE.Vector3 | null; /** How high what it stands on is at a place, or nothing there. */ top?: ((x: number, z: number) => number | null) | null; /** How long the tail is. */ tail?: number } = {}): Stance {
  const P = POSTURES[pose], up = deg(s.upright), D = s.body.deep, W = s.body.wide, A = new THREE.Vector3(0, Math.sin(up), Math.cos(up)), U = new THREE.Vector3(0, Math.cos(up), -Math.sin(up)), X = new THREE.Vector3(1, 0, 0), C = new THREE.Vector3();
  const warp = (t: number) => (t < s.body.full ? (t / s.body.full) * 0.62 : 0.62 + ((t - s.body.full) / (1 - s.body.full)) * 0.38), topC = curve([[0, 0.1], [0.1, 0.2], [0.25, 0.32], [0.45, 0.42], [0.62, 0.46], [0.8, 0.43], [0.92, 0.33], [1, 0.12]]), sit = smooth(38, 76, s.upright), botC = curve([[0, 0.1 + 0.08 * sit], [0.1, 0.22 + 0.15 * sit], [0.25, 0.4 + 0.09 * sit], [0.45, 0.53 + 0.01 * sit], [0.62, 0.54], [0.8, 0.45], [0.92, 0.31], [1, 0.12]]), halfC = curve([[0, 0.13], [0.1, 0.24], [0.25, 0.38], [0.45, 0.48], [0.62, 0.5], [0.8, 0.46], [0.92, 0.34], [1, 0.14]]);
  const top = (t: number) => topC(warp(clamp(t))) * D, bottom = (t: number) => botC(warp(clamp(t))) * D, half = (t: number) => halfC(warp(clamp(t))) * W;
  const trunk = (t: number, y = 0, x = 0) => new THREE.Vector3(x, 0, 0).add(C).addScaledVector(A, t - 0.5).addScaledVector(U, y);

  // Legs first: they say how high the body is over the ground, the perch or the water.
  const L = s.legs.length, shin = 0.56 * L, shank = 0.44 * L, lean = P.lean ?? [8, 14], low = (() => { let y = Infinity; for (let t = 0; t < 0.8; t += 0.04) y = Math.min(y, trunk(t, -bottom(t)).y); return y; })(), la = [lerp(lean[0], 52, clamp(on === 'perch' && pose !== 'perched' ? 0.45 : 0)), lerp(lean[1], 56, clamp(on === 'perch' && pose !== 'perched' ? 0.45 : 0))].map(deg);
  const floor = 0, legs: Leg[] = [], gait = P.legs, foot = new THREE.Vector3(0, 0, 0);
  const hipAt = (side: number) => trunk(0.46, -0.26 * D, side * 0.3 * W);
  if (on === 'ground' || on === 'perch' || (on === 'air' && gait === 'grip')) {
    const tall = shin * Math.cos(la[0]) + shank * Math.cos(la[1]), sits = gait === 'none'; C.y = -low + (sits ? -0.13 * D : tall); foot.z = trunk(0.52).z - (s.upright > 55 ? 0.02 : 0);
    const run = o.along && on === 'perch' ? o.along.clone().setY(0).normalize() : null, toe = new THREE.Vector3(0, 0, 1); if (run) { if (run.x < 0) run.negate(); toe.lerp(new THREE.Vector3(-run.z, 0, run.x), 0.8).normalize(); }
    if (!sits) for (const side of [1, -1] as const) {
      const runs = pose === 'running', step = gait === 'stride' ? (runs ? (side > 0 ? 0.42 : -0.5) : side > 0 ? 0.3 : -0.32) * L : 0, apart = (0.19 + 0.05 * clamp(L)) * W * (on === 'perch' ? 0.9 : 1) * (pose === 'one-leg' ? 0.3 : 1), at = run ? run.clone().multiplyScalar(side * apart).add(new THREE.Vector3(0, 0, foot.z)) : new THREE.Vector3(side * apart, 0, foot.z + step), hip = hipAt(side), back = gait === 'stride' ? (runs ? (side > 0 ? la[0] + 0.12 : -0.8) : side > 0 ? la[0] - 0.2 : la[0] + 0.42) : la[0]; let mode: Leg['mode'] = on === 'perch' ? 'grip' : 'flat';
      if (pose === 'one-leg' && side < 0) {
        // Drawn up: the heel behind and low, the shank folded forward again to where the toes hang before the belly.
        const x = side * 0.13 * W, h = hip.clone().setX(x), ankle = h.clone().add(new THREE.Vector3(0, -0.74, -0.67).multiplyScalar(shank * 1.05)), way = trunk(0.8, -bottom(0.8) - 0.1, x).sub(ankle).normalize(), f = ankle.clone().addScaledVector(way, shin), over = new THREE.Vector3(0, way.z, -way.y).normalize();
        legs.push({ side, hip: h, knee: h.clone().lerp(ankle, 0.35), ankle, foot: f, ahead: way.clone().addScaledVector(over, -0.7).normalize(), up: over, mode: 'fist' }); continue;
      }
      const h = o.stand?.(at.x, at.z), n = new THREE.Vector3(0, 1, 0); if (h) { at.copy(h.p); n.copy(h.n).lerp(n, 0.35).normalize(); } const floor = at.y; if (gait === 'stride' && side < 0) { at.y += pose === 'wading' ? 0.03 : runs ? Math.max(0.4 * L, 0.06) : Math.max(0.12 * L, 0.05); n.set(0, 1, 0); mode = 'lifted'; } const ankle = at.clone().add(new THREE.Vector3(side * 0.012, Math.cos(back) * shin, -Math.sin(back) * shin)), knee = ankle.clone().add(new THREE.Vector3(0, Math.cos(la[1]) * shank, Math.sin(la[1]) * shank)).lerp(hip, 0.35);
      const drop = mode === 'lifted' ? deg(runs ? 104 : 48) : 0; legs.push({ side, hip, knee, ankle, foot: at, ahead: run ? toe.clone() : new THREE.Vector3(side * 0.16, -Math.sin(drop), Math.cos(drop)).normalize(), up: mode === 'lifted' ? new THREE.Vector3(0, Math.cos(drop), Math.sin(drop)) : n, mode, ...(mode === 'lifted' ? { floor } : {}) });
    }
  } else if (on === 'water') { C.y = -low - 0.34 * D; }
  else {
    const long = L > 0.75, way = gait === 'reach' ? null : A.clone().negate();
    for (const side of [1, -1] as const) {
      const hip = hipAt(side), x = side * 0.17 * W;
      if (gait === 'reach') { const fwd = new THREE.Vector3(0, -0.4, 0.92), ankle = trunk(0.36, -bottom(0.36) * 0.96, x * 1.2).addScaledVector(new THREE.Vector3(0, -0.8, 0.6), shank * 0.8), f = ankle.clone().addScaledVector(fwd, shin).setX(x * 1.6 + side * 0.03); legs.push({ side, hip, knee: hip.clone().lerp(ankle, 0.5), ankle, foot: f, ahead: new THREE.Vector3(side * 0.16, 0.3, 0.94).normalize(), up: new THREE.Vector3(0, 0.95, -0.3), mode: 'open' }); }
      else if (long) { const ankle = trunk(0.2, -bottom(0.2) * 0.86, x).addScaledVector(way!, shank * 0.8), f = ankle.clone().addScaledVector(way!, shin).add(new THREE.Vector3(0, -0.02 * L, 0)); legs.push({ side, hip, knee: hip.clone().lerp(ankle, 0.5), ankle, foot: f, ahead: way!.clone(), up: U.clone().negate(), mode: 'limp' }); }
      else { const ankle = trunk(0.16, -bottom(0.16) * 0.98, x), f = trunk(0.16 + Math.min(0.3, shin), -bottom(0.36) * 1.0, x); legs.push({ side, hip, knee: hip.clone(), ankle, foot: f, ahead: A.clone(), up: U.clone().negate(), mode: 'fist' }); }
    }
  }

  // The head: where the neck can bring it, held the way it looks.
  const Hd = s.head.size, N = s.neck.length, base = trunk(0.85, 0.1 * D), hold = s.neck.hold, from = trunk(0.62, 0.02 * D), face = new THREE.Quaternion().setFromEuler(new THREE.Euler(-deg(s.head.nod), deg(s.head.turn), deg(s.head.tilt), 'YXZ')), long = smooth(0.35, 0.9, N), least = 0.05 + 0.14 * Hd; let whole = N + least;
  const nape = new THREE.Vector3(0, -0.17 * Hd, -0.24 * Hd), at = (rise: number, far: number) => base.clone().add(new THREE.Vector3(0, Math.sin(deg(rise)) * far, Math.cos(deg(rise)) * far)); let end: THREE.Vector3, out: THREE.Vector3, into: THREE.Vector3;
  const way = (rise: number, x = 0) => new THREE.Vector3(x, Math.sin(deg(rise)), Math.cos(deg(rise))).normalize(), looks = new THREE.Vector3(0, 0, 1).applyQuaternion(face), over = new THREE.Vector3(0, 1, 0).applyQuaternion(face);
  if (hold === 'down') {
    // Down to where the tip of the bill meets the ground, or as far as the neck goes.
    const tip = new THREE.Vector3(0, floor + 0.004, foot.z + (o.reach ?? 0.42 + 0.42 * N)), need = new THREE.Vector3(0, -0.03 * Hd, 0.46 * Hd + s.bill).applyQuaternion(face), middle = tip.sub(need); end = middle.clone().add(nape.clone().applyQuaternion(face)); const gap = end.clone().sub(base); if (gap.length() > whole * 0.985) end = base.clone().add(gap.setLength(whole * 0.985)); out = way(lerp(-14, 22, long)); into = looks.clone().addScaledVector(over, 0.5).normalize();
  } else if (pose === 'sleeping' || (hold === 'tucked' && Math.abs(s.head.turn) > 120)) { end = trunk(lerp(0.84, 0.7, long), top(0.74) + (0.02 + 0.1 * (1 - long)) * Hd, 0.1 * W * Math.sign(s.head.turn || 1)); out = way(66 + s.upright * 0.3); into = looks.clone().addScaledVector(over, 0.6).normalize(); whole = Math.min(whole, base.distanceTo(end) * 1.3 + 0.12 * Hd); }
  else if (hold === 'forward') { /* in the air it is the line of the body; on its feet, out before it, however upright it stands */ const r0 = s.upright * 0.92 + (pose === 'diving' ? 0 : 4), r = on === 'air' ? r0 : Math.min(r0, 22); end = at(r, whole * 0.99); out = way(r); into = way(r); }
  else {
    // Short necks go the way the body points and a little up; long ones rise in a line or in an S.
    const plain = clamp(s.upright * 0.55 + 38, 20, 86), tall = hold === 's' ? 84 : hold === 'tucked' ? 74 : 78, rise = lerp(plain, tall, smooth(0.12, 0.6, N)), far = whole * lerp(0.96, hold === 's' ? 0.74 : hold === 'tucked' ? 0.36 : 0.965, long); end = at(rise, far); out = way(lerp(rise, hold === 's' ? 24 : hold === 'tucked' ? 12 : 58, long)); into = way(lerp(rise, hold === 's' ? -26 : hold === 'tucked' ? 4 : 52, long)).lerp(looks.clone().addScaledVector(over, 0.9).normalize(), 0.4 * long + 0.2).normalize();
  }
  const middle = end.clone().sub(nape.clone().applyQuaternion(face)), neck = strung(base, out, end, into, whole), r1 = s.neck.thick / 2, r0 = Math.max(r1 * 1.15, lerp(0.42, 0.34, long) * Math.min(D, W * 1.1) * (s.neck.bare ? 0.6 : 1)), r2 = Math.min(r1, 0.44 * Hd * Math.min(s.head.wide, s.head.deep));
  const thick = (q: number) => { const k = smooth(0, lerp(0.95, 0.4, long), q); return lerp(lerp(r0, r1, k), r2, smooth(0.55, 1, q)); };
  // The tail carries the line of the back on, but not into what the bird stands on; its outer feathers slope down and reach lower than its middle.
  let hang = s.tail.hold, stuck = false; if (on === 'ground' || on === 'perch') for (let i = 0; i < 40; i++) { const a = deg(hang), w = A.clone().negate().multiplyScalar(Math.cos(a)).addScaledVector(U, Math.sin(a)), r = trunk(0.02, 0.05 * D); let hit = false; for (let q = 0.2; q <= 1.001 && !hit; q += 0.1) { const p = r.clone().addScaledVector(w, q * (o.tail ?? 0.7)), h = o.top ? o.top(p.x, p.z) : on === 'ground' ? 0 : null; hit = h !== null && p.y < h + 0.02 + 0.15 * q * (o.tail ?? 0.7) && p.y > h - 1.5; } if (!hit) break; if (hang > s.tail.hold + 24 && s.upright > 24 && P.legs !== 'none') { stuck = true; break; } hang += 3; }
  // Not even bent up does it clear that: the whole bird leans further forward.
  if (stuck) return stanceOf({ ...s, upright: s.upright - 4 }, pose, on, o);
  const tail = deg(hang), tailWay = A.clone().negate().multiplyScalar(Math.cos(tail)).addScaledVector(U, Math.sin(tail)), tailUp = U.clone().multiplyScalar(Math.cos(tail)).addScaledVector(A, Math.sin(tail));
  void from; return { shape: s, pose, A, U, X, C, top, bottom, half, trunk, neck, thick, line: { base, out, end, into, whole }, head: new THREE.Matrix4().compose(middle, face, new THREE.Vector3(1, 1, 1)), face, middle, legs, tailRoot: trunk(0.02, 0.05 * D), tailWay, tailUp, floor };
}
