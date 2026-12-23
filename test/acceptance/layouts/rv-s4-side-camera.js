// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(5,2,0); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const tableTop = part('table-top', shapes.box(1.4, 0.04, 0.8), mat.preset('walnut'), { at: [0, 0.74, 0] });
  const tableLegs = ['-x-z', '+x-z', '-x+z', '+x+z'].map((c, i) => { const l = part('table-leg-' + i, shapes.box(0.06, 0.72, 0.06), mat.preset('steel')); attach(l, 'top').to(tableTop, 'bottom-corner:' + c, { inset: 0.05 }); return l; });
  const table = assembly('table', [tableTop, ...tableLegs]);
  const a = part('cup', shapes.cylinder(0.04, 0.1), mat.preset('ceramic')), b = part('book', shapes.box(0.2, 0.04, 0.28), mat.preset('leather')), c = part('apple', shapes.sphere(0.04), mat.preset('rubber')), d = part('jar', shapes.cylinder(0.05, 0.14), mat.preset('glass'));
  [a, b, c, d].forEach(o => rel.on(o, tableTop));
  rel.leftOf(a, b, { frame: 'camera:hero', gap: 0.05 });   // camera on +X looking -X: left is +Z
  rel.inFrontOf(c, b, { frame: 'camera:hero' });          // nearer to the camera: larger X
  rel.behind(d, b, { frame: 'camera:hero' });
  await solve();
}
