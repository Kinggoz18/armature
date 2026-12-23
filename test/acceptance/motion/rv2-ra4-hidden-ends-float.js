// expect: supported
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.5,1.6,3); cam.lookAt(0,0.5,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  part('ref', shapes.box(0.3, 0.3, 0.3), mat.preset('oak'), { at: [0.6, 0.15, 0], fixed: true });
  const c = part('ghost', shapes.box(0.3, 0.3, 0.3), mat.preset('pine'), { at: [0, 1.4, 0] });
  animate('appear', t => { c.visible = t > 1 && t < 3; }, { objects: [c], duration: 4 });
}
