// expect: supported
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.5,1.4,3); cam.lookAt(0,0.5,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  part('crate', shapes.box(0.3, 0.3, 0.3), mat.preset('pine'), { at: [0, 1.2, 0] });   // 1.05 m in the air
  animate('nothing', () => {}, { objects: [arm.scene.getObjectByName('crate')], duration: 1 });
}
