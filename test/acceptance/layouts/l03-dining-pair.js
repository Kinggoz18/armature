// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const tableTop = part('table-top', shapes.box(1.6, 0.04, 0.9), mat.preset('oak'), { at: [0, 0, 0] });
  const tableLegs = [1, 2, 3, 4].map(i => part('table-leg-' + i, shapes.box(0.05, 0.72, 0.05), mat.preset('steel')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(tableLegs[i], 'top').to(tableTop, 'bottom-corner:' + c, { inset: 0.04 }));
  const table = assembly('table', [tableTop, ...tableLegs]);
  const a = part('chair-1', shapes.box(0.45, 0.9, 0.45), mat.preset('pine'), { at: [-1.5, 0.45, 0] });
  const b = part('chair-2', shapes.box(0.45, 0.9, 0.45), mat.preset('pine'), { at: [1.5, 0.45, 0] });
  rel.symmetric(a, b, { about: table, axis: 'x' }); rel.facing(a, table); rel.facing(b, table);
  rel.near(a, table, { max: 0.15 }); rel.near(b, table, { max: 0.15 });
  await solve();
}
