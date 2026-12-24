// A guided build: what is read out of a study and a review, a build in rounds on a scripted stand-in
// model, the better picture kept, a deep build, the same through the arm_build tool, and what the harness puts right by itself.
// No test calls a real model.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { jointLines, outlineOf, readJoints, readReview, readStudy, readSubject, shownProgram } from '../src/host/guided.ts';
import { callTool, createHost, createTools, nearestLine, sameButSpaces, type Host, type ToolResult } from '../src/host/tools.ts';
import { makeClient, parseModel } from '../src/host/models.ts';
import { drive } from '../src/host/driver.ts';
import { sectionNames } from '../src/shared/plan.ts';
import { measureLimbs, measuredSetup } from '../src/shared/limbs.ts';
import { wholePng } from '../src/host/png.ts';
import { openRunPage } from '../src/host/page.ts';
import { exportRevision } from '../src/host/export.ts';
import { decodePng } from '../src/eval/png.ts';
import { deepCost, tooSmall } from '../src/shared/deep.ts';
import type { AssistOptions } from '../src/page/assist.ts';

test('a study is read line by line, and what does not hold to the form is passed over', () => {
  const text = 'Here are the parts:\nname | left top right bottom | what it is | detail\n1. Round Hall | 0.1 0.2 0.6 0.5 | a drum in three tiers, #aa3322 | a sign; round windows\n- gate | .3 .8 .7 1 | green leaves | iron bands\nsky\nwall | - | stone |';
  const p = readStudy(text, true).parts; assert.deepEqual(p.map(x => x.name), ['round-hall', 'gate', 'wall']);
  assert.deepEqual(p[0], { name: 'round-hall', what: 'a drum in three tiers, #aa3322', details: ['a sign', 'round windows'], box: [0.1, 0.2, 0.6, 0.5] }); assert.equal(p[2].box, undefined);
  assert.ok(readStudy(text, false).parts.every(x => !x.box), 'a place in a picture nobody has is made up');
  const out = outlineOf({ parts: p }, true); assert.deepEqual(sectionNames(out), ['setup', 'round-hall', 'gate', 'wall', 'finish']); assert.match(out, /== round-hall == 0\.10 0\.20 0\.60 0\.50 : a drum in three tiers, #aa3322; a sign; round windows/);
  const j = readJoints('joints | arms | elR .26 .53 .07, wrR 0.25 .35 .05\njoints | legs | knR .44 1.05 .08, anR .43 1.35\nround-hall | .1 .2 .3 .4 | x'); assert.deepEqual(j.map(l => l.name), ['arms', 'legs']);
  assert.deepEqual(j[0].points[1], { name: 'wrR', at: [0.25, 0.35], thick: 0.05 }); assert.deepEqual(j[1].points[1].at, [0.43, 1.35]); assert.deepEqual(readJoints(jointLines(j)), j);
});

test('a review says which is the better and what is wrong, in the names of the parts', () => {
  const names = ['round-hall', 'gate', 'trees'], r = readReview('BETTER: **2**\nWRONG:\n1. hall | a plain drum | three tiers, each smaller\nNEW lanterns | none hang over the street | a string of twelve\n- lighting | flat | a low sun\ncamera | too high |', names);
  assert.equal(r.better, 2); assert.deepEqual(r.wrong.map(w => [w.part, w.isNew]), [['round-hall', false], ['lanterns', true], ['light', false], ['camera', false]]); assert.equal(r.wrong[0].fix, 'three tiers, each smaller');
  assert.deepEqual(readReview('Both are nice.', names), { better: null, wrong: [] });
});

test('limbs are measured on the picture: the middle and the width of what is there, in order along it', () => {
  const W = 200, H = 100, mask = new Uint8Array(W * H); for (let y = 40; y < 60; y++) for (let x = 20; x < 180; x++) mask[y * W + x] = 1;   // a bar 20 thick, its middle at y .50
  const p = (name: string, x: number, y: number, thick = 0.08) => ({ name, at: [x, y] as [number, number], thick }), [l] = measureLimbs([{ name: 'near fore leg', points: [p('a', 0.2, 0.46), p('c', 0.8, 0.53), p('b', 0.5, 0.42)] }], mask, W, H);
  assert.deepEqual(l.points.map(q => q.name), ['a', '+', 'b', '+', 'c']); for (const q of l.points) { assert.ok(Math.abs(q.at[1] - 0.5) < 0.04, `${q.name} ${q.at}`); assert.ok(Math.abs(q.thick - 0.1) < 0.02, `${q.name} ${q.thick}`); }
  // Read as two edges, it is what lies between them; a person's joints stay as they were read.
  const [t, man] = measureLimbs([{ name: 'trunk', points: [{ ...p('rib', 0.5, 0.5), ends: [[0.5, 0.4], [0.5, 0.6]] }, { ...p('hip', 0.3, 0.5), ends: [[0.3, 0.4], [0.3, 0.6]] }] }, { name: 'arms', points: [p('elR', 0.2, 0.1), p('wrR', 0.3, 0.1)] }], mask, W, H);
  assert.deepEqual(t.points.map(q => +q.thick.toFixed(3)), [0.1, 0.1]); assert.deepEqual(man.points.map(q => q.at), [[0.2, 0.1], [0.3, 0.1]]);
});

test('an edit quoted with other spaces still finds its place, and one that is nowhere is shown the line it came nearest to', () => {
  const p = "const a = 1;\n  add('parapet',\n    geo.frames([], { thick: .2 }), trim);\nconst b = house('x', 4);\nconst c = house('x',  4);";
  assert.equal(sameButSpaces(p, "add('parapet', geo.frames([], { thick: .2 }), trim);"), "add('parapet',\n    geo.frames([], { thick: .2 }), trim);");
  assert.equal(sameButSpaces(p, "house('x', 4);"), null, 'two places'); assert.equal(sameButSpaces(p, 'a = 1'), null, 'too short to be sure'); assert.equal(sameButSpaces(p, "add('parapet', other)"), null);
  assert.equal(nearestLine(p, '    geo.frames([], { thick: .25 }), wood);'), ' The nearest is line 3: geo.frames([], { thick: .2 }), trim);'); assert.equal(nearestLine(p, 'something quite different altogether'), '');
});

test('a long program is shown with the section that is asked for, and what the others define', () => {
  const p = `import * as THREE from 'three';\nexport default async function (arm) {\n  // == setup ==\n  const H = 2;\n  // == hall ==\n  const hall = make(1);\n  hall.add(2);\n  // == gate ==\n  const gate = make(3);\n  gate.add(4);\n  // == finish ==\n  done();\n}`;
  assert.equal(shownProgram(p, 'gate'), p); const s = shownProgram(p, 'gate', 10); assert.match(s, /const H = 2;[\s\S]*const hall = make\(1\);\n {2}\/\* 1 lines of hall not shown \*\/[\s\S]*gate\.add\(4\);[\s\S]*done\(\);/); assert.doesNotMatch(s, /hall\.add/);
});

test('a limit too small for a deep build is said before the run', () => { assert.match(deepCost(), /^about [\d.]+x the tokens, [\d.]+x the time$/); assert.equal(tooSmall(1e9, 1e6), ''); assert.match(tooSmall(200_000, 1e6), /of a large scene takes about .* million tokens and this run may use 200,000/); assert.match(tooSmall(1e9, 10), /turns and this run may take 10/); });

let host: Host, work: string;
before(() => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-guided-')); host = createHost({ workDir: work, files: true }); });
after(async () => { await host.stop(); rmSync(work, { recursive: true, force: true }); });
type Body = { messages: { role: string; content: unknown }[]; tools?: { function: { name: string; parameters: { properties: Record<string, unknown> } } }[] };
const all = (b: Body) => b.messages.map(m => (typeof m.content === 'string' ? m.content : (m.content as { type: string; text?: string }[] ?? []).map(p => p.text ?? `<${p.type}>`).join('\n'))).join('\n');
type Said = { content?: string; call?: [string, unknown]; tokens?: number };
/** A stand-in behind an OpenAI-style endpoint: `eye` answers a question by itself, `hand` a step that has tools. */
function scripted(eye: (n: number, text: string) => string | Said, hand: (n: number, text: string) => Said) {
  const eyes: Body[] = [], hands: Body[] = [];
  const fetcher = (async (_u: unknown, init?: RequestInit) => {
    const b = JSON.parse(String(init!.body)) as Body; let a: Said;
    if (b.tools?.length) { hands.push(b); a = hand(hands.length, all(b)); } else { eyes.push(b); const e = eye(eyes.length, all(b)); a = typeof e === 'string' ? { content: e } : e; }
    return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: a.content ?? '', ...(a.call ? { tool_calls: [{ id: `c${hands.length}`, type: 'function', function: { name: a.call[0], arguments: JSON.stringify(a.call[1]) } }] } : {}) }, finish_reason: a.call ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: a.tokens ?? 100, completion_tokens: 10 } }), { status: 200 });
  }) as typeof fetch;
  return { eyes, hands, client: makeClient(parseModel('openai:m@http://127.0.0.1:9/v1'), { fetch: fetcher }) };
}
const cube = (colour: string, radius = 0) => `  const cube = part('cube-body', geo.box(0.5, 0.5, 0.5, { radius: ${radius} }), mat.surface('plaster', { color: ${colour} }), { at: [0, 0.25, 0] });`;
const SCENE = `export default async function (arm) {
  // == setup ==
  const { part, geo, mat, look, shot, solve } = arm.sdk;
  // == floor == planks; gaps
  part('floor', geo.box(4, 0.1, 4, { radius: 0 }), mat.surface('planks'), { at: [0, -0.05, 0], fixed: true });
  // == cube == a red cube; rounded edges
${cube('0xaa3333')}
  // == finish ==
  shot('hero', { subject: cube, fill: 0.4 }); look.outdoor({ ground: { kind: 'grass', y: -0.1 } }); await solve();
}`;
const STUDY = 'cube | - | a red cube, 0.5 m | rounded edges; a groove\nfloor | - | planks | gaps';
/** Which of two attempts is the new one, told by the order revisions are put in. */
const newer = (now: number, next: number) => ((now * 7 + next * 3) % 2 === 1 ? 1 : 2);

/** What a stand-in's eye sees: which of the two attempts is the later revision is worked out as the harness does, never told. */
const wrong = (n: string) => `WRONG:\n${n} | too plain | rounded edges of 3 cm`;
const FLOOR = "  part('floor', geo.box(4, 0.12, 4, { radius: 0 }), mat.surface('planks'), { at: [0, -0.06, 0], fixed: true });";

test('an ordinary build: studied, three first programs and the best of them, the whole once more, then rounds where what is new has to win twice', async () => {
  const events: Record<string, unknown>[] = [], whole = SCENE.replace(cube('0xaa3333'), cube('0xaa3333', 0.03)), run = (args: unknown): { call: [string, unknown] } => ({ call: ['arm_run', args] });
  // Two plainer first versions lose to the first; the whole once more (4 beside 1) wins twice; a black cube (5 beside 4) wins once and is left out; a thicker floor (6 beside 4) wins twice.
  const won = (a: number, b: number, w: string) => [`BETTER: ${newer(a, b)}\n${w}`, `BETTER: ${3 - newer(a, b)}\n${w}`], lost = (a: number, b: number, w: string) => `BETTER: ${3 - newer(a, b)}\n${w}`;
  const answers = [STUDY, lost(1, 2, wrong('cube')), lost(1, 3, wrong('cube')), ...won(1, 4, wrong('cube')), won(4, 5, wrong('floor'))[0], won(4, 5, wrong('floor'))[0], ...won(4, 6, 'WRONG:')];
  const programs = [run({ code: SCENE }), run({ code: SCENE.replace('0xaa3333', '0x888888') }), run({ code: SCENE.replace('0xaa3333', '0x777777') }), run({ code: whole }), run({ section: 'cube', code: cube('0x111111') }), run({ section: 'floor', code: FLOOR, edits: [{ find: 'fill: 0.4', replace: 'fill: 0.5' }] })];
  const m = scripted(n => answers[n - 1] ?? 'WRONG:', n => programs[n - 1] ?? { content: 'nothing' });
  const r = await drive({ host, client: m.client, brief: 'a red cube on a floor', tier: 'T2', session: 'plain', finishLook: true, flow: 'rounds', budget: { maxTurns: 24 }, onLog: e => events.push(e) });
  assert.equal(r.passes, true); assert.equal(r.revision, 6); assert.equal(r.revisions, 6); assert.equal(r.stop, 'complete');
  // Every question is a conversation of its own, and the first program is asked for with the parts the study found.
  assert.ok([...m.eyes, ...m.hands].every(b => b.messages.length === 2)); assert.match(all(m.hands[0]), /== cube == a red cube, 0\.5 m; rounded edges; a groove[\s\S]*== finish ==/); assert.deepEqual(m.hands[0].tools!.map(t => t.function.name), ['arm_run']);
  // The second first version is asked for by itself: it is told another exists, and is not shown it.
  assert.match(all(m.hands[1]), /Somebody else has made a first version of this already, which you do not see/); assert.doesNotMatch(all(m.hands[1]), /0xaa3333/);
  assert.match(all(m.hands[3]), /A FIRST VERSION STANDS, and somebody who judged its picture said:\n - cube: too plain Instead: rounded edges of 3 cm/);
  assert.match(all(m.hands[4]), /Rebuild cube\.\nSomebody who judged the picture said: too plain\nInstead: rounded edges of 3 cm[\s\S]*The program as it stands:[\s\S]*Reply with arm_run, section: "cube"/);
  // Nobody is told which attempt is the new one.
  assert.match(all(m.eyes[2]), /ATTEMPT 1[\s\S]*<image_url>[\s\S]*ATTEMPT 2/); assert.doesNotMatch(all(m.eyes[2]), /newer|older|revision|arm_run/);
  // The black cube lost: it is gone from the program that later rounds build on.
  const s = (await host.harness()).session('plain'); assert.match(s.program(5), /0x111111/); assert.doesNotMatch(s.program(6), /0x111111/); assert.match(s.program(6), /radius: 0\.03[\s\S]*fill: 0\.5/);
  assert.deepEqual(events.filter(e => e.event === 'review' && e.against).map(e => e.kept).slice(0, 8), [1, 1, 4, 4, 5, 4, 6, 6]); assert.equal(events.find(e => e.event === 'kept')!.revision, 6);
  // The second time the two pictures are the other way round.
  const pair = m.eyes.slice(3, 5).map(b => (b.messages.at(-1)!.content as { type: string; image_url?: { url: string } }[]).filter(x => x.type === 'image_url').map(x => x.image_url!.url)); assert.deepEqual(pair[0], [...pair[1]].reverse()); assert.notEqual(pair[0][0], pair[0][1]);
  assert.ok(events.filter(e => e.event === 'turn').every((e, i) => e.n === i + 1), 'turns are counted through the whole build');
});

test('a program that is only a scrap is sent back, one that fails is mended, and a section that does not run is left as it was', async () => {
  const floats = SCENE.replace('[0, 0.25, 0]', '[0, 0.9, 0]'), mends: string[] = [], firsts: string[] = [];
  const m = scripted(n => (n === 1 ? 'cube | - | red | a groove\nfloor | - | planks | gaps' : 'BETTER: 1\nWRONG:\ncube | too plain | a groove'), (_n, text) => {
    if (/Mend exactly these/.test(text)) { mends.push(text); return { call: ['arm_run', { edits: [{ find: '[0, 0.9, 0]', replace: '[0, 0.25, 0]' }] }] }; }
    if (/A FIRST VERSION STANDS|Somebody else has made a first version/.test(text)) return { content: 'It is fine as it is.' };
    if (/Here you write the first program/.test(text)) { firsts.push(text); return { call: ['arm_run', { code: firsts.length === 1 ? SCENE.split('\n').filter(l => !/cube|floor/.test(l) || /subject/.test(l)).join('\n').replace("subject: cube, ", '') : floats }] }; }
    return { call: ['arm_run', { section: 'cube', code: '  nonsense(' }] }; });
  const r = await drive({ host, client: m.client, brief: 'a red cube on a floor', tier: 'T2', session: 'breaks', finishLook: true, flow: 'rounds', budget: { maxTurns: 24 } });
  assert.equal(firsts.length, 2); assert.match(firsts[1], /not the whole program: it has nothing for cube, floor/); assert.equal(mends.length, 1); assert.match(mends[0], /FAIL supported:/); assert.equal(r.passes, true); assert.equal(r.revision, 3);
  assert.match((await host.harness()).session('breaks').program(r.revision!), /0\.25, 0\]/);
});

test('a build that is left failing a check is mended before it ends', async () => {
  const floats = SCENE.replace('[0, 0.25, 0]', '[0, 0.9, 0]'), events: Record<string, unknown>[] = []; let settling = false;
  const m = scripted(n => (n === 1 ? STUDY : 'WRONG:'), (_n, text) => {
    if (/Here you write the first program/.test(text) && !/Somebody else has made|A FIRST VERSION STANDS/.test(text)) return { call: ['arm_run', { code: floats }] };
    return settling && /Mend exactly these/.test(text) ? { call: ['arm_run', { edits: [{ find: '[0, 0.9, 0]', replace: '[0, 0.25, 0]' }] }] } : { content: 'It is fine as it is.' }; });
  const r = await drive({ host, client: m.client, brief: 'a red cube on a floor', tier: 'T2', session: 'settles', finishLook: true, flow: 'rounds', budget: { maxTurns: 40 }, onLog: e => { events.push(e); if (e.name === 'checks') settling = true; } });
  assert.ok(events.some(e => e.name === 'checks' && e.said === 'supported')); assert.equal(r.passes, true); assert.equal(events.find(e => e.event === 'kept')!.revision, 2);
});

test('a deep build writes more first versions and is judged with the part seen large, and an evaluation gets none of it', async () => {
  const m = scripted((n, t) => (n === 1 ? STUDY : /ATTEMPT 2/.test(t) ? `BETTER: 1\n${wrong('cube')}` : wrong('cube')), (n, t) => (n === 1 ? { call: ['arm_run', { code: SCENE }] } : /A FIRST VERSION STANDS|Somebody else has made a first version/.test(t) ? { content: 'no' } : { call: ['arm_run', /section: "floor"/.test(t) ? { section: 'floor', code: FLOOR } : { section: 'cube', code: cube('0xaa3333', 0.02) }] }));
  const events: Record<string, unknown>[] = []; await drive({ host, client: m.client, brief: 'a red cube on a floor', tier: 'T2', session: 'deep', deep: true, finishLook: true, flow: 'rounds', budget: { maxTurns: 40 }, onLog: e => events.push(e) });
  assert.equal(events.filter(e => e.draft).length, 4); assert.match(all(m.eyes.find(b => /ATTEMPT 2/.test(all(b)))!), /Its cube, large/); const first = events.findIndex(e => e.event === 'part' && e.round); assert.ok(first > 0 && events.findLastIndex(e => e.draft) < first);
  const plain = scripted(() => '', n => (n === 1 ? { call: ['arm_run', { code: SCENE }] } : { content: 'Done.' })); await drive({ host, client: plain.client, brief: 'a red cube on a floor', tier: 'T2', session: 'condition', coach: false });
  assert.equal(plain.eyes.length, 0); assert.ok(plain.hands[0].tools!.some(t => t.function.name === 'arm_look')); assert.ok(!plain.hands[0].tools!.some(t => t.function.name === 'arm_build')); assert.equal((await host.harness()).session('condition').assist, false);
});

test('arm_build leads whoever calls it through the same build, and says what a deep one costs', async () => {
  const tools = createTools(host), t = tools.find(x => x.name === 'arm_build')!; assert.match(t.description, /deep: true makes it a deep build[\s\S]*about [\d.]+x the tokens[\s\S]*off unless the user asks/);
  const said = (r: ToolResult) => r.content.map(c => (c.type === 'text' ? c.text : '<picture>')).join('\n'), go = async (a: Record<string, unknown>) => callTool(tools, 'arm_build', { session: 'led', ...a });
  assert.match(said(await go({ text: 'x' })), /no build of session led is under way/);
  assert.match(said(await go({ request: 'a cube', reference: 'bm90IGEgcG5n' })), /not a whole PNG/);
  // A question first (which pages, what is nearest in the reference book), then the program, written by the pages that were asked for.
  let r = await go({ request: 'a red cube on a floor', deep: true, limits: { turns: 5, tokens: 100_000 } }); assert.match(said(r), /A deep build of a large scene takes about[\s\S]*A QUESTION BY ITSELF[\s\S]*You plan 3D scenes/);
  assert.match(said(await go({ code: SCENE })), /this is a question: answer it in words/);
  r = await go({ text: 'PAGES: things\nLOOK UP: none' }); assert.match(said(r), /A NEW STEP[\s\S]*YOUR INSTRUCTIONS[\s\S]*THE REQUEST: a red cube on a floor/);
  // A page of the reference can be read on the way, and the step stands.
  assert.match(said(await go({ docs: 'describe-things' })), /thing\(id, \{ real, build\(g, mat\)/); assert.match(said(await go({ docs: 'nothing-like-it' })), /there is no page/);
  // The program goes in as code, and what it gives is judged first. A deep build wants more first versions where the first is weak: they are asked for one after another, whoever answers.
  r = await go({ code: SCENE }); assert.match(said(r), /A QUESTION BY ITSELF[\s\S]*You asked for: a red cube on a floor[\s\S]*LIKENESS/);
  r = await go({ text: 'The cube is hardly to be seen.\nLIKENESS: 2\nTHERE: 3\nSOUND: 4\nPICTURE: 2' }); assert.match(said(r), /A NEW STEP[\s\S]*Somebody else has made a version already/);
  r = await go({ stop: true }); assert.match(said(r), /The build is over \(stopped\)\. Session led stands at revision 1, and every check passes[\s\S]*<picture>/); assert.match(said(await go({ request: 'again' })), /already has a scene/);
});

test('the harness puts right what is a hair out, and an export does the same', async () => {
  const s = (await host.harness()).session('hair'), code = `import * as THREE from 'three';
export default async function (arm) {
  // == setup ==
  const { part, geo, mat } = arm.sdk; arm.scene.background = new THREE.Color(0xdddddd); arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x888888, 3));
  // == floor ==
  part('floor', geo.box(900, 0.1, 999, { radius: 0 }), mat.pbr({ color: 0x888888 }), { at: [0, -0.05, -450], fixed: true });
  // == sunk ==
  part('sunk', geo.box(0.6, 0.6, 0.6), mat.pbr({ color: 0xaa3333 }), { at: [-1, 0.292, 0], fixed: true });
  // == high ==
  part('high', geo.box(0.6, 0.6, 0.6), mat.pbr({ color: 0x33aa33 }), { at: [0, 0.306, 0], fixed: true });
  // == post ==
  part('post-stem', geo.box(0.1, 1, 0.1), mat.pbr({ color: 0x3333aa }), { at: [1, 0.5, 0], fixed: true }); part('post-arm', geo.box(0.6, 0.1, 0.1), mat.pbr({ color: 0x3333aa }), { at: [1.3, 0.9, 0], fixed: true });
  // == range ==
  part('range', geo.box(400, 60, 10), mat.pbr({ color: 0x777777 }), { at: [0, 30, -900], fixed: true }); arm.backdrop('range');
  // == finish ==
  const cam = new THREE.PerspectiveCamera(45, 1, 0.05, 100); cam.position.set(0.5, 1.5, 5); cam.lookAt(0, 0.6, 0); arm.camera('hero', cam);
}`;
  const raw = await s.run(code); assert.deepEqual(raw.gates.filter(g => !g.ok).map(g => g.gate).sort(), ['depth-conflict', 'no-overlap', 'supported'], raw.digest); assert.equal(raw.assisted, undefined);
  s.assist = true; const r = await s.run(code); assert.deepEqual(r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), [], r.digest);
  const did = r.assisted!.join('\n'); assert.match(did, /sunk 8\.\d mm out of/); assert.match(did, /high 6\.0 mm down, onto floor/); assert.match(did, /sees as far as 1\d\d\d m now/); assert.match(r.digest, /DONE FOR YOU/);
  const page = await s.ensurePage(), f = await page.call('frozen'); assert.ok(f.moved!.length >= 2); assert.ok(f.grade); assert.equal(f.batch, true);
  // The options are the revision's own: opened again, it is put right again.
  assert.ok((JSON.parse(readFileSync(path.join(s.revisionDir(r.revision), 'run.json'), 'utf8')) as { options: { assist?: AssistOptions } }).options.assist);
});

test('what was built from the ground up is lifted onto the slab laid over it, a count one short is spread, and a busy page is judged by its own work', async () => {
  const h = await host.harness(), s = h.session('slab'), code = `import * as THREE from 'three';
export default async function (arm) {
  // == setup ==
  const { part, geo, mat, look, solve } = arm.sdk; look.outdoor({ time: 'day', ground: 'grass' });
  const c = new THREE.PerspectiveCamera(40, 1, 0.1, 100); c.position.set(2, 2, 7); c.lookAt(0, 0.5, 0); arm.camera('hero', c);
  // == road ==
  part('road', geo.box(5, 0.1, 5, { radius: 0 }), mat.pbr({ color: 0x555555 }), { at: [0, 0.05, 0], fixed: true });
  part('line', geo.box(0.1, 0.01, 3, { radius: 0 }), mat.pbr({ color: 0xffffff }), { at: [1.6, 0.105, 0], fixed: true });
  // == wheels ==
  for (const x of [-0.6, 0.6]) part('wheel-' + (x < 0 ? 'l' : 'r'), geo.box(0.2, 0.5, 0.5), mat.pbr({ color: 0x222222 }), { at: [x, 0.25, 0], fixed: true });
  // == body ==
  part('body', geo.form([{ path: [[-0.5, 0.7, 0], [0, 0.72, 0], [0.5, 0.7, 0]], r: [0.22, 0.24] }]), mat.pbr({ color: 0xaa2222 }), { fixed: true });
  await solve();
}`;
  const raw = await s.run(code); assert.ok(raw.facts, raw.digest); assert.ok(raw.gates.some(g => g.gate === 'no-overlap' && !g.ok && /road/.test(g.message ?? '')), raw.digest);
  const t = h.session('slab-on'); t.assist = true; const r = await t.run(code); assert.ok(!/road/.test(r.gates.filter(g => !g.ok).map(g => g.message).join()), r.digest); assert.match(r.assisted!.join('\n'), /stood on the slab what was built from the ground under it: .*wheel-.* 100 mm up, out of road/);
  const low = (id: string) => r.facts!.objects.find(o => o.id === id)!.min[1]; assert.ok(Math.abs(low('wheel-l') - 0.1) < 0.002); assert.ok(low('body') > 0.5); assert.ok(Math.abs(low('line') - 0.1) < 0.002, 'what lies on the slab stays');
  // A page at work is stopped after so much work, one that waits for nothing at the limit; a machine that is busy with other things does not shorten it.
  const timed = async (ms: number, body: string) => { const p = await openRunPage(h.launched.browser, h.server.origin), url = `/p/${body.length.toString(16).padStart(32, '0')}/program.js`; h.server.put(url, `export default async function (arm) { ${body} }`); const from = Date.now(); try { await p.timed(ms, 'load', url, 1, null, {}); return { late: false, ms: Date.now() - from }; } catch (e) { return { late: (e as Error).name === 'TimeoutError', ms: Date.now() - from }; } finally { void p.close().catch(() => {}); } };
  const [waits, spins] = await Promise.all([timed(700, 'await new Promise(() => {});'), timed(700, 'for (;;);')]); assert.ok(waits.late && spins.late); assert.ok(waits.ms < 5000 && spins.ms < 8000, JSON.stringify([waits, spins]));
});

test('the thing asked for is large in its own picture, and hips read at the edge of a picture that ends at the chest are put below it', async () => {
  assert.deepEqual(readSubject('body | - | x | y\nsubject | Body, wheels', ['body', 'wheels', 'road']), ['body', 'wheels']); assert.deepEqual(readSubject('subject | all', ['a', 'b']), []); assert.deepEqual(readSubject('a | - | b | c', ['a']), []); assert.deepEqual(readStudy('subject | body, wheels | x', false).parts, []);
  const h = await host.harness(), s = h.session('toy'), code = (x: number) => `import * as THREE from 'three';
export default async function (arm) {
  // == setup ==
  const { part, geo, mat, look } = arm.sdk; look.outdoor({ time: 'day', ground: 'grass' });
  const c = new THREE.PerspectiveCamera(40, 1, 0.1, 400); c.position.set(${x}, 6, 24); c.lookAt(0, 0.5, 0); arm.camera('hero', c);
  // == toy ==
  part('toy', geo.box(2, 1, 1), mat.pbr({ color: 0xaa2222 }), { at: [0, 0.5, 0], fixed: true });
  // == posts ==
  for (const k of [-6, 6]) part('posts-' + (k + 6), geo.box(0.3, 2, 0.3), mat.pbr({ color: 0x888888 }), { at: [k, 1, 0], fixed: true });
}`, size = async () => { const b = (await (await s.ensurePage()).call('places', [{ name: 'toy' }])).toy!; return Math.max(b[2] - b[0], b[3] - b[1]); };
  s.assist = true; await s.run(code(8)); assert.ok(await size() < 0.3, 'nobody said what the subject is: left as it is');
  s.subject = ['toy']; const r = await s.run(code(8)); assert.match(r.assisted!.join('\n'), /camera "hero" moved in: what was asked for took up 1\d% of the picture/); assert.ok(Math.abs(await size() - 0.64) < 0.03); assert.ok(r.ok, r.digest);
  // Later, by hand: another colour keeps the view, another place for the camera is what was asked for.
  s.assist = false; await s.run(code(8).replace('0xaa2222', '0x22aa22')); assert.ok(Math.abs(await size() - 0.64) < 0.03); await s.run(code(-20)); assert.ok(await size() < 0.3);
  const person = (hip: number, knee: number) => ['crown .5 .1 .1', 'chin .5 .35 .06', 'shR .35 .4 .1', 'shL .65 .4 .1', `hipR .42 ${hip} .1`, `hipL .58 ${hip} .1`, `knR .42 ${knee} .08`, `knL .58 ${knee} .08`].join(', '), hips = (hip: number, knee: number) => Number(/hipL: pic\.on\([\d.]+, ([\d.]+)/.exec(measuredSetup(readJoints(`joints | trunk | ${person(hip, knee)}`), {}, 0.75).join('\n'))![1]);
  assert.ok(Math.abs(hips(0.9 - 0.2, 0.95) - 0.7) < 1e-9, 'a knee in the picture: the hips were seen'); assert.ok(Math.abs(hips(0.9, 1.1) - 0.9) < 1e-9, 'long enough'); assert.ok(hips(0.76, 1.1) > 0.8);
});

test('a thing alone is stood on the ground with its camera, a street on the land is land, and the program\'s own land takes the place of the laid one', async () => {
  const h = await host.harness(), alone = h.session('alone'); alone.assist = true;
  const one = (y: number) => `import * as THREE from 'three';\nexport default async function (arm) {\n  // == setup ==\n  const { part, geo, mat } = arm.sdk; arm.scene.background = new THREE.Color(0xdddddd); arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x888888, 3));\n  const c = new THREE.PerspectiveCamera(30, 1, 0.1, 50); c.position.set(0, 1, 4); c.lookAt(0, 0.4, 0); arm.camera('hero', c);\n  // == block ==\n  part('block', geo.box(0.8, 0.8, 0.8), mat.pbr({ color: 0xaa3333 }), { at: [0, ${y}, 0], fixed: true });\n}`;
  const high = await alone.run(one(0.43)); assert.equal(high.gates.every(g => g.ok), true, high.digest); assert.match(high.digest, /stood it on the ground, with its camera: 30\.0 mm down/); const a = await alone.ensurePage(), f = await a.call('frozen'); assert.ok(Math.abs(f.cameras.hero.position[1] - 0.97) < 1e-6);
  const land = h.session('land'); land.assist = true;
  const r = await land.run(`import * as THREE from 'three';
export default async function (arm) {
  // == setup ==
  const { part, geo, mat, look, solve } = arm.sdk, lift = (x, z) => 0.6 * Math.sin(x * 0.15) * Math.cos(z * 0.1);
  look.outdoor({ time: 'day', ground: 'grass' });
  const c = new THREE.PerspectiveCamera(45, 1, 0.1, 300); c.position.set(0, 6, 22); c.lookAt(0, 1, 0); arm.camera('hero', c);
  // == land ==
  part('land', geo.terrain({ size: [60, 60], at: [0, 0], cells: 80, height: lift, color: () => 0x6f9a4a }), mat.pbr({ roughness: 1 }), { fixed: true });
  // == street ==
  part('street', geo.sheet(Array.from({ length: 24 }, (_, i) => { const z = 20 - i * 1.6; return [-2, -1, 0, 1, 2].map(x => [x, lift(x, z) + 0.1, z]); }), { thick: 0.12 }), mat.pbr({ color: 0xbbaa88 }), { fixed: true });
  // == post ==
  part('post', geo.box(1.4, 3, 1.4), mat.pbr({ color: 0x884422 }), { at: [1.6, 1.2, 0], fixed: true });
  await solve();
}`);
  assert.equal(r.gates.find(g => g.gate === 'runs')!.ok, true, r.digest); assert.equal(r.gates.find(g => g.gate === 'no-overlap')!.ok, true, r.digest);
});

test('review, 2026-12-22: a mending that fails never brings back a scrap, and a run does not end on a picture that fails while one it judged passes', async () => {
  // First a scrap that passes (one part of two), then the whole, whose cube floats and is never lowered; another first version passes, a third is better looking and floats.
  const scrap = SCENE.replace(/\n {2}\/\/ == cube == [\s\S]*?(?=\n {2}\/\/ == finish)/, '').replace('subject: cube', "subject: 'floor'"), floats = SCENE.replace('[0, 0.25, 0]', '[0, 0.9, 0]'), events: Record<string, unknown>[] = []; let first = 0;
  const m = scripted((n, text) => (/You take things apart/.test(text) ? STUDY : 'BETTER: 1\nWRONG:'), (_n, text) => {
    if (/Somebody else has made/.test(text)) return { content: 'The first will do.' };
    if (/Here you write the first program/.test(text)) return { call: ['arm_run', { code: first++ ? floats : scrap }] };
    return { content: 'It is fine.' }; });
  const r = await drive({ host, client: m.client, brief: 'a red cube on a floor', tier: 'T2', session: 'scrap-kept', finishLook: true, flow: 'rounds', budget: { maxTurns: 30 }, onLog: e => events.push(e) }), s = (await host.harness()).session('scrap-kept');
  assert.ok(first >= 2); assert.equal(s.record(1).gates.every(g => g.ok), true, 'the scrap passes'); assert.notEqual(r.revision, 1); assert.match(s.program(r.revision!), /== cube ==/); assert.deepEqual(r.failing, ['supported']);
  assert.equal(events.find(e => e.event === 'kept')!.revision, r.revision);
});

test('review, 2026-12-22: a change keeps what was taken from the reference and takes nothing new from it; a model that cannot see is not put right behind its back', async () => {
  const h = await host.harness(), s = h.session('kept-look'), at = (x: number, z: number, h = 0.3, bg = '0xdddddd') => `import * as THREE from 'three';
export default async function (arm) {
  // == setup ==
  const { part, geo, mat } = arm.sdk; arm.scene.background = new THREE.Color(${bg}); arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x888888, 3));
${['a', 'b', 'c', 'd'].map((n, i) => `  // == block-${n} == ${(0.1 + 0.2 * i).toFixed(2)} 0.50 ${(0.2 + 0.2 * i).toFixed(2)} 0.80 : a block\n  part('block-${n}', geo.box(0.3, ${i ? 0.6 : h * 2}, 0.3), mat.pbr({ color: 0xaa3333 }), { at: [${i * 0.7 - 1}, ${i ? 0.3 : h}, 0], fixed: true });`).join('\n')}
  // == finish ==
  const cam = new THREE.PerspectiveCamera(40, 1, 0.05, 100); cam.position.set(${x}, 1.2, ${z}); cam.lookAt(0, 0.4, 0); arm.camera('hero', cam);
}`;
  // The reference: a plain blue background, four blocks.
  const src = h.session('kept-src'); await src.run(at(0, 6, 0.3, '0x3355aa')); const pic = Buffer.from((await (await src.ensurePage()).call('beauty', undefined, 320, true)).png!.replace(/^data:image\/png;base64,/, ''), 'base64');
  mkdirSync(s.referencesDir(), { recursive: true }); writeFileSync(path.join(s.referencesDir(), '1.png'), pic);
  const cam = async () => (await (await s.ensurePage()).call('frozen')), one = async (code: string) => { const r = await s.run(code); assert.ok(r.facts, r.digest); return { r, f: await cam() }; };
  s.assist = true; const built = await one(at(0, 3)); s.assist = false;
  assert.match(built.r.assisted!.join('\n'), /camera "hero" moved to where your parts show/); assert.deepEqual(built.f.refit, { camera: 'hero' }); assert.match(built.f.background!, /^#/); assert.ok(built.f.grade);
  // A taller block, sent by hand: the camera, the background and the strength of colour stay as they were.
  const taller = await one(at(0, 3, 0.4)); assert.deepEqual(taller.f.cameras.hero.position, built.f.cameras.hero.position); assert.equal(taller.f.background, built.f.background); assert.deepEqual(taller.f.grade, built.f.grade);
  // A program that does not run in between loses nothing; a view from the side and another background are what was asked for.
  await s.run('export default function () { throw new Error("no") }');
  const side = await one(at(5, 0.5, 0.4, '0x223322')); assert.ok(Math.abs(side.f.cameras.hero.position[0] - 5) < 1e-6); assert.equal(side.f.refit, undefined); assert.equal(side.f.background, undefined); assert.deepEqual(side.f.grade, built.f.grade);
  // Blind, on a scene of its own: measured exactly as written, with the whole report.
  const m = scripted(() => '', n => (n === 1 ? { call: ['arm_run', { code: at(0, 3) }] } : { content: 'Done.' })); await drive({ host, client: m.client, brief: 'four blocks', tier: 'T1', session: 'blind-plain', finishLook: true, flow: 'rounds', budget: { maxTurns: 4 } });
  const b = h.session('blind-plain'); assert.equal((JSON.parse(readFileSync(path.join(b.revisionDir(1), 'run.json'), 'utf8')) as { options: { assist?: unknown } }).options.assist, undefined);
});

test('review, 2026-12-22: the darkening is left out where it would go over the draw calls; measured setup lines are always a program; a PNG too large to read is refused', async () => {
  const s = (await host.harness()).session('calls'); s.assist = true;
  const many = (calls: number) => `import * as THREE from 'three';
export default async function (arm) {
  // == setup ==
  const { part, geo, mat } = arm.sdk; arm.stage({ budget: { drawCalls: ${calls} } }); arm.scene.background = new THREE.Color(0xdddddd); arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x888888, 3));
  const c = new THREE.PerspectiveCamera(40, 1, 0.1, 60); c.position.set(0, 2, 9); c.lookAt(0, 0.4, 0); arm.camera('hero', c);
  // == block ==
  for (let i = 0; i < 12; i++) part('block-' + i, geo.box(0.4, 0.4, 0.4), mat.pbr({ color: 0x111111 * (i + 1) }), { at: [(i % 6) - 2.5, 0.2, -Math.floor(i / 6)], fixed: true });
}`;
  const roomy = await s.run(many(200)); assert.ok(roomy.ok, roomy.digest); assert.ok((await (await s.ensurePage()).call('frozen')).creases! > 0);
  const tight = await s.run(many(18)); assert.ok(tight.gates.find(g => g.gate === 'budget')!.ok, tight.digest); assert.equal((await (await s.ensurePage()).call('frozen')).creases, 0);
  const runs = (lines: string[]) => { new Function('picture', 'B', 'S', lines.join('\n')); return lines.join('\n'); }, pt = (name: string, x: number, y: number, thick = 0.05) => ({ name, at: [x, y] as [number, number], thick });
  const beast = runs(measuredSetup([{ name: 'trunk and head', points: [pt('rump', 0.7, 0.5), pt('chest', 0.4, 0.45), pt('muzzle', 0.2, 0.3)] }, { name: 'near fore leg', points: [pt('elbow', 0.4, 0.6), pt('hoof', 0.4, 0.9)] }], { horizon: 0.4 }, 1)); assert.match(beast, /distance: 4\.51 \}\);\s+\/\/ SET distance/);
  const low = runs(measuredSetup([{ name: 'person', points: [['crown', 0.1], ['chin', 0.2], ['shL', 0.26], ['shR', 0.26], ['hipL', 0.5], ['hipR', 0.5], ['anL', 0.88], ['anR', 0.88]].map(([n, y], i) => pt(n as string, 0.45 + (i % 2) * 0.1, y as number)) }], { horizon: 0.97 }, 0.7)), num = (k: string) => Number(new RegExp(`${k}: (-?[\\d.]+)`).exec(low)![1]); assert.ok(num('horizon') < num('foot') - 0.04, low);
  const png = Buffer.alloc(80); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png); png.writeUInt32BE(13, 8); png.write('IHDR', 12, 'latin1'); png.write('IEND', 72, 'latin1'); const size = (w: number, h: number) => { png.writeUInt32BE(w, 16); png.writeUInt32BE(h, 20); return wholePng(png); };
  assert.equal(size(4000, 4000), true); assert.equal(size(5000, 4000), false);
});

// Three times as long as a small model writes, and its cube floats.
const LONG_SCENE = SCENE.replace('[0, 0.25, 0]', '[0, 0.9, 0]').replace('  // == finish ==', `  // ${'a long remark about the cube; '.repeat(2400)}\n  // == finish ==`), LOWER = { find: '[0, 0.9, 0]', replace: '[0, 0.25, 0]' };
test('a long program is mended with edits: sent whole it is refused once and then run, and edits with an empty program beside them are edits', async () => {
  const run = async (session: string, mending: (told: boolean) => Record<string, unknown>) => { let asked = 0;
    const m = scripted((_n, text) => (/You take things apart/.test(text) ? STUDY : 'BETTER: 1\nWRONG:'), (_n, text) => {
      if (/Somebody else has made/.test(text)) return { content: 'The first will do.' };
      if (/Mend exactly these/.test(text)) { asked++; return { call: ['arm_run', mending(/Nothing was run\. Send edits/.test(text))] }; }
      return /Here you write the first program/.test(text) ? { call: ['arm_run', { code: LONG_SCENE }] } : { content: 'It is fine.' }; });
    const r = await drive({ host, client: m.client, brief: 'a red cube on a floor', tier: 'T2', session, finishLook: true, flow: 'rounds', budget: { maxTurns: 20 } });
    return { asked, passes: r.passes, revisions: (await host.harness()).session(session).revisions().length }; };
  const whole = { code: LONG_SCENE.replace(LOWER.find, LOWER.replace) };
  assert.deepEqual(await run('long-edits', told => (told ? { edits: [LOWER] } : whole)), { asked: 2, passes: true, revisions: 2 });
  assert.deepEqual(await run('long-whole', () => whole), { asked: 2, passes: true, revisions: 2 });
  assert.deepEqual(await run('long-blank', () => ({ code: '', section: '', edits: [LOWER] })), { asked: 1, passes: true, revisions: 2 });
});

test('what a build is allowed grows with the length of its program, inside the limits the user set', async () => {
  // The study has used up what an ordinary build of a short program may spend.
  const drafts = async (session: string, code: string, maxTokens: number) => { let n = 0;
    const m = scripted((_n, text) => (/You take things apart/.test(text) ? { content: STUDY, tokens: 650_000 } : 'BETTER: 1\nWRONG:'), (_n, text) => {
      if (/Somebody else has made/.test(text)) { n++; return { content: 'The first will do.' }; }
      return /Here you write the first program/.test(text) ? { call: ['arm_run', { code }] } : { content: 'It is fine.' }; });
    await drive({ host, client: m.client, brief: 'a red cube on a floor', tier: 'T2', session, finishLook: true, flow: 'rounds', budget: { maxTurns: 20, maxTokens } }); return n; };
  const long = LONG_SCENE.replace(LOWER.find, LOWER.replace);
  assert.equal(await drafts('allowed-short', SCENE, 9_000_000), 0);
  assert.ok(await drafts('allowed-long', long, 9_000_000) > 0);
  assert.equal(await drafts('allowed-limit', long, 900_000), 0);
});

test('a first program that will not run is mended by itself after three tries, and begun afresh once', async () => {
  const broken = SCENE.replace("part('floor'", "prt('floor'"), run = (id: string, mendIt: boolean) => { let tries = 0, afresh = false; const m = scripted((_n, text) => (/You take things apart/.test(text) ? STUDY : 'BETTER: 1\nWRONG:'), (_n, text) => {
    if (/Somebody else has made/.test(text)) return { content: 'The first will do.' };
    if (/The program below does not run/.test(text)) return mendIt ? { call: ['arm_run', { edits: [{ find: "prt('floor'", replace: "part('floor'" }] }] } : { content: 'No idea.' };
    if (/Here you write the first program/.test(text)) { tries++; return { call: ['arm_run', { code: (afresh ? SCENE : broken) + '\n'.repeat(tries) }] }; }
    return { content: 'It is fine.' }; });
    return drive({ host, client: m.client, brief: 'a red cube on a floor', tier: 'T2', session: id, finishLook: true, flow: 'rounds', budget: { maxTurns: 40 }, onLog: e => { if (e.event === 'afresh') afresh = true; } }).then(r => ({ r, tries: () => tries, afresh })); };
  const a = await run('will-not-run', true); assert.equal(a.r.passes, true); assert.equal(a.tries(), 3); assert.equal(a.afresh, false);
  const b = await run('begun-afresh', false); assert.equal(b.r.passes, true); assert.equal(b.tries(), 4); assert.equal(b.afresh, true);
});

test('a form too heavy at its cell is made at a coarser one and says so, and two fine things far apart are told about how far', async () => {
  const s = (await host.harness()).session('heavy'), r = await s.run(`export default async function (arm) {
  const { part, geo, mat, look, shot } = arm.sdk, limb = i => ({ path: [[-2, .6 + .02 * i, -.8 + .1 * i], [0, .8, -.8 + .1 * i], [2, .6 + .02 * i, -.8 + .1 * i]], r: [.35, .4, .35] });
  part('hull', geo.form(Array.from({ length: 16 }, (_, i) => limb(i)), { cell: .009 }), mat.pbr({ color: 0xaa2222 }), { at: [0, -0.2, 0], fixed: true });
  const ball = x => { const b = geo.form([{ at: [x, .5, 4], size: [.5, .5, .5] }], { cell: .012 }); return b; }; arm.sdk.assembly('pair', [part('pair-a', ball(-3), mat.pbr({ color: 0x22aa22 }), { fixed: true }), part('pair-b', ball(3), mat.pbr({ color: 0x2222aa }), { fixed: true })]);
  look.preset('studio-soft'); shot('hero', { subject: 'hull', fill: .5 }); await arm.sdk.solve();
}`);
  assert.ok(r.facts, r.digest); assert.ok(r.notes.some(n => /^geo\.form: cell 0\.009 m was too much work for a form of 16 masses .*; it is made at 0\.0\d+ m/.test(n)), r.notes.join('\n'));
  const far = /pair: pair-[ab] is not connected to the rest of pair \(([\d.]+) m gap to pair-[ab]; moving it by \[(-?[\d.]+), /.exec(r.gates.find(g => g.gate === 'connected')!.message ?? ''); assert.ok(far, r.digest); assert.ok(Math.abs(Number(far![1]) - 5) < 0.02 && Math.abs(Math.abs(Number(far![2])) - 5) < 0.02, far![0]);
});

test('review, 2026-12-22: arm_build gives a lost reply again, answers no step twice, and begins one build for two calls at once', async () => {
  const tools = createTools(host), said = (r: ToolResult) => r.content.map(c => (c.type === 'text' ? c.text : '<picture>')).join('\n'), go = async (a: Record<string, unknown>) => said(await callTool(tools, 'arm_build', { session: 'lost', ...a }));
  assert.match(await go({ request: 'a cube', reference: os.tmpdir() }), /this is not a file|not a whole PNG/);
  const [a, b] = await Promise.all([go({ request: 'a red cube on a floor' }), go({ request: 'a red cube on a floor' })]); assert.equal([a, b].filter(x => /is under way/.test(x)).length, 1); const begun = /is under way/.test(a) ? b : a;
  assert.equal(await go({}), begun); const step = await go({ text: STUDY }); assert.match(step, /A NEW STEP/); assert.equal(await go({}), step);
  const after = await go({ code: SCENE }); assert.ok((await go({ code: SCENE })).endsWith(after)); assert.equal(await go({}), after); assert.equal((await host.harness()).session('lost').revisions().length, 1);
  const over = await go({ stop: true }); assert.match(over, /The build is over/); assert.equal(await go({}), over);
});

test('an exported page shows the very picture that was judged: a painted sky and haze, a plain background or none at all, graded and darkened where things meet', async () => {
  const h = await host.harness(), scene = (setup: string) => `import * as THREE from 'three';
export default async function (arm) {
  // == setup ==
  const { part, geo, mat, look, solve } = arm.sdk; ${setup}
  const c = new THREE.PerspectiveCamera(45, 1, 0.1, 400); c.position.set(2, 1.6, 6); c.lookAt(0, 1.2, 0); arm.camera('hero', c);
  // == box ==
  part('box', geo.box(1.2, 1.2, 1.2), mat.pbr({ color: 0xaa3322, roughness: 0.6 }), { at: [0, 0.6, 0], fixed: true }); part('step', geo.box(2.4, 0.3, 0.8), mat.pbr({ color: 0x3355aa }), { at: [0, 0.15, 1], fixed: true });
  await solve();
}`;
  for (const [id, setup] of [['sky', "look.outdoor({ time: 'day', ground: 'grass' });"], ['flat', "arm.scene.background = new THREE.Color(0xe8c020); arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x888888, 3));"], ['none', "arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x888888, 3));"]] as const) {
    const s = h.session(`same-${id}`); s.assist = true; const r = await s.run(scene(setup)); assert.ok(r.facts, r.digest); const e = await exportRevision(s, { formats: ['html'], allowFailing: true });
    const white = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC';   // the picture as it is handed over: many looks and the mean of them, which is what the page shows once nothing moves
    const a = decodePng(Buffer.from((await (await s.ensurePage()).call('referenceFrame', white, 60, 60, 256)).png.replace(/^data:image\/png;base64,/, ''), 'base64')), page = await h.launched.browser.newPage({ viewport: { width: 256, height: 256 } });
    let mean = Infinity; try { await page.goto('file://' + path.join(e.dir, 'scene.html')); for (let i = 0; i < 60 && mean > 0.6; i++) { await page.waitForTimeout(500); const b = decodePng(await page.screenshot()); let d = 0; for (let k = 0; k < 256 * 256; k++) for (let c = 0; c < 3; c++) d += Math.abs(a.data[k * a.channels + c] - b.data[k * b.channels + c]); mean = d / (256 * 256 * 3); } } finally { await page.close(); }
    assert.ok(mean < 0.7, `${id}: ${mean}`);
  }
});

test('a reference is matched in light, colour and background, and what was read off it can be drawn on it', async () => {
  const h = await host.harness(), src = h.session('tone-src'); await src.run(SCENE.replace("look.outdoor({ ground: { kind: 'grass', y: -0.1 } });", "look.preset('studio-soft'); arm.scene.background = new (await import('three')).Color(0xf2d205);"));
  const pic = (await (await src.ensurePage()).call('beauty', undefined, 256, true)).png!.replace(/^data:image\/png;base64,/, ''), s = h.session('tone'), d = s.referencesDir(); mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, '1.png'), Buffer.from(pic, 'base64'));
  const t = await s.referenceTone(); assert.equal(t!.plain, '#f2d205'); assert.ok(t!.tone!.mean > 0.05 && t!.tone!.mean < 0.95);
  s.assist = true; const r = await s.run(SCENE.replace("look.outdoor({ ground: { kind: 'grass', y: -0.1 } });", "look.preset('studio-soft');")); assert.ok(r.facts, r.digest); assert.match(r.assisted!.join('\n'), /the background is the reference's plain #f2d205/);
  const marked = await s.markedReference([{ name: 'cube', box: [0.3, 0.3, 0.7, 0.7] }], [{ name: 'arm', points: [{ name: 'a', at: [0.2, 0.2], thick: 0.05 }, { name: 'b', at: [0.5, 0.6], thick: 0.03 }] }]); assert.ok(marked && Buffer.from(marked, 'base64').length > 1000);
  assert.ok(existsSync(path.join(d, '1.png')));
});
