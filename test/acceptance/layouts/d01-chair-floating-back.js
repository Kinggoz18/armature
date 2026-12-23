// expect: connected
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const seat = part('seat', shapes.box(0.45, 0.05, 0.45), mat.preset('pine'), { at: [0, 0.45, 0] });
  const legs = [1, 2, 3, 4].map(i => part('leg-' + i, shapes.box(0.04, 0.425, 0.04), mat.preset('pine')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(legs[i], 'top').to(seat, 'bottom-corner:' + c));
  const back = part('back', shapes.box(0.45, 0.5, 0.04), mat.preset('pine'));
  attach(back, 'bottom-edge:-z').to(seat, 'top-edge:-z', { gap: 0.08 });
  assembly('chair', [seat, back, ...legs]);
  await solve();
}
