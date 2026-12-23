// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const paddle = part('paddle', shapes.box(0.1, 0.4, 0.6), mat.preset('steel'), { at: [-1.5, 0.2, 0] });
  const crate = part('crate', shapes.box(0.3, 0.3, 0.3), mat.preset('pine'), { at: [0, 0.15, 0] });
  await bake.physics({ bodies: [{ object: paddle, mode: 'keyed', target: t => ({ position: [-1.5 + Math.min(t, 1.5) * 1.2, 0.2, 0] }) }, crate], duration: 2.5 });
}
