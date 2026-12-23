// The SDK's guard (src/page/guard.ts): a wrong name or a wrong argument is answered with what
// exists and how it is called, and every wrong name in a program is reported in one run. From
// a real run of 2026-12-20, where a small model guessed the SDK and fifteen revisions never ran.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GATES, Harness } from '../src/host/harness.ts';
import { setFields, emptyBrief } from '../src/shared/brief.ts';
import { wrongNames } from '../src/page/guard.ts';

let h: Harness, work: string;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-guard-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });
const run = async (body: string, names = 'part, shapes, mat, rel, solve') => { const r = await h.session().run(`export default async function (arm) {\n  const { ${names} } = arm.sdk;\n${body}\n}`); return { r, runs: r.gates.find(g => g.gate === 'runs')!.message ?? '', digest: r.digest }; };

test('a name the SDK does not have is answered with what to use, and the program\'s other wrong names come with it', async () => {
  // What the model wrote, in one program: four invented names and an object where numbers go.
  const { runs, digest, r } = await run(`  const m = part.mesh('mountain', shapes.cylinder({ radius: 2, height: 3 }), mat.matte({ color: 0x888888 }));\n  rel.to(m, [0, 0, 0]); shapes.camera();\n  await solve();`);
  assert.equal(r.ok, false); assert.equal(r.facts, null);
  assert.equal(runs, 'the program failed: Error: part.mesh does not exist. Use part(id, shape, material). part is a function: part(id, shape, material?, { at: [x, y, z], yaw: degrees, fixed: true }), e.g. part(\'table-top\', shapes.box(1.2, 0.04, 0.7), mat.preset(\'oak\'), { at: [0, 0.75, 0] }). Line 3: const m = part.mesh(\'mountain\', shapes.cylinder({ radius: 2, height: 3 }), mat.matte({ color: 0x888888 }));');
  assert.match(digest, /\nALSO WRONG in this program \(fix these in the same edit\):\n mat\.matte does not exist\.\n rel\.to does not exist\. Use attach\(child, anchor\)\.to\(parent, anchor\), or rel\.on\(object, support\)\.\n shapes\.camera does not exist\. Use shot\('hero', \{ subject \}\)/);
  // The line of the program is kept; the harness's own frames are not.
  assert.match(digest, /\n {4}at Module\.default \(\/[^)]*:3:\d+\)/); assert.doesNotMatch(digest, /runtime\.js/);
  // A name asked of arm.sdk itself, and one with no ready answer: the nearest real names and the full list.
  const a = await run('  camera();', 'part, camera');
  assert.match(a.runs, /^the program failed: Error: camera does not exist\. Use shot\('hero', \{ subject \}\), or arm\.camera\(name, camera\)\. arm\.sdk has: body, .*\bpart, assembly, attach, geo, mat, shapes, .*\brel, look, photo, shot, picture, light, solve, animate/);
  const b = await run("  part('a', shapes.cylindre(1, 1), mat.preset('oak'));");
  assert.match(b.runs, /shapes\.cylindre does not exist\. Did you mean shapes\.cylinder\? shapes has: shapes\.box\(width, height, depth\); shapes\.cylinder\(radius, height, segments\?\); /);
});

test('a wrong argument says what was passed and how the call is made', async () => {
  const a = await run("  part('m', shapes.cylinder({ radius: 2, height: 3 }), mat.preset('oak'));");
  assert.equal(a.runs, 'the program failed: Error: cylinder radius must be a finite number, got an object { radius, height } (pass plain numbers, in order). Line 3: part(\'m\', shapes.cylinder({ radius: 2, height: 3 }), mat.preset(\'oak\'));');
  assert.match(a.digest, /\nUsage: shapes\.cylinder\(radius, height, segments\?\), e\.g\. shapes\.cylinder\(0\.05, 0\.4\); for different top and bottom radii use shapes\.frustum\(radiusTop, radiusBottom, height\)\n/);
  // three.js's own order (radiusTop, radiusBottom, height, segments) put 0.8 where the segment count goes and made a shape of NaN.
  const b = await run("  part('tree', shapes.cylinder(0.2, 0.2, 0.8, 16), mat.pbr({ color: 0x006400 }));");
  assert.equal(b.runs, 'the program failed: Error: cylinder segments must be a whole number from 3 to 256, got 0.8; check the order of the arguments. Line 3: part(\'tree\', shapes.cylinder(0.2, 0.2, 0.8, 16), mat.pbr({ color: 0x006400 }));');
  const c = await run("  part('m', shapes.box('1', 2, 3), mat.preset('clay'));");
  assert.match(c.runs, /box width must be a finite number, got the text "1"/);
  const d = await run("  part('m', shapes.box(1, 1, 1), mat.preset('clay'));");
  assert.match(d.runs, /unknown material preset "clay"; use one of oak, walnut/); assert.match(d.digest, /\nUsage: mat\.preset\(name\), e\.g\. mat\.preset\('oak'\); for any colour use mat\.pbr\(/);
  // Text from the program is cleaned and cut before it is reported.
  const e = await run(`  shapes['x\\u0007<script>${'y'.repeat(80)}']();`);
  assert.match(e.runs, /shapes\.x\?<script>y{23} does not exist/);
});

test('a program that uses the SDK as documented is untouched by the guard', async () => {
  const { r } = await run(`  part('floor', shapes.box(4, 0.1, 4), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const top = part('table-top', shapes.box(1.2, 0.04, 0.7), mat.pbr({ color: 0x33aa55, roughness: 0.6, metalness: 0 }), { at: [0, 0.75, 0] });
  const legs = [1, 2, 3, 4].map(n => part('table-leg-' + n, shapes.cylinder(0.03, 0.73, 12), mat.preset('steel')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(legs[i], 'top').to(top, 'bottom-corner:' + c, { inset: 0.04 }));
  const table = assembly('table', [top, ...legs]);
  const lamp = part('lamp', shapes.frustum(0.05, 0.09, 0.3), mat.preset('brass')); rel.on(lamp, top);
  shot('hero', { subject: table, framing: 'three-quarter', fill: 0.6 }); light.rig('key-fill-rim', { mood: 'warm', contrast: 'medium' });
  // Reading a member twice gives the same thing, and a name of the program's own called mat or rel is its own business.
  if (arm.sdk.part !== arm.sdk.part || arm.sdk.shapes !== arm.sdk.shapes) throw new Error('unstable');
  { const mat = { basic: () => 1 }, rel = { to: () => 2 }; if (mat.basic() + rel.to() !== 3) throw new Error('shadowed'); }
  await solve();`, 'part, shapes, mat, rel, solve, assembly, attach, shot, light');
  assert.deepEqual(r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []); assert.equal(r.gates.length, GATES.length);
  assert.deepEqual(r.facts!.objects.map(o => o.id).sort(), ['floor', 'lamp', 'table-leg-1', 'table-leg-2', 'table-leg-3', 'table-leg-4', 'table-top']);
  // The scan judges only names taken from arm.sdk: the shadowed mat.basic above is not reported, and a failure elsewhere stays alone.
  const own = await run("  const mine = { basic: () => 1 }; mine.basic(); throw new Error('my own error');");
  assert.equal(own.runs, 'the program failed: Error: my own error. Line 3: const mine = { basic: () => 1 }; mine.basic(); throw new Error(\'my own error\');'); assert.doesNotMatch(own.digest, /ALSO WRONG/);
});

test('an assembly takes parts or their ids, and says which entry is wrong', async () => {
  const ok = await run(`  part('floor', shapes.box(4, 0.1, 4), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  part('tower-base', shapes.box(1, 1, 1), mat.preset('plaster'), { at: [0, 0.5, 0] }); const roof = part('tower-roof', shapes.cone(0.8, 0.6, 4), mat.preset('oak'), { at: [0, 1.3, 0] });
  assembly('tower', ['tower-base', roof]); look.preset('studio-soft');`, 'part, shapes, mat, assembly, look');
  assert.deepEqual(ok.r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []);
  const a = await run("  part('a', shapes.box(1, 1, 1), mat.preset('oak')); assembly('tower', ['a', 'tower-roof']);", 'part, shapes, mat, assembly');
  assert.match(a.digest, /put right: assembly "tower": the id "tower-roof", which no part has yet is no part and is left out; pass what part\(\) or assembly\(\) returned, or a part's id/);
  const b = await run("  const x = part('a', shapes.box(1, 1, 1), mat.preset('oak')); assembly('tower', [x, undefined, 3]);", 'part, shapes, mat, assembly');
  assert.match(b.digest, /put right: assembly "tower": undefined; a number are no parts and are left out; pass what part\(\) or assembly\(\) returned, or a part's id/);
  // Lists inside the list, and parts kept by name in an object, are taken for what they hold.
  const c = await run("  const legs = [1, 2].map(n => part('leg-' + n, shapes.box(0.1, 1, 0.1), mat.preset('oak'), { at: [n * 0.5, 0.5, 0] })), tops = { board: part('board', shapes.box(1, 0.05, 0.3), mat.preset('oak'), { at: [0.75, 1.025, 0] }) }; const t = assembly('bench', [legs, tops]); arm.notes.push('HOLDS ' + t.children.length);", 'part, shapes, mat, assembly');
  assert.match(c.digest, /HOLDS 3/);
});

test('what is known about a subject can be one sentence', () => {
  const b = setFields(emptyBrief(), { subjects: [{ id: 'hokage-tower', kind: 'building', given: 'The central tower with layered conical roofs' }, { id: 'gate', kind: 'building', given: { identity: 'a torii gate' } }, { id: 'hill', kind: 'scene', given: '  ' }] });
  assert.deepEqual(b.subjects.map(s => s.given), [{ description: 'The central tower with layered conical roofs' }, { identity: 'a torii gate' }, {}]);
  assert.throws(() => setFields(emptyBrief(), { subjects: [{ id: 'a', kind: 'object', given: ['x'] }] }), /subjects\[0\]\.given: an object of details such as/);
});

test('review, 2026-12-20: only the namespaces are guarded, a name declared again is the program\'s own, and hostile text is scanned in bounded time', async () => {
  // Data on the kit reads as it always did: a field that is not there is undefined, not an error.
  const ok = await run(`  part('floor', shapes.box(4, 0.1, 4), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true }); part('a', shapes.box(1, 1, 1), mat.preset('oak'), { at: [0, 0.5, 0] }); look.preset('studio-soft');
  const report = await solve();
  if (report.nothingLikeThis !== undefined || report.levelThree?.absent !== undefined) throw new Error('data was guarded');
  if (typeof arm.sdk.lastSolve === 'object' && arm.sdk.lastSolve !== null && arm.sdk.lastSolve.absent !== undefined) throw new Error('data was guarded');`, 'part, shapes, mat, solve, look');
  assert.deepEqual(ok.r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []);
  // A parameter or a variable with a name taken from arm.sdk shadows it: what is called on it is not judged.
  const kit = { part: Object.assign(() => 1, {}), shapes: { box: () => 1 }, mat: { pbr: () => 1 }, rel: { on: () => 1 } };
  assert.deepEqual(wrongNames("const { part, shapes, mat } = arm.sdk;\n[1].forEach(part => part.add(1)); function f(mat) { return mat.basic(); }\nshapes.cube(1);", kit), ['shapes.cube does not exist. Use shapes.box(width, height, depth).']);
  assert.deepEqual(wrongNames("const { part, mat } = arm.sdk; part.mesh('a'); mat.basic(1); // rel.to() in a comment\n/* shapes.camera() */", kit), ['part.mesh does not exist. Use part(id, shape, material).', 'mat.basic does not exist. Use mat.pbr({ color }).']);
  // Text chosen to make a careless scan crawl: unclosed comments, and long runs that are almost names.
  for (const text of ['/* '.repeat(140000), 'a$'.repeat(200000) + '.x(', 'const { mat } = arm.sdk;' + 'mat.'.repeat(100000) + 'x(', '/'.repeat(400000)]) {
    const t0 = performance.now(); const found = wrongNames(text, kit); const ms = performance.now() - t0;
    assert.ok(ms < 1500, `${text.slice(0, 12)}...: ${Math.round(ms)} ms`); assert.ok(found.length <= 12);
  }
});

test('the brief takes subjects as a list or as a map of id to kind', () => {
  const b = setFields(emptyBrief(), { subjects: { scene: { kind: 'scene' }, temple: 'building' } });
  assert.deepEqual(b.subjects.map(s => [s.id, s.kind]), [['scene', 'scene'], ['temple', 'building']]);
  assert.throws(() => setFields(emptyBrief(), { subjects: {} }), /give 1 to 12 subjects/); assert.equal(setFields(emptyBrief(), { subjects: { a: { kind: 'model' } } }).subjects[0].kind, 'object');
});
