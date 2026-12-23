// expect: claims
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(0,1.2,4); cam.lookAt(0,1,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  part('wall', shapes.box(3, 2, 0.2), mat.preset('plaster'), { at: [0, 1, 0], fixed: true });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 12), new THREE.MeshBasicMaterial({ color: 0xffdd88 })); halo.name = 'halo'; halo.position.set(0, 1, -1); arm.scene.add(halo);
  arm.allow.floating(halo, 'a glow');
  feature('glow', { enable: () => { halo.visible = true; }, disable: () => { halo.visible = false; } });
  claim.feature('glow');
}
