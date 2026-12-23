// Sessions and revisions.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { exportRevision } from '../src/host/export.ts';

let h: Harness, work: string;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-test-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

const prog = (color: string) => `import * as THREE from 'three';
export default function (arm) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '${color}' }));
  m.name = 'box'; m.position.y = 0.5; arm.scene.add(m); arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
}`;

test('records the environment at start-up', () => {
  assert.equal(h.environment.software, false, h.environment.renderer);
  assert.equal(h.environment.three, '187');
});

test('every session records the browser it is measured with, and whether that browser is the pinned one', () => {
  const s = h.session('env-check'), env = JSON.parse(readFileSync(path.join(s.dir, 'environment.json'), 'utf8'));
  assert.equal(typeof env.pinned, 'boolean'); assert.equal(env.pinned, env.browserSource === 'playwright');
  assert.ok(['ARMATURE_BROWSER', 'playwright', 'system chrome'].includes(env.browserSource) || env.browserSource.startsWith('chrome-for-testing '), env.browserSource);
  assert.ok(env.browserPath.length > 0); assert.equal(env.browser, h.environment.browser);
});

test('each run is a new revision with its program and run record on disk', async () => {
  const s = h.session('test-a');
  const r1 = await s.run(prog('#ff0000'));
  const r2 = await s.run(prog('#00ff00'));
  assert.equal(r1.revision, 1); assert.equal(r2.revision, 2);
  assert.ok(r1.ok && r2.ok);
  assert.match(s.program(1), /#ff0000/);
  assert.match(s.program(2), /#00ff00/);
  const rec = JSON.parse(readFileSync(path.join(s.revisionDir(2), 'run.json'), 'utf8'));
  assert.equal(rec.revision, 2); assert.equal(rec.environment.three, '187');
  assert.deepEqual(s.revisions(), [1, 2]);
});

test('a failing program is recorded as a failed revision, and the session continues', async () => {
  const s = h.session('test-b');
  const bad = await s.run(`export default function () { null.x; }`);
  assert.equal(bad.ok, false);
  assert.match(bad.load.error!, /TypeError/);
  const good = await s.run(prog('#0000ff'));
  assert.equal(good.ok, true);
  assert.equal(good.revision, 2);
  assert.ok(existsSync(path.join(s.revisionDir(1), 'run.json')));
});

test('each revision records the one it was made from, so going back and continuing is a branch', async () => {
  const s = h.session('lineage'), parent = (n: number) => JSON.parse(readFileSync(path.join(s.revisionDir(n), 'run.json'), 'utf8')).parent;
  await s.run(prog('#111111')); await s.run(prog('#222222')); await s.run(prog('#333333'));
  await s.revert(1); await s.run(prog('#444444')); await s.run(prog('#555555'));
  assert.deepEqual([1, 2, 3, 4, 5].map(parent), [null, 1, 2, 1, 4]);
});

test('the best revision is one that ran: a program that never ran does not beat a scene with more failures', async () => {
  const s = h.session('best');
  // Revision 1 does not run (one failing check); revision 2 runs and fails two (the box floats, out of frame or not).
  await s.run('export default function () { throw new Error("nope"); }');
  const built = await s.run(prog('#888888').replace('m.position.y = 0.5', 'm.position.y = 3'));
  assert.ok(built.facts && built.gates.filter(g => !g.ok).length >= 1);
  assert.equal(s.best()!.revision, 2);
  await s.run('export default function () { throw new Error("nope again"); }');
  assert.equal(s.best()!.revision, 2);
  // Among those that ran, fewer failures win, and the newer of equals.
  await s.run(prog('#999999')); assert.equal(s.best()!.revision, 4); await s.run(prog('#aaaaaa')); assert.equal(s.best()!.revision, 5);
});

test('rejects session ids that could escape the work directory', () => {
  assert.throws(() => h.session('../escape'), /lowercase letters/);
});

test('each run writes facts and a digest that lists changes since the last revision', async () => {
  const s = h.session('test-c');
  await s.run(prog('#ff0000'));
  const r2 = await s.run(prog('#ff0000').replace('m.position.y = 0.5;', 'm.position.y = 0.5; m.position.x = 0.3;'));
  assert.match(r2.digest, /^REV 2 · seed 1 · 1 objects/);
  assert.match(r2.digest, /CHANGED since rev 1\n box  moved \+X 0\.30/);
  assert.match(r2.digest, /VIEW camera "auto"/);
  assert.ok(existsSync(path.join(s.revisionDir(2), 'facts.json')));
  assert.match(readFileSync(path.join(s.revisionDir(2), 'digest.txt'), 'utf8'), /OBJECTS/);
});

test('only the scenes used last keep a page open, and a program that fails none; one that was let go is opened again as it was', async () => {
  const h = await Harness.start({ workDir: mkdtempSync(path.join(os.tmpdir(), 'armature-pages-')) }); h.livePages = 3; h.restingMs = 0;
  const broken = `export default async function (arm) { arm.sdk.nothing.of.the.kind(); }`, cube = (y: number) => `export default async function (arm) { const { part, geo, mat, solve, look } = arm.sdk; look.preset('studio-soft'); part('cube', geo.box(1, 1, 1), mat.pbr({ color: 0xaa3322 }), { at: [0, ${y}, 0], fixed: true }); await solve(); }`;
  try {
    const open = () => h.launched.browser.contexts().length;
    for (let i = 0; i < 7; i++) { const r = await h.session(`s${i}`).run(cube(0.5 + i / 10)); assert.ok(r.facts, r.digest); assert.ok(open() <= 3, `${open()} pages after ${i + 1} scenes`); }
    assert.ok(!h.session('s0').current?.page);   // never printed: a page holds the whole browser
    const at = (await (await h.session('s0').ensurePage()).call('check')).facts.objects.find(o => o.id === 'cube')!.centre; assert.ok(Math.abs(at[1] - 0.5) < 1e-6, String(at)); assert.ok(open() <= 3);
    // A program that does not run leaves no page behind, run or gone back to; a weak model's fail often, and each of theirs stayed open.
    const f = h.session('fails'); for (let i = 0; i < 5; i++) { const r = await f.run(broken); assert.equal(r.facts, null); } await f.revert(2); h.livePages = 99; for (let i = 0; i < 3; i++) await f.run(broken); assert.ok(open() <= 3, `${open()} pages after programs that failed`); h.livePages = 3;
    // A page that is answering, or was handed out a moment ago, is not taken away.
    const p = await h.session('s0').ensurePage(); let on = true; const work = (async () => { let n = 0; while (on) { await p.call('check'); n++; } return n; })();
    for (const id of ['s1', 's2', 's3', 's4']) await h.session(id).ensurePage(); on = false; assert.ok(h.session('s0').current?.page === p); assert.ok(await work > 0);
    // Nor is the page of a scene that has work under way, however long it lies idle in the middle of it.
    await h.session('s1').hold(async () => { const mine = await h.session('s1').ensurePage(); for (const id of ['s2', 's3', 's4', 's5']) await h.session(id).ensurePage(); assert.ok(h.session('s1').current?.page === mine); assert.ok((await mine.call('check')).facts); });
    // Two calls at once on a scene that was let go share the page the first of them opens.
    for (const id of ['s2', 's3', 's4']) await h.session(id).ensurePage(); assert.ok(!h.session('s0').current?.page); const two = await Promise.all([0, 1].map(async () => { const q = await h.session('s0').ensurePage(); return { q, r: await q.call('check') }; }));
    assert.ok(two[0].q === two[1].q); assert.ok(two.every(x => x.r.facts)); assert.ok(open() <= 3);
    // Opened again it gets three times as long as a new program: it is known to end, and the machine may be busier than it was.
    await h.session('s0').rest(); h.loadMs = 1; assert.match((await h.session('late').run(cube(3))).load.error!, /timed out after 0\.001 s/); await assert.rejects(h.session('s0').ensurePage(), /timed out after 0\.003 s.*It ran before/); h.loadMs = 20_000; assert.ok((await (await h.session('s0').ensurePage()).call('check')).facts);
    h.restingMs = 60_000; const held = await h.session('s4').ensurePage(); for (const id of ['s5', 's6', 's0', 's1']) await h.session(id).ensurePage(); assert.ok((await held.call('check')).facts); assert.ok(open() > 3);
  } finally { await h.stop(); rmSync(h.workDir, { recursive: true, force: true }); }
});

test('a scene is found where it was left: an export by another program gives the version a run kept, not the newest', async () => {
  const work2 = mkdtempSync(path.join(os.tmpdir(), 'armature-test-')), first = await Harness.start({ workDir: work2 }); let second: Harness | null = null;
  try {
    const s = first.session('left'); await s.run(prog('#ff0000')); await s.run(prog('#00ff00')); assert.equal(s.standing(), 2); await s.revert(1); await first.stop();
    second = await Harness.start({ workDir: work2 }); const again = second.session('left'); assert.equal(again.current, null); assert.equal(again.standing(), 1);
    assert.equal((await exportRevision(again, { formats: ['glb'], allowFailing: true })).revision, 1);
    // What is made from there on is where it stands next; and a record that is not sound, or names a version that is not there, counts for nothing.
    await again.run(prog('#0000ff')); assert.equal(again.standing(), 3); await again.close(); const file = path.join(again.dir, 'standing.json');
    for (const bad of ['{', '{"revision":9}', '{"revision":"1"}']) { writeFileSync(file, bad); assert.equal(again.standing(), 3); }
    // A scene the app left before this was written down says it in the app's own record.
    rmSync(file); writeFileSync(path.join(again.dir, 'app.json'), JSON.stringify({ current: 2 })); assert.equal(again.standing(), 2);
  } finally { await first.stop().catch(() => {}); await second?.stop(); rmSync(work2, { recursive: true, force: true }); }
});
