// What the program itself put in the place: how low it hangs over every spot of the ground, so that grass comes up to an animal's feet and
// stops short of its belly, and the ground under it lies in its shade.
import * as THREE from 'three';
import { GROWN, LAID, SOFT, wholeOf } from '../marks.ts';
import { clamp, smooth } from './tools.ts';

/** What of a thing is of it and solid: not its hair or leaves, nor the path that was laid to its door. */
export const solids = (o: THREE.Object3D): THREE.Mesh[] => { const all: THREE.Mesh[] = [], l: THREE.Mesh[] = []; o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh || !m.visible || !m.geometry?.getAttribute('position')) return; all.push(m); if (!SOFT.has(m) && !LAID.has(m) && !GROWN.has(m)) l.push(m); }); return l.length ? l : all; };
/** How far it reaches. */
export const reachOf = (list: THREE.Object3D[]): THREE.Box3 => { const b = new THREE.Box3(); for (const o of list) for (const m of solids(o)) b.expandByObject(m); return b; };
/** Where one thing stands: what of it is lowest, all round, how high that is, and which thing it belongs to. */
export interface Foot { of: THREE.Object3D; box: THREE.Box3; tall: number }
export function footOf(o: THREE.Object3D): Foot | null {
  const l = solids(o), p = new THREE.Vector3(), whole = new THREE.Box3(); for (const m of l) whole.expandByObject(m); if (whole.isEmpty()) return null; const low = whole.min.y, tall = whole.max.y - low, over = low + 0.03 + 0.04 * Math.min(tall, 9), box = new THREE.Box3();
  for (const m of l) { if (new THREE.Box3().setFromObject(m).min.y > over) continue; const P = m.geometry.getAttribute('position'), step = Math.max(1, Math.floor(P.count / 40_000)); for (let i = 0; i < P.count; i += step) { p.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); if (p.y <= over) box.expandByPoint(p); } } if (box.isEmpty()) return null; box.min.y = low; return { of: wholeOf(o) ?? o, box, tall };
}

interface Over { x0: number; z0: number; cell: number; nx: number; nz: number; low: Float32Array; box: THREE.Box3 }
export class Things {
  readonly all: Over[] = []; readonly boxes: THREE.Box3[] = []; readonly feet: Foot[] = [];
  add(o: THREE.Object3D): void {
    const box = new THREE.Box3().setFromObject(o); if (box.isEmpty() || !Number.isFinite(box.min.x + box.max.x + box.min.z + box.max.z)) return; const s = box.getSize(new THREE.Vector3()), wide = Math.max(s.x, s.z, 1e-3), cell = clamp(wide / 72, 0.002, 0.4), nx = Math.min(400, Math.ceil(s.x / cell) + 2), nz = Math.min(400, Math.ceil(s.z / cell) + 2), g: Over = { x0: box.min.x - cell, z0: box.min.z - cell, cell, nx, nz, low: new Float32Array(nx * nz).fill(Infinity), box }, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    o.updateMatrixWorld(true); o.traverse(q => {
      const m = q as THREE.Mesh, P = m.geometry?.getAttribute('position'); if (!m.isMesh || !m.visible || !P) return; const I = m.geometry.index, n = (I ? I.count : P.count) / 3, step = Math.max(1, Math.floor(n / 60_000));
      for (let t = 0; t < n; t += step) { const at = (k: number) => (I ? I.getX(3 * t + k) : 3 * t + k); a.fromBufferAttribute(P, at(0)).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(P, at(1)).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(P, at(2)).applyMatrix4(m.matrixWorld); const e = Math.max(Math.hypot(b.x - a.x, b.z - a.z), Math.hypot(c.x - a.x, c.z - a.z), Math.hypot(c.x - b.x, c.z - b.z)), k = clamp(Math.ceil(e / cell), 1, 80);
        for (let i = 0; i <= k; i++) for (let j = 0; j <= k - i; j++) { const u = i / k, v = j / k, w = 1 - u - v, x = a.x * u + b.x * v + c.x * w, z = a.z * u + b.z * v + c.z * w, y = a.y * u + b.y * v + c.y * w, o2 = Math.floor((z - g.z0) / cell) * nx + Math.floor((x - g.x0) / cell); if (y < g.low[o2]) g.low[o2] = y; } }
    }); this.all.push(g); this.boxes.push(box); const f = footOf(o); if (f) this.feet.push(f);
  }
  /** The lowest thing over a place, within `about` metres of it. */
  over(x: number, z: number, about = 0): number {
    let y = Infinity; for (const g of this.all) { if (x < g.box.min.x - about - g.cell || x > g.box.max.x + about + g.cell || z < g.box.min.z - about - g.cell || z > g.box.max.z + about + g.cell) continue; const k = Math.min(14, Math.max(1, Math.round(about / g.cell))), i = Math.floor((x - g.x0) / g.cell), j = Math.floor((z - g.z0) / g.cell); for (let q = j - k; q <= j + k; q++) for (let p = i - k; p <= i + k; p++) if (p >= 0 && q >= 0 && p < g.nx && q < g.nz) y = Math.min(y, g.low[q * g.nx + p]); } return y;
  }
  /** How open to the sky the ground is beside and under what stands on it, 1 for quite open. */
  open(x: number, z: number, y: number): number {
    let o = 1; for (const g of this.all) { const s = g.box.getSize(new THREE.Vector3()), reach = 0.3 * Math.min(Math.max(s.x, s.z), s.y * 1.5); if (x < g.box.min.x - reach || x > g.box.max.x + reach || z < g.box.min.z - reach || z > g.box.max.z + reach) continue; let t = 0, n = 0; for (let k = 0; k < 13; k++) { const a = k * 2.4, d = reach * Math.sqrt(k / 13), i = Math.floor((x + Math.cos(a) * d - g.x0) / g.cell), j = Math.floor((z + Math.sin(a) * d - g.z0) / g.cell); n++; if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) continue; const h = g.low[j * g.nx + i]; if (h < Infinity) t += smooth(reach * 2.2, 0, h - y); } o *= 1 - 0.72 * Math.min(1, (t / n) * 1.5); } return o;
  }
}
/** Places taken by what was stood there: found by where they are. */
export class Taken {
  private readonly cell = 2; private readonly map = new Map<number, { x: number; z: number; r: number }[]>(); private most = 0;
  add(x: number, z: number, r: number): void { const k = (Math.floor(x / this.cell) + 5e5) * 1e6 + Math.floor(z / this.cell) + 5e5; (this.map.get(k) ?? this.map.set(k, []).get(k)!).push({ x, z, r }); this.most = Math.max(this.most, r); }
  /** How far a place is from the nearest edge of what is there, up to `reach`. */
  gap(x: number, z: number, reach: number): number { let g = reach; const n = Math.ceil((reach + this.most) / this.cell), i = Math.floor(x / this.cell), j = Math.floor(z / this.cell); for (let a = i - n; a <= i + n; a++) for (let b = j - n; b <= j + n; b++) { const l = this.map.get((a + 5e5) * 1e6 + b + 5e5); if (l) for (const p of l) { const d = Math.hypot(p.x - x, p.z - z) - p.r; if (d < g) g = d; } } return g; }
}

const seen = new WeakMap<THREE.Texture, number>();
const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** How light a picture on a surface is on the whole, 0 to 1. */
function mapLight(t: THREE.Texture): number {
  const had = seen.get(t); if (had !== undefined) return had; let v = 0.5; try {
    const i = t.image as { data?: ArrayLike<number>; width?: number; height?: number } | undefined; let d: ArrayLike<number> | null = null; if (i?.data && i.data.length > 15) d = i.data; else if (i?.width && typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = c.height = 12; const g = c.getContext('2d', { willReadFrequently: true }); if (g) { g.drawImage(i as CanvasImageSource, 0, 0, 12, 12); d = g.getImageData(0, 0, 12, 12).data; } }
    if (d) { const n = Math.floor(d.length / 4), step = Math.max(1, Math.floor(n / 500)), k = d instanceof Uint8Array || d instanceof Uint8ClampedArray ? 255 : 1, srgb = t.colorSpace === THREE.SRGBColorSpace; let s = 0, m = 0; for (let q = 0; q < n; q += step) { const a = d[4 * q + 3] / k; if (a < 0.1) continue; const c = [0, 1, 2].map(e => (srgb ? linear(d![4 * q + e] / k) : d![4 * q + e] / k)); s += 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2]; m++; } if (m) v = s / m; }
  } catch { /* a picture that may not be read */ } seen.set(t, v); return v;
}
/** How light things are by their own colours, 0 black to 1 white, by how much of them there is; null where nothing tells. */
export function lightOf(list: THREE.Object3D[]): number | null {
  let sum = 0, all = 0; const coated = list.some(o => { let y = false; o.traverse(q => { if (SOFT.has(q)) y = true; }); return y; }), s = new THREE.Vector3(), box = new THREE.Box3(); for (const o of list) o.traverse(q => {
    const m = q as THREE.Mesh, P = m.geometry?.getAttribute('position'), mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial | undefined; if (!m.isMesh || !m.visible || !P || !mat?.color) return; let v = 0.21 * mat.color.r + 0.72 * mat.color.g + 0.07 * mat.color.b; if (mat.map) v *= mapLight(mat.map); const C = mat.vertexColors ? m.geometry.getAttribute('color') : null; if (C) { let c = 0, n = 0; for (let i = 0; i < C.count; i += Math.max(1, Math.floor(C.count / 700))) { c += 0.21 * C.getX(i) + 0.72 * C.getY(i) + 0.07 * C.getZ(i); n++; } if (n) v *= c / n; }
    box.setFromObject(m).getSize(s); const w = (s.x * s.y + s.y * s.z + s.z * s.x) * (coated && !SOFT.has(m) ? 0.25 : 1); if (Number.isFinite(v) && w > 0) { sum += Math.min(1, v) * w; all += w; }
  }); return all ? sum / all : null;
}
