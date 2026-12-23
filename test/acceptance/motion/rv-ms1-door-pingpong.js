// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.2,1.6,3.2); cam.lookAt(0.4,1,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const leaf = part('door-leaf', shapes.box(0.8, 2, 0.05), mat.preset('oak'), { at: [0.4, 1, 0] }); assembly('door', [leaf]);
  pose('closed', { door: { rotY: 0 } }); pose('open', { door: { rotY: 100 } });
  timeline('swing').between('closed', 'open', { dur: 1.5, ease: 'inOut' }).loop('pingpong');
}
