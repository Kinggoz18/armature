// Measuring while the program is still running: the runtime assigns object ids only after
// the program returns, so the solvers for parameters, shots, light rigs and exposure use their own
// temporary ids. Every reading is from the live scene, through the same passes as the sense.
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import { Passes } from './passes.ts';
import { exposureStats, shown, isBackdropMesh } from './sense.ts';

/** A photographer's grey card, a little lighter than the standard one: the middle of what subjects are made of. */
export const CARD = new THREE.MeshStandardMaterial({ color: 0x949494, roughness: 1, metalness: 0, side: THREE.DoubleSide });
export class Meter {
  readonly passes: Passes;
  readonly arm: Arm;
  private idOf = new Map<THREE.Object3D, number>();
  private meshOf: THREE.Object3D[] = [];
  constructor(arm: Arm) { this.arm = arm; this.passes = new Passes(arm.renderer); }

  /** Ids for every mesh now in the scene; an instanced mesh takes one id per instance. */
  refresh(): void {
    this.idOf.clear(); this.meshOf = [null as unknown as THREE.Object3D];
    this.arm.scene.traverse(o => {
      if (!(o as THREE.Mesh).isMesh) return;
      this.idOf.set(o, this.meshOf.length);
      const n = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1;
      for (let i = 0; i < n; i++) this.meshOf.push(o);
    });
  }

  /** The ID pass: which mesh covers each pixel (rows top-down; 0 is background). */
  ids(camera: THREE.Camera, size: number): Uint32Array { return this.passes.ids(this.arm.scene, camera, this.idOf, size); }
  mesh(id: number): THREE.Object3D | undefined { return this.meshOf[id]; }

  /** Visible pixels of each mesh in the full ID pass. */
  counts(ids: Uint32Array): Map<THREE.Object3D, number> {
    const out = new Map<THREE.Object3D, number>();
    for (let i = 0; i < ids.length; i++) { const m = ids[i] ? this.meshOf[ids[i]] : undefined; if (m) out.set(m, (out.get(m) ?? 0) + 1); }
    return out;
  }

  /** Pixels the given meshes cover with everything else hidden (their projected pixels). */
  alone(camera: THREE.Camera, meshes: Set<THREE.Object3D>, size: number): Uint32Array {
    const saved: [THREE.Object3D, boolean][] = [];
    for (const m of this.idOf.keys()) if (!meshes.has(m)) { saved.push([m, m.visible]); m.visible = false; }
    try { return this.ids(camera, size); } finally { for (const [m, v] of saved) m.visible = v; }
  }

  /** Subject coverage and occlusion from a camera: visible subject pixels as a share of the frame,
   * and one minus visible over projected. */
  view(camera: THREE.Camera, subject: Set<THREE.Object3D>, size: number): { coverage: number; occlusion: number; projected: number; visible: number; occluders: Map<THREE.Object3D, number>; ids: Uint32Array } {
    // Flames and smoke leave no pixels in the ID picture: a body as large as they reach stands in for them, under their own number, so that a wall before a fire hides it and nothing else does.
    const air: THREE.Mesh[] = []; for (const o of subject) { const box = reachOf(o as THREE.Mesh), id = this.idOf.get(o); if (!box || id === undefined) continue; const g = new THREE.IcosahedronGeometry(1, 2), s = box.getSize(new THREE.Vector3()).multiplyScalar(0.42), c = box.getCenter(new THREE.Vector3()), p = new THREE.Mesh(g, STAND_IN); g.scale(s.x, s.y, s.z); g.translate(c.x, c.y, c.z); o.updateWorldMatrix(true, false); p.matrixAutoUpdate = false; p.matrix.copy(o.matrixWorld); this.arm.scene.add(p); p.updateMatrixWorld(true); this.idOf.set(p, id); air.push(p); }
    let full: Uint32Array, alone: Uint32Array; try { full = this.ids(camera, size); alone = this.alone(camera, air.length ? new Set([...subject, ...air]) : subject, size); } finally { for (const p of air) { p.removeFromParent(); p.geometry.dispose(); this.idOf.delete(p); } }
    let projected = 0, visible = 0; const occluders = new Map<THREE.Object3D, number>();
    for (let i = 0; i < full.length; i++) {
      const a = alone[i] ? this.meshOf[alone[i]] : undefined, f = full[i] ? this.meshOf[full[i]] : undefined;
      if (f && subject.has(f)) visible++;
      if (a) { projected++; if (f && !subject.has(f)) occluders.set(f, (occluders.get(f) ?? 0) + 1); }
    }
    return { coverage: visible / full.length, occlusion: projected ? 1 - visible / projected : 1, projected, visible, occluders, ids: full };
  }

  /** Exposure of the object pixels in the tone-mapped image, as the digest reports it. */
  exposure(camera: THREE.Camera, size: number, ids = this.ids(camera, size)) { return exposureStats(this.passes.beauty(this.arm.scene, camera, size).rgba, ids); }

  /** Exposure on a subject's visible pixels (all object pixels when subject is null), as the
   * exposure solver and the frame gate read it. */
  exposureOn(camera: THREE.Camera, size: number, subject: Set<THREE.Object3D> | null) { return this.exposure(camera, size, this.pixelsOf(camera, size, subject)); }
  /** The same reading with every surface a mid-grey card: how brightly the subject is lit, whatever its colour. Which pixels
   * are the subject's is read first: the card replaces the materials that pass needs too. */
  cardOn(camera: THREE.Camera, size: number, subject: Set<THREE.Object3D> | null) {
    const ids = this.pixelsOf(camera, size, subject), s = this.arm.scene, was = s.overrideMaterial; s.overrideMaterial = CARD;
    try { return this.exposure(camera, size, ids); } finally { s.overrideMaterial = was; }
  }
  private pixelsOf(camera: THREE.Camera, size: number, subject: Set<THREE.Object3D> | null): Uint32Array {
    const ids = this.ids(camera, size); if (!subject) return ids;
    let n = 0; const only = new Uint32Array(ids.length); for (let i = 0; i < ids.length; i++) { const m = ids[i] ? this.meshOf[ids[i]] : undefined; if (m && subject.has(m)) { only[i] = ids[i]; n++; } }
    return n ? only : ids;
  }

  /** Mean linear luminance (before tone mapping) over the pixels where `mask` holds. */
  radiance(camera: THREE.Camera, size: number, mask: (i: number) => boolean): number {
    const f = this.passes.linear(this.arm.scene, camera, size);
    let s = 0, n = 0;
    for (let i = 0; i < size * size; i++) if (mask(i)) { s += 0.2126 * f[4 * i] + 0.7152 * f[4 * i + 1] + 0.0722 * f[4 * i + 2]; n++; }
    return n ? s / n : 0;
  }
}

/** Every shown mesh under the given objects (each object itself included). */
export function meshesUnder(objs: THREE.Object3D[]): Set<THREE.Object3D> {
  const out = new Set<THREE.Object3D>();
  // A backdrop is not what a shot is of, even where it belongs to the group that is: worn ground round a house does not make the house smaller.
  for (const o of objs) o.traverse(c => { if ((c as THREE.Mesh).isMesh && shown(c) && (c === o || c.userData.armatureBackdrop !== true)) out.add(c); });
  return out;
}

/** Flames, smoke and beams are drawn in a way of their own, all their corners in one point: what is known of them is how far they reach, in their own measure. Null for everything else. */
export function reachOf(m: THREE.Mesh): THREE.Box3 | null {
  const p = m.geometry?.attributes.position, box = m.geometry?.boundingBox; if (!p || !box || box.isEmpty() || p.count < 3 || (m as THREE.InstancedMesh).isInstancedMesh) return null;
  return [1, p.count >> 1, p.count - 1].every(i => p.getX(i) === p.getX(0) && p.getY(i) === p.getY(0) && p.getZ(i) === p.getZ(0)) && box.max.distanceTo(box.min) > 0 ? box : null;
}
const STAND_IN = new THREE.MeshBasicMaterial();

/** World-space points whose projection bounds the meshes' silhouettes: vertices, at most `cap`
 * in all (evenly strided); instanced and skinned meshes contribute their box corners. */
export function silhouettePoints(meshes: Iterable<THREE.Object3D>, cap = 3000): THREE.Vector3[] {
  const list = [...meshes] as THREE.Mesh[];
  // What goes somewhere is framed with all the places it goes to, unless the camera goes with it: then with every way it turns.
  const ways = new Set<THREE.Vector3[]>(); for (const m of list) for (let p: THREE.Object3D | null = m; p; p = p.parent) if (Array.isArray(p.userData.armatureWay)) ways.add((p.userData.armatureFollowed ? p.userData.armatureTurns : p.userData.armatureWay) as THREE.Vector3[]); if (ways.size) { const rest = list.filter(m => { for (let p: THREE.Object3D | null = m; p; p = p.parent) if (p.userData.armatureWay) return false; return true; }); return [...[...ways].flat(), ...(rest.length ? silhouettePoints(rest, cap) : [])]; }
  const total = list.reduce((s, m) => s + (m.geometry?.attributes.position?.count ?? 0), 0);
  const stride = Math.max(1, Math.ceil(total / cap));
  const out: THREE.Vector3[] = [];
  for (const m of list) {
    m.updateMatrixWorld(true);
    const pos = m.geometry?.attributes.position; if (!pos) continue;
    const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh) : null;
    if (inst || (m as THREE.SkinnedMesh).isSkinnedMesh || m.morphTargetInfluences?.length) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox!, im = new THREE.Matrix4();
      const n = inst ? inst.count : 1;
      for (let i = 0; i < n; i++) {
        const mat = m.matrixWorld.clone(); if (inst) { inst.getMatrixAt(i, im); mat.multiply(im); }
        for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new THREE.Vector3(x, y, z).applyMatrix4(mat));
      }
      continue;
    }
    const box = reachOf(m); if (box) {
      const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()); { for (const y of [0, 0.45, 0.9]) for (let a = 0; a < 8; a++) out.push(new THREE.Vector3(c.x + 0.42 * s.x * Math.cos((a * Math.PI) / 4), box.min.y + y * s.y, c.z + 0.42 * s.z * Math.sin((a * Math.PI) / 4)).applyMatrix4(m.matrixWorld)); continue; }
    }
    for (let k = 0; k < pos.count; k += stride) out.push(new THREE.Vector3().fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld));
  }
  return out.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
}

/** The default subject of a shot: every shown mesh that is not a backdrop and not the ground (the
 * lowest flat object spanning at least half the footprint). */
export function defaultSubject(arm: Arm): THREE.Object3D[] {
  const meshes: THREE.Mesh[] = [];
  arm.scene.traverse(o => { if ((o as THREE.Mesh).isMesh && shown(o) && !isBackdropMesh(o)) meshes.push(o as THREE.Mesh); });
  const boxes = meshes.map(m => new THREE.Box3().setFromObject(m));
  const foot = new THREE.Box3(); for (const b of boxes) if (!b.isEmpty()) foot.union(b);
  if (foot.isEmpty()) return meshes;
  const area = Math.max(1e-9, (foot.max.x - foot.min.x) * (foot.max.z - foot.min.z));
  const lowest = Math.min(...boxes.map(b => b.min.y));
  const ground = (b: THREE.Box3) => b.min.y <= lowest + 0.002 && b.max.y - b.min.y < 0.5 * Math.min(b.max.x - b.min.x, b.max.z - b.min.z) && ((b.max.x - b.min.x) * (b.max.z - b.min.z)) / area >= 0.5;
  const rest = meshes.filter((_, i) => !ground(boxes[i]));
  return rest.length ? rest : meshes;
}
