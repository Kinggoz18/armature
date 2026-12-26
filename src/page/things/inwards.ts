// A spout, a handle, a flame is made along its own axis from the place where it sits, and then turned by a right angle; and half of all right angles are the wrong ones. It lies inside the body
// it was to stand out from, where nobody sees it, and the cap that was meant for its end hangs in the air beside. What is hidden like that is seen by nobody where it is, so nothing is lost by
// turning it round: it is turned only where all of it but its foot is inside another body, and nearly all of it comes out.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mended } from '../mend.ts';

interface One { o: THREE.Mesh; at: THREE.Matrix4; inv: THREE.Matrix4; box: THREE.Box3; pts: THREE.Vector3[]; own: THREE.Box3; long: number; bvh?: MeshBVH; hides: boolean }
/** What is inside on purpose, by its name: the lining of a coat, the flesh of a lime, the water in a jug. */
const WITHIN = /\b(?:inner|inside|interior|lining|liner|flesh|pulp|pith|seed|core|filling|water|liquid|wine|beer|juice|milk|coffee|tea|soup|oil|seam|crack|hollow|bore|hole|socket|bulb|filament|wick|pendulum|engine|works|clockwork)\w*\b/i, CLEAR = /glass|crystal|clear|transparent|acrylic|perspex|ice\b|water/i;
const AROUND = { x: new THREE.Matrix4().makeRotationY(Math.PI), y: new THREE.Matrix4().makeRotationZ(Math.PI), z: new THREE.Matrix4().makeRotationY(Math.PI) }, AXES = ['x', 'y', 'z'] as const, SLANT = new THREE.Vector3(0.5321, 0.6127, 0.5843).normalize();

/** Turns round what points into the thing it is on. `said` gives the words a material was asked for by. */
export function outwards(root: THREE.Object3D, where: string, said: (m: THREE.Material) => string): number {
  root.updateMatrixWorld(true); const list: One[] = [], all = new THREE.Box3();
  root.traverse(q => {
    const o = q as THREE.Mesh; if (!o.isMesh || (o as THREE.InstancedMesh).isInstancedMesh || !o.visible) return; const P = o.geometry?.getAttribute('position'); if (!P || P.count < 4) return; const pts: THREE.Vector3[] = [], step = Math.max(1, Math.floor(P.count / 90)); for (let i = 0; i < P.count; i += step) { const p = new THREE.Vector3().fromBufferAttribute(P, i); if (!Number.isFinite(p.x + p.y + p.z)) return; pts.push(p); }
    const at = o.matrixWorld.clone(), box = new THREE.Box3().setFromPoints(pts.map(p => p.clone().applyMatrix4(at))), m = Array.isArray(o.material) ? o.material[0] : o.material; all.union(box); list.push({ o, at, inv: at.clone().invert(), box, pts, own: new THREE.Box3().setFromPoints(pts), long: box.getSize(new THREE.Vector3()).length(), hides: !!m && !m.transparent && !CLEAR.test(said(m)) });
  });
  if (list.length < 2 || list.length > 700) return 0; const size = all.getSize(new THREE.Vector3()).length(), turned: string[] = [], v = new THREE.Vector3();
  const within = (p: THREE.Vector3, q: One): boolean => { if (!q.hides || !q.box.containsPoint(p)) return false; q.bvh ??= new MeshBVH(q.o.geometry.clone()); let n = 0; for (const h of q.bvh.raycast(new THREE.Ray(v.copy(p).applyMatrix4(q.inv), SLANT), THREE.DoubleSide)) if (h.distance > 1e-7) n++; return n % 2 === 1; };
  /** Which share of some places is inside other bodies, when the piece stands so. */
  const hidden = (q: One, pts: THREE.Vector3[], M: THREE.Matrix4): number => { let n = 0; for (const p of pts) { const w = p.clone().applyMatrix4(M); if (list.some(r => r !== q && r.long > 0.6 * q.long && within(w, r))) n++; } return n / pts.length; };
  for (const q of list) {
    if (q.long < 0.03 * size || q.long > 0.7 * size) continue; const m = Array.isArray(q.o.material) ? q.o.material[0] : q.o.material, name = q.o.name || ''; if (WITHIN.test(name.replace(/[-_]/g, ' '))) continue; const S = q.own.getSize(new THREE.Vector3()), most = Math.max(S.x, S.y, S.z); let best: { k: typeof AXES[number]; h: number } | null = null;
    for (const k of AXES) {
      const L = S[k], lo = Math.abs(q.own.min[k]), hi = Math.abs(q.own.max[k]); if (L < 0.2 * most || Math.min(lo, hi) > 0.12 * L) continue; const far = q.pts.filter(p => Math.abs(p[k]) > 0.18 * L); if (far.length < 6 || hidden(q, far, q.at) < 0.97) continue;
      const h = hidden(q, far, q.at.clone().multiply(AROUND[k])); if (h <= 0.3 && (!best || h < best.h)) best = { k, h };
    }
    if (!best) continue; q.o.updateMatrix(); q.o.matrix.multiply(AROUND[best.k]).decompose(q.o.position, q.o.quaternion, q.o.scale); q.o.updateMatrixWorld(true); q.at = q.o.matrixWorld.clone(); q.inv = q.at.clone().invert(); q.box.setFromPoints(q.pts.map(p => p.clone().applyMatrix4(q.at))); turned.push(name || said(m).slice(0, 24) || 'a piece');
  }
  if (turned.length) mended(`${where}: ${[...new Set(turned)].slice(0, 4).join(', ')} pointed into the body ${turned.length > 1 ? 'they are' : 'it is'} on, where nobody sees ${turned.length > 1 ? 'them; they are' : 'it; it is'} turned round`); return turned.length;
}
