// expect: motion
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(0,4,6); cam.lookAt(0,0,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  part('wall', shapes.box(0.1, 1, 2), mat.preset('concrete'), { at: [1.5, 0.5, 0], fixed: true });
  const c = part('crate', shapes.box(0.3, 0.3, 0.3), mat.preset('pine'), { at: [-4, 0.15, 0] });
  pose('a', { crate: { x: -4 } }); pose('b', { crate: { x: 4 } }); timeline('slide').between('a', 'b', { dur: 6, ease: 'linear' });   // 1.33 m/s: through the wall around t = 3
}
