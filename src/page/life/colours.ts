// The colours of a body, by the names of its places. A model knows that a fox has a white chest and black socks; where in metres the chest
// of a sitting animal is, it does not. The bones know. Edges are ragged as they are in a coat, and what is under the body is a little
// lighter and what is above a little darker, as on nearly everything that lives.
import * as THREE from 'three';
import { fbm, seeded } from '../geo/noise.ts';
import { shadingOf } from '../geo/coat.ts';
import type { Bones, V3 } from './bones.ts';
import type { Measures } from './head.ts';

export const PLACES = ['back', 'sides', 'belly', 'chest', 'throat', 'neck', 'nape', 'rump', 'shoulders', 'thighs', 'legs', 'socks', 'feet', 'tail', 'tail-tip', 'tail-under', 'face', 'crown', 'forehead', 'bridge', 'muzzle', 'chin', 'cheeks', 'eyes', 'mask', 'eye-line', 'tears', 'brows', 'blaze', 'ears', 'ear-tips', 'ear-insides', 'nose', 'hooves', 'claws'] as const;
export type Place = (typeof PLACES)[number];
/** `folds` is no colour: the skin itself, in wrinkles. */
export const PATTERNS = ['stripes', 'spots', 'rosettes', 'patches', 'net', 'mottle', 'bands', 'folds'] as const;
export interface Pattern { kind: (typeof PATTERNS)[number]; color: string; /** How far one is from the next, as a share of the height. */ scale: number; /** How much of the ground they take, 0 to 1. */ amount: number; /** The places they are on; none for everywhere but the belly. */ on?: Place[] }
export interface Colours { /** A coat of hair, not bare skin or scales. */ hairy?: boolean; base: string; paint: Partial<Record<Place, string>>; patterns: Pattern[]; /** How much lighter below and darker above. */ shade: number }

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-9))); return t * t * (3 - 2 * t); };
/** A colour as a coat wears it. Hairs shade one another, so a coat gives back less light than a board painted its colour; and the browns and reds of hair lean to
 * orange and never to pink, which is what a red-brown off a colour chart turned into where the sun fell on it. */
const pelt = (c: string | number): V3 => { const k = new THREE.Color(c as THREE.ColorRepresentation), h = { h: 0, s: 0, l: 0 }; k.getHSL(h, THREE.SRGBColorSpace); const a = h.h * 360; if (a > 3 && a < 33 && h.s > 0.18) k.setHSL((a + (33 - a) * 0.62) / 360, Math.min(1, h.s * 1.04), h.l, THREE.SRGBColorSpace); const most = Math.max(k.r, k.g, k.b), d = 0.64 + 0.36 * most ** 2, y = 0.2126 * k.r + 0.7152 * k.g + 0.0722 * k.b, grey = 0.14 * (1 - most ** 2); return [k.r, k.g, k.b].map(v => (v + (y - v) * grey) * d) as V3; };
export const peltOf = pelt;
const lin = (c: string | number): V3 => { const k = new THREE.Color(c as THREE.ColorRepresentation); return [k.r, k.g, k.b]; };
/** How much a point of the skin belongs to each place, 0 to 1. */
export type Belongs = (p: THREE.Vector3, n: THREE.Vector3) => Partial<Record<Place, number>> & { /** Along the body, round it and out along a limb, in metres: what a pattern runs by. */ along: number; round: number; under: number };

/** Places on the trunk, the neck and the legs. */
export function onBody(b: Bones, H: number, D: number, W: number, tail?: THREE.CatmullRomCurve3): Belongs {
  const line = tail?.getPoints(50) ?? [], long = tail?.getLength() ?? 0;
  const seg = (p: THREE.Vector3, a: THREE.Vector3, c: THREE.Vector3) => { const d = c.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(d) / Math.max(1e-12, d.lengthSq()))); return { t, d: a.clone().addScaledVector(d, t).distanceTo(p) }; }, T = b.build.legs.thick * H;
  const hipToFront = b.legs[0].root.clone().setX(0).sub(b.hip).dot(b.ahead);
  const leg0 = (q: number, near: number) => near < T * 1.6 && q > 0.3;
  return (p, n) => {
    let q = 0, near = Infinity, haunch = Infinity; for (const l of b.legs) { const s = [seg(p, l.root, l.bend), seg(p, l.bend, l.ankle), seg(p, l.ankle, l.foot)]; if (!l.fore) haunch = Math.min(haunch, s[0].d); s.forEach((x, i) => { const d = x.d / (i ? 1 : 1.5); if (d < near) { near = d; q = (i + x.t) / 3; } }); }
    // One that is rolled up is painted as if it stood.
    const lay = b.flat?.(p), rel = p.clone().sub(b.hip), a = lay ? lay.a : rel.dot(b.ahead), h = lay ? lay.h : rel.dot(b.up), s = a / (b.ring?.long ?? hipToFront), side = Math.abs(p.x) / (W / 2);
    let nk = Infinity, nt = 0; for (let i = 1; i < b.neck.length - 1; i++) { const x = seg(p, b.neck[i], b.neck[i + 1]); if (x.d < nk) { nk = x.d; nt = (i - 1 + x.t) / 2; } }
    // Of one that stands upright the arms and the legs begin where they leave the trunk, and the belly is an oval on its front.
    const man = !!b.build.man, leg = near < T * 2.4 && !(lay && lay.h > -0.2 * D) ? (man ? Math.max(smooth(0.05, 0.12, q) * smooth(0.45, 0.75, side), smooth(-0.12, -0.26, s)) : smooth(0.3, 0.42, q)) : 0, front2 = man ? smooth(0.86, 0.6, side) : 1, nr = b.build.neck.thick * H * 0.75, neck = (1 - leg) * smooth(0.04, 0.3, nt) * (nk < nr * 1.5 ? 1 : 0), trunk = 1 - Math.max(leg, neck), nu = n.dot(lay?.up ?? b.up), nf = n.dot(lay?.ahead ?? b.ahead), front = smooth(0.86, 1.06, s);
    // A thick tail is one skin with the body: past the rump, what is nearest its line belongs to it.
    if (tail && s < 0) { let d = Infinity, k = 0; line.forEach((c, i) => { const x = c.distanceToSquared(p); if (x < d) { d = x; k = i; } }); const f = k / 50, on = smooth(0.02, 0.12, f) * (leg0(q, near) ? 0 : 1); if (on > 0.5) return { tail: on, 'tail-tip': smooth(0.7, 0.8, f), 'tail-under': smooth(0.1, 0.5, -nu), belly: smooth(0.2, 0.6, -nu), back: smooth(0.4, 0.8, nu), sides: 1 - smooth(0.4, 0.8, Math.abs(nu)), along: -f * long, round: h, under: smooth(0, 0.7, -nu) }; }
    // The neck has a top and an underside of its own, however it is carried.
    const nn = n.dot(b.neckOver);
    return {
      back: trunk * smooth(0.35, 0.8, nu), belly: front2 * trunk * smooth(0.15, 0.6, -nu) * smooth(-0.14, -0.27, h / D) * (1 - front) * /* it ends between the thighs: what is behind them is the colour of the rump */ (man || lay ? 1 : smooth(-0.06, 0.1, s)) * (1 - smooth(0.34 * D, 0.2 * D, haunch) * smooth(0.3, 0.6, side)), sides: trunk * (1 - smooth(0.35, 0.8, Math.abs(nu))),
      chest: front2 * Math.max(trunk * Math.max(front * smooth(-0.1, 0.5, nf - 0.25 * side) * smooth(0.6, 0.15, n.y), smooth(0.7, 0.95, s) * smooth(0.1, 0.55, -nu)), neck * (1 - nt) * smooth(-0.15, 0.45, n.z) * (1 - smooth(0.75, 1.15, side))),
      throat: neck * smooth(0.05, 0.55, -nn), neck, nape: neck * smooth(0.35, 0.8, nn), rump: trunk * smooth(0.22, 0.02, s) * smooth(-0.3, 0.3, h / D + 0.4), shoulders: trunk * smooth(0.7, 0.86, s) * smooth(0.45, 0.8, side), thighs: (1 - leg) * smooth(0.36, 0.16, s) * smooth(0.5, 0.85, side) * smooth(0.25, -0.1, h / D),
      legs: leg, socks: leg * smooth(0.5, 0.62, q), feet: leg * smooth(0.86, 0.92, q), along: leg > 0.5 ? (q - 0.33) * H * 1.1 : a, round: h, under: trunk * smooth(0, 0.7, -nu) + leg * 0.25,
    };
  };
}
/** Places on a head modelled about its skull, nose towards +Z; the ears stand above it. */
export function onHead(m: Measures, tip: number, snout: number, earTop: number): Belongs {
  // The line of the lips: from under the cheek to the end of the muzzle. What is below it is chin.
  const lip = (t: number) => -0.34 * (1 - t) + (tip - 0.2 * snout) * t;
  return (p, n) => {
    const t = (p.z - 0.32 * m.skull) / Math.max(1e-6, m.nose - 0.32 * m.skull), x = Math.abs(p.x) / m.wx, y = p.y / m.hy, ear = p.z < 0.12 * m.skull ? smooth(0.92, 1.12, y + 0.35 * Math.max(0, x - 0.55)) : 0, /* behind the skull it is neck, and has the neck's colour */ neck = (1 - ear) * smooth(-0.44, -0.58, p.z / m.skull), face = 1 - ear - neck, ex = Math.hypot((x - 0.6) / 0.42, (y - 0.14) / 0.36, (p.z / m.skull - 0.44) / 0.24);
    // What a face is known by from afar: a band across both eyes, one along the side of the head through the eye, a line from each eye down to the mouth, a spot over each, a stripe down the middle.
    const z = p.z / m.skull - 0.14, flank = smooth(0.12, 0.38, Math.abs(n.x));
    return {
      mask: face * smooth(0.56, 0.36, Math.abs(y - 0.02 + 0.3 * Math.max(0, x - 0.6))) * smooth(-0.45, -0.12, z) * smooth(0.46, 0.24, t + 0.25 * Math.max(0, 0.5 - x)), tears: face * flank * smooth(0.2, 0.1, Math.abs(y + 0.01 + 0.62 * t)) * smooth(-0.14, 0, t) * smooth(0.74, 0.56, t), 'eye-line': face * flank * smooth(0.36, 0.2, Math.abs(y - 0.1 + 0.42 * Math.max(0, t))) * smooth(1, 0.86, t), brows: face * smooth(1, 0.55, Math.hypot((x - 0.44) / 0.27, (y - 0.56) / 0.26, (z - 0.26) / 0.34)), blaze: face * smooth(0.36, 0.16, x) * smooth(-0.05, 0.35, n.y + 0.5 * Math.max(0, n.z)) * smooth(-0.35, 0, z),
      face, neck, nape: neck * smooth(0.35, 0.8, n.y), ears: ear, 'ear-tips': ear * smooth(0.55, 0.8, (p.y - m.hy) / Math.max(1e-6, earTop - m.hy)), 'ear-insides': ear * smooth(0.12, 0.5, n.z) * smooth(0.06, 0.16, (p.y - 0.62 * m.hy) / Math.max(1e-6, earTop - 0.6 * m.hy)), crown: face * smooth(0.45, 0.8, n.y) * smooth(0.2, -0.1, p.z / m.skull), forehead: face * smooth(0.25, 0.7, n.y) * smooth(-0.05, 0.2, p.z / m.skull) * smooth(0.12, -0.05, t), bridge: face * smooth(0.35, 0.75, n.y) * smooth(-0.1, 0.1, t),
      // The top of the nose between the eyes keeps the colour of the face: what is light on a muzzle is its sides and its end.
      nose: face * smooth(0.7, 0.8, t), muzzle: face * smooth(0.12, 0.42, t) * (1 - 0.95 * smooth(0.25, 0.6, n.y) * smooth(0.86, 0.6, t)), chin: face * smooth(0.02, -0.12, y - lip(Math.min(1, Math.max(0, t)))) * smooth(0, 0.3, t), cheeks: face * smooth(0.42, 0.72, x) * smooth(0.12, -0.2, y) * smooth(0.5, 0.15, t), eyes: face * smooth(1, 0.55, ex), throat: face * smooth(-0.45, -0.75, y) * smooth(0.1, -0.2, t), along: p.z, round: p.y, under: face * smooth(0.1, 0.7, -n.y),
    };
  };
}

/** The colour of the skin at every vertex, over the shading the form already has. */
export function paintSkin(g: THREE.BufferGeometry, belongs: Belongs, c: Colours, H: number, seed: number, /** 1 where a vertex keeps the colour it has, as the inside of an ear does. */ keep?: Float32Array, /** Where this piece is on the whole: a patch runs on from the neck to the head. */ whole?: THREE.Matrix4, /** Triangles after which its markings are fine enough. */ most = 11_000): ((p: THREE.Vector3, n: THREE.Vector3) => V3) | undefined {
  // The skin was thinned where it is flat, and a flank is flat: a patch painted on what is left ran out along triangles as long as a hand.
  const old = { P: g.getAttribute('position').array, N: g.getAttribute('normal').array, K: g.getAttribute('color').array }, pos = Array.from(old.P), nor = Array.from(old.N), was = Array.from(old.K), held = keep ? Array.from(keep) : null; let idx = Array.from(g.index!.array); const col: number[] = [], lit: number[] = [];
  const of = c.hairy ? pelt : lin, base = of(c.base), jag = fbm(seed + 31, 3), warp = fbm(seed + 77, 2), tone = fbm(seed + 5, 3), p = new THREE.Vector3(), n = new THREE.Vector3(), order = Object.entries(c.paint).filter(([, v]) => v !== undefined).map(([k, v]) => [k as Place, of(v!)] as const);
  // Places named first lie under those named later, and broad ones under narrow ones that sit on them.
  const depth = (k: Place) => (['back', 'sides', 'belly', 'legs', 'tail', 'face', 'neck', 'ears'].includes(k) ? 0 : ['socks', 'chest', 'throat', 'muzzle', 'cheeks', 'crown', 'rump', 'shoulders', 'thighs', 'nape'].includes(k) ? 1 : 2); order.sort((a, b) => depth(a[0]) - depth(b[0]));
  const cells = new Map<string, V3>(), rnd = seeded(seed + 900), points: V3[] = Array.from({ length: 512 }, () => [rnd(), rnd(), rnd()]), cell = (x: number, y: number, z: number): V3 => { const k = `${x},${y},${z}`, had = cells.get(k); if (had) return had; const h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0, q = points[h % 512], v: V3 = [x + q[0], y + q[1], z + q[2]]; cells.set(k, v); return v; };
  const nearest = (x: number, y: number, z: number) => { let d1 = 9, d2 = 9; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const q = cell(X + i, Y + j, Z + k), d = Math.hypot(q[0] - x, q[1] - y, q[2] - z); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } return [d1, d2]; };
  const colourAt = (px: number, py: number, pz: number, nx: number, ny: number, nz: number): V3 => {
    p.set(px, py, pz); n.set(nx, ny, nz); const f = 26 / H, j = jag(p.x * f, p.y * f, p.z * f) * 0.035 * H, at = p.clone().addScaledVector(n, -j).add(new THREE.Vector3(j * 0.6, j, j * 0.8)), w = belongs(at, n), out: V3 = [...base] as V3;
    const mix = (k: V3, t: number) => { for (let q = 0; q < 3; q++) out[q] += (k[q] - out[q]) * t; };
    // The broad colours, then the pattern over them, then the small places, which a pattern leaves alone.
    for (const [k, v] of order) { const t = depth(k) ? 0 : w[k] ?? 0; if (t > 0) mix(v, smooth(0.28, 0.62, t)); }
    for (const s of c.patterns) {
      // Patches go round under the jaw as they do round the neck behind it; other markings leave the underside clear.
      const on = s.on?.length ? Math.max(...s.on.map(k => w[k] ?? 0)) : whole && s.kind === 'patches' ? 1 : 1 - 0.9 * w.under; if (on < 0.02) continue; const k = 1 / (s.scale * H); if (whole && s.kind !== 'stripes' && s.kind !== 'bands') p.applyMatrix4(whole); const wv = warp(p.x * k * 0.7, p.y * k * 0.7, p.z * k * 0.7); let t = 0;
      if (s.kind === 'bands') { const u = w.along * k + wv * 0.12, v = Math.abs((((u % 1) + 1) % 1) - 0.5) * 2, half = s.amount * (0.75 + 0.5 * warp(p.x * k * 2 + 9, p.y * k * 2, p.z * k * 2)); t = 1 - smooth(half - 0.12, half + 0.12, v); }
      else if (s.kind === 'stripes') {
        // They run round the body and the legs, wander a little on their way, fork, and thin out to points: what makes them wander changes slowly down the flank and quickly along the back, or they are blotches.
        const side = Math.sign(p.x) * 7.3 * smooth(0, 0.06 * H, Math.abs(p.x)), a = w.along * k, r = w.round * k, u = a + 0.42 * warp(a * 0.55 + side, r * 0.34, 3.1) + 0.12 * warp(a * 1.6 + side, r * 1.1, 8.4), v = Math.abs((((u % 1) + 1) % 1) - 0.5) * 2, n = Math.floor(u), long = warp(n * 3.7 + side, r * 0.42, 1.7), half = s.amount * (0.92 + 0.95 * long);
        t = half > 0.04 ? 1 - smooth(half - 0.1, half + 0.1, v) : 0;
      }
      else if (s.kind === 'spots' || s.kind === 'rosettes') { const [d] = nearest(p.x * k + wv * 0.25, p.y * k, p.z * k), r = 0.26 + 0.34 * s.amount; t = s.kind === 'spots' ? 1 - smooth(r - 0.08, r + 0.05, d) : (1 - smooth(r, r + 0.09, d)) * smooth(r * 0.42, r * 0.6, d) * smooth(-0.42, -0.18, warp(p.x * k * 3, p.y * k * 3 + 5, p.z * k * 3)) + 0.32 * (1 - smooth(r * 0.42, r * 0.6, d)); }
      else if (s.kind === 'patches') { const v = warp(p.x * k * 0.9 + 3, p.y * k * 0.9, p.z * k * 0.9); t = smooth(-0.03, 0.03, v - (0.5 - s.amount) * 0.9); }
      else if (s.kind === 'net') { const [a, b] = nearest(p.x * k + wv * 0.15, p.y * k, p.z * k); t = 1 - smooth(0.1 + 0.25 * s.amount - 0.05, 0.1 + 0.25 * s.amount + 0.03, b - a); }
      else t = smooth(0.1, 0.5, warp(p.x * k * 2, p.y * k * 2, p.z * k * 2) + s.amount - 0.5) * 0.7;
      p.set(px, py, pz); mix(of(s.color), t * smooth(0.15, 0.6, on));
    }
    for (const [k, v] of order) { const t = depth(k) ? w[k] ?? 0 : 0; if (t > 0) mix(v, smooth(0.28, 0.62, t)); }
    const light = 1 + c.shade * ((c.hairy && !c.paint.belly ? 0.52 : 0.3) * w.under - (c.hairy ? 0.27 : 0.22) * smooth(0.3, 0.95, n.y)) + 0.13 * tone(p.x * 9 / H, p.y * 9 / H, p.z * 9 / H); lit.push(light); return out;
  };
  const count = pos.length / 3; for (let i = 0; i < count; i++) col.push(...colourAt(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2], nor[3 * i], nor[3 * i + 1], nor[3 * i + 2]));
  // Every edge whose ends, or whose middle and ends, have different colours is halved, until it is as short as a lock of hair is broad.
  const marks = c.patterns.length || order.some(([, v]) => v.some((q, k) => Math.abs(q ** 0.5 - base[k] ** 0.5) > 0.06)), fine = H / 210, far = Math.min(Infinity, ...c.patterns.map(q => Math.max((q.kind === 'rosettes' ? 0.2 : 0.42) * q.scale * H, 2 * fine))), root = (v: number) => Math.sqrt(Math.max(0, v));
  if (marks) for (let pass = 0; pass < 7 && idx.length < 3 * most; pass++) {
    const mids = new Map<number, number>(), many = 1 << 21, out: number[] = [], differ = (a: number, b: number) => Math.max(Math.abs(root(col[3 * a]) - root(col[3 * b])), Math.abs(root(col[3 * a + 1]) - root(col[3 * b + 1])), Math.abs(root(col[3 * a + 2]) - root(col[3 * b + 2]))); let halved = 0;
    const mid = (a: number, b: number): number => { const k = a < b ? a * many + b : b * many + a, had = mids.get(k); if (had !== undefined) return had; const l = Math.hypot(pos[3 * a] - pos[3 * b], pos[3 * a + 1] - pos[3 * b + 1], pos[3 * a + 2] - pos[3 * b + 2]), d = l > fine ? differ(a, b) : 0; let i = -1; if (l > fine && (d > 0.13 || l > far)) { i = pos.length / 3; for (let q = 0; q < 3; q++) { pos.push((pos[3 * a + q] + pos[3 * b + q]) / 2); was.push((was[3 * a + q] + was[3 * b + q]) / 2); } const x = nor[3 * a] + nor[3 * b], y = nor[3 * a + 1] + nor[3 * b + 1], z = nor[3 * a + 2] + nor[3 * b + 2], m = Math.hypot(x, y, z) || 1; nor.push(x / m, y / m, z / m); if (held) held.push((held[a] + held[b]) / 2); col.push(...colourAt(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2], x / m, y / m, z / m)); halved++; } mids.set(k, i); return i; };
    for (let t = 0; t < idx.length; t += 3) { const v = [idx[t], idx[t + 1], idx[t + 2]], m = [mid(v[0], v[1]), mid(v[1], v[2]), mid(v[2], v[0])], n0 = m.filter(q => q >= 0).length; if (!n0) out.push(...v); else if (n0 === 3) out.push(v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2]); else if (n0 === 1) { const k = m.findIndex(q => q >= 0), a = v[k], b = v[(k + 1) % 3], e = v[(k + 2) % 3]; out.push(a, m[k], e, m[k], b, e); } else { const k = m.findIndex(q => q < 0), a = v[k], b = v[(k + 1) % 3], e = v[(k + 2) % 3], be = m[(k + 1) % 3], ea = m[(k + 2) % 3]; out.push(a, b, be, a, be, ea, ea, be, e); } }
    idx = out; if (!halved) break;
  }
  const total = pos.length / 3; for (let i = 0; i < total; i++) { const k = held ? smooth(0.3, 0.7, held[i]) : 0; for (let q = 0; q < 3; q++) col[3 * i + q] = Math.max(0, (0.013 + 0.987 * col[3 * i + q]) * lit[i]) * was[3 * i + q] * (1 - k) + was[3 * i + q] * k; }
  const put = (name: string, a: number[]) => g.setAttribute(name, new THREE.BufferAttribute(Float32Array.from(a), 3)); put('position', pos); put('normal', nor); put('color', col); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(idx), 1)); if (g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(2 * total), 2)); g.boundingBox = null; g.boundingSphere = null;
  if (held) g.setAttribute('inner', new THREE.BufferAttribute(Float32Array.from(held), 1)); g.deleteAttribute('own'); g.userData.painted = true;
  // The hairs of a marked coat ask for their colour where they are, and are shaded as the form under them is.
  if (!c.patterns.length) return undefined;
  shadingOf.set(g, Float32Array.from(was));
  return (p0, n0) => { const out = colourAt(p0.x, p0.y, p0.z, n0.x, n0.y, n0.z), light = lit.pop()!; return out.map(v => Math.max(0, (0.013 + 0.987 * v) * light)) as V3; };
}
