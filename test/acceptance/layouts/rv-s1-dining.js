// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const mkChair = (id, at) => {
    const seat = part(id + '-seat', shapes.box(0.45, 0.04, 0.45), mat.preset('oak'), { at });
    const back = part(id + '-back', shapes.box(0.45, 0.5, 0.04), mat.preset('oak'));
    attach(back, 'bottom').to(seat, 'top-edge:-z');
    const legs = ['-x-z', '+x-z', '-x+z', '+x+z'].map((c, i) => { const l = part(id + '-leg-' + i, shapes.box(0.04, 0.42, 0.04), mat.preset('steel')); attach(l, 'top').to(seat, 'bottom-corner:' + c, { inset: 0.02 }); return l; });
    return assembly(id, [seat, back, ...legs]);
  };
  const tableTop = part('table-top', shapes.box(1.8, 0.04, 0.9), mat.preset('walnut'), { at: [0, 0.74, 0] });
  const tableLegs = ['-x-z', '+x-z', '-x+z', '+x+z'].map((c, i) => { const l = part('table-leg-' + i, shapes.box(0.06, 0.72, 0.06), mat.preset('steel')); attach(l, 'top').to(tableTop, 'bottom-corner:' + c, { inset: 0.05 }); return l; });
  const table = assembly('table', [tableTop, ...tableLegs]);
  const c1 = mkChair('chair-1', [-0.5, 0.23, 1.5]), c2 = mkChair('chair-2', [0.5, 0.23, 1.6]);
  const c3 = mkChair('chair-3', [-0.5, 0.23, -1.5]), c4 = mkChair('chair-4', [0.5, 0.23, -1.6]);
  for (const c of [c1, c2, c3, c4]) { rel.facing(c, table); rel.near(c, table, { max: 0.1 }); }
  rel.symmetric(c1, c2, { about: tableTop, axis: 'x' }); rel.symmetric(c3, c4, { about: tableTop, axis: 'x' });
  rel.aligned(c1, c3, { axis: 'x' });
  const plates = [1, 2, 3, 4].map(i => part('plate-' + i, shapes.cylinder(0.12, 0.02), mat.preset('ceramic')));
  const vase = part('vase', shapes.lathe([[0.03, 0], [0.06, 0.1], [0.04, 0.2], [0.05, 0.25]]), mat.preset('glass'));
  plates.forEach(p => rel.on(p, tableTop)); rel.on(vase, tableTop);
  rel.near(plates[0], c1, { max: 0.5 }); rel.near(plates[1], c2, { max: 0.5 }); rel.near(plates[2], c3, { max: 0.5 }); rel.near(plates[3], c4, { max: 0.5 });
  rel.far(plates[0], plates[1], { min: 0.5 });
  rel.clear(c1, { back: 0.5 });
  await solve();
}
