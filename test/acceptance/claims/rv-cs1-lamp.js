// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.5,1.4,3); cam.lookAt(0,0.5,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const s = state.define({ lamp: { on: false } });
  const lamp = part('lamp', shapes.sphere(0.2), mat.pbr({ color: 0x555555 }), { at: [0, 0.2, 0] });
  const light = new THREE.PointLight(0xffcc55, 0, 3); light.position.set(0, 0.5, 0.3); light.name = 'lamp-light'; arm.scene.add(light);
  const set = on => { lamp.material.emissive.setHex(on ? 0xffcc55 : 0); light.intensity = on ? 6 : 0; };
  onClick(lamp, () => { s.lamp.on = !s.lamp.on; set(s.lamp.on); });
  feature('lamp-glow', { enable: () => set(true), disable: () => set(false) });
  claim.present('lamp'); claim.visible('lamp'); claim.feature('lamp-glow');
  claim.responds({ click: 'lamp' }, { state: 'lamp.on', becomes: true });
}
