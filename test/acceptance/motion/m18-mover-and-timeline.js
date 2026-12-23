// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(0,5,7); cam.lookAt(0,0,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const bot = part('robot', shapes.box(0.4, 0.8, 0.4), mat.preset('plastic-white'), { at: [-2, 0.4, 2] });
  await mover(bot, { path: [[-2, 2], [2, 2]], speed: 1 });
  part('gate', shapes.box(0.5, 0.5, 0.5), mat.pbr({ color: 8939178 }), { at: [0, 0.25, -1.5] });
  pose('g0', { gate: { rotY: 0 } }); pose('g1', { gate: { rotY: 90 } }); timeline('gate').between('g0', 'g1', { dur: 2 });
}
