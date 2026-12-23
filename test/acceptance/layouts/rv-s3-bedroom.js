// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  arm.stage({ bounds: [6, 3, 6] });
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const wall = part('wall-n', shapes.box(6, 2.6, 0.1), mat.preset('plaster'), { at: [0, 1.3, -2.95], fixed: true });
  const bed = part('bed', shapes.box(1.6, 0.5, 2.0), mat.preset('fabric-blue'), { at: [0.3, 0.25, -1.8] });
  const n1 = part('nightstand-l', shapes.box(0.45, 0.5, 0.4), mat.preset('walnut')), n2 = part('nightstand-r', shapes.box(0.45, 0.5, 0.4), mat.preset('walnut'));
  const l1 = part('lamp-l', shapes.cylinder(0.08, 0.35), mat.preset('brass')), l2 = part('lamp-r', shapes.cylinder(0.08, 0.35), mat.preset('brass'));
  const ward = part('wardrobe', shapes.box(1.2, 2.0, 0.6), mat.preset('pine'), { at: [-2, 1, 0] });
  rel.against(bed, wall); rel.against(n1, wall); rel.against(n2, wall);
  rel.symmetric(n1, n2, { about: bed, axis: 'x' }); rel.leftOf(n1, bed, { frame: 'world' }); rel.rightOf(n2, bed, { frame: 'world' });
  rel.near(n1, bed, { max: 0.05 }); rel.near(n2, bed, { max: 0.05 });
  rel.on(l1, n1); rel.on(l2, n2);
  rel.against(ward, wall); rel.far(ward, bed, { min: 0.5 });
  rel.clear(bed, { front: 0.8 });
  await solve();
}
