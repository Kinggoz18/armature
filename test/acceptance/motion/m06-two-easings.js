// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  part('a', shapes.box(0.5, 0.5, 0.5), mat.pbr({ color: 8939178 }), { at: [-1, 0.25, 0] }); part('b', shapes.box(0.5, 0.5, 0.5), mat.pbr({ color: 8939178 }), { at: [1, 0.25, 0] });
  pose('a0', { a: { y: 0.25 } }); pose('a1', { a: { y: 1 } }); pose('b0', { b: { rotY: 0 } }); pose('b1', { b: { rotY: 90 } });
  timeline('rise').between('a0', 'a1', { dur: 1.2, ease: 'in' }).loop('pingpong'); timeline('turn').between('b0', 'b1', { dur: 1.5, ease: 'out' });
}
