// The evaluation's conditions, the oracle on programs and on pages the harness did not
// build, blind voting, and the report (docs/evaluation.md). Every model
// here is a scripted stand-in: no test calls a real one.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHost, type Host } from '../src/host/tools.ts';
import { makeClient, parseModel } from '../src/host/models.ts';
import { firstHtml } from '../src/eval/generic.ts';
import { judge, parseHidden } from '../src/eval/oracle.ts';
import { runOne, type EvalBrief } from '../src/eval/run.ts';
import { plan, runMatrix, collect, project, loadBriefs, loadHidden, entriesFrom, rolesOf, costOf, type ModelEntry } from '../src/eval/matrix.ts';
import { planPairs, serveVotes, readVotes, outcomes, share, ratings, wilson, machineVotes, agreement, votable, type Entry } from '../src/eval/votes.ts';
import { scriptedAnswers } from '../src/host/driver.ts';
import { findings, reportText, factAccuracy, factScores } from '../src/eval/report.ts';
import { decodePng, similarity } from '../src/eval/png.ts';
import { png } from '../src/host/doctor.ts';
import { ROOT } from '../src/host/server.ts';

let host: Host, work: string;
before(() => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-eval-')); host = createHost({ workDir: path.join(work, 'harness') }); });
after(async () => { await host.stop(); rmSync(work, { recursive: true, force: true }); });

type OaBody = { messages: { role: string; content: unknown }[]; tools?: { function: { name: string } }[] };
function scripted(answer: (body: OaBody, n: number) => { content?: string; calls?: { name: string; args: unknown }[] }) {
  const bodies: OaBody[] = [];
  const fetcher = (async (_u: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as OaBody; bodies.push(body);
    const a = answer(body, bodies.length);
    return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: a.content ?? null, tool_calls: a.calls?.map((c, i) => ({ id: `call_${bodies.length}_${i}`, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })) }, finish_reason: a.calls ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 1000, completion_tokens: 200 } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { fetcher, bodies, client: makeClient(parseModel('openai:stand-in@http://127.0.0.1:9/v1'), { fetch: fetcher }) };
}

/** A page as a model in condition A or B would write it: its own renderer, scene and frame loop. */
const PAGE = (cubeY: number, extra = '') => `<!doctype html><html><head><title>scene</title><style>body{margin:0}</style></head><body>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(innerWidth, innerHeight); document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x223344);
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 100); camera.position.set(3, 2, 4); camera.lookAt(0, 0.5, 0);
new OrbitControls(camera, renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
const floor = new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, 6), new THREE.MeshStandardMaterial({ color: 0x777777 })); floor.name = 'floor'; floor.position.y = -0.05; scene.add(floor);
const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xcc3333 })); cube.name = 'cube'; cube.position.y = ${cubeY}; scene.add(cube);
window.state = { cube: { lit: false } };
renderer.domElement.addEventListener('click', e => { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera); if (r.intersectObject(cube).length) { window.state.cube.lit = !window.state.cube.lit; cube.material.color.set(window.state.cube.lit ? 0xffee88 : 0xcc3333); } });
${extra}
const clock = new THREE.Clock();
function frame() { requestAnimationFrame(frame); cube.rotation.y = clock.getElapsedTime(); renderer.render(scene, camera); }
frame();
</script></body></html>`;
const PROGRAM = (cubeY: number) => `import * as THREE from 'three';
export default function (arm) {
  const f = new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, 6), new THREE.MeshStandardMaterial({ color: 0x777777 })); f.name = 'floor'; f.position.y = -0.05; arm.scene.add(f);
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xcc3333 })); m.name = 'cube'; m.position.y = ${cubeY}; arm.scene.add(m);
  arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
  const c = new THREE.PerspectiveCamera(45, 1, 0.1, 100); c.position.set(3, 2, 4); c.lookAt(0, 0.5, 0); arm.camera('hero', c);
}`;
const BRIEF: EvalBrief = { id: 'cube', kind: 'object', seed: 3, text: 'A red cube resting on a floor. Name them cube and floor.' };
const BUDGET = { maxTurns: 8, maxMinutes: 5, maxTokens: 200000 };
const HIDDEN = parseHidden([{ type: 'present', id: 'cube' }, { type: 'count', prefix: 'cube', n: 1 }, { type: 'visible', id: 'cube', minFrame: 0.01 }, { type: 'present', id: 'lamp' }]);

test('the oracle measures a page the harness did not build: the scene it draws, its motion and its clicks', async () => {
  const h = await host.harness(), dir = path.join(work, 'oracle'); mkdirSync(dir, { recursive: true });
  const file = (name: string, body: string) => { const f = path.join(dir, name); writeFileSync(f, body); return f; };
  // A sound page: it runs, nothing floats, and the hidden claims that are true verify.
  const good = await judge(h, { kind: 'page', file: file('good.html', PAGE(0.5)) }, { seed: 3, out: path.join(dir, 'good'), seconds: 4, frames: true, hidden: [...HIDDEN, ...parseHidden([{ type: 'animates', id: 'cube', channel: 'rotation' }, { type: 'animates', id: 'floor' }, { type: 'responds', click: 'cube', state: 'cube.lit', becomes: true }, { type: 'state', path: 'cube.lit', equals: false }])] });
  assert.equal(good.runs, true, good.error); assert.equal(good.objects, 2); assert.equal(good.physical.any, false, JSON.stringify(good.messages));
  assert.deepEqual(good.hidden!.results.map(r => [r.claim, r.ok]), [['present(cube)', true], ['count(cube, 1)', true], ['visible(cube)', true], ['present(lamp)', false], ['state(cube.lit = false)', true], ['animates(cube)', true], ['animates(floor)', false], ['responds(click cube -> cube.lit = true)', true]]);
  assert.ok(existsSync(path.join(dir, 'good', 'overview.png')) && existsSync(path.join(dir, 'good', 'frame-2.png')));
  assert.deepEqual(good.views, ['overview.png', 'frame-1.png', 'frame-2.png', 'frame-3.png']);
  // The same faults the harness catches in a program are caught in a page: a floating cube, a sunk one.
  const floating = await judge(h, { kind: 'page', file: file('float.html', PAGE(2)) }, { seed: 3, out: path.join(dir, 'float') });
  assert.equal(floating.physical.floating, true); assert.match(floating.messages.supported, /cube/);
  const sunk = await judge(h, { kind: 'page', file: file('sunk.html', PAGE(0.2)) }, { seed: 3, out: path.join(dir, 'sunk') });
  assert.equal(sunk.physical.interpenetration, true);
  // A page that throws, one that draws nothing and one that reaches for the network do not run.
  const broken = await judge(h, { kind: 'page', file: file('broken.html', PAGE(0.5, 'undefinedFunction();')) }, { seed: 3, out: path.join(dir, 'broken') });
  assert.equal(broken.runs, false); assert.match(broken.error!, /undefinedFunction/);
  const blank = await judge(h, { kind: 'page', file: file('blank.html', '<html><body><p>hello</p></body></html>') }, { seed: 3, out: path.join(dir, 'blank') });
  assert.equal(blank.runs, false); assert.match(blank.error!, /drew no three\.js scene/);
  const cdn = await judge(h, { kind: 'page', file: file('cdn.html', '<html><body><script type="module">import * as THREE from "https://unpkg.com/three@0.160.0/build/three.module.js";</script></body></html>') }, { seed: 3, out: path.join(dir, 'cdn') });
  assert.equal(cdn.runs, false); assert.match(cdn.notes.join(' '), /from the network, which is blocked: https:\/\/unpkg\.com/);
  // A program is judged the same way, with the hidden claims added after it has built its scene.
  const program = await judge(h, { kind: 'program', file: file('good.js', PROGRAM(0.5)) }, { seed: 3, out: path.join(dir, 'program'), hidden: HIDDEN });
  assert.equal(program.runs, true); assert.equal(program.physical.any, false); assert.equal(program.hidden!.verified, 3); assert.equal(program.hidden!.total, 4);
  // A still gets the sheet alone; frames are saved only when the brief asks for motion, the same for a page and a program.
  assert.deepEqual(program.views, ['overview.png']); assert.deepEqual(floating.views, ['overview.png']);
  assert.deepEqual((await judge(h, { kind: 'program', file: file('good.js', PROGRAM(0.5)) }, { seed: 3, out: path.join(dir, 'pframes'), frames: true })).views, ['overview.png', 'frame-1.png', 'frame-2.png', 'frame-3.png']);
  assert.equal((await judge(h, { kind: 'program', file: file('float.js', PROGRAM(2)) }, { seed: 3, out: path.join(dir, 'pfloat') })).physical.floating, true);
  assert.throws(() => parseHidden([{ type: 'present', id: 'Bad Id' }]), /hidden claims\[0\]: id must be an object id/);
  assert.equal(firstHtml('Here it is:\n```html\n<!doctype html><html><body>x</body></html>\n```\nDone.'), '<!doctype html><html><body>x</body></html>');
});

test('conditions A to E: what each gives the model, and what each run leaves behind', async () => {
  const out = (c: string) => path.join(work, 'cond', c);
  // A: one reply, no tools.
  const a = scripted(() => ({ content: '```html\n' + PAGE(0.5) + '\n```' }));
  const ra = await runOne({ host, client: a.client, brief: BRIEF, condition: 'A', out: out('A'), budget: BUDGET, sees: true });
  assert.equal(ra.output!.kind, 'page'); assert.equal(ra.usage.turns, 1); assert.equal(a.bodies[0].tools, undefined);
  assert.match(String(a.bodies[0].messages[0].content), /An import map is provided/);
  // B: run the page, read errors, look, stop when it runs.
  const b = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'run_page', args: { html: PAGE(0.5, 'undefinedFunction();') } }] } : n === 2 ? { calls: [{ name: 'run_page', args: { html: PAGE(2) } }] } : n === 3 ? { calls: [{ name: 'screenshot', args: {} }] } : { content: 'done' }));
  const rb = await runOne({ host, client: b.client, brief: BRIEF, condition: 'B', out: out('B'), budget: BUDGET, sees: true });
  assert.deepEqual(b.bodies[0].tools!.map(t => t.function.name), ['run_page', 'screenshot']);
  assert.equal(rb.ended, 'passing'); assert.equal(rb.firstPassingTurn, 2); assert.equal(rb.usage.looks, 1);
  // B never hears that the cube floats: it is told only that the page ran.
  const told = b.bodies[2].messages.filter(m => m.role === 'tool').map(m => String(m.content));
  assert.match(told[0], /Errors:\n.*undefinedFunction/); assert.match(told[1], /^The page ran with no errors and drew 2 objects\.$/);
  assert.match(readFileSync(rb.output!.file, 'utf8'), /cube\.position\.y = 2/);
  // C: programs and the SDK's docs, but still only errors; the solver is refused.
  const c = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'docs', args: { topic: 'relations' } }, { name: 'docs', args: { topic: 'shapes' } }] } : n === 2 ? { calls: [{ name: 'run', args: { code: `export default async function (arm) { const { part, shapes, rel, solve } = arm.sdk; const a = part('a', shapes.box(1, 1, 1)); const b = part('b', shapes.box(1, 1, 1)); rel.on(a, b); await solve(); }` } }] } : n === 3 ? { calls: [{ name: 'run', args: { code: PROGRAM(2) } }] } : { content: 'done' }));
  const rc = await runOne({ host, client: c.client, brief: BRIEF, condition: 'C', out: out('C'), budget: BUDGET, sees: false });
  assert.deepEqual(c.bodies[0].tools!.map(t => t.function.name), ['run', 'docs']);
  const toldC = c.bodies[3].messages.filter(m => m.role === 'tool').map(m => String(m.content));
  assert.match(toldC[0], /no such topic in this run/); assert.match(toldC[1], /^shapes/); assert.match(toldC[2], /Errors:\n.*rel\.on is not available in this run/); assert.match(toldC[3], /^The program ran with no errors and built 2 objects\.$/);
  assert.equal(rc.output!.kind, 'program'); assert.equal(rc.ended, 'passing');
  // The switch is fixed for the run: a program cannot turn the solver back on.
  const off = (await host.harness()).session(); off.hands = false;
  const sly = await off.run(`export default async function (arm) { arm.hands = true; const { part, shapes, rel, solve } = arm.sdk; rel.on(part('a', shapes.box(1, 1, 1)), part('b', shapes.box(1, 1, 1))); await solve(); }`);
  assert.match(sly.gates.find(g => g.gate === 'runs')!.message!, /read only|read-only/); await off.close();
  // D: the digest and the gates, without the hands; a floating cube is now reported and must be fixed.
  const d = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'arm_run', args: { code: PROGRAM(2) } }] } : n === 2 ? { content: 'done' } : n === 3 ? { calls: [{ name: 'arm_run', args: { code: PROGRAM(0.5) } }] } : { content: 'done' }));
  const rd = await runOne({ host, client: d.client, brief: BRIEF, condition: 'D', out: out('D'), budget: BUDGET, sees: false });
  const dTools = d.bodies[0].tools!.map(t => t.function.name);
  assert.ok(dTools.includes('arm_check') && dTools.includes('arm_sense') && !dTools.includes('arm_solve') && !dTools.includes('arm_judge') && !dTools.includes('arm_look'));
  assert.match(String(d.bodies[0].messages[0].content), /the solver is not available/);
  assert.match(String(d.bodies[2].messages.at(-1)!.content), /Not finished: revision 1 fails supported/);
  assert.equal(rd.ended, 'passing'); assert.equal(rd.firstPassingTurn, 2);
  // E: the hands are back.
  const e = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'arm_run', args: { code: `export default async function (arm) { const { part, shapes, mat, rel, solve, shot, light } = arm.sdk; const f = part('floor', shapes.box(6, 0.1, 6), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true }); const c = part('cube', shapes.box(1, 1, 1), mat.pbr({ color: '#cc3333' }), { at: [0, 2, 0] }); rel.on(c, f); shot('hero', { subject: c }); light.rig('key-fill'); await solve(); }` } }] } : { content: 'done' }));
  const re = await runOne({ host, client: e.client, brief: BRIEF, condition: 'E', out: out('E'), budget: BUDGET, sees: false });
  assert.ok(e.bodies[0].tools!.map(t => t.function.name).includes('arm_solve')); assert.equal(re.ended, 'passing');
  for (const r of [ra, rb, rc, rd, re]) assert.ok(existsSync(path.join(out(r.condition), 'run.json')) && existsSync(path.join(out(r.condition), 'transcript.jsonl')));
});

test('the pilot\'s matrix: its cells, a run that resumes, the oracle on every output and a cost projection', async () => {
  const { briefs, real } = loadBriefs(path.join(ROOT, 'eval', 'briefs.json'));
  assert.equal(briefs.length, 12); assert.equal(real.length, 3);
  const models: ModelEntry[] = [{ role: 'top', model: 'anthropic:top', sees: true, priceIn: 5, priceOut: 25 }, { role: 'mid', model: 'anthropic:mid', sees: true, priceIn: 3, priceOut: 15 }, { role: 'local', model: 'openai:vis@http://127.0.0.1:11434/v1', sees: true }, { role: 'text', model: 'openai:txt@http://127.0.0.1:11434/v1', sees: false }];
  const cells = plan(briefs, real, models);
  // The eval plan's counts: 144 at B, D, E and F; 36 at A; 12 at C; 12 for the text-only model; 18 on the real subjects.
  const n = (f: (c: (typeof cells)[number]) => boolean) => cells.filter(f).length;
  assert.equal(n(c => ['B', 'D', 'E', 'F'].includes(c.condition) && c.model.role !== 'text' && c.brief.kind !== 'real'), 144);
  assert.equal(n(c => c.condition === 'A'), 36); assert.equal(n(c => c.condition === 'C'), 12); assert.equal(n(c => c.model.role === 'text'), 12); assert.equal(n(c => c.brief.kind === 'real'), 18);
  assert.equal(cells.length, 222);
  // A small matrix on stand-ins: two models, conditions A and B, one brief.
  const root = path.join(work, 'matrix'), two = [models[0], models[1]];
  const small = [BRIEF].flatMap(brief => two.flatMap(model => (['A', 'B'] as const).map(condition => ({ brief, model, condition, pre: false }))));
  // One client serves a model's every cell, so the stand-in answers from the conversation it is shown, not from a count of calls.
  const clientFor = (m: ModelEntry) => scripted(b => (b.tools ? (b.messages.some(x => x.role === 'tool') ? { content: 'done' } : { calls: [{ name: 'run_page', args: { html: PAGE(m.role === 'top' ? 0.5 : 2) } }] }) : { content: PAGE(m.role === 'top' ? 0.5 : 2) })).client;
  const lines: string[] = [];
  const first = await runMatrix({ host, root, cells: small, config: { models: two, caps: BUDGET }, clientFor, limit: 3, onCell: l => lines.push(l), hidden: { cube: { claims: [{ type: 'present', id: 'cube' }] } } });
  assert.deepEqual(first, { ran: 3, judged: 3, skipped: 0 });
  const rows1 = collect(root, two), p = project(small, rows1, two);
  assert.equal(p.remaining, 1); assert.match(p.lines.join('\n'), /anthropic:mid B: 1 cells to run, none measured yet/); assert.equal(p.dollars, null);
  const second = await runMatrix({ host, root, cells: small, config: { models: two, caps: BUDGET }, clientFor, hidden: { cube: { claims: [{ type: 'present', id: 'cube' }] } } });
  assert.deepEqual(second, { ran: 1, judged: 1, skipped: 3 });
  const rows = collect(root, two);
  assert.equal(rows.length, 4); assert.ok(rows.every(r => r.verdict && r.verdict.hidden!.verified === 1));
  // The oracle, not the run, says the mid-tier model's cube floats.
  assert.deepEqual(rows.map(r => [r.role, r.condition, r.verdict!.physical.floating]).sort(), [['mid', 'A', true], ['mid', 'B', true], ['top', 'A', false], ['top', 'B', false]]);
  const all = project(small, rows, two); assert.equal(all.remaining, 0); assert.equal(all.dollars, 0);
  // Condition F is not run for a model that reads no images: it would be its E under another name.
  const skipped: string[] = [];
  assert.deepEqual(await runMatrix({ host, root, cells: [{ brief: BRIEF, model: models[3], condition: 'F', pre: false }], config: { models, caps: BUDGET }, clientFor, onCell: l => skipped.push(l) }), { ran: 0, judged: 0, skipped: 0 });
  assert.match(skipped[0], /cube · openai:txt@http:\/\/127\.0\.0\.1:11434\/v1 · F: skipped \(condition F needs a model that reads images\)/);
});

test('blind voting: pairs the hypotheses need, sides hidden and shuffled, votes fitted and counted', async () => {
  const dir = path.join(work, 'votes'); mkdirSync(dir, { recursive: true });
  const img = (name: string, v: number) => { writeFileSync(path.join(dir, name), Buffer.from(png(16, 16, (x, y) => [v, (x * 16) % 256, (y * 16) % 256]), 'base64')); return path.join(dir, name); };
  const entries: Entry[] = [];
  for (const brief of ['lamp', 'fox', 'bike', 'study', 'street', 'clock']) for (const [model, conditions] of [['top', ['B', 'D', 'E', 'F']], ['mid', ['B', 'D', 'E', 'F']]] as [string, string[]][]) for (const condition of conditions) entries.push({ brief, model, condition, images: [img(`${brief}-${model}-${condition}.png`, entries.length)] });
  const pairs = planPairs(entries, { top: 'top', mid: 'mid' }, 7);
  // Per brief: H2, H3 at B and at F, and H4 and H5 for each of two models.
  assert.equal(pairs.length, 6 * 7); assert.equal(pairs.filter(p => p.hypothesis === 'H2').length, 6);
  assert.ok(pairs.some(p => p.aLeft) && pairs.some(p => !p.aLeft));
  assert.deepEqual(planPairs(entries, { top: 'top', mid: 'mid' }, 7).map(p => [p.id, p.aLeft]), pairs.map(p => [p.id, p.aLeft]));
  const votesFile = path.join(dir, 'votes.jsonl'), server = await serveVotes({ pairs, briefs: { lamp: 'A desk lamp.' }, votesFile });
  try {
    const key = new URL(server.url).search, base = server.url.split('?')[0];
    assert.equal((await fetch(base)).status, 403);
    const page = await (await fetch(server.url)).text();
    assert.match(page, /Model and condition are hidden/);
    // The voter sees a question, the brief and two images under random names: nothing names a model or a condition.
    const votedA: string[] = [];
    for (let k = 0; k < pairs.length; k++) {
      const p = await (await fetch(`${base}pair${key}`)).json() as { token: string; question: string; left: string[]; right: string[]; total: number; voted: number };
      assert.doesNotMatch(JSON.stringify(p), /top|mid|"[A-F]"|\.png/); assert.equal(p.voted, k);
      assert.equal((await fetch(`${base}${p.left[0]}${key}`)).headers.get('content-type'), 'image/png');
      // This voter always prefers the hypothesis's expected side for H2, and the left side otherwise.
      const pair = pairs[k], choice = pair.hypothesis === 'H2' ? (pair.aLeft ? 'left' : 'right') : 'left';
      if (pair.hypothesis === 'H2') votedA.push(pair.id);
      assert.equal((await fetch(`${base}vote${key}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pair: p.token, choice }) })).status, 200);
    }
    assert.deepEqual(await (await fetch(`${base}pair${key}`)).json(), { done: true });
    assert.equal((await fetch(`${base}vote${key}`, { method: 'POST', body: JSON.stringify({ pair: 'nope', choice: 'left' }) })).status, 400);
  } finally { await server.close(); }
  const votes = readVotes(votesFile), results = outcomes(pairs, votes);
  assert.equal(votes.length, pairs.length);
  assert.deepEqual(share(pairs, results, 'H2'), { wins: 6, n: 6, share: 1, interval: wilson(6, 6), walkovers: 0 });
  // A side that did not run loses without a vote, and no one is shown that pair; two that did not run make no pair.
  const none = (e: Entry): Entry => ({ ...e, images: [] }), lamp = entries.filter(e => e.brief === 'lamp');
  const withFailure = planPairs(lamp.map(e => (e.model === 'top' && e.condition === 'B' ? none(e) : e.condition === 'D' ? none(e) : e.model === 'mid' && e.condition === 'E' ? none(e) : e)), { top: 'top', mid: 'mid' }, 7);
  const walk = Object.fromEntries(withFailure.map(p => [`${p.hypothesis} ${p.a.model}`, p.walkover ?? 'vote']));
  assert.deepEqual(walk, { 'H2 mid': 'a', 'H3-B top': 'b', 'H3-F top': 'vote', 'H4 top': 'a', 'H5 top': 'vote', 'H5 mid': 'a' });
  assert.equal(votable(withFailure).length, 2);
  const decided = outcomes(withFailure, [{ pair: withFailure.find(p => p.walkover)!.id, choice: 'tie', at: '' }]);
  assert.deepEqual(share(withFailure, decided, 'H2'), { wins: 1, n: 1, share: 1, interval: wilson(1, 1), walkovers: 1 }); assert.equal(share(withFailure, decided, 'H3-B').wins, 0);
  const r = ratings(pairs, results);
  assert.ok(r.length >= 4 && r.every(x => Number.isFinite(x.rating)) && Math.abs(r.reduce((s, x) => s + x.rating, 0)) < 1e-6);
  assert.ok(wilson(6, 6)[0] > 0.5 && wilson(0, 0)[1] === 1);
});

test('the report marks each hypothesis held, failed or short of data, and never guesses', async () => {
  const a = decodePng(Buffer.from(png(40, 20, x => (x < 20 ? [255, 255, 255] : [0, 0, 0])), 'base64')), b = decodePng(Buffer.from(png(40, 20, x => (x < 20 ? [0, 0, 0] : [255, 255, 255])), 'base64'));
  assert.equal(a.width, 40); assert.ok(similarity(a, a) > 0.99 && similarity(a, b) < -0.99);
  const row = (brief: string, role: 'top' | 'mid', condition: 'B' | 'D', floating: boolean, first: number | null = 3) => ({ brief, model: role, role, condition, pre: false, dir: `/nowhere/${brief}/${role}/${condition}`,
    run: { brief, model: role, condition, pre: false, stop: 'complete' as const, output: null, ended: 'passing' as const, firstPassingTurn: first, usage: { turns: 5, input: 9000, output: 1000, cacheRead: 6000, cacheWrite: 1000, toolCalls: 4, malformedCalls: 0, looks: 1, minutes: 2 } },
    verdict: { kind: 'program' as const, runs: true, objects: 3, gates: { runs: true, supported: !floating }, failing: floating ? ['supported'] : [], messages: {}, physical: { interpenetration: false, floating, disconnected: false, offscreen: false, any: floating }, zfighting: false, views: [], notes: [] } });
  const briefs = ['lamp', 'fox', 'bike', 'study', 'street', 'clock'];
  // Five of six outputs float at B and one of six at D: a fall of 80%.
  const rows = [...briefs.map((x, i) => row(x, 'mid', 'B', i < 5)), ...briefs.map((x, i) => row(x, 'mid', 'D', i < 1))];
  const fs = findings(rows, [], []);
  assert.deepEqual(fs.map(f => [f.id, f.mark]), [['H1', 'held'], ['H2', 'not enough data'], ['H3', 'not enough data'], ['H4', 'not enough data'], ['H5', 'not enough data'], ['H6', 'not enough data'], ['H7', 'not enough data'], ['H8', 'held']]);
  assert.match(fs[0].numbers, /83% at B, 17% at D, a fall of 80%/);
  // Too few outputs and nothing is marked; no fall at all and it fails.
  assert.equal(findings(rows.slice(0, 3), [], [])[0].mark, 'not enough data');
  assert.equal(findings([...briefs.map(x => row(x, 'mid', 'B', true)), ...briefs.map(x => row(x, 'mid', 'D', true))], [], [])[0].mark, 'failed');
  const text = reportText({ rows, pairs: [], votes: [], models: [{ role: 'mid', model: 'mid', sees: true, priceIn: 3, priceOut: 15 }] });
  assert.match(text, /^# Armature pilot: results\n\n2 of 8 hypotheses held, 0 failed, 0 fell between their lines and 6 have too little data to mark\./);
  assert.match(text, /This is a pilot: twelve briefs and one seed each can show large effects only/);
  assert.match(reportText({ rows, pairs: [], votes: [], models: [], note: 'A dry run on stand-ins: its numbers say nothing about any model.' }), /^# Armature pilot: results\n\n\*\*A dry run on stand-ins: its numbers say nothing about any model\.\*\*\n\n2 of 8/);
  assert.match(text, /\| mid \| B \| 6 \| 6 \| 0 \| 5 \| 0 \| 0 \| 0 \| no sheet \|/); // Cost: 6 runs of 9,000 prompt tokens (6,000 read from the cache, 1,000 written to it) and 1,000 out.
  // With no cache prices, cached tokens cost as plain input: 6 x (9,000 x $3 + 1,000 x $15) / 1e6 = $0.25.
  assert.match(text, /\| mid \| D \| 6 \| 6 \| 5\.0 \| 3\.0 \| 9000 \| 6000 \| 1000 \| 1\.0 \| 2\.0 \| 0\.25 \|/);
  // With them: 2,000 x $3 + 6,000 x $0.30 + 1,000 x $3.75 + 1,000 x $15 = $0.02655 a run, $0.16 for six.
  const priced = { role: 'mid' as const, model: 'mid', sees: true, priceIn: 3, priceOut: 15, priceCacheRead: 0.3, priceCacheWrite: 3.75 };
  assert.ok(Math.abs(costOf(rows[0].run.usage, priced)! - 0.02655) < 1e-9); assert.equal(costOf(rows[0].run.usage, { priceIn: 3 }), null); assert.equal(costOf({ input: 1e6, output: 0 }, { priceIn: 2, priceOut: 10 }), 2);
  assert.match(reportText({ rows, pairs: [], votes: [], models: [priced] }), /\| mid \| D \| 6 \| 6 \| 5\.0 \| 3\.0 \| 9000 \| 6000 \| 1000 \| 1\.0 \| 2\.0 \| 0\.16 \|/);
  // Hidden facts are compared with the scene by the facts gate's own rule.
  const facts = { objects: [{ id: 'rocket', assembly: 'rocket', min: [0, 0, 0], max: [10, 110, 10] }], contacts: [], penetrations: [], views: [], stage: { ground: true }, spans: { rocket: [10, 10, 110.6] } } as never;
  assert.deepEqual(factAccuracy(facts, [{ slot: 'rocket.overall.height', value: 110.6 }, { slot: 'rocket.overall.height', value: 363, unit: 'ft' }, { slot: 'rocket.overall.diameter', value: 6.6 }, { slot: 'rocket.engine.count', value: 5 }]), { ok: 2, total: 4 });
});

test('pre-production in a run: the scripted user answers the brief\'s questions in one batch', async () => {
  // By question id, then by the subject's kind, then by the detail alone; anything else is left to the default.
  assert.deepEqual(scriptedAnswers([{ id: 'rocket.identity' }, { id: 'pilot.who' }, { id: 'style' }, { id: 'rocket.markings' }], { rocket: 'vehicle', pilot: 'human' }, { 'vehicle.identity': 'Saturn V', who: 'An adult woman', 'rocket.markings': 'No markings', fidelity: 'Detailed' }),
    { 'rocket.identity': 'Saturn V', 'pilot.who': 'An adult woman', 'rocket.markings': 'No markings' });
  const model = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'arm_brief', args: { set: { request: BRIEF.text, subjects: [{ id: 'cube', kind: 'product' }] }, confirm: true } }] } : n === 2 ? { calls: [{ name: 'arm_run', args: { code: PROGRAM(0.5) } }] } : { content: 'done' }));
  const out = path.join(work, 'cond', 'E-pre');
  const r = await runOne({ host, client: model.client, brief: BRIEF, condition: 'E', out, budget: BUDGET, sees: false, pre: { answers: { identity: 'A wooden toy block', style: 'Stylised' } } });
  assert.equal(r.pre, true); assert.equal(r.ended, 'passing');
  assert.ok(model.bodies[0].tools!.map(t => t.function.name).includes('arm_brief'));
  assert.match(String(model.bodies[0].messages[0].content), /A user is available/);
  // The model sees the questions answered at once, and the brief holds the answers as the user's.
  const told = String(model.bodies[1].messages.filter(m => m.role === 'tool')[0].content);
  assert.match(told, /The user was asked and answered:\n cube\.identity: A wooden toy block\n style: Stylised\n fidelity: no view; take the default/);
  assert.match(told, /QUESTIONS none/);
  const transcript = readFileSync(path.join(out, 'transcript.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as { event: string; answers?: Record<string, string> });
  assert.deepEqual(transcript.find(e => e.event === 'user')!.answers, { 'cube.identity': 'A wooden toy block', style: 'Stylised' });
  // Without pre-production the same condition has no brief tool at all.
  const plain = scripted((_b, n) => (n === 1 ? { calls: [{ name: 'arm_run', args: { code: PROGRAM(0.5) } }] } : { content: 'done' }));
  await runOne({ host, client: plain.client, brief: BRIEF, condition: 'E', out: path.join(work, 'cond', 'E-plain'), budget: BUDGET, sees: false });
  assert.ok(!plain.bodies[0].tools!.map(t => t.function.name).includes('arm_brief')); assert.doesNotMatch(String(plain.bodies[0].messages[0].content), /arm_brief/);
});

test('the machine judge sees each pair in both orders, and a side wins only if chosen in both', async () => {
  const dir = path.join(work, 'machine'); mkdirSync(dir, { recursive: true });
  const img = (name: string, v: number) => { const f = path.join(dir, name); writeFileSync(f, Buffer.from(png(8, 8, () => [v, v, v]), 'base64')); return f; };
  const entries: Entry[] = ['lamp', 'fox', 'bike'].flatMap(brief => ['E', 'F'].map(condition => ({ brief, model: 'mid', condition, images: [img(`${brief}-${condition}.png`, condition === 'F' ? 200 : 50)] })));
  const pairs = planPairs(entries, { top: 'top', mid: 'mid' }, 3); assert.equal(pairs.length, 3); assert.ok(pairs.every(p => p.hypothesis === 'H5'));
  // This judge prefers the brighter picture for lamp, always says "first" for fox, and gives no JSON for bike.
  type Shown = { type: string; text?: string; image_url?: { url: string } };
  const judge = scripted(body => {
    const parts = body.messages.at(-1)!.content as Shown[], text = parts.map(p => p.text ?? '').join(' '), pics = parts.filter(p => p.type === 'image_url').map(p => decodePng(Buffer.from(p.image_url!.url.split(',')[1], 'base64')).data[0]);
    if (/desk lamp/.test(text)) return { content: JSON.stringify({ choice: pics[0] > pics[1] ? 'first' : 'second', evidence: 'the brighter one' }) };
    return { content: /fox/.test(text) ? '{"choice":"first","evidence":"always"}' : 'I cannot tell.' };
  });
  const file = path.join(dir, 'machine-votes.jsonl'), briefs = { lamp: 'A desk lamp.', fox: 'A fox.', bike: 'A bike.' };
  const lines: string[] = [];
  const r = await machineVotes({ client: judge.client, pairs, briefs, votesFile: file, onPair: l => lines.push(l) });
  assert.deepEqual({ judged: r.judged, failed: r.failed, skipped: r.skipped }, { judged: 2, failed: 1, skipped: 0 });
  assert.equal(judge.bodies.length, 6);
  // Nothing sent to the judge names a model or a condition.
  assert.doesNotMatch(JSON.stringify(judge.bodies.map(b => (b.messages.at(-1)!.content as Shown[]).filter(p => p.type === 'text'))), /mid|"[EF]"|\.png/);
  const results = outcomes(pairs, readVotes(file)), by = (brief: string) => results.get(pairs.find(p => p.brief === brief)!.id);
  assert.equal(by('lamp'), 1); assert.equal(by('fox'), 0.5); assert.equal(by('bike'), undefined);
  // A second pass judges only what is missing.
  assert.equal((await machineVotes({ client: judge.client, pairs, briefs, votesFile: file })).skipped, 2);
  // Agreement with a person: the same choice on lamp, a different one on fox.
  const human = pairs.filter(p => p.brief !== 'bike').map(p => ({ pair: p.id, choice: (p.aLeft ? 'left' : 'right') as 'left' | 'right', at: '' }));
  assert.deepEqual(agreement(pairs, human, readVotes(file)), { n: 2, agree: 1, share: 0.5 });
  const text = reportText({ rows: [], pairs, votes: human, machine: readVotes(file), models: [] });
  assert.match(text, /## Machine preference \(M4\)\n\nA model judged 2 of the 3 pairs, each in both orders; a side counts only when chosen in both\. It agrees with the person on 1 of the 2 pairs both voted \(50%\)\./);
});

test('what the voting page shows comes from the judged outputs; the hidden sheet stays outside the repository', async () => {
  const root = path.join(work, 'matrix'), models: ModelEntry[] = [{ role: 'top', model: 'anthropic:top', sees: true }, { role: 'mid', model: 'anthropic:mid', sees: true }];
  const rows = collect(root, models), entries = entriesFrom(rows);
  // The matrix test left four judged outputs there, each with an unlabelled sheet (the brief is a still, so no frames).
  assert.equal(entries.length, 4); assert.ok(entries.every(e => e.images.length >= 1 && e.images.every(f => existsSync(f)) && /overview\.png$/.test(e.images[0])));
  assert.deepEqual(rolesOf(models), { top: 'anthropic:top', mid: 'anthropic:mid', local: undefined });
  // Hidden facts are scored from the facts the oracle measured: the cube is 1 m tall and there is one of it.
  const scores = factScores(rows, { cube: { facts: [{ slot: 'cube.overall.height', value: 1 }, { slot: 'cube.overall.height', value: 3 }] } });
  assert.equal(scores.size, 4); assert.ok([...scores.values()].every(s => s.ok === 1 && s.total === 2));
  assert.throws(() => loadHidden(path.join(ROOT, 'eval', 'hidden.json'), ROOT), /inside the repository/);
  assert.equal(loadHidden(undefined, ROOT), undefined);
  const outside = path.join(work, 'hidden.json'); writeFileSync(outside, JSON.stringify({ cube: { claims: [{ type: 'present', id: 'cube' }] } }));
  assert.deepEqual(loadHidden(outside, ROOT), { cube: { claims: [{ type: 'present', id: 'cube' }] } });
});
