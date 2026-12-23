// expect: motion
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  part('wall', shapes.box(0.6, 2, 0.2), mat.preset('plaster'), { at: [0, 1, 0.6], fixed: true });
  part('door', shapes.box(1.6, 1.8, 0.08), mat.preset('oak'), { at: [0, 0.9, 0] });
  pose('shut', { door: { rotY: 0 } }); pose('open', { door: { rotY: 90 } }); timeline('swing').between('shut', 'open', { dur: 1.5 });
}
