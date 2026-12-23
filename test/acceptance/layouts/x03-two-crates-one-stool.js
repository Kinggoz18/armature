// expect: relations
// conflict: on(crate-a, stool) | on(crate-b, stool)
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const stool = part('stool', shapes.cylinder(0.25, 0.6), mat.preset('pine'), { at: [0, 0.3, 0], fixed: true });
  const a = part('crate-a', shapes.box(0.4, 0.3, 0.4), mat.preset('pine')), b = part('crate-b', shapes.box(0.4, 0.3, 0.4), mat.preset('pine'));
  rel.on(a, stool); rel.on(b, stool);
  await solve();
}
