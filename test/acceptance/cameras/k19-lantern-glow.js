// expect: clean
// k19 A lantern with glowing glass on a crate (emissive light in the subject). Front, cool, high contrast.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(10, 0.1, 10), mat.preset('pine'), { at: [0, -0.05, 0], fixed: true });
  const crate = part('crate', shapes.box(0.5, 0.5, 0.5), mat.preset('pine'), { at: [0, 0.25, 0] });
  const foot = part('lantern-foot', shapes.box(0.16, 0.02, 0.16), mat.pbr({ color: '#2a2a2a', roughness: 0.6, metalness: 1 }));
  attach(foot, 'bottom').to(crate, 'top');
  const glass = part('lantern-glass', shapes.box(0.12, 0.18, 0.12), mat.pbr({ color: '#ffd9a0', emissive: '#ff9a3c', roughness: 0.2 }));
  attach(glass, 'bottom').to(foot, 'top');
  const cap = part('lantern-cap', shapes.cone(0.1, 0.08), mat.pbr({ color: '#2a2a2a', roughness: 0.6, metalness: 1 }));
  attach(cap, 'bottom').to(glass, 'top');
  assembly('lantern', [foot, glass, cap]);
  shot('hero', { subject: 'lantern', framing: 'front', fill: 0.55 });
  light.rig('key-fill-rim', { mood: 'cool', contrast: 'high' });
  await solve();
}
