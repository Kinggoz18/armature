// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,1,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const post = part('post', shapes.box(0.1, 1.2, 0.1), mat.preset('steel'), { at: [0, 0.6, 0], fixed: true });
  const arm1 = part('arm', shapes.box(0.8, 0.06, 0.06), mat.preset('oak'), { at: [0.45, 1.23, 0] });
  arm.allow.floating(arm1, 'held by its motor hinge on the post');
  await bake.physics({ bodies: [{ object: arm1, mode: 'motor', hinge: { anchor: [0.05, 1.23, 0], axis: [0, 0, 1], angle: t => Math.min(t, 1) * 50 } }], duration: 2 });
}
