// expect: clean
// Ported from primitive/l08-classroom-row.js by scripts/port-primitive.ts; do not edit.
import * as THREE from 'three';
export default async function (arm) {
  const { part, mat, assembly, attach, rel, solve, look, geo } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(2.5,3,5.5); cam.lookAt(0,0.4,0); arm.camera('hero', cam);
  const floor = part('floor', geo.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const desks = [1, 2, 3, 4].map(i => part('desk-' + i, geo.box(0.7, 0.72, 0.5), mat.preset('pine'), { at: [i * 0.3 - 2, 0.36, 0.1 * i] }));
  rel.evenly(desks, { along: 'x' }); desks.slice(1).forEach(d => rel.aligned(d, desks[0], { axis: 'z' }));
  desks.slice(1).forEach((d, i) => rel.rightOf(d, desks[i], { frame: 'world', gap: 0.3 }));
  await solve();
}
