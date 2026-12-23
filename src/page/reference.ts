// Loads a reference model for the calibration runner. It exists only in
// acceptance runs: arm.loadReference is not defined otherwise and is not in the SDK docs. The files
// are CC0 models the owner fetched with checked hashes.
// Until then nothing a file says is kept: every name is replaced and every userData dropped.
import * as THREE from 'three';

export async function loadReference(id: string): Promise<THREE.Group> {
  if (!/^[a-z0-9-]{1,60}$/.test(String(id))) throw new Error('loadReference: the id is lowercase letters, digits and dashes');
  // The loader is three's own add-on, resolved by the page's import map; it is loaded only here.
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().loadAsync(`/calibration/${id}/model.gltf`);
  const root = new THREE.Group(); root.name = `ref-${id}`;
  const meshes: THREE.Mesh[] = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  let n = 0;
  for (const m of meshes) {
    // Only static meshes are taken, flattened to the root: no cameras, lights, bones or animations.
    const mesh = new THREE.Mesh(m.geometry, m.material);
    mesh.applyMatrix4(m.matrixWorld); mesh.name = `ref_${++n}`; mesh.userData = {};
    mesh.geometry.userData = {}; mesh.geometry.name = '';
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) { mat.userData = {}; mat.name = ''; }
    root.add(mesh);
  }
  if (!n) throw new Error(`loadReference: ${id} holds no mesh`);
  // Stand it on the ground at the origin, as a built subject would be.
  const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3());
  root.position.set(-c.x, -box.min.y, -c.z);
  return root;
}
