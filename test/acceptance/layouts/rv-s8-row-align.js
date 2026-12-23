// expect: relations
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
  const cs = [0, 1, 2].map(i => mkChair('chair-' + i, [i * 0.2, 0.23, 0]));
  rel.evenly(cs, { along: 'x' });
  rel.aligned(cs[0], cs[1], { axis: 'x' });   // "aligned along x": a model might expect a row, i.e. same z
  rel.aligned(cs[1], cs[2], { axis: 'x' });
  await solve();
}
