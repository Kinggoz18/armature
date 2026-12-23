// expect: connected
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const body = part('cart-body', shapes.box(1, 0.3, 0.6), mat.preset('steel'), { at: [0, 0.45, 0] });
  const wheels = [1, 2, 3, 4].map(i => { const w = part('wheel-' + i, shapes.cylinder(0.15, 0.06), mat.preset('rubber')); w.rotation.x = Math.PI / 2; return w; });
  ['-x-z', '+x-z', '-x+z'].forEach((c, i) => attach(wheels[i], 'top').to(body, 'bottom-corner:' + c, { inset: 0.12 }));
  attach(wheels[3], 'bottom').to(floor, 'top'); wheels[3].position.set(0.9, 0.15, 0.6);
  assembly('cart', [body, ...wheels]);
  await solve();
}
