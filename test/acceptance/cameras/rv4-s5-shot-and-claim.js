// expect: clean
// rv4 a visible claim on a lamp behind a column holds.
// A case found in review. The program below is kept as it was written.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve, look, claim, param, objective, onClick } = arm.sdk;
  part('floor', shapes.box(12, 0.1, 12), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });

  const shelf = part('shelf', shapes.box(1.6, 1.8, 0.4), mat.preset('oak'), { at: [0, 0.9, -1], fixed: true });
  part('column', shapes.box(0.3, 2.0, 0.3), mat.preset('concrete'), { at: [0.9, 1.0, 0.2], fixed: true });
  const lamp = part('lamp', shapes.cylinder(0.08, 0.3), mat.preset('brass'), { at: [1.3, 0.15, -0.2] });
  shot('hero', { subject: 'shelf', framing: 'front', fill: 0.7 });
  claim.visible('lamp', { shot: 'hero', minFrame: 0.01 });
  light.rig('key-fill-rim', { mood: 'neutral', contrast: 'medium' });
  await solve();
}
