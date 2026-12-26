// A skin over bones that knows where it is. three.js works its box out once, from wherever the bones happened to be when somebody first asked, and keeps that: what was put on the back of a dog that runs was laid where the
// dog had stood while it was being made, and fell to the ground beside it. Here the box is worked out again whenever the bones have moved.
import * as THREE from 'three';

export function overBones(mesh: THREE.Mesh): THREE.SkinnedMesh {
  const s = new THREE.SkinnedMesh(mesh.geometry, mesh.material); s.name = mesh.name; s.userData = mesh.userData; s.frustumCulled = false;
  const box = new THREE.Box3(), ball = new THREE.Sphere(), v = new THREE.Vector3(); let pose = NaN, of: THREE.BufferGeometry | null = null;
  /** How its bones are put beside one another, as one number: where all of it stands makes no difference, since the box is the skin's own. */
  const now = (): number => { let h = 17; for (const b of s.skeleton.bones) for (const n of [b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]) h = (Math.imul(h, 31) + Math.round(n * 1e4)) | 0; return h; };
  const fresh = (): void => {
    if (!s.skeleton) { if (!s.geometry.boundingBox) s.geometry.computeBoundingBox(); box.copy(s.geometry.boundingBox!); box.getBoundingSphere(ball); pose = NaN; return; } const p = now(); if (p === pose && of === s.geometry) return; pose = p; of = s.geometry;
    let top: THREE.Object3D = s; while (top.parent && !(top.parent as THREE.Scene).isScene) top = top.parent; top.updateMatrixWorld(true); /* and not updateWorldMatrix, which leaves the skin's own frame as it was */ box.makeEmpty(); const n = s.geometry.getAttribute('position').count; for (let i = 0; i < n; i++) box.expandByPoint(s.getVertexPosition(i, v)); box.getBoundingSphere(ball);
  };
  Object.defineProperty(s, 'boundingBox', { configurable: true, enumerable: true, get: () => { fresh(); return box; }, set: () => undefined }); Object.defineProperty(s, 'boundingSphere', { configurable: true, enumerable: true, get: () => { fresh(); return ball; }, set: () => undefined });
  s.computeBoundingBox = s.computeBoundingSphere = () => { pose = NaN; }; return s;
}
