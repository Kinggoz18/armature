// expect: clean
// k15 A metal robot arm (metallic materials). Three-quarter, cool, medium.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const base = part('robot-base', shapes.cylinder(0.15, 0.1), mat.preset('steel'), { at: [0, 0.05, 0] });
  const turret = part('robot-turret', shapes.box(0.2, 0.15, 0.2), mat.pbr({ color: '#d98c1a', roughness: 0.4 }));
  attach(turret, 'bottom').to(base, 'top');
  const upper = part('robot-upper', shapes.box(0.08, 0.5, 0.08), mat.preset('chrome'));
  attach(upper, 'bottom').to(turret, 'top');
  const fore = part('robot-fore', shapes.box(0.4, 0.06, 0.06), mat.preset('steel'));
  attach(fore, 'bottom-edge:-x').to(upper, 'top');
  const grip = part('robot-grip', shapes.box(0.04, 0.1, 0.08), mat.pbr({ color: '#d98c1a', roughness: 0.4 }));
  attach(grip, 'top').to(fore, 'bottom-edge:+x', { inset: 0.02 });
  assembly('robot', [base, turret, upper, fore, grip]);
  shot('hero', { subject: 'robot', framing: 'three-quarter', fill: 0.6 });
  light.rig('key-fill-rim', { mood: 'cool', contrast: 'medium' });
  await solve();
}
