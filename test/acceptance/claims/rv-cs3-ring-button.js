// expect: clean
// A case found in review. The program below is kept as it was written, with one line added:
// arm.allow.floating(ring, ...), because the ring stands free in the air (the click, not support, is under test).
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(0,0.8,3); cam.lookAt(0,0.5,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  part('wall', shapes.box(4, 3, 0.1), mat.preset('plaster'), { at: [0, 1.5, -0.5], fixed: true });
  const s = state.define({ pressed: false });
  const ring = part('ring', shapes.torus(0.25, 0.05), mat.pbr({ color: 0xaa3333 }), { at: [0, 0.6, 0.1] });
  arm.allow.floating(ring, 'a free-standing ring button');
  onClick(ring, () => { s.pressed = true; ring.material.color.setHex(0x33aa33); });
  claim.responds({ click: 'ring' }, { state: 'pressed', becomes: true });
}
