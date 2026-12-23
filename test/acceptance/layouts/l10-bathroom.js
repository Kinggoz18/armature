// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(1.6,1.8,2.8); cam.lookAt(0,1,-0.7); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const wall = part('wall', shapes.box(3, 2.4, 0.1), mat.preset('plaster'), { at: [0, 1.2, -1], fixed: true });
  const sink = part('sink-cabinet', shapes.box(0.8, 0.85, 0.5), mat.preset('plastic-white'));
  const mirror = part('mirror', shapes.box(0.6, 0.8, 0.02), mat.preset('chrome'));
  attach(mirror, 'back').to(wall, 'front'); mirror.position.y = 1.6;
  const bin = part('bin', shapes.cylinder(0.13, 0.3), mat.preset('steel'), { at: [1, 0.15, 0] });
  rel.against(sink, wall); rel.aligned(sink, mirror, { axis: 'x' }); rel.near(bin, sink, { max: 0.25 }); rel.rightOf(bin, sink, { frame: 'camera:hero' });
  await solve();
}
