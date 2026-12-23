// expect: clean
// k13 A crate behind a low wall facing the default camera (occluder: yes). High, warm, high contrast.
export default async function (arm) {
  const { part, shapes, mat, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const crate = part('crate', shapes.box(0.6, 0.6, 0.6), mat.preset('pine'), { at: [0, 0.3, 0] });
  part('low-wall', shapes.box(3, 1.2, 0.2), mat.preset('concrete'), { at: [0.3, 0.6, 1.0] });
  part('low-wall-side', shapes.box(0.2, 1.2, 2), mat.preset('concrete'), { at: [1.4, 0.6, -0.2] });
  shot('hero', { subject: crate, framing: 'high', fill: 0.6 });
  light.rig('key-fill-rim', { mood: 'warm', contrast: 'high' });
  await solve();
}
