// expect: clean
// Ported from primitive/k01-desk-cabinet.js by scripts/port-primitive.ts; do not edit.
// k01 A desk with a tall cabinet on the default line of sight (occluder: yes). Three-quarter, warm, medium.
export default async function (arm) {
  const { part, mat, assembly, attach, shot, light, solve, geo } = arm.sdk;
  part('floor', geo.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const top = part('desk-top', geo.box(1.4, 0.04, 0.7), mat.preset('oak'), { at: [0, 0.73, 0] });
  const legs = [1, 2, 3, 4].map(i => part('desk-leg-' + i, geo.box(0.05, 0.71, 0.05), mat.preset('steel')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(legs[i], 'top').to(top, 'bottom-corner:' + c, { inset: 0.03 }));
  const desk = assembly('desk', [top, ...legs]);
  part('cabinet', geo.box(0.6, 1.8, 0.5), mat.preset('walnut'), { at: [1.6, 0.9, 1.6] });
  shot('hero', { subject: desk, framing: 'three-quarter', fill: 0.6 });
  light.rig('key-fill-rim', { mood: 'warm', contrast: 'medium' });
  await solve();
}
