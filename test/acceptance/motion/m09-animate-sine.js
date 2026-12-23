// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const orb = part('orb', shapes.sphere(0.2), mat.pbr({ color: 0x66cc88 }), { at: [0, 0.8, 0] });
  arm.allow.floating(orb, 'a hovering light orb');
  animate('hover', t => { orb.position.y = 0.8 + 0.3 * Math.sin(t * 3); }, { objects: [orb] });
}
