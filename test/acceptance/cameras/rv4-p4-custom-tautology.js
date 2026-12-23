// expect: runs
// rv4 a custom fn() as the only objective is refused.
// A case found in review. The program below is kept as it was written.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve, look, claim, param, objective, onClick } = arm.sdk;
  part('floor', shapes.box(12, 0.1, 12), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });

  const c = part('crate', shapes.box(0.3, 0.3, 0.3), mat.preset('oak'), { at: [0, 0.15, 0] });
  const s = param('size', { min: 0.5, max: 2, init: 1 }, v => { c.scale.setScalar(v); c.position.y = 0.15 * v; });
  objective.target('my-measure', 1.7, { fn: () => s.value });
  shot('hero', { subject: c, framing: 'three-quarter', fill: 0.5 });
  await solve();
}
