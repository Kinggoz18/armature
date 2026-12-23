// How a garment is cut. Whatever is worn on the trunk, the arms and the legs is one shell of cloth that starts somewhere, ends somewhere, is
// so much wider than the body, and is open here and there; what it is called only says what of that is meant unless told otherwise.
import { add3, clamp, dot3, limb, mix, smooth, sub3, unit3, type Radius, type Solid, type V3 } from './field.ts';
import type { Bones } from './bones.ts';

/** Everything a cut is, in metres on the one who stands straight. */
export interface Cut {
  /** Where it begins and where the trunk of it ends. */ top: 'neck' | 'waist'; topAt: number; hem: number; /** How much higher it ends in front, over a lap. */ lap: number; /** And behind, where somebody sits on it. */ rear: number;
  /** Room between body and cloth; how far it follows the waist, 0 to 1; how much wider the hem is than what is above it. */ ease: number; waisted: number; flare: number; /** How much the hem is drawn in (a jumper's). */ drawn: number;
  sleeves: null | { to: number; ease: number; cuff: number; slack: number; /** Where it begins to narrow to the cuff, as a share of its length. */ from: number }; legs: null | { to: number; ease: number; knee: number; hem: number; slack: number };
  neck: { width: number; front: number; back: number; vee: number; /** How high it comes behind, above the shoulder joint, as a share of the height. */ nape: number }; /** How the front is open: down to a height, so wide at the top and at that height. */ open: null | { to: number; top: number; end: number }; /** Nothing of it behind (an apron): how far round the sides it comes, 0 to 1. */ frontOnly: number | null; /** A bib before and behind that two straps hold up, and nothing at the sides above the waist. */ bib?: boolean;
}
/** Half the way across a V at a height: nothing at its point, as wide as the neck hole where that meets the shoulders. */
export const veeAt = (n: Cut['neck'], sy: number, H: number, y: number): number => n.width * clamp((y - (sy - n.vee)) / (n.vee + 0.024 * H), -0.2, 1);
/** The trunk at a height above the hips, as half a width, half a depth and how far forward its middle is. */
export function trunkAt(b: Bones, y: number): [number, number, number] {
  const s = b.size, H = s.height, full = 0.018 * H * s.woman * (1 - s.child) * s.chest, K: [number, number, number, number][] = [[-0.09, s.hipW * 0.98, s.hipD * 0.98, -0.004 * H], [-0.02, s.hipW * 1.03, s.hipD * 1.06, -0.007 * H], [0.03, s.hipW * 0.97, s.hipD * 0.98, -0.003 * H], [0.06, mix(s.hipW, s.waistW, 0.5), mix(s.hipD, s.waistD, 0.5) + s.belly * 0.35, s.belly * 0.35], [0.1, s.waistW, s.waistD + s.belly * 0.5, s.belly * 0.5], [0.135, mix(s.waistW, s.chestW, 0.6), mix(s.waistD, s.chestD, 0.65) + s.belly * 0.25, s.belly * 0.25 + 0.002 * H], [0.19, s.chestW, s.chestD * 1.04 + full * 0.5, full * 0.5 + 0.004 * H], [0.212, s.chestW, s.chestD * 1.02 + full * 0.45, full * 0.45 + 0.001 * H], [0.238, s.chestW * 0.93, s.chestD * 0.97 + full * 0.2, full * 0.2 - 0.008 * H], [0.27, s.chestW * 0.66, s.chestD * 0.72, -0.02 * H], [0.3, s.chestW * 0.5, s.chestD * 0.5, -0.02 * H]], t = y / H / (s.shoulderUp / (0.283 * H)); if (t <= K[0][0]) return [K[0][1], K[0][2], K[0][3]];
  for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { /* one curve through all of them: level at each, it would go down in steps, and a dress would show a shelf at the hip */ const a = K[i - 1], c = K[i], p = K[Math.max(0, i - 2)], n = K[Math.min(K.length - 1, i + 1)], w = c[0] - a[0], f = clamp((t - a[0]) / w, 0, 1), f2 = f * f, f3 = f2 * f, at = (k: 1 | 2 | 3): number => { const m0 = i > 1 ? ((c[k] - p[k]) / (c[0] - p[0])) * w : c[k] - a[k], m1 = i < K.length - 1 ? ((n[k] - a[k]) / (n[0] - a[0])) * w : c[k] - a[k]; return (2 * f3 - 3 * f2 + 1) * a[k] + (f3 - 2 * f2 + f) * m0 + (3 * f2 - 2 * f3) * c[k] + (f3 - f2) * m1; }; return [at(1), at(2), at(3)]; } const e = K[K.length - 1]; return [e[1], e[2], e[3]];
}
/** The widest the body is from a height up: cloth hangs from there. */
const fallen = (b: Bones, y: number): [number, number, number] => { let [w, d, z] = trunkAt(b, y); const up = 0.2 * b.size.height; for (let q = y; q < up; q += 0.02 * b.size.height) { const t = trunkAt(b, q); w = Math.max(w, t[0]); if (t[1] + t[2] > d + z) { const f = t[1] + t[2], k = Math.max(d - z, t[1] - t[2]); d = (f + k) / 2; z = (f - k) / 2; } } return [w, d, z]; };

/** 0 trunk, 1 and 2 right and left sleeve, 3 and 4 right and left leg; 5 is the back of the trunk above the arms, where the stuff is another piece. */
export type Part = number;
/** A flared skirt is cut in as many panels as this, numbered from here on. */
const GORE = 10, GORES = 8;
export interface Shape {
  solids: Solid[]; cut: Cut; bones: Bones; /** Above nothing where there is no cloth, in metres from its edge. */ gone(x: number, y: number, z: number): number; part(x: number, y: number, z: number): Part; /** The piece of stuff a point is cut from. */ piece(x: number, y: number, z: number): Part;
  /** Where a point is on the picture of its part, in metres across and along. */ chart(p: Part, x: number, y: number, z: number): [number, number]; /** Once round, on that picture. */ round(p: Part): number; /** The way a part's threads run. */ axis(p: Part): V3;
  /** A place about a part: `v` a height (trunk, legs) or how far down the arm, `a` the angle round it, 0 in front (on the trunk and legs) or along the top (on an arm). And the way out there. */ about(p: Part, v: number, a: number): { p: V3; way: V3 };
}
export function shape(c: Cut, b: Bones): Shape {
  const s = b.size, H = s.height, hip = s.hip, solids: Solid[] = [], front: V3 = [0, 0, 1], e = c.ease, t0 = s.shoulderUp / (0.283 * H), low = c.legs ? hip - 0.03 * H : c.hem - 0.03, high = c.top === 'neck' ? hip + 0.268 * H * t0 : c.topAt + 0.03;
  const ringAt = (y: number): [number, number, number] => { const a = trunkAt(b, y - hip), f = fallen(b, y - hip), k = c.waisted, w = mix(f[0], a[0], k), d = mix(f[1], a[1], k), z = mix(f[2], a[2], k), t = c.flare > 0 ? smooth(hip + 0.1 * H, c.hem, y) ** 1.15 : 0, dr = c.drawn * smooth(c.hem + 0.075 * H, c.hem + 0.012 * H, y); return [w + e * (1 - dr) + c.flare * t, d + e * 0.9 * (1 - dr) + c.flare * t * 0.9, z]; };
  if (!c.legs || c.top !== 'waist') { const n = clamp(Math.round((high - low) / (0.05 * H)), 3, 16), path: V3[] = [], r: Radius[] = []; for (let i = 0; i <= n; i++) { const y = mix(low, high, i / n), [w, d, z] = ringAt(y); path.push([0, y, z]); r.push([w, d]); } solids.push(limb(path, r, { k: 0.012 * H, up: front })); }
  const R = b.arms, sy = R[0].shoulder[1], N = b.neck.at; if (c.top === 'neck') {
    const q = (x: number): V3 => [x * H, sy - 0.0015 * H, -0.017 * H]; solids.push(limb([R[0].shoulder, q(-0.05), q(0), q(0.05), R[1].shoulder], [0.0232 * H + e * 0.7, 0.0285 * H + e * 0.7, 0.0335 * H + e * 0.7, 0.0285 * H + e * 0.7, 0.0232 * H + e * 0.7], { k: 0.03 * H }));
    for (const g of [-1, 1]) { const a = R[g > 0 ? 1 : 0]; solids.push(limb([[g * 0.022 * H, N[1] + 0.014 * H, N[2] + 0.004 * H], add3(a.shoulder, [0, 0.019 * H, 0])], [0.0135 * H + e * 0.35, 0.0085 * H + e * 0.45], { k: 0.026 * H })); }
  }
  const armDir = [0, 1].map(i => unit3(sub3(R[i].wrist, R[i].shoulder))), reach = s.upper + s.fore, armR = (t: number): number => { const q = c.sleeves!, body = t < 0.54 ? mix(s.rArm * 1.2, s.rElbow * 1.2, smooth(0.1, 0.54, t)) : t < 0.7 ? mix(s.rElbow * 1.2, s.rFore * 1.1, smooth(0.54, 0.7, t)) : mix(s.rFore * 1.1, s.rWrist * 1.2, smooth(0.7, 1, t)), k = clamp(t / Math.max(0.05, q.to), 0, 1), wide = q.cuff > body + q.ease; return wide ? mix(body + q.ease, q.cuff, k ** 1.5) : mix(body + q.ease, q.cuff, smooth(q.from, 1, k)); };
  if (c.sleeves) for (const i of [0, 1]) { const a = R[i], D = armDir[i], q = c.sleeves, at = (t: number): V3 => add3(a.shoulder, D, t * reach), n = 9, end = Math.max(0.1, q.to) + 0.07, path: V3[] = [add3(a.shoulder, [-a.side * 0.03 * H, -0.012 * H, 0])], r: Radius[] = [s.rArm * 1.2 + q.ease]; for (let j = 0; j <= n; j++) { const t = mix(0.05, end, j / n); path.push(at(t)); r.push(armR(t)); } solids.push(limb(path, r, { k: 0.02 * H })); }
  const L = b.legs, legX = (l: Bones['legs'][0], y: number): V3 => { const t = clamp((l.hip[1] - y) / (l.hip[1] - l.ankle[1]), 0, 1.3); return [mix(l.hip[0] * 1.06, l.ankle[0], t), y, mix(-0.004 * H, l.ankle[2] - 0.002 * H, t)]; }, y0 = hip - 0.012 * H, legR = (y: number): [number, number] => { const q = c.legs!, kn = L[0].knee[1], t = (y0 - y) / (y0 - kn); if (t < 1) { const u = smooth(0.05, 1, t); return [mix(s.rThigh * 1.08 + q.ease, q.knee, u), mix(s.rThigh * 1.2 + q.ease, q.knee, u)]; } const k = clamp((kn - y) / Math.max(0.01, kn - q.to), 0, 1), r = mix(q.knee, q.hem, k); return [r, r]; };
  if (c.legs) { const q = c.legs; if (c.top === 'waist') { const n = 5, a0 = hip - 0.025 * H, a1 = c.topAt + 0.03, path: V3[] = [], r: Radius[] = []; for (let i = 0; i <= n; i++) { const y = mix(a0, a1, i / n), [w, d, z] = trunkAt(b, y - hip); path.push([0, y, z]); r.push([w + e, d + e]); } solids.push(limb(path, r, { k: 0.012 * H, up: front })); }
    for (const l of L) { const kn = l.knee[1], end = q.to - 0.05, ys = [y0, y0 - 0.075 * H, mix(y0, kn, 0.62), kn, mix(kn, q.to, 0.5), q.to, end].filter((y, i) => !i || y > end + 0.01 || i === 6).filter((y, i, a) => !i || y < a[i - 1] - 0.012); solids.push(limb(ys.map(y => legX(l, y)), ys.map(legR), { k: 0.022 * H, up: front })); } }
  // Between arm and side: a line from the armpit outwards, half way between the two.
  const nk = c.neck, pitY = sy - 0.062 * H - e * 0.8, pitX = Math.max(s.chestW * 0.97, s.sx * 0.94) + e * 0.55, side = (x: number, y: number) => (y < pitY ? (Math.abs(x) - pitX) * 0.914 - (pitY - y) * 0.407 : Math.abs(x) - mix(pitX, s.sx * 0.9, clamp((y - pitY) / (sy + 0.02 * H - pitY), 0, 1))), chest = (s.chestW + s.chestD) / 2 + e, legRound = c.legs ? (s.rThigh + c.legs.hem) / 2 : 0.1, armRound = c.sleeves ? (s.rArm + c.sleeves.cuff) / 2 + 0.01 : 0.05, crotch = hip - 0.045 * H, ridgeZ = -0.017 * H;
  const alongArm = (i: number, x: number, y: number, z: number): { q: V3; along: number } => { const a = R[i].shoulder, q: V3 = [x - a[0], y - a[1], z - a[2]]; return { q, along: dot3(q, armDir[i]) }; };
  return {
    solids, cut: c, bones: b, axis: p => (p === 0 || p >= 5 ? [0, 1, 0] : p < 3 ? armDir[p - 1] : unit3(sub3(L[p - 3].ankle, L[p - 3].hip))), round: p => (p >= GORE ? 1e9 : 6.2832 * (p === 0 || p === 5 ? chest : p < 3 ? armRound : legRound)), piece(x, y, z) { const p = this.part(x, y, z); if (p === 0 && c.flare > 0.035 && !c.legs && y < hip + 0.075 * H) return (GORE + Math.min(GORES - 1, Math.floor(((Math.atan2(x, z) + Math.PI) / 6.2832) * GORES))) as Part; return p === 0 && c.top === 'neck' && y > sy - 0.05 * H && z < ridgeZ ? 5 : p; },
    gone(x, y, z) {
      let g = c.legs ? c.legs.to - y : c.hem + (c.lap ? c.lap * smooth(-0.045 * H, 0.03 * H, z) : 0) + (c.rear ? c.rear * smooth(0.035 * H, -0.05 * H, z) : 0) - y; if (c.top !== 'neck') g = Math.max(g, y - c.topAt + (z > 0 ? 0.01 * H * Math.min(1, z / s.hipD) : 0), Math.min(side(x, y), alongArm(x < 0 ? 0 : 1, x, y, z).along - 0.1 * H));
      else {
        // The neck: round it, deeper in front, or down to a point.
        const dx = x / nk.width, dz = z - N[2], d = Math.sqrt(dx * dx + (dz / (dz > 0 ? nk.front : nk.back)) ** 2); g = Math.max(g, Math.min((1 - d) * nk.width, y - (sy + mix(nk.nape, -0.09, smooth(-0.011 * H, 0.009 * H, dz)) * H))); if (nk.vee > 0) g = Math.max(g, Math.min(z - 0.004 * H, veeAt(nk, sy, H, y) - Math.abs(x)));
        const i = x < 0 ? 0 : 1, { along } = alongArm(i, x, y, z); if (c.sleeves) g = Math.max(g, Math.min(along - c.sleeves.to * reach, side(x, y))); else g = Math.max(g, Math.min(along - 0.009 * H, Math.max(Math.min(side(x, y) - 0.002 * H, y - (sy - 0.03 * H - e * 0.5)), side(x, y) - 0.003 * H - e * 0.2)));
      }
      if (c.open && z > 0 && y > c.open.to - 0.02) { const t = clamp((sy + 0.02 * H - y) / Math.max(0.03, sy + 0.02 * H - c.open.to), 0, 1.05), w = mix(c.open.top, c.open.end, t ** 0.85) / 2; g = Math.max(g, Math.min(w - Math.abs(x), y - c.open.to)); } if (c.bib) {
        // The bib before ends under the collar bones, the one behind between the shoulder blades; over the shoulders go only the straps.
        const [w] = ringAt(y), waist = hip + 0.075 * H, fore = z > ridgeZ, topAt = sy - (fore ? 0.088 : 0.135) * H, half = (fore ? 0.072 : 0.05) * H, strap = Math.abs(Math.abs(x) - 0.049 * H) - 0.0125 * H, rise = smooth(waist, mix(waist, topAt, 0.62), y); g = Math.max(g, y > topAt ? strap : y > waist ? Math.abs(x) - mix(w * 1.25, half, rise ** 0.7) : -1);
      } if (c.frontOnly !== null) { const [w] = ringAt(y), waist = hip + 0.085 * H, bib = mix(0.098, 0.066, smooth(waist, sy - 0.06 * H, y)) * H; g = Math.max(g, -z - mix(-0.6, 0.6, c.frontOnly) * w * 0.5, y - (sy - 0.052 * H), y > waist - 0.012 * H ? Math.abs(x) - mix(w * 1.2, bib, smooth(waist - 0.012 * H, waist + 0.03 * H, y)) : -1); } return g;
    },
    part(x, y, z) {
      if (c.legs && y < crotch) return x < 0 ? 3 : 4; if (c.sleeves) { const i = x < 0 ? 0 : 1, { along } = alongArm(i, x, y, z), seam = side(x, y); if (seam > 0 && along > -0.01 * H) return i ? 2 : 1; } return 0;
    },
    chart(p, x, y, z) {
      if (p >= GORE) { const mid = ((p - GORE + 0.5) / GORES) * 6.2832 - Math.PI, [w, d] = ringAt(y); let a = Math.atan2(x, z) - mid; a -= 6.2832 * Math.round(a / 6.2832); return [a * (w + d) * 0.5 + (p - GORE) * 0.23, -y * 1.04]; }
      if (p === 3 || p === 4) { const i = p - 3, l = L[i], cx = legX(l, y)[0]; return [Math.atan2((x - cx) * (i ? 1 : -1), z) * legRound, -y]; }
      if (p && p < 5) { const i = p - 1, { q, along } = alongArm(i, x, y, z), D = armDir[i], up: V3 = [-D[1] * (i ? 1 : -1), D[0] * (i ? 1 : -1), 0]; return [Math.atan2(q[2], dot3(q, up)) * armRound, along]; }
      if (c.top !== 'neck' || y < sy - 0.05 * H) return [Math.atan2(x, z) * chest, -y]; const front2 = p !== 5, deep = s.chestD * 0.8 + e, zz = front2 ? Math.max(z, mix(z, deep, smooth(sy - 0.05 * H, sy, y))) : Math.min(z, mix(z, -deep, smooth(sy - 0.05 * H, sy, y))), rho = 0.034 * H + e * 0.7, yy = y > sy ? sy + rho * Math.atan2(y - sy, Math.max(0.001, Math.abs(z - ridgeZ))) : y; return [Math.atan2(x, zz) * chest, -yy];
    },
    about(p, v, a) {
      if (p === 3 || p === 4) { const o = legX(L[p - 3], v), r = legR(v), way: V3 = [Math.sin(a), 0, Math.cos(a)]; return { p: [o[0] + way[0] * r[0], v, o[2] + way[2] * r[1]], way }; }
      if (p && p < 5) { const i = p - 1, D = armDir[i], up: V3 = [-D[1] * (i ? 1 : -1), D[0] * (i ? 1 : -1), 0], way = unit3([up[0] * Math.cos(a), up[1] * Math.cos(a), Math.sin(a)]), r = armR(v / reach); return { p: add3(add3(R[i].shoulder, D, v), way, r), way }; }
      const [w, d, z] = c.legs && c.top === 'waist' ? ((): [number, number, number] => { const t = trunkAt(b, v - hip); return [t[0] + e, t[1] + e, t[2]]; })() : ringAt(v), way: V3 = [Math.sin(a), 0, Math.cos(a)]; return { p: [way[0] * w, v, z + way[2] * d], way };
    },
  };
}

/** The base layer that is part of everybody's skin: how far outside it a place of the one who stands straight is, below nothing where it
 * covers. A close top and shorts to the middle of the thigh; on a child a whole T-shirt. There is nobody without it. */
export function baseLayer(b: Bones, /** How far down the arm what is worn over it goes, if that has sleeves: its own stay well inside them. */ sleeves = Infinity): (x: number, y: number, z: number) => number {
  const s = b.size, H = s.height, R = b.arms, sy = R[0].shoulder[1], N = b.neck.at, kid = s.child > 0.05, wide = s.neckW + (kid ? 0.012 : 0.026) * H, ahead = s.neckD + (kid ? 0.026 : 0.044) * H, behind = s.neckD + 0.012 * H, dir = [0, 1].map(i => unit3(sub3(R[i].wrist, R[i].shoulder))), arm = kid ? Math.min(0.62 * s.upper, Math.max(-0.012 * H, sleeves - 0.055 * H)) : -0.012 * H, end = s.hip - 0.45 * (s.hip - s.knee), pitY = sy - 0.062 * H, pitX = Math.max(s.chestW * 1.02, s.sx * 0.94), beyond = (x: number, y: number) => (y < pitY ? (Math.abs(x) - pitX) * 0.914 - (pitY - y) * 0.407 : Math.abs(x) - mix(pitX, s.sx * 0.9, clamp((y - pitY) / (sy + 0.02 * H - pitY), 0, 1)));
  return (x, y, z) => { const dz = z - N[2], d = Math.sqrt((x / wide) ** 2 + (dz / (dz > 0 ? ahead : behind)) ** 2), neck = Math.min((1 - d) * wide, y - (sy - 0.1 * H)), high = y - (N[1] + 0.02 * H), i = x < 0 ? 0 : 1, a = R[i].shoulder, along = (x - a[0]) * dir[i][0] + (y - a[1]) * dir[i][1] + (z - a[2]) * dir[i][2]; return Math.max(neck, high, Math.min(along - arm, beyond(x, y) + 0.003 * H), end - y); };
}
