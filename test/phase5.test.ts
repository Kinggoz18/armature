// The scene description, exports that run without the harness, the critic protocol, the
// driver on scripted stand-in models, the doctor, and the HTTP facade.
// No test calls a real model: each stand-in answers through the client's fetch option.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { GATES } from '../src/host/harness.ts';
import { mkdtempSync, rmSync, readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';
import { compileDescription, Description, descriptionJsonSchema, MATERIALS, LOOKS } from '../src/shared/description.ts';
import { createHost, createTools, callTool, toolSchemas, type Host, type Tool } from '../src/host/tools.ts';
import { makeClient, parseModel, isLocal, firstJson, type Message } from '../src/host/models.ts';
import { drive, topicsFor, fitContext } from '../src/host/driver.ts';
import { doctor, squares } from '../src/host/doctor.ts';
import { startFacade } from '../src/host/http.ts';
import { mat } from '../src/page/sdk.ts';

let host: Host, tools: Tool[], work: string;
before(() => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-p5-')); host = createHost({ workDir: work }); tools = createTools(host); });
after(async () => { await host.stop(); rmSync(work, { recursive: true, force: true }); });
const call = async (name: string, args: Record<string, unknown>) => { const r = await callTool(tools, name, args); return { ...r, text: r.content.filter(c => c.type === 'text').map(c => (c as { text: string }).text).join('\n'), images: r.content.filter(c => c.type === 'image').length }; };

const DESK = {
  parts: [
    { id: 'floor', shape: 'box', size: [4, 0.1, 4], material: 'concrete', at: [0, -0.05, 0], fixed: true },
    { id: 'desk-top', shape: 'box', size: [1.4, 0.04, 0.7], material: 'oak', at: [0, 0.74, 0] },
    ...[1, 2, 3, 4].map(i => ({ id: `desk-leg-${i}`, shape: 'box', size: [0.05, 0.72, 0.05], material: 'steel' })),
    { id: 'mug', shape: 'cylinder', size: [0.04, 0.1], material: 'ceramic', at: [0.3, 0.9, 0.1] },
    { id: 'ball', shape: 'sphere', size: [0.06], color: '#cc3333', at: [-0.3, 0.9, 0] },
  ],
  attach: [['1', '-x-z'], ['2', '+x-z'], ['3', '-x+z'], ['4', '+x+z']].map(([i, c]) => ({ child: `desk-leg-${i}`, anchor: 'top', to: 'desk-top', at: `bottom-corner:${c}`, inset: 0.03 })),
  groups: [{ id: 'desk', parts: ['desk-top', 'desk-leg-1', 'desk-leg-2', 'desk-leg-3', 'desk-leg-4'] }],
  relations: [{ type: 'on', a: 'desk', b: 'floor' }, { type: 'on', a: 'mug', b: 'desk-top' }, { type: 'on', a: 'ball', b: 'desk-top' }, { type: 'leftOf', a: 'ball', b: 'mug', frame: 'camera:hero', gap: 0.2 }],
  shots: [{ id: 'hero', subject: 'desk', framing: 'three-quarter', fill: 0.6 }],
  light: { rig: 'key-fill-rim', mood: 'warm' },
  motions: [{ id: 'spin', object: 'ball', channel: 'rotY', from: 0, to: 360, seconds: 2, loop: 'repeat', ease: 'linear' }],
  claims: [{ type: 'present', id: 'mug' }, { type: 'count', prefix: 'desk', n: 1 }, { type: 'visible', id: 'ball', shot: 'hero', minFrame: 0.0005 }],
};

test('a scene description compiles to a program that passes every gate; mistakes are named', async () => {
  const r = await call('arm_run', { session: 'desc', description: DESK });
  assert.match(r.text, new RegExp(`GATES 0 fail · ${GATES.length} pass`), r.text.slice(0, 900));
  assert.match(r.text, /MET   leftOf\(ball, mug, frame camera:hero, gap 0\.2\)/);
  assert.match(r.text, /MOTION spin \(animate, 2\.00 s, repeat\)/);
  // The description's names for materials and looks are the SDK's own.
  assert.deepEqual([...MATERIALS], mat.presets());
  assert.equal(LOOKS.length, 6);
  const bad = (d: unknown, re: RegExp) => assert.throws(() => compileDescription(d), re);
  bad({ parts: [{ id: 'a', shape: 'box', size: [1, 1] }] }, /part "a": a box takes size \[width, height, depth\], got 2 numbers/);
  bad({ parts: [{ id: 'a', shape: 'sphere', size: [1] }], relations: [{ type: 'on', a: 'a', b: 'table' }] }, /nothing is named "table"/);
  bad({ parts: [{ id: 'a', shape: 'sphere', size: [1] }, { id: 'b', shape: 'sphere', size: [1] }], relations: [{ type: 'leftOf', a: 'a', b: 'b' }] }, /directions always name their frame/);
  bad({ parts: [{ id: 'A b', shape: 'sphere', size: [1] }] }, /parts\.0\.id/);
  bad({ parts: [{ id: 'a', shape: 'sphere', size: [1] }], extra: true }, /Unrecognized key/);
  // Strings are emitted as JSON literals: a hostile reason cannot become code.
  const code = compileDescription({ parts: [{ id: 'a', shape: 'sphere', size: [1] }], allow: [{ type: 'floating', a: 'a', reason: '"); globalThis.x = 1; ("' }] });
  assert.match(code, /arm\.allow\.floating\("a", "\\"\); globalThis\.x = 1; \(\\""\);/);
  assert.equal((await call('arm_run', { session: 'desc', code: 'x', description: {} })).isError, true);
  assert.ok(Description.safeParse(DESK).success);
  assert.equal((descriptionJsonSchema() as { type: string }).type, 'object');
});

test('exports run without the harness: the HTML opens offline at the solved camera, and renderAt moves what moves', async () => {
  const failing = await call('arm_run', { session: 'exp', code: `import * as THREE from 'three';\nexport default function (arm) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()); m.name = 'box'; m.position.y = 3; arm.scene.add(m); }` });
  assert.match(failing.text, /FAIL supported/);
  assert.match((await call('arm_state', { action: 'export', session: 'exp' })).text, /revision 1 fails .*supported, so it is not exported/);
  assert.match((await call('arm_state', { action: 'commit', session: 'exp' })).text, /only a revision that passes every gate can be committed/);
  await call('arm_run', { session: 'exp', description: DESK });
  const ex = await call('arm_state', { action: 'export', session: 'exp' });
  assert.match(ex.text, /exported revision 2 to .*\n scene\.mjs\s+\d+ kB\n scene\.html\s+\d+ kB\n scene\.glb\s+\d+ kB/, ex.text);
  assert.match(ex.text, /scene\.glb: 1 animated object sampled at 30 frames a second over 2\.0 s/);
  const dir = /exported revision 2 to (.+)/.exec(ex.text)![1];
  const glb = readFileSync(path.join(dir, 'scene.glb'));
  assert.equal(glb.subarray(0, 4).toString('ascii'), 'glTF');
  const h = await host.harness(), s = h.session('exp'), frozen = await (await s.ensurePage()).call('frozen');
  // A plain browser: no harness, no local server, no network.
  const b = await chromium.launch({ headless: true, executablePath: h.launched.choice.executablePath, channel: h.launched.choice.channel });
  try {
    const ctx = await b.newContext({ viewport: { width: 256, height: 256 }, deviceScaleFactor: 1, offline: true }), page = await ctx.newPage();
    const errors: string[] = []; page.on('pageerror', e => errors.push(String(e)));
    await page.goto('file://' + path.join(dir, 'scene.html'));
    await page.waitForFunction(() => (window as unknown as { armatureReady?: boolean; armatureError?: string }).armatureReady || (window as unknown as { armatureError?: string }).armatureError, null, { timeout: 30000 });
    const got = await page.evaluate(() => {
      const w = window as unknown as { armatureError?: string; armature: { cameras: string[]; duration: number; renderAt(t: number): void; scene: { getObjectByName(n: string): { rotation: { y: number }; position: { x: number; y: number; z: number } } }; renderer: { toneMappingExposure: number; domElement: HTMLCanvasElement } } };
      if (w.armatureError) return { error: w.armatureError };
      if ('__armature' in window) return { error: 'the export carries the harness runtime' };
      const a = w.armature, ball = a.scene.getObjectByName('ball');
      a.renderAt(0); const y0 = ball.rotation.y; a.renderAt(0.5); const y1 = ball.rotation.y;
      const cam = (a as unknown as { scene: unknown }) && (a.renderer as unknown as object);
      return { cameras: a.cameras, duration: a.duration, y0, y1, exposure: a.renderer.toneMappingExposure, mug: a.scene.getObjectByName('mug').position, ok: !!cam };
    });
    assert.deepEqual(errors, []); assert.equal((got as { error?: string }).error, undefined);
    const g = got as { cameras: string[]; duration: number; y0: number; y1: number; exposure: number; mug: { x: number; y: number; z: number } };
    assert.deepEqual(g.cameras, ['hero']); assert.equal(g.duration, 2);
    assert.ok(Math.abs(g.y1 - g.y0 - Math.PI / 2) < 1e-6, `the ball turns a quarter in 0.5 s: ${g.y0} -> ${g.y1}`);
    // The export replays what the harness solved: the same exposure, and the mug where the solver left it.
    assert.ok(Math.abs(g.exposure - frozen.renderer.exposure) < 1e-9);
    const facts = s.facts(2)!.objects.find(o => o.id === 'mug')!;
    assert.ok(Math.abs(g.mug.x - facts.centre[0]) < 1e-3 && Math.abs(g.mug.y - facts.centre[1]) < 1e-3, JSON.stringify([g.mug, facts.centre]));
    // The picture is not empty: the desk covers part of the frame.
    const shot = await page.screenshot(); assert.ok(shot.length > 3000);
    // A delivered scene keeps its camera where it was solved; the app's own view (scene.html#explore) lets the
    // viewer turn and zoom it (the app said "drag to look around" and nothing moved, 2026-12-20).
    const dragged = async (hash: string) => {
      await page.goto('about:blank'); await page.goto('file://' + path.join(dir, 'scene.html') + hash);
      await page.waitForFunction(() => (window as unknown as { armatureReady?: boolean }).armatureReady === true, null, { timeout: 30000 });
      // A page at rest develops its picture for a while: it is looked at when two looks show the same.
      const still = async () => { await page.evaluate(() => { (window as unknown as { armature: { renderAt(t: number): void } }).armature.renderAt(0); }); let was = await page.screenshot(); for (let i = 0; i < 40; i++) { await page.waitForTimeout(300); const now = await page.screenshot(); if (now.equals(was)) break; was = now; } return was; };
      const before = await still();
      await page.mouse.move(128, 128); await page.mouse.down(); await page.mouse.move(190, 110, { steps: 6 }); await page.mouse.up(); await page.mouse.wheel(0, -300);
      await page.waitForTimeout(200); await still();
      return { turned: !before.equals(await still()), before };
    };
    const kept = await dragged(''), free = await dragged('#explore'); assert.equal(kept.turned, false, 'a delivered scene does not turn'); assert.equal(free.turned, true, 'the app\'s view turns');
    // And it begins as the scene was solved: it had begun tilted to the world's middle, with the head of a standing man out of the picture (2026-12-23).
    assert.ok(free.before.equals(kept.before), 'the app\'s view begins with the picture that was judged');
    // The ES module mounts in a page of its own. Browsers load modules over HTTP, not from file://,
    // so a small static server stands in for whatever site embeds it.
    const site = http.createServer((req, res) => {
      if (req.url === '/scene.mjs') { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(readFileSync(path.join(dir, 'scene.mjs'))); }
      else { res.writeHead(200, { 'content-type': 'text/html' }); res.end(`<div id="s" style="width:200px;height:200px"></div><script type="module">import { mount, info } from './scene.mjs'; mount(document.getElementById('s')).then(s => { window.done = { cameras: s.cameras, revision: info.revision, gates: info.gates }; }, e => { window.done = { error: String(e) }; });</script>`); }
    });
    await new Promise<void>(r => site.listen(0, '127.0.0.1', r));
    try {
      const origin = `http://127.0.0.1:${(site.address() as { port: number }).port}`, ctx2 = await b.newContext({ viewport: { width: 256, height: 256 } });
      await ctx2.route('**/*', route => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
      const page2 = await ctx2.newPage();
      await page2.goto(origin + '/');
      await page2.waitForFunction(() => (window as unknown as { done?: unknown }).done, null, { timeout: 30000 });
      assert.deepEqual(await page2.evaluate(() => (window as unknown as { done: unknown }).done), { cameras: ['hero'], revision: 2, gates: 'all pass' });
    } finally { site.close(); }
  } finally { await b.close(); }
  assert.match((await call('arm_state', { action: 'commit', session: 'exp' })).text, /revision 2 is committed/);
  assert.match((await call('arm_state', { action: 'status', session: 'exp' })).text, /current 2 · committed 2/);
});

const QUESTIONS = [
  { id: 'reads-desk', text: 'Does the main object read as a desk with four legs?', expect: 'yes', view: 'form', about: 'desk' },
  { id: 'detached', text: 'Is any leg visibly detached from the desk top?', expect: 'no', view: 'marks', about: 'desk' },
  { id: 'mug', text: 'Is there a mug standing on the desk?', expect: 'yes', view: 'overview', about: 'mug' },
];

test('the critic: questions before building, packets without the answers, unclear earns one closer view, three rounds, regression, referee in both orders', async () => {
  const S = 'critic';
  assert.match((await call('arm_judge', { session: S, kind: 'examine' })).text, /no acceptance questions yet/);
  assert.match((await call('arm_judge', { session: S, questions: QUESTIONS.map(q => ({ ...q, expect: 'yes' })), brief: 'a desk' })).text, /mix the polarity/);
  assert.match((await call('arm_judge', { session: S, questions: [{ ...QUESTIONS[0], text: 'Describe the desk' }], brief: 'a desk' })).text, /ending in a question mark/);
  assert.match((await call('arm_judge', { session: S, questions: QUESTIONS })).text, /there is no production brief/);
  const set = await call('arm_judge', { session: S, questions: QUESTIONS, brief: 'a wooden desk with a mug and a red ball on it', entities: [{ id: 'desk', names: ['desk', 'table'] }, { id: 'mug', names: ['mug', 'cup'] }] });
  assert.match(set.text, /3 acceptance questions set; their expected answers stay with the harness/);
  assert.doesNotMatch(set.text, /after building began/);
  await call('arm_run', { session: S, description: DESK });
  const p = await call('arm_judge', { session: S, kind: 'examine', mode: 'packet' });
  assert.match(p.text, /fresh sub-agent/); assert.equal(p.images, 3);
  const packetOf = (r: { content: { type: string; text?: string }[] }) => { const t = r.content[0].text!; return JSON.parse(t.slice(t.indexOf('PACKET\n') + 7)); };
  const body = packetOf(p);
  assert.equal(body.role, 'examiner'); assert.equal(body.questions.length, 3);
  // The packet never holds the expected answers, the code or the builder's account.
  assert.doesNotMatch(p.text, /"expect"|SOLVE|GATES|arm\.sdk/);
  assert.match(body.facts, /^OBJECTS/); assert.match(body.brief, /wooden desk/);
  // One unclear answer: nothing is scored, and the next packet holds only that question with a closer view.
  const first = await call('arm_judge', { session: S, kind: 'examine', answers: [{ id: 'reads-desk', answer: 'yes', evidence: 'four legs under a top' }, { id: 'detached', answer: 'no' }, { id: 'mug', answer: 'unclear', evidence: 'too small' }] });
  assert.match(first.text, /1 answer was "unclear" \(mug\).*Nothing is scored yet/s);
  const again = await call('arm_judge', { session: S, kind: 'examine', mode: 'packet' });
  assert.match(again.text, /RE-ASK of 1 question/);
  const body2 = packetOf(again);
  assert.deepEqual(body2.questions.map((q: { id: string; view: string }) => [q.id, q.view]), [['mug', 'closer-mug']]);
  const scored = await call('arm_judge', { session: S, kind: 'examine', answers: [{ id: 'mug', answer: 'unclear' }] });
  assert.match(scored.text, /CRITIC examine · revision 1 · round 1 of 3 · 2 of 3 pass/);
  assert.match(scored.text, /UNCLEAR \[mug\].*\(after a closer view\)/);
  assert.match((await call('arm_check', { session: S })).text, /all gates pass[\s\S]*not a gate: critic \(advisory\): revision 1 passed 2 of 3 acceptance questions \(not passing: mug\)/);
  // A second revision that does worse is called a regression; answers for a stale packet are refused.
  await call('arm_judge', { session: S, kind: 'examine', mode: 'self' });
  await call('arm_run', { session: S, description: DESK });
  assert.match((await call('arm_judge', { session: S, kind: 'examine', answers: [] })).text, /the packet was for revision 1, but the current revision is 2/);
  const self = await call('arm_judge', { session: S, kind: 'examine', mode: 'self' });
  assert.match(self.text, /SELF-CHECK \(the weakest mode/);
  const worse = await call('arm_judge', { session: S, kind: 'examine', answers: [{ id: 'reads-desk', answer: 'no' }, { id: 'detached', answer: 'yes' }, { id: 'mug', answer: 'yes' }] });
  assert.match(worse.text, /round 2 of 3 · 1 of 3 pass · SELF-CHECK/); assert.match(worse.text, /fixed since revision 1: mug/); assert.match(worse.text, /REGRESSION: revision 1 passed 2 of 3\. Revert to it/);
  // Referee: only a choice made in both orders counts.
  const ref = await call('arm_judge', { session: S, kind: 'referee', against: 1 });
  assert.match(ref.text, /PACKET ab[\s\S]*PACKET ba/); assert.equal(ref.images, 2);
  assert.match((await call('arm_judge', { session: S, kind: 'referee', answers: [{ id: 'ab', answer: 'first' }, { id: 'ba', answer: 'first' }] })).text, /no consistent preference \(a tie\): the incumbent, revision 1, stays/);
  await call('arm_judge', { session: S, kind: 'referee', against: 1 });
  assert.match((await call('arm_judge', { session: S, kind: 'referee', answers: [{ id: 'ab', answer: 'first' }, { id: 'ba', answer: 'second' }] })).text, /the candidate was preferred in both orders: keep revision 2/);
  // Describer: no brief in the packet; the entities are looked for in what it says.
  const d = await call('arm_judge', { session: S, kind: 'describe' });
  assert.doesNotMatch(d.text.slice(d.text.indexOf('PACKET')), /wooden desk/);
  assert.match((await call('arm_judge', { session: S, kind: 'describe', description: 'A table with metal legs and a small red sphere on it.' })).text, /1 of 2 recognised without the brief\n not recognised: mug/);
  // The third round is the last; a fourth is refused until a commit starts a new stage.
  await call('arm_judge', { session: S, kind: 'examine', mode: 'self' });
  assert.match((await call('arm_judge', { session: S, kind: 'examine', answers: [{ id: 'reads-desk', answer: 'yes' }, { id: 'detached', answer: 'no' }, { id: 'mug', answer: 'no' }] })).text, /round 3 of 3 · 2 of 3 pass[\s\S]*This was the last round for this stage/);
  assert.match((await call('arm_judge', { session: S, kind: 'examine', mode: 'self' })).text, /3 rounds for this stage are spent/);
  await call('arm_state', { action: 'commit', session: S });
  assert.equal((await call('arm_judge', { session: S, kind: 'examine', mode: 'self' })).isError, undefined);
  assert.match((await call('arm_judge', { session: S, kind: 'examine', mode: 'run' })).text, /no critic model is configured/);
});

// ---------- stand-in models ----------
type OaBody = { model: string; messages: { role: string; content: unknown; tool_calls?: unknown[]; tool_call_id?: string }[]; tools?: { function: { name: string } }[]; response_format?: unknown };
/** An OpenAI-compatible endpoint whose answers come from a script. */
function scripted(answer: (body: OaBody, n: number) => { content?: string; calls?: { name: string; args: unknown }[]; status?: number; cut?: boolean; drop?: string }) {
  const bodies: OaBody[] = [];
  const fetcher = (async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as OaBody; bodies.push(body);
    const a = answer(body, bodies.length);
    if (a.drop) throw new TypeError(a.drop);
    if (a.status) return new Response(JSON.stringify({ error: 'no' }), { status: a.status });
    return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: a.content ?? null, tool_calls: a.calls?.map((c, i) => ({ id: `call_${bodies.length}_${i}`, type: 'function', function: { name: c.name, arguments: typeof c.args === 'string' ? c.args : JSON.stringify(c.args) } })) }, finish_reason: a.cut ? 'length' : a.calls ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 20 } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { fetcher, bodies };
}
const local = (fetcher: typeof fetch) => makeClient(parseModel('openai:stand-in@http://127.0.0.1:9/v1'), { fetch: fetcher });

test('model specs: local endpoints are free, hosted ones need the owner\'s switch', () => {
  assert.deepEqual(parseModel('openai:qwen3:8b@http://127.0.0.1:11434/v1'), { api: 'openai', model: 'qwen3:8b', baseUrl: 'http://127.0.0.1:11434/v1', keyEnv: undefined });
  assert.equal(isLocal(parseModel('openai:m@http://localhost:8080/v1')), true);
  assert.equal(isLocal(parseModel('openai:m@https://openrouter.ai/api/v1')), false);
  assert.throws(() => parseModel('gpt-x'), /write anthropic:<model> or openai:<model>@<base-url>/);
  const keep = process.env.ARMATURE_ALLOW_HOSTED; delete process.env.ARMATURE_ALLOW_HOSTED;
  try {
    assert.throws(() => makeClient(parseModel('anthropic:claude-sonnet-5-5')), /is a hosted model: every call is billed/);
    assert.throws(() => makeClient(parseModel('openai:m@https://openrouter.ai/api/v1')), /is a hosted model/);
    assert.ok(makeClient(parseModel('openai:m@http://127.0.0.1:11434/v1')));
  } finally { if (keep !== undefined) process.env.ARMATURE_ALLOW_HOSTED = keep; }
  assert.deepEqual(firstJson('Here you go:\n```json\n{"a": {"b": "}"}}\n``` done'), { a: { b: '}' } });
  assert.equal(firstJson('no json'), undefined);
});

test('the driver at T0: a text-only model emits descriptions, reads the gates and is done when they pass', async () => {
  const floating = { ...DESK, parts: DESK.parts.map(p => (p.id === 'ball' ? { ...p, at: [-0.3, 1.6, 0] } : p)), relations: DESK.relations.filter(r => r.a !== 'ball') };
  const model = scripted((_b, n) => (n === 1 ? { content: 'not json at all' } : n === 2 ? { content: '```json\n' + JSON.stringify(floating) + '\n```' } : { content: JSON.stringify(DESK) }));
  const r = await drive({ host, client: local(model.fetcher), brief: 'a desk with a mug and a ball on it', tier: 'T0', session: 't0', artifacts: path.join(work, 'run-t0'), export: true });
  assert.equal(r.stop, 'complete'); assert.equal(r.passes, true); assert.equal(r.revisions, 2); assert.equal(r.usage.turns, 3); assert.equal(r.usage.malformedCalls, 1); assert.equal(r.firstPassingTurn, 3);
  // The model was told what failed, in the harness's own words, and never saw a tool.
  assert.equal(model.bodies[0].tools, undefined); assert.ok(model.bodies[0].response_format);
  const fed = String(model.bodies[2].messages.at(-1)!.content);
  assert.match(fed, /FAIL supported/); assert.match(fed, /ball/); assert.match(fed, /reply with the complete corrected JSON description/);
  // Memory is bounded: the brief, the last description, the last report.
  assert.equal(model.bodies[2].messages.length, 4);
  assert.ok(existsSync(path.join(r.exportDir!, 'scene.html')));
  assert.equal(readFileSync(r.transcript!, 'utf8').trim().split('\n').map(l => JSON.parse(l).event).filter(e => e === 'turn').length, 3);
});

const CUBE = (y: number) => `import * as THREE from 'three';\nexport default function (arm) {\n  const f = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 4), new THREE.MeshStandardMaterial({ color: 0x888888 })); f.name = 'floor'; f.position.y = -0.05; arm.scene.add(f);\n  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0xaa3333 })); m.name = 'cube'; m.position.y = ${y}; arm.scene.add(m);\n  arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));\n  const c = new THREE.PerspectiveCamera(40, 1, 0.1, 50); c.position.set(2, 1.5, 2.5); c.lookAt(0, 0.25, 0); arm.camera('hero', c);\n}`;

test('the driver at T1 and T2: tools without a session argument, a premature "done" is refused, images go in a user turn', async () => {
  const model = scripted((b, n) => {
    if (n === 1) return { calls: [{ name: 'arm_docs', args: { topic: 'gates' } }] };
    if (n === 2) return { calls: [{ name: 'arm_run', args: { code: CUBE(1.2) } }] };
    if (n === 3) return { content: 'All done, the cube is built.' };
    if (n === 4) return { calls: [{ name: 'arm_run', args: '{"code": broken' }] };
    if (n === 5) return { calls: [{ name: 'arm_sense', args: { queries: [{ probe: 'clearance', a: 'cube', dir: '-Y' }] } }, { name: 'arm_state', args: { action: 'open' } }] };
    if (n === 6) return { calls: [{ name: 'arm_run', args: { code: CUBE(0.25) } }] };
    return { content: 'A red cube resting on a grey floor.' };
  });
  const r = await drive({ host, client: local(model.fetcher), brief: 'a red cube on a floor', tier: 'T1', session: 't1' });
  assert.equal(r.stop, 'complete'); assert.equal(r.passes, true); assert.equal(r.revisions, 2); assert.equal(r.usage.turns, 7); assert.equal(r.usage.malformedCalls, 1); assert.equal(r.usage.looks, 0);
  const names = model.bodies[0].tools!.map(t => t.function.name);
  assert.deepEqual(names, ['arm_docs', 'arm_brief', 'arm_state', 'arm_movement', 'arm_run', 'arm_check', 'arm_sense', 'arm_solve']);
  assert.doesNotMatch(JSON.stringify(model.bodies[0].tools), /"session"/);
  // Saying "done" with a failing gate is answered with the failure.
  assert.match(String(model.bodies[3].messages.at(-1)!.content), /Not finished: revision 1 fails supported/);
  const results = model.bodies[5].messages.filter(m => m.role === 'tool').map(m => String(m.content));
  assert.match(results.at(-3)!, /the arguments were not valid JSON/); assert.match(results.at(-2)!, /"clear"|clearance|0\.9/); assert.match(results.at(-1)!, /action is status, program, revert, best or commit/);

  const seeing = scripted((b, n) => {
    if (n === 1) return { calls: [{ name: 'arm_run', args: { code: CUBE(0.25) } }] };
    if (n === 2) return { calls: [{ name: 'arm_look', args: { sheet: 'overview', size: 128 } }] };
    return { content: 'done' };
  });
  const r2 = await drive({ host, client: local(seeing.fetcher), brief: 'a red cube on a floor', tier: 'T2', session: 't2' });
  assert.equal(r2.passes, true); assert.equal(r2.usage.looks, 2);   // the picture that comes with the run, and the sheet asked for
  assert.ok(seeing.bodies[0].tools!.some(t => t.function.name === 'arm_look') && seeing.bodies[0].tools!.some(t => t.function.name === 'arm_judge'));
  const last = seeing.bodies[2].messages.at(-1)!;
  assert.equal(last.role, 'user'); assert.match(JSON.stringify(last.content), /Images from arm_look[\s\S]*data:image\/png;base64,/);
  // A model that never finishes stops at its turn budget and keeps its best revision.
  const stuck = scripted((_b, n) => ({ calls: [{ name: 'arm_run', args: { code: CUBE(n === 1 ? 0.25 : 2) } }] }));
  const r3 = await drive({ host, client: local(stuck.fetcher), brief: 'a cube', tier: 'T1', session: 't3', budget: { maxTurns: 3 } });
  assert.equal(r3.stop, 'turns'); assert.equal(r3.revisions, 3); assert.equal(r3.revision, 1); assert.equal(r3.passes, true);
});

test('a real failure, 2026-12-20: a caption in `description` beside the program is ignored, and a run that repeats one failing call is stopped early', async () => {
  // What a small model sent 24 times: its program, plus a sentence about the call in `description`.
  const caption = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'arm_run', args: { code: CUBE(0.25), description: 'Creates a red cube resting on a grey floor.' } }] } : { content: 'A red cube on a floor.' }));
  const r = await drive({ host, client: local(caption.fetcher), brief: 'a red cube on a floor', tier: 'T1', session: 'caption' });
  assert.equal(r.stop, 'complete'); assert.equal(r.passes, true); assert.equal(r.usage.turns, 2);
  assert.match(String(caption.bodies[1].messages.at(-1)!.content), /GATES 0 fail[\s\S]*note: the description argument is for a JSON scene, not a summary of the call; it was ignored and the code was run/);
  // The tool's own description of its arguments says the same, so most models never make the mistake.
  const props = (caption.bodies[0].tools!.find(t => t.function.name === 'arm_run')!.function as unknown as { parameters: { properties: Record<string, { description?: string }> } }).parameters.properties;
  assert.match(props.code.description!, /whole program as text.*never both/); assert.match(props.description.description!, /Not a summary of this call/);
  // Empty fields count as absent; a real scene description beside a program is refused with what to do.
  const call = async (args: Record<string, unknown>) => { const t = await callTool(createTools(host), 'arm_run', { session: 'args', ...args }); return { isError: !!t.isError, text: t.content.map(c => (c.type === 'text' ? c.text : '')).join('') }; };
  assert.equal((await call({ code: CUBE(0.25), description: '  ' })).isError, false); assert.equal((await call({ code: CUBE(0.25), description: null })).isError, false);
  assert.deepEqual(await call({ code: CUBE(0.25), description: { parts: [] } }), { isError: true, text: 'arm_run got both code and description, and runs only one. Nothing was run. Send the call again with code alone (leave description out), or with description alone.' });
  assert.match((await call({ code: '', description: '' })).text, /^arm_run needs the program: put the whole program text in the code argument/);
  assert.match((await call({})).text, /^arm_run needs the program/);

  // A model that resends a refused call: told on the second, warned on the third, stopped on the fourth.
  const repeat = scripted((_b, n) => (n % 2 ? { calls: [{ name: 'arm_look', args: { sheet: 'overview' } }] } : { content: 'I will now look at the scene.' }));
  const r2 = await drive({ host, client: local(repeat.fetcher), brief: 'a cube', tier: 'T2', session: 'repeat', budget: { maxTurns: 40 } });
  // Replies without a tool call no longer reset the count while no call has worked: this one gives up after three.
  assert.equal(r2.stop, 'gave-up'); assert.equal(r2.usage.turns, 6); assert.match(r2.error!, /three times without calling a tool that worked/);
  const loop = scripted(() => ({ calls: [{ name: 'arm_look', args: { sheet: 'overview' } }] }));
  const r3 = await drive({ host, client: local(loop.fetcher), brief: 'a cube', tier: 'T2', session: 'loop', budget: { maxTurns: 40 } });
  assert.equal(r3.stop, 'stuck'); assert.equal(r3.usage.turns, 4);
  assert.equal(r3.error, 'arm_look failed 4 times in a row with the same error: session loop has no revisions; call arm_run first');
  const toolTexts = (i: number) => loop.bodies[i].messages.filter(m => m.role === 'tool').map(m => String(m.content));
  assert.doesNotMatch(toolTexts(1).at(-1)!, /same error/);
  assert.match(toolTexts(2).at(-1)!, /This is the same error as your last arm_look call \(2 times now\)\. Sending the same call again will fail again: change what the error names\.$/);
  assert.match(toolTexts(3).at(-1)!, /\(3 times now\)[\s\S]*One more and the run is stopped\.$/);
  // Several calls in one turn that fail alike count once: the model had not seen any answer yet.
  const burst = scripted((_b, n) => (n === 1 ? { calls: [1, 2, 3, 4, 5].map(() => ({ name: 'arm_look', args: { sheet: 'overview' } })) } : n === 2 ? { calls: [{ name: 'arm_run', args: { code: CUBE(0.25) } }] } : { content: 'done' }));
  const r5 = await drive({ host, client: local(burst.fetcher), brief: 'a cube', tier: 'T2', session: 'burst' });
  assert.equal(r5.stop, 'complete'); assert.equal(r5.passes, true);
  assert.ok(burst.bodies[1].messages.filter(m => m.role === 'tool').every(m => !/same error/.test(String(m.content))));
  // A different error, or a success in between, starts the count again.
  const varied = scripted((_b, n) => (n <= 3 ? { calls: [{ name: 'arm_look', args: { sheet: 'overview' } }] } : n === 4 ? { calls: [{ name: 'arm_run', args: { code: CUBE(0.25) } }] } : n === 5 ? { calls: [{ name: 'arm_look', args: { sheet: 'overview', size: 128 } }] } : { content: 'done' }));
  const r4 = await drive({ host, client: local(varied.fetcher), brief: 'a cube', tier: 'T2', session: 'varied' });
  assert.equal(r4.stop, 'complete'); assert.equal(r4.passes, true);
});

test('a real failure, 2026-12-20 (second run): the SDK reference is given up front, and a code run whose programs never run is moved to describing the scene as data', async () => {
  const wrong = (n: number) => `export default async function (arm) { const { part, shapes, mat, rel } = arm.sdk; part.mesh('m${n}', shapes.cylinder({ radius: ${n} }), mat.pbr({})); rel.to('m${n}', 'floor'); }`;
  // Eight programs that do not run (nothing has ever run), then (asked for a description, with no tools) the scene as JSON.
  const small = scripted((b, n) => (b.tools ? { calls: [{ name: 'arm_run', args: { code: wrong(n) } }] } : { content: JSON.stringify(DESK) }));
  const events: Record<string, unknown>[] = [];
  const r = await drive({ host, client: local(small.fetcher), brief: 'a desk with a ball on it', tier: 'T1', session: 'stepdown', stepDown: true, onLog: e => events.push(e), budget: { maxTurns: 20 } });
  assert.equal(r.stop, 'complete'); assert.equal(r.passes, true); assert.equal(r.tier, 'T0'); assert.equal(r.steppedDownFrom, 'T1');
  // Eight turns of code, one of description; the usage is the sum of both.
  assert.equal(r.usage.turns, 9); assert.equal(r.revisions, 9); assert.equal(r.revision, 9);
  assert.equal(small.bodies.filter(b => b.tools).length, 8); assert.equal(small.bodies.filter(b => !b.tools).length, 1);
  const mode = events.find(e => e.event === 'mode')!;
  assert.deepEqual([mode.from, mode.to, mode.reason], ['T1', 'T0', '8 programs in a row did not run']); assert.match(String(mode.text), /switched to having the model describe the scene as data/);
  // The model was given the reference with its instructions, and each failure named every wrong name at once.
  const system = String(small.bodies[0].messages[0].content);
  assert.match(system, /The SDK reference follows: use only what it lists, called exactly as shown\./); assert.match(system, /part\(id, shape, material\?, \{ at: \[x, y, z\]/); assert.match(system, /mat\.pbr|mat\.preset/); assert.doesNotMatch(system, /Read arm_docs \(topic sdk first\)/);
  const told = String(small.bodies[1].messages.at(-1)!.content);
  assert.match(told, /part\.mesh does not exist\. Use part\(id, shape, material\)/); assert.match(told, /ALSO WRONG in this program[\s\S]*rel\.to does not exist\. Use attach\(child, anchor\)/);
  // Without the option (the evaluation, the command line) a run stays in the mode it was given.
  const stays = scripted((b, n) => (b.tools ? (n <= 7 ? { calls: [{ name: 'arm_run', args: { code: wrong(n) } }] } : { content: 'I give up.' }) : { content: JSON.stringify(DESK) }));
  const r2 = await drive({ host, client: local(stays.fetcher), brief: 'a desk', tier: 'T1', session: 'stays', budget: { maxTurns: 9 } });
  assert.equal(r2.tier, 'T1'); assert.equal(r2.steppedDownFrom, undefined); assert.equal(r2.passes, false); assert.ok(stays.bodies.every(b => b.tools));
  // A program that runs in between starts the count again: four failures, a success that still fails a gate, four more, and no switch.
  const mixed = scripted((b, n) => (b.tools ? (n === 5 ? { calls: [{ name: 'arm_run', args: { code: CUBE(2) } }] } : n <= 9 ? { calls: [{ name: 'arm_run', args: { code: wrong(n) } }] } : { content: 'done' }) : { content: JSON.stringify(DESK) }));
  const r3 = await drive({ host, client: local(mixed.fetcher), brief: 'a cube', tier: 'T1', session: 'mixed', stepDown: true, budget: { maxTurns: 10 } });
  assert.equal(r3.tier, 'T1'); assert.ok(mixed.bodies.every(b => b.tools));
  // No progress: programs that run but fail in exactly the same way. The third is told so and handed the reference's
  // passage on what fails; the sixth ends the run as stuck: there is a scene, and moving to a description would throw it away.
  const same = scripted((b, n) => (b.tools ? { calls: [{ name: 'arm_run', args: { code: CUBE(2 + n * 0) } }] } : { content: JSON.stringify(DESK) }));
  const r4 = await drive({ host, client: local(same.fetcher), brief: 'a desk with a ball on it', tier: 'T1', session: 'same', stepDown: true, budget: { maxTurns: 20 } });
  assert.equal(r4.stop, 'stuck'); assert.equal(r4.steppedDownFrom, undefined); assert.equal(r4.passes, false); assert.equal(same.bodies.filter(b => b.tools).length, 6);
  const results = (i: number) => String(same.bodies[i].messages.filter(m => m.role === 'tool').at(-1)!.content);
  assert.match(results(1), /FAIL supported/); assert.match(results(1), /\nFROM THE REFERENCE \(shots\):\n/); assert.doesNotMatch(results(1), /NO PROGRESS/);
  assert.doesNotMatch(results(2), /NO PROGRESS/); assert.match(results(2), /\nFROM THE REFERENCE \(anchors\):\n/);
  assert.match(results(3), /NO PROGRESS: this is revision 3 in a row with exactly the same failures, so the last edits changed nothing the checks measure\./);
  // Each topic is handed over once; the lookup goes by the failing check, or by the part of the SDK an error names.
  assert.match(results(3), /\nFROM THE REFERENCE \(relations\):\n[\s\S]*\nFROM THE REFERENCE \(gates\):\n/); assert.ok(!results(4).includes('FROM THE REFERENCE (shots)'));
  assert.deepEqual(topicsFor(['frame', 'supported'], ''), ['shots', 'anchors', 'relations', 'gates']);
  assert.deepEqual(topicsFor(['runs'], 'REV 1\n FAIL runs  the program failed: Error: rel.to does not exist. Use attach(child, anchor).to(parent, anchor)'), ['relations', 'anchors']);
  assert.deepEqual(topicsFor(['runs'], 'the program failed: Error: my own error'), []);
  const same2 = scripted(() => ({ calls: [{ name: 'arm_run', args: { code: CUBE(2) } }] }));
  const r5 = await drive({ host, client: local(same2.fetcher), brief: 'a cube', tier: 'T1', session: 'same2', budget: { maxTurns: 20 } });
  assert.equal(r5.stop, 'stuck'); assert.equal(r5.usage.turns, 6); assert.equal(r5.error, '6 revisions in a row failed in exactly the same way: frame, supported');
  // Review, 2026-12-20. After a step-down the turns go on counting, and the budget is the user's: with eight turns and eight
  // programs that do not run, there is nothing left to describe with, and nothing is announced.
  const turnsOf = events.filter(e => e.event === 'turn').map(e => e.n); assert.deepEqual(turnsOf, [1, 2, 3, 4, 5, 6, 7, 8, 9]); assert.equal(r.firstPassingTurn, 9);
  const tight = scripted((b, n) => (b.tools ? { calls: [{ name: 'arm_run', args: { code: wrong(n) } }] } : { content: JSON.stringify(DESK) })), tightEvents: Record<string, unknown>[] = [];
  const r6 = await drive({ host, client: local(tight.fetcher), brief: 'a desk', tier: 'T1', session: 'tight', stepDown: true, onLog: e => tightEvents.push(e), budget: { maxTurns: 8 } });
  assert.equal(r6.stop, 'turns'); assert.equal(r6.usage.turns, 8); assert.equal(r6.tier, 'T1'); assert.equal(r6.steppedDownFrom, undefined); assert.ok(!tightEvents.some(e => e.event === 'mode')); assert.ok(tight.bodies.every(b => b.tools));
  // The evaluation runs without the coaching: no reference in the instructions, no lookup, no stop for lack of progress.
  const plain = scripted((_b, n) => (n <= 8 ? { calls: [{ name: 'arm_run', args: { code: CUBE(2) } }] } : { content: 'done' }));
  const r7 = await drive({ host, client: local(plain.fetcher), brief: 'a cube', tier: 'T1', session: 'plain', coach: false, budget: { maxTurns: 9 } });
  assert.equal(r7.stop, 'turns'); assert.equal(r7.usage.turns, 9); assert.equal(r7.revisions, 8);
  assert.match(String(plain.bodies[0].messages[0].content), /Read arm_docs \(topic sdk first\) before writing code\.$/); assert.doesNotMatch(JSON.stringify(plain.bodies.at(-1)), /NO PROGRESS|FROM THE REFERENCE|The SDK reference follows/);
  // A program's own error that happens to name a built-in does not break the lookup.
  assert.deepEqual(topicsFor(['runs'], 'the program failed: Error: constructor does not exist'), []); assert.deepEqual(topicsFor(['toString', '__proto__'], ''), []);
  // A run without the solver keeps its own short SDK note, not the full reference (which teaches the solver).
  const bare = scripted(() => ({ content: 'nothing' }));
  await drive({ host, client: local(bare.fetcher), brief: 'a cube', tier: 'T1', session: 'bare', hands: false, budget: { maxTurns: 1 } });
  assert.doesNotMatch(String(bare.bodies[0].messages[0].content), /The SDK reference follows/);
});

test('a Claude model through OpenRouter has its prompt cached: the instructions and the newest message are marked, and usage reports what was read', async () => {
  const bodies: { messages: { role: string; content: unknown }[] }[] = []; let refuse = false, calls = 0;
  const net = (async (_u: unknown, init?: RequestInit) => {
    const b = JSON.parse(String(init!.body)); bodies.push(b); calls++;
    if (refuse && JSON.stringify(b).includes('cache_control')) return new Response('{"error":"unknown field cache_control"}', { status: 400 });
    return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }], usage: { prompt_tokens: 10339, completion_tokens: 60, prompt_tokens_details: { cached_tokens: 10318, cache_write_tokens: 21 } } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const ask = (spec: string) => makeClient(parseModel(spec), { fetch: net, apiKey: 'stand-in-key', allowHosted: true }).chat({ system: 'Be brief.', messages: [{ role: 'user', parts: [{ type: 'text', text: 'Build it.' }] }, { role: 'assistant', text: '', calls: [{ id: 'c1', name: 'arm_run', args: { code: 'x' } }] }, { role: 'tool', id: 'c1', name: 'arm_run', parts: [{ type: 'text', text: 'REV 1' }] }] });
  const turn = await ask('openai:anthropic/claude-sonnet-4.6@https://openrouter.ai/api/v1');
  assert.deepEqual(turn.usage, { input: 10339, output: 60, cacheRead: 10318, cacheWrite: 21 });
  const m = bodies[0].messages, mark = { type: 'ephemeral' };
  assert.deepEqual(m[0], { role: 'system', content: [{ type: 'text', text: 'Be brief.', cache_control: mark }] });
  assert.equal(m[1].content, 'Build it.'); assert.deepEqual(m.at(-1), { role: 'tool', tool_call_id: 'c1', content: [{ type: 'text', text: 'REV 1', cache_control: mark }] });
  assert.equal(JSON.stringify(bodies[0]).split('cache_control').length - 1, 2);
  // Any other model or address is sent exactly as before; its usage still says what its own cache served.
  for (const spec of ['openai:openai/gpt-4.1-nano@https://openrouter.ai/api/v1', 'openai:anthropic/claude-sonnet-4.6@https://example.test/v1', 'openai:anthropic/x@https://notopenrouter.ai.example.test/v1']) { bodies.length = 0; const t = await ask(spec); assert.doesNotMatch(JSON.stringify(bodies[0]), /cache_control/, spec); assert.equal(t.usage.cacheRead, 10318); }
  // An endpoint that rejects the marks gets the plain request, once, and no marks after that.
  refuse = true; bodies.length = 0; calls = 0;
  const client = makeClient(parseModel('openai:anthropic/claude-sonnet-4.6@https://openrouter.ai/api/v1'), { fetch: net, apiKey: 'stand-in-key', allowHosted: true });
  const one = { system: 'Be brief.', messages: [{ role: 'user' as const, parts: [{ type: 'text' as const, text: 'Hi.' }] }] };
  assert.equal((await client.chat(one)).text, 'ok'); assert.equal(calls, 2); assert.equal((await client.chat(one)).text, 'ok'); assert.equal(calls, 3);
  assert.doesNotMatch(JSON.stringify(bodies.at(-1)), /cache_control/);
  // A 400 about something else is the request's own: it is reported, not retried, and the marks stay.
  let other = 0; const bad = (async (_u: unknown, init?: RequestInit) => { other++; return other === 1 ? new Response('{"error":"tools.3: invalid schema"}', { status: 400 }) : new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: String(JSON.stringify(JSON.parse(String(init!.body))).includes('cache_control')) }, finish_reason: 'stop' }] }), { status: 200 }); }) as typeof fetch;
  const c2 = makeClient(parseModel('openai:anthropic/claude-sonnet-4.6@https://openrouter.ai/api/v1'), { fetch: bad, apiKey: 'stand-in-key', allowHosted: true });
  await assert.rejects(c2.chat(one), /HTTP 400: \{"error":"tools.3: invalid schema"\}/); assert.equal(other, 1); assert.equal((await c2.chat(one)).text, 'true');
});

test('real runs, 2026-12-20 (third and fourth): a reply cut off at its length limit is named as that, a program is changed by edits, a dropped connection is tried again, and "continue" continues', async () => {
  type Body = OaBody & { max_tokens?: number };
  // 1. The reply ran out of room mid-program, as the provider reports it: empty arguments and finish_reason "length".
  const cut = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'arm_run', args: { code: CUBE(1.2) } }] } : n === 2 ? { content: 'Fixing the height.', calls: [{ name: 'arm_run', args: {} }], cut: true }
    : n === 3 ? { calls: [{ name: 'arm_run', args: { edits: [{ find: 'm.position.y = 1.2', replace: 'm.position.y = 0.25' }] } }] } : { content: 'A cube on a floor.' }));
  const r = await drive({ host, client: local(cut.fetcher), brief: 'a red cube on a floor', tier: 'T1', session: 'cut', maxOutput: 32000 });
  assert.equal(r.stop, 'complete'); assert.equal(r.passes, true); assert.equal(r.revisions, 2); assert.equal(r.usage.turns, 4);
  const said = String(cut.bodies[2].messages.at(-1)!.content);
  assert.match(said, /^arm_run: your reply reached its length limit \(20 tokens\) before this call was complete, so nothing was run\. Do not send the whole program again\. Change the current program with arm_run edits/); assert.doesNotMatch(said, /needs the program/);
  // The room asked for is what the caller gave, and the model is told about edits before it ever needs them.
  assert.equal((cut.bodies[0] as Body).max_tokens, 32000); assert.match(String(cut.bodies[0].messages[0].content), /send arm_run with edits: \[\{ find, replace \}\]/);
  assert.match(JSON.stringify(cut.bodies[0].tools!.find(t => t.function.name === 'arm_run')), /Change the current program instead of sending it whole/);
  // Replies that keep running out of room end the run with that reason, not with "needs the program".
  const always = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'arm_run', args: { code: CUBE(1.2) } }] } : { calls: [{ name: 'arm_run', args: {} }], cut: true }));
  const r2 = await drive({ host, client: local(always.fetcher), brief: 'a cube', tier: 'T1', session: 'cut2' });
  assert.equal(r2.stop, 'stuck'); assert.equal(r2.usage.turns, 4); assert.match(r2.error!, /^the model's replies reached the length limit three times in a row \(20 tokens each\) before a call was complete$/);

  // A reply that ran out of room after a complete call still has that call run; and a cut-off turn does not leave an
  // older "stuck" waiting for the next good turn.
  const whole = scripted((_b, n) => (n === 1 ? { content: 'A long explanation that ran out of room', calls: [{ name: 'arm_run', args: { code: CUBE(0.25) } }], cut: true } : { content: 'done' }));
  const r7 = await drive({ host, client: local(whole.fetcher), brief: 'a cube', tier: 'T1', session: 'whole' });
  assert.equal(r7.passes, true); assert.equal(r7.revisions, 1);
  const bad = { name: 'arm_run', args: { code: 'export default function () { throw new Error("same") }' } };
  const mixed = scripted((_b, n) => (n <= 3 ? { calls: [bad] } : n === 4 ? { calls: [{ name: 'arm_run', args: {} }], cut: true } : n === 5 ? { calls: [{ name: 'arm_run', args: { code: CUBE(0.25) } }] } : { content: 'done' }));
  const r8 = await drive({ host, client: local(mixed.fetcher), brief: 'a cube', tier: 'T1', session: 'mixed', coach: false });
  assert.equal(r8.stop, 'complete'); assert.equal(r8.passes, true);
  // Stop pressed while waiting to try a dropped connection again: no new request goes out.
  let stopNow = false; const down = scripted(() => { stopNow = true; return { drop: 'fetch failed' }; });
  const r9 = await drive({ host, client: local(down.fetcher), brief: 'a cube', tier: 'T1', session: 'stopped-waiting', retryWaits: [5, 5], shouldStop: () => stopNow });
  assert.equal(down.bodies.length, 1); assert.equal(r9.passes, false);

  // 2. Edits: exact text, once (or all), on the current program; each refusal says what to do.
  const call = async (args: Record<string, unknown>) => { const t = await callTool(createTools(host), 'arm_run', { session: 'edits', ...args }); return { isError: !!t.isError, text: t.content.map(c => (c.type === 'text' ? c.text : '')).join('') }; };
  assert.match((await call({ edits: [{ find: 'x', replace: 'y' }] })).text, /nothing has been run yet\. Send the whole program in code first/);
  await call({ code: CUBE(1.2) });
  assert.match((await call({ edits: [{ find: 'm.position.y = 9', replace: 'm.position.y = 0.25' }] })).text, /^arm_run edit 1: the text to find is not in revision 1's program \("m\.position\.y = 9"\)\. Nothing was run\. Copy it exactly\. The nearest is line \d+: .*m\.position\.y = 1\.2;/);
  assert.match((await call({ edits: [{ find: 'qqq zzz', replace: '' }] })).text, /Copy it exactly.*arm_state action program shows the current program\.$/);
  assert.match((await call({ edits: [{ find: 'new THREE.Mesh', replace: 'new THREE.Mesh' }] })).text, /edit 1: the text to find occurs \d times.*Include more of the surrounding text so it occurs once, or set all: true/);
  assert.match((await call({ code: CUBE(1), edits: [{ find: 'a', replace: 'b' }] })).text, /got both code and edits/);
  const fixed = await call({ edits: [{ find: 'm.position.y = 1.2', replace: 'm.position.y = 0.25' }, { find: '0xaa3333', replace: '0x3333aa', all: true }] });
  assert.equal(fixed.isError, false); assert.match(fixed.text, /^REV 2 .*\nGATES 0 fail/);
  const shown = await callTool(createTools(host), 'arm_state', { session: 'edits', action: 'program' });
  const program = shown.content.map(c => (c.type === 'text' ? c.text : '')).join('');
  assert.match(program, /^PROGRAM of revision 2 \(\d+ characters\)\nimport \* as THREE/); assert.match(program, /m\.position\.y = 0\.25/); assert.match(program, /0x3333aa/); assert.doesNotMatch(program, /0xaa3333|m\.position\.y = 1\.2/);
  // A replacement is placed as text: a "$&" in it is not a pattern.
  assert.equal((await call({ edits: [{ find: "m.name = 'cube'", replace: "m.name = 'cube'; /* $& $1 */" }] })).isError, false);

  // 3. A dropped connection is tried again, and the run goes on; a refusal of the request is not.
  const flaky = scripted((_b, n) => (n === 2 ? { drop: 'terminated' } : n === 1 ? { calls: [{ name: 'arm_run', args: { code: CUBE(0.25) } }] } : { content: 'done' }));
  const events: Record<string, unknown>[] = [];
  const r3 = await drive({ host, client: local(flaky.fetcher), brief: 'a cube', tier: 'T1', session: 'flaky', retryWaits: [5, 5], onLog: e => events.push(e) });
  assert.equal(r3.stop, 'complete'); assert.equal(flaky.bodies.length, 3);
  assert.deepEqual(events.filter(e => e.event === 'retry').map(e => [e.attempt, e.of]), [[1, 2]]);
  const dead = scripted(() => ({ drop: 'fetch failed' }));
  const r4 = await drive({ host, client: local(dead.fetcher), brief: 'a cube', tier: 'T1', session: 'dead', retryWaits: [5, 5] });
  assert.equal(r4.stop, 'error'); assert.equal(dead.bodies.length, 3);
  const refused = scripted(() => ({ status: 401 }));
  const r5 = await drive({ host, client: local(refused.fetcher), brief: 'a cube', tier: 'T1', session: 'refused', retryWaits: [5, 5] });
  assert.equal(r5.stop, 'error'); assert.equal(refused.bodies.length, 1);

  // 4. The user's words are the brief's request from the start, so the critic's questions need no brief of their own.
  const judge = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'arm_brief', args: { set: { subjects: [{ id: 'cube', kind: 'landmark' }], detail: 'medium', device: 'desktop', motion: 'none' } } }] }
    : n === 2 ? { calls: [{ name: 'arm_judge', args: { questions: [{ id: 'q1', text: 'Is there a red cube?', expect: 'yes' }, { id: 'q2', text: 'Is the cube floating above the floor?', expect: 'no' }, { id: 'q3', text: 'Is there a floor under the cube?', expect: 'yes' }] } }] }
    : n === 3 ? { calls: [{ name: 'arm_run', args: { code: CUBE(0.25) } }] } : { content: 'done' }));
  const r6 = await drive({ host, client: local(judge.fetcher), brief: 'a red cube on a floor', tier: 'T2', session: 'seeded', seedRequest: true, user: { answers: {} } });
  assert.equal(r6.passes, true);
  const tool = (i: number) => String(judge.bodies[i].messages.filter(m => m.role === 'tool').at(-1)!.content);
  assert.match(tool(1), /^The user was asked|^BRIEF "a red cube on a floor"/); assert.match(tool(2), /^3 acceptance questions set/);

  // 5. "continue" after a run that was cut short carries on: the brief and the questions stand, and nothing starts over.
  const again = scripted(() => ({ content: 'done' }));
  await drive({ host, client: local(again.fetcher), brief: 'a red cube on a floor', change: 'continue', resume: { stop: 'error', error: 'terminated' }, tier: 'T2', session: 'seeded', budget: { maxTurns: 1 } });
  const first = String(again.bodies[0].messages[1].content);
  assert.match(first, /The scene already exists: revision 1 is current and passes every gate\./);
  assert.match(first, /The earlier run on this scene was cut short \(the connection to the model failed: terminated\)\. The production brief is already set \(subjects: cube\)\. Do not set it again unless the user asks for something new\. Acceptance questions are already set\. Do not set them again\.\nThe user asks you to continue the unfinished work\./);
  assert.doesNotMatch(first, /asks for a change: continue/);
  // With nothing built yet, it goes on to building; a real change is still put as a change.
  const none = scripted(() => ({ content: 'done' }));
  await drive({ host, client: local(none.fetcher), brief: 'a lamp', change: 'Continue.', resume: { stop: 'stopped' }, tier: 'T1', session: 'nothing-yet', budget: { maxTurns: 1 } });
  assert.match(String(none.bodies[0].messages[1].content), /^Brief: a lamp\nThe earlier run on this scene was cut short \(the user stopped it\)\.\nNothing has been built yet\. The user asks you to continue: go on to building\.$/);
  const change = scripted(() => ({ content: 'done' }));
  await drive({ host, client: local(change.fetcher), brief: 'a red cube on a floor', change: 'make it blue and continue the pattern', tier: 'T2', session: 'seeded', budget: { maxTurns: 1 } });
  assert.match(String(change.bodies[0].messages[1].content), /The user asks for a change: make it blue and continue the pattern\nChange the program with arm_run edits/);

  // 6. An endpoint whose model cannot write as much as was asked gets half, until it accepts.
  let sent: number[] = []; const small = (async (_u: unknown, init?: RequestInit) => { const b = JSON.parse(String(init!.body)); sent.push(b.max_tokens); return b.max_tokens > 9000 ? new Response('{"error":{"message":"max_tokens is too large: this model supports at most 8192 completion tokens"}}', { status: 400 }) : new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }] }), { status: 200 }); }) as typeof fetch;
  const c = makeClient(parseModel('openai:m@https://hosted.example.test/v1'), { fetch: small, apiKey: 'stand-in-key', allowHosted: true }), ask = { system: 's', messages: [{ role: 'user' as const, parts: [{ type: 'text' as const, text: 'hi' }] }] };
  assert.equal((await c.chat(ask)).text, 'ok'); assert.deepEqual(sent, [32000, 8192]);
  sent = []; await c.chat(ask); assert.deepEqual(sent, [8192]);
  // One that names no number gets half; a key that cannot pay for the room gets what it can pay for, that once; a prompt that is too long is not this.
  const refuse = (status: number, text: string, under: number) => { const log: number[] = []; const f = (async (_u: unknown, init?: RequestInit) => { const b = JSON.parse(String(init!.body)); log.push(b.max_tokens); return b.max_tokens > under ? new Response(JSON.stringify({ error: { message: text } }), { status }) : new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }] }), { status: 200 }); }) as typeof fetch; return { log, client: makeClient(parseModel('openai:m@https://hosted.example.test/v1'), { fetch: f, apiKey: 'stand-in-key', allowHosted: true }) }; };
  const plain = refuse(400, 'max_tokens is too large', 9000); await plain.client.chat(ask); assert.deepEqual(plain.log, [32000, 16000, 8000]);
  const poor = refuse(402, 'This request requires more credits. You requested up to 32000 tokens, but can only afford 5120.', 6000); await poor.client.chat(ask); await poor.client.chat(ask); assert.deepEqual(poor.log, [32000, 5120, 32000, 5120]);
  const long = refuse(400, 'This model\'s maximum context length is 8192 tokens; your messages are too long', 0); await assert.rejects(long.client.chat(ask), /HTTP 400/); assert.deepEqual(long.log, [32000]);
  // A model on this machine is asked for less by default: its whole context is often smaller.
  sent = []; await makeClient(parseModel('openai:m@http://127.0.0.1:9/v1'), { fetch: small }).chat(ask); assert.deepEqual(sent, [8000]);
});

test('a model that says it is done on a passing scene of flat colours is sent back with what the picture lacks, and only where asked', async () => {
  const flat = () => scripted((_b, n) => (n === 1 ? { calls: [{ name: 'arm_run', args: { code: CUBE(0.25) } }] } : { content: 'Done.' }));
  // The app asks for it.
  const a = flat(), r = await drive({ host, client: local(a.fetcher), brief: 'a red cube on a floor', tier: 'T1', session: 'finish', finishLook: true, flow: 'rounds' });
  // Answered in words alone, the suggestion is declined and the run is complete (never "gave up").
  assert.equal(r.stop, 'complete'); assert.equal(r.passes, true); assert.equal(r.usage.turns, 3);
  const told = String(a.bodies[2].messages.at(-1)!.content);
  assert.match(told, /^Every check passes on revision 1, but the picture is not finished:\n - Nothing casts a shadow.*\n - There is nothing behind the scene.*\n - 100% of the surface is one flat colour each/);
  assert.match(told, /Make these changes with arm_run edits, keep every check passing, then look at the result \(arm_look\) and compare it with what was asked for\.$/);
  // Anyone else (the command line, an evaluation) is taken at their word, as before.
  const b = flat(), r2 = await drive({ host, client: local(b.fetcher), brief: 'a red cube on a floor', tier: 'T1', session: 'finish-plain' });
  assert.equal(r2.usage.turns, 2);
  const c = flat(), r3 = await drive({ host, client: local(c.fetcher), brief: 'a red cube on a floor', tier: 'T1', session: 'finish-eval', finishLook: true, flow: 'rounds', coach: false });
  assert.equal(r3.usage.turns, 2);
  // A model that acts on it is not reminded again.
  const better = `export default async function (arm) { const { part, geo, mat, look, shot, solve } = arm.sdk; part('floor', geo.box(4, 0.1, 4, { radius: 0 }), mat.surface('planks'), { at: [0, -0.05, 0], fixed: true }); const c = part('cube', geo.box(0.5, 0.5, 0.5), mat.surface('plaster', { color: 0xaa3333 }), { at: [0, 0.25, 0] }); shot('hero', { subject: c, fill: 0.4 }); look.outdoor({ ground: { kind: 'grass', y: -0.1 } }); await solve(); }`;
  const d = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'arm_run', args: { code: CUBE(0.25) } }] } : n === 3 ? { calls: [{ name: 'arm_run', args: { code: better } }] } : { content: 'Done.' }));
  const r4 = await drive({ host, client: local(d.fetcher), brief: 'a red cube on a floor', tier: 'T1', session: 'finish-acted', finishLook: true, flow: 'rounds' });
  assert.equal(r4.passes, true); assert.equal(r4.revisions, 2); assert.equal(r4.usage.turns, 4);
});

test('with a reference picture, a model that says it is done is shown both pictures and asked for the largest differences, for a few rounds', async () => {
  const better = (time: string) => `export default async function (arm) { const { part, geo, mat, look, shot, solve } = arm.sdk; part('floor', geo.box(4, 0.1, 4, { radius: 0 }), mat.surface('planks'), { at: [0, -0.05, 0], fixed: true }); const c = part('cube', geo.box(0.5, 0.5, 0.5), mat.surface('plaster', { color: 0xaa3333 }), { at: [0, 0.25, 0] }); shot('hero', { subject: c, fill: 0.4 }); look.outdoor({ time: '${time}', ground: { kind: 'grass', y: -0.1 } }); await solve(); }`;
  // The reference: the same scene at dusk.
  const hh = await host.harness(), src = hh.session('cmp-source'); await src.run(better('dusk'));
  const pic = (await (await src.ensurePage()).call('beauty', undefined, 256, true)).png!.replace(/^data:image\/png;base64,/, '');
  const give = (id: string) => { const d = path.join(hh.session(id).dir, 'references'); mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, '1.png'), Buffer.from(pic, 'base64')); };
  // A model that sees: it is done at once, is shown both pictures, changes the light, and is taken at its word when the next round is no nearer.
  // The scene stands already: a new one, for a model that sees, is built in rounds of its own (guided.test.ts).
  give('cmp'); await hh.session('cmp').run('export default function () {}');
  const m = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'arm_run', args: { code: better('noon') } }] } : n === 3 ? { calls: [{ name: 'arm_run', args: { edits: [{ find: "time: 'noon'", replace: "time: 'golden'" }] } }] } : n === 5 ? { calls: [{ name: 'arm_run', args: { edits: [{ find: "fill: 0.4", replace: "fill: 0.41" }] } }] } : { content: 'Done.' }));
  const events: Record<string, unknown>[] = [];
  const r = await drive({ host, client: local(m.fetcher), brief: 'this picture, in 3D', tier: 'T2', session: 'cmp', finishLook: true, flow: 'rounds', user: { answers: {} }, onLog: e => events.push(e) });
  assert.equal(r.passes, true); assert.equal(r.revisions, 4);
  const rounds = events.filter(e => e.event === 'reference-compare').map(e => [e.revision, e.round]);
  assert.deepEqual(rounds, [[2, 1], [3, 2]]);
  const ms = events.filter(e => e.event === 'reference-compare').map(e => Number(e.match)); assert.ok(ms[1] > ms[0] + 3, ms.join(' '));
  // Round one, as the model received it: the report, then two pictures, in a user turn.
  const turn = m.bodies[2].messages.at(-1)!, parts = turn.content as { type: string; text?: string }[];
  assert.equal(turn.role, 'user'); assert.deepEqual(parts.map(p => p.type), ['text', 'image_url', 'image_url', 'image_url']);
  assert.match(parts[0].text!, /^Every check passes on revision 2\. Now compare it with the user's reference picture \(round 1 of 3\)\.\nREFERENCE match \d+ of 100[\s\S]*Three pictures follow, each with a ruler of tenths along its edges: the reference, then revision 2 from camera hero at the reference's shape[\s\S]*Name the three largest differences/);
  // Revision 4 was no nearer than revision 3: no third round, and the run ends.
  assert.equal(r.stop, 'complete'); assert.equal(r.usage.turns, 6);
  // A model that cannot see gets the words alone; with no reference, or outside the app, nothing changes.
  give('cmp-blind');
  const blind = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'arm_run', args: { code: better('day') } }] } : { content: 'Done.' }));
  await drive({ host, client: local(blind.fetcher), brief: 'this picture, in 3D', tier: 'T1', session: 'cmp-blind', finishLook: true, flow: 'rounds' });
  assert.equal(typeof blind.bodies[2].messages.at(-1)!.content, 'string'); assert.match(String(blind.bodies[2].messages.at(-1)!.content), /^Every check passes on revision 1\. Now compare it with the user's reference picture \(round 1 of 3\)\.\nREFERENCE match/); assert.doesNotMatch(String(blind.bodies[2].messages.at(-1)!.content), /pictures follow/);
  give('cmp-plain');
  const plain = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'arm_run', args: { code: better('day') } }] } : { content: 'Done.' }));
  assert.equal((await drive({ host, client: local(plain.fetcher), brief: 'this picture, in 3D', tier: 'T1', session: 'cmp-plain' })).usage.turns, 2);
});

/** The Anthropic API as a stand-in: each answer is sent as the server-sent events of a streamed message. */
function scriptedAnthropic(answer: (body: { messages: { role: string; content: unknown }[]; tools?: { name: string; input_schema: unknown }[]; system?: { type: string; text: string; cache_control?: { type: string } }[]; cache_control?: { type: string }; stream?: boolean }, n: number) => { text?: string; calls?: { name: string; input: unknown }[] }) {
  const bodies: Parameters<typeof answer>[0][] = [];
  const fetcher = (async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)); bodies.push(body);
    const a = answer(body, bodies.length), blocks = [...(a.text ? [{ type: 'text', text: a.text }] : []), ...(a.calls ?? []).map((c, i) => ({ type: 'tool_use', id: `toolu_${bodies.length}_${i}`, name: c.name, input: c.input }))];
    const ev = (type: string, data: Record<string, unknown>) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
    let sse = ev('message_start', { message: { id: `msg_${bodies.length}`, type: 'message', role: 'assistant', model: 'stand-in', content: [], stop_reason: null, stop_sequence: null, // From the second call on, most of the prompt is read from the cache, as in a real tool loop.
      usage: bodies.length === 1 ? { input_tokens: 200, output_tokens: 0 } : { input_tokens: 20, cache_read_input_tokens: 150, cache_creation_input_tokens: 30, output_tokens: 0 } } });
    blocks.forEach((b, index) => {
      sse += ev('content_block_start', { index, content_block: b.type === 'text' ? { type: 'text', text: '' } : { type: 'tool_use', id: (b as { id: string }).id, name: (b as { name: string }).name, input: {} } });
      sse += ev('content_block_delta', { index, delta: b.type === 'text' ? { type: 'text_delta', text: (b as { text: string }).text } : { type: 'input_json_delta', partial_json: JSON.stringify((b as { input: unknown }).input) } });
      sse += ev('content_block_stop', { index });
    });
    sse += ev('message_delta', { delta: { stop_reason: a.calls?.length ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 30 } }) + ev('message_stop', {});
    return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream', 'request-id': 'req_stand_in' } });
  }) as typeof fetch;
  return { fetcher, bodies };
}

test('the Anthropic client: streamed turns, tool results with images, the model\'s own blocks sent back unchanged', async () => {
  const model = scriptedAnthropic((_b, n) => (n === 1 ? { text: 'Building the cube.', calls: [{ name: 'arm_run', input: { code: CUBE(0.25) } }] } : n === 2 ? { calls: [{ name: 'arm_look', input: { sheet: 'overview', size: 128 } }] } : { text: 'A red cube on a grey floor.' }));
  const client = makeClient(parseModel('anthropic:stand-in'), { fetch: model.fetcher });
  assert.equal(client.toolImages, true);
  const r = await drive({ host, client, brief: 'a red cube on a floor', tier: 'T2', session: 'claude' });
  assert.equal(r.stop, 'complete'); assert.equal(r.passes, true); assert.equal(r.usage.turns, 3); assert.equal(r.usage.input, 600); assert.equal(r.usage.looks, 2);   // the run's own picture, and the sheet
  const first = model.bodies[0], last = model.bodies[2];
  assert.equal(first.stream, true); assert.match(first.system![0].text, /Completion|completion is blocked|blocks completion/);
  // Prompt caching: the system prompt is marked, a tool loop asks for automatic caching, and the
  // prompt's size is counted whole, with what the cache served and stored kept apart for pricing.
  assert.deepEqual(first.system![0].cache_control, { type: 'ephemeral' }); assert.deepEqual(first.cache_control, { type: 'ephemeral' });
  assert.equal(r.usage.cacheRead, 300); assert.equal(r.usage.cacheWrite, 60);
  // A single call with no tools marks the system prompt only: there is no conversation to cache.
  const one = scriptedAnthropic(() => ({ text: 'hello' })), turn = await makeClient(parseModel('anthropic:stand-in'), { fetch: one.fetcher }).chat({ system: 'Be brief.', messages: [{ role: 'user', parts: [{ type: 'text', text: 'hi' }] }] });
  assert.equal(one.bodies[0].cache_control, undefined); assert.deepEqual(turn.usage, { input: 200, output: 30, cacheRead: 0, cacheWrite: 0 });
  assert.ok(first.tools!.every(t => (t.input_schema as { type: string }).type === 'object')); assert.doesNotMatch(JSON.stringify(first.tools), /"session"/);
  // Turn 1's blocks come back as the model sent them; each result answers its call; the image rides in the tool result.
  const [, a1, u1, a2, u2] = last.messages as { role: string; content: { type: string; id?: string; tool_use_id?: string; content?: { type: string }[] }[] }[];
  assert.deepEqual(a1.content.map(b => b.type), ['text', 'tool_use']); assert.equal(u1.content[0].tool_use_id, a1.content[1].id);
  assert.equal(a2.content[0].type, 'tool_use'); assert.deepEqual(u2.content[0].content!.map(b => b.type), ['text', 'image']);
  assert.equal(last.messages.length, 5);
});

test('old tool results are shortened to fit a small context; the brief and the latest turns are kept', () => {
  const big = 'x'.repeat(14000);
  const msgs: Message[] = [{ role: 'user', parts: [{ type: 'text', text: 'Brief: a desk' }] }];
  for (let i = 0; i < 8; i++) msgs.push({ role: 'assistant', text: '', calls: [{ id: `c${i}`, name: 'arm_run', args: { code: big } }] }, { role: 'tool', id: `c${i}`, name: 'arm_run', parts: [{ type: 'text', text: big }] });
  const fit = fitContext(msgs, 30000);
  assert.equal(fit.length, msgs.length);
  assert.deepEqual(fit[0], msgs[0]);
  assert.match((fit[2] as { parts: { text: string }[] }).parts[0].text, /an earlier result, dropped to save space/);
  assert.match(String((fit[1] as unknown as { calls: { args: { code: string } }[] }).calls[0].args.code), /an earlier program/);
  assert.equal((fit.at(-1) as { parts: { text: string }[] }).parts[0].text, big);
  assert.equal((msgs[2] as { parts: { text: string }[] }).parts[0].text, big, 'the original conversation is untouched');
});

test('a real run, 2026-12-20: a long conversation is cut in steps and stays as cut, so what is sent keeps its beginning from one turn to the next', async () => {
  // Each turn adds about 6,000 tokens (a program and its report); the limit is 40,000.
  const pad = '// ' + 'x'.repeat(9000) + '\n';
  const m = scripted((_b, n) => (n <= 16 ? { calls: [{ name: 'arm_run', args: { code: pad + `// revision ${n}\n` + CUBE(0.25) } }] } : { content: 'done' }));
  const events: Record<string, unknown>[] = [];
  const r = await drive({ host, client: local(m.fetcher), brief: 'a red cube on a floor', tier: 'T1', session: 'steps', contextTokens: 40000, onLog: e => events.push(e) });
  assert.equal(r.stop, 'complete'); assert.equal(r.revisions, 16);
  // How many leading messages two requests share word for word.
  const same = (a: OaBody, b: OaBody) => { let k = 0; while (k < a.messages.length && k < b.messages.length && JSON.stringify(a.messages[k]) === JSON.stringify(b.messages[k])) k++; return k; };
  const cuts = events.filter(e => e.event === 'compacted').length, kept: boolean[] = [];
  for (let i = 1; i < m.bodies.length; i++) kept.push(same(m.bodies[i - 1], m.bodies[i]) === m.bodies[i - 1].messages.length);
  // Most turns send everything the last one sent and add to it (the provider's cache matches); only a cut changes the past.
  assert.ok(cuts >= 1 && cuts <= 6, String(cuts)); assert.equal(kept.filter(k => !k).length, cuts, JSON.stringify(kept));
  // After a cut the conversation is well under the limit, the brief is still first, and the newest program is whole.
  for (const e of events.filter(x => x.event === 'compacted')) assert.ok(Number(e.tokens) <= 40000 * 0.75, String(e.tokens));
  const last = m.bodies.at(-1)!; assert.match(String(last.messages[1].content), /^Brief: a red cube on a floor/);
  assert.ok(JSON.stringify(last.messages.slice(-4)).includes('x'.repeat(2000))); assert.ok(JSON.stringify(last.messages.slice(2, 6)).includes('an earlier program, dropped to save space'));
});

test('the doctor writes a tier from what it measures', async () => {
  const able = scripted(b => {
    const user = JSON.stringify(b.messages.at(-1)!.content), sys = String(b.messages[0].content);
    if (b.tools?.[0].function.name === 'record_reading') { const m = /Record this reading: (\w+), (\d+) degrees/.exec(user)!; return { calls: [{ name: 'record_reading', args: { city: m[1], celsius: Number(m[2]) } }] }; }
    if (/scene description/.test(sys)) return { content: JSON.stringify({ parts: [{ id: 'ball', shape: 'sphere', size: [0.1], color: '#ff0000' }] }) };
    if (/code word/.test(sys)) return { content: /The code word is (kestrel-\d+)/.exec(user)![1] };
    return { content: '{"count": 0, "colour": "red"}' };
  });
  const p = await doctor(local(able.fetcher), { toolAttempts: 5, schemaAttempts: 2 });
  assert.equal(p.tier, 'T1'); assert.equal(p.tools.wellFormed, 5); assert.equal(p.schema.valid, 2); assert.equal(p.vision.correct, 0); assert.equal(p.context.tokens, 30000);
  assert.match(p.reasons.join(' '), /it did not read images: text sense only/);
  const weak = scripted(b => (b.tools ? { content: 'I would record it.' } : /code word/.test(String(b.messages[0].content)) ? { content: 'kestrel-2000' } : { content: '{}' }));
  const q = await doctor(local(weak.fetcher), { toolAttempts: 4, schemaAttempts: 2 });
  assert.equal(q.tier, 'T0'); assert.equal(q.tools.wellFormed, 0); assert.equal(q.context.tokens, 2000);
  assert.match(q.reasons.join(' '), /under 90%: it emits scene descriptions/); assert.match(q.reasons.join(' '), /only 0\/2 scene descriptions were valid/);
  // The probe image is a real PNG.
  assert.equal(Buffer.from(squares(3, 'red'), 'base64').subarray(1, 4).toString('ascii'), 'PNG');
});

test('the HTTP facade serves the same tools on this machine, to callers with the token', async () => {
  const f = await startFacade(host);
  try {
    const get = (p: string, headers: Record<string, string> = {}) => fetch(f.url + p, { headers });
    const auth = { authorization: `Bearer ${f.token}` };
    assert.equal((await get('/tools')).status, 401);
    assert.equal((await get('/tools', { authorization: 'Bearer wrong' })).status, 401);
    // A request that names another host (a page elsewhere, rebinding a name to this machine) is refused.
    const other = await new Promise<number>((resolve, reject) => { const u = new URL(f.url); http.get({ hostname: u.hostname, port: u.port, path: '/tools', headers: { ...auth, host: 'evil.example' } }, res => { res.resume(); resolve(res.statusCode!); }).on('error', reject); });
    assert.equal(other, 403);
    const anthropic = await (await get('/tools?shape=anthropic', auth)).json() as { name: string; input_schema: { type: string } }[];
    assert.equal(anthropic.length, 12); assert.equal(anthropic[0].input_schema.type, 'object');
    const openai = await (await get('/tools?shape=openai', auth)).json() as { type: string; function: { name: string } }[];
    assert.deepEqual(openai.map(t => t.function.name), anthropic.map(t => t.name));
    const gemini = await (await get('/tools?shape=gemini', auth)).json() as { functionDeclarations: unknown[] }[];
    assert.equal(gemini[0].functionDeclarations.length, 12);
    const post = async (name: string, body: unknown) => (await fetch(`${f.url}/tools/${name}`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) })).json() as Promise<{ content: { type: string; text?: string }[]; isError?: boolean; error?: string }>;
    assert.match((await post('arm_state', { action: 'open', session: 'http' })).content[0].text!, /session: http/);
    assert.match((await post('arm_run', { session: 'http', code: CUBE(0.25) })).content[0].text!, /GATES 0 fail/);
    assert.equal((await post('arm_run', { session: 'BAD ID', code: 'x' })).isError, true);
    assert.match((await post('arm_nope', {})).content[0].text!, /unknown tool/);
    assert.match((await post('arm_run', '{not json')).error!, /one JSON object/);
    assert.deepEqual(toolSchemas(tools, 'json') instanceof Array, true);
  } finally { await f.close(); }
});
