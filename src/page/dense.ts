// A wood, a hedge, a meadow: as many copies as close over their ground as the camera sees it.
// A small model gives a mountainside 240 trees. How many it takes, how near each other, and how light the far ones must be to
// be affordable is arithmetic: spacing from the shape's own breadth, wider only where two copies would fall on the same few pixels.
import * as THREE from 'three';

export interface DensePlace { x: number; z: number; s: number; r: number; turn: number; level: 0 | 1 | 2; clump: number }
/** What a camera makes of a place on the ground: how many shares of the picture's height one metre is there, and whether it is in the picture. */
export type Sight = (x: number, y: number, z: number) => { metre: number; seen: boolean } | null;
export function sightOf(camera: THREE.Camera | undefined): Sight | null {
  const c = camera as THREE.PerspectiveCamera | undefined; if (!c?.isPerspectiveCamera) return null; c.updateMatrixWorld(true); c.updateProjectionMatrix();
  const view = new THREE.Matrix4().copy(c.matrixWorld).invert(), t = Math.tan(THREE.MathUtils.degToRad(c.fov) / 2), p = new THREE.Vector3();
  return (x, y, z) => { p.set(x, y, z).applyMatrix4(view); const d = -p.z; if (d <= 0) return { metre: 0, seen: false }; return { metre: 1 / (2 * t * d), seen: Math.abs(p.x) < 1.15 * t * d + 2 && Math.abs(p.y) < 1.3 * t * d + 4 }; };
}
/** Things standing on the ground, found by place: which of them are near a point. */
export class Near {
  private cells = new Map<string, { x: number; z: number; r: number }[]>(); private most = 0; private readonly size: number;
  constructor(size: number) { this.size = size; }
  add(p: { x: number; z: number; r: number }): void { const k = `${Math.floor(p.x / this.size)},${Math.floor(p.z / this.size)}`; (this.cells.get(k) ?? this.cells.set(k, []).get(k)!).push(p); if (p.r > this.most) this.most = p.r; }
  hits(x: number, z: number, reach: (r: number) => number): boolean {
    const far = Math.min(40, Math.ceil(reach(this.most) / this.size)), i = Math.floor(x / this.size), j = Math.floor(z / this.size); if (reach(this.most) <= 0) return false;
    for (let a = i - far; a <= i + far; a++) for (let b = j - far; b <= j + far; b++) for (const p of this.cells.get(`${a},${b}`) ?? []) if (Math.hypot(p.x - x, p.z - z) < reach(p.r)) return true;
    return false;
  }
}
/** Shares of the picture's height below which a copy is drawn as a lighter shape, and as its bare outline. */
const MID = 0.16, FAR = 0.07;
/** Two copies nearer each other than this share of the picture are one to the eye: there one clump stands for several. */
const FINE = 0.0055;
export function densePlaces(o: { area: number[]; radius: number; height: number; scale: number[]; gap: number; sight: Sight | null; triangles: [number, number, number]; most: number; limit: number; rnd: () => number; free: (x: number, z: number, r: number) => boolean; ground: (x: number, z: number) => number | null }): DensePlace[] {
  const [x0, z0, x1, z1] = o.area, out: DensePlace[] = [], step = Math.max(0.35 * o.radius, 2 * o.radius + o.gap), own = new Near(Math.max(step * 2, 1e-3)); let spent = 0, misses = 0;
  // Wherever the camera is, most of an area far away is few pixels: places are drawn more often near it, so that what is close is filled first.
  for (let n = 0; n < 60_000 && out.length < o.most && spent < o.limit && misses < 2500; n++) {
    const s = o.scale[0] + (o.scale[1] - o.scale[0]) * o.rnd(), x = x0 + o.rnd() * (x1 - x0), z = z0 + o.rnd() * (z1 - z0), y = o.ground(x, z); if (y === null) { misses += 0.2; continue; }
    const v = o.sight?.(x, y, z) ?? null, thin = v && !v.seen ? 3 : 1, fine = v && v.metre > 0 ? FINE / v.metre : 0, wide = Math.max(step * s, Math.min(fine, step * s * 2.6)) * thin, share = v && v.metre > 0 ? o.height * s * v.metre : v ? 0 : 0.1;
    if (own.hits(x, z, r => (r + wide) / 2) || !o.free(x, z, o.radius * s)) { misses++; continue; }
    const level = share < FAR ? 2 : share < MID ? 1 : 0, clump = Math.max(1, Math.min(5, Math.round((wide / thin / (step * s)) ** 2))); out.push({ x, z, s, r: o.radius * s, turn: o.rnd() * Math.PI * 2, level, clump }); own.add({ x, z, r: wide }); spent += o.triangles[level] * clump; misses = 0;
  }
  return out;
}
/** A shape seen from far off: its outline turned round its upright axis, in its own colours from foot to top, uneven so that it is no cone. */
export function outline(g: THREE.BufferGeometry, rings = 5, sides = 6): THREE.BufferGeometry {
  const p = g.getAttribute('position'), c = g.getAttribute('color'), n = p.count, box = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute), H = Math.max(1e-6, box.max.y - box.min.y), cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  const reach = Array.from({ length: rings + 1 }, () => [] as number[]), hue = Array.from({ length: rings + 1 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < n; i++) { const k = Math.min(rings, Math.round(((p.getY(i) - box.min.y) / H) * rings)); reach[k].push(Math.hypot(p.getX(i) - cx, p.getZ(i) - cz)); const h = hue[k]; for (let q = 0; q < 3; q++) h[q] += c ? c.getComponent(i, q) : 1; h[3]++; }
  const wide = reach.map(r => (r.length ? r.sort((a, b) => a - b)[Math.floor(r.length * 0.85)] : 0)), col = hue.map((h, k) => (h[3] ? h.slice(0, 3).map(v => v / h[3]) : hue[Math.max(0, k - 1)].slice(0, 3).map(v => v / Math.max(1, hue[Math.max(0, k - 1)][3])))), pos: number[] = [], out: number[] = [];
  const at = (k: number, a: number) => { const jag = 1 + 0.28 * Math.sin(a * 2.7 + k * 4.1) * (k % 2 ? 1 : -1), r = wide[k] * jag, t = ((a + (k % 2) / 2) / sides) * Math.PI * 2; return [cx + Math.cos(t) * r, box.min.y + (k / rings) * H, cz + Math.sin(t) * r]; };
  const tri = (a: [number, number], b: [number, number], d: [number, number]) => { for (const [k, i] of [a, b, d]) { pos.push(...at(k, i % sides)); out.push(...col[k]); } };
  for (let k = 0; k < rings; k++) for (let i = 0; i < sides; i++) { tri([k, i], [k + 1, i], [k, i + 1]); tri([k, i + 1], [k + 1, i], [k + 1, i + 1]); }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); m.setAttribute('color', new THREE.BufferAttribute(new Float32Array(out), 3)); m.computeVertexNormals(); m.computeBoundingBox(); return m;
}
