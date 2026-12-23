// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(1,0.2,1); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const g = new THREE.BoxGeometry(2, 2, 0.01).rotateX(Math.PI / 2);
  const rug = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x884444 })); rug.name = 'rug'; rug.position.set(1, 0.005, 1); arm.scene.add(rug);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshStandardMaterial()); crate.name = 'crate'; crate.position.set(1.5, 0.21, 1.5); arm.scene.add(crate);
}
