// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.2,1,1.6); cam.lookAt(0,0.2,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const s = state.define({ lamp: { on: false } });
  const lamp = part('lamp', shapes.sphere(0.2), mat.pbr({ color: 0x555555 }), { at: [0, 0.2, 0] });
  onClick(lamp, () => { s.lamp.on = !s.lamp.on; lamp.material.emissive.setHex(s.lamp.on ? 0xffcc55 : 0x000000); });
  claim.present('lamp'); claim.visible('lamp'); claim.state('lamp.on', { equals: false });
  claim.responds({ click: 'lamp' }, { state: 'lamp.on', becomes: true });
}
