// expect: clean
// k03 A 4.2 m car blockout (long subject). Side, cool, high contrast.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(14, 0.1, 14), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const body = part('car-body', shapes.box(4.2, 0.6, 1.8), mat.pbr({ color: '#8a1c1c', roughness: 0.35 }), { at: [0, 0.75, 0] });
  const cabin = part('car-cabin', shapes.box(2.2, 0.55, 1.6), mat.preset('glass'));
  attach(cabin, 'bottom').to(body, 'top');
  const wheels = [[-1.35, -0.8], [1.35, -0.8], [-1.35, 0.8], [1.35, 0.8]].map(([x, z], i) => {
    const w = part('car-wheel-' + (i + 1), shapes.cylinder(0.33, 0.25), mat.preset('rubber'), { at: [x, 0.33, z] });
    w.rotation.x = Math.PI / 2; return w;
  });
  assembly('car', [body, cabin, ...wheels]);
  shot('hero', { subject: 'car', framing: 'side', fill: 0.7 });
  light.rig('key-fill-rim', { mood: 'cool', contrast: 'high' });
  await solve();
}
