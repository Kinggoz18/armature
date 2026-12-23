// expect: clean
// k02 A 2.4 cm ring lying on a side table (tiny subject). High, neutral, low contrast.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const top = part('table-top', shapes.box(0.5, 0.03, 0.5), mat.preset('marble'), { at: [0, 0.6, 0] });
  const legs = [1, 2, 3, 4].map(i => part('table-leg-' + i, shapes.cylinder(0.02, 0.585), mat.preset('brass')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(legs[i], 'top').to(top, 'bottom-corner:' + c, { inset: 0.04 }));
  assembly('table', [top, ...legs]);
  const ring = part('ring', shapes.torus(0.012, 0.003), mat.preset('brass'));
  ring.rotation.x = Math.PI / 2;
  // Anchors are in the part's own frame: lying flat, the ring's own +Z face is its underside.
  attach(ring, 'front').to(top, 'top');
  shot('hero', { subject: ring, framing: 'high', fill: 0.5 });
  light.rig('key-fill-rim', { mood: 'neutral', contrast: 'low' });
  await solve();
}
