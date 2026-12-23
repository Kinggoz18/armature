// expect: connected
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const base = part('base', shapes.cylinder(0.12, 0.03), mat.preset('brass'), { at: [0, 0.015, 0] });
  const stem = part('stem', shapes.cylinder(0.015, 0.4), mat.preset('brass'), { at: [0, 0.245, 0] });  // 1.5 cm above the base: floats
  const shade = part('shade', shapes.frustum(0.1, 0.16, 0.2), mat.preset('paper'));
  attach(shade, 'bottom').to(stem, 'top');
  assembly('lamp', [base, stem, shade]);
}
