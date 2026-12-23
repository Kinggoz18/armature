// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.5,2.8,5.5); cam.lookAt(0,0.9,0); arm.camera('hero', cam);
  const floor = part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const stage = part('stage', shapes.box(4, 0.4, 2.5), mat.preset('plastic-black'), { at: [0, 0.2, 0], fixed: true });
  const mic = part('mic-stand', shapes.cylinder(0.03, 1.5), mat.preset('chrome'));
  const s1 = part('speaker-1', shapes.box(0.5, 0.9, 0.45), mat.preset('rubber')), s2 = part('speaker-2', shapes.box(0.5, 0.9, 0.45), mat.preset('rubber'));
  rel.on(mic, stage); rel.on(s1, stage); rel.on(s2, stage); rel.symmetric(s1, s2, { about: mic, axis: 'x' });
  rel.far(s1, s2, { min: 2.4 }); rel.aligned(mic, stage, { axis: 'x' }); rel.inFrontOf(mic, s1, { frame: 'world' });
  await solve();
}
