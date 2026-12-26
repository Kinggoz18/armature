// The flesh on the bones: trunk, neck, arms and legs as solids that melt into one skin, each muscle where it lies and carried by its bone,
// so that a raised arm takes its shoulder along and a bent knee shows its cap. How much of it shows is a matter of muscle and fat.
import { add3, ball, back, by, clamp, lerp3, limb, mix, ridge, turned, both, type Solid, type V3 } from './field.ts';
import type { Arm, Bones, Joint, Leg } from './bones.ts';

const put = (j: Joint) => (x: number, y: number, z: number): V3 => add3(j.at, by(j.turn, [x, y, z]));
/** The broad forms of a trunk: hips to shoulders, the shoulders from joint to joint, the front of the chest, the seat and a belly. An arm that reaches across feels its way round them (bones.ts). */
export function core(b: Pick<Bones, 'size' | 'pelvis' | 'waist' | 'chest'>, right: V3, left: V3): Solid[] {
  const s = b.size, H = s.height, P = put(b.pelvis), W = put(b.waist), C = put(b.chest), w = s.woman * (1 - s.child), m = s.muscle * (1 - s.child), list: Solid[] = [], front = by(b.chest.turn, [0, 0, 1]), cw = s.chestW, cd = s.chestD, k = H, sy = s.shoulderUp - 0.17 * H * (s.shoulderUp / (0.283 * H));
  list.push(limb([P(0, 0.012 * k, -0.006 * k), P(0, 0.05 * k, -0.003 * k), W(0, 0.006 * k, 0), C(0, -0.036 * k, 0.003 * k), C(0, 0.022 * k, 0.004 * k), C(0, 0.066 * k, -0.004 * k), C(0, 0.1 * k, -0.014 * k)], [[s.hipW * 0.94, s.hipD * 0.86], [mix(s.hipW, s.waistW, 0.5), mix(s.hipD, s.waistD, 0.42)], [s.waistW, s.waistD], [mix(s.waistW, cw, 0.62), mix(s.waistD, cd, 0.7)], [cw, cd * 1.04], [cw * 0.93, cd * 0.97], [cw * 0.66, cd * 0.72]], { k: 0.02 * k, up: front }));
  // Shoulders: from one joint over the top of the ribs to the other, and the slope of the neck muscle down to each.
  list.push(limb([right, C(-0.05 * k, sy + 0.006 * k, -0.014 * k), C(0, sy + 0.004 * k, -0.014 * k), C(0.05 * k, sy + 0.006 * k, -0.014 * k), left], [0.0235 * k, 0.029 * k, 0.034 * k, 0.029 * k, 0.0235 * k].map(v => v * mix(1, 1.08, m)), { k: 0.03 * k }));
  // The front of the chest and the seat, each one broad soft form from side to side.
  list.push(ball(C(0, sy - mix(0.056, 0.078, w) * k, cd * mix(0.42, 0.5, w)), [mix(0.074, 0.071, w) * k, mix(0.046, 0.054, w) * k, mix(0.026 + 0.006 * m, 0.0345, w) * k * s.chest], { k: mix(0.036, 0.05, w) * k, turn: b.chest.turn }), ball(P(0, -0.018 * k, -s.hipD * 0.42), [s.hipW * 0.86, 0.052 * k, s.hipD * 0.66], { k: 0.03 * k, turn: b.pelvis.turn }));
  return list;
}
/** The belly, of whom has one. */
export function paunch(b: Pick<Bones, 'size' | 'waist'>): Solid[] { const s = b.size, k = s.height, W = put(b.waist), soft = 1 + 0.5 * Math.max(0, s.fat - 0.3); return s.belly > 0 ? [ball(W(0, -0.02 * k, s.waistD * 0.35 + s.belly * 0.45), [s.waistW * 0.86, 0.075 * k * soft * (1 + 1.6 * Math.max(0, s.belly / k - 0.035) / 0.035 * 0.12), s.waistD * 0.55 + s.belly * 0.75], { k: 0.04 * k, turn: b.waist.turn })] : []; }
/** Trunk and neck. What is under clothes is a smooth form with no detail: everybody wears at least the base layer, which is part of the skin itself. */
export function trunk(b: Bones): Solid[] {
  const s = b.size, H = s.height, W = put(b.waist), C = put(b.chest), N = put(b.neck), w = s.woman * (1 - s.child), c = s.child, lean = clamp(1 - 2.2 * s.fat, 0, 1), m = s.muscle * (1 - c), list: Solid[] = [], front = by(b.chest.turn, [0, 0, 1]), cw = s.chestW, cd = s.chestD, k = H, sy = s.shoulderUp - 0.17 * H * (s.shoulderUp / (0.283 * H));
  list.push(...core(b, b.arms[0].shoulder, b.arms[1].shoulder));
  for (const a of b.arms) {
    const q = a.side, up = (x: number, y: number, z: number) => add3(a.shoulder, by(a.upper, [x * q, y, z])), acr = add3(a.shoulder, by(b.chest.turn, [q * 0.004 * k, 0.019 * k, -0.002 * k]));
    list.push(limb([N(q * 0.012 * k, 0.044 * k, -0.019 * k), N(q * 0.024 * k, 0.012 * k, -0.02 * k), lerp3(N(q * 0.045 * k, -0.017 * k, -0.017 * k), acr, 0.42), acr], [0.0125, 0.014, 0.0115, 0.007].map(v => v * k * mix(0.8, 1.35, s.muscle) * mix(1, 0.86, w)), { k: 0.026 * k }));
    // What closes the armpit before and behind.
    list.push(limb([C(q * 0.045 * k, sy - 0.04 * k, cd * 0.62), lerp3(C(q * 0.082 * k, sy - 0.024 * k, 0.028 * k), up(-0.004 * k, -0.045 * k, 0.012 * k), 0.4)], [0.02 * k * mix(0.8, 1.15, m), 0.0125 * k * mix(0.8, 1.15, m)], { k: 0.03 * k }), limb([lerp3(C(q * 0.085 * k, sy - 0.03 * k, -0.026 * k), up(-0.008 * k, -0.05 * k, -0.012 * k), 0.4), C(q * cw * 0.86, sy - 0.085 * k, -0.02 * k), W(q * s.waistW * 0.82, 0.018 * k, -0.018 * k)], [0.0165, 0.018, 0.008].map(v => v * k * mix(0.75, 1.35, m)), { k: 0.028 * k }));
    list.push(ball(C(q * 0.043 * k, sy - 0.034 * k, -cd * 0.72), [0.034 * k, 0.046 * k, 0.018 * k], { k: 0.034 * k, turn: both(b.chest.turn, turned(-8, q * -14, q * 8)) }));
  }
  list.push(...paunch(b));
  // The neck, leaning forward as it does, into the skull.
  const nw = s.neckW, nd = s.neckD; list.push(limb([N(0, -0.03 * k, 0), N(0, 0.012 * k, 0.001 * k), lerp3(N(0, 0.05 * k, 0.003 * k), add3(b.head.at, by(b.head.turn, [0, -0.13 * s.head, 0.004 * k])), 0.5), add3(b.head.at, by(b.head.turn, [0, 0.03 * s.head, 0.002 * k]))], [[nw * 1.22, nd * 1.12], [nw * 1.02, nd * 1.0], [nw * 0.97, nd * 0.98], [nw * 0.98, nd * 1.0]], { k: mix(0.02, 0.014, w) * k, up: front }));
  // What lies under thin skin: the cords of the throat from behind the ear to the pit of the neck, the collar bones, the pit itself, the apple.
  const D = (x: number, y: number, z: number): V3 => add3(b.head.at, by(b.head.turn, [x * s.head, y * s.head, z * s.head])), shown = mix(0.35, 1, lean) * mix(1, 0.72, w) * mix(1, 0.4, c), near = list.slice(); for (const q of [1, -1]) {
    const r = 0.0058 * k, acr = add3(b.arms[q > 0 ? 1 : 0].shoulder, by(b.chest.turn, [q * 0.002 * k, 0.018 * k, 0.012 * k])); list.push(ridge(near, [D(q * 0.27, 0.0, -0.04), D(q * 0.25, -0.2, 0.06), lerp3(D(q * 0.17, -0.42, 0.14), N(q * 0.018 * k, 0.012 * k, nd), 0.6), C(q * 0.0095 * k, sy + 0.012 * k, cd * 0.7)], [r, r * 1.1, r * 0.95, r * 0.6], [0.0003 * k, 0.0011 * k * shown, 0.0017 * k * shown, 0.0016 * k * shown], 0.016 * k));
    list.push(ridge(near, [C(q * 0.011 * k, sy + 0.01 * k, cd * 0.8), C(q * 0.036 * k, sy + 0.016 * k, cd * 0.7), lerp3(C(q * 0.07 * k, sy + 0.026 * k, cd * 0.45), acr, 0.4), acr], [0.0042, 0.004, 0.0038, 0.004].map(v => v * k), [0.0019, 0.0021, 0.0019, 0.0008].map(v => v * k * shown), 0.0105 * k));
  }
  list.push(ridge(near, [C(0, sy + 0.024 * k, cd * 0.8), C(0, sy + 0.012 * k, cd)], [0.0065 * k, 0.005 * k], [-0.0032 * k * mix(0.6, 1, lean), -0.0012 * k], 0.012 * k));
  if (w < 0.6 && c < 0.4) list.push(ridge(near, [lerp3(N(0, 0.055 * k, nd), D(0, -0.36, 0.2), 0.45), lerp3(N(0, 0.034 * k, nd), D(0, -0.44, 0.2), 0.35)], [0.0062 * k, 0.0058 * k], [0.0028 * k, 0.0016 * k], 0.009 * k));
  return list;
}

export function armFlesh(a: Arm, b: Bones): Solid[] {
  const s = b.size, k = s.height, q = a.side, m = s.muscle * (1 - s.child), U = (x: number, t: number, z: number): V3 => add3(lerp3(a.shoulder, a.elbow, t), by(a.upper, [x * q, 0, z])), F = (x: number, t: number, z: number): V3 => add3(lerp3(a.elbow, a.wrist, t), by(a.fore, [x * q, 0, z])), r = s.rArm, e = s.rElbow, f = s.rFore, w = s.rWrist, big = mix(0.8, 1.25, m);
  return [
    ball(add3(a.shoulder, by(a.upper, [q * 0.003 * k, -0.02 * k, 0])), [r * 0.98 * mix(0.94, 1.16, m), 0.047 * k, r * 1.06 * mix(0.94, 1.12, m)], { k: 0.022 * k, turn: both(a.upper, turned(0, 0, q * 4)) }),
    limb([U(0, 0.04, 0), U(0, 0.34, 0.001 * k), U(0, 0.68, 0), U(0, 1, 0)], [[r * 0.95, r], [r * 0.9, r * 0.98], [r * 0.82, r * 0.86], [e * 1.08, e * 0.94]], { k: 0.016 * k, up: a.upper[2] }),
    limb([U(-0.001 * k, 0.2, r * 0.42), U(-0.001 * k, 0.55, r * 0.52), U(0, 0.93, e * 0.42)], [r * 0.48, r * 0.6 * big, r * 0.3], { k: 0.014 * k }),
    limb([U(0.004 * k, 0.16, -r * 0.4), U(0.003 * k, 0.45, -r * 0.55), U(0, 0.9, -e * 0.5)], [r * 0.5, r * 0.58 * big, r * 0.34], { k: 0.016 * k }),
    ball(add3(a.elbow, by(a.upper, [0, -0.002 * k, -e * 0.62])), [0.0085 * k, 0.012 * k, 0.0085 * k], { k: 0.012 * k }),
    limb([F(0, 0, 0), F(0.001 * k, 0.2, 0.001 * k), F(0, 0.52, 0), F(0, 0.86, 0), F(0, 1.02, 0)], [[e * 1.0, e * 1.02], [f * 1.04, f * 0.92], [f * 0.86, f * 0.75], [w * 1.12, w * 0.84], [w * 1.2, w * 0.8]], { k: 0.012 * k, up: a.hand[0] }),
    limb([U(0.008 * k, 0.88, 0.006 * k), F(0.006 * k, 0.16, f * 0.45), F(0, 0.52, f * 0.3)], [e * 0.45, f * 0.5 * big, f * 0.28], { k: 0.014 * k }),
    limb([F(-0.006 * k, 0.02, -f * 0.1), F(-0.006 * k, 0.2, -f * 0.36), F(0, 0.56, -f * 0.24)], [e * 0.5, f * 0.5 * big, f * 0.28], { k: 0.014 * k }),
    ball(add3(lerp3(a.elbow, a.wrist, 0.965), by(a.hand, [q * w * 0.62, 0, -w * 0.72])), [0.0046 * k, 0.0058 * k, 0.0046 * k], { k: 0.007 * k }),
  ];
}
export function legFlesh(l: Leg, b: Bones): Solid[] {
  const s = b.size, k = s.height, q = l.side, m = s.muscle * (1 - s.child), T = (x: number, t: number, z: number): V3 => add3(lerp3(l.hip, l.knee, t), by(l.thigh, [x * q, 0, z])), S = (x: number, t: number, z: number): V3 => add3(lerp3(l.knee, l.ankle, t), by(l.shin, [x * q, 0, z])), r = s.rThigh, n = s.rKnee, c = s.rCalf, a = s.rAnkle, big = mix(0.82, 1.2, m), bent = clamp(l.bend / 90, 0, 1.4);
  const seat = add3(add3(b.pelvis.at, by(b.pelvis.turn, [q * s.hipW * 0.4, -0.02 * k, -s.hipD * 0.45])), by(l.thigh, [0, -0.012 * k, -0.2 * r]));
  return [
    limb([T(0.003 * k, 0, 0), T(0.004 * k, 0.28, 0.002 * k), T(0.001 * k, 0.64, 0.001 * k), T(0, 0.9, 0), T(0, 1, -0.002 * k)], [[r * 0.96, r * 1.06], [r * 0.98, r * 1.03], [r * 0.8, r * 0.85], [n * 1.05, n * 1.06], [n * 0.98, n * 1.02]], { k: 0.022 * k, up: l.thigh[2] }),
    limb([T(-0.02 * k, 0.03, -0.004 * k), T(-0.013 * k, 0.24, -0.004 * k), T(-0.008 * k, 0.55, -0.004 * k)], [r * 0.62, r * 0.68, r * 0.42], { k: 0.026 * k }),
    limb([T(0.003 * k, 0.1, r * 0.42), T(0.003 * k, 0.45, r * 0.48), T(0, 0.86, n * 0.52)], [r * 0.5, r * 0.52 * big, r * 0.26], { k: 0.022 * k }),
    limb([seat, T(0.002 * k, 0.45, -r * 0.42), T(0.004 * k, 0.9, -n * 0.52)], [r * 0.62, r * 0.5 * big, r * 0.24], { k: 0.024 * k }),
    ball(T(-0.012 * k, 0.86, n * 0.42), [0.0125 * k * big, 0.027 * k, 0.0125 * k * big], { k: 0.012 * k, turn: l.thigh }), ball(T(0.014 * k, 0.76, n * 0.34), [0.0125 * k * big, 0.034 * k, 0.013 * k * big], { k: 0.014 * k, turn: l.thigh }),
    // The knee: its cap rides on the end of the thigh, and slides down over it as the leg bends.
    ball(add3(l.knee, add3(by(l.thigh, [0, (0.008 - 0.012 * bent) * k, n * 0.78]), by(l.shin, [0, 0, n * 0.12 * bent]))), [0.0135 * k, 0.0165 * k, 0.009 * k], { k: 0.012 * k, turn: both(l.thigh, turned(-l.bend * 0.42)) }),
    limb([S(0, 0, 0), S(0.001 * k, 0.2, -0.005 * k), S(0, 0.46, -0.004 * k), S(0, 0.78, -0.001 * k), S(0, 1, 0)], [[n * 0.98, n * 0.94], [c * 0.94, c * 0.98], [c * 0.82, c * 0.86], [a * 1.06, a * 1.2], [a * 1.06, a * 1.26]], { k: 0.016 * k, up: l.shin[2] }),
    limb([S(0.012 * k, 0.05, -n * 0.45), S(0.012 * k, 0.24, -c * 0.6), S(0.007 * k, 0.5, -c * 0.44)], [c * 0.36, c * 0.52 * big, c * 0.24], { k: 0.013 * k }), limb([S(-0.011 * k, 0.05, -n * 0.45), S(-0.012 * k, 0.27, -c * 0.6), S(-0.007 * k, 0.54, -c * 0.44)], [c * 0.38, c * 0.55 * big, c * 0.26], { k: 0.013 * k }),
    limb([S(-0.004 * k, 0.1, n * 0.66), S(-0.005 * k, 0.45, c * 0.62), S(-0.003 * k, 0.9, a * 0.7)], [0.0095 * k, 0.0085 * k, 0.007 * k], { k: 0.012 * k }),
    ball(S(-a * 0.92, 0.985, 0.002 * k), [0.0072 * k, 0.0095 * k, 0.0085 * k], { k: 0.007 * k }), ball(S(a * 0.95, 1.015, -0.002 * k), [0.007 * k, 0.0095 * k, 0.0085 * k], { k: 0.007 * k }),
    limb([S(0, 0.62, -c * 0.66), S(0, 0.86, -a * 1.22), add3(l.ankle, by(l.foot, [0, -0.012 * k, -0.026 * k]))], [0.0088 * k, 0.0062 * k, 0.0085 * k], { k: 0.009 * k }),
  ];
}
/** The point of the body's own frame that a place of the scene is at. */
export const inFrame = (j: Joint, p: V3): V3 => back(j.turn, [p[0] - j.at[0], p[1] - j.at[1], p[2] - j.at[2]]);
