// expect: clean
// Ported from primitive/k07-speaker-black.js by scripts/port-primitive.ts; do not edit.
// k07 A black speaker with two drivers (dark material). Three-quarter, neutral, high contrast.
export default async function (arm) {
  const { part, mat, assembly, attach, shot, light, solve, geo } = arm.sdk;
  part('floor', geo.box(10, 0.1, 10), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });
  const box = part('speaker-box', geo.box(0.3, 0.5, 0.3), mat.preset('plastic-black'), { at: [0, 0.25, 0] });
  const woofer = part('speaker-woofer', geo.cylinder(0.1, 0.02), mat.preset('rubber'));
  woofer.rotation.x = Math.PI / 2;
  attach(woofer, 'bottom').to(box, 'front', { gap: 0 });
  woofer.position.y = 0.17;
  const tweeter = part('speaker-tweeter', geo.cylinder(0.035, 0.02), mat.preset('rubber'));
  tweeter.rotation.x = Math.PI / 2;
  attach(tweeter, 'bottom').to(box, 'front');
  tweeter.position.y = 0.4;
  assembly('speaker', [box, woofer, tweeter]);
  shot('hero', { subject: 'speaker', framing: 'three-quarter', fill: 0.6 });
  light.rig('key-fill-rim', { mood: 'neutral', contrast: 'high' });
  await solve();
}
