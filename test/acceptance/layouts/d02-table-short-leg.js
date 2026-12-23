// expect: connected
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const top = part('table-top', shapes.box(1.2, 0.04, 0.7), mat.preset('oak'), { at: [0, 0.75, 0] });
  const legs = [1, 2, 3, 4].map(i => part('leg-' + i, shapes.box(0.05, i === 4 ? 0.6 : 0.73, 0.05), mat.preset('steel')));
  ['-x-z', '+x-z', '-x+z'].forEach((c, i) => attach(legs[i], 'top').to(top, 'bottom-corner:' + c, { inset: 0.04 }));
  attach(legs[3], 'bottom').to(floor, 'top'); legs[3].position.set(0.56, 0.3, 0.31);
  assembly('table', [top, ...legs]);
  await solve();
}
