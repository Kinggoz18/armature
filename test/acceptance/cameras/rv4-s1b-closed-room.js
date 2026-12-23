// expect: frame
// rv4 a closed room at 35 mm hides the sofa; the frame gate fails and suggests a wider lens.
// A case found in review. The program below is kept as it was written.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve, look, claim, param, objective, onClick } = arm.sdk;
  part('floor', shapes.box(12, 0.1, 12), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });

  part('wall-n', shapes.box(3.2, 2.4, 0.1), mat.preset('plaster'), { at: [0, 1.2, -1.55], fixed: true });
  part('wall-s', shapes.box(3.2, 2.4, 0.1), mat.preset('plaster'), { at: [0, 1.2, 1.55], fixed: true });
  part('wall-w', shapes.box(0.1, 2.4, 3.0), mat.preset('plaster'), { at: [-1.55, 1.2, 0], fixed: true });
  part('wall-e', shapes.box(0.1, 2.4, 3.0), mat.preset('plaster'), { at: [1.55, 1.2, 0], fixed: true });
  part('ceiling', shapes.box(3.2, 0.1, 3.2), mat.preset('plaster'), { at: [0, 2.45, 0], fixed: true });
  const base = part('sofa-base', shapes.box(2.0, 0.4, 0.9), mat.preset('fabric-blue'), { at: [0, 0.2, -0.9] });
  const back = part('sofa-back', shapes.box(2.0, 0.5, 0.2), mat.preset('fabric-blue'), { at: [0, 0.65, -1.25] });
  assembly('sofa', [base, back], 'a sofa');
  shot('hero', { subject: 'sofa', framing: 'three-quarter', fill: 0.5 });
  light.rig('key-fill-rim', { mood: 'warm', contrast: 'medium' });
  await solve();
}
