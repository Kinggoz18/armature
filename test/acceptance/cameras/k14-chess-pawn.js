// expect: clean
// k14 A 5 cm pawn on a board among other pieces, one on the default line (small subject; occluder: yes). High, neutral, medium.
export default async function (arm) {
  const { part, shapes, mat, attach, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(10, 0.1, 10), mat.preset('walnut'), { at: [0, -0.05, 0], fixed: true });
  const board = part('board', shapes.box(0.4, 0.02, 0.4), mat.preset('marble'), { at: [0, 0.01, 0] });
  const pawn = part('pawn', shapes.lathe([[0.001, 0], [0.014, 0], [0.014, 0.006], [0.008, 0.012], [0.006, 0.03], [0.01, 0.036], [0.009, 0.044], [0.001, 0.05]]), mat.preset('plastic-white'));
  attach(pawn, 'bottom').to(board, 'top');
  [[0.06, 0.07, 0.09], [-0.1, -0.05, 0.06], [0.12, -0.12, 0.07]].forEach(([x, z, h], i) => part('piece-' + (i + 1), shapes.cylinder(0.016, h), mat.preset('plastic-black'), { at: [x, 0.02 + h / 2, z] }));
  shot('hero', { subject: pawn, framing: 'high', fill: 0.5 });
  light.rig('key-fill-rim', { mood: 'neutral', contrast: 'medium' });
  await solve();
}
