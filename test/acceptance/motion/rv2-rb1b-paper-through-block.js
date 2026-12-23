// expect: motion
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(0,2,5); cam.lookAt(0,0.5,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  part('block', shapes.box(0.4, 1, 0.4), mat.preset('concrete'), { at: [1.5, 0.5, 0], fixed: true });
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.0015), new THREE.MeshStandardMaterial({ color: 0xcc3333, side: THREE.DoubleSide })); flag.name = 'flag'; flag.position.set(-3, 0.5, 0); arm.scene.add(flag);
  arm.allow.floating('flag', 'a banner carried on a pole that is not modelled');
  animate('carry', t => { flag.position.x = -3 + t * 1.5; }, { objects: [flag], duration: 4 });
}
