// A described build (src/host/described.ts): how a program and edits are read out of a reply, a build, a change and a carrying on with a
// scripted stand-in model, and what the kit's bodies, photograph and moving camera do. No test calls a real model.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyEdits, byItself, marksOf, namedIn, programIn, shrunk, trouble, seenFrom, soundly, stoodStill } from '../src/host/described.ts';
import { modelsFreely } from '../src/host/free.ts';
import { toBeMade } from '../src/host/part.ts';
import { askedFor, lacking, remedies, speaksOf, stem } from '../src/shared/remedy.ts';
import { createHost, type Host } from '../src/host/tools.ts';
import { keenEyes, makeClient, parseModel } from '../src/host/models.ts';
import { drive } from '../src/host/driver.ts';
import { exportRevision } from '../src/host/export.ts';
import { chromium } from 'playwright';
import { book, PAGES } from '../src/shared/describe.ts';

test('a program is taken out of a reply however it is wrapped, and edits are found by their words when the spaces differ', () => {
  const p = "import * as THREE from 'three';\nexport default async function (arm) {\n  await arm.sdk.solve();\n}";
  assert.equal(programIn('Here it is.\n```js\n' + p + '\n```\nDone.'), p); assert.equal(programIn('```javascript\n' + p), p, 'a reply that was cut off before its last fence'); assert.equal(programIn(p), p); assert.equal(programIn('I would rather not.'), null);
  assert.equal(programIn('```edit\nexport default async function (arm) {\n=====\nexport default function (arm) {\n```'), null, 'an edit is no program');
  const code = 'const a = 1;\n  thing({ height: 2,\n    wide: 3 });\nconst b = 2;\n  await solve();';
  assert.deepEqual(applyEdits(code, '```edit\nconst a = 1;\n=====\nconst a = 5;\n```\n```edit\nconst b = 2;\n=====\n```'), { code: 'const a = 5;\n  thing({ height: 2,\n    wide: 3 });\n\n  await solve();', done: 2, lost: [] });
  const e = applyEdits(code, '```edit\nthing({ height: 2,\nwide: 3 });\n=====\n  thing({ height: 4 });\n```\n```edit\nnot there\n=====\nx\n```'); assert.match(e.code, /const a = 1;\n {2}thing\(\{ height: 4 \}\);\nconst b = 2;/); assert.deepEqual([e.done, e.lost], [1, ['not there']]);
  assert.deepEqual(applyEdits('a: 1,\nb: 2,\na: 1,', '```edit\na: 1,\n=====\na: 3,\n```').lost, ['a: 1,'], 'what stands in two places is not guessed at');
  assert.match(applyEdits(code, '```edit\n=====\n  extra();\n```').code, /const b = 2;\n {2}extra\(\);\n {2}await solve\(\);/, 'with nothing to replace, it goes in before the end');
});

test('what has been built before is offered by name, and the nearest are handed over with their code', async () => {
  const m = scripted([js(scene('#aa3333'))], () => 1, 'PAGES: nature, things\nLOOK UP: telescope, music stand (a post on feet), a thing nobody knows'), r = await drive({ host, client: m.client, ...order, session: 'kin' }); assert.ok(r.passes, r.failing.join(' '));
  assert.match(m.planned[0], /Instruments: violin with its bow, guitar/); assert.match(m.asked[0], /FROM THE REFERENCE BOOK[\s\S]*thing\('telescope'[\s\S]*thing\('music-stand'/); assert.doesNotMatch(m.asked[0], /thing\('easel'/);
});
test('four marks are read off a reply however it is laid out, and none off one without them', () => { assert.equal(marksOf('LIKENESS: 6\nTHERE - 4\n**SOUND:** 8/10\nPICTURE: 5.5'), 12 + 6 + 8 + 5.5); assert.equal(marksOf('LIKENESS: 6\nTHERE: 4'), null); assert.equal(marksOf('LIKENESS: 6\nTHERE: 4\nSOUND: 8\nPICTURE: 5\nMOVES: 4', true), 12 + 6 + 8 + 5 + 6); });
test('the pages a described build reads name the calls the kit has, and are short', () => { const b = book(); assert.ok(b.length < 80_000, `${b.length} characters`); assert.ok(Object.keys(PAGES).length >= 1); assert.match(b, /body\(id, spec\)/); assert.match(b, /photo\(\{ of: subject/); });

let host: Host, work: string;
before(() => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-described-')); host = createHost({ workDir: work, files: true }); });
after(async () => { await host.stop(); rmSync(work, { recursive: true, force: true }); });
type Body = { messages: { role: string; content: unknown }[]; tools?: unknown[] };
const said = (b: Body) => b.messages.map(m => (typeof m.content === 'string' ? m.content : (m.content as { type: string; text?: string }[] ?? []).map(p => p.text ?? `<${p.type}>`).join('\n'))).join('\n');
/** A stand-in behind an OpenAI-style endpoint; it judges two pictures as `better` says and gives one the mark `marks` says, asks for the pages `needs` names, and answers everything else in the order given. */
function scripted(replies: string[], better: (n: number) => 1 | 2, needs = 'PAGES: nature\nLOOK UP: none', marks: (n: number) => number = () => 5, model = 'm', fault = 'Middle: it is too small.', /** Which of the small views it takes: always the one shown first, or one and the same picture wherever it is shown. */ taken: 'first' | 'same' = 'first') {
  const asked: string[] = [], judged: string[] = [], planned: string[] = [], eyed: string[] = [], events: string[] = [], views: string[][] = []; let k = 0;
  const fetcher = (async (_u: unknown, init?: RequestInit) => {
    const b = JSON.parse(String(init!.body)) as Body, t = said(b); assert.ok(!b.tools?.length, 'a described build has no tools'); let a: string;
    if (/You judge pictures of 3D scenes/.test(t)) { judged.push(t); a = `${better(judged.length)}. It is.`; } else if (/These pages say how to describe things/.test(t)) { planned.push(t); a = needs; } else if (/Which one do you take\?/.test(t)) { const shown = (b.messages.flatMap(m => (Array.isArray(m.content) ? m.content : [])) as { image_url?: { url: string } }[]).map(q => q.image_url?.url).filter((u): u is string => !!u); views.push(shown); a = `${taken === 'first' ? 'A' : 'ABCDEFGH'[views.length % 2 ? 1 : shown.indexOf(views.at(-2)![1])]}, it shows most.`; } else if (/HAPPENS: yes, or HAPPENS: no/.test(t)) { events.push(t); a = 'A red cube stands on the grass.\nHAPPENS: yes'; } else if (/art director who asked for a picture/.test(t)) { eyed.push(t); const v = marks(eyed.length); a = `${/Of an earlier version of it you said/.test(t) ? 'RIGHT 1: yes\n\n1. Sky: it is plain.' : `1. ${fault}`}\n\nLIKENESS: ${v}\nTHERE: ${v}\n**SOUND:** ${v}/10\nPICTURE: ${v}`; } else { asked.push(t); a = replies[k++] ?? 'DONE'; }
    return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: a }, finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 10 } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { asked, judged, planned, eyed, events, views, client: makeClient(parseModel(`openai:${model}@http://127.0.0.1:9/v1`), { fetch: fetcher }) };
}
const scene = (colour: string, extra = '') => `import * as THREE from 'three';
export default async function (arm) {
  const { part, geo, mat, look, photo, solve } = arm.sdk;
  look.outdoor({ ground: { kind: 'grass' } });
  const cube = part('cube', geo.box(0.5, 0.5, 0.5, { radius: 0.02 }), mat.surface('plaster', { color: '${colour}' }), { at: [0, 0.25, 0] });${extra}
  photo({ of: cube, fill: 0.5 });
  await solve();
}`;
const js = (code: string) => '```js\n' + code + '\n```', edit = (from: string, to: string) => '```edit\n' + from + '\n=====\n' + to + '\n```', order = { brief: 'a red cube on the grass', tier: 'T2' as const, finishLook: true, seedRequest: true };

test('a build: a program that does not run is mended, the better of two versions is built on, and a look that is given more is kept', async () => {
  const events: Record<string, unknown>[] = [], m = scripted([js(scene('#aa3333').replace('photo({', 'fotograf({')), edit('  fotograf({ of: cube, fill: 0.5 });', '  photo({ of: cube, fill: 0.5 });'), js(scene('#111111')), edit("{ color: '#aa3333' }", "{ color: '#cc2222' }")], () => 1, undefined, n => [3, 2, 4][n - 1] ?? 5);
  const r = await drive({ host, client: m.client, ...order, session: 'build', onLog: e => events.push(e) }); assert.equal(r.stop, 'complete', r.error); assert.ok(r.passes, r.failing.join(' '));
  assert.match(m.asked[0], /ARMATURE: you write one ES module/); assert.match(m.asked[0], /THE REQUEST: a red cube on the grass/); assert.match(m.asked[1], /It does not run\.[\s\S]*fotograf/);
  // Whoever asked saw each version by itself, once: the second was given less than the first, the look more than what it changed.
  const s = (await host.harness()).session('build'), now = s.program(s.standing()!); assert.match(now, /#cc2222/); assert.doesNotMatch(now, /#111111/); assert.equal(m.judged.length, 0); assert.equal(m.eyed.length, 3);
  assert.deepEqual(events.filter(e => e.event === 'review').map(e => e.kept), [4]); assert.ok(m.events.length === 1 || m.events.length === 2, `whether it happens at all is asked ${m.events.length} times`); assert.equal(r.usage.turns, 10 + m.events.length, 'two of them ask from which side it is taken'); assert.equal(m.views.length, 2);
  assert.doesNotMatch(m.asked[3], /LIKENESS/); assert.match(m.asked[3], /says:\n1\. Middle: it is too small/);
  // It read the pages it asked for and no others, and is told what is where in the picture it looks at.
  assert.equal(m.planned.length, 1); assert.match(m.planned[0], /nature: the land, near and far/); assert.match(m.asked[0], /\nNATURE: /); assert.doesNotMatch(m.asked[0], /\nVEHICLES: /); assert.match(m.asked[0], /vehicles \(whatever goes on wheels/);
  assert.match(m.asked[3], /Measured in the picture:\n- cube \(what photo\(\) is of\): \d+% of the picture's width, \d+% of its height/);
});

test('a model that cannot tell the better of two pictures of its own makes three first versions, keeps the best, and mends only what was measured in it', async () => {
  const events: Record<string, unknown>[] = [], small = scene('#22aa33').replace('fill: 0.5', 'fill: 0.12'), m = scripted([js(scene('#aa3333')), js(small), js(scene('#3333aa')), edit('  photo({ of: cube, fill: 0.12 });', '  photo({ of: cube, fill: 0.5 });')], () => 1, undefined, n => [2, 8, 3][n - 1] ?? 1, 'little:4b');
  const r = await drive({ host, client: m.client, ...order, session: 'unsure', onLog: e => events.push(e) }); assert.equal(r.stop, 'complete', r.error); assert.ok(r.passes, r.failing.join(' '));
  const s = (await host.harness()).session('unsure'), now = s.program(s.standing()!); assert.match(now, /#22aa33/); assert.match(now, /fill: 0\.5/); assert.equal(m.eyed.length, 3, 'nobody looks at what was mended: it was measured'); assert.match(m.asked[1], /Somebody else has made a version already/);
  assert.match(m.asked[3], /This was measured in the picture your program makes:\n- cube \(what photo\(\) is of\): .*SMALL for what the picture is of/); assert.doesNotMatch(m.asked[3].slice(m.asked[3].indexOf('This was measured')), /<image_url>|<image>/); assert.equal(m.asked.length, 4, 'with nothing more measured wrong it is finished');
  assert.ok(keenEyes('claude-sonnet-4-6') && keenEyes('claude-haiku-5-5') && keenEyes('gpt-6') && !keenEyes('claude-haiku-4-5') && !keenEyes('qwen3-vl:8b') && !keenEyes('gpt-6-mini'));
});
test('a first version that was given much needs no rivals, and what was given much is looked at no more', async () => {
  const one = scripted([js(scene('#aa3333')), js(scene('#22aa33')), js(scene('#3333aa'))], () => 1, undefined, () => 7, 'little:4b'), events: Record<string, unknown>[] = [], r = await drive({ host, client: one.client, ...order, session: 'enough', onLog: e => events.push(e) }); assert.equal(r.stop, 'complete', r.error); assert.ok(r.passes, r.failing.join(' '));
  assert.equal(one.asked.length, 1); assert.ok(events.some(e => e.event === 'enough')); assert.match((await host.harness()).session('enough').program(1), /#aa3333/);
  const keen = scripted([js(scene('#aa3333')), edit("{ color: '#aa3333' }", "{ color: '#111111' }")], () => 1, undefined, () => 7), k = await drive({ host, client: keen.client, ...order, session: 'enough-keen' }); assert.equal(k.stop, 'complete', k.error); assert.equal(keen.asked.length, 1); assert.equal(keen.eyed.length, 1); assert.equal(keen.events.length, 1); assert.equal(one.events.length, 0, 'a model with weak eyes is not asked whether it happens');
});
test('what somebody misses in the picture is looked up in the pages and the book, and a look that brings it is kept', async () => {
  // The words of the fault find the lines that make such a thing, whatever endings they have; how long a leg should be, and what floats, is no question of words.
  const l = lacking('1. **No roses round the door** — bare walls.\n2. The legs are too long, about twice.\n3. The pot floats above the shelf, not on it.\n4. The windows are not lit.'); assert.equal(l.length, 2); assert.match(l[0], /No roses/); assert.match(l[1], /not lit/);
  const r0 = remedies(['No rowing boat on the water.', 'The sail is not raised.'], 'a boat on a lake'); assert.match(r0[0].found[0].text, /boat/); assert.ok(r0.every(x => x.found.length <= 2)); assert.equal(stem('fanned'), stem('fans')); assert.equal(stem('roses'), stem('rose')); assert.deepEqual(remedies(['No zorblax on the frumious bandersnatch.'], 'a zorblax'), []);
  const events: Record<string, unknown>[] = [], m = scripted([js(scene('#aa3333')), js(scene('#22aa33')), js(scene('#3333aa')), edit("{ color: '#aa3333' }", "{ color: '#cc2222' }"), 'DONE'], () => 1, undefined, () => 2, 'little:4b', 'No grass round it - the cube stands on bare ground.');
  const r = await drive({ host, client: m.client, ...order, session: 'missing', onLog: e => events.push(e) }); assert.equal(r.stop, 'complete', r.error); const s = (await host.harness()).session('missing'); assert.match(s.program(s.standing()!), /#cc2222/, 'it is given no more than before, and what was missing is there');
  assert.match(m.asked[3], /this is missing, or does not happen:\n1\. No grass round it/); assert.match(m.asked[3], /For "No grass round it":\n[\s\S]*grass/); assert.match(m.asked[3], /change\('sofa'/); assert.match(m.eyed[3], /Of an earlier version of it you said:\n1\. No grass round it/);
  assert.ok(askedFor('No roses round the cottage', 'a cottage with roses')); assert.ok(askedFor('No ploughing going on', 'an orange snowplough')); assert.ok(!askedFor('No icing between the layers', 'a cake with candles')); assert.ok(events.some(e => e.event === 'part' && Array.isArray(e.help)));
});
test('what somebody misses may be there and hidden: whoever builds is told where it lies, and not how to make more of it', async () => {
  assert.ok(speaksOf('1. **No straw** to be seen - the doors are open.', 'straw-heap')); assert.ok(!speaksOf('No straw to be seen: the barn is bare.', 'barn'));
  const barn = (at: string): string => `export default async function (arm) {\n  const { building, thing, look, photo, solve } = arm.sdk;\n  look.outdoor({ time: 'day' });\n  building('barn', { width: 6, depth: 6, storeys: 1, height: 3 });\n  thing('straw-heap', { at: ${at}, parts: [{ part: 'case', size: [0.9, 0.4, 0.8], color: '#d8b040' }] });\n  photo({ of: 'barn' });\n  await solve();\n}`;
  const m = scripted([js(barn('[0, 0, 0]')), js(barn('[0, 0, 0]')), js(barn('[0, 0, 0]')), "```js\nchange('straw-heap', { at: [0, 0, 4.2] });\n```", 'DONE'], () => 1, undefined, () => 2, 'little:4b', 'No straw anywhere - the barn looks empty.');
  const r = await drive({ host, client: m.client, ...order, brief: 'A barn with straw', session: 'hidden' }); assert.equal(r.stop, 'complete', r.error); assert.match(m.asked[3], /This is in the program already, and nobody sees it\. Move it to where it is seen, and make no more of it:\n- straw-heap: its middle at \[0, 0\][^\n]*it is INSIDE barn, where nobody sees it \(barn has its door/); assert.doesNotMatch(m.asked[3], /For "No straw/);
  const s = (await host.harness()).session('hidden'); assert.match(s.program(s.standing()!), /at: \[0, 0, 4\.2\]/); const q = (await (await s.ensurePage()).call('pictured', 1.5)).stands.find((x: { name: string }) => x.name === 'straw-heap'); assert.ok(q && !q.unseen, q?.line);
});
test('from which side the picture is taken is chosen among small views of what stands, and only when both answers say so', async () => {
  const events: Record<string, unknown>[] = [], m = scripted([js(scene('#aa3333'))], () => 1, undefined, () => 7, 'm', undefined, 'same'), r = await drive({ host, client: m.client, ...order, session: 'aside', onLog: e => events.push(e) }); assert.equal(r.stop, 'complete', r.error); assert.ok(r.passes, r.failing.join(' '));
  const seen = events.find(e => e.event === 'view') as { of: string[]; picks: number[] }; assert.ok(seen.of.length >= 4, seen.of.join(', ')); assert.deepEqual(seen.picks, [1, 1]); assert.equal(m.views.length, 2); assert.notDeepEqual(m.views[0], m.views[1]); assert.deepEqual([...m.views[0]].sort(), [...m.views[1]].sort());
  const s = (await host.harness()).session('aside'), now = s.program(s.standing()!); assert.match(now, new RegExp(`side: ${seen.of[1]}\\b`)); const o = { pictured: await (await s.ensurePage()).call('pictured', 1.5) }; assert.match(o.pictured.lines[0], /cube \(what photo\(\) is of\)/);
  // The member is put where the photograph's own members are, and nowhere else.
  assert.equal(seenFrom("photo({ of: a, story: ['side: 3'], side: 20, height: 'eye' })", -40, true), "photo({ of: a, story: ['side: 3'], side: -40, height: 'high' })"); assert.equal(seenFrom("photo('hero', { of: [a, b] })", 15, false), "photo('hero', { side: 15, of: [a, b] })");
});
test('an edit that would break the program is left out, and the others are made', async () => {
  const was = scene('#aa3333'), e = await soundly(was, `${edit("{ color: '#aa3333' }", "{ color: '#cc2222' }")}\n${edit('  await solve();', '  await solve(;')}\n${edit('fill: 0.5', 'fill: 0.6')}`); assert.equal(e.done, 2); assert.match(e.code, /#cc2222/); assert.match(e.code, /fill: 0\.6/); assert.match(e.code, /await solve\(\);/); assert.equal(e.lost.length, 1);
});
test('what is measured wrong in a version makes one number', () => {
  const none = trouble({ failing: [], seen: ["cube (what photo() is of): 40% of the picture's width, 60% of its height, its middle 50% across and 50% down; seen from the front"] }); assert.equal(none, 0); assert.ok(trouble({ failing: ['supported: x'], seen: [] }) > trouble({ failing: [], seen: ['NOT SO: "cup on table": it is 0.3 m left of it'] })); assert.ok(trouble({ failing: [], seen: ['cup (what photo() is of): NOT IN THE PICTURE, it is behind the viewer'] }) > trouble({ failing: [], seen: ['cup: NOT IN THE PICTURE, it is behind the viewer'] }));
});

test('an object that a program only says the looks of is modelled in a request of its own, in three.js, and is made in the page', async () => {
  const events: Record<string, unknown>[] = [], program = `export default async function (arm) {\n  const { thing, look, photo, solve } = arm.sdk;\n  look.studio({ background: '#d8d7d3' });\n  thing('kettle', { real: [0.3, 0.3, 0.3], looks: 'a round copper kettle' });\n  photo({ of: 'kettle', fill: 0.6 });\n  await solve();\n}`;
  const form = js(`thing('kettle', { real: [0.3, 0.3, 0.3], build(g, mat) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.15, 32, 24), mat('copper')); m.position.y = 0.15; m.name = 'body'; g.add(m); } });`), m = scripted([js(program), form, js(program), 'DONE'], () => 1);
  const r = await drive({ host, client: m.client, ...order, brief: 'a copper kettle', session: 'form', onLog: e => events.push(e) }); assert.equal(r.stop, 'complete', r.error); const s = (await host.harness()).session('form'), now = s.program(s.standing()!);
  assert.match(now, /^import \* as THREE from 'three';/); assert.match(now, /new THREE\.SphereGeometry/); assert.deepEqual(events.filter(e => e.event === 'forms').map(e => e.of), [['kettle']], 'asked once, for both versions'); assert.match(m.asked[1], /One single object is modelled here[\s\S]*a round copper kettle/); assert.doesNotMatch(m.asked[1], /ARMATURE: you write one ES module/);
  const told = events.filter(e => e.event === 'tool').map(e => String(e.text)).join('\n'); assert.doesNotMatch(told, /build stops|has no parts|put right/, 'nothing of it had to be put right'); assert.match(told, /· 2 objects ·/, 'the stage and the kettle');
});

test('a change is made to the scene that stands, and to nothing else in it; "continue" looks at it again', async () => {
  const m = scripted([edit("{ color: '#cc2222' }", "{ color: '#2244cc' }"), 'DONE'], () => 1), h = await host.harness(), s = h.session('build'), was = s.program(s.standing()!);
  const r = await drive({ host, client: m.client, ...order, session: 'build', change: 'make it blue' }); assert.equal(r.stop, 'complete', r.error); assert.ok(r.passes);
  assert.equal(s.program(s.standing()!), was.replace('#cc2222', '#2244cc')); assert.match(m.asked[0], /A scene stands\. It was asked for so: a red cube on the grass/); assert.match(m.asked[0], /NOW THEY ASK: make it blue/);
  // Lines that are not in the program are asked for again, and a change that never comes leaves the scene as it was.
  const bad = scripted(Array(6).fill(edit('nothing like it', 'x')), () => 1), kept = s.standing(); const b = await drive({ host, client: bad.client, ...order, session: 'build', change: 'make it green' });
  assert.equal(b.stop, 'gave-up'); assert.equal(s.standing(), kept); assert.match(bad.asked[1], /Nothing in the program goes by "nothing like it"\. Its calls are: look\.outdoor, cube, photo\./);
  // Said by name, as it is asked for: the member changes where it stands.
  const named = scripted([js("change('photo', { fill: 0.62 });"), 'DONE'], () => 1); await drive({ host, client: named.client, ...order, session: 'build', change: 'a little larger' }); assert.match(named.asked[0], /change\('sofa', \{ color/); assert.match(s.program(s.standing()!), /photo\(\{ of: cube, fill: 0\.62/); await s.revert(kept!);
  const again = scripted(['DONE', 'DONE'], () => 1); await drive({ host, client: again.client, ...order, session: 'build', change: 'continue' }); assert.match(again.asked[0], /A scene stands, not finished/); assert.equal(s.standing(), kept);
  // A look that is given less than what it changed is taken back.
  const worse = scripted([edit("{ color: '#cc2222' }", "{ color: '#111111' }"), 'DONE'], () => 1, undefined, n => [4, 2][n - 1] ?? 5); await drive({ host, client: worse.client, ...order, session: 'build', change: 'continue' }); assert.doesNotMatch(s.program(s.standing()!), /#111111/); assert.equal(s.standing(), kept);
});

test('what is asked for is told apart: a part that is to be made, one thing by itself, a scene; and a model that models well is left free', () => {
  for (const q of ['A wall hook for a broom handle of 24 mm, to 3D print', 'a box 80 x 50 x 30 mm with a lid', 'an STL of a chess knight', 'a bracket with two 5 mm holes', 'something for my 3D printer that holds a phone', 'M5 bolt, 30 mm long']) assert.ok(toBeMade(q), q); for (const q of ['an old 35 mm film camera on a desk', 'a printing press in a dark workshop', 'a man reading a newspaper print', 'a 50mm lens beside a map', 'a case of wine in a cellar', 'a goat in the rain']) assert.ok(!toBeMade(q), q);
  for (const q of ['a wooden chair by itself', 'just the teapot, no background', 'a game asset of a treasure chest', 'only a lantern.']) assert.ok(byItself(q), q); for (const q of ['a lone wolf on a hill', 'a girl playing by herself', 'only the moon lights the road through the wood', 'a barn in the snow']) assert.ok(!byItself(q), q);
  for (const m of ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-fable-5-2', 'gpt-6', 'anthropic/claude-sonnet-5.6', 'anthropic/claude-opus-5.6']) assert.ok(modelsFreely(m), m); for (const m of ['claude-sonnet-5', 'anthropic/claude-sonnet-4.6', 'anthropic/claude-haiku-5.5', 'claude-sonnet-4-6', 'claude-haiku-4-5', 'claude-haiku-5-5', 'gpt-6-mini', 'qwen3:8b', 'little:4b']) assert.ok(!modelsFreely(m), m);
});
/** A stand-in that answers from a list and keeps what it was sent. */
const answers = (list: string[], model: string): { client: never; asked: { system: string; said: string; pictures: number }[] } => { const asked: { system: string; said: string; pictures: number }[] = []; return { asked, client: { spec: { api: 'openai', model }, toolImages: true, chat: async (q: { system: string; messages: { role: string; parts?: { type: string; text?: string }[] }[] }) => { const last = q.messages.at(-1)!.parts ?? []; asked.push({ system: q.system, said: last.map(p => p.text ?? '').join('\n'), pictures: last.filter(p => p.type === 'image').length }); const text = /^You are an art director/.test(q.system) ? (/BETTER:/.test(asked.at(-1)!.said) ? list.shift()! : 'HAPPENS: yes') : list.shift() ?? 'DONE'; return { text, calls: [], stop: 'end', usage: { input: 10, output: 10 } }; } } as never }; };
test('a scene that is to move has to be seen to move: what goes is named with how far, and what goes too little is told', async () => {
  const s = (await host.harness()).session('stirs'), run = async (by: number, far = 0): Promise<{ share: number; fault: string | null; line: string; moves: { name: string }[] }> => { const r = await s.run(`import * as THREE from 'three';\nexport default async function (arm) {\n  const box = (n, x, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: c })); m.name = n; m.position.set(x, 0.5, z); arm.scene.add(m); return m; };\n  const f = new THREE.Mesh(new THREE.BoxGeometry(12, 0.1, 12), new THREE.MeshStandardMaterial({ color: '#777777' })); f.name = 'floor'; f.position.y = -0.05; arm.scene.add(f);\n  const a = box('mover', -1.5, ${far}, '#cc3333'); box('stayer', 1.5, 0, '#3333cc'); arm.scene.add(new THREE.HemisphereLight('#ffffff', '#445566', 2.5));\n  const cam = new THREE.PerspectiveCamera(40, 1.5, 0.05, 200); cam.position.set(0, 2, 7); cam.lookAt(0, 0.5, 0); arm.camera('hero', cam);\n  arm.sdk.animate('go', t => { a.position.y = 0.5 + ${by} * (1 - Math.cos(t * Math.PI)); }, { duration: 4, loop: 'repeat', objects: [a] });\n}`); assert.ok(r.facts, r.digest.slice(0, 400)); return (await s.ensurePage()).call('stirs', 1.5); };
  const well = await run(0.6); assert.equal(well.fault, null, well.line); assert.deepEqual(well.moves.map(m => m.name), ['mover']); assert.ok(well.share > 0.02, `${well.share}`); assert.match(well.line, /mover \d+%/); const little = await run(0.002); assert.match(little.fault ?? '', /nobody sees it move/); assert.ok(little.share < 0.0025, `${little.share}`);
});
test('a part that is to be made is written in one reply, measured, and mended where it is not what was asked for; a change to it is one reply and no look', async () => {
  const part = (w: number): string => `export default async function (arm) {\n  const { solid, look, photo, solve } = arm.sdk;\n  look.studio({ background: '#d8d7d3' });\n  const plate = solid('plate', {\n    size: [40, 6, 20],\n    check: [{ hole: 5, at: [10, 3, 0] }],\n    build(s) {\n      const base = s.box(${w}, 6, 20, { at: [0, 3, 0] });\n      return base.cut(s.hole(5, { at: [10, 6, 0] }));\n    } });\n  photo({ of: plate, fill: 0.6, height: 'high' });\n  await solve();\n}`;
  const m = answers([js(part(44)), edit('      const base = s.box(44, 6, 20, { at: [0, 3, 0] });', '      const base = s.box(40, 6, 20, { at: [0, 3, 0] });'), 'DONE'], 'little:4b'), r = await drive({ host, client: m.client, ...order, brief: 'A plate of 40 x 6 x 20 mm with a 5 mm hole, to 3D print', session: 'plate' }); assert.equal(r.stop, 'complete', r.error); assert.ok(r.passes, r.failing.join(' ')); assert.equal(m.asked.length, 3); assert.match(m.asked[0].system, /You design parts/); assert.ok(m.asked[0].system.length < 9000, `${m.asked[0].system.length} characters to read`); assert.match(m.asked[1].said, /40\.00 wide was asked for and it is 44\.00/); assert.match(m.asked[2].said, /from the front and from behind/); assert.equal(m.asked[2].pictures, 2);
  const s = (await host.harness()).session('plate'), e = await exportRevision(s, { formats: ['stl', '3mf'] }); assert.deepEqual(e.files.map(f => f.name), ['scene.stl', 'scene.3mf']); assert.match(e.notes.join('\n'), /closed, \d+ triangles/); assert.match(e.notes.join('\n'), /40\.00 x 6\.00 x 20\.00 mm/);
  const c = answers([edit("    check: [{ hole: 5, at: [10, 3, 0] }],", "    check: [{ hole: 6, at: [10, 3, 0] }],") + '\n' + edit('      return base.cut(s.hole(5, { at: [10, 6, 0] }));', '      return base.cut(s.hole(6, { at: [10, 6, 0] }));')], 'little:4b'), q = await drive({ host, client: c.client, ...order, brief: 'A plate of 40 x 6 x 20 mm with a 5 mm hole, to 3D print', change: 'make the hole 6 mm', session: 'plate' }); assert.ok(q.passes, q.failing.join(' ')); assert.equal(c.asked.length, 1, 'one reply, and it is done'); assert.match(s.program(s.standing()!), /s\.hole\(6/);
});
test('a model that models well writes its own three.js, is shown its picture and what was measured, and a second version stays only where it wins both ways round', async () => {
  const own = (c: string, y = 0.5): string => `import * as THREE from 'three';\nexport default async function (arm) {\n  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '${c}' }));\n  m.name = 'cube'; m.position.y = ${y}; arm.scene.add(m);\n  arm.scene.add(new THREE.HemisphereLight('#ffffff', '#445566', 2.5));\n  const cam = new THREE.PerspectiveCamera(35, 1.5, 0.05, 100); cam.position.set(2.4, 1.8, 3); cam.lookAt(0, 0.5, 0); arm.camera('hero', cam);\n}`;
  const m = answers(['PAGES: things', js(own('#aa3333')), edit("color: '#aa3333'", "color: '#33aa33'"), 'BETTER: B', 'BETTER: A'], 'claude-opus-5-6'), events: Record<string, unknown>[] = [], r = await drive({ host, client: m.client, ...order, brief: 'a cube', session: 'free', onLog: (e: Record<string, unknown>) => events.push(e) } as never); assert.equal(r.stop, 'complete', r.error); const s = (await host.harness()).session('free'); assert.match(s.program(s.standing()!), /33aa33/); assert.doesNotMatch(m.asked[0].system, /Describe, do not model/); assert.ok(m.asked[0].system.length < 2500); assert.match(m.asked[1].said, /THINGS: thing\(id/, 'a page it asked for'); assert.equal(m.asked[2].pictures, 1);
  // What was measured is told and not held against it: two things that go into each other may be meant so.
  const two = own('#aa3333').replace("  arm.scene.add(new THREE.HemisphereLight", "  const o = m.clone(); o.name = 'other'; o.position.set(0.5, 0.7, 0); arm.scene.add(o);\n  arm.scene.add(new THREE.HemisphereLight"), n = answers([js(two), 'DONE'], 'claude-opus-5-6'), q = await drive({ host, client: n.client, ...order, brief: 'two cubes', session: 'free-3' }); assert.ok(q.passes, q.failing.join(' ')); assert.match(n.asked[1].said, /no-overlap: /); assert.match(n.asked[1].said, /some of it may be meant so/);
  const k = answers([js(own('#aa3333')), edit("color: '#aa3333'", "color: '#33aa33'"), 'BETTER: B', 'BETTER: B'], 'claude-opus-5-6'); await drive({ host, client: k.client, ...order, brief: 'a cube', session: 'free-2' }); const z = (await host.harness()).session('free-2'); assert.match(z.program(z.standing()!), /aa3333/, 'won only as the one shown last');
});
test('a model that cannot see mends what the checks say and is shown no picture', async () => {
  const m = scripted([js(scene('#aa3333').replace('[0, 0.25, 0]', '[0, 1.25, 0]')), edit('[0, 1.25, 0]', '[0, 0.25, 0]')], () => 1), r = await drive({ host, client: m.client, ...order, tier: 'T1', session: 'blind' });
  assert.ok(r.passes, r.failing.join(' ')); assert.equal(m.judged.length, 0); assert.ok(m.asked.every(t => !/<image/.test(t))); assert.match(m.asked[1], /FAIL supported: cube/);
});

test('an empty picture is mended longer than another fault, and one that stays empty is said to be', async () => {
  // The camera looks at the sky: nothing that was asked for is in the picture.
  const away = (colour: string) => scene(colour).replace('photo({ of: cube, fill: 0.5 });', "const cam = new THREE.PerspectiveCamera(40, 1.5, 0.1, 100); cam.position.set(0, 2, 5); cam.lookAt(0, 9, 20); arm.camera('hero', cam);"), to = (from: string, next: string) => edit(`{ color: '${from}' }`, `{ color: '${next}' }`), turned = edit('cam.lookAt(0, 9, 20)', 'cam.lookAt(0, 0.3, 0)');
  const idle = [to('#aa3333', '#aa3334'), to('#aa3333', '#aa3335'), to('#aa3333', '#aa3336'), to('#aa3333', '#aa3337')];
  const m = scripted([js(away('#aa3333')), ...idle, turned], () => 1), r = await drive({ host, client: m.client, ...order, tier: 'T1', session: 'sky' });
  assert.ok(!r.empty && r.passes, `it is mended at last: ${r.failing.join(' ')}, ${m.asked.length} asked`); assert.match(m.asked.at(-1)!, /THE PICTURE IS EMPTY/); assert.match(m.asked.at(-1)!, /It was so before the last change/);
  const n = scripted([js(away('#aa3333')), ...idle, ...idle], () => 1), q = await drive({ host, client: n.client, ...order, tier: 'T1', session: 'sky-still' }); assert.equal(q.empty, true); assert.equal(q.passes, false); assert.equal(n.asked.length, m.asked.length, 'and it is not tried for ever');
});

test('a body stands on what is under it whichever was made first, is one thing to the checks, and has its places', async () => {
  const h = await host.harness(), s = h.session('body'); s.assist = true; const dog = "const dog = body('dog', { height: 0.5, at: [0, 0, 0], facing: 50, coat: 'hair' });", crate = "part('crate', geo.box(1.2, 0.4, 1.2, { radius: 0.02 }), mat.surface('planks'), { at: [0, 0.2, 0] });";
  for (const [first, then] of [[dog, crate], [crate, dog]]) {
    const r = await s.run(`export default async function (arm) {\n const { body, part, geo, mat, look, photo, solve } = arm.sdk;\n look.outdoor({ ground: { kind: 'grass' } });\n ${first}\n ${then}\n photo({ of: dog });\n await solve();\n if (Math.abs(dog.places['fore-foot-left'][1] - 0.4) > 0.05) throw new Error('the foot is at ' + dog.places['fore-foot-left'][1]);\n}`);
    assert.deepEqual(r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []);
  }
});

test('what falls in a described scene falls from where it was said and lands where it was put', async () => {
  // The repairs record where everything starts. They must record it without its movement, or the first moment of it is added twice.
  const h = await host.harness(), s = h.session('fall'); s.assist = true;
  const r = await s.run("export default async function (arm) {\n const { part, geo, mat, thing, look, photo, solve } = arm.sdk;\n look.studio();\n part('floor', geo.box(4, 0.1, 4), mat.surface('planks'), { at: [0, -0.05, 0], fixed: true });\n thing('crate', { parts: [{ part: 'case', id: 'box', size: [0.3, 0.3, 0.3] }], at: [0, 0, 0], move: { kind: 'falls', from: 1.2, after: 0 } });\n photo({ of: 'crate' });\n await solve();\n}");
  assert.ok(r.facts, JSON.stringify(r.errors));
  const p = await s.ensurePage(), high = async (t: number): Promise<number> => { await p.call('renderAt', t); const f = await p.call('facts', ['hero']); return f.objects.find((o: { id: string }) => o.id.startsWith('crate'))!.centre[1]; };
  const first = await high(0), last = await high(10);
  assert.ok(Math.abs(first - 1.35) < 0.02, `it starts ${first.toFixed(2)} m up, asked 1.35`);
  assert.ok(Math.abs(last - 0.15) < 0.02, `it ends ${last.toFixed(2)} m up, asked 0.15`);
});

test('what bounces in a room is in its picture at every moment', async () => {
  const h = await host.harness(), s = h.session('bounce'); s.assist = true;
  const r = await s.run("export default async function (arm) {\n const { room, thing, photo, solve } = arm.sdk;\n room('gym', { width: 8, depth: 8 });\n const ball = thing('ball', { parts: [{ part: 'case', id: 'box', size: [0.25, 0.25, 0.25] }], at: [0, 0, 1], move: { kind: 'bounces', from: 1.1 } });\n photo({ of: ball, fill: 0.6 });\n await solve();\n}");
  assert.ok(r.facts, JSON.stringify(r.errors));
  const p = await s.ensurePage();
  for (const t of [0, 0.2, 0.47, 0.8]) {
    await p.call('renderAt', t); const f = await p.call('facts', ['hero']), seen = f.views[0].objects.find((o: { id: string }) => o.id.startsWith('ball'));
    assert.ok(seen && seen.inFrame > 0.95, `at t = ${t} only ${Math.round((seen?.inFrame ?? 0) * 100)}% of it is in the picture`);
  }
});

test('a way through a house is walked past its front, on the ground and not over the roof', async () => {
  const h = await host.harness(), s = h.session('through'); s.assist = true;
  const r = await s.run("export default async function (arm) {\n const { building, human, body, look, photo, solve } = arm.sdk;\n look.outdoor({ ground: { kind: 'grass' } });\n building('cottage', { at: [0, 0, -3], width: 6, depth: 5, storeys: 1, roof: { kind: 'gable' } });\n const walker = human('walker', { at: [0, 0, -2], move: { kind: 'walk', along: [[-1.5, -2], [1.5, -2], [-1.5, -2]] } });\n body('dog', { height: 0.5, at: [2, 0, -3], coat: 'hair', move: { kind: 'walk', along: [[2, -3.5], [-2, -3.5], [2, -3.5]] } });\n body('goat', { height: 0.6, at: [0, 0, -12], move: { kind: 'walk', along: [[0, -12], [0, 4]] } });\n photo({ of: walker });\n await solve();\n}");
  assert.ok(r.facts, JSON.stringify(r.errors));
  const p = await s.ensurePage(), where = async (t: number, who: string): Promise<[number, number, number]> => { await p.call('renderAt', t); const f = await p.call('facts', ['hero']); return f.objects.find((o: { id: string }) => o.id === who)!.centre; };
  for (const t of [0, 1, 2.5]) for (const [who, up] of [['walker-trousers', 1.2], ['dog-body', 0.5]] as const) {
    const [, y, z] = await where(t, who);
    // The house's front is at z = -0.5: who was sent through it passes before it, as low as the ground.
    assert.ok(z > -0.5 && y < up, `${who} at t = ${t}: ${y.toFixed(2)} m up at z = ${z.toFixed(2)}`);
  }
  // A way from far behind goes round the side of the house, and is not all pushed past whoever looks.
  for (const t of [0, 3, 8]) { const [x, , z] = await where(t, 'goat-body'); assert.ok(Math.abs(x) > 3 && z < 5, `goat at t = ${t}: x ${x.toFixed(2)}, z ${z.toFixed(2)}`); }
});

test('what walks further than it is long is gone along with, at every moment the same way round', async () => {
  const h = await host.harness(), s = h.session('walk'); s.assist = true;
  const r = await s.run("export default async function (arm) {\n const { body, look, photo, solve } = arm.sdk;\n look.outdoor({ ground: { kind: 'grass' } });\n const dog = body('dog', { height: 0.5, coat: 'hair', move: { kind: 'trot', along: [[-4, 0], [4, 0]] } });\n photo({ of: dog });\n await solve();\n}");
  assert.deepEqual(r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []); const p = await s.ensurePage(), at = async (t: number): Promise<[number, number]> => { await p.call('renderAt', t); const f = await p.call('facts', ['hero']), body = f.objects.find((o: { id: string }) => o.id === 'dog-body')!; return [f.views[0].position[0], body.centre[0]]; };
  const [c0, d0] = await at(0), [c1, d1] = await at(2); assert.ok(d1 - d0 > 1, `it went ${d1 - d0} m`); assert.ok(Math.abs(c1 - c0 - (d1 - d0)) < 0.12, `the camera went ${c1 - c0} m, the dog ${d1 - d0}`);
  // The page that is handed over does the same with no harness behind it, and carries the part of the kit that makes bodies.
  const e = await exportRevision(s, { formats: ['html'] }), b = await chromium.launch({ headless: true, executablePath: h.launched.choice.executablePath, channel: h.launched.choice.channel });
  try {
    const page = await (await b.newContext({ viewport: { width: 384, height: 256 }, offline: true })).newPage(), errors: string[] = []; page.on('pageerror', x => errors.push(String(x))); await page.goto('file://' + path.join(e.dir, 'scene.html'), { waitUntil: 'commit' });   // it makes its scene as it loads
    await page.waitForFunction(() => (window as unknown as { armatureReady?: boolean; armatureError?: string }).armatureReady || (window as unknown as { armatureError?: string }).armatureError, null, { timeout: 120000 });
    const got = await page.evaluate(() => { const w = window as unknown as { armatureError?: string; armature: { renderAt(t: number): void; scene: { getObjectByName(n: string): { position: { x: number } } } } }; if (w.armatureError) return { error: w.armatureError, went: 0 }; const x = () => w.armature.scene.getObjectByName('dog').position.x; w.armature.renderAt(0); const a = x(); w.armature.renderAt(2); return { error: '', went: x() - a }; });
    assert.deepEqual(errors, []); assert.equal(got.error, ''); assert.ok(Math.abs(got.went - (d1 - d0)) < 0.12, `in the page it went ${got.went} m`);
  } finally { await b.close(); }
});

test('a room with somebody, an animal and a thing in it is handed over whole: its page opens by itself, with everything where the harness had it', async () => {
  const h = await host.harness(), s = h.session('handed-over'); s.assist = true; s.shape = 1.5;
  const r = await s.run(`export default async function (arm) {
  const { room, human, body, thing, photo, solve } = arm.sdk;
  room('kitchen', { width: 4.8, depth: 4.2 });
  const cook = human('cook', { height: 1.72, at: [0.3, 0, -0.2], facing: 20 }), dog = body('dog', { real: { body: 0.7, height: 0.52, tail: 0.3, weight: 22 }, at: [-0.9, 0, 0.4], facing: 40, coat: 'hair', color: '#8a5a32' });
  thing('churn', { at: [1.4, 0, 0.3], parts: [{ part: 'vessel', id: 'can', width: 0.34, height: 0.6, color: '#9aa3a8' }, { part: 'lid', on: 'can top' }] });
  photo({ of: [cook, dog], shows: ['dog beside cook'] }); await solve();
}`);
  assert.deepEqual(r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []);
  // Its parts as the harness measured them, the finest of clothes and hair left out.
  const had = r.facts!.objects.filter(o => /^(cook|dog|churn|kitchen)/.test(o.id)).map(o => ({ id: o.id, centre: o.centre })); for (const k of ['cook', 'dog', 'churn', 'kitchen']) assert.ok(had.some(o => o.id.startsWith(k)), `${k} is not there: ${had.map(o => o.id).join(', ')}`);
  const e = await exportRevision(s, { formats: ['html'] }), b = await chromium.launch({ headless: true, executablePath: h.launched.choice.executablePath, channel: h.launched.choice.channel });
  try {
    const page = await (await b.newContext({ viewport: { width: 384, height: 256 }, offline: true })).newPage(), errors: string[] = []; page.on('pageerror', x => errors.push(String(x))); await page.goto('file://' + path.join(e.dir, 'scene.html'), { waitUntil: 'commit' });
    await page.waitForFunction(() => (window as unknown as { armatureReady?: boolean; armatureError?: string }).armatureReady || (window as unknown as { armatureError?: string }).armatureError, null, { timeout: 120000 });
    const got = await page.evaluate((ids: string[]) => { type V = { x: number; y: number; z: number }; type Mesh = { geometry: { boundingBox: { min: V; max: V; clone(): { applyMatrix4(m: unknown): { min: V; max: V } } } | null; computeBoundingBox(): void }; matrixWorld: unknown }; const w = window as unknown as { armatureError?: string; armature: { renderAt(t: number): void; scene: { getObjectByName(n: string): Mesh | undefined } } }; if (w.armatureError) return { error: w.armatureError, at: [] }; w.armature.renderAt(0);
      return { error: '', at: ids.map(id => { const m = w.armature.scene.getObjectByName(id); if (!m?.geometry) return null; m.geometry.computeBoundingBox(); const q = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld); return [(q.min.x + q.max.x) / 2, (q.min.y + q.max.y) / 2, (q.min.z + q.max.z) / 2]; }) }; }, had.map(o => o.id));
    assert.equal(got.error, ''); assert.deepEqual(errors, []); const off = had.map((o, i) => ({ id: o.id, by: got.at[i] ? Math.hypot(...o.centre.map((v: number, k: number) => v - got.at[i]![k])) : NaN })).filter(o => !(o.by < 0.02)); assert.deepEqual(off, [], 'these are not where they were');
  } finally { await b.close(); }
});

test('a page finishes its scene as the harness does: one without a camera is photographed, and what was never solved is put in its place', async () => {
  const h = await host.harness(), b = await chromium.launch({ headless: true, executablePath: h.launched.choice.executablePath, channel: h.launched.choice.channel }), cases: [string, string[], string][] = [
    // No camera and no solve(): the harness takes the picture that nobody asked for.
    ['no-camera', ['crate'], `const { part, shapes, mat } = arm.sdk; part('crate', shapes.box(1, 1, 1), mat.preset('oak'), { at: [0, 0.5, 0] }); arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));`],
    // A jug that was put in the air, and the desk it is said to be on made after it.
    ['no-solve', ['jug', 'desk'], `const { thing, table, photo } = arm.sdk; thing('jug', { at: [0, 1.4, 0], parts: [{ part: 'vessel', id: 'pot', width: 0.2, height: 0.3 }] }); table('desk', { height: 0.75 }); photo({ shows: ['jug on desk'] });`],
    // A mesh of three.js's own, with nothing of the kit: the plain view of the whole scene.
    ['no-kit', ['ball'], `const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5), new THREE.MeshStandardMaterial()); ball.name = 'ball'; ball.position.y = 0.5; arm.scene.add(ball, new THREE.HemisphereLight(0xffffff, 0x444444, 2));`]];
  try {
    for (const [name, ids, code] of cases) for (const assist of [false, true]) {
      const s = h.session(`${name}-${assist ? 'put-right' : 'as-it-is'}`); s.assist = assist; const r = await s.run(`import * as THREE from 'three';\nexport default async function (arm) { ${code} }`); assert.ok(r.facts, r.digest);
      const had = r.facts.objects.filter(o => ids.some(k => o.id.startsWith(k))).map(o => ({ id: o.id, centre: o.centre })), eye = r.facts.views[0]; assert.ok(ids.every(k => had.some(o => o.id.startsWith(k))), JSON.stringify(had));
      if (name === 'no-solve') assert.ok(had.find(o => o.id.startsWith('jug'))!.centre[1] < 1.1, `the harness has the jug at ${JSON.stringify(had)}`);
      const e = await exportRevision(s, { formats: ['html'], allowFailing: true }), page = await (await b.newContext({ viewport: { width: 256, height: 256 }, offline: true })).newPage(), errors: string[] = []; page.on('pageerror', x => errors.push(String(x))); await page.goto('file://' + path.join(e.dir, 'scene.html'), { waitUntil: 'commit' });
      await page.waitForFunction(() => (window as unknown as { armatureReady?: boolean; armatureError?: string }).armatureReady || (window as unknown as { armatureError?: string }).armatureError, null, { timeout: 120000 });
      const got = await page.evaluate((list: string[]) => {
        type V = { x: number; y: number; z: number }; type Mesh = { geometry: { boundingBox: { clone(): { applyMatrix4(m: unknown): { min: V; max: V } } } | null; computeBoundingBox(): void }; matrixWorld: unknown }; const w = window as unknown as { armatureError?: string; armature: { cameras: string[]; scene: { getObjectByName(n: string): Mesh | undefined }; renderer: { render(scene: unknown, camera: { isPerspectiveCamera?: boolean; matrixWorld: { elements: number[] } }): void }; renderAt(t: number): void } }; if (w.armatureError) return { error: w.armatureError, cameras: [], eye: [], at: [] };
        // The camera it draws with is the one it hands to the renderer.
        let eye: number[] = []; const R = w.armature.renderer, draw = R.render.bind(R); R.render = (scene, camera) => { if (camera.isPerspectiveCamera && !eye.length) eye = [...camera.matrixWorld.elements].slice(12, 15); draw(scene, camera); }; w.armature.renderAt(0.5); w.armature.renderAt(0);
        return { error: '', cameras: w.armature.cameras, eye, at: list.map(id => { const m = w.armature.scene.getObjectByName(id); if (!m?.geometry) return null; m.geometry.computeBoundingBox(); const q = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld); return [(q.min.x + q.max.x) / 2, (q.min.y + q.max.y) / 2, (q.min.z + q.max.z) / 2]; }) };
      }, had.map(o => o.id)); const off = (p: number[], q: number[] | null): number => (q?.length ? Math.hypot(...p.map((v, k) => v - q[k])) : Infinity), what = `${name}, ${assist ? 'put right' : 'as it is'}`;
      assert.equal(got.error, ''); assert.deepEqual(errors, []); assert.deepEqual(got.cameras, [eye.camera], what); assert.ok(off(eye.position, got.eye) < 0.01, `${what}: the page looks from ${got.eye}, the harness from ${eye.position}`); had.forEach((o, i) => assert.ok(off(o.centre, got.at[i]) < 0.005, `${what}: ${o.id} is at ${got.at[i]} and was at ${o.centre}`));
      await page.context().close(); await s.close();
    }
  } finally { await b.close(); }
});

test('slips that cost a small model a whole reply: a name it never uses, a second land, a photograph of nothing in particular', async () => {
  const h = await host.harness(), s = h.session('slips'); s.assist = true; s.shape = 1.5;
  const r = await s.run(`export default async function (arm) {
  const { water, land, part, assembly, geo, mat, look, photo, solve } = arm.sdk;
  look.outdoor({ time: 'day' }); land({ relief: 'level', cover: ['grass'] }); land({ relief: 'hills', rock: '#5a5a5a', path: true });
  assembly('post-box', [part('post', geo.cylinder(0.05, 1.2), mat.pbr({ color: 0x5a4632, roughness: 0.8 }), { at: [0, 0.6, 0] }), part('box', geo.box(0.4, 0.3, 0.25, { radius: 0.02 }), mat.pbr({ color: 0xaa2222, roughness: 0.5 }), { at: [0, 1.35, 0] })]);
  photo({ fill: 0.6 }); await solve();
}`);
  assert.deepEqual(r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []); assert.ok(r.notes.some(n => /land\(\) was called again: there is one land, and rock, path of the second call are added to it/.test(n)), r.notes.join('\n'));
  const p = await s.ensurePage(), q = await p.call('pictured', 1.5), box = q.things.find((x: { name: string }) => x.name === 'post-box')!; assert.ok(box.subject && box.high > 0.4 && box.high < 0.75, JSON.stringify(q.things));
  const bad = await s.run("export default async function (arm) {\n const { water, land } = arm.sdk;\n land({}); water({ level: 1 });\n}"); assert.match(bad.digest, /water does not exist\./);
});

test('what a request names is known by the last word of its name, and what was made far smaller is said', () => {
  assert.ok(namedIn('glass-teapot', 'hot tea poured from a teapot')); assert.ok(!namedIn('garden-bench', 'rain on a garden pond')); assert.ok(namedIn('ball-2', 'a red ball bounces'));
  const said = shrunk(['put right: thing "teapot": the whole of it is made 4.01 times smaller', 'put right: thing "lamp": it is made 6 times larger', 'put right: thing "teapot-2": it is made 1.2 times smaller'], 'tea from a teapot'); assert.equal(said.length, 1); assert.match(said[0], /teapot was made 4\.01 times smaller/);
});
test('what the request has going and stands still is named, and nothing else', () => {
  assert.equal(stoodStill('A red rubber ball bounces down a flight of stairs.', ['stairs', 'rubber-ball']), 'rubber-ball'); assert.equal(stoodStill('An open clock movement, its brass gears turning.', ['frame', 'gears']), 'gears'); assert.equal(stoodStill('A duck waddles past a bench under a turning mill.', ['bench']), null); assert.equal(stoodStill('A tray is tipped up.', ['tray']), 'tray');
});
