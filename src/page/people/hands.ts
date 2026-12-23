// Hands with five fingers, each of three bones that bend towards the palm: by a named shape, or closed round whatever is held until every
// joint of it lies on the thing. A hand is made in its own frame: the wrist at nothing, the fingers down -y, the thumb on the +z side, the
// back of the hand towards x times the side it is on.
import * as THREE from 'three';
import { fbm } from '../geo/noise.ts';
import { add3, ball, clamp, cross3, dot3, hump, len3, lerp3, limb, mix, smooth, sub3, unit3, type Mesh, type Skin, type Solid, type Turn, type V3 } from './field.ts';
import { blend, times, type RGB, type Tone } from './paint.ts';

export const HANDS = ['relaxed', 'fist', 'grip', 'flat', 'point', 'open', 'pinch', 'cup'] as const;
export type HandShape = (typeof HANDS)[number];
/** What is held: how thick it is where the hand closes on it. */
export interface Grip { r: number }
export interface Hand { side: 1 | -1; long: number; solids: Solid[]; /** Joints of the thumb and the four fingers, root to tip. */ digits: V3[][]; radii: number[][]; nails: { at: V3; out: V3; way: V3; wide: number; long: number }[]; /** The line a held thing lies along: its middle, its way up (out by the thumb), and the way the knuckles point. */ hold: { at: V3; up: V3; ahead: V3 } }

// Where each finger is rooted (along the arm, across), and its three bones, as shares of the hand's length: index, middle, ring, little.
const ROOTS: [number, number][] = [[0.475, 0.135], [0.487, 0.028], [0.463, -0.08], [0.424, -0.176]], BONES: [number, number, number][] = [[0.222, 0.132, 0.112], [0.24, 0.15, 0.116], [0.222, 0.142, 0.115], [0.172, 0.102, 0.102]], THICK = [0.047, 0.0485, 0.0455, 0.0395];
const SHAPES: Record<string, [number, number, number][]> = { relaxed: [[20, 30, 14], [27, 36, 18], [33, 40, 20], [36, 42, 22]], flat: [[3, 4, 3], [2, 4, 3], [3, 5, 3], [4, 6, 4]], open: [[-6, 9, 6], [-7, 9, 6], [-6, 10, 6], [-4, 12, 7]], fist: [[82, 100, 62], [84, 102, 62], [86, 102, 62], [88, 100, 62]], point: [[2, 6, 4], [80, 100, 60], [84, 102, 62], [86, 100, 62]], pinch: [[50, 54, 24], [46, 50, 26], [52, 56, 28], [54, 58, 30]] };

export function handOf(side: 1 | -1, h: number, shape: HandShape, grip: Grip | null, o: { slim: number; old: number; child: number; muscle: number }): Hand {
  const q = side, P = (out: number, down: number, across: number): V3 => [q * out * h, -down * h, across * h], fat = mix(1, 0.88, o.slim) * mix(1, 1.08, o.child) * mix(0.97, 1.08, o.muscle), digits: V3[][] = [], radii: number[][] = [], held = grip ?? (shape === 'grip' ? { r: 0.017 } : shape === 'cup' ? { r: 0.038 } : null), palmDeep = 0.066 * h;
  // The thing held lies across the palm just under the roots of the fingers, a little aslant.
  const r = held ? clamp(held.r, 0.003, 0.075) : 0, axisAt: V3 = [-q * (palmDeep + r * 0.96), -(0.418 * h - 0.1 * r), 0.0], slant = 0.12, up = unit3([0, -slant, 1]), ahead = unit3(add3([0, -1, 0], up, slant));
  for (let i = 0; i < 4; i++) {
    const [down, across] = ROOTS[i], rf = THICK[i] * h * fat, fan = shape === 'open' ? [11, 3, -6, -15][i] : shape === 'flat' ? [1.5, 0.5, -1, -2.5][i] : held || shape === 'fist' || shape === 'point' ? [1, 0, -2, -5][i] : [4, 1, -3, -8][i], sp = (fan * Math.PI) / 180, root = P(0.012, down, across), pts: V3[] = [root]; let at = root, bend = 0; const angles = (SHAPES[shape] ?? SHAPES.relaxed)[i];
    for (let j = 0; j < 3; j++) {
      const l = BONES[i][j] * h; if (held) {
        // Bent until this bone lies against the thing: its line passes the axis at the thing's radius and its own.
        const cy = axisAt[1] - slant * (at[2] - axisAt[2]), cx = axisAt[0], dx = -q * (cx - at[0]), dy = -(cy - at[1]), dist = Math.max(1e-6, Math.hypot(dx, dy)), rho = r + rf * (j === 2 ? 0.86 : 0.95), to = Math.atan2(dx, dy), lean = Math.asin(clamp(rho / dist, -1, 1)), want0 = (to - lean) * 180 / Math.PI, want = want0 < bend - 100 ? want0 + 360 : want0 /* on round it, not back */, most = [92, 108, 74][j], least = j ? 4 : -8; bend = clamp(want, bend + least, bend + most);
      } else bend += angles[j]; const a = (bend * Math.PI) / 180, d = unit3([-q * Math.sin(a), -Math.cos(a) * Math.cos(sp), Math.sin(sp) * Math.max(0.25, Math.cos(a))]); at = add3(at, d, l); pts.push(at);
    }
    digits.push(pts); radii.push([rf * 1.06, rf * 0.98, rf * 0.88, rf * 0.72]);
  }
  // The thumb: across the fingers in a fist, over what is held, beside the hand otherwise.
  const rt = 0.0555 * h * fat, t0 = P(-0.035, 0.1, 0.115), bones: [number, number, number] = [0.235 * h, 0.172 * h, 0.138 * h], over = shape === 'fist' || shape === 'point' || !!held; let t1: V3, t2: V3, t3: V3;
  if (over) { const on = digits[shape === 'point' ? 1 : 0], mid = lerp3(on[1], on[2], held ? clamp(0.75 - r * 9, 0.1, 0.75) : 0.35), away: V3 = unit3([-q * 0.8, 0.35, 0.35]); t1 = add3(t0, unit3([-q * (0.55 + r * 7), -0.72, 0.42]), bones[0]); let goal = held && r > 0.024 ? add3(add3(axisAt, up, 0.15 * h), unit3([-q * 0.25, -0.95, 0.1]), r + rt * 0.9) : add3(mid, away, radii[0][1] + rt * 0.72); if (held && r > 0.024) goal = add3(add3(axisAt, up, 0.13 * h), unit3([-q * 0.92, 0.4, 0]), r + rt * 0.9); const J = two(t1, goal, bones[1], bones[2], [-q * 0.6, 0.25, 0.9]); t2 = J.mid; t3 = J.end; }
  else { const pinch = shape === 'pinch', d0 = unit3(pinch ? [-q * 0.66, -0.7, 0.34] : shape === 'open' ? [-q * 0.2, -0.6, 0.78] : shape === 'flat' ? [-q * 0.14, -0.86, 0.5] : [-q * 0.42, -0.78, 0.46]); t1 = add3(t0, d0, bones[0]); if (pinch) { const tip = digits[0][3], goal = add3(tip, unit3([-q * 0.45, 0.72, 0.42]), radii[0][3] + rt * 0.6), J = two(t1, goal, bones[1], bones[2], [-q * 0.3, -0.2, 1]); t2 = J.mid; t3 = J.end; } else { const d1 = unit3(shape === 'open' ? [-q * 0.2, -0.72, 0.66] : [-q * 0.36, -0.92, shape === 'flat' ? 0.26 : 0.22]), d2 = unit3(shape === 'open' ? [-q * 0.26, -0.86, 0.44] : [-q * 0.42, -0.98, 0.05]); t2 = add3(t1, d1, bones[1]); t3 = add3(t2, d2, bones[2]); } }
  digits.unshift([t0, t1, t2, t3]); radii.unshift([rt * 1.35, rt * 1.08, rt * 0.98, rt * 0.8]);

  const k = 0.03 * h, s: Solid[] = [limb([P(0, -0.12, 0), P(0, 0.0, 0), P(-0.006, 0.17, 0.006), P(-0.004, 0.34, -0.004), P(0.002, 0.452, -0.016)], [[0.148, 0.1], [0.152, 0.101], [0.186, 0.093], [0.2, 0.079], [0.196, 0.066]].map(v => [v[0] * h * mix(1, 0.94, o.slim), v[1] * h * fat]) as [number, number][], { k, up: [1, 0, 0] }),
    ball(P(-0.058, 0.2, 0.108), [0.056 * h * fat, 0.135 * h, 0.07 * h], { k: 0.045 * h, turn: aslant(22) }), ball(P(-0.05, 0.23, -0.108), [0.05 * h * fat, 0.15 * h, 0.06 * h], { k: 0.045 * h })];
  digits.forEach((d, i) => { const R = radii[i]; if (!i) s.push(limb([d[0], d[1], d[2], add3(d[3], unit3(sub3(d[3], d[2])), -R[3] * 0.9)], [R[0], R[1], R[2] * 1.02, R[3] * 0.98], { k: 0.05 * h })); else {
    // A finger is thicker at its joints than between them.
    const m = (a: V3, b: V3) => lerp3(a, b, 0.52), end = add3(d[3], unit3(sub3(d[3], d[2])), -R[3] * 0.92); s.push(limb([d[0], m(d[0], d[1]), d[1], m(d[1], d[2]), d[2], m(d[2], end), end], [R[0] * 1.04, R[0] * 0.95, R[1] * 1.03, R[1] * 0.93, R[2] * 1.02, R[2] * 0.97, R[3]], { k: 0.022 * h }));
    s.push(ball(add3(d[0], [q * 1, 0.1, 0], 0.036 * h), [0.028 * h, 0.04 * h, 0.036 * h], { k: 0.03 * h })); if (o.old > 0.05 || o.slim > 0.3) { const low = mix(-0.0075, 0.001, o.old); s.push(limb([P(0.085 + low, 0.12, ROOTS[i - 1][1] * 0.45), P(0.079 + low, 0.3, ROOTS[i - 1][1] * 0.8), add3(d[0], [q, 0, 0], (0.042 + low) * h)], [0.015 * h, 0.015 * h, 0.015 * h], { k: 0.028 * h })); } } });
  const nails = digits.map((d, i) => { const way = unit3(sub3(d[3], d[2])), prev = unit3(sub3(d[2], d[1])); let out: V3 = i ? [q * 1, 0, 0] : unit3([q * 0.55, 0.25, 0.75]); const hinge = cross3(prev, way); if (i && len3(hinge) > 0.05) { const w = unit3(cross3(hinge, way)); out = dot3(w, sub3(d[1], d[3])) > 0 ? w : [-w[0], -w[1], -w[2]]; out = unit3(add3(out, [0, 0, 0])); if (dot3(out, sub3(d[0], lerp3(d[2], d[3], 0.5))) < -0.02 * h && bendOf(d) < 40) out = [q, 0, 0]; } if (i && bendOf(d) < 60) out = unit3(add3([q, 0, 0], way, -way[0] * q)); else if (i) { const turnBy = bendOf(d) * Math.PI / 180; out = unit3([q * Math.cos(turnBy), -Math.sin(turnBy), 0]); } out = unit3(add3(out, way, -dot3(out, way))); const R = radii[i][3]; return { at: add3(add3(d[3], way, -R * 1.15), out, R * 0.6), out, way, wide: R * 0.8, long: R * 1.12 }; });
  return { side, long: h, solids: s, digits, radii, nails, hold: { at: axisAt, up, ahead } };
}
/** How far a finger's last bone is bent from where the hand points. */
const bendOf = (d: V3[]): number => { const a = unit3(sub3(d[3], d[2])); return (Math.atan2(Math.abs(a[0]), -a[1]) * 180) / Math.PI; };
const aslant = (deg: number): Turn => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
function two(a: V3, b: V3, l1: number, l2: number, pole: V3): { mid: V3; end: V3 } { let d = sub3(b, a), l = len3(d) || 1e-6; const k = clamp(l, Math.abs(l1 - l2) + 0.1 * l2, (l1 + l2) * 0.995); d = [d[0] * k / l, d[1] * k / l, d[2] * k / l]; const u = unit3(d), t = (l1 * l1 - l2 * l2 + k * k) / (2 * k), h = Math.sqrt(Math.max(0, l1 * l1 - t * t)), p = unit3(add3(pole, u, -dot3(pole, u))); l = k; return { mid: add3(add3(a, u, t), p, h), end: add3(a, d) }; }

/** Warm at the knuckles and the tips, paler in the palm, with lines where a finger bends. */
export function paintHand(m: Skin, h: Hand, t: Tone, seed: number, old: number): Float32Array {
  const col = new Float32Array(m.pos.length), slow = fbm(seed + 9, 3), L = h.long, joints = h.digits.flatMap((d, i) => [{ p: d[i ? 0 : 1], r: 0.045 * L }, { p: d[1], r: 0.032 * L }, { p: d[2], r: 0.028 * L }]), tips = h.digits.map(d => d[3]);
  for (let i = 0; i < m.pos.length; i += 3) {
    const p: V3 = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], back = m.nor[i] * h.side; let red = 0.12, line = 0; for (const j of joints) { const d = Math.hypot(p[0] - j.p[0], p[1] - j.p[1], p[2] - j.p[2]); red += 0.3 * hump(d, j.r) * (0.4 + 0.6 * smooth(-0.2, 0.7, back)); line = Math.max(line, hump(d - 0.036 * L, 0.012 * L) * smooth(0.2, 0.9, back)); } for (const q of tips) red += 0.24 * hump(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), 0.075 * L);
    red = clamp(red * t.flush * (1 + 0.6 * slow(p[0] * 30, p[1] * 30, p[2] * 30)), 0, 0.75); let c: RGB = blend(t.base, t.warm, red); if (t.dark > 0.25) c = blend(c, times(t.warm, [1.5, 1.35, 1.35]), 0.5 * smooth(0.1, -0.6, back) * smooth(0.25, 0.6, t.dark)); else c = times(c, 1 + 0.05 * smooth(0.1, -0.7, back)); c = times(c, (1 + 0.06 * slow(p[0] * 22 + 4, p[1] * 22, p[2] * 22)) * (1 - (0.05 + 0.08 * old) * line)); if (t.spots > 0.02) c = blend(c, times(t.base, [0.6, 0.46, 0.36]), 0.5 * t.spots * smooth(0.2, 0.36, slow(p[0] * 90, p[1] * 90, p[2] * 90)) * smooth(0, 0.6, back));
    const v = clamp(m.open[i / 3], 0.05, 1); col[i] = c[0] * v ** 0.5; col[i + 1] = c[1] * v ** 0.9; col[i + 2] = c[2] * v;
  }
  return col;
}
/** Nails, each a small curved plate that lies on its finger. */
export function nailsOf(h: Hand, t: Tone, polish?: RGB): Mesh {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], index: number[] = [], U = 7, V = 7, pale = 1 - 0.62 * t.dark, base = polish ?? blend(blend(t.base, t.warm, 0.42), [0.86, 0.66, 0.6], 0.32 * pale);
  for (const n of h.nails) { const side = unit3(cross3(n.way, n.out)), o = pos.length / 3; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const u = (i / U) * 2 - 1, v = (j / V) * 2 - 1, wide = n.wide * Math.sqrt(Math.max(0, 1 - Math.abs(v) ** 5 * (v < 0 ? 0.75 : 0.3))), x = u * wide, bow = n.wide * 0.52 * (1 - u * u) - 0.1 * n.wide * v * v + 0.12 * n.wide, p = add3(add3(add3(n.at, side, x), n.way, v * n.long), n.out, bow), N = unit3(add3(n.out, side, u * 0.8)); pos.push(...p); nor.push(...N); const c = v > 0.72 && !polish ? blend(base, [0.88, 0.82, 0.74], 0.55 * pale) : v < -0.55 && !polish ? blend(base, [0.9, 0.78, 0.74], 0.3 * pale) : base; col.push(...c); } for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = o + j * (U + 1) + i, b = a + 1, c = a + U + 1, d = c + 1; index.push(a, b, c, b, d, c); } }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), col: Float32Array.from(col), index: Uint32Array.from(index) };
}
/** How thick a thing is where a hand would close on it: at its own middle, across its long way. */
export function gripOf(g: THREE.BufferGeometry, reach: number): number {
  const P = g.getAttribute('position'), rs: number[] = []; for (let i = 0; i < P.count; i++) if (Math.abs(P.getY(i)) < reach) rs.push(Math.hypot(P.getX(i), P.getZ(i))); if (rs.length < 3) { g.computeBoundingBox(); const b = g.boundingBox!; if (b.min.y > reach || b.max.y < -reach) return 0.012; let r = 1; for (let i = 0; i < P.count; i++) r = Math.min(r, Math.hypot(P.getX(i), P.getZ(i))); return r; } rs.sort((a, b) => a - b); return rs[Math.floor(rs.length * 0.6)];
}
