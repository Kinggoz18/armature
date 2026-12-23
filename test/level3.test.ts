// Level 3: solved shots, the light rig, exposure, parameters and objectives, sweeps.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness, type Session } from '../src/host/harness.ts';

let h: Harness, work: string;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-l3-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

let n = 0;
const program = (body: string) => `import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, look, param, objective, solve, claim, state } = arm.sdk;
  part('floor', shapes.box(10, 0.1, 10), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  ${body}
}`;
async function run(body: string, keep = false): Promise<{ r: Awaited<ReturnType<Session['run']>>; s: Session }> {
  const s = h.session(`l3-${++n}`);
  const r = await s.run(program(body));
  if (!keep) await s.close();
  return { r, s };
}
const gate = (r: { gates: { gate: string; ok: boolean; message?: string }[] }, g: string) => r.gates.find(x => x.gate === g)!;
const DESK = `const top = part('desk-top', shapes.box(1.4, 0.04, 0.7), mat.preset('oak'), { at: [0, 0.73, 0] });
  const legs = [1, 2, 3, 4].map(i => part('desk-leg-' + i, shapes.box(0.05, 0.71, 0.05), mat.preset('steel')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(legs[i], 'top').to(top, 'bottom-corner:' + c, { inset: 0.03 }));
  const desk = assembly('desk', [top, ...legs]);`;

test('a shot meets its fill, avoids an occluder on the default line, and beats the fixed default', async () => {
  const { r, s } = await run(`${DESK}
  part('cabinet', shapes.box(0.6, 1.8, 0.5), mat.preset('walnut'), { at: [1.6, 0.9, 1.6] });
  shot('hero', { subject: desk, framing: 'three-quarter', fill: 0.6 });
  look.preset('studio-soft');
  await solve();`, true);
  try {
    assert.ok(r.ok, r.digest);
    assert.match(r.digest, /SOLVE shot "hero" \(three-quarter, fill 0\.60, 35 mm\) on desk: MET/);
    const [x] = await (await s.ensurePage()).call('shots') as unknown as { solved: { coverage: number; occlusion: number; fill: number }; fixed: { coverage: number; occlusion: number }; aimed: { occlusion: number } }[];
    assert.ok(Math.abs(x.solved.fill - 0.6) < 0.01, `fill ${x.solved.fill}`);
    assert.ok(x.solved.occlusion < 0.01, `occlusion ${x.solved.occlusion}`);
    assert.ok(x.aimed.occlusion > 0.9, `the cabinet should hide the desk from the aimed rule: ${x.aimed.occlusion}`);
    assert.ok(x.solved.coverage > 1.1 * x.fixed.coverage);
  } finally { await s.close(); }
});

test('a shot that cannot see its subject fails the frame gate and names what is in the way', async () => {
  const { r } = await run(`const crate = part('crate', shapes.box(0.4, 0.4, 0.4), mat.preset('pine'), { at: [0, 0.2, 0] });
  part('wall-n', shapes.box(1.6, 3, 0.1), mat.preset('plaster'), { at: [0, 1.5, -0.75], fixed: true });
  part('wall-s', shapes.box(1.6, 3, 0.1), mat.preset('plaster'), { at: [0, 1.5, 0.75], fixed: true });
  part('wall-w', shapes.box(0.1, 3, 1.4), mat.preset('plaster'), { at: [-0.75, 1.5, 0], fixed: true });
  part('wall-e', shapes.box(0.1, 3, 1.4), mat.preset('plaster'), { at: [0.75, 1.5, 0], fixed: true });
  shot('hero', { subject: crate, framing: 'side', fill: 0.6 });
  await solve();`);
  const f = gate(r, 'frame');
  assert.equal(f.ok, false);
  assert.match(f.message!, /shot "hero": crate is \d+% hidden\. Move wall-[nsew], hide it, or choose another framing/);
  assert.match(r.digest, /UNMET crate is \d+% hidden by wall-/);
});

test('the rig measures its key-to-fill ratio and exposure lands in band, as the digest reports it', async () => {
  const { r } = await run(`${DESK}
  shot('hero', { subject: desk });
  light.rig('key-fill-rim', { mood: 'warm', contrast: 'high' });
  await solve();`);
  assert.ok(r.ok, r.digest);
  const ratio = Number(/key:fill ([\d.]+):1/.exec(r.digest)![1]);
  assert.ok(Math.abs(ratio - 8) < 0.15, r.digest);
  assert.match(r.digest, /studio reflections on 4 metal materials/);
  assert.match(r.digest, /tone mapping AgX \(was ACES; tone: 'keep' leaves yours\)/);
  // Exposure is judged on the subject's pixels, reported beside all objects in view.
  const m = /"hero": desk mean luminance ([\d.]+) · clipped high ([\d.]+)% · clipped low ([\d.]+)% · all objects in view ([\d.]+)/.exec(r.digest)!;
  assert.ok(+m[1] >= 0.35 && +m[1] <= 0.5 && +m[2] < 1 && +m[3] < 1, m[0]);
});

test('a contrast that would clip a black subject is eased, and the report says so', async () => {
  // A matt black box with a glowing top, exposed for the subject itself: at 8:1 its glow sets the exposure and its sides
  // fall to black. (A glossy one mirrors the studio and no longer clips; lit for a grey card, the default, black may be black.)
  const { r } = await run(`const box = part('speaker-box', shapes.box(0.3, 0.5, 0.3), mat.pbr({ color: '#030303', roughness: 1 }), { at: [0, 0.25, 0] });
  const lid = part('speaker-lid', shapes.box(0.3, 0.12, 0.3), mat.pbr({ color: '#ffffff', emissive: '#ffffff' }));
  attach(lid, 'bottom').to(box, 'top');
  assembly('speaker', [box, lid]);
  shot('hero', { subject: 'speaker' });
  light.rig('key-fill-rim', { contrast: 'high' }); look.exposure({ band: [0.35, 0.5] });
  await solve();`);
  assert.ok(r.ok, r.digest);
  assert.match(r.digest, /NOTE contrast eased from 8:1 to [\d.]+:1 so that under 1% of the picture clips/);
  const low = Number(/"hero": speaker mean luminance [\d.]+ · clipped high [\d.]+% · clipped low ([\d.]+)%/.exec(r.digest)![1]);
  assert.ok(low < 1, `clipped low ${low}%`);
});

test('exposure without tone mapping is a loud error; a band outside reach fails the frame gate', async () => {
  const { r } = await run(`arm.renderer.toneMapping = THREE.NoToneMapping;
  part('box', shapes.box(0.4, 0.4, 0.4), mat.preset('pine'), { at: [0, 0.2, 0] });
  shot('hero', { subject: 'box' }); look.exposure(); await solve();`);
  assert.equal(r.ok, false);
  assert.match(gate(r, 'runs').message!, /exposure: the renderer has no tone mapping/);
  const dark = await run(`part('box', shapes.box(0.4, 0.4, 0.4), mat.pbr({ color: '#000000', roughness: 1 }), { at: [0, 0.2, 0] });
  const lamp = new THREE.DirectionalLight(0xffffff, 0.000001); arm.scene.add(lamp);
  arm.scene.background = new THREE.Color(0x000000);
  shot('hero', { subject: 'box', fill: 0.9 }); look.exposure({ band: [0.6, 0.7] }); await solve();`);
  assert.match(gate(dark.r, 'frame').message ?? '', /exposure on "hero": box reads mean luminance [\d.]+, outside the band 0\.60 to 0\.70/);
});

test('a parameter search finds the best value, reports every term and keeps hard rules', async () => {
  // A post slides along X in front of the camera; hiding the cube least means moving it out of the way,
  // but the search may not push it into the wall at x = 1.
  const { r, s } = await run(`const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 50); cam.position.set(0, 1, 4); cam.lookAt(0, 0.3, 0); arm.camera('hero', cam);
  look.preset('studio-soft');
  part('cube', shapes.box(0.5, 0.5, 0.5), mat.preset('pine'), { at: [0, 0.25, 0] });
  const post = part('post', shapes.box(0.3, 1.2, 0.3), mat.preset('steel'), { at: [0, 0.6, 1.2] });
  part('wall', shapes.box(0.2, 1.5, 3), mat.preset('plaster'), { at: [1.1, 0.75, 1.2], fixed: true });
  param('post-x', { min: -0.6, max: 0.85, init: 0 }, v => { post.position.x = v; });
  objective.minimize('occlusion', { of: 'cube', from: 'hero' });
  objective.minimize('distance', { a: 'post', b: 'cube', weight: 0.1 });
  await solve();`, true);
  try {
    assert.ok(r.ok, r.digest);
    assert.match(r.digest, /SOLVE params: 1 parameter, 2 terms and the hard rules · \d+ of 200 evaluations · kept the best/);
    assert.match(r.digest, /TERM minimize occlusion of cube from "hero"\s+0\.\d+ -> 0(\.0+)?\b/);
    assert.match(r.digest, /HARD none: no new overlap/);
    const v = Number(/post-x\s+0\.00 -> (-?[\d.]+)/.exec(r.digest)![1]);
    assert.ok(Math.abs(v) > 0.35 && v < 0.85, `post-x ${v}`);
    // A sweep tabulates the response and restores the parameter.
    const [sw] = await (await s.ensurePage()).call('sense', [{ probe: 'sweep', param: 'post-x', values: [-0.6, 0, 0.6], metrics: [{ metric: 'occlusion', of: 'cube', from: 'hero' }] }]) as unknown as { rows: { value: number; metrics: number[] }[] }[];
    assert.equal(sw.rows.length, 3);
    assert.ok(sw.rows[1].metrics[0] > 0.2 && sw.rows[0].metrics[0] < 0.05, JSON.stringify(sw.rows));
    const [again] = await (await s.ensurePage()).call('sense', [{ probe: 'objects' }]) as unknown as { objects: { id: string; centre: number[] }[] }[];
    assert.ok(Math.abs(again.objects.find(o => o.id === 'post')!.centre[0] - v) < 1e-3);
  } finally { await s.close(); }
});

test('a parameter search stops at contact, stays put when every gain would overlap, and checks purity', async () => {
  const scene = (init: number) => `look.preset('studio-soft');
  part('cube', shapes.box(0.5, 0.5, 0.5), mat.preset('pine'), { at: [0, 0.25, 0] });
  const ball = part('ball', shapes.sphere(0.2), mat.preset('rubber'), { at: [${init}, 0.2, 0] });
  shot('hero', { subject: [ball, 'cube'] });
  param('ball-x', { min: 0, max: 1, init: ${init} }, v => { ball.position.x = v; });
  objective.minimize('pull', { fn: () => Math.abs(ball.position.x) });
  objective.minimize('height', { of: ball });
  await solve();`;
  // From 0.8 the ball is pulled towards the cube's centre and stops touching it (x = 0.45).
  const pulled = await run(scene(0.8));
  assert.ok(pulled.r.ok, pulled.r.digest);
  const x = Number(/ball-x\s+0\.800 -> ([\d.]+)/.exec(pulled.r.digest)![1]);
  assert.ok(Math.abs(x - 0.45) < 0.002, `ball-x ${x}`);
  assert.match(pulled.r.digest, /HARD none/);
  // Starting in contact, every better value overlaps the cube: it stays where it started. (Touching pairs
  // were once counted as overlapping at the start, exempted, and the ball pushed into the cube.)
  const stuck = await run(scene(0.45));
  assert.ok(stuck.r.ok, stuck.r.digest);
  assert.match(stuck.r.digest, /ball-x\s+0\.450 -> 0\.450/);
  assert.match(stuck.r.digest, /HARD none/);
  const impure = await run(`const ball = part('ball', shapes.sphere(0.2), mat.preset('rubber'), { at: [1, 0.2, 0] });
  param('ball-x', { min: 0, max: 1, init: 1 }, v => { ball.position.x += v * 0.01; });
  objective.minimize('height', { of: 'ball' }); objective.target('distance', 0.5, { a: 'ball', b: 'floor' }); await solve();`);
  assert.match(gate(impure.r, 'runs').message!, /param "ball-x": apply\(value\) is not a pure function of the value/);
  const stray = await run(`part('ball', shapes.sphere(0.2), mat.preset('rubber'), { at: [1, 0.2, 0] });
  objective.minimize('height', { of: 'ball' }); await solve();`);
  assert.match(gate(stray.r, 'runs').message!, /declare param\(\.\.\.\) for the search to change/);
});

test('shots declared after the last solve() are solved when the program returns, and a run repeats exactly', async () => {
  const body = `${DESK}
  part('chair', shapes.box(0.45, 0.9, 0.45), mat.preset('fabric-grey'), { at: [0.2, 0.45, 0.8] });
  shot('hero', { subject: desk, framing: 'front', fill: 0.7 });
  claim.visible('chair', { shot: 'hero', minFrame: 0.02 });
  light.rig('key-fill', { mood: 'cool' });`;
  const a = await run(body), b = await run(body);
  assert.match(a.r.digest, /shot "hero", light rig, exposure were declared after the last solve\(\) and solved when the program returned/);
  assert.equal(a.r.solve.join('\n'), b.r.solve.join('\n'));
  assert.ok(gate(a.r, 'claims').ok, gate(a.r, 'claims').message);
});

test('a visible claim binds the shot; two shots share one exposure; front and solve() results', async () => {
  // A lamp behind a column, claimed visible from a front shot of a shelf.
  const claim = await run(`look.preset('studio-soft');
  part('shelf', shapes.box(1.6, 1.8, 0.4), mat.preset('oak'), { at: [0, 0.9, -1], fixed: true });
  part('column', shapes.box(0.3, 2.0, 0.3), mat.preset('concrete'), { at: [0.9, 1.0, 0.2], fixed: true });
  part('lamp', shapes.cylinder(0.08, 0.3), mat.preset('brass'), { at: [1.3, 0.15, -0.2] });
  shot('hero', { subject: 'shelf', framing: 'front', fill: 0.7 });
  claim.visible('lamp', { shot: 'hero', minFrame: 0.01 });
  await solve();`);
  assert.match(claim.r.digest, /SOLVE shot "hero" \(front, fill 0\.70, 35 mm\) on shelf: MET with claim visible\(lamp, 1\.0%\)/);
  assert.ok(gate(claim.r, 'claims').ok, gate(claim.r, 'claims').message);
  // One exposure cannot put a black and a white box both in band; the frame gate says so.
  const two = await run(`part('dark', shapes.box(0.5, 0.5, 0.5), mat.preset('plastic-black'), { at: [-1.5, 0.25, 0] });
  part('bright', shapes.box(0.5, 0.5, 0.5), mat.preset('plastic-white'), { at: [1.5, 0.25, 0] });
  shot('dark-view', { subject: 'dark', fill: 0.5 }); shot('bright-view', { subject: 'bright', fill: 0.5 });
  light.rig('key-fill-rim', { shot: 'dark-view' }); look.exposure({ band: [0.35, 0.5] }); await solve();`);
  assert.match(gate(two.r, 'frame').message ?? '', /One exposure cannot put every shot in the band: "dark-view" \(dark\) needs at least \+[\d.]+ EV and "bright-view" \(bright\) at most [-+][\d.]+ EV/);
  // A chair modelled facing -Z, shot from its front; solve() returns the camera.
  const s = h.session(`l3-${++n}`);
  const r = await s.run(program(`look.preset('studio-soft');
  const seat = part('seat', shapes.box(0.45, 0.05, 0.45), mat.preset('oak'), { at: [0, 0.45, 0] });
  const back = part('back', shapes.box(0.45, 0.5, 0.04), mat.preset('oak'));
  attach(back, 'bottom').to(seat, 'top-edge:+z');
  part('base', shapes.box(0.45, 0.425, 0.45), mat.preset('oak'), { at: [0, 0.2125, 0] });
  const chair = assembly('chair', [seat, back]);
  shot('hero', { subject: chair, framing: 'front', front: '-z' });
  const out = await solve();
  state.define({ z: out.levelThree.shots.hero.position[2], met: out.levelThree.shots.hero.met });
  claim.state('z', { max: -0.5 }); claim.state('met', { equals: true });`));
  await s.close();
  assert.match(r.digest, /round from chair's front \(its -Z\)/);
  assert.ok(gate(r, 'claims').ok, gate(r, 'claims').message);
});
