// expect: clean
// Ported from primitive/k06-vase-white.js by scripts/port-primitive.ts; do not edit.
// k06 A white ceramic vase on a dark plinth (bright material). Front, cool, low contrast.
export default async function (arm) {
  const { part, mat, attach, shot, light, solve, geo } = arm.sdk;
  part('floor', geo.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const plinth = part('plinth', geo.box(0.4, 0.8, 0.4), mat.preset('walnut'), { at: [0, 0.4, 0] });
  const vase = part('vase', geo.lathe([[0.001, 0], [0.07, 0], [0.11, 0.08], [0.12, 0.16], [0.08, 0.28], [0.05, 0.33], [0.06, 0.36]]), mat.preset('ceramic'));
  attach(vase, 'bottom').to(plinth, 'top');
  shot('hero', { subject: vase, framing: 'front', fill: 0.6 });
  light.rig('key-fill-rim', { mood: 'cool', contrast: 'low' });
  await solve();
}
