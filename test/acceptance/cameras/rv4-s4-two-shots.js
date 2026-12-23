// expect: frame
// rv4 two shots of a black and a white box share one exposure: no setting puts both subjects in band, so the frame gate says which needs what.
// A case found in review. The program below is kept as it was written.
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve, look, claim, param, objective, onClick } = arm.sdk;
  part('floor', shapes.box(12, 0.1, 12), mat.preset('oak'), { at: [0, -0.05, 0], fixed: true });

  const dark = part('dark-box', shapes.box(0.5, 0.5, 0.5), mat.preset('plastic-black'), { at: [-1.5, 0.25, 0] });
  const bright = part('bright-box', shapes.box(0.5, 0.5, 0.5), mat.preset('plastic-white'), { at: [1.5, 0.25, 0] });
  shot('dark-view', { subject: dark, framing: 'three-quarter', fill: 0.5 });
  shot('bright-view', { subject: bright, framing: 'three-quarter', fill: 0.5 });
  light.rig('key-fill-rim', { shot: 'dark-view', mood: 'neutral', contrast: 'medium' });
  look.exposure({ band: [0.35, 0.5] });   // the band is asked of the boxes themselves; for a grey card, the default, one setting serves both
  await solve();
}
