// expect: clean
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(3,2.4,4); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  part('slider', shapes.box(0.5, 0.5, 0.5), mat.pbr({ color: 8939178 }), { at: [-1.5, 0.25, 1] });
  pose('s0', { slider: { x: -1.5 } }); pose('s1', { slider: { x: 1.5 } }); timeline('slide').between('s0', 's1', { dur: 2 }).loop('pingpong');
  const crate = part('crate', shapes.box(0.3, 0.3, 0.3), mat.preset('pine'), { at: [0, 1.5, -1] });
  await bake.physics({ bodies: [crate], duration: 1.5 });
  const orb = part('orb', shapes.sphere(0.15), mat.pbr({ color: 0x33aacc }), { at: [1.5, 1, -1] });
  arm.allow.floating(orb, 'a hovering light orb');
  animate('bob', t => { orb.position.y = 1 + 0.2 * Math.sin(t * 4); }, { objects: [orb] });
}
