// expect: clean
// Ported from primitive/k09-bench-long.js by scripts/port-primitive.ts; do not edit.
// k09 A 3 m bench (long, low subject). Side, neutral, medium.
export default async function (arm) {
  const { part, mat, assembly, attach, shot, light, solve, geo } = arm.sdk;
  part('floor', geo.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const seat = part('bench-seat', geo.box(3, 0.06, 0.4), mat.preset('pine'), { at: [0, 0.45, 0] });
  const legs = ['left', 'center', 'right'].map(n => part('bench-leg-' + n, geo.box(0.06, 0.42, 0.36), mat.preset('steel')));
  attach(legs[0], 'top').to(seat, 'bottom-edge:-x', { inset: 0.1 });
  attach(legs[1], 'top').to(seat, 'bottom');
  attach(legs[2], 'top').to(seat, 'bottom-edge:+x', { inset: 0.1 });
  assembly('bench', [seat, ...legs]);
  shot('hero', { subject: 'bench', framing: 'side', fill: 0.8 });
  light.rig('key-fill', { mood: 'neutral', contrast: 'medium' });
  await solve();
}
