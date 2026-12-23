// expect: clean
// k20 Two subjects, a chair and a side table, with a column on the default line (occluder: yes). Three-quarter, warm, low.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(10, 0.1, 10), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });
  const seat = part('chair-seat', shapes.box(0.45, 0.05, 0.45), mat.preset('leather'), { at: [-0.35, 0.45, 0] });
  const legs = [1, 2, 3, 4].map(i => part('chair-leg-' + i, shapes.box(0.04, 0.425, 0.04), mat.preset('walnut')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(legs[i], 'top').to(seat, 'bottom-corner:' + c, { inset: 0.02 }));
  const back = part('chair-back', shapes.box(0.45, 0.45, 0.04), mat.preset('leather'));
  attach(back, 'bottom').to(seat, 'top-edge:-z', { inset: 0.02 });
  const chair = assembly('chair', [seat, ...legs, back]);
  const ttop = part('side-table-top', shapes.cylinder(0.25, 0.03), mat.preset('marble'), { at: [0.35, 0.555, 0.1] });
  const stem = part('side-table-stem', shapes.cylinder(0.03, 0.52), mat.preset('brass'));
  attach(stem, 'top').to(ttop, 'bottom');
  const tfoot = part('side-table-foot', shapes.cylinder(0.18, 0.02), mat.preset('brass'));
  attach(tfoot, 'top').to(stem, 'bottom');
  const table = assembly('side-table', [ttop, stem, tfoot]);
  part('column', shapes.cylinder(0.2, 2.6), mat.preset('plaster'), { at: [1.0, 1.3, 1.1] });
  shot('hero', { subject: [chair, table], framing: 'three-quarter', fill: 0.6 });
  light.rig('key-fill-rim', { mood: 'warm', contrast: 'low' });
  await solve();
}
