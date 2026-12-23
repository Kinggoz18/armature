// expect: clean
// solve: met
// rv4 apply() rebuilds the board; the search must not grow it through the wall.
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve, look, claim, param, objective, onClick } = arm.sdk;
  part('floor', shapes.box(12, 0.1, 12), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });
  look.preset('studio-soft');

  part('wall', shapes.box(0.1, 1.0, 1.0), mat.preset('concrete'), { at: [1.0, 0.5, 0], fixed: true });
  let board = null;
  const width = param('board-width', { min: 0.2, max: 2.0, init: 0.4 }, v => {
    if (board) arm.scene.remove(board);
    board = new THREE.Mesh(new THREE.BoxGeometry(v, 0.1, 0.6), new THREE.MeshStandardMaterial({ color: 0xaa8855 }));
    board.name = 'board'; board.position.set(-0.5 + v / 2, 0.05, 0); arm.scene.add(board);
  });
  shot('hero', { subject: 'wall', framing: 'three-quarter', fill: 0.6 });
  objective.maximize('frameShare', { of: 'board', from: 'hero' });
  objective.minimize('height', { of: 'board' });
  await solve();
}
