// expect: motion
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const crate = part('crate', shapes.box(0.5, 0.5, 0.5), mat.pbr({ color: 0x8866aa }), { at: [0, 0.25, 0] });
  let n = 0; animate('creep', () => { n += 1; crate.position.x = (n % 40) * 0.02; }, { objects: [crate], duration: 2 });
}
