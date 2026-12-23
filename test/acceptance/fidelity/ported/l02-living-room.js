// expect: clean
// Ported from primitive/l02-living-room.js by scripts/port-primitive.ts; do not edit.
import * as THREE from 'three';
export default async function (arm) {
  const { part, mat, assembly, attach, rel, solve, look, geo } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.5,2.8,4.5); cam.lookAt(0,0.4,-0.6); arm.camera('hero', cam);
  const floor = part('floor', geo.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const wall = part('wall-back', geo.box(6, 2.6, 0.12), mat.preset('plaster'), { at: [0, 1.3, -2.5], fixed: true });
  const rug = part('rug', geo.box(2.4, 0.01, 1.7), mat.preset('fabric-blue'), { at: [0, 0.005, -0.6], fixed: true });
  const sofa = part('sofa', geo.box(2, 0.85, 0.9), mat.preset('fabric-grey'));
  const table = part('coffee-table', geo.box(1, 0.4, 0.55), mat.preset('walnut'));
  const tv = part('tv-stand', geo.box(1.6, 0.5, 0.4), mat.preset('plastic-black'), { at: [0, 0.25, 1.6] });
  rel.against(sofa, wall); rel.on(table, rug); rel.inFrontOf(table, sofa, { frame: 'world' }); rel.near(table, sofa, { max: 0.45 });
  rel.aligned(table, sofa, { axis: 'x' }); rel.aligned(tv, sofa, { axis: 'x' }); rel.far(tv, table, { min: 0.8 });
  await solve();
}
