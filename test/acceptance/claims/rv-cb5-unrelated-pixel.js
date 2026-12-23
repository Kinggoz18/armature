// expect: claims
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.5,1.4,3); cam.lookAt(0,0.5,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const s = state.define({ on: false });
  const lamp = part('lamp', shapes.sphere(0.2), mat.pbr({ color: 0x555555 }), { at: [0, 0.2, 0] });
  const marker = part('marker', shapes.box(0.2, 0.2, 0.2), mat.pbr({ color: 0x3355aa }), { at: [0.8, 0.1, 0] });
  onClick(lamp, () => { s.on = true; marker.visible = !marker.visible; });   // the lamp itself never lights
  claim.responds({ click: 'lamp' }, { state: 'on', becomes: true });
}
