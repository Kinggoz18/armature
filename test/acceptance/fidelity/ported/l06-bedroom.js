// expect: clean
// Ported from primitive/l06-bedroom.js by scripts/port-primitive.ts; do not edit.
import * as THREE from 'three';
export default async function (arm) {
  const { part, mat, assembly, attach, rel, solve, look, geo } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3,2.6,3.8); cam.lookAt(0,0.5,-1); arm.camera('hero', cam);
  const floor = part('floor', geo.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const wall = part('wall', geo.box(5, 2.5, 0.1), mat.preset('plaster'), { at: [0, 1.25, -2], fixed: true });
  const bed = part('bed', geo.box(1.6, 0.55, 2), mat.preset('fabric-grey'));
  const n1 = part('nightstand-1', geo.box(0.45, 0.5, 0.4), mat.preset('walnut'), { at: [-1.5, 0.25, -1.5] });
  const n2 = part('nightstand-2', geo.box(0.45, 0.5, 0.4), mat.preset('walnut'), { at: [1.5, 0.25, -1.5] });
  const l1 = part('lamp-1', geo.cylinder(0.08, 0.35), mat.preset('ceramic')), l2 = part('lamp-2', geo.cylinder(0.08, 0.35), mat.preset('ceramic'));
  rel.against(bed, wall); rel.against(n1, wall); rel.against(n2, wall);
  rel.leftOf(n1, bed, { frame: 'world' }); rel.rightOf(n2, bed, { frame: 'world' }); rel.near(n1, bed, { max: 0.1 }); rel.near(n2, bed, { max: 0.1 });
  rel.on(l1, n1); rel.on(l2, n2);
  await solve();
}
