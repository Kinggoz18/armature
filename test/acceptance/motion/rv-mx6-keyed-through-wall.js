// expect: motion
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(0,4,6); cam.lookAt(0,0,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  part('wall', shapes.box(0.1, 1, 2), mat.preset('concrete'), { at: [0, 0.5, 0], fixed: true });
  const c = part('crate', shapes.box(0.3, 0.3, 0.3), mat.preset('pine'), { at: [-2, 0.15, 0] });
  await bake.physics({ bodies: [{ object: c, mode: 'keyed', target: t => ({ position: [-2 + 4 * t / 3, 0.15, 0] }) }], duration: 3 });
}
