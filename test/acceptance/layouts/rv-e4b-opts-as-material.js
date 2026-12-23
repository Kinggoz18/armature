// expect: runs
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3,2,4); cam.lookAt(0,0.3,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const c = part('c', shapes.box(0.3, 0.3, 0.3), { at: [1, 0.15, 0], yaw: 30 });          // options in the material slot
  const d = part('d', shapes.box(0.3, 0.3, 0.3), mat.preset('oak'), { pos: [-1, 0.15, 0] }); // wrong key
  await solve();
}
