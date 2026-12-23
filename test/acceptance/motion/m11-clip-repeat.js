// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const drone = part('drone', shapes.box(0.4, 0.1, 0.4), mat.preset('plastic-black'), { at: [0, 1, 0] });
  arm.allow.floating(drone, 'a hovering drone');
  const track = new THREE.VectorKeyframeTrack('.position', [0, 1, 2], [0, 1, 0, 1, 1.4, 0, 0, 1, 0]);
  clip(drone, new THREE.AnimationClip('hover', 2, [track]), { loop: 'repeat' });
}
