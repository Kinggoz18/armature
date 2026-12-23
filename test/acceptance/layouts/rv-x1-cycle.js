// expect: relations
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const a = part('a', shapes.box(0.3, 0.3, 0.3), mat.preset('oak')), b = part('b', shapes.box(0.3, 0.3, 0.3), mat.preset('pine')), c = part('c', shapes.box(0.3, 0.3, 0.3), mat.preset('walnut'));
  rel.leftOf(a, b, { frame: 'world' }); rel.leftOf(b, c, { frame: 'world' }); rel.leftOf(c, a, { frame: 'world' });
  await solve();
}
