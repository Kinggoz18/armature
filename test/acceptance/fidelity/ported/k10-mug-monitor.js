// expect: clean
// Ported from primitive/k10-mug-monitor.js by scripts/port-primitive.ts; do not edit.
// k10 A mug behind a monitor on a desk (small subject; occluder: yes). Three-quarter, warm, low. Claims it visible.
export default async function (arm) {
  const { part, mat, assembly, attach, shot, light, solve, claim, geo } = arm.sdk;
  part('floor', geo.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const top = part('desk-top', geo.box(1.4, 0.04, 0.7), mat.preset('walnut'), { at: [0, 0.73, 0] });
  const legs = [1, 2, 3, 4].map(i => part('desk-leg-' + i, geo.box(0.05, 0.71, 0.05), mat.preset('plastic-black')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(legs[i], 'top').to(top, 'bottom-corner:' + c, { inset: 0.03 }));
  assembly('desk', [top, ...legs]);
  const foot = part('monitor-foot', geo.box(0.22, 0.012, 0.16), mat.preset('plastic-black'), { at: [0.15, 0.756, 0.05] });
  const neck = part('monitor-neck', geo.box(0.04, 0.15, 0.04), mat.preset('plastic-black'));
  attach(neck, 'bottom').to(foot, 'top');
  const screen = part('monitor-screen', geo.box(0.62, 0.38, 0.03), mat.preset('plastic-black'));
  attach(screen, 'bottom').to(neck, 'top');
  assembly('monitor', [foot, neck, screen]);
  const mug = part('mug', geo.cylinder(0.04, 0.1), mat.preset('ceramic'), { at: [-0.12, 0.8, -0.2] });
  shot('hero', { subject: mug, framing: 'three-quarter', fill: 0.5 });
  claim.visible('mug', { shot: 'hero', minFrame: 0.05 });
  light.rig('key-fill-rim', { mood: 'warm', contrast: 'low' });
  await solve();
}
