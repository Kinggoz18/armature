// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3,2.6,4.5); cam.lookAt(0,0.5,-0.4); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const tables = [1, 2, 3].map(i => part('table-' + i, shapes.cylinder(0.35, 0.75), mat.preset('marble'), { at: [i - 2.2, 0.375, 0.3 * i] }));
  const counter = part('counter', shapes.box(2.5, 1.05, 0.6), mat.preset('walnut'), { at: [0, 0.525, -1.5] });
  rel.evenly(tables, { along: 'x' }); tables.forEach(t => rel.inFrontOf(t, counter, { frame: 'world', gap: 0.6 }));
  tables.slice(1).forEach(t => rel.aligned(t, tables[0], { axis: 'z' })); rel.far(tables[0], tables[2], { min: 1.6 });
  await solve();
}
