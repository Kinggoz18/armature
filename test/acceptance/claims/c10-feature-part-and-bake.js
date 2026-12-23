// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,0.9,-0.5); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const wall = part('wall', shapes.box(3, 2, 0.1), mat.preset('plaster'), { at: [0, 1, -1], fixed: true });
  const poster = part('poster', shapes.box(0.6, 0.8, 0.01), mat.pbr({ color: 0xcc4422 }));
  attach(poster, 'back').to(wall, 'front'); poster.position.y = 1.3;
  const crate = part('crate', shapes.box(0.3, 0.3, 0.3), mat.preset('pine'), { at: [0.8, 1.2, 0.2] });
  await bake.physics({ bodies: [crate], duration: 1.5 });
  claim.feature('poster'); claim.animates('crate', { channel: 'position.y', minRange: 0.5 });
}
