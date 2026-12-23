// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  part('crate', shapes.box(0.5, 0.5, 0.5), mat.pbr({ color: 8939178 }), { at: [-1, 0.25, 0] });
  pose('a', { crate: { x: -1 } }); pose('b', { crate: { x: 1.5 } });
  timeline('slide').between('a', 'b', { dur: 2, ease: 'linear' });
  claim.animates('crate', { channel: 'position.x', minRange: 2 });
}
