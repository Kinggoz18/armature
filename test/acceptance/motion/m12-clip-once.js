// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,1,-1); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const door = part('door', shapes.box(0.9, 2, 0.1), mat.preset('oak'), { at: [0, 1, -1] });
  const track = new THREE.NumberKeyframeTrack('.rotation[y]', [0, 1.5], [0, 1.2]);
  clip(door, new THREE.AnimationClip('open', 1.5, [track]), { loop: 'once' });
}
