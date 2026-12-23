// A person, from proportions (figure): a mannequin.
//
// A model asked for a person built one from boxes and blobs and never got past a faceless head apart from its
// body (a real run, 2026-12-20): nothing in the SDK knew what a person is. This builds one the way a sculptor
// blocks one in: a skeleton from standing height (segment lengths after Drillis and Contini, as the reference
// already quotes them), posed by joint angles; the body as masses blended over the skeleton; the head as
// cranium, mask, jaw and features; clothes as shells grown from the body; hands and feet. It is a stylised
// figure, not a scan: the route to a realistic person is a base mesh (figure.base, tier 2).
import * as THREE from 'three';

type V = [number, number, number];
type Shape = unknown;
/** What the figure needs from the kit: the calls a program would make itself. */
export interface FigureKit {
  part(id: string, g: THREE.BufferGeometry, m?: THREE.Material, o?: Record<string, unknown>): THREE.Mesh;
  assembly(id: string, parts: THREE.Object3D[]): THREE.Group;
  geo: { sdf(s: Shape, o?: Record<string, unknown>): THREE.BufferGeometry; cylinder(r: number, h: number, o?: Record<string, unknown>): THREE.BufferGeometry; lods(g: THREE.BufferGeometry): { geometry: THREE.BufferGeometry; share: number }[]; finish(g: THREE.BufferGeometry, o?: Record<string, unknown>): THREE.BufferGeometry };
  sdf: Record<string, (...a: never[]) => Shape>;
  surface(kind: string, o?: Record<string, unknown>): THREE.Material; pbr(o: Record<string, unknown>): THREE.Material;
  floating(id: string, reason: string): void; note(text: string): void;
}
export interface ArmPose { out?: number; forward?: number; bend?: number; twist?: number; hand?: 'open' | 'fist' | 'relaxed' }
export interface LegPose { out?: number; forward?: number; bend?: number }
export interface FigureOptions {
  height?: number; build?: 'slim' | 'average' | 'athletic' | 'heavy'; pose?: string;
  arms?: { left?: ArmPose; right?: ArmPose }; legs?: { left?: LegPose; right?: LegPose }; head?: { turn?: number; nod?: number };
  skin?: THREE.ColorRepresentation; hair?: { style?: 'crop' | 'short' | 'bald'; color?: THREE.ColorRepresentation }; eyes?: THREE.ColorRepresentation; stubble?: boolean;
  top?: { kind?: 'jacket' | 'shirt' | 'tshirt' | 'none'; color?: THREE.ColorRepresentation; material?: string; under?: THREE.ColorRepresentation };
  bottom?: { kind?: 'trousers' | 'shorts' | 'none'; color?: THREE.ColorRepresentation; material?: string }; shoes?: THREE.ColorRepresentation | false;
  crop?: 'full' | 'bust'; at?: V; yaw?: number;
}
export const POSES: Record<string, { arms: { left: ArmPose; right: ArmPose }; legs: { left: LegPose; right: LegPose } }> = {
  stand: { arms: { left: { out: 8, bend: 12 }, right: { out: 8, bend: 12 } }, legs: { left: { out: 3 }, right: { out: 3 } } },
  'a-pose': { arms: { left: { out: 40 }, right: { out: 40 } }, legs: { left: { out: 6 }, right: { out: 6 } } },
  't-pose': { arms: { left: { out: 90 }, right: { out: 90 } }, legs: { left: { out: 3 }, right: { out: 3 } } },
  walk: { arms: { left: { forward: 25, bend: 25, out: 6 }, right: { forward: -20, bend: 15, out: 6 } }, legs: { left: { forward: -18, bend: 12 }, right: { forward: 24, bend: 8 } } },
  'raise-right': { arms: { left: { out: 8, bend: 12 }, right: { out: 62, forward: 12, bend: 118, twist: 80, hand: 'fist' } }, legs: { left: { out: 3 }, right: { out: 3 } } },
  'hands-on-hips': { arms: { left: { out: 38, forward: -8, bend: 95 }, right: { out: 38, forward: -8, bend: 95 } }, legs: { left: { out: 5 }, right: { out: 5 } } },
};
const BUILD = { slim: [0.9, 0.9], average: [1, 1], athletic: [1.08, 0.98], heavy: [1.1, 1.28] } as const;   // shoulders, waist
const ARM = ['out', 'forward', 'bend', 'twist', 'hand'];
const OPTIONS = ['height', 'build', 'pose', 'arms', 'legs', 'head', 'skin', 'hair', 'eyes', 'stubble', 'top', 'bottom', 'shoes', 'crop', 'at', 'yaw'];
const rad = (d: number) => (d * Math.PI) / 180;
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];

export interface Figure { group: THREE.Group; joints: Record<string, V>; height: number }

export function makeFigure(kit: FigureKit, id: string, o: FigureOptions, fail: (m: string) => never): Figure {
  const where = `figure "${String(id).slice(0, 40)}"`;
  if (o === null || typeof o !== 'object') fail(`${where}: the options are { ${OPTIONS.join(', ')} }`);
  for (const k of Object.keys(o)) if (!OPTIONS.includes(k)) fail(`${where}: unknown option "${k.slice(0, 40)}"; use ${OPTIONS.join(', ')}`);
  const within = (name: string, v: unknown, lo: number, hi: number, d: number): number => { if (v === undefined) return d; if (typeof v !== 'number' || !(v >= lo && v <= hi)) fail(`${where}: ${name} must be a number from ${lo} to ${hi}`); return v as number; };
  const oneOf = <T extends string>(name: string, v: unknown, list: readonly T[], d: T): T => { if (v === undefined) return d; if (!list.includes(v as T)) fail(`${where}: ${name} is one of ${list.join(', ')}`); return v as T; };
  const H = within('height', o.height, 0.5, 2.5, 1.75), build = oneOf('build', o.build, ['slim', 'average', 'athletic', 'heavy'] as const, 'average'), [wide, waist] = BUILD[build];
  const poseName = oneOf('pose', o.pose, Object.keys(POSES), 'stand'), preset = POSES[poseName], crop = oneOf('crop', o.crop, ['full', 'bust'] as const, 'full');
  const top = oneOf('top.kind', o.top?.kind, ['jacket', 'shirt', 'tshirt', 'none'] as const, 'tshirt'), bottom = oneOf('bottom.kind', o.bottom?.kind, ['trousers', 'shorts', 'none'] as const, 'trousers');
  const hairStyle = oneOf('hair.style', o.hair?.style, ['crop', 'short', 'bald'] as const, 'short');
  const S = kit.sdf as unknown as { sphere(r: number): Shape; box(w: number, h: number, d: number, o?: object): Shape; capsule(a: V, b: V, r: number): Shape; torus(R: number, r: number): Shape; union(a: Shape, b: Shape, o?: object): Shape; subtract(a: Shape, b: Shape, o?: object): Shape; intersect(a: Shape, b: Shape, o?: object): Shape; translate(s: Shape, v: V): Shape; mirror(s: Shape, axis: string): Shape; displace(s: Shape, o: object): Shape };
  const U = (list: Shape[], blend: number) => list.reduce((a, b) => S.union(a, b, { blend }));
  const cap = (a: V, b: V, r: number) => S.capsule(a, b, r), ball = (p: V, r: number) => S.translate(S.sphere(r), p), both = (s: Shape) => S.mirror(s, 'x');
  const k = H / 1.78;                                                    // every length below was set on a 1.78 m figure

  // ---------- the skeleton, posed. The figure faces +Z; its right side is -X. ----------
  const hipY = 0.53 * H, shoulderY = 0.79 * H, neckY = 0.845 * H, headY = 0.937 * H;   // the shoulder joint's centre sits under the top of the shoulder (0.818 H)
  const upper = 0.186 * H, fore = 0.146 * H, thigh = 0.245 * H, shank = 0.246 * H, ankle = 0.039 * H, shoulderX = 0.108 * H * wide, hipX = 0.052 * H;
  const limb = (side: -1 | 1, from: V, a: number, b: number, p: { out?: number; forward?: number; bend?: number }, knee: boolean): [V, V, V] => {
    const out = rad(within('out', p.out, -30, 170, 0)), fw = rad(within('forward', p.forward, -90, 170, 0)), bend = rad(within('bend', p.bend, 0, 150, 0));
    // The upper segment hangs down, swung out to the side and forward. The lower one folds at the joint: forward for an
    // elbow, back for a knee, about an axis that `twist` turns round the upper segment (90 lifts a forearm upwards).
    const u = new THREE.Vector3(side * Math.sin(out) * Math.cos(fw), -Math.cos(out) * Math.cos(fw), Math.sin(fw));
    // The fold's axis is square to the upper segment and to forward, so a positive bend carries the lower segment
    // forward; left and right mirror each other.
    let axis = new THREE.Vector3().crossVectors(u, new THREE.Vector3(0, 0, 1));
    if (axis.lengthSq() < 1e-6) axis.set(-1, 0, 0);                        // an upper segment pointing straight forward folds upwards, on either side
    axis.normalize();
    const turned = (ax: THREE.Vector3, angle: number) => u.clone().applyAxisAngle(ax, angle);
    const tw = rad(within('twist', (p as { twist?: number }).twist, -180, 180, 0));
    // A twist turns the fold round the upper segment, whichever way lifts the lower segment (by side when neither does).
    if (tw) { const a1 = axis.clone().applyAxisAngle(u, tw), b1 = axis.clone().applyAxisAngle(u, -tw), ya = turned(a1, 0.5).y, yb = turned(b1, 0.5).y; axis = Math.abs(ya - yb) < 1e-6 ? (side > 0 ? a1 : b1) : ya > yb ? a1 : b1; }
    const v = turned(axis, knee ? -bend : bend), mid = add(from, mul([u.x, u.y, u.z], a));
    return [from, mid, add(mid, mul([v.x, v.y, v.z], b))];
  };
  const poseOf = (given: { left?: object; right?: object } | undefined, base: { left: object; right: object }, s: 'left' | 'right') => ({ ...base[s], ...(given?.[s] ?? {}) });
  for (const [name, set, allowed] of [['arms', o.arms, ['left', 'right']], ['legs', o.legs, ['left', 'right']], ['head', o.head, ['turn', 'nod']], ['hair', o.hair, ['style', 'color']], ['top', o.top, ['kind', 'color', 'material', 'under']], ['bottom', o.bottom, ['kind', 'color', 'material']]] as const) {
    if (set === undefined) continue; if (set === null || typeof set !== 'object') fail(`${where}: ${name} is { ${allowed.join(', ')} }`);
    for (const key of Object.keys(set)) if (!(allowed as readonly string[]).includes(key)) fail(`${where}: ${name} has no "${key.slice(0, 30)}"; use ${allowed.join(', ')}`);
  }
  for (const [name, set, allowed] of [['arms.left', o.arms?.left, ARM], ['arms.right', o.arms?.right, ARM], ['legs.left', o.legs?.left, ARM.slice(0, 3)], ['legs.right', o.legs?.right, ARM.slice(0, 3)]] as const) for (const key of Object.keys(set ?? {})) if (!allowed.includes(key)) fail(`${where}: ${name} has no "${key.slice(0, 30)}"; use ${allowed.join(', ')}`);
  for (const a of [o.arms?.left, o.arms?.right]) oneOf('hand', a?.hand, ['open', 'fist', 'relaxed'] as const, 'relaxed');
  const armR = limb(-1, [-shoulderX, shoulderY, 0], upper, fore, poseOf(o.arms, preset.arms, 'right'), false), armL = limb(1, [shoulderX, shoulderY, 0], upper, fore, poseOf(o.arms, preset.arms, 'left'), false);
  const legR = limb(-1, [-hipX, hipY, 0], thigh, shank, poseOf(o.legs, preset.legs, 'right'), true), legL = limb(1, [hipX, hipY, 0], thigh, shank, poseOf(o.legs, preset.legs, 'left'), true);
  // The lower foot stands on the ground: the whole figure is lifted or lowered to put it there.
  const lift = ankle - Math.min(legR[2][1], legL[2][1]);
  const up = (p: V): V => [p[0], p[1] + lift, p[2]];
  const J: Record<string, V> = { 'shoulder-r': up(armR[0]), 'elbow-r': up(armR[1]), 'wrist-r': up(armR[2]), 'shoulder-l': up(armL[0]), 'elbow-l': up(armL[1]), 'wrist-l': up(armL[2]), 'hip-r': up(legR[0]), 'knee-r': up(legR[1]), 'ankle-r': up(legR[2]), 'hip-l': up(legL[0]), 'knee-l': up(legL[1]), 'ankle-l': up(legL[2]), neck: up([0, neckY, 0]), head: up([0, headY, 0.008 * k]) };
  const handOf = (s: 'l' | 'r'): V => { const e = J[`elbow-${s}`], w = J[`wrist-${s}`], d = mul([w[0] - e[0], w[1] - e[1], w[2] - e[2]], 1 / fore); return add(w, mul(d, 0.05 * H)); };
  J['hand-r'] = handOf('r'); J['hand-l'] = handOf('l'); J.top = up([0, H, 0]);

  // ---------- materials ----------
  const skin = kit.surface('skin', { color: o.skin ?? 0xc08a68 }), dark = kit.pbr({ color: 0x1c1b1a, roughness: 0.6 });
  const parts: THREE.Mesh[] = [], origin = o.at ?? [0, 0, 0], yaw = o.yaw ?? 0;
  const put = (name: string, g: THREE.BufferGeometry, m: THREE.Material) => { const p = kit.part(`${id}-${name}`, g, m, { at: origin, yaw, fixed: true }); parts.push(p); return p; };
  /** A sculpted shape as a light mesh: meshed, finished, and its quarter level of detail taken (a hundred thousand triangles is the grid's, not the form's). */
  const mesh = (shape: Shape, edge: number, min: V, max: V, share = 0.25) => {
    const full = kit.geo.finish(kit.geo.sdf(shape, { edge, bounds: { min, max } }), { lod: true, uv: 'box' }), levels = kit.geo.lods(full);
    return levels.find(l => l.share <= share)?.geometry ?? levels.at(-1)?.geometry ?? full;
  };
  const lowest = crop === 'bust' ? 0.56 * H + lift : -0.05;
  const cut = (s: Shape) => (crop === 'bust' ? S.intersect(s, S.translate(S.box(4, 4, 4), [0, lowest + 2, 0])) : s);
  const span = (pad: number): [V, V] => { const xs = Object.values(J).map(p => p[0]), ys = Object.values(J).map(p => p[1]), zs = Object.values(J).map(p => p[2]); return [[Math.min(...xs) - pad, Math.max(lowest, Math.min(...ys) - pad - ankle), Math.min(...zs) - pad], [Math.max(...xs) + pad, Math.max(...ys) + pad * 0.4, Math.max(...zs) + pad]]; };

  // ---------- the body as masses over the skeleton ----------
  const chestR = 0.078 * H * (0.5 + 0.5 * wide), waistR = 0.064 * H * waist, depth = 0.74;
  const flat = (p: V): V => [p[0], p[1], p[2] / depth];                  // the trunk is meshed round, then pressed to a chest's depth
  const trunk = U([cap(up([-shoulderX * 0.82, shoulderY, 0]), up([shoulderX * 0.82, shoulderY, 0]), 0.036 * H), cap(up([0, shoulderY - 0.02 * H, 0]), up([0, 0.66 * H, 0]), chestR), cap(up([0, 0.66 * H, 0]), up([0, hipY + 0.02 * H, 0]), waistR),
    cap(up([-hipX, hipY, 0]), up([hipX, hipY, 0]), 0.062 * H * (0.6 + 0.4 * waist)), cap(up([-0.035 * H, shoulderY + 0.02 * H, -0.012 * H]), up([0.035 * H, shoulderY + 0.02 * H, -0.012 * H]), 0.03 * H)], 0.04 * H);
  const armShape = (a: [V, V, V], g: number) => U([cap(flat(up(a[0])), flat(up(a[1])), 0.03 * H * g), cap(flat(up(a[1])), flat(up(a[2])), 0.024 * H * g)], 0.012 * H);
  const legShape = (l: [V, V, V], g: number) => U([cap(flat(up(l[0])), flat(up(l[1])), 0.046 * H * g), cap(flat(up(l[1])), flat(up(l[2])), 0.033 * H * g)], 0.02 * H);
  const neck = cap(flat(J.neck), flat(add(J.head, [0, -0.03 * H, -0.01 * H])), 0.029 * H);
  const g1 = 0.9 + 0.1 * waist;
  // Only the skin that shows is made: under a garment it would be hidden, would cost a mesh, and would poke through
  // wherever the cloth is thinner than the grid.
  const between = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const shown: Shape[] = [neck];
  for (const a of [armR, armL]) {
    if (top === 'none') shown.push(armShape(a, g1));
    else if (top === 'tshirt') shown.push(U([cap(flat(up(between(a[0], a[1], 0.45))), flat(up(a[1])), 0.03 * H * g1), cap(flat(up(a[1])), flat(up(a[2])), 0.024 * H * g1)], 0.012 * H));
    else shown.push(cap(flat(up(between(a[1], a[2], 0.7))), flat(up(a[2])), 0.024 * H * g1));
  }
  for (const l of [legR, legL]) {
    if (bottom === 'none') shown.push(legShape(l, g1));
    else if (bottom === 'shorts') shown.push(U([cap(flat(up(between(l[0], l[1], 0.8))), flat(up(l[1])), 0.046 * H * g1), cap(flat(up(l[1])), flat(up(l[2])), 0.033 * H * g1)], 0.02 * H));
  }
  if (top === 'none' || bottom === 'none') shown.push(trunk);
  const body = U(shown, 0.018 * H);
  const [lo, hi] = span(0.11 * H), press = (g: THREE.BufferGeometry) => g.scale(1, 1, depth);
  const flatLo: V = [lo[0], lo[1], lo[2] / depth], flatHi: V = [hi[0], hi[1], hi[2] / depth];
  // The grid is sized to a number of samples, not to the sculpting limit: a figure is six or seven such meshes, and
  // a program has 20 s in all.
  const edgeFor = (min: V, max: V, floor: number, samples = 700_000) => Math.max(floor, Math.cbrt((2.1 * (max[0] - min[0]) * (max[1] - min[1]) * (max[2] - min[2])) / samples));
  put('body', press(mesh(cut(body), edgeFor(flatLo, flatHi, 0.006 * k, 450_000), flatLo, flatHi, 0.25)), skin);

  // ---------- clothes: shells grown from the body, cut to where the garment ends ----------
  const grown = (parts0: Shape[], _by?: number) => S.displace(U(parts0, 0.02 * H) as Shape, { amplitude: 0.0016 * k, scale: 30 / k, octaves: 3 });
  const slab = (yLo: number, yHi: number) => S.translate(S.box(4, yHi - yLo, 4), [0, (yLo + yHi) / 2, 0]);
  const garment = (name: string, shape: Shape, material: THREE.Material) => put(name, press(mesh(cut(shape), edgeFor(flatLo, flatHi, 0.0065 * k), flatLo, flatHi, 0.25)), material);
  const fat = (a: [V, V, V], l: number, by: number, lower = true) => U([cap(flat(up(a[0])), flat(up(a[1])), l * 1 + by), ...(lower ? [cap(flat(up(a[1])), flat(up(a[2])), l * 0.8 + by)] : [])], 0.012 * H);
  const bigger = (r: number, by: number) => r + by;
  const trunkGrown = (by: number) => U([cap(up([-shoulderX * 0.82, shoulderY, 0]), up([shoulderX * 0.82, shoulderY, 0]), bigger(0.036 * H, by)), cap(up([0, shoulderY - 0.02 * H, 0]), up([0, 0.66 * H, 0]), bigger(chestR, by)), cap(up([0, 0.66 * H, 0]), up([0, hipY + 0.03 * H, 0]), bigger(waistR, by)),
    cap(up([-0.035 * H, shoulderY + 0.02 * H, -0.012 * H]), up([0.035 * H, shoulderY + 0.02 * H, -0.012 * H]), bigger(0.03 * H, by))], 0.04 * H);
  if (bottom !== 'none') {
    const by = 0.009 * H, legs = U([cap(up([-hipX, hipY, 0]), up([hipX, hipY, 0]), 0.062 * H * (0.6 + 0.4 * waist) + by), cap(up([0, 0.62 * H, 0]), up([0, hipY + 0.02 * H, 0]), waistR + by * 0.6),
      cap(flat(up(legR[0])), flat(up(legR[1])), 0.046 * H * g1 + by), cap(flat(up(legL[0])), flat(up(legL[1])), 0.046 * H * g1 + by),
      ...(bottom === 'trousers' ? [cap(flat(up(legR[1])), flat(up(legR[2])), 0.036 * H * g1 + by), cap(flat(up(legL[1])), flat(up(legL[2])), 0.036 * H * g1 + by)] : [])], 0.02 * H);
    const ends = bottom === 'trousers' ? Math.min(J['ankle-r'][1], J['ankle-l'][1]) + 0.01 * H : Math.min(J['knee-r'][1], J['knee-l'][1]) + 0.02 * H;
    garment('trousers', S.intersect(grown([legs], by), slab(ends, 0.615 * H + lift)), kit.surface(o.bottom?.material ?? 'cloth', { color: o.bottom?.color ?? 0x2f3540 }));
  }
  if (top !== 'none') {
    const jacket = top === 'jacket', by = (jacket ? 0.012 : 0.007) * H, sleeves = top !== 'tshirt';
    if (jacket) garment('shirt', S.intersect(grown([trunkGrown(0.005 * H)], 0), slab(hipY + lift + 0.02 * H, shoulderY + lift + 0.05 * H)), kit.surface('cloth', { color: o.top?.under ?? 0x26282c }));
    let shell = grown([trunkGrown(by), fat(armR, 0.03 * H * g1, by, sleeves), fat(armL, 0.03 * H * g1, by, sleeves)], by);
    if (jacket) shell = S.subtract(shell, S.translate(S.box(0.05 * H, 2 * H, H), [0, H, 0.5 * H]), { blend: 0.01 * H });      // open down the front
    shell = S.subtract(shell, cap(flat(J.neck), flat(add(J.neck, [0, 0.3 * H, 0])), 0.038 * H), { blend: 0.012 * H });       // the neck hole
    // Sleeves end before the wrist; a short sleeve above the elbow.
    for (const s of ['r', 'l'] as const) { const e = J[`elbow-${s}`], w = J[`wrist-${s}`], sh = J[`shoulder-${s}`], t = sleeves ? 0.86 : -0.45, c: V = sleeves ? [e[0] + (w[0] - e[0]) * t, e[1] + (w[1] - e[1]) * t, e[2] + (w[2] - e[2]) * t] : [sh[0] + (e[0] - sh[0]) * 0.55, sh[1] + (e[1] - sh[1]) * 0.55, sh[2] + (e[2] - sh[2]) * 0.55], far: V = sleeves ? add(c, mul([w[0] - e[0], w[1] - e[1], w[2] - e[2]], 3)) : add(c, mul([e[0] - sh[0], e[1] - sh[1], e[2] - sh[2]], 6));
      shell = S.subtract(shell, cap(flat(c), flat(far), 0.06 * H), { blend: 0.004 * H }); }
    garment(jacket ? 'jacket' : 'shirt', S.intersect(shell, slab(hipY + lift - (jacket ? 0.03 : 0.01) * H, 2 * H)), kit.surface(o.top?.material ?? (jacket ? 'leather' : 'cloth'), { color: o.top?.color ?? (jacket ? 0x33261d : 0x8a8f96) }));
    if (jacket) { const collar = kit.geo.sdf(S.subtract(S.subtract(S.torus(0.05 * H, 0.013 * H), S.translate(S.box(0.05 * H, 0.2 * H, 0.2 * H), [0, 0, 0.06 * H]), { blend: 0.006 * H }), S.sphere(0.038 * H)), { edge: 0.003 * k }); collar.scale(1.1, 1.9, 0.86); collar.rotateX(-0.2); collar.translate(J.neck[0], J.neck[1] + 0.004 * H, J.neck[2] - 0.004 * H); put('collar', collar, kit.surface(o.top?.material ?? 'leather', { color: o.top?.color ?? 0x33261d })); }
  }

  // ---------- hands and feet ----------
  for (const s of ['r', 'l'] as const) {
    const e = J[`elbow-${s}`], w = J[`wrist-${s}`], pose = poseOf(o.arms, preset.arms, s === 'r' ? 'right' : 'left') as ArmPose, sx = s === 'r' ? -1 : 1;
    if (crop === 'bust' && w[1] < lowest + 0.06 * H) continue;            // a hand below where the figure is cut off
    const d = new THREE.Vector3(w[0] - e[0], w[1] - e[1], w[2] - e[2]).normalize();
    // Built pointing down -Y with the palm facing the body, then turned onto the forearm's line.
    let hand: Shape = S.translate(S.box(0.078 * k, 0.09 * k, 0.03 * k, { radius: 0.012 * k }), [0, -0.05 * k, 0]);
    const curl = pose.hand === 'fist' ? 1 : pose.hand === 'open' ? 0 : 0.35;
    for (let i = 0; i < 4; i++) { const x = (-0.028 + i * 0.019) * k, a: V = [x, -0.095 * k, 0], b: V = [x, (-0.095 - 0.045 * (1 - curl)) * k, 0.03 * curl * k * sx * -1], c: V = [x, b[1] - 0.035 * (1 - curl) * k + 0.03 * curl * k, b[2] + (0.01 + 0.012 * curl) * k * sx * -1]; hand = U([hand, cap(a, b, 0.0095 * k), cap(b, c, 0.0088 * k)], 0.004 * k); }
    hand = U([hand, cap([sx * -0.036 * k, -0.03 * k, 0], [sx * -0.05 * k, -0.075 * k, 0.012 * k * (1 + curl)], 0.0115 * k)], 0.006 * k);
    hand = U([hand, cap([0, 0.02 * k, 0], [0, -0.01 * k, 0], 0.026 * k)], 0.01 * k);
    const g = kit.geo.sdf(hand, { edge: 0.0028 * k, bounds: { min: [-0.075 * k, -0.2 * k, -0.07 * k], max: [0.075 * k, 0.05 * k, 0.07 * k] } });
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d)); g.translate(w[0], w[1], w[2]);
    put(`hand-${s}`, g, skin);
  }
  if (crop === 'full') for (const s of ['r', 'l'] as const) {
    // The sole sits under the ankle wherever the foot is: on the ground for the standing foot, in the air for a lifted one.
    const a = J[`ankle-${s}`], f = a[1] - ankle, shoe = U([cap([a[0], f + 0.032 * k, a[2] - 0.02 * k], [a[0], f + 0.03 * k, a[2] + 0.15 * k], 0.032 * k), cap([a[0], f + 0.035 * k, a[2] - 0.035 * k], [a[0], a[1] + 0.02 * k, a[2] - 0.01 * k], 0.036 * k)], 0.02 * k);
    const g = kit.geo.sdf(S.intersect(shoe, S.translate(S.box(1, 1, 1), [a[0], f + 0.5, a[2]])), { edge: 0.004 * k, bounds: { min: [a[0] - 0.07 * k, f, a[2] - 0.09 * k], max: [a[0] + 0.07 * k, a[1] + 0.07 * k, a[2] + 0.2 * k] } });
    put(`shoe-${s}`, g, o.shoes === false ? skin : kit.surface('leather', { color: o.shoes ?? 0x2a2420 }));
  }

  // ---------- the head: cranium, mask, jaw, then the features ----------
  let head = U([ball([0, 0.035, -0.012], 0.100), cap([0, 0.0, 0.03], [0, -0.075, 0.038], 0.066), cap([-0.04, -0.092, 0.03], [0.04, -0.092, 0.03], 0.034), ball([0, -0.108, 0.066], 0.030)], 0.035);
  head = U([head, both(ball([0.060, -0.012, 0.052], 0.026))], 0.03);
  head = U([head, cap([-0.052, 0.03, 0.082], [0.052, 0.03, 0.082], 0.015)], 0.02);
  head = S.subtract(head, both(ball([0.037, 0.008, 0.103], 0.021)), { blend: 0.016 });
  head = U([head, cap([0, 0.022, 0.094], [0, -0.03, 0.118], 0.0125), ball([0, -0.035, 0.118], 0.0155), both(ball([0.014, -0.041, 0.107], 0.0095))], 0.01);
  head = U([head, both(cap([0.101, 0.022, -0.012], [0.098, -0.03, -0.004], 0.012))], 0.008);
  head = U([head, cap([0, -0.08, -0.02], [0, -0.17, -0.03], 0.05)], 0.03);
  const turn = within('head.turn', o.head?.turn, -80, 80, 0), nod = within('head.nod', o.head?.nod, -40, 40, 0);
  const hs = k * 0.98, C = add(J.head, [0, -0.005 * H, 0]);
  /** Geometry made in the head's own frame (a 1.78 m figure's, in metres), taken to where the head is. */
  const onHead = (g: THREE.BufferGeometry, narrow = true) => { g.scale(hs * (narrow ? 0.86 : 1), hs, hs); g.rotateX(rad(nod)); g.rotateY(rad(turn)); g.translate(C[0], C[1], C[2]); return g; };
  const featureAt = (g: THREE.BufferGeometry, p: V) => { g.translate(p[0] / 0.86, p[1], p[2]); g.scale(0.86, 1, 1); return onHead(g, false); };
  put('head', onHead(mesh(head, 0.0042, [-0.13, -0.24, -0.14], [0.13, 0.15, 0.15], 0.5)), skin);
  if (hairStyle !== 'bald') {
    const thick = hairStyle === 'crop' ? 0.0035 : 0.011;
    let hair = S.subtract(ball([0, 0.035, -0.012], 0.100 + thick), ball([0, -0.075, 0.105], 0.125), { blend: 0.01 });
    hair = S.subtract(hair, S.translate(S.box(0.4, 0.2, 0.4), [0, -0.125, 0]), { blend: 0.012 });
    put('hair', onHead(mesh(S.displace(hair, { amplitude: hairStyle === 'crop' ? 0.0012 : 0.003, scale: hairStyle === 'crop' ? 260 : 90, octaves: 2 }), 0.003, [-0.125, -0.06, -0.135], [0.125, 0.16, 0.115], 0.25)), kit.surface('hair', { color: o.hair?.color ?? 0x3a2a1c }));
  }
  if (o.stubble) {
    let beard = U([cap([0, -0.04, 0.036], [0, -0.078, 0.04], 0.0672), cap([-0.04, -0.092, 0.03], [0.04, -0.092, 0.03], 0.0352), ball([0, -0.108, 0.066], 0.0312)], 0.035);
    beard = S.subtract(S.subtract(beard, S.translate(S.box(0.4, 0.2, 0.4), [0, 0.068, 0]), { blend: 0.02 }), ball([0, -0.035, 0.125], 0.03), { blend: 0.01 });
    put('stubble', onHead(mesh(S.displace(beard, { amplitude: 0.0008, scale: 300, octaves: 2 }), 0.003, [-0.09, -0.15, -0.06], [0.09, 0.0, 0.12], 0.5)), kit.pbr({ color: 0x5e4334, roughness: 0.85, opacity: 0.38 }));
  }
  const white = kit.pbr({ color: 0xe9e4dc, roughness: 0.25 }), iris = kit.pbr({ color: o.eyes ?? 0x5d7f95, roughness: 0.2 }), brow = kit.pbr({ color: new THREE.Color(o.hair?.color ?? 0x3a2a1c).multiplyScalar(0.75), roughness: 0.9 }), lip = kit.pbr({ color: new THREE.Color(o.skin ?? 0xc08a68).lerp(new THREE.Color(0x9a4a4a), 0.45), roughness: 0.5 });
  for (const [n, sx] of [['l', 1], ['r', -1]] as const) {
    put(`eye-${n}`, featureAt(new THREE.SphereGeometry(0.0118, 20, 14), [sx * 0.037, 0.008, 0.0795]), white);
    put(`iris-${n}`, featureAt(new THREE.SphereGeometry(0.0058, 16, 10), [sx * 0.037, 0.0085, 0.0862]), iris);
    put(`pupil-${n}`, featureAt(new THREE.SphereGeometry(0.0028, 10, 8), [sx * 0.037, 0.0085, 0.0897]), dark);
    put(`lid-${n}`, featureAt(kit.geo.sdf(S.subtract(S.sphere(0.0135), S.translate(S.box(0.05, 0.03, 0.05), [0, -0.0105, 0]), { blend: 0.002 }), { edge: 0.0012 }), [sx * 0.037, 0.0085, 0.0795]), skin);
    put(`brow-${n}`, featureAt(kit.geo.sdf(cap([-0.017, sx * 0.0015, 0], [0.017, sx * -0.0015, 0.001], 0.0042), { edge: 0.0012 }), [sx * 0.039, 0.031, 0.097]), brow);
  }
  put('lip-upper', featureAt(kit.geo.sdf(cap([-0.021, 0, 0], [0.021, 0, 0], 0.0058), { edge: 0.0012 }), [0, -0.064, 0.0985]), lip);
  put('lip-lower', featureAt(kit.geo.sdf(cap([-0.017, 0, 0], [0.017, 0, 0], 0.0066), { edge: 0.0012 }), [0, -0.0745, 0.0975]), lip);

  const group = kit.assembly(id, parts);
  if (crop === 'bust') kit.floating(id, 'a figure shown from the chest up');
  // The joints as the program can use them: where the figure stands, turned as it is turned.
  const c = Math.cos(rad(yaw)), s = Math.sin(rad(yaw)), world: Record<string, V> = {};
  for (const [name, p] of Object.entries(J)) world[name] = [origin[0] + p[0] * c + p[2] * s, origin[1] + p[1], origin[2] - p[0] * s + p[2] * c];
  group.userData.armatureFigure = { height: H, pose: poseName, joints: world };
  return { group, joints: world, height: H };
}
