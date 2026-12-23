// expect: clean
// Ported from primitive/l07-garden.js by scripts/port-primitive.ts; do not edit.
import * as THREE from 'three';
export default async function (arm) {
  const { part, mat, assembly, attach, rel, solve, look, geo } = arm.sdk;
  const portedBall = r => geo.lathe(Array.from({ length: 33 }, (_, i) => [r * Math.sin(Math.PI * i / 32), -r * Math.cos(Math.PI * i / 32)]));
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.5,2.5,5); cam.lookAt(0,0.6,-0.8); arm.camera('hero', cam);
  const floor = part('floor', geo.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const bench = part('bench', geo.box(1.5, 0.45, 0.45), mat.preset('oak'));
  const p1 = part('planter-1', geo.cylinder(0.25, 0.5), mat.preset('concrete'), { at: [-2, 0.25, 0] });
  const p2 = part('planter-2', geo.cylinder(0.25, 0.5), mat.preset('concrete'), { at: [2, 0.25, 0] });
  const trunk = part('tree-trunk', geo.cylinder(0.12, 1.6), mat.preset('walnut'), { at: [0, 0.8, -2.2] });
  const crown = part('tree-crown', portedBall(0.7), mat.pbr({ color: 0x4a7a3a, roughness: 0.9 }));
  attach(crown, 'bottom').to(trunk, 'top', { gap: -0.1 });
  const tree = assembly('tree', [trunk, crown]);
  rel.symmetric(p1, p2, { about: bench, axis: 'x' }); rel.near(p1, bench, { max: 0.3 }); rel.near(p2, bench, { max: 0.3 });
  rel.far(tree, bench, { min: 1.2 }); rel.behind(tree, bench, { frame: 'world' }); rel.visibleFrom(bench, 'hero');
  await solve();
}
