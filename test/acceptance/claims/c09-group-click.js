// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.6,1.6,2); cam.lookAt(0,0.3,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const s = state.define({ chest: { open: false } });
  const base = part('chest-base', shapes.box(0.8, 0.4, 0.5), mat.preset('walnut'), { at: [0, 0.2, 0] });
  const lid = part('chest-lid', shapes.box(0.8, 0.08, 0.5), mat.preset('walnut'));
  attach(lid, 'bottom').to(base, 'top');
  const chest = assembly('chest', [base, lid]);
  onClick(chest, () => { s.chest.open = true; lid.rotation.x = -0.6; lid.position.y += 0.12; lid.position.z -= 0.1; });
  claim.responds({ click: 'chest-lid' }, { state: 'chest.open', becomes: true });
}
