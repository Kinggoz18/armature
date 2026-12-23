// expect: runs
// rv4 one objective alone is refused.
// A case found in review. The program below is kept as it was written.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve, look, claim, param, objective, onClick } = arm.sdk;
  part('floor', shapes.box(12, 0.1, 12), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });

  part('wall', shapes.box(0.1, 2.0, 3.0), mat.preset('plaster'), { at: [3.0, 1.0, 0], fixed: true });
  const vase = part('vase', shapes.cylinder(0.1, 0.3), mat.preset('ceramic'), { at: [0, 0.15, 0] });
  const s = param('scale', { min: 0.5, max: 8, init: 1 }, v => { vase.scale.setScalar(v); vase.position.y = 0.15 * v; });
  shot('hero', { framing: 'three-quarter', fill: 0.5 });
  objective.maximize('frameShare', { of: 'vase', from: 'hero' });
  await solve();
}
