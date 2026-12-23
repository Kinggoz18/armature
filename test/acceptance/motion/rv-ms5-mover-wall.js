// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(0,6,5); cam.lookAt(0,0,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  part('wall', shapes.box(0.2, 1, 3), mat.preset('concrete'), { at: [0, 0.5, 0], fixed: true });
  const bot = part('robot', shapes.box(0.4, 0.8, 0.4), mat.preset('plastic-white'), { at: [-3, 0.4, 0] });
  await mover(bot, { path: [[-3, 0], [-3, 2.5], [3, 2.5], [3, 0]], speed: 1.5 });
}
