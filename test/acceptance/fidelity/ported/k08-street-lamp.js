// expect: clean
// Ported from primitive/k08-street-lamp.js by scripts/port-primitive.ts; do not edit.
// k08 A 4 m street lamp (tall, slim subject). Low, warm, medium.
export default async function (arm) {
  const { part, mat, assembly, attach, shot, light, solve, geo } = arm.sdk;
  part('floor', geo.box(12, 0.1, 12), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const base = part('lamp-base', geo.cylinder(0.3, 0.1), mat.preset('steel'), { at: [0, 0.05, 0] });
  const pole = part('lamp-pole', geo.cylinder(0.06, 3.8), mat.preset('steel'));
  attach(pole, 'bottom').to(base, 'top');
  const arm2 = part('lamp-arm', geo.box(0.8, 0.06, 0.06), mat.preset('steel'));
  attach(arm2, 'bottom-edge:-x').to(pole, 'top');
  const head = part('lamp-head', geo.box(0.2, 0.25, 0.2), mat.pbr({ color: '#f4ecd0', emissive: '#6b5a2a', roughness: 0.4 }));
  attach(head, 'top').to(arm2, 'bottom-edge:+x', { inset: 0.1 });
  assembly('street-lamp', [base, pole, arm2, head]);
  shot('hero', { subject: 'street-lamp', framing: 'low', fill: 0.75 });
  light.rig('key-fill-rim', { mood: 'warm', contrast: 'medium' });
  await solve();
}
