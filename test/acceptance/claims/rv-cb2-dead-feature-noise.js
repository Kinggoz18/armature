// expect: claims
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(1.5,1.4,3); cam.lookAt(0,0.5,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const jitter = part('jitter', shapes.box(0.1, 0.1, 0.1), mat.pbr({ color: 0xcc4444 }), { at: [0.6, 0.05, 0] });
  jitter.onBeforeRender = () => { jitter.position.x = 0.6 + Math.random() * 0.05; };   // per-render noise, nothing to do with the feature
  part('lamp', shapes.cylinder(0.1, 0.3), mat.preset('brass'), { at: [0, 0.15, 0] });
  feature('lamp-glow', { enable: () => {}, disable: () => {} });   // dead: does nothing
  claim.feature('lamp-glow');
}
