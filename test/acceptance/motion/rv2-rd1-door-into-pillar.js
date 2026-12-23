// expect: motion
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(0,3,4); cam.lookAt(0,0.5,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const hinge = new THREE.Group(); hinge.name = 'hinge'; hinge.position.set(-0.45, 0, 0); arm.scene.add(hinge);
  const d = part('door', shapes.box(0.9, 2.0, 0.04), mat.preset('oak'), { at: [0, 1.0, 0] }); hinge.add(d); d.position.set(0.45, 1.0, 0);
  part('jamb', shapes.box(0.05, 2.1, 0.1), mat.preset('walnut'), { at: [-0.5, 1.05, 0], fixed: true });
  part('pillar', shapes.box(0.1, 2.2, 0.1), mat.preset('concrete'), { at: [0.045, 1.1, 0.495], fixed: true });
  animate('open', t => { const k = Math.min(1, t / 2); hinge.rotation.y = -k * Math.PI * 100 / 180; }, { objects: [hinge], duration: 2 });
}
