// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,-2); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const wall = part('wall-n', shapes.box(6, 2.6, 0.1), mat.preset('plaster'), { at: [0, 1.3, -2.95], fixed: true });
  const n = part('nightstand', shapes.box(0.45, 0.5, 0.4), mat.preset('walnut'), { at: [0, 0.25, -2.7] }); const l = part('lamp', shapes.cylinder(0.08, 0.35), mat.preset('brass'), { at: [0,0.675,-2.7] }); rel.against(n, wall); rel.on(l, n); await solve();
}
