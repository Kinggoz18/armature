// expect: clean
// solve: met
// rv4 five box positions, four gap targets, default budget.
// A case found in review. The program below is kept as it was written.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve, look, claim, param, objective, onClick } = arm.sdk;
  part('floor', shapes.box(12, 0.1, 12), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });
  look.preset('studio-soft');

  const parts = [];
  for (let i = 0; i < 6; i++) parts.push(part('box-' + i, shapes.box(0.2, 0.2, 0.2), mat.preset('oak'), { at: [-1 + 0.4 * i, 0.1, 0] }));
  parts.slice(0, 5).map((p, i) => param('x' + i, { min: -1.2, max: 1.2, init: -1 + 0.4 * i }, v => { p.position.x = v; }));
  for (let i = 0; i < 4; i++) objective.target('distance', 0.1 + 0.05 * i, { a: 'box-' + i, b: 'box-' + (i + 1) });
  shot('hero', { framing: 'high', fill: 0.7 });
  await solve();
}
