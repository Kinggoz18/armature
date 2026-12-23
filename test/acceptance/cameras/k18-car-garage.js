// expect: clean
// k18 A car in an open-fronted garage; the garage's +X wall faces the default camera (occluder: yes). Three-quarter, cool, medium.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(14, 0.1, 14), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  part('garage-back', shapes.box(6.2, 2.5, 0.15), mat.preset('plaster'), { at: [0, 1.25, -2.0], fixed: true });
  part('garage-left', shapes.box(0.15, 2.5, 6), mat.preset('plaster'), { at: [-3.025, 1.25, 1.075], fixed: true });
  part('garage-right', shapes.box(0.15, 2.5, 6), mat.preset('plaster'), { at: [3.025, 1.25, 1.075], fixed: true });
  const body = part('car-body', shapes.box(1.8, 0.6, 4.0), mat.pbr({ color: '#1f4f8a', roughness: 0.35 }), { at: [0, 0.75, 0.6] });
  const cabin = part('car-cabin', shapes.box(1.6, 0.55, 2.0), mat.preset('glass'));
  attach(cabin, 'bottom').to(body, 'top');
  const wheels = [[-0.8, -0.7], [0.8, -0.7], [-0.8, 1.9], [0.8, 1.9]].map(([x, z], i) => {
    const w = part('car-wheel-' + (i + 1), shapes.cylinder(0.33, 0.25), mat.preset('rubber'), { at: [x, 0.33, z] });
    w.rotation.z = Math.PI / 2; return w;
  });
  assembly('car', [body, cabin, ...wheels]);
  shot('hero', { subject: 'car', framing: 'three-quarter', fill: 0.6 });
  light.rig('key-fill-rim', { mood: 'cool', contrast: 'medium' });
  await solve();
}
