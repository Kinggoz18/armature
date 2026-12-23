// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(2.6,2.4,3.6); cam.lookAt(0,0.9,0); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const stallTop = part('stall-top', shapes.box(2, 0.04, 0.8), mat.preset('oak'), { at: [0, 0, 0] });
  const stallLegs = [1, 2, 3, 4].map(i => part('stall-leg-' + i, shapes.box(0.05, 0.86, 0.05), mat.preset('steel')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(stallLegs[i], 'top').to(stallTop, 'bottom-corner:' + c, { inset: 0.04 }));
  const stall = assembly('stall', [stallTop, ...stallLegs]);
  const crates = [1, 2, 3].map(i => part('crate-' + i, shapes.box(0.4, 0.3, 0.4), mat.preset('pine')));
  crates.forEach(c => rel.on(c, stallTop)); rel.evenly(crates, { along: 'x' });
  crates.slice(1).forEach(c => rel.aligned(c, crates[0], { axis: 'z' }));
  const sign = part('sign', shapes.box(1, 0.3, 0.02), mat.preset('paper'));
  attach(sign, 'back').to(stallTop, 'front'); sign.position.y -= 0.12;
  await solve();
}
