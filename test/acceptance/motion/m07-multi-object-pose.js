// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  part('p1', shapes.box(0.5, 0.5, 0.5), mat.pbr({ color: 8939178 }), { at: [-1.2, 0.25, 0] }); part('p2', shapes.box(0.5, 0.5, 0.5), mat.pbr({ color: 8939178 }), { at: [0, 0.25, 0] }); part('p3', shapes.box(0.5, 0.5, 0.5), mat.pbr({ color: 8939178 }), { at: [1.2, 0.25, 0] });
  pose('flat', { p1: { y: 0.25 }, p2: { y: 0.25 }, p3: { y: 0.25 } }); pose('wave', { p1: { y: 0.6 }, p2: { y: 1 }, p3: { y: 0.6 } });
  timeline('wave').between('flat', 'wave', { dur: 1, ease: 'smooth' }).loop('pingpong');
}
