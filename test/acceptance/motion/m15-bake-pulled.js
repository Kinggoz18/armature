// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.6,1.8,2.2); cam.lookAt(0,0.1,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const ball = part('ball', shapes.sphere(0.15), mat.pbr({ color: 0xcc3333 }), { at: [1, 0.15, 0] });
  await bake.physics({ bodies: [{ object: ball, mode: 'pulled', target: t => ({ position: [Math.cos(t * 1.5), 0.15, Math.sin(t * 1.5)] }) }], duration: 3 });
}
