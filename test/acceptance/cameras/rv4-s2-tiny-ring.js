// expect: clean
// rv4 a 2.4 cm ring on a table, 85 mm (it failed supported).
// A case found in review. The program below is kept as it was written.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve, look, claim, param, objective, onClick } = arm.sdk;
  part('floor', shapes.box(12, 0.1, 12), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });

  part('table', shapes.box(1.6, 0.04, 0.9), mat.preset('walnut'), { at: [0, 0.74, 0], fixed: true });
  part('legs', shapes.box(1.5, 0.72, 0.8), mat.preset('oak'), { at: [0, 0.36, 0], fixed: true });
  const ring = part('ring', shapes.torus(0.012, 0.0035), mat.preset('brass'), { at: [0.1, 0.7635, 0.05] });
  ring.rotation.x = Math.PI / 2;
  shot('hero', { subject: 'ring', framing: 'high', fill: 0.5, lens: 85 });
  light.rig('key-fill', { mood: 'neutral', contrast: 'medium' });
  await solve();
}
