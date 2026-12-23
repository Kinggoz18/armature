// expect: motion
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, look, animate } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.5, 1.4, 3); cam.lookAt(0, 0.5, 0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const c = part('crate', shapes.box(0.6, 0.3, 0.3), mat.preset('pine'), { at: [0, 0.15, 0] });
  animate('snap', t => { c.rotation.y = t < 1 ? 0 : Math.PI / 2; }, { objects: [c], duration: 2 });   // 90 degree turn and a 2.5x pop in one frame, no cut declared
}
