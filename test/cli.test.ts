// The command line as somebody runs it: a scene is built, then changed in words, by a stand-in model on this machine. Nothing asks a real model.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { FILM, filmTo, reads, type Sent } from './support/walker.ts';

const ROOT = path.resolve(import.meta.dirname, '..'); let work: string, model: http.Server, at = ''; const asked: string[] = [], answers: string[] = [];
before(async () => {
  work = mkdtempSync(path.join(os.tmpdir(), 'armature-cli-'));
  // What it is asked is told apart by its words: which pages it wants, what it sees, or the next answer in line.
  model = http.createServer((req, res) => { let body = ''; req.on('data', d => { body += d; }); req.on('end', () => { const t = body; let a = 'DONE'; if (/These pages say how to describe things/.test(t)) a = 'PAGES: nature\nLOOK UP: none'; else if (/art director who asked for a picture/.test(t)) a = '1. Nothing much.\n\nLIKENESS: 7\nTHERE: 7\nSOUND: 7\nPICTURE: 7'; else { const said = JSON.parse(t) as { model: string; messages: { role: string; content: unknown }[] }, last = said.messages.at(-1)!.content, clip = Array.isArray(last) && /You (?:look at pictures of a movement|mark the joints)/.test(t) ? reads((last as { type: string; text?: string; image_url?: { url: string } }[]).map((p): Sent => (p.type === 'image_url' ? { png: p.image_url!.url.split(',')[1] } : { text: p.text })), said.model === 'keen' ? 0.5 : 9) : null; if (clip !== null) a = clip; else { asked.push(t); a = answers.shift() ?? 'DONE'; } }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: a }, finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 10 } })); }); });
  await new Promise<void>(r => model.listen(0, '127.0.0.1', r)); at = `openai:stand-in@http://127.0.0.1:${(model.address() as AddressInfo).port}/v1`;
});
after(() => { model.close(); rmSync(work, { recursive: true, force: true }); });
const run = (...args: string[]) => new Promise<{ code: number | null; said: string }>(done => { const p = spawn(process.execPath, [path.join(ROOT, 'bin/armature.ts'), ...args], { env: { ...process.env, ARMATURE_WORKDIR: work } }); let said = ''; p.stdout.on('data', d => { said += d; }); p.stderr.on('data', d => { said += d; }); p.on('close', code => done({ code, said })); });
const program = (colour: string) => `import * as THREE from 'three';
export default async function (arm) {
  const { part, geo, mat, look, photo, solve } = arm.sdk;
  look.outdoor({ ground: { kind: 'grass' } });
  const cube = part('cube', geo.box(0.5, 0.5, 0.5, { radius: 0.02 }), mat.surface('plaster', { color: '${colour}' }), { at: [0, 0.25, 0] });
  photo({ of: cube, fill: 0.5 });
  await solve();
}`;
const newest = () => { const d = path.join(work, 'sessions/cube/revisions'), n = readdirSync(d).filter(x => /^\d{4}$/.test(x)).sort().at(-1)!; return readFileSync(path.join(d, n, 'program.js'), 'utf8'); };

let built = '';
test('a scene is built from the command line, and a change in words is made to it and to nothing else', async () => {
  answers.push('```js\n' + program('#aa3333') + '\n```'); const a = await run('run', '--model', at, '--tier', 'T2', '--session', 'cube', '--brief', 'a red cube on the grass', '--out', path.join(work, 'evidence')); assert.equal(a.code, 0, a.said); assert.match(a.said, /COMPLETE: every gate passes/);
  // It is kept as it was written, with what was asked for told in it.
  built = newest(); assert.equal(built.replace(", story: ['a red cube on the grass']", ''), program('#aa3333')); assert.match(built, /story:/);
  // The first request is not said again: it is kept beside the scene.
  asked.length = 0; answers.length = 0; answers.push("```edit\n{ color: '#aa3333' }\n=====\n{ color: '#2244cc' }\n```"); const b = await run('run', '--model', at, '--tier', 'T2', '--session', 'cube', '--change', 'make it blue', '--out', path.join(work, 'evidence')); assert.equal(b.code, 0, b.said);
  assert.equal(newest(), built.replaceAll('#aa3333', '#2244cc')); assert.match(asked[0], /It was asked for so: a red cube on the grass/); assert.match(asked[0], /NOW THEY ASK: make it blue/);
});
test('a change starts from the version the app stands at, and the app is told where it stands after', async () => {
  const app = path.join(work, 'sessions/cube/app.json'), revs = readdirSync(path.join(work, 'sessions/cube/revisions')).filter(x => /^\d{4}$/.test(x)).map(Number).sort((x, y) => x - y), first = revs.find(n => /#aa3333/.test(readFileSync(path.join(work, 'sessions/cube/revisions', String(n).padStart(4, '0'), 'program.js'), 'utf8')))!;
  writeFileSync(app, JSON.stringify({ title: 'A cube', brief: 'a red cube on the grass', items: [], current: first })); asked.length = 0; answers.length = 0; answers.push("```edit\n{ color: '#aa3333' }\n=====\n{ color: '#33aa44' }\n```");
  const r = await run('run', '--model', at, '--tier', 'T2', '--session', 'cube', '--change', 'make it green', '--out', path.join(work, 'evidence')); assert.equal(r.code, 0, r.said); assert.equal(newest(), built.replaceAll('#aa3333', '#33aa44')); const now = JSON.parse(readFileSync(app, 'utf8')) as { current: number; title: string }; assert.ok(now.current > first); assert.equal(now.title, 'A cube');
});
test('a change needs a scene that is there, and words', async () => {
  const none = await run('run', '--model', at, '--tier', 'T2', '--change', 'make it blue'); assert.equal(none.code, 2); assert.match(none.said, /--change needs --session/);
  const gone = await run('run', '--model', at, '--tier', 'T2', '--session', 'nobody', '--change', 'make it blue'); assert.equal(gone.code, 2); assert.equal(existsSync(path.join(work, 'sessions/nobody')), false, 'and none is made');
  const empty = await run('run', '--model', at, '--tier', 'T2', '--session', 'cube', '--change', ' '); assert.equal(empty.code, 2); assert.match(empty.said, /--change says what is to be different/);
});
test('a movement is read from a clip and kept for every scene, or comes with the request', async () => {
  const film = filmTo(path.join(work, 'film')), keen = at.replace('stand-in', 'keen'); const none = await run('movement'); assert.equal(none.code, 0, none.said); assert.match(none.said, /none are kept yet/);
  // One that cannot point says so, and nothing is kept.
  const blind = await run('movement', film, '--model', at, '--fps', String(FILM.fps)); assert.equal(blind.code, 2, blind.said); assert.match(blind.said, /stand-in cannot point at joints closely enough to read a movement/);
  const r = await run('movement', film, '--model', keen, '--fps', String(FILM.fps), '--name', 'Slow walk', '--who', 'the one in grey'); assert.equal(r.code, 0, r.said); assert.match(r.said, /(2[2-4]) of \1 moments marked/); assert.match(r.said, /'slow-walk': a person in grey, walks to the right, over and over, once round in (?:0\.9\d|1\.0\d) s, going ahead/); assert.match(r.said, /move: \{ like: 'slow-walk' \}/); assert.ok(existsSync(path.join(work, 'movements/slow-walk.json')) && existsSync(path.join(work, 'movements/slow-walk.png')));
  assert.match((await run('movement')).said, /^'slow-walk': a person in grey/m); assert.match((await run('movement', path.join(work, 'nothing.mp4'), '--model', keen)).said, /there is no file/);
  // With a request: read by one model, built by another, which is told how to use it.
  const walker = program('#aa3333').replace('photo, solve }', 'photo, solve, human }').replace('photo({ of: cube', "human('guard', { height: 1.8, at: [1, 0], move: { like: 'film' } });\n  photo({ of: cube"); asked.length = 0; answers.length = 0; answers.push('```js\n' + walker + '\n```'); const b = await run('run', '--model', at, '--tier', 'T2', '--session', 'guard', '--brief', 'a guard walks past a cube', '--clip', film, '--reader', keen, '--fps', String(FILM.fps), '--out', path.join(work, 'evidence')); assert.equal(b.code, 0, b.said); assert.match(b.said, /moments marked/); assert.match(asked[0], /THEIR CLIP: with the request came a clip/); assert.ok(existsSync(path.join(work, 'sessions/guard/movements/film.json')));
  assert.match((await run('run', '--model', at, '--tier', 'T2', '--brief', 'x', '--clip', film, '--from', 'soon')).said, /--from is a time in seconds/);
});
