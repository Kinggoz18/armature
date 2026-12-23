// expect: claims
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.2,1,1.6); cam.lookAt(0,0.2,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const s = state.define({ lamp: { on: false } });
  const base = part('lamp-base', shapes.cylinder(0.15, 0.05), mat.preset('brass'), { at: [0, 0.025, 0] });
  const shade = part('lamp-shade', shapes.sphere(0.18), mat.pbr({ color: 0x555555 }), { at: [0, 0.23, 0] });
  onClick(base, () => { s.lamp.on = true; shade.material.emissive.setHex(0xffcc55); });
  claim.responds({ click: 'lamp-shade' }, { state: 'lamp.on', becomes: true });
}
