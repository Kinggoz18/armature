// expect: frame
// rv4 a wall hides the statue from every front angle.
// A case found in review. The program below is kept as it was written.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve, look, claim, param, objective, onClick } = arm.sdk;
  part('floor', shapes.box(12, 0.1, 12), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });

  const statue = part('statue', shapes.box(0.5, 1.6, 0.4), mat.preset('marble'), { at: [0, 0.8, 0] });
  part('screen', shapes.box(3.0, 2.0, 0.1), mat.preset('plaster'), { at: [0, 1.0, 0.9], fixed: true });
  shot('hero', { subject: 'statue', framing: 'front', fill: 0.6 });
  light.rig('key-fill-rim', { mood: 'neutral', contrast: 'medium' });
  await solve();
}
