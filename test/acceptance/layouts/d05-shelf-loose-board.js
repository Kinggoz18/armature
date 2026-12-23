// expect: connected
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(1.6,1.3,1.8); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const s1 = part('side-1', shapes.box(0.03, 1.2, 0.3), mat.preset('pine'), { at: [-0.4, 0.6, 0] });
  const s2 = part('side-2', shapes.box(0.03, 1.2, 0.3), mat.preset('pine'));
  const b1 = part('board-1', shapes.box(0.77, 0.025, 0.3), mat.preset('pine'));
  attach(b1, 'left').to(s1, 'right'); attach(s2, 'left').to(b1, 'right');
  const b2 = part('board-2', shapes.box(0.7, 0.025, 0.3), mat.preset('pine'));
  attach(b2, 'bottom').to(b1, 'top', { gap: 0.4 });
  assembly('shelf', [s1, s2, b1, b2]);
  await solve();
}
