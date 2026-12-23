// expect: claims
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.5,1.4,3); cam.lookAt(0,0.5,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const s = state.define({ on: false });
  const box = part('box', shapes.box(0.4, 0.4, 0.4), mat.pbr({ color: 0x555555 }), { at: [0, 0.2, 0] });
  onClick(box, () => { s.on = true; box.material.color.setHex(0x55cc55); setTimeout(() => { s.on = false; box.material.color.setHex(0x555555); }, 20); });   // flips back at once
  claim.responds({ click: 'box' }, { state: 'on', becomes: true });
}
