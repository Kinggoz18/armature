// What a bird stands on or holds, as the bird meets it: a branch, a wire, the top of a post, a rock, a hillside.
import * as THREE from 'three';
import { surfaceOf } from '../geo/sheet.ts';
import type { Ground } from './bird.ts';
import { LAID, SOFT } from '../marks.ts';

export interface Perch { /** Where it is held, in the scene. */ at: THREE.Vector3; /** Which way it runs there, level, or null for what runs no way in particular. */ along: THREE.Vector3 | null; /** It, to somebody who is one long and stands with `toScene`. */ to(toScene: THREE.Matrix4): Ground; mesh: THREE.Object3D }
const isWater = (o: THREE.Object3D): boolean => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; return !Array.isArray(m) && m?.userData?.armatureSurface?.kind === 'water'; };
/** What is really under a bird: what it was put on, or something that lies on that; what is close under a place in the air; and how high
 * the water stands there. `skip`: what is only a backdrop; `wet`: it is wanted in water, which may lie a good way over the place that was said. */
export function footing(scene: THREE.Object3D, on: THREE.Object3D | null, at: readonly number[] | null, long: number, skip: (o: THREE.Mesh) => boolean, wet = false): { thing: THREE.Object3D | null; y: number | null; water: number | null } {
  scene.updateMatrixWorld(true); const first = on ? groundUnder(on, at, long)?.at ?? null : null, p = first ?? new THREE.Vector3(at?.[0] ?? 0, at?.[1] ?? 0, at?.[2] ?? 0), up = wet ? Math.max(1.2, long) : first ? 0.4 * long : Math.max(0.15, 0.7 * long), down = Math.max(0.35, 1.5 * long), ray = new THREE.Raycaster(new THREE.Vector3(p.x, p.y + up, p.z), new THREE.Vector3(0, -1, 0), 0, up + down); let water: number | null = null;
  const mine = (o: THREE.Object3D | null): boolean => { for (let q = o; q; q = q.parent) if (q === on) return true; return false; }, dry = on && !isWater(on) ? on : null;
  for (const h of ray.intersectObjects(scene.children, true)) { const m = h.object as THREE.Mesh; if (!m.isMesh || !m.visible || (SOFT.has(m) && !(LAID.has(m) && !/dirt|damp/.test(m.name))) /* the loose stuff of a path is stood on */ || (m as unknown as THREE.InstancedMesh).isInstancedMesh) continue; if (isWater(m)) { water ??= h.point.y; continue; } if (dry && h.point.y < p.y + 0.001) break; if (skip(m)) return { thing: null, y: h.point.y, water }; return { thing: mine(m) ? on : m, y: h.point.y, water }; }
  return { thing: dry, y: dry ? p.y : null, water };
}
/** How far up something has to go so that all of it is clear of what is under it: `ground` as it is where the thing stands now. */
export function liftOver(ground: Ground, shapes: THREE.BufferGeometry[], gap: number): number {
  let up = -Infinity; for (const g of shapes) { const P = g.getAttribute('position'), every = P.count > 9000 ? 5 : 1; for (let i = 0; i < P.count; i += every) { const t = ground.top(P.getX(i), P.getZ(i)); if (t !== null && t + gap - P.getY(i) > up) up = t + gap - P.getY(i); } } return up;
}
/** The place on top of a thing nearest to where the bird is wanted; the middle of it when that was not said. */
export function groundUnder(on: THREE.Object3D, wanted: readonly number[] | null, long: number): Perch | null {
  const list: THREE.Mesh[] = []; on.updateWorldMatrix(true, true); on.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !SOFT.has(m) && m.geometry?.getAttribute('position') && !(m as THREE.InstancedMesh).isInstancedMesh) list.push(m); }); if (!list.length) return null;
  const s = surfaceOf('bird', list), box = new THREE.Box3().setFromBufferAttribute(s.g.getAttribute('position') as THREE.BufferAttribute), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), down = new THREE.Vector3(0, -1, 0), top = box.max.y + 1;
  let over = 1, high = top; const hit = (x: number, z: number) => { const h = s.bvh.raycastFirst(new THREE.Ray(new THREE.Vector3(x, high, z), down), THREE.DoubleSide); if (!h) return null; const n = s.normal(h.faceIndex!); if (n.y < 0) n.negate(); return { p: h.point.clone(), n }; };
  const want = wanted ? new THREE.Vector3(wanted[0], wanted[1] ?? c.y, wanted[2] ?? c.z) : c; let best = hit(want.x, want.z);
  // A height that was given is meant: a perch inside a cage, a shelf under another, not the roof over it.
  if (wanted && wanted.length > 2 && wanted[1] > box.min.y + 0.02 && (!best || best.p.y > wanted[1] + 0.45 * long)) { high = wanted[1] + 0.35 * long; const h = hit(want.x, want.z); if (h && wanted[1] - h.p.y < 0.7 * long) best = h; else high = top; }
  if (!best) { let d = Infinity; for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) { const h = hit(box.min.x + (size.x * (i + 0.5)) / 25, box.min.z + (size.z * (j + 0.5)) / 25); if (h) { const e = Math.hypot(h.p.x - want.x, h.p.z - want.z); if (e < d) { d = e; best = h; } } } }
  if (!best) { const q = s.bvh.closestPointToPoint(want); if (!q) return null; best = { p: q.point.clone(), n: new THREE.Vector3(0, 1, 0) }; }
  { const h = s.bvh.raycastFirst(new THREE.Ray(best.p.clone().setY(high), down), THREE.DoubleSide); if (h && s.normal(h.faceIndex!).y < -0.2) over = -1; }   // a shape wound inside out
  // Which way it runs: along that line its top stays nearest to level with this place.
  const e = long * 0.16, off: number[] = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI, dx = Math.sin(a) * e, dz = Math.cos(a) * e; off.push([1, -1].reduce((t, k) => { const h = hit(best!.p.x + dx * k, best!.p.z + dz * k); return t + (h && Math.abs(h.p.y - best!.p.y) < long ? Math.abs(h.p.y - best!.p.y) : long); }, 0)); } const lo = off.indexOf(Math.min(...off)), hi = Math.max(...off), along = hi - off[lo] > long * 0.06 ? new THREE.Vector3(Math.sin((lo / 12) * Math.PI), 0, Math.cos((lo / 12) * Math.PI)) : null;
  return { at: best.p, along, mesh: on, to: M => {
    const inv = M.clone().invert(), way = new THREE.Matrix3().getNormalMatrix(inv), back = (p: THREE.Vector3, n: THREE.Vector3) => ({ p: p.clone().applyMatrix4(inv), n: n.clone().applyMatrix3(way).normalize() });
    return { along: along ? along.clone().transformDirection(inv) : null, top: (x, z) => { const w = new THREE.Vector3(x, 0, z).applyMatrix4(M), h = hit(w.x, w.z); return h ? h.p.applyMatrix4(inv).y : null; }, stand: (x, z) => { const w = new THREE.Vector3(x, 0, z).applyMatrix4(M); let h = hit(w.x, w.z); if (!h || Math.abs(h.p.y - best!.p.y) > long * 0.5) { const q = s.bvh.closestPointToPoint(w.setY(best!.p.y)); h = q ? { p: q.point.clone(), n: new THREE.Vector3(0, 1, 0) } : null; } return h ? back(h.p, h.n) : null; }, under: p => { const w = p.clone().applyMatrix4(M), q = s.bvh.closestPointToPoint(w); if (!q) return null; return back(q.point, s.normal(q.faceIndex).multiplyScalar(over)); } };
  } };
}
