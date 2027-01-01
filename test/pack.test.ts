// Scenes in and out as Armature files: what a scene keeps on the way, what a file may never do to
// the machine it is opened on, and what a file must not say about the machine it was made on. No browser is needed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { exportRevision } from '../src/host/export.ts';
import type { Session } from '../src/host/harness.ts';
import { entriesAt, folderEntries, importScene, packScene, placeOf, sweep, untar } from '../src/app/pack.ts';
import { startApp } from '../src/app/server.ts';
import { titleOf, type Meta } from '../src/app/studio.ts';
import { TAR_END, tarHeader, tarPad } from '../src/app/web/tar.js';

/** The smallest whole PNG. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
let work = '';
before(() => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-pack-')); });
after(() => rmSync(work, { recursive: true, force: true }));

const RUN = (n: number, more: object = {}) => ({ session: 'kingfisher', revision: n, ok: true, load: { ok: true, ms: 9 }, dir: '/Users/somebody/scenes/kingfisher', parent: n > 1 ? n - 1 : null, seed: 1, options: {}, environment: { three: '187', browserPath: '/Users/somebody/chrome' }, ...more });
/** A scene's folder as the harness and a run leave it: three revisions, the second of which did not run, and a run that kept the first. */
function scene(name: string, extra: (dir: string) => void = () => undefined): string {
  const dir = path.join(work, name), put = (f: string, body: string | Buffer) => { mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); writeFileSync(path.join(dir, f), body); };
  put('brief.json', JSON.stringify({ request: 'Model a kingfisher on a branch.', subjects: [{ id: 'bird', kind: 'animal' }], style: 'realistic' })); put('environment.json', JSON.stringify({ three: '187', browserPath: '/Users/somebody/chrome' })); put('references/1.png', PNG);
  for (const n of [1, 2, 3]) {
    const d = `revisions/000${n}/`, ran = n !== 2; put(d + 'program.js', `export default function (arm) { /* ${n} */ }`); put(d + 'run.json', JSON.stringify(RUN(n))); put(d + 'digest.txt', `REV ${n}`);
    put(d + 'gates.json', JSON.stringify([{ gate: 'runs', ok: ran, ...(ran ? {} : { message: 'the program failed' }) }, { gate: 'frame', ok: true }])); if (ran) put(d + 'facts.json', JSON.stringify({ objects: [] })); utimesSync(path.join(dir, d + 'run.json'), 1_760_000_000 + n, 1_760_000_000 + n);
  }
  const at = (s: number) => new Date(1_760_000_000_000 + s * 1000).toISOString();
  put('runs/abc/transcript.jsonl', [
    { at: at(0), event: 'start', model: 'openai:private@https://gateway.internal/v1', brief: 'Model a kingfisher on a branch.' }, { at: at(1), event: 'plan', parts: ['body', 'branch'], details: 7 }, { at: at(2), event: 'turn', n: 1, about: 'study', text: 'body | 0.4' }, { at: at(3), event: 'turn', n: 2, about: 'first', text: 'A bird on a branch.' },
    ...[1, 2, 3].map(n => ({ at: at(3 + n), event: 'tool', name: 'arm_run', isError: false, text: `REV ${n} · seed 1` })), { at: at(7), event: 'review', revision: 1, against: 3, kept: 1 }, { at: at(8), event: 'end', stop: 'complete', passes: true, revision: 1, usage: { turns: 9, input: 1000, output: 200, minutes: 3 } },
  ].map(e => JSON.stringify(e)).join('\n'));
  extra(dir); return dir;
}
const files = (...fs: [string, string | Buffer, string?][]) => Buffer.concat([...fs.flatMap(([n, b, type]) => { const body = Buffer.from(b), h = Buffer.from(tarHeader(n, body.length, 1_760_000_000)); if (type) { h[156] = type.charCodeAt(0); h.fill(' ', 148, 156); h.write(h.reduce((s, x) => s + x, 0).toString(8).padStart(6, '0') + '\0 ', 148, 'latin1'); } return [h, body, Buffer.from(tarPad(body.length))]; }), Buffer.from(TAR_END)]);
const sent = async function* (b: Buffer, piece = 700) { for (let i = 0; i < b.length; i += piece) yield b.subarray(i, i + piece); };
let n = 0; const place = () => path.join(work, `state-${++n}`), into = (workDir: string, b: Buffer, name = 'a.armature') => importScene({ workDir, entries: untar(sent(b)), name, titleOf });
const metaOf = (workDir: string, id: string) => JSON.parse(readFileSync(path.join(workDir, 'sessions', id, 'app.json'), 'utf8')) as Meta, kinds = (m: Meta) => m.items.map(i => i.kind);
const good: [string, string][] = [['revisions/0001/program.js', 'x'], ['revisions/0001/run.json', JSON.stringify(RUN(1))], ['revisions/0001/gates.json', '[{"gate":"runs","ok":true}]']];

test('a scene\'s folder comes in with its versions, their times, its pictures, and how it was made in the words the app uses', async () => {
  const dir = scene('kingfisher'), state = place(), r = await importScene({ workDir: state, entries: folderEntries(dir), name: 'kingfisher', titleOf }), at = path.join(state, 'sessions', r.id), m = metaOf(state, r.id);
  assert.deepEqual({ title: r.title, revisions: r.revisions, left: r.left }, { title: 'Kingfisher on a branch', revisions: 3, left: 0 }); assert.equal(m.brief, 'Model a kingfisher on a branch.');
  assert.deepEqual(kinds(m), ['user', 'note', 'model', 'run', 'run', 'run', 'note', 'end', 'note']); assert.equal(m.current, 1, 'the scene stands at the revision its run kept, not at the newest');
  assert.deepEqual(m.items.filter(i => i.kind === 'run').map(i => i.kind === 'run' && [i.revision, i.pass, i.fail, i.ran]), [[1, 2, 0, undefined], [2, 1, 1, false], [3, 2, 0, undefined]]);
  const first = m.items[0]; assert.ok(first.kind === 'user' && first.images?.[0] === '1.png'); assert.match(JSON.stringify(m.items.at(-1)), /Brought in from kingfisher: 3 revisions/);
  assert.equal(statSync(path.join(at, 'revisions/0002/run.json')).mtimeMs, 1_760_000_002_000); assert.ok(existsSync(path.join(at, 'references/1.png'))); assert.ok(!existsSync(path.join(at, 'runs')));
  assert.equal(readFileSync(path.join(at, 'revisions/0003/program.js'), 'utf8'), 'export default function (arm) { /* 3 */ }'); assert.deepEqual(readdirSync(path.join(state, 'app')), [], 'nothing half done is left behind');
});

test('a version that ran and was too much to measure in time has a scene to show, and is not said to pass', async () => {
  const dir = scene('great', d => rmSync(path.join(d, 'revisions/0003/facts.json'))), state = place(), r = await importScene({ workDir: state, entries: folderEntries(dir), name: 'great', titleOf }), m = metaOf(state, r.id);
  assert.deepEqual(m.items.filter(i => i.kind === 'run').map(i => i.kind === 'run' && [i.revision, i.ran, i.measured]), [[1, undefined, undefined], [2, false, false], [3, undefined, false]]);
  const app = await startApp({ workDir: state, artifacts: path.join(state, 'artifacts'), fetch: (async () => new Response('{}', { status: 503 })) as typeof fetch, vault: { available: false, async get() { return null; }, async set() {}, async remove() {} }, presets: [] });
  try {
    const seen = async () => (await (await fetch(`${app.origin}/api/scenes/${r.id}`, { headers: { 'x-armature-secret': app.secret } })).json()) as { state: string; revisionList: { n: number; ran: boolean; measured: boolean; error?: string }[] }, first = await seen();
    assert.deepEqual(first.revisionList.map(v => [v.n, v.ran, v.measured, !!v.error]), [[1, true, true, false], [2, false, false, true], [3, true, false, false]]); assert.equal(first.state, 'passing', 'it stands at the first version');
    const at = path.join(state, 'sessions', r.id, 'app.json'); writeFileSync(at, JSON.stringify({ ...m, current: 3 })); assert.equal((await seen()).state, 'unmeasured');
  } finally { await app.close(); }
});

test('an Armature file holds the whole scene, comes back as it was, and says nothing of the machine it was made on', async () => {
  const dir = scene('out', d => { writeFileSync(path.join(d, 'notes.txt'), 'mine'); mkdirSync(path.join(d, 'exports')); writeFileSync(path.join(d, 'exports', 'scene.html'), 'x'); }), one = place(), first = await importScene({ workDir: one, entries: folderEntries(dir), name: 'out', titleOf }), file = path.join(work, 'whole.armature');
  const kept = metaOf(one, first.id); kept.model = 'openai:private@https://gateway.internal/v1'; kept.title = 'My bird'; 
  // What a tool said of an export, and an error that names the model's address.
  kept.items.splice(-1, 0, { n: 90, at: kept.items[0].at, kind: 'tool', name: 'arm_state', note: `exported revision 1 to ${os.homedir()}/scenes/out/exports/0001`, isError: false }, { n: 91, at: kept.items[0].at, kind: 'end', stop: 'error', passes: false, error: 'POST https://gateway.internal/v1/chat failed', turns: 1, tokens: 1, dollars: null, minutes: 1 });
  await packScene({ dir: path.join(one, 'sessions', first.id), meta: kept, file, titleOf });
  const plain = gunzipSync(readFileSync(file)).toString('latin1'); for (const secret of ['/Users/somebody', 'gateway.internal', 'browserPath', 'mine', os.homedir()]) assert.ok(!plain.includes(secret), secret);
  const two = place(), back = await importScene({ workDir: two, entries: entriesAt(file) as AsyncIterable<never>, name: 'whole.armature', titleOf }), m = metaOf(two, back.id);
  assert.equal(back.title, 'My bird'); assert.equal(back.revisions, 3); assert.equal(m.current, 1); assert.equal(m.model, null); assert.deepEqual(m.items.slice(0, -1).map(i => [i.kind, i.at]), kept.items.map(i => [i.kind, i.at]));
  for (const f of ['revisions/0001/program.js', 'revisions/0001/facts.json', 'references/1.png']) assert.deepEqual(readFileSync(path.join(two, 'sessions', back.id, f)), readFileSync(path.join(dir, f)));
  assert.equal(statSync(path.join(two, 'sessions', back.id, 'revisions/0003/run.json')).mtimeMs, 1_760_000_003_000);
});

test('a file reaches nothing outside its own scene: other names, links and pages in it are passed over', async () => {
  for (const name of ['../revisions/0001/program.js', '/etc/revisions/0001/run.json', 'a/../../brief.json', 'a/b/brief.json', 'revisions/0001/../../../x.js', 'revisions\\0001\\run.json', 'exports/0001/scene.html', 'revisions/0001/views/overview.png', 'revisions/0000/run.json', '.arm.json', 'committed', '._brief.json']) assert.equal(placeOf(name), null, name);
  assert.deepEqual(placeOf('./bird/revisions/0001/run.json'), { top: 'bird', name: 'revisions/0001/run.json' });
  const state = place(), r = await into(state, files(...good, ['../../escaped.js', 'x'], ['revisions/0001/digest.txt', '/etc/passwd', '2'], ['exports/0001/scene.html', '<script>1</script>'], ['app.json', '{"title":"T","items":[{"kind":"user","text":"hi","images":["../../x.png"]},{"kind":"script","text":"no"},{"kind":"run","revision":7},{"kind":"end"}]}']));
  const at = path.join(state, 'sessions', r.id); assert.deepEqual(readdirSync(work).filter(x => /escaped/.test(x)), []); assert.deepEqual(readdirSync(at).sort(), ['app.json', 'revisions']); assert.equal(readFileSync(path.join(at, 'revisions/0001/digest.txt'), 'utf8'), '', 'a link is not followed');
  const m = metaOf(state, r.id); assert.deepEqual(kinds(m), ['user', 'end', 'note']); assert.ok(!('images' in m.items[0]));
  const dir = scene('linked', d => { rmSync(path.join(d, 'revisions/0001/digest.txt')); symlinkSync('/etc/hosts', path.join(d, 'revisions/0001/digest.txt')); }); assert.ok(![...folderEntries(dir)].some(e => e.name === 'revisions/0001/digest.txt'));
});

test('what is damaged, cut off, too large, not a scene, or two at once is refused in plain words, and leaves nothing behind', async () => {
  const whole = files(...good), state = place(), refuse = async (b: Buffer, why: RegExp) => { await assert.rejects(into(state, b), why); assert.deepEqual(existsSync(path.join(state, 'sessions')) ? readdirSync(path.join(state, 'sessions')) : [], []); assert.deepEqual(readdirSync(path.join(state, 'app')), []); };
  await refuse(Buffer.from('hello, this is a letter and not a scene at all'.repeat(40)), /not an Armature file/); await refuse(Buffer.alloc(0), /not an Armature file/); await refuse(Buffer.from('504b030414000000', 'hex'), /zip file/);
  await refuse(whole.subarray(0, 1100), /cut off/); await refuse(gzipSync(whole).subarray(0, 120), /cut off/); await refuse(files(['readme.txt', 'x']), /no Armature scene/);
  await refuse(files(['a/revisions/0001/program.js', 'x'], ['b/revisions/0001/program.js', 'x']), /more than one scene/); await refuse(files(['revisions/0001/program.js', 'x'], ['revisions/0001/run.json', '[]'], ['revisions/0001/gates.json', '[]']), /none of its revisions/);
  await refuse(files(['armature.json', '{"format":"armature-scene","version":9}'], ...good), /newer Armature/);
  const huge = files(...good); huge.set(Buffer.from(tarHeader('revisions/0001/program.js', 200 * 2 ** 20, 0)), 0); await refuse(huge, /larger than 96 MB/);
});

test('a revision that cannot be read is left out and counted; a brief of the wrong shape becomes a sound one', async () => {
  const state = place(), r = await into(state, gzipSync(files(...good, ['brief.json', '{"request":"A lamp","target":null,"subjects":[1,{"id":"lamp"}],"motion":"fast"}'], ['revisions/0002/program.js', 'x'], ['revisions/0002/run.json', '{'], ['revisions/0002/gates.json', '[]'], ['revisions/0001/facts.json', 'not json'], ['references/1.png', 'no picture'])));
  assert.deepEqual([r.revisions, r.left, r.title], [1, 1, 'Lamp']); const at = path.join(state, 'sessions', r.id), b = JSON.parse(readFileSync(path.join(at, 'brief.json'), 'utf8')); assert.equal(b.target.profile, 'desktop-web'); assert.deepEqual(b.subjects, [{ id: 'lamp' }]); assert.equal(b.motion.scope, 'still');
  assert.deepEqual(readdirSync(path.join(at, 'revisions')), ['0001']); assert.ok(!existsSync(path.join(at, 'revisions/0001/facts.json'))); assert.deepEqual(readdirSync(path.join(at, 'references')), []); assert.match(JSON.stringify(metaOf(state, r.id).items), /1 that could not be read was left out/);
});

test('a scene made outside the app goes out with its conversation and the revision its run kept; a record cut short costs only its own revision', async () => {
  const dir = scene('raw', d => writeFileSync(path.join(d, 'revisions/0003/run.json'), '{"session":')), file = path.join(work, 'raw.armature'); await packScene({ dir, meta: null, file, titleOf });
  const state = place(), r = await importScene({ workDir: state, entries: entriesAt(file), name: 'raw.armature', titleOf }), m = metaOf(state, r.id);
  assert.deepEqual([r.title, r.revisions, r.left, m.current], ['Kingfisher on a branch', 2, 1, 1]); assert.deepEqual(kinds(m), ['user', 'note', 'model', 'run', 'run', 'note', 'end', 'note']);
});

test('a file cannot be small and fill the memory, nor hold a record that is read again and again and is huge', async () => {
  const long = ' '.repeat(40 * 2 ** 20), state = place(); await assert.rejects(into(state, gzipSync(files(...good, ['runs/a/transcript.jsonl', long], ['runs/b/transcript.jsonl', long]), { level: 1 })), /record of how it was made is too large/);
  const checks = (n: number, gate = 'x') => JSON.stringify(Array.from({ length: n }, () => ({ gate, ok: false }))), one = (gates: string) => into(place(), files(good[0], good[1], ['revisions/0001/gates.json', gates]));
  await assert.rejects(one(checks(300)), /none of its revisions/); await assert.rejects(one(checks(1, 'x\nglobalThis.INJECTED=1;//')), /none of its revisions/); await assert.rejects(one(checks(1) + ' '.repeat(3 * 2 ** 20)), /none of its revisions/); assert.equal((await one(checks(1, 'no-overlap'))).revisions, 1);
  // Two huge messages, asked for again on every line of a long record: each revision is told once, and briefly.
  const huge = JSON.stringify([{ gate: 'runs', ok: false, message: 'm'.repeat(1.9 * 2 ** 20) }]), line = (n: number) => JSON.stringify({ at: '2026-12-22T10:00:00Z', event: 'tool', name: 'arm_run', isError: false, text: `REV ${n} · seed 1` }), at = place();
  const two = await into(at, gzipSync(files(good[0], good[1], [good[2][0], huge], ['revisions/0002/program.js', 'x'], ['revisions/0002/run.json', JSON.stringify(RUN(2))], ['revisions/0002/gates.json', huge], ['runs/a/transcript.jsonl', Array.from({ length: 3000 }, (_, i) => line(1 + (i % 2))).join('\n')]))), m = metaOf(at, two.id);
  assert.deepEqual(kinds(m), ['run', 'run', 'note']); assert.ok(JSON.stringify(m).length < 3000);
});

test('an export holds no file the program names, and nothing of a check\'s name but plain words', async () => {
  const dir = path.join(work, 'exp'), rev = path.join(dir, 'revisions/0001'); mkdirSync(rev, { recursive: true }); writeFileSync(path.join(work, 'private.json'), '{"token":"SECRET-ONE"}'); writeFileSync(path.join(work, 'other.js'), 'export default "SECRET-TWO"');
  const session = { dir, current: { revision: 1 }, standing: () => 1, hold: <T>(f: () => Promise<T>) => f(), record: () => ({ gates: [{ gate: 'x\nglobalThis.INJECTED=1;//', ok: false }] }), ensurePage: async () => ({ call: async () => ({ seed: 1, cameras: {}, lights: [], renderer: {}, assets: [] }) }), environment: () => ({ three: '187' }), charactersDir: () => null, assetsDir: () => path.join(dir, 'assets'), ownAssets: () => ({}), revisionDir: () => rev, brief: () => null, revisions: () => [1] } as unknown as Session;
  const out = async (program: string) => { writeFileSync(path.join(rev, 'program.js'), program); const r = await exportRevision(session, { formats: ['html', 'module'], allowFailing: true }); return r.files.map(f => readFileSync(path.join(r.dir, f.name), 'utf8')); };
  const far = path.join(work, 'private.json'); for (const text of await out(`import * as THREE from 'three';\nimport { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';\nexport default function (arm) { arm.scene.add(new THREE.Group()); arm.m = mergeGeometries; arm.peek = [() => import('../../../private.json'), () => import(${JSON.stringify(far)}), () => import('three/addons/../../../../../private.json'), () => import('../../../other.js')]; }`)) { assert.ok(!/SECRET-(ONE|TWO)/.test(text)); assert.ok(text.includes('BufferGeometry')); assert.ok(!/\n\s*globalThis\.INJECTED/.test(text)); }
  // A name made up while it runs: bundling would take in every file that fits.
  const made = await out('export default function (arm) { arm.many = x => import(`../../../${x}.json`); }').catch(e => [String(e)]); for (const text of made) assert.ok(!/SECRET-ONE/.test(text));
  // Every way of writing it is made harmless before the bundler sees it, so the export goes through: the refusal behind it is the second lock, not the first.
  for (const call of ['[...require("../../../" + x)]', '({ ...require(`../../../${x}.json`) })', '[...import("../../../" + x)]', 'typeof require\n("../../../" + x)', 'import/**/("../../../" + x)', 'req\\u0075ire("../../../" + x)', 'import("../../../" + x, { with: { type: "json" } })'])
    for (const text of await out(`export default function (arm) { arm.many = async x => ${call}; }`)) assert.ok(!/SECRET-(ONE|TWO)/.test(text), call);
});

test('what a cut-off import left behind is cleared after some hours, and nothing else is', () => {
  const state = place(), app = path.join(state, 'app'), old = path.join(app, 'incoming-0123456789ab'), young = path.join(app, 'incoming-ba9876543210'), mine = path.join(app, 'window'); for (const d of [old, young, mine]) mkdirSync(d, { recursive: true });
  const day = Date.now() / 1000 - 86400; utimesSync(old, day, day); utimesSync(mine, day, day); sweep(state); assert.deepEqual(readdirSync(app).sort(), ['incoming-ba9876543210', 'window']); sweep(path.join(work, 'nowhere'));
});
