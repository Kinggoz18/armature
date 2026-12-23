// expect: claims
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.2,1,1.6); cam.lookAt(0,0.2,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const s = state.define({ gem: { taken: false } });
  const gem = part('gem', shapes.sphere(0.12), mat.pbr({ color: 0x22aaff }), { at: [0, 0.12, 0] });
  part('glass-case', shapes.box(0.5, 0.5, 0.5), mat.preset('glass'), { at: [0, 0.25, 0] });
  arm.allow.overlap('gem', 'glass-case', 'the gem sits inside the case');
  onClick(gem, () => { s.gem.taken = true; gem.visible = false; });
  claim.responds({ click: 'gem' }, { state: 'gem.taken', becomes: true });
}
