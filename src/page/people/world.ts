// What somebody at work has to know of the place: which thing is meant, where a table ends, whether there is room to stand, what is under a hand.
// All of it is asked of the scene as it is, with rays; nothing is remembered.
import * as THREE from 'three';
import type { V3 } from './field.ts';
import type { World } from './work.ts';

export function worldOf(scene: THREE.Object3D, o: { find: (x: unknown) => THREE.Object3D | null; ground: (m: THREE.Object3D) => boolean; air: (m: THREE.Object3D) => boolean; room: { box: THREE.Box3; shell: THREE.Object3D } | null }): World & { near(p: V3, r: number): THREE.Object3D[] } {
  scene.updateMatrixWorld(true); const all: { m: THREE.Mesh; box: THREE.Box3; low: boolean }[] = [], shell = new Set<THREE.Object3D>(); o.room?.shell.traverse(q => shell.add(q));
  scene.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh || !m.visible || o.air(m) || !m.geometry.getAttribute('position')) return; all.push({ m, box: new THREE.Box3().setFromObject(m), low: o.ground(m) || shell.has(m) }); });
  const v = (p: V3) => new THREE.Vector3(...p), ray = new THREE.Raycaster(), within = (m: THREE.Object3D, list: (THREE.Object3D | null)[]): boolean => { for (let q: THREE.Object3D | null = m; q; q = q.parent) if (list.includes(q)) return true; return false; };
  const hits = (from: THREE.Vector3, way: THREE.Vector3, far: number, use: (q: { m: THREE.Mesh; box: THREE.Box3; low: boolean }) => boolean) => { const line = new THREE.Ray(from, way), end = from.clone().addScaledVector(way, far), span = new THREE.Box3().setFromPoints([from, end]).expandByScalar(0.01); ray.set(from, way); ray.near = 0; ray.far = far; void line; return ray.intersectObjects(all.filter(q => span.intersectsBox(q.box) && use(q)).map(q => q.m), false); };
  const DOWN = new THREE.Vector3(0, -1, 0);
  return {
    find: o.find, facing: q => (typeof q.userData.armatureFacing === 'number' ? q.userData.armatureFacing as number : null), places: q => (q as { places?: Record<string, number[]> }).places ?? null,
    under: (p, deep, but) => { const h = hits(v(p), DOWN, deep, q => !within(q.m, but)); return h.length ? h[0].point.y : null; },
    meets: (from, to, of) => { const a = v(from), d = v(to).sub(a), l = d.length(), h = hits(a, d.normalize(), l, q => within(q.m, [of])); if (!h.length) return null; const n = h[0].face ? h[0].face.normal.clone().transformDirection(h[0].object.matrixWorld) : d.clone().negate(); if (n.dot(d) > 0) n.negate(); return { at: h[0].point.toArray() as V3, out: n.toArray() as V3 }; },
    edge: (p, out, of, high) => {
      // What bears the point: the thing that was named, and all that is right below it: the loaf, the board and the table.
      const bears: (THREE.Object3D | null)[] = [of]; for (const h of hits(v([p[0], p[1] + 0.03, p[2]]), DOWN, 0.45, q => !q.low)) { let t: THREE.Object3D = h.object; while (t.parent && t.parent !== scene && t.parent.parent) t = t.parent; if (!bears.includes(t)) bears.push(t); } if (!bears.some(Boolean)) return 0;
      let far = 0; const L = 1.6, d = new THREE.Vector3(-out[0], 0, -out[2]).normalize(), top = Math.min(p[1] - 0.008, high); for (const h of [0.2, 0.45, 0.7, 0.85, 0.95, 1]) { const y = 0.12 + (Math.max(top, 0.14) - 0.12) * h; const q = hits(new THREE.Vector3(p[0] + out[0] * L, y, p[2] + out[2] * L), d, L, x => within(x.m, bears))[0]; if (q) far = Math.max(far, L - q.distance); } return far;
    },
    free: (x, y, z, tall, but) => {
      const B = o.room?.box; if (B && (x < B.min.x + 0.24 || x > B.max.x - 0.24 || z < B.min.z + 0.24)) return false; const use = (q: { m: THREE.Mesh; low: boolean }) => !o.ground(q.m) && !within(q.m, but);
      if (hits(new THREE.Vector3(x, y + tall * 0.97, z), DOWN, tall * 0.97 - 0.13, use).length) return false; for (const h of [0.22, 0.5, 0.76]) for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; if (hits(new THREE.Vector3(x, y + h * tall, z), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), 0.145, use).length) return false; } return true;
    },
    // Shut in by one solid thing on every side and from above: a number for the middle of a block, and not a place on it.
    inside: p => {
      const seen = new Set<THREE.Object3D>(); for (const q of all) { if (q.low || !q.box.containsPoint(v(p))) continue; let t: THREE.Object3D = q.m; while (t.parent && t.parent !== scene && t.parent.parent) t = t.parent; if (seen.has(t) || t.userData.armatureHands) continue; seen.add(t); const b = new THREE.Box3().setFromObject(t), z = b.getSize(new THREE.Vector3()); if (Math.min(z.x, z.z) < 0.28 || z.y < 0.35) continue;
        const L = z.length() + 0.1; if ([[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]].every(d => { const w = new THREE.Vector3(...d), n = hits(v(p).addScaledVector(w, L), w.negate(), L - 0.03, x => within(x.m, [t])).length; return n > 0 && n < 4; })) return t; } return null;
    },
    near: (p, r) => { const b = new THREE.Box3(v(p), v(p)).expandByScalar(r); return all.filter(q => !q.low && q.box.intersectsBox(b)).map(q => { let t: THREE.Object3D = q.m; while (t.parent && t.parent !== scene && t.parent.parent) t = t.parent; return t; }).filter((t, i, l) => l.indexOf(t) === i); },
  };
}
