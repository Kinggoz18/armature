// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.5,4); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const ball = part('ball', shapes.sphere(0.2), mat.preset('rubber'), { at: [-1.5, 2.2, 0] });
  const leaf = part('gate', shapes.box(0.8, 1.2, 0.05), mat.preset('oak'), { at: [0.4, 0.6, 0] });
  await bake.physics({ bodies: [ball, { object: leaf, mode: 'motor', hinge: { anchor: [0, 0.6, 0], axis: [0, 1, 0], angle: t => Math.min(90, 90 * t) } }], duration: 3 });
}
