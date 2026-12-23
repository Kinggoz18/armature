// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.5,1.6,3); cam.lookAt(0,0.5,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const g = new THREE.Group(); g.name = 'prop-grp'; arm.scene.add(g); g.position.set(0, 0.6, 0);
  const b = part('blade', shapes.box(0.8, 0.01, 0.06), mat.preset('plastic-black'), { at: [0, 0.6, 0] }); g.add(b); b.position.set(0,0,0);
  part('mast', shapes.box(0.04, 0.5, 0.04), mat.preset('steel'), { at: [0, 0.25, 0], fixed: true });
  arm.allow.floating('blade', 'on its hub');
  animate('spin', t => { g.rotation.y = t * Math.PI * 2 * 40; }, { objects: [g], duration: 1, loop: 'repeat' });
}
