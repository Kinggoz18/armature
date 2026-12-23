// expect: clean
// Ported from primitive/k05-room-chair.js by scripts/port-primitive.ts; do not edit.
// k05 A chair inside a walled room; the default camera stands outside the walls (occluder: yes). Front, neutral, medium.
export default async function (arm) {
  const { part, mat, assembly, attach, shot, light, solve, geo } = arm.sdk;
  part('floor', geo.box(10, 0.1, 10), mat.preset('pine'), { at: [0, -0.05, 0], fixed: true });
  part('wall-n', geo.box(5, 3, 0.1), mat.preset('plaster'), { at: [0, 1.5, -2.55], fixed: true });
  part('wall-s', geo.box(5, 3, 0.1), mat.preset('plaster'), { at: [0, 1.5, 2.55], fixed: true });
  part('wall-w', geo.box(0.1, 3, 5), mat.preset('plaster'), { at: [-2.55, 1.5, 0], fixed: true });
  part('wall-e', geo.box(0.1, 3, 5), mat.preset('plaster'), { at: [2.55, 1.5, 0], fixed: true });
  const seat = part('chair-seat', geo.box(0.45, 0.05, 0.45), mat.preset('oak'), { at: [0.3, 0.45, -0.4] });
  const legs = [1, 2, 3, 4].map(i => part('chair-leg-' + i, geo.box(0.04, 0.425, 0.04), mat.preset('oak')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(legs[i], 'top').to(seat, 'bottom-corner:' + c, { inset: 0.02 }));
  const back = part('chair-back', geo.box(0.45, 0.45, 0.04), mat.preset('oak'));
  attach(back, 'bottom').to(seat, 'top-edge:-z', { inset: 0.02 });
  assembly('chair', [seat, ...legs, back]);
  shot('hero', { subject: 'chair', framing: 'front', fill: 0.6 });
  light.rig('key-fill-rim', { mood: 'neutral', contrast: 'medium' });
  await solve();
}
