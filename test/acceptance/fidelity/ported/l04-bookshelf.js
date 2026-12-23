// expect: clean
// Ported from primitive/l04-bookshelf.js by scripts/port-primitive.ts; do not edit.
import * as THREE from 'three';
export default async function (arm) {
  const { part, mat, assembly, attach, rel, solve, look, geo } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(1.6,1.3,1.6); cam.lookAt(0,0.6,-1); arm.camera('hero', cam);
  const floor = part('floor', geo.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const side1 = part('shelf-side-1', geo.box(0.03, 1.2, 0.3), mat.preset('pine'), { at: [-0.4, 0.6, -1] });
  const side2 = part('shelf-side-2', geo.box(0.03, 1.2, 0.3), mat.preset('pine'));
  const board = part('shelf-board', geo.box(0.77, 0.025, 0.3), mat.preset('pine'));
  attach(board, 'left').to(side1, 'right'); attach(side2, 'left').to(board, 'right'); board.position.y += 0.2;
  const unit = assembly('shelf', [side1, side2, board]);
  const books = [1, 2, 3, 4].map(i => part('book-' + i, geo.box(0.04, 0.24, 0.18), mat.preset(i % 2 ? 'leather' : 'paper')));
  books.forEach(b => rel.on(b, board)); rel.evenly(books, { along: 'x' });
  await solve();
}
