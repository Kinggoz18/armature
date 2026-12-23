// expect: clean
// k11 A statue in a ring of eight columns (occluders on most sight lines: yes). Front, cool, medium.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(10, 0.1, 10), mat.preset('marble'), { at: [0, -0.05, 0], fixed: true });
  const plinth = part('statue-plinth', shapes.box(0.5, 0.4, 0.5), mat.preset('concrete'), { at: [0, 0.2, 0] });
  const body = part('statue-body', shapes.cylinder(0.12, 0.6), mat.preset('plaster'));
  attach(body, 'bottom').to(plinth, 'top');
  const head = part('statue-head', shapes.sphere(0.1), mat.preset('plaster'));
  attach(head, 'bottom').to(body, 'top');
  assembly('statue', [plinth, body, head]);
  for (let k = 0; k < 8; k++) {
    const a = k * 45 * Math.PI / 180;
    part('column-' + (k + 1), shapes.cylinder(0.12, 2.5), mat.preset('marble'), { at: [Math.sin(a) * 1.0, 1.25, Math.cos(a) * 1.0] });
  }
  shot('hero', { subject: 'statue', framing: 'front', fill: 0.6 });
  light.rig('key-fill-rim', { mood: 'cool', contrast: 'medium' });
  await solve();
}
