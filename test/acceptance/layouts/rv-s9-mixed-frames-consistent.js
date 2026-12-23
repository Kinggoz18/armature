// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(0,2,-5); cam.lookAt(0,0.5,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const a = part('a', shapes.box(0.3, 0.3, 0.3), mat.preset('oak')), b = part('b', shapes.box(0.3, 0.3, 0.3), mat.preset('pine'), { at: [0, 0.15, 0], fixed: true });
  rel.leftOf(a, b, { frame: 'camera:hero' });   // camera at -Z looking +Z: its left is world +X
  rel.rightOf(a, b, { frame: 'world' });        // world right is +X: consistent
  rel.near(a, b, { max: 0.2 });
  await solve();
}
