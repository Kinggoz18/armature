// What some bodies carry besides flesh and hair: plates that overlap like tiles, plates that stand, spines, a shell; and wings of skin.
// Each is laid on the body that is there: rays from outside find the skin and the way it faces, so that nothing floats and nothing sinks.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { Mass } from '../geo/form.ts';
import type { Bones, V3 } from './bones.ts';
import { chance } from './hair.ts';

export const ARMOURS = ['scutes', 'plates', 'spines', 'shell', 'ridge', 'quills'] as const;
export interface Armour { kind: (typeof ARMOURS)[number]; /** One of them, as a share of the height. */ size: number; color: string; /** Rows across, for scutes. */ rows: number; /** How far down the sides, 0 to 1. */ reach: number }
export const WINGS = ['spread', 'raised', 'folded'] as const;
export interface Wings { span: number; color: string; hold: (typeof WINGS)[number] }

class Build { readonly pos: number[] = []; readonly col: number[] = []; readonly index: number[] = [];
  /** A shield: domed, its edge turned down, thicker in the middle; `X` across, `Y` the way its point goes, `Z` out. */
  shield(at: THREE.Vector3, X: THREE.Vector3, Y: THREE.Vector3, Z: THREE.Vector3, w: number, l: number, thick: number, c: THREE.Color, keel: number, point: number): void {
    const o = this.pos.length / 3, A = 12, R = 4; const put = (x: number, y: number, z: number, s: number) => { const p = at.clone().addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(Z, z); this.pos.push(p.x, p.y, p.z); this.col.push(c.r * s, c.g * s, c.b * s); }; put(0, 0, thick * (1 + keel), 1.12);
    for (let r = 1; r <= R; r++) for (let a = 0; a < A; a++) { const q = (a / A) * 2 * Math.PI, k = r / R, sq = 1 / Math.max(Math.abs(Math.cos(q)), Math.abs(Math.sin(q))) ** 0.62, y = Math.sin(q), tip = y > 0 ? 1 + point * y ** 3 : 1, rim = r === R; put(Math.cos(q) * w * k * sq * (y > 0 ? 1 - 0.3 * point * y : 1), y * l * k * sq * tip, rim ? -thick * 0.9 : thick * (1 - 0.55 * k ** 3 + keel * Math.max(0, 1 - Math.abs(Math.cos(q)) * 2.4) * (1 - k * 0.4)), rim ? 0.42 : 1.05 - 0.32 * k ** 2); }
    for (let a = 0; a < A; a++) { const b = (a + 1) % A; this.index.push(o, o + 1 + a, o + 1 + b); for (let r = 0; r < R - 1; r++) { const p = o + 1 + r * A + a, q = o + 1 + r * A + b; this.index.push(p, p + A, q, q, p + A, q + A); } }
  }
  done(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.index); g.computeVertexNormals(); return g; }
}
/** A line that armour runs along, the trunk's or a tail's: the middle of the body at a share of its length, and which way is up and back there. */
export interface Line { at(f: number): THREE.Vector3; up(f: number): THREE.Vector3; back(f: number): THREE.Vector3; length: number; /** Half the body's width there. */ half(f: number): number; /** And its depth. */ deep(f: number): number; /** How large what lies there is, beside the rest. */ scale(f: number): number; /** Where the first of them is. */ from?: number }
export function trunkLine(b: Bones, H: number, D: number, W: number, L: number): Line {
  const top = H * (1 + b.build.trunk.rump), back = b.ahead.clone().negate(), z = (f: number) => L * (0.47 - 0.97 * f);
  return { at: f => b.trunk(z(f), top + (H - top) * (1 - f) - 0.45 * D), up: () => b.up.clone(), back: () => back.clone(), length: L, from: 0.07, half: () => W / 2, deep: () => D, scale: f => 0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, 0.14 + f * 0.8)) };
}
export function tailLine(c: THREE.CatmullRomCurve3, r: number): Line { const X = new THREE.Vector3(1, 0, 0); return { at: f => c.getPointAt(f), up: f => new THREE.Vector3().crossVectors(X, c.getTangentAt(f)).normalize(), back: f => c.getTangentAt(f), length: c.getLength(), half: f => r * (1.6 - 1.4 * f), deep: f => r * (3.2 - 2.8 * f), scale: f => Math.max(0.16, 0.7 - 0.58 * f) }; }
export function armourOn(skin: THREE.BufferGeometry, line: Line, m: Armour, H: number, D: number, seed: number, strands: (l: { path: V3[]; r: number[]; color: number }[], o: { sides: number; steps: number }) => THREE.BufferGeometry): THREE.BufferGeometry | null {
  const bvh = new MeshBVH(skin.clone(), { indirect: true }), P = skin.getAttribute('position'), I = skin.index!, rnd = chance(seed + 71), base = new THREE.Color(m.color), X = new THREE.Vector3(1, 0, 0), size = m.size * H, out = new Build(), L = line.length;
  // The skin above a place along the line, `a` degrees down its side: a ray from outside, so that nothing floats and nothing sinks.
  const find = (f: number, a: number): { p: THREE.Vector3; n: THREE.Vector3 } | null => { const g = Math.max(0, Math.min(1, f)), q = THREE.MathUtils.degToRad(a), mid = line.at(g), way = line.up(g).multiplyScalar(Math.cos(q)).addScaledVector(X, Math.sin(q)), hit = bvh.raycastFirst(new THREE.Ray(mid.clone().addScaledVector(way, H * 2), way.clone().negate()), THREE.DoubleSide); if (!hit || hit.point.distanceTo(mid) > 1.7 * Math.max(line.half(g), 0.52 * line.deep(g))) return null; const v = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(P, I.getX(3 * hit.faceIndex! + k))), n = v[1].sub(v[0]).cross(v[2].sub(v[0])).normalize(); if (n.dot(way) < 0) n.negate(); return { p: hit.point.clone(), n: n.lerp(way, 0.4).normalize() }; };
  // How far apart they stand follows their size, which is less towards either end.
  const stations = (step: number): number[] => { const s: number[] = []; let f = line.from ?? 0.01; while (f <= 0.995 && s.length < 90) { s.push(f); f += (step * size * line.scale(f)) / L; } return s; };
  if (m.kind === 'spines' || m.kind === 'ridge') {
    const list: { path: V3[]; r: number[]; color: number }[] = []; stations(m.kind === 'ridge' ? 0.42 : 0.72).forEach((f, i) => { const at = find(f, 0); if (!at) return; const h = size * line.scale(f) * (0.9 + 0.2 * rnd(i)), back = line.back(f); list.push({ path: [at.p.clone().addScaledVector(at.n, -h * 0.1), at.p.clone().addScaledVector(at.n, h * 0.5).addScaledVector(back, h * 0.14), at.p.clone().addScaledVector(at.n, h).addScaledVector(back, h * 0.5)].map(p => p.toArray() as V3), r: [h * 0.2, h * 0.13, h * 0.012], color: base.clone().multiplyScalar(0.8 + 0.35 * rnd(i + 50)).getHex() }); });
    return list.length ? strands(list, { sides: 9, steps: 9 }) : null;
  }
  if (m.kind === 'plates') {
    // Two rows that stand, each plate between two of the other row.
    stations(0.46).forEach((f, i) => { const s = i % 2 ? 1 : -1, at = find(f, s * 7); if (!at) return; const h = size * line.scale(f), ahead = line.back(f).negate(), Y = at.n.clone().addScaledVector(X, s * 0.12).normalize(), Z = new THREE.Vector3().crossVectors(ahead, Y).normalize().multiplyScalar(s), Xa = new THREE.Vector3().crossVectors(Y, Z).normalize(), c = base.clone().multiplyScalar(0.82 + 0.3 * rnd(i)); for (const side of [1, -1]) out.shield(at.p.clone().addScaledVector(Y, h * 0.42), Xa.clone().multiplyScalar(side), Y, Z.clone().multiplyScalar(side), h * 0.36, h * 0.5, h * 0.05, c, 0.5, 0.55); });
    return out.pos.length ? out.done() : null;
  }
  const lay = (f: number, a: number, w: number, l: number, thick: number, c: THREE.Color, keel: number, point: number, lean: number, off: number) => { const at = find(f, a); if (!at) return; const back = line.back(f), Xa = new THREE.Vector3().crossVectors(back, at.n).normalize(), Y = new THREE.Vector3().crossVectors(at.n, Xa).normalize(), Z = at.n.clone().addScaledVector(Y, -lean).normalize(), Yt = new THREE.Vector3().crossVectors(Z, Xa).normalize(); out.shield(at.p.clone().addScaledVector(at.n, off), Xa, Yt, Z, w, l, thick, c, keel, point); };
  if (m.kind === 'shell') {
    // A dome over the trunk, of large shields that meet.
    const N = 5; for (let i = 0; i < N; i++) for (let k = 0; k < 5; k++) lay((i + (k % 2 ? 0.5 : 0) + 0.35) / N, (k - 2) * 38, line.half(0.5) * 0.54, L * 0.12, 0.07 * D, base.clone().multiplyScalar(0.78 + 0.4 * rnd(i * 5 + k)), 0.35, 0, 0, 0.07 * D);
    return out.pos.length ? out.done() : null;
  }
  // Scutes: from the tail forward, so that each lies over the one behind it, wide in the middle and smaller down the sides.
  const rows = Math.max(1, m.rows | 1), span = 96 * m.reach; stations(0.8).reverse().forEach((f, i) => { const s = size * line.scale(f); for (let k = 0; k < rows; k++) { const u = rows === 1 ? 0 : (k / (rows - 1)) * 2 - 1, k2 = 1 - 0.34 * Math.abs(u) ** 1.5, arc = (((span * 2 * Math.PI) / 180) * line.half(f)) / Math.max(1, rows - 1); lay(f + (k % 2 ? (0.4 * s) / L : 0), u * span, Math.max(arc * 0.62, s * 0.3 * k2), s * 0.56 * k2, s * 0.06, base.clone().multiplyScalar((0.76 + 0.4 * rnd(i * rows + k)) * (1.05 - 0.2 * Math.abs(u))), 0.9 * (1 - Math.abs(u) * 0.6), 0.35, 0.2, s * 0.045); } });
  return out.pos.length ? out.done() : null;
}

/** Quills all over the back and the sides: each a cone in the bands such hairs have, dark where it stands in the skin, pale, dark again before the tip. They lie the way the coat lies and stand up out of it, no two quite alike. */
export function quillsOn(skin: THREE.BufferGeometry, bears: (p: THREE.Vector3, n: THREE.Vector3) => number, long: number, color: string, seed: number, most = 2600): THREE.BufferGeometry | null {
  const P = skin.getAttribute('position'), N = skin.getAttribute('normal'), lie = skin.getAttribute('lie'), I = skin.index!, tris = I.count / 3, rnd = chance(seed + 91), v = [0, 1, 2].map(() => new THREE.Vector3()), sums = new Float64Array(tris), c = new THREE.Vector3(), n = new THREE.Vector3(), one = new THREE.Vector3(); let area = 0;
  for (let t = 0; t < tris; t++) { v.forEach((q, k) => q.fromBufferAttribute(P, I.getX(3 * t + k))); c.copy(v[0]).add(v[1]).add(v[2]).divideScalar(3); n.copy(v[1]).sub(v[0]).cross(one.copy(v[2]).sub(v[0])); const a = n.length() / 2; if (a > 1e-14) area += a * Math.max(0, Math.min(1, bears(c, n.normalize()))); sums[t] = area; } if (area < 1e-10) return null;
  const count = Math.min(most, Math.round((area / (long * 0.15) ** 2) * 1.1)), base = new THREE.Color(color), pale = base.clone().lerp(new THREE.Color('#efe3c8'), 0.5), dark = base.clone().multiplyScalar(0.26), pos: number[] = [], col: number[] = [], nor: number[] = [], idx: number[] = [], at = new THREE.Vector3(), way = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), rings: [number, number, THREE.Color][] = [[-0.06, 0.75, dark], [0.22, 1, pale], [0.6, 0.86, pale], [0.76, 0.62, dark], [0.9, 0.34, dark], [1, 0.03, pale]];
  for (let i = 0; i < count; i++) {
    const r = ((i + rnd(i)) / count) * area; let lo = 0, hi = tris - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (sums[m] < r) lo = m + 1; else hi = m; } let a = rnd(i + 7919), b = rnd(i + 15013); if (a + b > 1) { a = 1 - a; b = 1 - b; } const w = [1 - a - b, a, b]; at.set(0, 0, 0); n.set(0, 0, 0); way.set(0, 0, 0);
    for (let k = 0; k < 3; k++) { const q = I.getX(3 * lo + k); at.addScaledVector(one.fromBufferAttribute(P, q), w[k]); n.addScaledVector(one.fromBufferAttribute(N, q), w[k]); if (lie) way.addScaledVector(one.fromBufferAttribute(lie, q), w[k]); } n.normalize(); if (!lie) way.set(0, 0, -1).addScaledVector(n, n.z);
    way.normalize().multiplyScalar(0.62).addScaledVector(n, 0.62 + 0.3 * rnd(i + 5)).add(one.set(rnd(i + 11) - 0.5, rnd(i + 12) - 0.5, rnd(i + 13) - 0.5).multiplyScalar(0.62)).normalize(); X.crossVectors(way, Math.abs(way.y) > 0.9 ? one.set(1, 0, 0) : one.set(0, 1, 0)).normalize(); Y.crossVectors(way, X); const l = long * (0.72 + 0.5 * rnd(i + 3)), thick = long * 0.034, o = pos.length / 3, tone = 0.8 + 0.4 * rnd(i + 21);
    for (const [f, q, k] of rings) for (let s = 0; s < 3; s++) { const g = (s / 3) * 6.2832, x = Math.cos(g), y = Math.sin(g); pos.push(...[0, 1, 2].map(e => at.getComponent(e) + way.getComponent(e) * l * f + (X.getComponent(e) * x + Y.getComponent(e) * y) * thick * q)); nor.push(...[0, 1, 2].map(e => (X.getComponent(e) * x + Y.getComponent(e) * y) * 0.8 + n.getComponent(e) * 0.6)); const d = tone * (f < 0.1 ? 0.6 : 1); col.push(k.r * d, k.g * d, k.b * d); }
    for (let q = 0; q < rings.length - 1; q++) for (let s = 0; s < 3; s++) { const e = o + 3 * q + s, f = o + 3 * q + ((s + 1) % 3); idx.push(e, f, e + 3, f, f + 3, e + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
/** Wings of skin: an arm, a hand of four long fingers, and a membrane that hangs between them and from the flank. */
export function wingsOf(b: Bones, w: Wings, H: number, D: number, W: number, L: number): { bones: Mass[]; skin: THREE.BufferGeometry } {
  const bones: Mass[] = [], pos: number[] = [], col: number[] = [], index: number[] = [], c = new THREE.Color(w.color), half = (w.span * H) / 2, r = 0.028 * H + half * 0.012;
  for (const s of [1, -1]) {
    const root = b.trunk(0.24 * L, H - 0.14 * D, s * 0.36 * W), back = b.ahead.clone().negate(), up = b.up, X = new THREE.Vector3(s, 0, 0), go = (x: number, y: number, z: number) => root.clone().addScaledVector(X, x * half).addScaledVector(up, y * half).addScaledVector(back, z * half);
    const [elbow, wrist, tips, foot] = w.hold === 'folded' ? [go(0.06, 0.12, 0.26), go(0.1, 0.26, -0.02), [go(0.12, 0.1, 0.86), go(0.11, 0.02, 0.8), go(0.1, -0.06, 0.7), go(0.08, -0.12, 0.58)], b.trunk(-0.24 * L, H - 0.3 * D, s * 0.4 * W)] : w.hold === 'raised' ? [go(0.2, 0.26, 0.1), go(0.34, 0.6, -0.02), [go(0.62, 1.02, 0.2), go(0.78, 0.7, 0.42), go(0.74, 0.36, 0.58), go(0.52, 0.1, 0.62)], b.trunk(-0.26 * L, H - 0.26 * D, s * 0.36 * W)] : [go(0.27, 0.12, 0.1), go(0.52, 0.3, -0.06), [go(1, 0.22, 0.12), go(0.92, 0.04, 0.42), go(0.72, -0.05, 0.62), go(0.46, -0.08, 0.68)], b.trunk(-0.26 * L, H - 0.26 * D, s * 0.36 * W)];
    const v = (p: THREE.Vector3) => p.toArray() as V3; bones.push({ path: [v(root.clone().addScaledVector(X, -0.12 * W)), v(elbow), v(wrist)], r: [r * 1.9, r * 1.2, r * 0.9], blend: r }); const knuckle = (t: THREE.Vector3, k: number) => wrist.clone().lerp(t, k).addScaledVector(up, half * 0.045 * Math.sin(Math.PI * k)); for (const t of tips) bones.push({ path: [v(wrist), v(knuckle(t, 0.35)), v(knuckle(t, 0.7)), v(t)], r: [r * 0.72, r * 0.5, r * 0.36, r * 0.12], blend: r * 0.4 }); bones.push({ path: [v(wrist), v(wrist.clone().addScaledVector(b.ahead, r * 3).addScaledVector(up, r * 1.4))], r: [r * 0.5, r * 0.06], color: 0x2a221c });
    // The membrane, panel by panel: between two fingers, and from the last finger to the flank. Its free edge is drawn in, and it sags.
    const ribs = [...tips.map(t => (k: number) => knuckle(t, k)), (k: number) => elbow.clone().lerp(foot, k)]; const arm = (k: number) => (k < 0.5 ? wrist.clone().lerp(elbow, k * 2) : elbow.clone());
    for (let p = 0; p < ribs.length - 1; p++) { const o = pos.length / 3, U = 9, V = 12, last = p === ribs.length - 2; for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { const u = i / U, k = j / V, deep = 1 - 0.2 * Math.sin(Math.PI * u) * (w.hold === 'folded' ? 0.3 : 1), a = ribs[p](k * deep), e = last ? arm(1).lerp(foot, 0).lerp(ribs[p + 1](k * deep), 1) : ribs[p + 1](k * deep), q = a.lerp(e, u); if (last && k * deep < 1) { const from = wrist.clone().lerp(elbow, u); q.copy(from.lerp(tips[tips.length - 1].clone().lerp(foot, u), k * deep)); } q.addScaledVector(up, -half * 0.05 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, k * 1.1))); pos.push(q.x, q.y, q.z); const f = 0.62 + 0.34 * Math.sin(Math.PI * u) + 0.12 * k; col.push(c.r * f, c.g * f * 0.97, c.b * f * 0.95); }
      for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const q = o + i * (V + 1) + j, t = q + V + 1; index.push(q, q + 1, t, t, q + 1, t + 1); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals(); return { bones, skin: g };
}
