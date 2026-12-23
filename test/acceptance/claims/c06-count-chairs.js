// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  part('table', shapes.box(1.2, 0.75, 0.8), mat.preset('oak'), { at: [0, 0.375, 0] });
  [[-1, 0], [1, 0], [0, -0.9], [0, 0.9]].forEach(([x, z], i) => part('chair-' + (i + 1), shapes.box(0.45, 0.9, 0.45), mat.preset('pine'), { at: [x, 0.45, z] }));
  claim.count('chair', 4); claim.present('table'); claim.visible('table');
}
