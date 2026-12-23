// expect: clean
// k12 A bookshelf against a wall, with books (tall subject at a wall). Front, neutral, low.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(10, 0.1, 10), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });
  part('wall', shapes.box(4, 2.6, 0.1), mat.preset('plaster'), { at: [0, 1.3, -0.05], fixed: true });
  const left = part('shelf-side-l', shapes.box(0.02, 1.8, 0.3), mat.preset('pine'), { at: [-0.41, 0.9, 0.15] });
  const right = part('shelf-side-r', shapes.box(0.02, 1.8, 0.3), mat.preset('pine'), { at: [0.41, 0.9, 0.15] });
  const boards = [0.01, 0.6, 1.2, 1.79].map((y, i) => part('shelf-board-' + (i + 1), shapes.box(0.8, 0.02, 0.3), mat.preset('pine'), { at: [0, y, 0.15] }));
  assembly('shelf', [left, right, ...boards]);
  const colours = ['#7a2e2e', '#2e4a7a', '#3c6b3c', '#c9a14a', '#5a3c6b'];
  for (let s = 0; s < 3; s++) for (let b = 0; b < 5; b++) {
    const h = 0.22 + 0.03 * ((b + s) % 3);
    part(`book-${s + 1}-${b + 1}`, shapes.box(0.05, h, 0.2), mat.pbr({ color: colours[b], roughness: 0.7 }), { at: [-0.3 + b * 0.07, boards[s].position.y + 0.01 + h / 2, 0.15] });
  }
  shot('hero', { subject: 'shelf', framing: 'front', fill: 0.7 });
  light.rig('key-fill-rim', { mood: 'neutral', contrast: 'low' });
  await solve();
}
