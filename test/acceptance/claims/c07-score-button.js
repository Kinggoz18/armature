// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.2,1.4,1.6); cam.lookAt(0,0,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const s = state.define({ score: 0 });
  const button = part('button', shapes.cylinder(0.15, 0.1), mat.pbr({ color: 0xaa2222 }), { at: [0, 0.05, 0] });
  onClick(button, () => { s.score += 1; button.material.color.setHex(0x22aa22); });
  claim.state('score', { equals: 0 }); claim.responds({ click: 'button' }, { state: 'score', becomes: 1 });
}
