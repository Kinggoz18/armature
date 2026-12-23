// expect: clean
// rv4 a sofa larger than asked but whole is not a failure.
// A case found in review. The program below is kept as it was written.
export default async function (arm) {
  const { part, shapes, mat, assembly, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(12, 0.1, 12), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });
  part('wall-n', shapes.box(2.2, 2.4, 0.1), mat.preset('plaster'), { at: [0, 1.2, -1.15], fixed: true });
  part('wall-s', shapes.box(2.2, 2.4, 0.1), mat.preset('plaster'), { at: [0, 1.2, 1.15], fixed: true });
  part('wall-w', shapes.box(0.1, 2.4, 2.2), mat.preset('plaster'), { at: [-1.15, 1.2, 0], fixed: true });
  part('wall-e', shapes.box(0.1, 2.4, 2.2), mat.preset('plaster'), { at: [1.15, 1.2, 0], fixed: true });
  const base = part('sofa-base', shapes.box(1.6, 0.4, 0.8), mat.preset('fabric-blue'), { at: [0, 0.2, -0.65] });
  const back = part('sofa-back', shapes.box(1.6, 0.5, 0.15), mat.preset('fabric-blue'), { at: [0, 0.65, -0.95] });
  assembly('sofa', [base, back], 'a sofa');
  shot('hero', { subject: 'sofa', framing: 'three-quarter', fill: 0.5, lens: 24 });
  light.rig('key-fill-rim', { mood: 'warm', contrast: 'medium' });
  await solve();
}
