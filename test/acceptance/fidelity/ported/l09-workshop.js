// expect: clean
// Ported from primitive/l09-workshop.js by scripts/port-primitive.ts; do not edit.
import * as THREE from 'three';
export default async function (arm) {
  const { part, mat, assembly, attach, rel, solve, look, geo } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  const floor = part('floor', geo.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const benchTop = part('bench-top', geo.box(1.8, 0.04, 0.7), mat.preset('oak'), { at: [0, 0, 0] });
  const benchLegs = [1, 2, 3, 4].map(i => part('bench-leg-' + i, geo.box(0.05, 0.86, 0.05), mat.preset('steel')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(benchLegs[i], 'top').to(benchTop, 'bottom-corner:' + c, { inset: 0.04 }));
  const bench = assembly('bench', [benchTop, ...benchLegs]);
  const vise = part('vise', geo.box(0.2, 0.15, 0.18), mat.preset('steel'));
  const hammer = part('hammer', geo.box(0.3, 0.04, 0.06), mat.preset('rubber'));
  const box = part('toolbox', geo.box(0.5, 0.25, 0.3), mat.pbr({ color: 0xaa2222, roughness: 0.5 }), { at: [1.5, 0.125, 1] });
  rel.on(vise, benchTop); rel.on(hammer, benchTop); rel.far(vise, hammer, { min: 0.3 });
  rel.near(box, bench, { max: 0.5 }); rel.clear(bench, { front: 0.8 });
  await solve();
}
