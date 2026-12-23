// The modelling benchmark: node scripts/bench.ts <step>
//   refs                              make the reference pictures that are rendered from the calibration models
//   serve --run <name> --dir <folder> [--only a,b] [--deep] [--tag=-2]
//                                     the app's own driver for each brief, with a bridge where the model would be: each tool
//                                     call a builder makes through the client written to <folder>/<brief>/arm is one turn of
//                                     the driver's loop, so the builder gets what a model in the app gets (the instructions,
//                                     the coaching, the comparison rounds before "done") and nothing else. No model is called.
//   snap --run <name>                 save the picture each session of a run ended on (with the version that made it), and what it cost
//   sheet --runs a,b,c [--labels ..]  one contact sheet per brief from those: the reference, then each run. Where a brief was run more
//                                     than once, middle.json in the run's folder says which one is shown, as {"village": "-2"}
//   file --run <name> --brief <id> --code <file>    run a program as the next revision of a brief's session
// A run lives in .armature/bench/runs/<name>/ and is a harness work folder of its own.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { Harness } from '../src/host/harness.ts';
import { createHost } from '../src/host/tools.ts';
import { drive } from '../src/host/driver.ts';
import { bridge } from '../src/host/bridge.ts';
import { DEEP, ORDINARY } from '../src/host/guided.ts';
import { ROOT } from '../src/host/server.ts';

interface Brief { id: string; kind: string; reference: string | null; text: string }
const BENCH = path.resolve(process.env.ARMATURE_BENCH ?? path.join(ROOT, '.armature/bench')), REFS = path.join(BENCH, 'refs');
// The ten, and those of other kinds that nothing was tuned on (their ids start with h-, and the newer ones with n-).
const briefs = ['briefs', 'heldout', 'heldout-2'].flatMap(f => (JSON.parse(readFileSync(path.join(ROOT, `eval/modelling/${f}.json`), 'utf8')) as { briefs: Brief[] }).briefs);
const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { run: { type: 'string' }, port: { type: 'string' }, runs: { type: 'string' }, labels: { type: 'string' }, brief: { type: 'string' }, code: { type: 'string' }, only: { type: 'string' }, out: { type: 'string' }, tag: { type: 'string' }, dir: { type: 'string' }, turns: { type: 'string' }, deep: { type: 'boolean' } } });
const workOf = (run: string) => path.join(BENCH, 'runs', run);
const need = (x: string | undefined, what: string) => x ?? (() => { throw new Error(`--${what} is required`); })();
/** A brief's session in a run, with its reference picture beside it as the app would put it. */
function prepare(run: string, b: Brief, tag = '') {
  const dir = path.join(workOf(run), 'sessions', b.id + tag);
  mkdirSync(path.join(dir, 'references'), { recursive: true });
  if (b.reference && !existsSync(path.join(dir, 'references/1.png'))) copyFileSync(path.join(REFS, b.reference), path.join(dir, 'references/1.png'));
}
const strip = (u: string) => Buffer.from(u.replace(/^data:image\/png;base64,/, ''), 'base64');

interface Spent { turns: number; input: number; output: number; cacheRead: number; minutes: number }
const k = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : `${Math.round(n / 1000)}k`);
/** What a run cost, for the line under its picture. */
const costLine = (u: Spent) => `${k(u.input + u.output)} tokens (${k(u.cacheRead)} of them cached, ${k(u.output)} written), ${u.turns} turns, ${u.minutes.toFixed(1)} min`;
/** The builder's whole world: a client that sends one tool call and prints what comes back, pictures saved as files. */
const CLIENT = `#!/usr/bin/env node
const fs = require('fs'), path = require('path'), http = require('http');
const { url, token } = JSON.parse(fs.readFileSync(path.join(__dirname, '.arm.json'), 'utf8')), a = process.argv.slice(2);
const usage = 'arm start | arm <tool> [json arguments, or @file.json] [--code program.js] | arm done "what you built"';
if (!a.length) { console.log(usage); process.exit(1); }
let body;
if (a[0] === 'start') body = { start: true };
else if (a[0] === 'wait') body = { wait: true };
else if (a[0] === 'answer') body = { text: fs.readFileSync(a[1], 'utf8') };
else if (a[0] === 'done') body = { text: a[1] || 'done' };
else {
  const k = a.indexOf('--code'); let args = {};
  const j = a.slice(1).find((x, i) => !(k > 0 && (i + 1 === k || i + 1 === k + 1)));
  try { if (j) args = JSON.parse(j[0] === '@' ? fs.readFileSync(j.slice(1), 'utf8') : j); } catch (e) { console.log('the arguments are not valid JSON: ' + e.message); process.exit(1); }
  if (k > 0) args.code = fs.readFileSync(a[k + 1], 'utf8');
  body = { call: { name: a[0], args } };
}
const req = http.request(url, { method: 'POST', headers: { authorization: 'Bearer ' + token } }, res => {
  let s = ''; res.setEncoding('utf8'); res.on('data', d => (s += d)); res.on('end', () => {
    const r = JSON.parse(s || '{}'); if (r.late) console.log('(This is the answer to your earlier call, which had not reached you. What you just sent was not run.)'); if (r.error) { console.log('error: ' + r.error); process.exit(1); }
    if (r.system) { const told = fs.existsSync(path.join(__dirname, 'instructions.md')); fs.writeFileSync(path.join(__dirname, 'instructions.md'), r.system); fs.writeFileSync(path.join(__dirname, 'tools.json'), JSON.stringify(r.tools, null, 1)); console.log((told ? 'YOUR INSTRUCTIONS HAVE CHANGED: a new conversation begins. Read instructions.md again' : 'Read instructions.md (your instructions and the SDK reference) and tools.json (your tools) in this folder.\\n')); }
    let n = fs.readdirSync(__dirname).filter(f => /^picture-/.test(f)).length;
    for (const p of r.parts || []) { if (p.type === 'text') console.log(p.text); else { const f = path.join(__dirname, 'picture-' + String(++n).padStart(3, '0') + '.png'); fs.writeFileSync(f, Buffer.from(p.png, 'base64')); console.log('[picture: ' + f + ']'); } }
    if (r.idle) console.log('No question yet. Run ./arm wait again.');
    if (r.finished) console.log('\\nFINISHED. Stop here.');
  });
});
req.on('error', e => { console.log('error: ' + e.message); process.exit(1); }); req.end(JSON.stringify(body));
`;

const step = positionals[0];
if (step === 'refs') {
  const h = await Harness.start({ workDir: path.join(BENCH, 'ref-work'), calibration: path.join(ROOT, '.armature/calibration') });
  const scene = (id: string, az: number, el: number, lens: number, bg: string, fit: number, floor = true) => `import * as THREE from 'three';
export default async function (arm) {
  const g = await arm.loadReference('${id}'); arm.scene.add(g);
  const b = new THREE.Box3().setFromObject(g), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), r = s.length() / 2;
  arm.sdk.look.preset('studio-soft'); arm.scene.background = new THREE.Color('${bg}');
  const floor = new THREE.Mesh(new THREE.CircleGeometry(r * 60, 64), new THREE.MeshStandardMaterial({ color: '${bg}', roughness: 0.95 })); floor.rotation.x = -Math.PI / 2; floor.name = 'floor'; if (${floor}) arm.scene.add(floor);
  for (const o of arm.scene.children) if (o.isDirectionalLight && o.position.x > 0) { o.position.normalize().multiplyScalar(r * 6); o.castShadow = true; o.intensity = 3.2; const k = o.shadow.camera; k.left = k.bottom = -r * 2; k.right = k.top = r * 2; k.near = r; k.far = r * 14; o.shadow.mapSize.set(4096, 4096); o.shadow.radius = 5; o.shadow.normalBias = r * 0.004; }
  arm.renderer.shadowMap.enabled = true;
  const cam = new THREE.PerspectiveCamera(${lens}, 1, r / 50, r * 200), az = ${az} * Math.PI / 180, el = ${el} * Math.PI / 180, d = r / Math.sin(${lens} * Math.PI / 360) * ${fit};
  cam.position.set(c.x + d * Math.cos(el) * Math.sin(az), c.y + d * Math.sin(el), c.z + d * Math.cos(el) * Math.cos(az)); cam.lookAt(c); arm.camera('hero', cam);
}`;
  for (const [name, code] of [['quadruped', scene('horse-statue-01', 15, 8, 24, '#c9c6bf', 0.86)], ['product', scene('camera-01', 24, 20, 28, '#d8d6d2', 0.8)], ['n-lantern', scene('lantern-01', 28, 12, 26, '#bfc3c4', 0.95, false)]] as const) {
    if (existsSync(path.join(REFS, `${name}.png`))) continue;
    const s = h.session(name), r = await s.run(code); if (!r.facts) throw new Error(r.digest);
    writeFileSync(path.join(REFS, `${name}.png`), strip((await (await s.ensurePage()).call('beauty', undefined, 900, true)).png!));
  }
  await h.stop();
} else if (step === 'serve') {
  const run = need(v.run, 'run'), only = v.only?.split(','), dir = path.resolve(need(v.dir, 'dir')), token = randomBytes(18).toString('hex');
  const routes = new Map<string, (body: { start?: boolean; wait?: boolean; text?: string; call?: { name: string; args: Record<string, unknown> } }) => Promise<unknown>>();
  const kept = new Map<string, unknown>();
  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
    const route = req.headers.authorization === `Bearer ${token}` ? routes.get(req.url ?? '') : undefined;
    if (!route) { res.writeHead(404); res.end(); return; }
    // A builder whose command gave up waiting gets the answer with its next call: it is kept until somebody has it.
    try { const out = kept.get(req.url!) ?? await route(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); kept.delete(req.url!); if (res.destroyed || req.socket.destroyed) { kept.set(req.url!, { ...out as object, late: true }); return; } res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(out)); }
    catch (e) { res.writeHead(500); res.end(JSON.stringify({ error: String((e as Error).message ?? e) })); }
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as { port: number };
  let open = 0;
  for (const b of briefs) {
    if (only && !only.includes(b.id)) continue;
    open++; const id = b.id + (v.tag ?? '');
    prepare(run, b, v.tag);
    // The driver's steps go to the builder; a question in a conversation of its own goes to another agent, who has the folder eye/ and knows nothing of the build.
    type Box = { reader: ((m: unknown) => void) | null; outbox: unknown; /** Handed out and not answered yet: given again to whoever asks again. */ due?: unknown }; const work: Box = { reader: null, outbox: null }, eye: Box = { reader: null, outbox: null }; let started = false, asking = false;
    // Every further first version is written by somebody who has seen nothing of this build, as in the app, where it is a new conversation: folders v2, v3, ...
    const versions = Array.from({ length: (v.deep ? DEEP : ORDINARY).drafts - 1 }, (): Box & { told: string } => ({ reader: null, outbox: null, told: '' })); let at: Box = work, told = '';
    const put = (b: Box, m: unknown) => { b.due = m; if (b.reader) { const r = b.reader; b.reader = null; r(m); } else b.outbox = m; };
    const next = (b: Box, patience?: number) => new Promise<unknown>(r => { b.reader?.({ parts: [], idle: true }); b.reader = null; if (!b.outbox && b.due) { r(b.due); return; } if (b.outbox) { const m = b.outbox; b.outbox = null; r(m); return; } b.reader = r; if (patience) setTimeout(() => { if (b.reader === r) { b.reader = null; r({ parts: [], idle: true }); } }, patience); });
    const line = bridge(`bridge-${run}`, a => {
      asking = a.question; if (a.question) return put(eye, { parts: [{ type: 'text', text: a.system! }, ...a.parts] });
      const n = a.begins ? Number(/This is first version number (\d+) of/.exec(a.parts.map(p => (p.type === 'text' ? p.text : '')).join('\n'))?.[1] ?? 0) : 0, was = at; if (a.begins) at = versions[n - 2] ?? work;
      if (was !== at && was !== work) put(was, { finished: true, parts: [] });
      const own = at === work ? told : (at as Box & { told: string }).told, fresh = own !== a.full.system; if (at === work) told = a.full.system; else (at as Box & { told: string }).told = a.full.system;
      put(at, { ...(fresh ? { system: a.full.system, tools: a.full.tools } : {}), parts: [...(a.begins ? [{ type: 'text', text: 'A NEW CONVERSATION, complete in itself:' }] : []), ...a.parts], mode: a.json ? 'describe' : 'tools' });
    }), client = line.client;
    const begin = () => {
      const host = createHost({ workDir: workOf(run) });
      void drive({ host, client, brief: b.text, images: b.reference ? [readFileSync(path.join(REFS, b.reference)).toString('base64')] : [], stepDown: true, seedRequest: true, finishLook: true, ...(v.deep ? { deep: true } : {}), tier: 'T2', session: id, budget: { maxTurns: Number(v.turns ?? (v.deep ? 100 : 40)), maxMinutes: 180, maxTokens: Infinity }, ask: async () => ({}), artifacts: path.join(workOf(run), 'sessions', id, 'runs', Date.now().toString(36)) })
        .then(r => { console.log(`${id}: ${r.stop}, revision ${r.revision} of ${r.revisions}, ${r.passes ? 'passes' : `fails ${r.failing.join(', ')}`}, ${costLine(r.usage)}`); put(eye, { finished: true, parts: [] }); for (const b of versions) put(b, { finished: true, parts: [] }); put(work, { finished: true, stop: r.stop, parts: [{ type: 'text', text: `The run is over (${r.stop}${r.error ? `: ${r.error}` : ''}).` }] }); },
          e => { console.log(`${id}: error ${e}`); put(eye, { finished: true, parts: [] }); for (const b of versions) put(b, { finished: true, parts: [] }); put(work, { finished: true, stop: 'error', parts: [{ type: 'text', text: `The run ended with an error: ${e}` }] }); })
        .finally(async () => { await host.stop(); if (--open === 0) { setTimeout(() => process.exit(0), 3000); } });
    };
    routes.set(`/${id}`, async body => {
      if (body.start) { if (started) throw new Error('already started'); started = true; begin(); return next(work); }
      if (body.wait) return next(work, 150_000);
      if (!line.waiting() || asking || at !== work) throw new Error('there is nothing to answer at this moment: run ./arm wait');
      work.due = undefined; const reply = next(work, 400_000); line.answer(body.call ? { text: body.text, call: body.call } : { text: body.text ?? '' }); return reply;
    });
    versions.forEach((box, i) => routes.set(`/${id}/v${i + 2}`, async body => {
      if (!body.call && body.text === undefined) return next(box, 150_000);
      if (!line.waiting() || asking || at !== box) throw new Error('there is nothing to answer at this moment: run ./arm wait');
      box.due = undefined; const reply = next(box, 400_000); line.answer(body.call ? { text: body.text, call: body.call } : { text: body.text ?? '' }); return reply;
    }));
    routes.set(`/${id}/eye`, async body => {
      if (body.text === undefined) return next(eye, 150_000);
      if (!line.waiting() || !asking) throw new Error('there is no question to answer: run ./arm wait'); eye.due = undefined; const reply = next(eye, 150_000); line.answer({ text: body.text }); return reply;
    });
    for (const [home, at] of [[path.join(dir, id), id], [path.join(dir, id, 'eye'), `${id}/eye`], ...versions.map((_, i) => [path.join(dir, id, `v${i + 2}`), `${id}/v${i + 2}`])]) {
      mkdirSync(home, { recursive: true }); writeFileSync(path.join(home, '.arm.json'), JSON.stringify({ url: `http://127.0.0.1:${port}/${at}`, token }), { mode: 0o600 });
      writeFileSync(path.join(home, 'arm'), CLIENT, { mode: 0o755 });
    }
  }
  console.log(`serving ${run}: ${[...routes.keys()].join(' ')} (pid ${process.pid})`);
  process.on('SIGTERM', () => process.exit(0));
} else if (step === 'file') {
  const run = need(v.run, 'run'), b = briefs.find(x => x.id === need(v.brief, 'brief'))!; prepare(run, b);
  const h = await Harness.start({ workDir: workOf(run) }), s = h.session(b.id), r = await s.run(readFileSync(need(v.code, 'code'), 'utf8'));
  console.log(r.digest);
  if (r.facts) { const p = await s.ensurePage(), dir = s.revisionDir(r.revision); writeFileSync(path.join(dir, 'hero.png'), strip((await p.call('beauty', undefined, 900, true)).png!)); writeFileSync(path.join(dir, 'overview.png'), strip((await p.call('look', 'overview', 512)).png)); console.log(`pictures: ${dir}/hero.png overview.png${b.reference ? ' reference-view.png' : ''}`); }
  await h.stop();
} else if (step === 'snap') {
  // What each session of a run ended on, drawn by the version of the harness that made it: sheets are put together from these files.
  const run = need(v.run, 'run'), only = v.only?.split(','), out = path.join(workOf(run), 'final'), h = await Harness.start({ workDir: workOf(run) }); mkdirSync(out, { recursive: true });
  const all = briefs.flatMap(b => ['', '-2', '-3'].map(t => ({ ...b, id: b.id + t, of: b.id })));   // a brief run again has a tag
  await Promise.all(all.filter(b => (!only || only.includes(b.id) || only.includes(b.of)) && existsSync(path.join(workOf(run), 'sessions', b.id, 'revisions'))).map(async b => {
    const s = h.session(b.id), runs = path.join(workOf(run), 'sessions', b.id, 'runs'), left = existsSync(runs) ? readdirSync(runs).sort().map(r => path.join(runs, r, 'result.json')).filter(existsSync).at(-1) : undefined,
      // What the run left, which is not always its last try; the last that ran while it is still going.
      done = left ? JSON.parse(readFileSync(left, 'utf8')) as { revision: number | null; usage: Spent } : null, rev = done?.revision ?? s.revisions().filter(n => s.facts(n)).at(-1); if (!rev) { writeFileSync(path.join(out, `${b.id}.json`), JSON.stringify({ note: 'nothing that ran' })); return; }
    await s.revert(rev); const p = await s.ensurePage();
    writeFileSync(path.join(out, `${b.id}.png`), b.reference ? Buffer.from((await s.compareReference(p))!.png, 'base64') : strip((await p.call('beauty', undefined, 640, true)).png!));
    writeFileSync(path.join(out, `${b.id}-overview.png`), strip((await p.call('look', 'overview', 384)).png));
    writeFileSync(path.join(out, `${b.id}.json`), JSON.stringify({ note: `revision ${rev} of ${s.revisions().length}, ${s.record(rev).gates.filter(g => !g.ok).length} checks failing`, ...(done?.usage.input ? { cost: costLine(done.usage), usage: done.usage } : {}) })); await s.close();
  }));
  await h.stop();
} else if (step === 'sheet') {
  const runs = need(v.runs, 'runs').split(','), labels = v.labels?.split(',') ?? runs, only = v.only?.split(','), out = path.resolve(v.out ?? path.join(BENCH, 'sheets')); mkdirSync(out, { recursive: true });
  const { launchBrowser } = await import('../src/host/browser.ts'), l = await launchBrowser({}), page = await l.browser.newPage({ viewport: { width: 2600, height: 1400 } });
  const row = (b: Brief) => {
    const cells = [...(b.reference ? [{ label: 'reference', png: path.join(REFS, b.reference), note: '' }] : []), ...runs.map((r, i) => { const m = path.join(workOf(r), 'middle.json'), which = existsSync(m) ? (JSON.parse(readFileSync(m, 'utf8')) as Record<string, string>)[b.id] ?? '' : '', f = path.join(workOf(r), 'final', b.id + which); return { label: labels[i], png: `${f}.png`, ...(existsSync(`${f}.json`) ? JSON.parse(readFileSync(`${f}.json`, 'utf8')) as { note: string; cost?: string } : { note: 'not run' }) }; })] as { label: string; png: string; note: string; cost?: string }[];
    return `<div style="display:flex;gap:12px;padding:10px;align-items:flex-start">${cells.map(c => `<div style="width:400px"><div>${b.id}: ${c.label}</div><div style="font:13px system-ui;color:#555;min-height:20px">${c.note}${c.cost ? `<br>${c.cost}` : ''}</div>${existsSync(c.png) ? `<img width=400 src="data:image/png;base64,${readFileSync(c.png).toString('base64')}">` : '<div style="width:400px;height:400px;background:#ddd"></div>'}</div>`).join('')}</div>`;
  };
  const list = briefs.filter(b => !only || only.includes(b.id)), draw = async (html: string, file: string) => { await page.setContent(`<body style="margin:0;background:#fff;font:600 18px system-ui"><div id=r style="display:inline-block">${html}</div></body>`); await page.locator('#r').screenshot({ path: file }); console.log(file); };
  if (v.out && list.length > 1) await draw(list.map(row).join(''), path.join(out, 'all.png')); else for (const b of list) await draw(row(b), path.join(out, `${b.id}.png`));
  await l.browser.close();
} else throw new Error('steps: refs, serve, file, snap, sheet');
