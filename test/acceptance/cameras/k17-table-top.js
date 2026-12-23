// expect: clean
// k17 A laid dining table seen from above (flat subject). Top, neutral, medium.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(10, 0.1, 10), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });
  const top = part('table-top', shapes.box(1.6, 0.04, 0.9), mat.preset('walnut'), { at: [0, 0.74, 0] });
  const legs = [1, 2, 3, 4].map(i => part('table-leg-' + i, shapes.box(0.06, 0.72, 0.06), mat.preset('walnut')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(legs[i], 'top').to(top, 'bottom-corner:' + c, { inset: 0.05 }));
  assembly('table', [top, ...legs]);
  [[-0.45, -0.22], [0.45, -0.22], [-0.45, 0.22], [0.45, 0.22]].forEach(([x, z], i) => {
    part('plate-' + (i + 1), shapes.cylinder(0.12, 0.015), mat.preset('ceramic'), { at: [x, 0.7675, z] });
    part('glass-' + (i + 1), shapes.cylinder(0.035, 0.12), mat.preset('glass'), { at: [x + 0.17, 0.82, z * 1.4] });
  });
  shot('hero', { subject: 'table', framing: 'top', fill: 0.75 });
  light.rig('key-fill-rim', { mood: 'neutral', contrast: 'medium' });
  await solve();
}
