// What has flippers in place of legs: all that hauls out on ice and sand, what never leaves the water, turtles and the long-necked swimmers of old. Such a body stands on nothing. It is a
// spindle of blubber that lies on the ground along its whole length and spreads where it rests; its spine can raise the chest as far as the fore flippers carry it, and in the water it is
// one straight line. So it has a skeleton of its own here, and gives back the same bones as every other: coat, colours, head, tusks and places are put on it as on anything that walks.
// No kind of animal is known: the length, the weight and which way the hind flippers go make the difference between them.
import * as THREE from 'three';
import type { Mass } from '../geo/form.ts';
import type { Measures } from './facts.ts';
import type { Bones, Build, Leg, Pose, Posture, V3 } from './bones.ts';

/** The hind flippers: trailing together behind, turned forward under the hips, standing off like the fore ones, or none where a fluke does their work. */
export const HINDS = ['back', 'under', 'out', 'none'] as const;
export type Hind = (typeof HINDS)[number];
export interface Blades { hind: Hind; /** Length and breadth of a flipper, fore and hind, in heights. */ fore: [number, number]; back: [number, number]; /** Rolls of skin round the neck. */ folds: number; /** Flat across at the end of the body. */ fluke: 'paddle' | 'fluke' | null; /** Its trunk is a shell: broad and flat, narrow where the neck and the hind end come out. */ shelled: boolean }

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), v3 = (p: THREE.Vector3): V3 => [p.x, p.y, p.z], smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Straight lines through a table of places. */
const through = (list: [number, number][], x: number): number => { if (x <= list[0][0]) return list[0][1]; for (let i = 1; i < list.length; i++) if (x <= list[i][0]) { const [a, p] = list[i - 1], [b, q] = list[i], t = smooth(a, b, x) * 0.45 + ((x - a) / (b - a)) * 0.55; return p + (q - p) * t; } return list[list.length - 1][1]; };
/** How thick the body is along it, from the hind end (0) to where the neck begins (1), against where it is thickest. */
const SPINDLE: [number, number][] = [[0, 0.17], [0.1, 0.33], [0.26, 0.66], [0.44, 0.93], [0.6, 1], [0.74, 0.985], [0.88, 0.88], [1, 0.73]], STALK: [number, number][] = [[0, 0.3], [0.12, 0.46], [0.3, 0.78], [0.48, 0.98], [0.62, 1], [0.8, 0.94], [1, 0.74]], CASE: [number, number][] = [[0, 0.24], [0.08, 0.56], [0.24, 0.88], [0.45, 1], [0.66, 0.99], [0.86, 0.8], [1, 0.44]];

/**
 * From its length and its weight: how thick it is follows from them, since blubber and flesh weigh as much as the water they float in. 2300 kg on four and a half metres is a body well
 * over a metre thick, and right. A height is only believed where nobody weighed it: lying, it is as high as it is thick; propped up, as high as it likes.
 */
export function finned(real: unknown, said: { height?: unknown; hind: Hind; shelled: boolean; fluke: Blades['fluke'] }): (Measures & { blades: Blades }) | null {
  const g = real && typeof real === 'object' && !Array.isArray(real) ? real as Record<string, unknown> : {}, num = (...k: string[]): number | undefined => { for (const n of k) { const v = typeof g[n] === 'string' ? parseFloat(g[n] as string) : g[n]; if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v; } return undefined; };
  let long = num('body', 'length', 'bodyLength', 'headBody', 'long'), kg = num('weight', 'mass', 'kg'); const tall = num('height', 'depth', 'deep', 'thick') ?? (typeof said.height === 'number' && said.height > 0 ? said.height : undefined); if (long === undefined && kg === undefined && tall === undefined) return null;
  if (long !== undefined && long > 30) long /= 100; if (long === undefined) long = kg !== undefined ? 0.345 * Math.cbrt(kg) : tall! * 3;
  const neck0 = num('neck', 'neckLength'), head0 = num('head', 'headLength', 'skull'), guess = kg ?? (tall !== undefined && tall < 0.5 * long ? 0.36 * tall * tall * long * 1000 : (long / 0.345) ** 3), usual = 0.0746 * (said.shelled ? 0.55 * guess : guess) ** 0.317 * 0.88, head = clamp(head0 ?? usual, 0.45 * usual, 2.4 * usual);
  // A long neck may have been measured with the body or beside it: what is left for the trunk tells.
  const neck = neck0 ?? (said.shelled ? 0.12 : said.hind === 'none' ? 0.09 : 0.15) * long; let trunk = long - neck - 0.88 * head; if (trunk < 0.34 * long) trunk = 0.9 * long; kg ??= guess;
  const round = Math.sqrt((4 * kg * 0.00097) / (Math.PI * (0.6 * trunk + 0.36 * Math.min(neck, trunk)))), d = said.shelled ? 0.4 * trunk : clamp(round, 0.1 * trunk, 0.62 * trunk), share = (v: number) => v / d, F = num('flipper', 'foreFlipper', 'flippers', 'foreflipper', 'paddle') ?? { back: 0.17, under: 0.24, out: 0.3, none: 0.17 }[said.hind] * (said.shelled ? 1.5 : 1) * (said.hind === 'out' ? trunk : long), FW = num('flipperWide', 'flipperWidth', 'flipperBreadth') ?? F * (said.hind === 'out' ? 0.33 : 0.44), F2 = num('hindFlipper', 'hindFlippers', 'backFlipper') ?? (said.hind === 'out' ? (said.shelled ? 0.46 : 0.85) * F : 0.15 * long);
  return { height: d, kg, stout: 190, torso: { length: share(trunk), deep: 0.84, wide: said.shelled ? 0.74 * share(trunk) : 1.06, waist: 1 }, neck: { length: share(neck), thick: said.shelled ? 0.42 : clamp(0.7 - 0.3 * smooth(0.9, 2.2, share(neck)), 0.2, 0.7), rise: 26 }, head: { length: share(head) }, legs: { thick: 0.13 },
    sizes: { hair: num('hair', 'fur', 'coat'), tusk: num('tusk', 'tusks'), ear: num('ear', 'ears'), nose: num('trunk', 'nose', 'proboscis'), mane: num('mane'), whisker: num('whisker', 'whiskers', 'bristle', 'bristles') },
    blades: { hind: said.hind, fore: [share(clamp(F, 0.04 * long, 1.4 * trunk)), share(clamp(FW, 0.12 * F, 0.95 * F))], back: [share(clamp(F2, 0.03 * long, 1.4 * trunk)), share(clamp(F2 * (said.hind === 'out' ? 0.34 : 0.62), 0.01 * long, trunk))], folds: said.hind === 'out' || share(neck) > 1.2 ? 0 : kg > 320 ? 3 : kg > 140 ? 1 : 0, fluke: said.fluke, shelled: said.shelled } };
}

/** What a pose is for one with flippers: it lies, it is propped up on them, or it is in the water. */
const wayOf = (pose: Pose): 'lie' | 'prop' | 'swim' => (pose === 'swim' || pose === 'leap' || pose === 'side' || pose === 'back' ? 'swim' : pose === 'sit' || pose === 'sit-up' || pose === 'rear' || pose === 'walk' || pose === 'trot' || pose === 'gallop' ? 'prop' : 'lie');
export interface Spine { /** The middle of the body, from the hind end (0) to the neck (1). */ at(s: number): THREE.Vector3; up(s: number): THREE.Vector3; fat(s: number): number }

export function finnedBones(b: Build, pose: Pose, bow = 0, moving?: Posture): Bones & { spine: Spine } {
  const H = b.height, L = b.trunk.length * H, D = b.trunk.deep * H, W = b.trunk.wide * H, B = b.blades!, F = B.fore[0] * H, F2 = B.back[0] * H, way = moving && pose === 'stand' ? 'prop' : wayOf(pose), table = B.shelled ? CASE : B.fluke ? STALK : SPINDLE, fat = (s: number) => through(table, s), deg = THREE.MathUtils.degToRad, N = 48;
  // Where the fore flippers are set on: low on the side, behind the neck.
  const at0 = B.shelled ? 0.84 : 0.74, ground = (s: number) => 0.47 * D * fat(s);
  const run = (most: number): THREE.Vector3[] => { const l: THREE.Vector3[] = [], from = B.shelled ? -0.2 : 0.16; let z = -0.5 * L, lift = 0; for (let i = 0; i <= N; i++) { const s = i / N, a = way === 'prop' ? most * smooth(from, 0.86, s) : 0; l.push(new THREE.Vector3(0, way === 'swim' ? H - 0.5 * D : ground(s) + lift, z)); z += (Math.cos(a) * L) / N; lift += (Math.sin(a) * L) / N; } return l; };
  let line = run(0); if (way === 'prop') { const want = Math.min(0.42 * F + 0.02 * D, 0.5 * L) * (1 + 0.012 * (moving?.pitch ?? 0)); let lo = 0, hi = deg(B.shelled ? 20 : 66); for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2, l = run(m), y = l[Math.round(at0 * N)].y - ground(at0); if (y < want) lo = m; else hi = m; } line = run((lo + hi) / 2); }
  const at = (s: number): THREE.Vector3 => { const x = s * N, i = Math.max(0, Math.min(N - 1, Math.floor(x))); return line[i].clone().lerp(line[i + 1], x - i); }, along = (s: number) => at(Math.min(1, s + 0.03)).sub(at(Math.max(0, s - 0.03))).normalize(), up = (s: number) => { const d = along(clamp(s)); return new THREE.Vector3(0, d.z, -d.y); };
  const trunk = (z: number, y: number, x = 0): THREE.Vector3 => { const s = z / L + 0.5; return at(s).addScaledVector(up(s), (y - (H - 0.5 * D)) * Math.max(0.3, fat(clamp(s)))).setX(x); };
  const legs: Leg[] = [], leg = (side: 1 | -1, fore: boolean, p: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]) => { const [root, bend, ankle, ball, foot] = p; legs.push({ side, fore, k: 1, free: false, dz: 0, root, bend, ankle, ball, foot, tip: 0 }); }, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), step = (moving?.fore[0]?.z ?? 0) * 0.2 * H;
  for (const side of [1, -1] as const) {
    const w = 0.5 * W * fat(at0), S = trunk((at0 - 0.5) * L, H - (way === 'prop' ? 0.7 : 0.62) * D, side * 0.8 * w), y = S.y, z = S.z, o = side;
    if (way === 'swim') { const back = B.hind === 'out' ? 0.34 : 0.5, out = B.hind === 'out' ? 0.88 : 0.74, dn = B.hind === 'out' ? -0.12 : -0.24, tip = V(S.x + o * out * F, y + dn * F, z - back * F); leg(side, true, [S, S.clone().lerp(tip, 0.22), S.clone().lerp(tip, 0.42).add(V(0, 0, 0.05 * F)), S.clone().lerp(tip, 0.74).add(V(0, 0, 0.03 * F)), tip]); }
    else if (way === 'prop') { // Straight down to the wrist, and the hand flat on the ground, turned out and back.
      const wrist = V(o * (0.86 * w + 0.14 * F), 0.075 * F, z + 0.04 * F + o * step), tip = V(wrist.x + o * 0.3 * F, 0.02 * F, wrist.z - (B.shelled ? 0.45 : 0.36) * F); leg(side, true, [S, S.clone().lerp(wrist, 0.5).add(V(o * 0.05 * F, 0, -0.03 * F)), wrist, wrist.clone().lerp(tip, 0.55), tip]); }
    else { const wrist = V(o * (w + 0.13 * F), 0.06 * F, z - (B.shelled ? -0.05 : 0.2) * F), tip = V(o * (w + (B.shelled ? 0.72 : 0.36) * F), 0.02 * F, z - (B.shelled ? 0.5 : 0.86) * F); leg(side, true, [S, S.clone().lerp(wrist, 0.55), wrist, wrist.clone().lerp(tip, 0.55), tip]); }
  }
  if (B.hind !== 'none') for (const side of [1, -1] as const) {
    const o = side, e = at(0), w = 0.5 * W * fat(0.1), dry = way !== 'swim', half = 0.5 * B.back[1] * H;
    if (B.hind === 'back') { const root = V(o * 0.42 * w, e.y, e.z + 0.05 * L), tip = V(o * (0.42 * w + 0.2 * F2), dry ? 0.62 * half : e.y + 0.02 * F2, e.z - 0.95 * F2); leg(side, false, [root, root.clone().lerp(tip, 0.2), root.clone().lerp(tip, 0.36), root.clone().lerp(tip, 0.7), tip]); }
    else if (B.hind === 'under') { const h = at(0.1), root = V(o * 0.72 * w, dry ? 0.5 * h.y : h.y, h.z), tip = dry ? V(o * (w + 0.5 * F2), 0.02 * F2, h.z + 0.74 * F2) : V(o * (0.5 * w + 0.2 * F2), h.y, h.z - 1.05 * F2), wrist = dry ? V(o * (w + 0.16 * F2), 0.06 * F2, h.z + 0.02 * F2) : root.clone().lerp(tip, 0.4); leg(side, false, [root, root.clone().lerp(wrist, 0.5), wrist, wrist.clone().lerp(tip, 0.55), tip]); }
    else { const q = B.shelled ? 0.14 : 0.24, ww = 0.5 * W * fat(q), root = trunk((q - 0.5) * L, H - 0.62 * D, o * 0.8 * ww), tip = dry ? V(o * (ww + 0.66 * F2), 0.02 * F2, root.z - 0.62 * F2) : V(root.x + o * 0.72 * F2, root.y - 0.1 * F2, root.z - 0.6 * F2), wrist = root.clone().lerp(tip, 0.36); if (dry) wrist.y = 0.08 * F2; leg(side, false, [root, root.clone().lerp(wrist, 0.5), wrist, wrist.clone().lerp(tip, 0.55), tip]); }
  }
  // The neck goes on where the spine ends, and lifts the head from there.
  const NL = b.neck.length * H, last = along(1), slope = THREE.MathUtils.radToDeg(Math.atan2(last.y, last.z)), under2 = B.shelled ? 0.2 * D : 0, from = at(0.965).add(V(0, -under2, 0)), inside = at(0.84).add(V(0, -0.8 * under2, 0)); let rise = way === 'swim' ? 3 + 0.4 * (b.neck.rise - 26) : way === 'prop' ? Math.max(slope, Math.min(80, b.neck.rise + 34)) : b.neck.rise + 20; rise += moving?.neck ?? 0;
  if (b.neck.rest !== undefined && way === 'lie') rise = -THREE.MathUtils.radToDeg(Math.asin(clamp((from.y - b.neck.rest) / Math.max(NL, 1e-6), -0.5, 0.7)));
  const about = (v: THREE.Vector3, f: number) => v.applyAxisAngle(new THREE.Vector3(0, 1, 0), deg(bow) * f), go = new THREE.Vector3(0, Math.sin(deg(rise)), Math.cos(deg(rise))), over = new THREE.Vector3(0, Math.cos(deg(rise)), -Math.sin(deg(rise))), first = last.clone().lerp(go, 0.5).normalize(), half = about(first.multiplyScalar(NL * 0.5), 0.45), mid = from.clone().add(half), end = mid.clone().add(about(go.clone().multiplyScalar(NL * 0.5), 1));
  const tail = at(0.17), front = at(0.8), ahead = front.clone().sub(tail).normalize(), pitch = Math.atan2(ahead.y, ahead.z);
  return { build: b, pose, haunch: false, legs, hip: tail, pitch, trunk, bent: () => ({ pitch: 0, yaw: 0 }), ahead, up: new THREE.Vector3(0, ahead.z, -ahead.y), level: clamp((34 - rise) / 34), neck: [inside, from, mid, end], neckEnd: end, neckWay: about(go.clone(), 0.9), neckOver: about(over, 0.9), neckSide: about(new THREE.Vector3(1, 0, 0), 0.9), spine: { at, up, fat } };
}

/** How far the edge of a flipper reaches where each of its five fingers ends, and where that is: `u` from its front edge (-1) to its hind one (1). */
function fingers(l: Leg, wide: number, across: THREE.Vector3, kind: 'hand' | 'fan' | 'blade'): { from: THREE.Vector3; mid: THREE.Vector3; to: THREE.Vector3; u: number }[] {
  const go = l.foot.clone().sub(l.ankle), n = go.length(), way = go.clone().normalize();
  return [-1, -0.5, 0, 0.5, 1].map(u => { const reach = kind === 'fan' ? 0.98 + 0.1 * u * u : kind === 'hand' ? 1.0 - 0.13 * (u + 0.55) ** 2 : 1 - 0.34 * (u + 1) / 2 - 0.1 * u * u, splay = kind === 'blade' ? 0.2 : kind === 'fan' ? 0.5 : 0.42; return { u, from: l.ankle.clone().addScaledVector(across, u * 0.26 * wide), mid: l.ankle.clone().addScaledVector(way, 0.55 * n).addScaledVector(across, u * 0.4 * wide), to: l.ankle.clone().addScaledVector(way, reach * n).addScaledVector(across, u * splay * wide) }; });
}
/** Which way a flipper is broad: across its length, flat on the ground or on the water, or on edge where the two hind ones lie sole to sole. */
function acrossOf(l: Leg, upright: number): THREE.Vector3 { const way = l.foot.clone().sub(l.ankle).normalize(), flat = new THREE.Vector3(0, 1, 0).cross(way).normalize(), on = new THREE.Vector3().crossVectors(way, flat).normalize(); if (on.y < 0) on.negate(); return flat.multiplyScalar(l.side).multiplyScalar(Math.cos(upright)).addScaledVector(on, Math.sin(upright)).normalize(); }
function bladeOf(l: Leg, wide: number, across: THREE.Vector3, kind: 'hand' | 'fan' | 'blade', arm: number): Mass[] {
  const k = kind === 'blade' ? [0.4, 0.5, 0.36, 0.1] : kind === 'fan' ? [0.24, 0.38, 0.5, 0.5] : [0.36, 0.48, 0.48, 0.32], up = v3(across), armAcross = v3(across.clone().lerp(new THREE.Vector3(0, 0, 1), 0.6 * arm).normalize());
  return [
    { path: [v3(l.root), v3(l.bend), v3(l.ankle), v3(l.ankle.clone().lerp(l.ball, 0.22))], r: [[0.34 * wide, 0.5 * wide], [0.25 * wide, 0.42 * wide], [0.15 * wide, k[0] * wide], [0.05 * wide, 0.6 * k[0] * wide]], up: arm ? armAcross : up, blend: 0.16 * wide },
    { path: [v3(arm ? l.ankle.clone().lerp(l.ball, -0.12) : l.ankle.clone().lerp(l.bend, 0.24)), v3(l.ankle), v3(l.ankle.clone().lerp(l.ball, 0.5)), v3(l.ball), v3(l.ball.clone().lerp(l.foot, kind === 'blade' ? 0.8 : 0.72))], r: [[0.12 * wide, 0.84 * k[0] * wide], [0.15 * wide, k[0] * wide], [0.115 * wide, k[1] * wide], [0.085 * wide, k[2] * wide], [0.05 * wide, k[3] * wide]], up, blend: 0.09 * wide },
    // Its fingers show as ridges in it, and end in a scalloped edge.
    ...fingers(l, wide, across, kind).map((f): Mass => ({ path: [v3(f.from), v3(f.mid), v3(f.to)], r: kind === 'blade' ? [[0.07 * wide, 0.09 * wide], [0.06 * wide, 0.1 * wide], [0.032 * wide, 0.06 * wide]] : [[0.1 * wide, 0.1 * wide], [0.082 * wide, 0.11 * wide], [0.05 * wide, 0.085 * wide]], up, blend: 0.055 * wide })),
  ];
}
const sortOf = (b: Bones, l: Leg): 'hand' | 'fan' | 'blade' => (b.build.blades!.hind === 'out' ? 'blade' : !l.fore && b.build.blades!.hind === 'back' ? 'fan' : 'hand');
const stands = (b: Bones, l: Leg): number => (!l.fore && b.build.blades!.hind === 'back' ? 1.08 : 0);

/** The flesh of it. `end`: half the depth of the neck where the head is set on. */
export function finnedFlesh(b: Bones & { spine?: Spine }, H: number, D: number, W: number, end: number): Mass[] {
  const B = b.build.blades!, S = b.spine!, way = wayOf(b.pose), list: Mass[] = [], up: V3 = [0, 1, 0], dry = way !== 'swim', nr = (b.build.neck.thick * H) / 2, s0 = [0, 0.07, 0.16, 0.27, 0.4, 0.54, 0.68, 0.8, 0.91, 1];
  // It is broader than it is deep where it rests on the ground, and round in the water.
  list.push({ path: s0.map(s => v3(S.at(s))), r: s0.map(s => { const f = S.fat(s), rests = dry ? smooth(0.5 * D, 0.1 * D, S.at(s).y - 0.47 * D * f) : 0; return [0.5 * W * f * (1 + 0.06 * rests), 0.5 * D * f * (1 - 0.02 * rests)] as [number, number]; }), up, blend: 0.1 * D });
  if (dry && !B.shelled) for (const x of [1, -1]) list.push({ path: [0.16, 0.3, 0.46, 0.62, 0.76].map(s => { const p = S.at(s), f = S.fat(s); return [x * 0.3 * W * f, Math.max(0.17 * D * f, p.y - 0.31 * D * f), p.z] as V3; }), r: [0.16, 0.3, 0.46, 0.62, 0.76].map(s => { const f = S.fat(s), low = smooth(0.4 * D, 0.05 * D, S.at(s).y - 0.47 * D * f); return [0.24 * W * f * (0.75 + 0.25 * low), 0.175 * D * f] as [number, number]; }), up, blend: 0.16 * D });
  const [n0, n1, n2, n3] = b.neck, f1 = S.fat(0.97); list.push({ path: [v3(n0), v3(n1), v3(n2), v3(n3)], r: [[0.42 * W * S.fat(0.84), 0.44 * D * S.fat(0.84)], [0.48 * W * f1, 0.49 * D * f1], [Math.max((nr + end) * 0.5, end), Math.max((nr + end) * 0.54, end)], [end * 0.9, end * 1.02]], up: v3(b.neckOver), blend: 0.16 * D });
  // Rolls of skin: creases that run round the throat and the sides of the neck, deepest below.
  const curve = new THREE.CatmullRomCurve3([n1, n2, n3], false, 'centripetal'); for (let i = 0; i < B.folds; i++) { const t = (i + 0.35) / (B.folds + 0.3), c = curve.getPoint(t), g = curve.getTangent(t), X = b.neckSide.clone().addScaledVector(g, -b.neckSide.dot(g)).normalize(), Y = new THREE.Vector3().crossVectors(g, X).normalize(), rx = THREE.MathUtils.lerp(0.48 * W * f1, end * 0.95, t ** 0.8), ry = THREE.MathUtils.lerp(0.5 * D * f1, end * 1.05, t ** 0.8), arc = [-118, -84, -48, -16, 16, 48, 84, 118]; list.push({ path: arc.map(a => { const q = THREE.MathUtils.degToRad(a); return v3(c.clone().addScaledVector(X, Math.sin(q) * rx * 1.02).addScaledVector(Y, -Math.cos(q) * ry * 1.02)); }), r: arc.map(a => (0.026 - 0.014 * (Math.abs(a) / 118) ** 2) * D), cut: true, blend: 0.05 * D }); }
  for (const l of b.legs) list.push(...bladeOf(l, (l.fore ? B.fore[1] : B.back[1]) * H, acrossOf(l, stands(b, l)), sortOf(b, l), l.fore && way === 'prop' ? 1 : 0).slice(0, 1));
  if (B.fluke) { const e = S.at(0), lean = dry ? 0.02 * D : 0, l = 0.62 * D, y = Math.max(e.y - lean, 0.07 * D); if (B.fluke === 'paddle') list.push({ path: [v3(S.at(0.07)), [0, y, e.z - 0.1 * l], [0, y, e.z - 0.55 * l], [0, y, e.z - 1.05 * l]], r: [[0.15 * W, 0.15 * D], [0.26 * W, 0.075 * D], [0.44 * W, 0.05 * D], [0.26 * W, 0.034 * D]], up, blend: 0.12 * D }); else list.push(...([1, -1] as const).map((s): Mass => ({ path: [[s * 0.03 * W, y, e.z + 0.08 * l], [s * 0.24 * W, y, e.z - 0.34 * l], [s * 0.58 * W, y, e.z - 0.86 * l]], r: [[0.13 * D, 0.2 * D], [0.06 * D, 0.2 * D], [0.02 * D, 0.05 * D]], up: [s * 0.8, 0, 0.6], blend: 0.1 * D }))); }
  return list;
}
/** The hands and feet, each to be made by itself: the whole body is modelled coarsely, being so long, and fingers were lost in it. */
export const finnedHands = (b: Bones, H: number): { name: string; masses: Mass[]; wide: number }[] => b.legs.map(l => { const wide = (l.fore ? b.build.blades!.fore[1] : b.build.blades!.back[1]) * H; return { name: `flipper-${l.fore ? 'fore' : 'hind'}-${l.side > 0 ? 'left' : 'right'}`, masses: bladeOf(l, wide, acrossOf(l, stands(b, l)), sortOf(b, l), l.fore && wayOf(b.pose) === 'prop' ? 1 : 0).slice(1).map((m, i) => (i ? m : { ...m, r: (m.r as [number, number][]).map(([a, c], j) => [a * ([0.5, 0.72][j] ?? 1), c * ([0.7, 0.86][j] ?? 1)]) } as Mass)), wide }; });
/** The short claws on the fingers of one whose hind flippers trail: five on each fore flipper. */
export function finnedClaws(b: Bones, H: number, color: number): { path: V3[]; r: number[]; color: number }[] {
  const B = b.build.blades!; if (B.hind !== 'back') return []; const wide = B.fore[1] * H; return b.legs.filter(l => l.fore).flatMap(l => fingers(l, wide, acrossOf(l, 0), 'hand').map(f => { const way = f.to.clone().sub(f.mid).normalize(), base = f.to.clone().addScaledVector(way, 0.02 * wide).add(new THREE.Vector3(0, 0.035 * wide, 0)), k = 0.15 * wide; return { path: [v3(base), v3(base.clone().addScaledVector(way, 0.55 * k).add(new THREE.Vector3(0, 0.01 * wide, 0))), v3(base.clone().addScaledVector(way, k).add(new THREE.Vector3(0, -0.03 * wide, 0)))], r: [0.036 * wide, 0.026 * wide, 0.005 * wide], color }; }));
}
/** What lies under it, at five places along it: it rests on the highest of them. */
export const restsAt = (b: Bones & { spine?: Spine }): [number, number][] => [0.12, 0.34, 0.54, 0.7, 0.84].map(s => [0, b.spine!.at(s).z] as [number, number]).slice(0, wayOf(b.pose) === 'prop' ? 2 : 5);

type Bag = Record<string, unknown>;
const bagOf = (x: unknown): Bag => (x && typeof x === 'object' && !Array.isArray(x) && !(x as { isObject3D?: boolean }).isObject3D ? x as Bag : {});
/** Whether what was described with fins, or as a fish, is no fish: it has tusks, ears, a coat, a moustache of bristles, or lies ashore with the weight of a seal and no gills. */
export function warmBlooded(g: Bag): boolean {
  const there = (k: string) => g[k] !== undefined && g[k] !== null && g[k] !== false && g[k] !== 'none', w = g.whiskers ?? g.barbels, count = typeof w === 'number' ? w : typeof bagOf(w).count === 'number' ? bagOf(w).count as number : 0, coat = String(typeof g.coat === 'string' ? g.coat : bagOf(g.coat).kind ?? ''), pose = String(typeof g.pose === 'object' ? bagOf(g.pose).name : g.pose ?? ''), kg = Number(bagOf(g.real).weight);
  return there('tusks') || there('ears') || there('mane') || there('legs') || there('torso') || /fur|hair|wool|wrink|blubber|fleece/i.test(coat) || w === 'bristles' || count > 8 || (/lying|lie\b|haul|bask|rest|prop/i.test(pose) && kg > 40 && !there('gills') && !there('scales'));
}
const PLACE: Record<string, string> = { head: 'face', snout: 'muzzle', lips: 'muzzle', cheek: 'cheeks', 'gill-cover': 'neck', 'back-line': 'back', 'belly-line': 'belly', 'side-line': 'sides', 'eye-band': 'mask', 'tail-root': 'rump', 'front-half': 'shoulders', 'hind-half': 'rump', fins: 'legs', pectoral: 'legs', pelvic: 'legs', dorsal: 'back', anal: 'belly', tail: 'feet', 'tail-tips': 'feet', 'fin-tips': 'feet' };
/** The same said as a body with flippers is: what was told of fins, gills and a tail fin becomes flippers, a fluke or nothing. */
export function asFinned(g: Bag): Bag {
  const { fins, gills, scales, school, bend, body, spikes, rings, barbels, mouth, tail, pose, pattern, paint, whiskers, head, eyes, real, legs, coat, ...rest } = g; void [gills, scales, school, bend, spikes, barbels, fins]; const R = bagOf(real), T = String(typeof tail === 'string' ? tail : bagOf(tail).shape ?? ''), H = bagOf(head), M = bagOf(mouth), W = whiskers ?? barbels, kg = Number(R.weight), said = String(typeof pose === 'object' ? bagOf(pose).name : pose ?? ''), fluke = /fluke|lobe/i.test(T) ? 'fluke' : /paddle|round|spoon/i.test(T) ? 'paddle' : null, B = bagOf(body), count = typeof W === 'number' ? W : Number(bagOf(W).count);
  const { length, ...others } = R, sized = { ...others, ...(length !== undefined && R.body === undefined ? { body: length } : {}) };
  return { ...rest, real: sized, legs: { ...bagOf(legs), feet: 'flippers', ...(fluke && bagOf(legs).hind === undefined ? { hind: 'none' } : {}) }, ...(fluke ? { tail: { shape: fluke } } : {}),
    pose: /swim|glid|div|leap|turn|still|hover/i.test(said) ? 'swim' : /upright|prop|sit|rais|rear/i.test(said) ? 'sit' : said ? 'lie' : g.on !== undefined ? 'lie' : 'swim', coat: coat ?? (kg > 300 ? 'wrinkled' : 'hair'),
    ...(Number.isFinite(count) && count > 8 ? { whiskers: { count } } : W === 'bristles' ? { whiskers: 'bristles' } : W ? { whiskers: true } : {}), ...(typeof mouth === 'string' ? { mouth } : Number(M.open) > 0.25 ? { mouth: 'open' } : {}),
    ...(Object.keys(H).length ? { head: { ...(typeof H.muzzle === 'number' ? { muzzle: H.muzzle } : {}), ...(typeof H.snout === 'number' ? { snout: 0.55 + 0.7 * clamp(H.snout) } : {}), ...(H.look !== undefined ? { look: H.look } : {}), ...(H.turn !== undefined ? { turn: H.turn } : {}), ...(H.nod !== undefined ? { nod: H.nod } : {}) } } : {}),
    ...(Object.keys(bagOf(eyes)).length ? { eyes: Object.fromEntries(Object.entries(bagOf(eyes)).filter(([k]) => ['size', 'color', 'pupil', 'side', 'closed'].includes(k))) } : {}), ...(B.rings !== undefined || rings !== undefined ? { torso: { ...bagOf(g.torso), folds: 3 } } : {}),
    ...(paint && typeof paint === 'object' ? { paint: Object.fromEntries(Object.entries(paint as Bag).map(([k, v]) => [PLACE[k] ?? k, v])) } : {}), ...(pattern ? { pattern: (Array.isArray(pattern) ? pattern : [pattern]).map(p => { if (!p || typeof p !== 'object') return p; const { size, at, edge, ...q } = p as Bag; void [at, edge]; return { ...q, ...(typeof size === 'number' && q.scale === undefined ? { scale: clamp(size * 2.4, 0.02, 1) } : {}), ...(Array.isArray(q.on) ? { on: (q.on as unknown[]).map(k => PLACE[String(k)] ?? k) } : typeof q.on === 'string' ? { on: PLACE[q.on] ?? q.on } : {}) }; }) } : {}) };
}
