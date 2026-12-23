// Moving things by what the harness recorded (assist.ts), in the harness and again in an export.
import * as THREE from 'three';
export const at = (scene: THREE.Scene, path: number[]): THREE.Object3D | null => { let o: THREE.Object3D | undefined = scene; for (const i of path) o = o?.children[i]; return o && o !== scene ? o : null; };
/** Move an object by a step given in the scene's directions. */
export function shift(o: THREE.Object3D, by: THREE.Vector3): void {
  o.updateWorldMatrix(true, false); const inv = new THREE.Matrix4(); if (o.parent) inv.copy(o.parent.matrixWorld).invert();
  const p = o.getWorldPosition(new THREE.Vector3()).add(by).applyMatrix4(inv); o.position.copy(p); if (!o.matrixAutoUpdate) o.updateMatrix(); o.updateWorldMatrix(false, true);
}
