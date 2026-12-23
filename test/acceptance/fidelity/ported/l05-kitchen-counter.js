// expect: clean
// Ported from primitive/l05-kitchen-counter.js by scripts/port-primitive.ts; do not edit.
import * as THREE from 'three';
export default async function (arm) {
  const { part, mat, assembly, attach, rel, solve, look, geo } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(1.5,1.9,2.4); cam.lookAt(0,0.9,-0.9); arm.camera('hero', cam);
  const floor = part('floor', geo.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const wall = part('wall', geo.box(4, 2.4, 0.1), mat.preset('plaster'), { at: [0, 1.2, -1.2], fixed: true });
  const counter = part('counter', geo.box(2, 0.9, 0.6), mat.preset('marble'));
  const kettle = part('kettle', geo.cylinder(0.09, 0.22), mat.preset('chrome'));
  const toaster = part('toaster', geo.box(0.28, 0.2, 0.18), mat.preset('plastic-white'));
  const bowl = part('fruit-bowl', geo.lathe([[0.06, 0], [0.12, 0.02], [0.16, 0.08]]), mat.preset('ceramic'));
  rel.against(counter, wall); rel.on(kettle, counter); rel.on(toaster, counter); rel.on(bowl, counter);
  rel.leftOf(kettle, toaster, { frame: 'camera:hero' }); rel.far(kettle, toaster, { min: 0.25 }); rel.rightOf(bowl, toaster, { frame: 'camera:hero' });
  await solve();
}
