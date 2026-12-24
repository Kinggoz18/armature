// Snow that lies deep. It is a surface of its own over the land: blown into long low drifts, heaped against what stands in its way, no deeper at somebody than their
// knees, cut down to the ground where a road was cleared and thrown up in banks beside that, and trodden where somebody came through.
import * as THREE from 'three';
import { clamp, lerp, smooth, type Noise, type V2 } from './tools.ts';

/** What stands in it: its outline seen from above (from x, to x, from z, to z), how deep the snow may be about it, and whether the wind heaps it there. */
export interface InSnow { box: [number, number, number, number]; most: number; wall: boolean; /** It is buried: how high the snow is heaped over and about it, in metres. */ heap?: number }
/** Where it was cleared or trodden: what is left of it there, as a share, and how high what was taken out is thrown up beside it, in metres. */
export interface Cut { field: Field; left: number; bank: number }

/** How far a place is from the edge of an area, below 0 inside it: painted from outlines and lines, then measured from square to square. */
export class Field {
  readonly n: number; private readonly cell: number; private readonly x0: number; private readonly z0: number; private readonly on: Uint8Array; private d: Float32Array | null = null; any = false;
  constructor(mid: V2, wide: number, cell = 0.22) { this.n = Math.min(900, Math.ceil(wide / cell)); this.cell = wide / this.n; this.x0 = mid[0] - wide / 2; this.z0 = mid[1] - wide / 2; this.on = new Uint8Array(this.n * this.n); }
  private set(i: number, j: number): void { if (i >= 0 && j >= 0 && i < this.n && j < this.n) { this.on[j * this.n + i] = 1; this.any = true; } }
  /** Along a line, so far to each side. */
  line(l: readonly V2[], half: number): void { const c = this.cell, r = Math.ceil(half / c); for (let k = 0; k + 1 < l.length; k++) { const [a, b] = [l[k], l[k + 1]], long = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(long / (0.5 * c))); for (let q = 0; q <= m; q++) { const x = lerp(a[0], b[0], q / m), z = lerp(a[1], b[1], q / m), I = Math.floor((x - this.x0) / c), J = Math.floor((z - this.z0) / c); if (I < -r || J < -r || I > this.n + r || J > this.n + r) continue; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.hypot(i, j) * c <= half) this.set(I + i, J + j); } } }
  /** All that a mesh covers, seen from above. */
  mesh(m: THREE.Mesh): void {
    const P = m.geometry.getAttribute('position'), I = m.geometry.index, v = new THREE.Vector3(), c = this.cell, at = (i: number): V2 => { v.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(m.matrixWorld); return [(v.x - this.x0) / c - 0.5, (v.z - this.z0) / c - 0.5]; }; m.updateWorldMatrix(true, false);
    for (let i = 0, n = I ? I.count : P.count; i + 2 < n; i += 3) { const [a, b, q] = [at(i), at(i + 1), at(i + 2)], u0 = Math.max(0, Math.floor(Math.min(a[0], b[0], q[0]))), u1 = Math.min(this.n - 1, Math.ceil(Math.max(a[0], b[0], q[0]))), w0 = Math.max(0, Math.floor(Math.min(a[1], b[1], q[1]))), w1 = Math.min(this.n - 1, Math.ceil(Math.max(a[1], b[1], q[1]))), D = (b[0] - a[0]) * (q[1] - a[1]) - (q[0] - a[0]) * (b[1] - a[1]); if (Math.abs(D) < 1e-6) continue; for (let w = w0; w <= w1; w++) for (let u = u0; u <= u1; u++) { const s = ((u - a[0]) * (q[1] - a[1]) - (q[0] - a[0]) * (w - a[1])) / D, t = ((b[0] - a[0]) * (w - a[1]) - (u - a[0]) * (b[1] - a[1])) / D; if (s >= -0.02 && t >= -0.02 && s + t <= 1.02) this.set(u, w); } }
  }
  private measured(): Float32Array {
    if (this.d) return this.d; const { n, on, cell } = this, run = (inside: 0 | 1): Float32Array => { const d = new Float32Array(n * n).fill(1e4), g = Math.SQRT2; for (let i = 0; i < d.length; i++) if (on[i] === inside) d[i] = 0; const near = (k: number, q: number, w: number): void => { if (d[q] + w < d[k]) d[k] = d[q] + w; };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (i) near(k, k - 1, 1); if (j) near(k, k - n, 1); if (i && j) near(k, k - n - 1, g); if (j && i < n - 1) near(k, k - n + 1, g); } for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) { const k = j * n + i; if (i < n - 1) near(k, k + 1, 1); if (j < n - 1) near(k, k + n, 1); if (i < n - 1 && j < n - 1) near(k, k + n + 1, g); if (j < n - 1 && i) near(k, k + n - 1, g); } return d; };
    const out = run(1), into = run(0); for (let i = 0; i < out.length; i++) out[i] = (out[i] > 0 ? out[i] - 0.5 : 0.5 - into[i]) * cell; return (this.d = out);
  }
  edge(x: number, z: number): number { const d = this.measured(), n = this.n, u = clamp((x - this.x0) / this.cell - 0.5, 0, n - 1.001), w = clamp((z - this.z0) / this.cell - 0.5, 0, n - 1.001), i = Math.floor(u), j = Math.floor(w), s = u - i, t = w - j, k = j * n + i; return lerp(lerp(d[k], d[k + 1], s), lerp(d[k + n], d[k + n + 1], s), t); }
}

/** How deep it is at a place. `wind`: which way it blew; `reach`: how far from `mid` it lies so deep, for further off nobody can tell. */
export function depths(o: { depth: number; wind: V2; mid: V2; reach: number; in: readonly InSnow[]; cuts: readonly Cut[]; noise: Noise }): (x: number, z: number) => number {
  const { depth: D, wind: [wx, wz], noise: n, mid } = o, long = 7 + 9 * D, wide = 3.5 + 4.5 * D; return (x, z) => {
    const away = Math.hypot(x - mid[0], z - mid[1]), whole = smooth(o.reach, 0.55 * o.reach, away); if (whole <= 0) return -0.03; const a = x * wx + z * wz, b = z * wx - x * wz, crest = n.at(a / (0.45 * long) + 9, b / (1.6 * wide) + 2); let d = D * (0.82 + 0.5 * n.sum(a / long, b / wide, 3) + 0.3 * Math.max(0, crest - 0.1)); d = Math.max(0.3 * D, d);
    // What is buried has a drift over it, and whoever digs there stands where it is dug away.
    for (const q of o.in) if (q.heap) { const e = Math.hypot(Math.max(q.box[0] - x, 0, x - q.box[1]), Math.max(q.box[2] - z, 0, z - q.box[3])); if (e < 5) d = Math.max(d, q.heap * (0.88 + 0.3 * n.at(x / 1.3 + 3, z / 1.3) + 0.1 * n.at(x / 0.5, z / 0.5)) * Math.exp(-((Math.max(0, e - 0.2) / 1.5) ** 2))); }
    for (const q of o.in) { if (q.heap) continue; const e = Math.hypot(Math.max(q.box[0] - x, 0, x - q.box[1]), Math.max(q.box[2] - z, 0, z - q.box[3])); if (e > 4 + 3 * D) continue; if (q.wall) d *= 1 + 0.6 * Math.exp(-(((e - 0.75) / 0.8) ** 2)); else if (d > q.most) d = lerp(q.most, d, smooth(0.12, 0.7 + 2.2 * D, e)); }
    for (const c of o.cuts) { const e = c.field.edge(x, z); if (e > 4) continue; const lump = 0.72 + 0.55 * n.at(x / 1.1 + 5, z / 1.1) + 0.3 * n.at(x / 0.34, z / 0.34 + 5); if (c.bank) d += c.bank * Math.max(0.2, lump) * Math.exp(-(((e - 0.62) / 0.46) ** 2)); d *= lerp(c.left, 1, smooth(-0.1, 0.36, e + 0.1 * n.at(x / 0.4, z / 0.4))); if (c.left < 0.02 && e < -0.12) d = Math.min(d, -0.04); }
    return d * whole - 0.03 * (1 - whole); };
}
