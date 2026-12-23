// The body under the feathers or the scales: masses melted into one another, read straight off along rays. geo.form does this for any
// shape by filling a grid; a bird or a fish is a sleeve round a line with a star of a head at its end, so its skin can be found by going out
// from the line until the flesh ends, which takes a hundredth of the time, comes in rows that feathers and scales can be laid on, and says
// of any place how far it is from the skin.
import * as THREE from 'three';
import { clamp, type V3 } from './words.ts';

/** One mass: how far a place is from it, how softly it runs into the others, whether it is taken away, and the ball it lies in. */
interface Mass { d(x: number, y: number, z: number): number; k: number; cut: boolean; cx: number; cy: number; cz: number; R: number }
export interface Row { p: THREE.Vector3; n: THREE.Vector3 }

export class Flesh {
  private readonly list: Mass[] = [];
  private add(d: Mass['d'], k: number, cut: boolean, c: THREE.Vector3, R: number): this { this.list.push({ d, k, cut, cx: c.x, cy: c.y, cz: c.z, R: R + k }); return this; }
  /** An ellipsoid: its middle, its half sizes, and how it is turned. */
  ball(at: THREE.Vector3, size: V3, k: number, turn?: THREE.Quaternion, cut = false): this {
    const [a, b, c] = size, e = new THREE.Matrix4().makeRotationFromQuaternion(turn ?? new THREE.Quaternion()).elements, a2 = a * a, b2 = b * b, c2 = c * c, least = Math.min(a, b, c), { x: X, y: Y, z: Z } = at;
    return this.add((x, y, z) => { const px = x - X, py = y - Y, pz = z - Z, u = e[0] * px + e[1] * py + e[2] * pz, v = e[4] * px + e[5] * py + e[6] * pz, w = e[8] * px + e[9] * py + e[10] * pz, k0 = Math.sqrt((u * u) / a2 + (v * v) / b2 + (w * w) / c2), k1 = Math.sqrt((u * u) / (a2 * a2) + (v * v) / (b2 * b2) + (w * w) / (c2 * c2)); return k0 < 1e-3 ? -least : (k0 * (k0 - 1)) / k1; }, k, cut, at, Math.max(a, b, c));
  }
  /** A limb through points, as thick as is said at each: one number, or across and up for one that is flattened. */
  limb(path: THREE.Vector3[], r: (number | [number, number])[], k: number, up = new THREE.Vector3(0, 1, 0), cut = false): this {
    const n = path.length - 1, A = new Float64Array(n * 14), box = new THREE.Box3().setFromPoints(path), c = box.getCenter(new THREE.Vector3()); let big = 0;
    for (let i = 0; i < n; i++) { const p = path[i], u = path[i + 1].clone().sub(p), s = new THREE.Vector3().crossVectors(u, up); if (s.lengthSq() < 1e-12) s.set(1, 0, 0); s.normalize(); const [a0, b0] = [r[i]].flat().concat([r[i]].flat()) as number[], [a1, b1] = [r[i + 1]].flat().concat([r[i + 1]].flat()) as number[], o = i * 14; A.set([p.x, p.y, p.z, u.x, u.y, u.z, Math.max(u.lengthSq(), 1e-12), a0, a1 - a0, b0, b1 - b0, s.x, s.y, s.z], o); big = Math.max(big, a0, a1, b0, b1); }
    const R = Math.max(...path.map(p => p.distanceTo(c))) + big, round = !r.some(q => Array.isArray(q));
    return this.add((x, y, z) => {
      let best = 1e9; for (let o = 0; o < A.length; o += 14) { const px = x - A[o], py = y - A[o + 1], pz = z - A[o + 2]; let h = (px * A[o + 3] + py * A[o + 4] + pz * A[o + 5]) / A[o + 6]; h = h < 0 ? 0 : h > 1 ? 1 : h; const dx = px - A[o + 3] * h, dy = py - A[o + 4] * h, dz = pz - A[o + 5] * h, q = dx * dx + dy * dy + dz * dz, a = A[o + 7] + A[o + 8] * h; let d: number; if (round) d = Math.sqrt(q) - a; else { const b = A[o + 9] + A[o + 10] * h, s = dx * A[o + 11] + dy * A[o + 12] + dz * A[o + 13], s2 = s * s, r2 = Math.max(0, q - s2), k0 = Math.sqrt(s2 / (a * a) + r2 / (b * b)), k1 = Math.sqrt(s2 / (a ** 4) + r2 / (b ** 4)); d = k0 < 1e-3 ? -Math.min(a, b) : (k0 * (k0 - 1)) / k1; } if (d < best) best = d; } return best;
    }, k, cut, c, R);
  }
  /** A body along a straight axis whose upper line, lower line and half width are curves of the way along it, 0 to 1. */
  trunk(o: THREE.Vector3, A: THREE.Vector3, U: THREE.Vector3, long: number, top: (t: number) => number, bottom: (t: number) => number, half: (t: number) => number, k: number): this {
    const X = new THREE.Vector3().crossVectors(U, A).normalize(), N = 128, T = new Float64Array(N + 1), B = new Float64Array(N + 1), W = new Float64Array(N + 1); let big = 0; for (let i = 0; i <= N; i++) { T[i] = top(i / N); B[i] = bottom(i / N); W[i] = half(i / N); big = Math.max(big, T[i], B[i], W[i]); }
    const mid = o.clone().addScaledVector(A, long / 2);
    return this.add((x, y, z) => {
      const px = x - o.x, py = y - o.y, pz = z - o.z, a = (px * A.x + py * A.y + pz * A.z) / long, t = a < 0 ? 0 : a > 1 ? 1 : a, f = t * N, i = f | 0, j = i < N ? i + 1 : N, s = f - i, tp = T[i] + (T[j] - T[i]) * s, bt = B[i] + (B[j] - B[i]) * s, w = W[i] + (W[j] - W[i]) * s, h = px * U.x + py * U.y + pz * U.z - (tp - bt) / 2, b = (tp + bt) / 2, l = px * X.x + py * X.y + pz * X.z, off = (a - t) * long;
      const k0 = Math.sqrt((l * l) / (w * w) + (h * h) / (b * b)), k1 = Math.sqrt((l * l) / w ** 4 + (h * h) / b ** 4), d = k0 < 1e-3 ? -Math.min(w, b) : (k0 * (k0 - 1)) / k1; return off === 0 ? d : Math.hypot(Math.max(d, 0), off) + Math.min(d, 0) * 0.2;
    }, k, false, mid, long / 2 + big);
  }
  /** Takes away everything beyond a flat face within a ball, so that a snout ends where a bill begins. */
  shear(o: THREE.Vector3, n: THREE.Vector3, r: number, k = 0): this { return this.add((x, y, z) => { const a = -((x - o.x) * n.x + (y - o.y) * n.y + (z - o.z) * n.z), b = Math.hypot(x - o.x, y - o.y, z - o.z) - r; return Math.max(a, b); }, k, true, o, r); }
  /** How far a place is outside the skin; less than nothing inside. */
  at(x: number, y: number, z: number): number {
    let d = 1e3; for (const m of this.list) { const near = Math.hypot(x - m.cx, y - m.cy, z - m.cz) - m.R; if (m.cut ? near > 0 : near > d) continue; const q = m.d(x, y, z), k = m.k; if (m.cut) { const n = -d, h = k > 0 ? Math.max(k - Math.abs(n - q), 0) / k : 0; d = -(Math.min(n, q) - (h * h * k) / 4); } else { const h = k > 0 ? Math.max(k - Math.abs(d - q), 0) / k : 0; d = Math.min(d, q) - (h * h * k) / 4; } } return d;
  }
  /** The way out of the skin at a place on or near it. */
  out(p: THREE.Vector3, e = 0.004): THREE.Vector3 { const d = this.at(p.x, p.y, p.z), n = new THREE.Vector3(this.at(p.x + e, p.y, p.z) - d, this.at(p.x, p.y + e, p.z) - d, this.at(p.x, p.y, p.z + e) - d); return n.lengthSq() > 1e-18 ? n.normalize() : n.set(0, 1, 0); }
  /** A place brought onto the skin, with the way out there. */
  onto(p: THREE.Vector3, lift = 0): Row { const q = p.clone(); let n = this.out(q); for (let i = 0; i < 2; i++) { q.addScaledVector(n, -this.at(q.x, q.y, q.z)); if (!i) n = this.out(q); } n = this.out(q); q.addScaledVector(n, lift); return { p: q, n }; }
  /** Out from a place inside along a way: how far the flesh goes. Where it does not end within `far` (a neck runs off that way) it is `else0`. */
  exit(o: THREE.Vector3, d: THREE.Vector3, far: number, else0: number): number {
    let r = far, f = this.at(o.x + d.x * r, o.y + d.y * r, o.z + d.z * r); if (f < 0) return else0; let was = r;
    for (let i = 0; i < 28; i++) { was = r; r -= Math.max(f * 0.8, far * 0.004); if (r <= 0) return 0; f = this.at(o.x + d.x * r, o.y + d.y * r, o.z + d.z * r); if (f < far * 2e-4) break; } if (f < 0) for (let i = 0; i < 5; i++) { const m = (r + was) / 2; if (this.at(o.x + d.x * m, o.y + d.y * m, o.z + d.z * m) < 0) r = m; else was = m; } return r;
  }
}

/** A line with a way up at every place of it: what a sleeve is drawn round. */
export interface Line { p: THREE.Vector3; t: THREE.Vector3; up: THREE.Vector3; side: THREE.Vector3; r: number }
/** The line through points, read at n + 1 even places, its way up carried along so that it never turns over. */
export function lineOf(points: THREE.Vector3[], up: THREE.Vector3, r: (f: number) => number, n: number): Line[] {
  const c = points.length > 2 ? new THREE.CatmullRomCurve3(points, false, 'centripetal') : new THREE.LineCurve3(points[0], points[1]), out: Line[] = [], u = up.clone(), was = new THREE.Vector3(), q = new THREE.Quaternion(); for (let i = 0; i <= n; i++) { const f = i / n, p = c.getPointAt(f), t = c.getTangentAt(f).normalize(); if (i) u.applyQuaternion(q.setFromUnitVectors(was, t)); was.copy(t); u.addScaledVector(t, -u.dot(t)); if (u.lengthSq() < 1e-8) u.set(0, 0, 1).addScaledVector(t, -t.z); u.normalize(); out.push({ p, t, up: u.clone(), side: new THREE.Vector3().crossVectors(u, t).normalize(), r: r(f) }); } return out;
}
/** A line between its read places: the frame at a share of the way along. */
export function onLine(l: Line[], q: number): Line { const f = Math.max(0, Math.min(1, q)) * (l.length - 1), i = Math.min(l.length - 2, Math.floor(f)), t = f - i, a = l[i], b = l[i + 1]; return { p: a.p.clone().lerp(b.p, t), t: a.t.clone().lerp(b.t, t).normalize(), up: a.up.clone().lerp(b.up, t).normalize(), side: a.side.clone().lerp(b.side, t).normalize(), r: a.r + (b.r - a.r) * t }; }
/** The skin round a line, ring by ring: `m` places to a ring, the first straight up. */
export function sleeve(f: Flesh, line: Line[], m: number): { rings: THREE.Vector3[][]; normals: THREE.Vector3[][] } {
  const rings = line.map(l => Array.from({ length: m }, (_, j) => { const a = (j / m) * Math.PI * 2, d = l.up.clone().multiplyScalar(Math.cos(a)).addScaledVector(l.side, Math.sin(a)); return l.p.clone().addScaledVector(d, f.exit(l.p, d, l.r * 2.1, l.r)); })); return { rings, normals: rings.map(r => r.map(p => f.out(p))) };
}
/** Rings joined to a closed skin. `turned`: the rings run the other way round. */
export function skinOf(rings: THREE.Vector3[][], normals: THREE.Vector3[][], ends = true): THREE.BufferGeometry {
  const m = rings[0].length, pos: number[] = [], nor: number[] = [], idx: number[] = []; rings.forEach((r, i) => r.forEach((p, j) => { pos.push(p.x, p.y, p.z); const n = normals[i][j]; nor.push(n.x, n.y, n.z); }));
  const k = rings.length >> 1, a = rings[k][0], b = rings[k][1], c = rings[Math.min(rings.length - 1, k + 1)][0], way = b.clone().sub(a).cross(c.clone().sub(a)).dot(normals[k][0]) > 0; for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < m; j++) { const p = i * m + j, q = i * m + ((j + 1) % m), s = p + m, t = q + m; if (way) idx.push(p, q, s, q, t, s); else idx.push(p, s, q, q, s, t); }
  if (ends) for (const [i, first] of [[0, true], [rings.length - 1, false]] as const) { const o = pos.length / 3, mid = rings[i].reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(m), n = mid.clone().sub(rings[first ? 1 : i - 1].reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(m)).normalize(); pos.push(mid.x, mid.y, mid.z); nor.push(n.x, n.y, n.z); for (let j = 0; j < m; j++) { const p = i * m + j, q = i * m + ((j + 1) % m); if (first === way) idx.push(o, q, p); else idx.push(o, p, q); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
/** The skin about a middle, as the rings of a globe whose axis is `ahead`. */
export function star(f: Flesh, o: THREE.Vector3, ahead: THREE.Vector3, up: THREE.Vector3, r: number, rings: number, m: number, from = 0.02, to = Math.PI - 0.02): { rings: THREE.Vector3[][]; normals: THREE.Vector3[][] } {
  const side = new THREE.Vector3().crossVectors(up, ahead).normalize(), out: THREE.Vector3[][] = []; for (let i = 0; i <= rings; i++) { const a = from + ((to - from) * i) / rings; out.push(Array.from({ length: m }, (_, j) => { const b = (j / m) * Math.PI * 2, d = ahead.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a) * Math.cos(b)).addScaledVector(side, Math.sin(a) * Math.sin(b)); return o.clone().addScaledVector(d, f.exit(o, d, r * 1.9, r * 0.8)); })); } return { rings: out, normals: out.map(q => q.map(p => f.out(p, r * 0.012))) };
}
void clamp;
