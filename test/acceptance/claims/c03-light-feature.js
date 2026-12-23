// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,1,-1); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  part('wall', shapes.box(4, 2.5, 0.1), mat.preset('plaster'), { at: [0, 1.25, -1], fixed: true });
  const warm = new THREE.PointLight(0xffaa66, 8, 6); warm.position.set(0, 1.2, -0.4); arm.scene.add(warm);
  feature('warm-light', { enable: () => { warm.visible = true; }, disable: () => { warm.visible = false; } });
  claim.feature('warm-light'); claim.visible('wall');
}
