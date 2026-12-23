// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(1,0.4,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const top = part('r-top', shapes.cylinder(0.5, 0.04), mat.preset('oak'), { at: [0, 0.74, 0] });
  const leg = part('r-leg', shapes.cylinder(0.05, 0.72), mat.preset('steel')); attach(leg, 'top').to(top, 'bottom');
  assembly('round-table', [top, leg]);
  const lamp = part('lamp', shapes.cylinder(0.06, 0.3), mat.preset('brass'), { at: [0.42, 0.95, 0.42] });   // in the AABB corner, 0.59 m from the centre: off the disc
  rel.on(lamp, top);
  await solve();
}
