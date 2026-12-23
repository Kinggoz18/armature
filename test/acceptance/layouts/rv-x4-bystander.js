// expect: relations
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const deskTop = part('desk-top', shapes.box(1.4, 0.04, 0.7), mat.preset('walnut'), { at: [0, 0.74, 0] });
  const deskLegs = ['-x-z', '+x-z', '-x+z', '+x+z'].map((c, i) => { const l = part('desk-leg-' + i, shapes.box(0.06, 0.72, 0.06), mat.preset('steel')); attach(l, 'top').to(deskTop, 'bottom-corner:' + c, { inset: 0.05 }); return l; });
  const desk = assembly('desk', [deskTop, ...deskLegs]);
  const lamp = part('lamp', shapes.cylinder(0.07, 0.35), mat.preset('brass')), mug = part('mug', shapes.cylinder(0.04, 0.1), mat.preset('ceramic')), monitor = part('monitor', shapes.box(0.55, 0.34, 0.03), mat.preset('plastic-black'));
  rel.on(lamp, deskTop); rel.on(mug, deskTop); rel.on(monitor, deskTop);
  rel.near(lamp, monitor, { max: 0.3 });
  rel.leftOf(lamp, mug, { frame: 'world' }); rel.rightOf(lamp, mug, { frame: 'world' });
  rel.far(mug, monitor, { min: 0.2 });
  await solve();
}
