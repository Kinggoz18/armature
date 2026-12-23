// expect: clean
// rv4 a black puck on a white floor: exposure judged on the puck.
// A case found in review. The program below is kept as it was written.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve, look, claim } = arm.sdk;
  part('floor', shapes.box(12, 0.1, 12), mat.pbr({ color: 0xf0f0f0, roughness: 0.8 }), { at: [0, -0.05, 0], fixed: true });
  const b = part('puck', shapes.cylinder(0.08, 0.04), mat.preset('plastic-black'), { at: [0, 0.02, 0] });
  shot('hero', { subject: b, framing: 'three-quarter', fill: 0.4 });
  light.rig('key-fill-rim', { mood: 'neutral', contrast: 'medium' });
  await solve();
}
