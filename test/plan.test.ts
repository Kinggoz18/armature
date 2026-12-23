// Building by parts: the plan, the sections of a program, and places in the picture. The build itself is in guided.test.ts.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { codeLines, comparePlaces, planOf, readPlan, section, sectionNames, tracesPicture, withSection, type Plan } from '../src/shared/plan.ts';
import { createHost, type Host } from '../src/host/tools.ts';
import { lookAdvice } from '../src/shared/quality.ts';

test('a plan is cleaned, and a wrong one is answered with what is wrong', () => {
  const p = readPlan({ parts: [{ name: 'Left Boot', what: 'a  rubber boot', details: ['a tread', ' ', 'a pull loop'], box: [0.1, 0.2, 0.3, 0.4] }, { name: 'head', what: '', details: 'eyes; a nose', at: [0, 1.6, 0], size: [0.2, 0.3, 0.2] }] }) as Plan;
  assert.deepEqual(p.parts[0], { name: 'left-boot', what: 'a rubber boot', details: ['a tread', 'a pull loop'], box: [0.1, 0.2, 0.3, 0.4] });
  assert.deepEqual(p.parts[1].details, ['eyes', 'a nose']); assert.deepEqual(p.parts[1].at, [0, 1.6, 0]);
  // A list sent as text (small models do) is read; one part is a plan.
  assert.equal((readPlan({ parts: '[{"name":"cube","what":"","details":["red"]}]' }) as Plan).parts.length, 1);
  for (const [bad, re] of [[null, /must be a list/], [{ parts: [] }, /must be a list/], [{ parts: '[' }, /not JSON/], [{ parts: [{ what: 'x' }] }, /part 1 has no name/], [{ parts: [{ name: 'a' }] }, /"a" has no details/], [{ parts: [null] }, /part 1 has no name/], [{ parts: [{ name: 'a', details: ['x'] }, { name: 'A', details: ['x'] }] }, /two parts/], [{ parts: [{ name: 'setup', details: ['x'] }] }, /every program has already/], [{ parts: [{ name: 'a', details: ['x'], box: [0.5, 0, 0.2, 1] }] }, /box is \[left, top, right, bottom\]/]] as const) assert.match(String(readPlan(bad)), re);
});

const PROGRAM = `import * as THREE from 'three';
export default async function (arm) {
  // == setup ==
  const { part } = arm.sdk;
  // == lens ==
  // the glass
  part('lens-ring', a, b);

  // == Left Boot ==
  part('left-boot-sole', a, b);
  // == finish ==
  await solve();
}`;
test('one section of a program is replaced and the rest is left alone', () => {
  assert.deepEqual(sectionNames(PROGRAM), ['setup', 'lens', 'left-boot', 'finish']);
  assert.equal(codeLines(section(PROGRAM, 'lens')), 1); assert.equal(section(PROGRAM, 'hat'), null);
  // The section's own line may come back with it; replacement patterns are text.
  const out = withSection(PROGRAM, 'lens', "// == lens ==\nconst price = '$& $1';\npart('lens-a');") as string;
  assert.equal(out, PROGRAM.replace("  // the glass\n  part('lens-ring', a, b);\n", () => "const price = '$& $1';\npart('lens-a');"));
  // A new one goes in before finish.
  assert.deepEqual(sectionNames(withSection(PROGRAM, 'hat', "part('hat');") as string), ['setup', 'lens', 'left-boot', 'hat', 'finish']);
  const err = (name: string, code: string, p = PROGRAM) => (withSection(p, name, code) as { error: string }).error;
  assert.match(err('lens', 'x', 'no sections'), /no section lines/); assert.match(err('finish', 'x'), /last section/);
  assert.match(err('lens', '// == left-boot ==\nx'), /another section/); assert.match(err('lens', 'export default async function (arm) {}'), /"export default"/);
  assert.match(err('hat', 'x', '// == lens ==\nx'), /no section "hat" and no "finish"/);
});

test('a section line says what its part is, and where it is in the picture', () => {
  const p = planOf("// == setup ==\n// == Hall == 0.1 .2 0.5 0.9 : a round hall, red walls; three tiers; a sign over the door\n// lanterns on the eaves\nx();\n// == wall == stone, 5 m high; a gate\ny();\n// == bare ==\n// == finish ==").parts;
  assert.deepEqual(p[0], { name: 'hall', what: 'a round hall, red walls', details: ['three tiers', 'a sign over the door', 'lanterns on the eaves'], box: [0.1, 0.2, 0.5, 0.9] });
  assert.deepEqual(p[1], { name: 'wall', what: 'stone, 5 m high', details: ['a gate'] }); assert.deepEqual(p[2], { name: 'bare', what: 'bare', details: [] }); assert.equal(p.length, 3);
  // Its own picture() and what is read off it; a relation named on() is not that.
  assert.equal(tracesPicture("const pic = picture('hero', {}); const p = pic.on(.1, .2);"), true); assert.equal(tracesPicture("const pic = arm.sdk.picture('hero', {}); rel.on(a, b);"), false); assert.equal(tracesPicture('part("a")'), false);
});

test('places: a camera that is off is told apart from a part that is off', () => {
  const plan = readPlan({ parts: ['a', 'b', 'c', 'd'].map((name, i) => ({ name, details: ['x'], box: [0.1 + i * 0.2, 0.4, 0.2 + i * 0.2, 0.5] })) }) as Plan;
  const at = (dx: number, only?: string) => Object.fromEntries(plan.parts.map(p => [p.name, (!only || p.name === only ? [p.box![0] + dx, 0.4, p.box![2] + dx, 0.5] : p.box!) as [number, number, number, number]]));
  assert.deepEqual(comparePlaces(plan, at(0)), { lines: [], worst: [], off: 0 });
  const all = comparePlaces(plan, at(-0.1)); assert.match(all.lines[0], /most parts together: right \.10\. That is the camera/); assert.ok(Math.abs(all.off! - 0.1) < 1e-9);
  assert.deepEqual(comparePlaces(plan, at(0.3, 'c')).worst.map(w => w.name), ['c']); assert.match(comparePlaces(plan, at(0.3, 'c')).worst[0].line, /^should be \.50 to \.60 across/);   // plainly elsewhere: its round comes first
  const one = comparePlaces(plan, at(0.1, 'c')); assert.equal(one.lines.length, 1); assert.match(one.lines[0], /^ c: should be \.50 to \.60 across, \.40 to \.50 down; it is \.60 to \.70, \.40 to \.50: left \.10$/);
  assert.match(comparePlaces(plan, { ...at(0), d: null }).lines[0], /^ d: .*no object is named "d-\.\.\."/);
  assert.deepEqual(comparePlaces(plan, {}), { lines: [], off: null, worst: [] });
});

let host: Host, work: string;
before(() => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-plan-')); host = createHost({ workDir: work }); });
after(async () => { await host.stop(); rmSync(work, { recursive: true, force: true }); });
test('a part of a skin is found in it, and the camera is worked out from where the parts are in the picture', async () => {
  const scene = (cam: string) => `import * as THREE from 'three';
export default async function (arm) {
  // == setup ==
  const { part, geo, mat, look } = arm.sdk; look.preset('studio-soft');
  // == body ==
  const body = geo.masses('body', [{ path: [[-0.5, 0.6, 0], [0.5, 0.6, 0]], r: [0.2, 0.2] }]);
  // == legs ==
  const legs = geo.masses('legs', [{ path: [[0.45, 0.6, 0.1], [0.45, 0.03, 0.1]], r: [0.08, 0.05], mirror: false }, { path: [[-0.45, 0.6, -0.1], [-0.45, 0.03, -0.1]], r: [0.08, 0.05] }]);
  // == horse-skin ==
  part('horse-skin', geo.form([...body, ...legs], { cell: 0.02 }), mat.pbr({ color: 0x998877 }), { fixed: true });
  // == base ==
  part('base', geo.box(1.6, 0.05, 0.8), mat.pbr({ color: 0x554433 }), { at: [0, -0.025, 0], fixed: true });
  // == post ==
  part('post', geo.box(0.1, 1.2, 0.1), mat.pbr({ color: 0x335544 }), { at: [0.7, 0.6, -0.3], fixed: true });
  // == ball ==
  part('ball', new THREE.SphereGeometry(0.12), mat.pbr({ color: 0x884422 }), { at: [-0.65, 0.12, 0.3], fixed: true });
  // == finish ==
  const cam = new THREE.PerspectiveCamera(35, 1, 0.05, 100); ${cam} arm.camera('hero', cam);
}`;
  const s = (await host.harness()).session('fit'), names = ['body', 'legs', 'base', 'post', 'ball'];
  const run = await s.run(scene('cam.position.set(1.8, 1.4, 3); cam.lookAt(0, 0.5, 0);')); assert.ok(run.facts, run.digest);
  const truth = await (await s.ensurePage()).call('places', names.map(name => ({ name })));
  // The legs hang below the body and are found though no object has their name.
  assert.ok(truth.legs![3] > truth.body![3] + 0.1, JSON.stringify(truth)); assert.ok(truth.body![1] < truth.legs![3]);
  const plan = readPlan({ parts: names.map(name => ({ name, details: ['x'], box: truth[name] })) }) as Plan;
  assert.deepEqual((await s.places(plan)).lines, []); assert.equal(await s.fittedCamera(plan), null);
  // From the wrong side, too low and too far: the line it gives puts every part in its place.
  await s.run(scene('cam.position.set(-0.4, 0.5, 4.6); cam.lookAt(0.3, 0.8, 0);'));
  assert.ok((await s.places(plan)).off! > 0.06); const line = await s.fittedCamera(plan); assert.match(String(line), /^const cam = new THREE\.PerspectiveCamera\(35, /);
  const [x, , z] = /position\.set\(([^)]+)\)/.exec(line!)![1].split(',').map(Number); assert.ok(Math.hypot(x - 1.8, z - 3) < 0.35, line!);
  const sheet = await s.partSheet(plan.parts[1]); assert.equal(sheet.found, true); assert.match(sheet.caption, /by itself/);
});

test('a limb traced off the picture comes out in the scene where and as thick as it was drawn', async () => {
  const s = (await host.harness()).session('trace');
  const run = await s.run(`import * as THREE from 'three';
export default async function (arm) {
  const { part, geo, mat, look, picture } = arm.sdk; look.preset('studio-soft');
  const pic = picture('hero', { horizon: 0.3, eye: 0.6, fov: 25, distance: 2 });
  const leg = pic.trace([[0.5, 0.3, 0.1], [0.45, 0.5, 0.08], [0.5, 0.7, 0.06, 0.1]], { z: 0.05, deep: 0.7 });
  part('leg', geo.form([leg], { cell: 0.006 }), mat.pbr({ color: 0x998877 }), { fixed: true }); arm.allow.floating('leg', 'a test');
}`);
  assert.ok(run.facts, run.digest);
  const b = (await (await s.ensurePage()).call('places', [{ name: 'leg' }])).leg!;
  // As wide as it was drawn; its rounded ends reach out by half its depth (0.7 of its thickness).
  for (const [i, v] of [0.41, 0.265, 0.55, 0.721].entries()) assert.ok(Math.abs(b[i] - v) < 0.012, JSON.stringify(b));
  const bad = await s.run("export default async function (arm) { arm.sdk.picture('hero', { horizon: 0.3 }).trace([[0.5, 0.3]]); }");
  assert.match(bad.digest, /trace: give 2 to 64 points along the middle/);
});

test('a strand that passes the vertical is not pinched there, and a traced limb is as deep as it was told standing straight', async () => {
  const s = (await host.harness()).session('strand');
  const run = await s.run(`export default async function (arm) {
  const { part, geo, mat, look, picture } = arm.sdk; look.preset('studio-soft');
  // How wide a tube is across its own rings, step by step: opposite corners of a ring stay two radii apart, and so do those of neighbouring rings.
  const pinch = (list, r) => { const g = geo.strands(list, { sides: 8, steps: 40 }), p = g.getAttribute('position'); let least = Infinity; for (let a = 0; a < 40; a++) for (let b = 0; b < 8; b++) { const i = a * 8 + b, j = (a + 1) * 8 + ((b + 4) % 8); least = Math.min(least, Math.hypot(p.getX(i) - p.getX(j), p.getY(i) - p.getY(j), p.getZ(i) - p.getZ(j))); } return least / r; };
  const tail = [[0, 1, 0], [0.12, 0.8, 0.01], [0.12, 0.5, -0.01], [0, 0.2, 0]];
  const a = pinch([{ path: tail, r: 0.05 }], 0.05), b = pinch([{ path: tail, r: [[0.05, 0.02], [0.05, 0.02]] }], 0.02);
  if (a < 1.9 || b < 1.8) throw new Error('pinched ' + a + ' ' + b);
  const pic = picture('hero', { horizon: 0.5, eye: 0.6, fov: 25, distance: 2 }), leg = geo.form([pic.trace([[0.5, 0.3, 0.1], [0.5, 0.5, 0.1], [0.5, 0.7, 0.1]], { deep: 0.4 })], { cell: 0.004 }); leg.computeBoundingBox();
  const z = leg.boundingBox.max.z - leg.boundingBox.min.z, x = leg.boundingBox.max.x - leg.boundingBox.min.x; if (Math.abs(z / x - 0.4) > 0.08) throw new Error('deep ' + z / x);
  part('leg', leg, mat.pbr({ color: 0x998877 }), { fixed: true });
}`);
  assert.ok(run.facts, run.digest);
});
test('a part sunk in another is told apart from one in the open', async () => {
  const s = (await host.harness()).session('sunk');
  const run = await s.run(`export default async function (arm) {
  const { part, geo, mat, look, shot, solve } = arm.sdk; look.preset('studio-soft');
  const coat = part('coat', geo.box(0.6, 1, 0.4), mat.pbr({ color: 0x443322 }), { at: [0, 0.5, 0], fixed: true });
  part('head', geo.box(0.2, 0.3, 0.2), mat.pbr({ color: 0xcc9977 }), { at: [0, 0.9, 0], fixed: true }); part('hat', geo.box(0.3, 0.1, 0.3), mat.pbr({ color: 0x223344 }), { at: [0, 1.1, 0], fixed: true });
  arm.allow.overlap('head', 'coat', 'a test'); shot('hero', { subject: coat, fill: 0.6 }); await solve();
}`);
  assert.ok(run.facts, run.digest); const c = await s.covered(readPlan({ parts: ['coat', 'head', 'hat'].map(name => ({ name, details: ['x'] })) }) as Plan);
  assert.deepEqual(c.map(x => x.name), ['head']); assert.match(c[0].line, /^ head: only \d+% of it shows; coat is over it/);
});

test('a line laid on a surface lies on it', async () => {
  const s = (await host.harness()).session('onto');
  const run = await s.run(`export default async function (arm) {
  const { part, geo, mat, look } = arm.sdk; look.preset('studio-soft');
  const ball = part('ball', geo.form([{ at: [0, 0.5, 0], size: [0.5, 0.5, 0.5] }], { cell: 0.02 }), mat.pbr({ color: 0x998877 }), { fixed: true });
  const path = geo.onto(ball, [[-0.3, 0.1, 0.6], [0, 0.5, 0.7], [0.3, 0.9, 0.6]], { lift: 0.01, steps: 20 });
  const off = path.map(p => Math.hypot(p[0], p[1] - 0.5, p[2]) - 0.51); if (path.length !== 21 || off.some(d => Math.abs(d) > 0.006)) throw new Error('off by ' + off.map(d => d.toFixed(4)));
  part('band', geo.strands([{ path, r: 0.008 }]), mat.pbr({ color: 0x223344 }), { fixed: true }); arm.assembly([ball], 'x');
}`.replace(" arm.assembly([ball], 'x');", ''));
  assert.ok(run.facts, run.digest);
  assert.match((await s.run("export default async function (arm) { arm.sdk.geo.onto(null, [[0, 0, 0], [1, 1, 1]]); }")).digest, /geo\.onto/);
});

test('land that hangs in the air is said to, and land that comes down is not; so is a sun behind the subject', async () => {
  const s = (await host.harness()).session('hangs'), scene = (foot: number, azimuth: number) => `import * as THREE from 'three';
export default async function (arm) {
  const { part, geo, mat, look } = arm.sdk; look.outdoor({ sun: { azimuth: ${azimuth}, elevation: 40 } });
  part('range', geo.terrain({ size: [300, 40], at: [0, -100], cells: 40, height: (x, z) => ${foot} + 20 * Math.max(0, 1 - Math.abs(z + 100) / 20) }), mat.pbr({ color: 0x887766 }), { fixed: true });
  part('meadow', geo.box(60, 0.2, 40), mat.pbr({ color: 0x668844 }), { at: [0, -0.1, -10], fixed: true });
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 1000); cam.position.set(0, 2, 8); cam.lookAt(0, 8, -100); arm.camera('hero', cam);
}`;
  const said = async (code: string) => { const r = await s.run(code); assert.ok(r.facts, r.digest); return lookAdvice(r.measures).join('\n'); };
  assert.match(await said(scene(14, 20)), /range hangs in the air: over \d+% of the picture's width the sky shows under it/);
  const fine = await said(scene(-6, 20)); assert.doesNotMatch(fine, /hangs in the air|The sun stands/);
  assert.match(await said(scene(-6, 170)), /The sun stands 170 degrees round from the camera[\s\S]*azimuth: 45,/);
});

