// expect: clean
// k16 A plant behind a sofa; the sofa's back stands on the default line (occluder: yes). Three-quarter, warm, medium.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(10, 0.1, 10), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });
  const seat = part('sofa-seat', shapes.box(1.8, 0.4, 0.8), mat.preset('fabric-grey'), { at: [0, 0.2, 0] });
  // The back fits between the arms, so no visible faces of two parts lie in one plane.
  const back = part('sofa-back', shapes.box(1.4, 0.5, 0.2), mat.preset('fabric-grey'));
  attach(back, 'bottom').to(seat, 'top-edge:-z', { inset: 0.1 });
  const armL = part('sofa-arm-l', shapes.box(0.2, 0.25, 0.8), mat.preset('fabric-grey'));
  attach(armL, 'bottom').to(seat, 'top-edge:-x', { inset: 0.1 });
  const armR = part('sofa-arm-r', shapes.box(0.2, 0.25, 0.8), mat.preset('fabric-grey'));
  attach(armR, 'bottom').to(seat, 'top-edge:+x', { inset: 0.1 });
  assembly('sofa', [seat, back, armL, armR]);
  const pot = part('plant-pot', shapes.frustum(0.16, 0.12, 0.3), mat.preset('ceramic'), { at: [0, 0.15, 0] });
  const leaves = part('plant-leaves', shapes.sphere(0.3), mat.pbr({ color: '#3f7a3a', roughness: 0.8 }));
  attach(leaves, 'bottom').to(pot, 'top');
  const plant = assembly('plant', [pot, leaves]);
  // Its front faces away from the sofa (-Z).
  plant.rotation.y = Math.PI; plant.position.set(-0.3, 0, -0.75);
  shot('hero', { subject: plant, framing: 'three-quarter', fill: 0.6 });
  light.rig('key-fill-rim', { mood: 'warm', contrast: 'medium' });
  await solve();
}
