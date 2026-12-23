// expect: relations
// conflict: is fixed, so solve() cannot move it
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const wall = part('wall', shapes.box(0.2, 2.4, 3), mat.preset('plaster'), { at: [0, 1.2, 0], fixed: true });
  const chair = part('chair', shapes.box(0.5, 0.9, 0.5), mat.preset('oak'), { at: [-1, 0.45, 0], fixed: true });
  rel.rightOf(chair, wall, { frame: 'world' });   // the first object is fixed and on the wrong side
  await solve();
}
