// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(2.6,2.2,3.4); cam.lookAt(0,0.4,0); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const rug = part('rug', shapes.box(2.2, 0.01, 2.2), mat.preset('fabric-blue'), { at: [0, 0.005, 0], fixed: true });
  const seat = part('armchair-seat', shapes.box(0.8, 0.45, 0.75), mat.preset('leather'));
  const back = part('armchair-back', shapes.box(0.8, 0.5, 0.15), mat.preset('leather'));
  attach(back, 'bottom-edge:-z').to(seat, 'top-edge:-z');
  const chair = assembly('armchair', [seat, back]);
  const side = part('side-table', shapes.cylinder(0.25, 0.55), mat.preset('walnut'), { at: [1.5, 0.275, 1] });
  const lamp = part('lamp', shapes.cylinder(0.07, 0.3), mat.preset('ceramic'));
  rel.on(chair, rug); rel.near(side, chair, { max: 0.2 }); rel.rightOf(side, chair, { frame: 'camera:hero' }); rel.on(lamp, side); rel.clear(chair, { front: 0.6 });
  await solve();
}
