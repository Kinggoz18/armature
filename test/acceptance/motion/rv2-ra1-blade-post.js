// expect: motion
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.5,1.6,3); cam.lookAt(0,0.5,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const g = new THREE.Group(); g.name = 'blade-grp'; arm.scene.add(g); g.position.set(0, 0.5, 0);
  const blade = part('blade', shapes.box(1.0, 0.02, 0.04), mat.preset('pine'), { at: [0, 0.5, 0] });
  g.add(blade); blade.position.set(0, 0, 0);
  arm.allow.floating('blade', 'spins on a hub that is not modelled');
  part('post', shapes.box(0.03, 1.0, 0.03), mat.preset('concrete'), { at: [0.45, 0.5, 0], fixed: true });
  animate('spin', t => { g.rotation.y = 1.0 + t * Math.PI / 2; }, { objects: [g], duration: 4, loop: 'repeat' });
}
