// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.5,1.4,3); cam.lookAt(0,0.5,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const c = part('crate', shapes.box(0.3, 0.3, 0.3), mat.pbr({ color: 0x4488cc, opacity: 1 }), { at: [0, 0.15, 0] });
  const d = part('dot', shapes.sphere(0.05), mat.pbr({ color: 0xcc4444 }), { at: [0.5, 0.05, 0] });
  animate('fx', t => { d.visible = Math.floor(t * 2) % 2 === 0; c.material.transparent = true; c.material.opacity = 0.4 + 0.6 * Math.abs(Math.sin(t)); c.material.color.setHSL((t / 3) % 1, 0.6, 0.5); }, { objects: [c, d], duration: 3 });
}
