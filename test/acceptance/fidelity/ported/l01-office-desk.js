// expect: clean
// Ported from primitive/l01-office-desk.js by scripts/port-primitive.ts; do not edit.
import * as THREE from 'three';
export default async function (arm) {
  const { part, mat, assembly, attach, rel, solve, look, geo } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  const floor = part('floor', geo.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const deskTop = part('desk-top', geo.box(1.4, 0.04, 0.7), mat.preset('oak'), { at: [0, 0, 0] });
  const deskLegs = [1, 2, 3, 4].map(i => part('desk-leg-' + i, geo.box(0.05, 0.71, 0.05), mat.preset('steel')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(deskLegs[i], 'top').to(deskTop, 'bottom-corner:' + c, { inset: 0.04 }));
  const desk = assembly('desk', [deskTop, ...deskLegs]);
  const lamp = part('lamp', geo.cylinder(0.07, 0.42), mat.preset('brass'));
  const monitor = part('monitor', geo.box(0.55, 0.34, 0.04), mat.preset('plastic-black'));
  const chair = part('chair', geo.box(0.5, 0.9, 0.5), mat.preset('fabric-grey'), { at: [0, 0.45, 1.2] });
  rel.on(lamp, deskTop); rel.on(monitor, deskTop);
  rel.leftOf(lamp, monitor, { frame: 'camera:hero' }); rel.near(lamp, monitor, { max: 0.3 });
  rel.facing(chair, desk); rel.near(chair, desk, { max: 0.3 });
  await solve();
}
