// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3,2.4,3.6); cam.lookAt(0,0.7,0); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const tableTop = part('table-top', shapes.box(2.4, 0.04, 0.9), mat.preset('oak'), { at: [0, 0, 0] });
  const tableLegs = [1, 2, 3, 4].map(i => part('table-leg-' + i, shapes.box(0.05, 0.72, 0.05), mat.preset('steel')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(tableLegs[i], 'top').to(tableTop, 'bottom-corner:' + c, { inset: 0.04 }));
  const table = assembly('table', [tableTop, ...tableLegs]);
  const lamps = [1, 2, 3].map(i => part('lamp-' + i, shapes.cylinder(0.08, 0.4), mat.preset('brass')));
  lamps.forEach(l => rel.on(l, tableTop)); rel.evenly(lamps, { along: 'x' }); rel.far(lamps[0], lamps[2], { min: 1.2 });
  const book = part('book', shapes.box(0.22, 0.04, 0.3), mat.preset('leather'));
  rel.on(book, tableTop); rel.near(book, lamps[1], { max: 0.2 });
  await solve();
}
