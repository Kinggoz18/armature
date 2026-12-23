// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  part('ball', shapes.sphere(0.25), mat.pbr({ color: 0x3366cc }), { at: [0, 0.25, 0] });
  pose('low', { ball: { y: 0.25 } }); pose('high', { ball: { y: 1.4 } });
  timeline('bounce').between('low', 'high', { dur: 0.8, ease: 'inOut' }).loop('pingpong');
}
