// Where a boat can lie: how high the water stands, whether there is room and depth for the hull, and, where there is not, the nearest place that has
// both. The water is a part of the scene with the look of water, or belongs to a land that has not been made yet and only knows where it will be.
import * as THREE from 'three';
import { surfaceOf } from '../geo/sheet.ts';

/** What is known of water: its height at a place (null where there is none), and the height of what is solid there. */
export interface Waters { level(x: number, z: number): number | null; bed(x: number, z: number): number }
/** A hull lying somewhere: the middle of it, which way it points in degrees, and what it needs. */
export interface Hulk { x: number; z: number; facing: number; long: number; beam: number; draft: number }
export const isWater = (o: THREE.Object3D): boolean => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; return !!(o as THREE.Mesh).isMesh && !Array.isArray(m) && m?.userData?.armatureSurface?.kind === 'water'; };

/** How high the water stands for a hull at a place, or null where part of it would lie dry or aground. */
export function lies(w: Waters, h: Hulk, x = h.x, z = h.z): number | null {
  const a = THREE.MathUtils.degToRad(h.facing), s = Math.sin(a), c = Math.cos(a), y = w.level(x, z); if (y === null) return null;
  for (const [f, b, k] of [[0, 0, 0.9], [0.5, 0, 0.3], [-0.5, 0, 0.3], [0, 0.5, 0.3], [0, -0.5, 0.3], [0.34, 0.36, 0.3], [0.34, -0.36, 0.3], [-0.38, 0.4, 0.3], [-0.38, -0.4, 0.3]]) { const px = x + (s * f * h.long) + c * b * h.beam, pz = z + c * f * h.long - s * b * h.beam, l = w.level(px, pz); if (l === null || Math.abs(l - y) > 0.3 || w.bed(px, pz) > l - k * h.draft) return null; } return y;
}
/** The nearest place where it can lie. `seen` says how much is against a place: out of the picture, behind the viewer. */
export function berth(w: Waters, h: Hulk, reach: number, seen: (x: number, z: number) => number = () => 0): { x: number; z: number; y: number } | null {
  const y0 = lies(w, h); if (y0 !== null) return { x: h.x, z: h.z, y: y0 }; let best: { x: number; z: number; y: number } | null = null, least = Infinity; const step = Math.max(0.25, Math.min(h.long, h.beam * 2) * 0.35); let r = step;
  for (let i = 0; i < 90 && r < reach; i++) { if (r > least) break; const n = Math.max(8, Math.min(48, Math.round((2 * Math.PI * r) / (step * 1.6)))); for (let k = 0; k < n; k++) { const a = (2 * Math.PI * (k + (i % 2) * 0.5)) / n, x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r; if (w.level(x, z) === null) continue; const c = r + seen(x, z); if (c >= least) continue; const y = lies(w, h, x, z); if (y !== null) { least = c; best = { x, z, y }; } } r += step * (1 + i * 0.07); } return best;
}
/** The water that is there as parts of the scene: its top is asked from above, and so is the ground; what only hangs over it does not count. */
export function watersOf(scene: THREE.Object3D, skip: (o: THREE.Object3D) => boolean): { waters: Waters; reach: number } | null {
  const wet: THREE.Mesh[] = [], dry: THREE.Mesh[] = []; scene.updateMatrixWorld(true); scene.traverseVisible(o => { const m = o as THREE.Mesh; if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || !m.geometry?.getAttribute('position')) return; if (isWater(m)) wet.push(m); else if (!skip(m)) dry.push(m); }); if (!wet.length) return null;
  const box = new THREE.Box3(), one = new THREE.Box3(); for (const m of wet) box.union(one.setFromObject(m)); const down = new THREE.Vector3(0, -1, 0), W = surfaceOf('boat', wet), near = dry.filter(m => { one.setFromObject(m); return !one.isEmpty() && one.min.y < box.max.y + 0.4 && one.max.y > box.min.y - 3; }), D = near.length ? surfaceOf('boat', near) : null, top = Math.max(box.max.y, ...near.map(m => one.setFromObject(m).max.y)) + 1, hit = (s: { bvh: { raycastFirst(r: THREE.Ray, side: THREE.Side): { point: THREE.Vector3 } | null } }, x: number, y: number, z: number) => s.bvh.raycastFirst(new THREE.Ray(new THREE.Vector3(x, y, z), down), THREE.DoubleSide);
  return { reach: Math.min(400, box.getSize(new THREE.Vector3()).length()), waters: { level: (x, z) => { const h = hit(W, x, top, z); return h ? h.point.y : null; }, bed: (x, z) => { if (!D) return -Infinity; const l = hit(W, x, top, z), h = hit(D, x, top, z); if (!h) return -Infinity; if (l && h.point.y > l.point.y + 2.5) { const under = hit(D, x, l.point.y + 2.4, z); return under ? under.point.y : -Infinity; } return h.point.y; } } };
}
