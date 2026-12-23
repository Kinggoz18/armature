// expect: relations
// conflict: leftOf(lamp, vase, frame world) | rightOf(lamp, vase, frame world)
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const deskTop = part('desk-top', shapes.box(1.4, 0.04, 0.7), mat.preset('oak'), { at: [0, 0, 0] });
  const deskLegs = [1, 2, 3, 4].map(i => part('desk-leg-' + i, shapes.box(0.05, 0.71, 0.05), mat.preset('steel')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(deskLegs[i], 'top').to(deskTop, 'bottom-corner:' + c, { inset: 0.04 }));
  const desk = assembly('desk', [deskTop, ...deskLegs]);
  const lamp = part('lamp', shapes.cylinder(0.07, 0.4), mat.preset('brass')), vase = part('vase', shapes.cylinder(0.06, 0.25), mat.preset('ceramic'));
  rel.on(lamp, deskTop); rel.on(vase, deskTop);
  rel.leftOf(lamp, vase, { frame: 'world' }); rel.rightOf(lamp, vase, { frame: 'world' });
  await solve();
}
