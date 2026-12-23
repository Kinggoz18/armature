// expect: connected
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const seat = part('seat', shapes.box(0.45, 0.05, 0.45), mat.preset('oak'), { at: [0, 0.45, 0] });
  const legs = ['-x-z', '+x-z', '-x+z', '+x+z'].map((c, i) => { const l = part('leg-' + i, shapes.box(0.04, 0.425, 0.04), mat.preset('steel')); attach(l, 'top').to(seat, 'bottom-corner:' + c); return l; });
  const base = assembly('base', [seat, ...legs]);
  const bk = part('back-slat', shapes.box(0.45, 0.4, 0.04), mat.preset('oak'), { at: [0, 0.9, -0.3] }); // 5 cm above the seat: not touching
  const backs = assembly('backrest', [bk]);
  assembly('chair', [base, backs]);
}
