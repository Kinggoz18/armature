// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(0,5,6); cam.lookAt(-1,0,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const bot = part('robot', shapes.box(0.4, 0.8, 0.4), mat.preset('plastic-white'), { at: [-3, 0.4, 0] });
  part('obstacle', shapes.box(0.6, 0.6, 0.6), mat.preset('concrete'), { at: [-1, 0.3, 0], fixed: true });
  await mover(bot, { path: [[-3, 0], [-2, 1], [0, 1], [1, 0]], speed: 1.5 });
}
