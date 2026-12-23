// expect: relations
// conflict: near(side-table, armchair, max 0.2) | far(side-table, armchair, min 1)
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const a = part('armchair', shapes.box(0.8, 0.9, 0.8), mat.preset('leather'), { at: [-1, 0.45, 0] });
  const b = part('side-table', shapes.box(0.5, 0.55, 0.5), mat.preset('walnut'), { at: [1, 0.275, 0] });
  rel.near(b, a, { max: 0.2 }); rel.far(b, a, { min: 1 });
  await solve();
}
