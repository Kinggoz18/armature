// expect: clean
// k04 A floor lamp among boxes, one tall box on the default line (occluder: yes). Three-quarter, warm, high.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const base = part('lamp-base', shapes.cylinder(0.14, 0.03), mat.preset('plastic-black'), { at: [0, 0.015, 0] });
  const pole = part('lamp-pole', shapes.cylinder(0.012, 1.3), mat.preset('brass'));
  attach(pole, 'bottom').to(base, 'top');
  const shade = part('lamp-shade', shapes.frustum(0.12, 0.2, 0.25), mat.preset('paper'));
  attach(shade, 'bottom').to(pole, 'top');
  assembly('lamp', [base, pole, shade]);
  const boxes = [[0.9, 1.6, 0.5, 0.8, 1.0, 0.45], [-0.8, 0.3, 0.4, 0.6, 0.2, 0.5], [0.5, 0.25, 0.3, 0.3, -0.7, 0.3], [-0.4, 0.6, 0.35, 0.35, -0.9, 0.35], [1.3, 0.35, 0.4, 0.5, -0.3, 0.4]];
  boxes.forEach(([x, h, w, d, z, ww], i) => part('box-' + (i + 1), shapes.box(w, h, d), mat.preset(i % 2 ? 'pine' : 'fabric-blue'), { at: [x, h / 2, z] }));
  shot('hero', { subject: 'lamp', framing: 'three-quarter', fill: 0.6 });
  light.rig('key-fill-rim', { mood: 'warm', contrast: 'high' });
  await solve();
}
