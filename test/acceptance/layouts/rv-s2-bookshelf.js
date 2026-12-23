// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 80); cam.position.set(3.2,2.4,4.2); cam.lookAt(0,0.6,0); arm.camera('hero', cam);
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });

  const mkShelf = () => {
    const sides = [-1, 1].map((s, i) => part('side-' + i, shapes.box(0.02, 1.6, 0.3), mat.preset('pine'), { at: [s * 0.4, 0.8, -1.5] }));
    const boards = [0, 1, 2, 3].map(i => part('board-' + i, shapes.box(0.78, 0.02, 0.3), mat.preset('pine')));
    boards.forEach((b, i) => attach(b, 'left').to(sides[0], 'right-edge:+y'.replace('right-edge:+y', 'right'), { gap: 0 }));
    return assembly('shelf', [...sides, ...boards]);
  };
  const shelf = mkShelf();
  // lift boards to different heights, still touching both sides
  shelf.children.filter(c => c.name.startsWith('board-')).forEach((b, i) => { b.position.y = 0.01 + i * 0.5; });
  const books = [1, 2, 3, 4, 5, 6].map(i => part('book-' + i, shapes.box(0.04 + 0.01 * i, 0.22, 0.16), mat.preset(['leather', 'fabric-blue', 'paper'][i % 3])));
  const boardMesh = n => shelf.children.find(c => c.name === n);
  books.slice(0, 4).forEach(b => rel.on(b, boardMesh('board-1')));
  books.slice(4).forEach(b => rel.on(b, boardMesh('board-2')));
  rel.evenly(books.slice(0, 4), { along: 'x' });
  rel.against(books[4], books[5]);
  await solve();
}
