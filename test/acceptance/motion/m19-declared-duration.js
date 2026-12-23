// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.6,1.4,2); cam.lookAt(0,0,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  duration(3);
  const top = part('top', shapes.cylinder(0.3, 0.1), mat.pbr({ color: 0xaa44aa }), { at: [0, 0.05, 0] });
  animate('turn', t => { top.rotation.y = t * Math.PI; }, { objects: [top], duration: 2, loop: 'repeat' });
}
