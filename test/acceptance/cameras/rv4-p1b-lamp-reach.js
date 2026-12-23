// expect: supported
// solve: unmet
// rv4 an unreachable distance target is reported unmet; the shade floats in this scene.
// A case found in review. The program below is kept as it was written.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve, look, claim, param, objective, onClick } = arm.sdk;
  part('floor', shapes.box(12, 0.1, 12), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });
  look.preset('studio-soft');

  part('table', shapes.box(1.4, 0.04, 0.7), mat.preset('oak'), { at: [0, 0.74, 0], fixed: true });
  part('legs', shapes.box(1.3, 0.72, 0.6), mat.preset('walnut'), { at: [0, 0.36, 0], fixed: true });
  const post = part('post', shapes.box(0.04, 0.7, 0.04), mat.preset('steel'), { at: [-0.6, 1.11, 0] });
  const boom = part('boom', shapes.box(0.3, 0.03, 0.03), mat.preset('steel'), { at: [-0.45, 1.475, 0] });
  const shade = part('shade', shapes.cylinder(0.08, 0.1), mat.preset('brass'), { at: [-0.3, 1.41, 0] });
  const book = part('book', shapes.box(0.2, 0.03, 0.15), mat.preset('fabric-blue'), { at: [0.2, 0.775, 0.0] });
  const reach = param('boom-length', { min: 0.2, max: 1.2, init: 0.3 }, v => { boom.scale.x = v / 0.3; boom.position.x = -0.6 + v / 2; shade.position.x = -0.6 + v; });
  shot('hero', { framing: 'three-quarter', fill: 0.7 });
  objective.target('distance', 0.25, { a: 'shade', b: 'book' });
  objective.minimize('occlusion', { of: 'book', from: 'hero' });
  await solve();
}
