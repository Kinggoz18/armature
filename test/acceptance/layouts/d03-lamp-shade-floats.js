// expect: connected
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(1.6,1.4,2.2); cam.lookAt(0,0.7,0); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const base = part('lamp-base', shapes.cylinder(0.12, 0.03), mat.preset('brass'), { at: [0, 0.015, 0] });
  const pole = part('lamp-pole', shapes.cylinder(0.015, 1.2), mat.preset('brass'));
  const shade = part('lamp-shade', shapes.frustum(0.12, 0.2, 0.25), mat.preset('paper'));
  attach(pole, 'bottom').to(base, 'top'); attach(shade, 'bottom').to(pole, 'top', { gap: 0.1 });
  assembly('lamp', [base, pole, shade]);
  await solve();
}
