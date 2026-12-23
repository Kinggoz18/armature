// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(0,1.6,5); cam.lookAt(0,0.8,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const pillar = part('pillar', shapes.box(0.6, 2.4, 0.6), mat.preset('concrete'), { at: [0, 1.2, 2], fixed: true });
  const statue = part('statue', shapes.cylinder(0.2, 1.2), mat.preset('marble'), { at: [0, 0.6, 0] });
  rel.visibleFrom(statue, 'hero');
  rel.near(statue, pillar, { max: 3 });
  await solve();
}
