// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  

  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0] });   // a model forgets fixed: true
  const crate = part('crate', shapes.box(0.5, 0.5, 0.5), mat.preset('pine'), { at: [0, 0.25, 0] });
  const ball = part('ball', shapes.sphere(0.2), mat.preset('rubber'));
  rel.near(ball, crate, { max: 0.3 });
  await solve();
}
