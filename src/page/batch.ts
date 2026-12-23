// Parts that share a material are drawn together. A village of forty houses is a thousand small parts and a few
// dozen materials: drawn one by one it is far over what a page can take, and a model that meets that limit stops adding houses.
// An export does this once, when the scene is ready; the budget check counts the same joined scene. What moves, is clicked, is
// clear, mirrors, or shows different things at different distances stays as it is.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Arm } from './arm.ts';
import { WATER } from './marks.ts';

const KEEP = ['position', 'normal', 'uv', 'color', 'own', 'skin', 'lie'];
/** What a mesh is to the light (darkroom.ts, creases.ts): a wall of the room, or a coat laid on a skin. Only like is joined with like. */
const part = (m: THREE.Object3D): string => `${m.userData.armatureShell ? 'shell' : ''}${m.userData.armatureFlat ? 'flat' : ''}`;
const pictures = (m: THREE.Material) => Object.entries(m).filter(([, v]) => (v as THREE.Texture)?.isTexture).map(([k, v]) => { const t = v as THREE.Texture; return `${k}:${t.uuid}`; });
/** Two materials with the same signature draw alike. */
function signature(m: THREE.Material): string {
  const plain: string[] = []; for (const [k, v] of Object.entries(m)) { if (['uuid', 'name', 'id', 'userData', 'version', '_listeners'].includes(k)) continue; if (v === null || ['number', 'string', 'boolean'].includes(typeof v)) plain.push(`${k}=${v}`); else if ((v as THREE.Color).isColor) plain.push(`${k}=${(v as THREE.Color).getHex()}`); else if ((v as THREE.Vector2).isVector2) plain.push(`${k}=${(v as THREE.Vector2).toArray()}`); }
  return `${m.type}|${plain.join(',')}|${pictures(m).join(',')}|${m.customProgramCacheKey()}|${m.userData.armatureSurface ? JSON.stringify(m.userData.armatureSurface) : ''}|${m.userData.armatureLiving ?? ''}`;
}
export interface Batch { group: THREE.Group; hidden: THREE.Mesh[] }
/** The scene's still, plain meshes joined by material; the originals are taken off every layer, not removed. Null when nothing is gained. */
export function batchStatic(arm: Arm, limit = 400_000): Batch | null {
  const kit = arm.usedKit(); if (kit?.motion.motions.length) return null;
  const clicks = kit?.ledger.clicks, sets = new Map<string, THREE.Mesh[]>(), seen = new Map<THREE.Material, string>(); arm.scene.updateMatrixWorld(true);
  const shown = (o: THREE.Object3D) => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false; return true; };
  arm.scene.traverse(o => {
    const m = o as THREE.Mesh, mat = m.material as THREE.MeshPhysicalMaterial; if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(m.material) || !m.geometry?.getAttribute('position') || Object.keys(m.geometry.morphAttributes).length) return;
    if (!shown(m) || WATER.has(m) || m.renderOrder || mat.transparent || (mat.transmission ?? 0) > 0 || mat.wireframe || m.layers.mask !== 1 || m.children.length || (m.parent as THREE.LOD)?.isLOD || m.parent?.userData.armatureLodOf || m.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || m.matrixWorld.determinant() <= 0) return;
    for (let p: THREE.Object3D | null = m; p; p = p.parent) if (clicks?.has(p)) return;
    const names = Object.keys(m.geometry.attributes).filter(k => KEEP.includes(k)).sort().join(), s = seen.get(mat) ?? seen.set(mat, signature(mat)).get(mat)!, key = `${s}|${names}|${m.castShadow}|${m.receiveShadow}|${part(m)}`; (sets.get(key) ?? sets.set(key, []).get(key)!).push(m);
  });
  const group = new THREE.Group(), hidden: THREE.Mesh[] = []; group.name = 'joined';
  for (const list of sets.values()) {
    if (list.length < 2) continue; let run: THREE.Mesh[] = [], n = 0;
    const flush = () => { if (run.length < 2) { run = []; n = 0; return; } const parts = run.map(m => { const src = m.geometry, g = new THREE.BufferGeometry(); for (const k of Object.keys(src.attributes)) if (KEEP.includes(k)) g.setAttribute(k, (src.getAttribute(k) as THREE.BufferAttribute).clone()); g.setIndex(src.index ? src.index.clone() : Array.from({ length: src.getAttribute('position').count }, (_, i) => i)); g.applyMatrix4(m.matrixWorld); return g; });
      let one: THREE.BufferGeometry | null = null; try { one = mergeGeometries(parts, false); } catch { /* kinds of number that do not mix: left as they are */ } parts.forEach(p => p.dispose());
      if (one) { const mesh = new THREE.Mesh(one, run[0].material); mesh.name = `joined-${group.children.length + 1}`; mesh.castShadow = run[0].castShadow; mesh.receiveShadow = run[0].receiveShadow; for (const k of ['armatureShell', 'armatureFlat']) if (run[0].userData[k]) mesh.userData[k] = true; group.add(mesh); hidden.push(...run); } run = []; n = 0; };
    for (const m of list) { const t = (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3; if (n + t > limit) flush(); run.push(m); n += t; } flush();
  }
  if (!hidden.length) return null; hidden.forEach(m => m.layers.disableAll()); arm.scene.add(group); group.updateMatrixWorld(true); return { group, hidden };
}
export function unbatch(arm: Arm, b: Batch): void { arm.scene.remove(b.group); b.group.children.forEach(c => (c as THREE.Mesh).geometry.dispose()); b.hidden.forEach(m => { m.layers.mask = 1; }); }
