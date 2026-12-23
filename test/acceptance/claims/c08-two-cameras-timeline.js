// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(2,1.6,2.6); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const cam2 = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam2.position.set(-3, 2, 3); cam2.lookAt(0, 0.6, 0); arm.camera('side', cam2);
  part('ball', shapes.sphere(0.25), mat.pbr({ color: 0x3366cc }), { at: [0, 0.25, 0] });
  pose('low', { ball: { y: 0.25 } }); pose('high', { ball: { y: 1.2 } });
  timeline('bounce').between('low', 'high', { dur: 0.6, ease: 'out' }).loop('pingpong');
  claim.visible('ball', { camera: 'side' }); claim.visible('ball', { camera: 'hero' }); claim.animates('ball', { channel: 'position.y', minRange: 0.8 });
}
