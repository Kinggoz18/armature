// expect: clean
// Ported from primitive/k04-lamp-clutter.js by scripts/port-primitive.ts; do not edit.
// k04 A floor lamp among boxes, one tall box on the default line (occluder: yes). Three-quarter, warm, high.
export default async function (arm) {
  const { part, mat, assembly, attach, shot, light, solve, geo } = arm.sdk;
  part('floor', geo.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const base = part('lamp-base', geo.cylinder(0.14, 0.03), mat.preset('plastic-black'), { at: [0, 0.015, 0] });
  const pole = part('lamp-pole', geo.cylinder(0.012, 1.3), mat.preset('brass'));
  attach(pole, 'bottom').to(base, 'top');
  const shade = part('lamp-shade', geo.lathe([[0, 0], [0.2, 0], [0.12, 0.25], [0, 0.25]], { smooth: false }), mat.preset('paper'));
  attach(shade, 'bottom').to(pole, 'top');
  assembly('lamp', [base, pole, shade]);
  const boxes = [[0.9, 1.6, 0.5, 0.8, 1.0, 0.45], [-0.8, 0.3, 0.4, 0.6, 0.2, 0.5], [0.5, 0.25, 0.3, 0.3, -0.7, 0.3], [-0.4, 0.6, 0.35, 0.35, -0.9, 0.35], [1.3, 0.35, 0.4, 0.5, -0.3, 0.4]];
  boxes.forEach(([x, h, w, d, z, ww], i) => part('box-' + (i + 1), geo.box(w, h, d), mat.preset(i % 2 ? 'pine' : 'fabric-blue'), { at: [x, h / 2, z] }));
  shot('hero', { subject: 'lamp', framing: 'three-quarter', fill: 0.6 });
  light.rig('key-fill-rim', { mood: 'warm', contrast: 'high' });
  await solve();
}
