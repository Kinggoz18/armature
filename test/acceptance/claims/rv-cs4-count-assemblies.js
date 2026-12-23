// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 80); cam.position.set(0,2.5,5); cam.lookAt(0,0.4,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const mk = (id, x) => { const seat = part(id + '-seat', shapes.box(0.45, 0.04, 0.45), mat.preset('oak'), { at: [x, 0.44, 0] }); const legs = ['-x-z', '+x-z', '-x+z', '+x+z'].map((c, i) => { const l = part(id + '-leg-' + i, shapes.box(0.04, 0.42, 0.04), mat.preset('steel')); attach(l, 'top').to(seat, 'bottom-corner:' + c, { inset: 0.02 }); return l; }); return assembly(id, [seat, ...legs]); };
  [-1.5, -0.5, 0.5, 1.5].forEach((x, i) => mk('chair-' + (i + 1), x));
  [0, 1, 2].forEach(i => part('stool-' + (i + 1), shapes.cylinder(0.15, 0.4), mat.preset('pine'), { at: [-1 + i, 0.2, -1.2] }));
  claim.count('chair', 4); claim.count('stool', 3);
}
