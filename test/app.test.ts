// The app: who may call it, what it does with a key, a scene built, asked
// about, changed, restored and exported through it, and an evaluation run. Every model is a
// stand-in on this machine: no test calls a real API or touches the real Keychain.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { GATES } from '../src/host/harness.ts';
import http from 'node:http';
import { mkdtempSync, rmSync, readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startApp, type App } from '../src/app/server.ts';
import type { Preset, Vault } from '../src/app/connections.ts';
import { titleOf } from '../src/app/studio.ts';
import { findWindowBrowser } from '../src/app/window.ts';
import { launchBrowser } from '../src/host/browser.ts';
import { asFilm, filmTo, reads, type Sent } from './support/walker.ts';

const KEY = ['sk', 'test-not-a-real-key-0123456789abcdef'].join('-');
const PROGRAM = (cubeY: number, colour = '0xcc3333') => `import * as THREE from 'three';
export default function (arm) {
  const f = new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, 6), new THREE.MeshStandardMaterial({ color: 0x777777 })); f.name = 'floor'; f.position.y = -0.05; arm.scene.add(f);
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: ${colour} })); m.name = 'cube'; m.position.y = ${cubeY}; arm.scene.add(m);
  arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
  const c = new THREE.PerspectiveCamera(45, 1, 0.1, 100); c.position.set(3, 2, 4); c.lookAt(0, 0.5, 0); arm.camera('hero', c);
}`;
const PAGE = `<!doctype html><html><head></head><body><script type="module">
import * as THREE from 'three';
const renderer = new THREE.WebGLRenderer(); renderer.setSize(innerWidth, innerHeight); document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100); camera.position.set(3, 2, 4); camera.lookAt(0, 0.5, 0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
const f = new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, 6), new THREE.MeshStandardMaterial()); f.name = 'desk'; f.position.y = -0.05; scene.add(f);
const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()); m.name = 'lamp'; m.position.y = 0.5; scene.add(m);
function frame() { requestAnimationFrame(frame); renderer.render(scene, camera); } frame();
</script></body></html>`;

type OaBody = { model: string; messages: { role: string; content: unknown }[]; tools?: { function: { name: string } }[] };
type Reply = { content: string | null; call?: { name: string; args: unknown } };
/** How far beside the joints each stand-in points, in hundredths of the height: small ones cannot do it, as in life. */
const POINTS: Record<string, number> = { 'claude-sonnet-5-6': 0.5, 'small-one': 9 };
/** What the stand-in model says: a fixed script, chosen from what it was sent. */
function script(b: OaBody): Reply {
  const tools = (b.tools ?? []).map(t => t.function.name), text = (c: unknown) => (Array.isArray(c) ? c.map(p => (p as { text?: string }).text ?? '').join('\n') : String(c ?? '')), step = b.messages.filter(m => m.role === 'assistant').length;
  const about = String(b.messages.find(m => m.role === 'system')?.content ?? '');
  if (/^You (?:look at pictures of a movement|mark the joints of a body)/.test(about)) return { content: reads((b.messages.at(-1)!.content as { type: string; text?: string; image_url?: { url: string } }[]).map((p): Sent => (p.type === 'image_url' ? { png: p.image_url!.url.split(',')[1] } : { text: p.text })), POINTS[b.model] ?? 9) ?? 'nothing' };
  if (/^You judge pictures/.test(about)) return { content: '1. It is the better one.' };
  if (/^You plan 3D scenes/.test(about)) return { content: 'things' };
  // A described build has no tools: it answers with programs and with edits to them. The first program lets the cube float; shown what the checks say, it is lowered.
  if (/^You are an experienced 3D artist/.test(about)) {
    const last = text(b.messages.at(-1)?.content), lines = (from: string, to: string) => ({ content: '```edit\n' + from + '\n=====\n' + to + '\n```' });
    if (/THEIR CLIP: /.test(last) && /THE REQUEST: /.test(last)) return { content: 'Somebody who walks.\n```js\n' + PROGRAM(0.5).replace('arm.scene.add(new THREE.Hemi', "arm.sdk.human('walker', { height: 1.7, at: [1.4, 0], move: { like: '" + /move: \{ like: '([^']+)'/.exec(last)![1] + "' } });\n  arm.scene.add(new THREE.Hemi") + '\n```' };
    if (/NOW THEY ASK: /.test(last)) return lines('new THREE.MeshStandardMaterial({ color: 0xcc3333 })', 'new THREE.MeshStandardMaterial({ color: 0xb08d3c })');
    if (/FAIL supported: cube/.test(last)) return lines('m.position.y = 0.9;', 'm.position.y = 0.5;');
    return /THE REQUEST: /.test(last) ? { content: 'A cube over a floor.\n```js\n' + PROGRAM(0.9) + '\n```' } : { content: 'DONE' };
  }
  if (!tools.length) return { content: PAGE };
  if (tools.includes('run_page')) return step ? { content: 'done' } : { content: null, call: { name: 'run_page', args: { html: PAGE } } };
  return { content: 'A cube over a floor.', call: { name: 'arm_run', args: { code: PROGRAM(0.5) } } };
}
const completion = (r: Reply) => JSON.stringify({ choices: [{ message: { role: 'assistant', content: r.content, tool_calls: r.call ? [{ id: `call_${Math.random().toString(36).slice(2, 10)}`, type: 'function', function: { name: r.call.name, arguments: JSON.stringify(r.call.args) } }] : undefined }, finish_reason: r.call ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 1000, completion_tokens: 200 } });

const seen: OaBody[] = [], hostedKeys: (string | null)[] = [];
let delay = 0, modelServer: http.Server, SPEC = '';
/** Hosted APIs, as far as the app goes: they list models and answer for one key. Nothing leaves this machine. */
const net = (async (u: string | URL | Request, init?: RequestInit) => {
  const url = new URL(String(u instanceof Request ? u.url : u)), headers = new Headers(init?.headers ?? (u instanceof Request ? u.headers : undefined));
  if (url.hostname === '127.0.0.1') return fetch(u, init);
  const key = headers.get('x-api-key') ?? (headers.get('authorization') ?? '').replace(/^Bearer /, '') ?? null; hostedKeys.push(key);
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  if (key !== KEY) return json(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid key' } });
  if (url.pathname === '/v2/models') return json(200, { data: [{ id: 'claude-sonnet-5-6', pricing: { prompt: '0.000002', completion: '0.00001' } }] });
  if (url.pathname.endsWith('/models')) return url.hostname === 'hosted.test' ? json(200, { data: [{ id: 'big-one', top_provider: { max_completion_tokens: 64000 }, pricing: { prompt: '0.000003', completion: '0.000015', input_cache_read: '0.0000003' } }] }) : json(200, { data: [{ id: 'claude-sonnet-5-5', type: 'model', display_name: 'Sonnet', created_at: '2026-01-01T00:00:00Z' }], has_more: false, first_id: 'claude-sonnet-5-5', last_id: 'claude-sonnet-5-5' });
  const b = JSON.parse(String(init?.body)) as OaBody; seen.push(b);
  return new Response(completion(script(b)), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

const kept = new Map<string, string>(), vaultCalls: string[] = [];
const vault: Vault = { available: true, async get(id) { vaultCalls.push(`get ${id}`); return kept.get(id) ?? null; }, async set(id, k) { vaultCalls.push(`set ${id}`); kept.set(id, k); }, async remove(id) { vaultCalls.push(`remove ${id}`); kept.delete(id); } };

let work: string, app: App, base: string, secret: string, closed = 0, stamps = 0;
const call = async (method: string, route: string, body?: unknown, headers: Record<string, string> = { 'x-armature-secret': secret }) => {
  const r = await fetch(base + route, { method, headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) as Record<string, any> | null, headers: r.headers };
};
const raw = (route: string) => fetch(base + route, { headers: { 'x-armature-secret': secret } });
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
/** Ask for a scene until it is as wanted (a run is slow on a loaded machine: three minutes at most). */
async function until(id: string, done: (s: Record<string, any>) => boolean, what: string): Promise<Record<string, any>> {
  let s: Record<string, any> = {};
  for (let i = 0; i < 1800; i++) { s = (await call('GET', `/api/scenes/${id}?since=0`)).body!; if (done(s)) return s; await wait(100); }
  throw new Error(`the scene never got to: ${what}. Last: ${JSON.stringify({ state: s.state, running: s.running, items: (s.items ?? []).map((i: { kind: string }) => i.kind) })}`);
}
const conn = async (id: string) => ((await call('GET', '/api/app')).body!.connections as Record<string, any>[]).find(c => c.id === id)!;
const walk = (d: string, out: string[] = []) => { for (const n of readdirSync(d)) { const f = path.join(d, n); if (statSync(f).isDirectory()) walk(f, out); else out.push(f); } return out; };

before(async () => {
  modelServer = http.createServer((req, res) => {
    const send = (text: string) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(text); };
    if (req.method === 'GET') return send(JSON.stringify({ data: [{ id: 'small-one' }, { id: 'small-two' }] }));
    let body = ''; req.on('data', c => { body += c; }); req.on('end', () => { const b = JSON.parse(body) as OaBody; seen.push(b); setTimeout(() => send(completion(script(b))), delay); });
  });
  await new Promise<void>(r => modelServer.listen(0, '127.0.0.1', r));
  const local = `http://127.0.0.1:${(modelServer.address() as { port: number }).port}/v1`; SPEC = `openai:small-one@${local}`;
  const presets: Preset[] = [
    { id: 'anthropic', name: 'Anthropic', api: 'anthropic', local: false, keysUrl: 'https://platform.claude.com/settings/keys' },
    { id: 'hosted', name: 'Hosted', api: 'openai', baseUrl: 'https://hosted.test/v1', local: false },
    { id: 'runtime', name: 'Runtime', api: 'openai', baseUrl: local, local: true },
    { id: 'absent', name: 'Absent', api: 'openai', baseUrl: 'http://127.0.0.1:9/v1', local: true },
  ];
  work = mkdtempSync(path.join(os.tmpdir(), 'armature-app-'));
  app = await startApp({ workDir: path.join(work, 'state'), artifacts: path.join(work, 'artifacts'), fetch: net, vault, presets, stamp: () => `test${++stamps}`, onWindowClosed: () => { closed++; } });
  base = app.origin; secret = app.secret;
});
after(async () => { await app.close(); await new Promise(r => modelServer.close(r)); rmSync(work, { recursive: true, force: true }); });

test('the window and its calls answer only this machine, with the secret; a door lets one window in once', async () => {
  assert.equal(new URL(app.url).hostname, '127.0.0.1');
  assert.equal((await fetch(base + '/')).status, 403); assert.equal((await fetch(base + '/?k=wrong')).status, 403);
  const page = await fetch(app.url), html = await page.text(), csp = page.headers.get('content-security-policy')!;
  assert.equal(page.status, 200); assert.match(html, /<div id="app" class="app"><\/div>/); assert.ok(!html.includes(secret));
  assert.match(csp, /default-src 'none'; script-src 'self';.*connect-src 'self'.*frame-ancestors 'none'/); assert.doesNotMatch(csp, /unsafe-eval|script-src[^;]*unsafe-inline/); assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
  // The window's own files hold nothing private; nothing else is served from that folder.
  for (const f of ['app.js', 'eval.js', 'shot.js', 'app.css', 'icon.svg']) assert.equal((await fetch(`${base}/web/${f}`)).status, 200, f);
  for (const f of ['/web/index.html', '/web/../server.ts', '/web/%2e%2e/server.ts', '/src/app/server.ts', '/web/nothing.js']) assert.equal((await fetch(base + f)).status, 404, f);
  const js = readFileSync(new URL('../src/app/web/app.js', import.meta.url), 'utf8') + readFileSync(new URL('../src/app/web/eval.js', import.meta.url), 'utf8') + readFileSync(new URL('../src/app/web/shot.js', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/);
  // The calls need the secret in a header, which a page on another site cannot set, and the right Host.
  assert.equal((await call('GET', '/api/app', undefined, {})).status, 403); assert.equal((await call('GET', `/api/app?k=${secret}`, undefined, {})).status, 403);
  const rebound = await new Promise<number>(resolve => { http.get({ host: '127.0.0.1', port: new URL(base).port, path: '/api/app', headers: { host: 'evil.example', 'x-armature-secret': secret } }, r => { r.resume(); resolve(r.statusCode!); }); });
  assert.equal(rebound, 403);
  assert.equal((await call('GET', '/api/app')).status, 200); assert.equal((await call('GET', '/api/nothing')).status, 404);
  // The door: an address safe to show in a list of running commands. It opens once.
  const door = app.door(); assert.ok(!door.includes(secret));
  const through = await fetch(door, { redirect: 'manual' }); assert.equal(through.status, 302); assert.equal(through.headers.get('location'), `/?k=${secret}`);
  assert.equal((await fetch(door, { redirect: 'manual' })).status, 403);
});

test('a picture in the window has something in its place while it comes, and says so when it cannot be shown', async () => {
  const { browser } = await launchBrowser(); try {
    const page = await browser.newPage({ viewport: { width: 900, height: 700 } }), errors: string[] = []; page.on('pageerror', e => errors.push(String(e))); await page.goto(app.url); await page.waitForSelector('#app *');
    const seen = await page.evaluate(async () => {
      const { shot, whyNot } = await import('/web/shot.js' as string) as { shot(o: Record<string, unknown>): HTMLElement; whyNot(e: unknown): { text: string; again: boolean } }, c = document.createElement('canvas'); c.width = 40; c.height = 30; c.getContext('2d')!.fillRect(0, 0, 40, 30); const good = c.toDataURL(), out: Record<string, unknown> = {}, wait = (ms: number) => new Promise(r => setTimeout(r, ms)), look = (b: HTMLElement) => ({ state: b.dataset.state, busy: b.getAttribute('aria-busy'), text: b.textContent, img: b.querySelectorAll('img').length, button: b.querySelector('button')?.textContent ?? null });
      // While it comes there is no <img> without a picture, which a browser draws as a broken one.
      let give: (u: string) => void = () => undefined; const a = shot({ load: () => new Promise<string>(r => { give = r; }), alt: 'Views of revision 3', wait: 'Drawing the views' }); document.body.append(a); await wait(30); out.waiting = look(a); give(good); await wait(150); out.shown = { ...look(a), alt: a.querySelector('img')?.alt };
      // It fails once, says so, and comes when it is asked for again.
      let n = 0; const b = shot({ load: async () => { if (!n++) throw Object.assign(new Error('the page timed out after 90 s'), { status: 400 }); return good; }, alt: 'Views of revision 4' }); document.body.append(b); await wait(30); out.failed = look(b); b.querySelector('button')!.click(); await wait(150); out.again = look(b);
      // What is gone is not offered again; a thumbnail has its words in its title.
      const g = shot({ load: async () => { throw Object.assign(new Error('no such picture'), { status: 404 }); }, alt: 'Reference picture 1', small: true }); document.body.append(g); await wait(30); out.gone = { ...look(g), title: g.title, label: g.querySelector('[aria-label]')?.getAttribute('aria-label') };
      const broken = shot({ load: async () => 'data:image/png;base64,AAAA', alt: 'x' }); document.body.append(broken); await wait(120); out.broken = look(broken); out.offline = whyNot(new TypeError('Failed to fetch')); return out;
    }) as Record<string, { state: string; busy: string; text: string; img: number; button: string | null; alt?: string; title?: string; label?: string; again?: boolean }>;
    assert.deepEqual([seen.waiting.state, seen.waiting.busy, seen.waiting.img, seen.waiting.text], ['waiting', 'true', 0, 'Drawing the views']); assert.deepEqual([seen.shown.state, seen.shown.busy, seen.shown.img, seen.shown.alt], ['shown', 'false', 1, 'Views of revision 3']);
    assert.deepEqual([seen.failed.state, seen.failed.button], ['missing', 'Try again']); assert.match(seen.failed.text, /took too long/); assert.equal(seen.again.state, 'shown');
    assert.deepEqual([seen.gone.state, seen.gone.button, seen.gone.title], ['missing', null, 'This picture is no longer there.']); assert.match(seen.gone.label!, /Reference picture 1: This picture is no longer there/); assert.equal(seen.broken.state, 'missing'); assert.match(seen.offline.text, /not answering/); assert.deepEqual(errors, []);
    // Whoever asked for less movement gets none.
    await page.emulateMedia({ reducedMotion: 'reduce' }); assert.equal(await page.evaluate(async () => { const { shot } = await import('/web/shot.js' as string) as { shot(o: Record<string, unknown>): HTMLElement }, b = shot({ load: () => new Promise(() => undefined), alt: 'x' }); document.body.append(b); await new Promise(r => setTimeout(r, 30)); return getComputedStyle(b.querySelector('path')!).animationName; }), 'none');
  } finally { await browser.close(); }
});

test('the window is found among the browsers installed, or not at all', () => {
  const has = (...paths: string[]) => (p: string) => paths.includes(p);
  assert.equal(findWindowBrowser({ HOME: '/Users/x' }, 'darwin', has('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge')), '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
  assert.equal(findWindowBrowser({ HOME: '/Users/x' }, 'darwin', has('/Users/x/Applications/Chromium.app/Contents/MacOS/Chromium')), '/Users/x/Applications/Chromium.app/Contents/MacOS/Chromium');
  assert.equal(findWindowBrowser({ PATH: '/usr/bin:/opt/bin' }, 'linux', has('/opt/bin/chromium')), '/opt/bin/chromium');
  assert.equal(findWindowBrowser({ PATH: '/usr/bin' }, 'linux', has()), null);
  assert.equal(findWindowBrowser({ ARMATURE_APP_BROWSER: '/x/browser' }, 'darwin', has('/x/browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')), '/x/browser');
  assert.equal(findWindowBrowser({ ARMATURE_APP_BROWSER: '/gone' }, 'darwin', has('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')), null);
});

test('models come from anywhere: a runtime on this machine, a hosted API with a key, an address the user adds', async () => {
  for (let i = 0; i < 100 && (await conn('runtime')).status === 'unknown'; i++) await wait(50);
  const runtime = await conn('runtime');
  assert.equal(runtime.status, 'connected'); assert.equal(runtime.local, true); assert.equal(runtime.detail, '2 models');
  assert.deepEqual(runtime.models.map((m: { spec: string; tier: string; probed: boolean; price: unknown }) => [m.spec, m.tier, m.probed, m.price]), [[SPEC, 'T1', false, null], [SPEC.replace('small-one', 'small-two'), 'T1', false, null]]);
  assert.equal((await conn('absent')).status, 'offline');
  const hosted = await conn('hosted'); assert.equal(hosted.status, 'needs-key'); assert.equal(hosted.key, 'none'); assert.deepEqual(hosted.models, []);
  // A key that is not one, then one the API refuses, then the right one, remembered in the system's store.
  for (const bad of ['short', 'has spaces in it and is long enough', '']) assert.match((await call('POST', '/api/connections/hosted/key', { key: bad })).body!.error, /does not look like a key/);
  assert.equal((await call('POST', '/api/connections/hosted/key', { key: ['sk', 'wrong-key-0123456789abcdef0123'].join('-') })).status, 200);
  const refused = await conn('hosted'); assert.equal(refused.status, 'error'); assert.match(refused.detail, /The key was refused/); assert.equal(refused.key, 'session');
  assert.deepEqual((await call('POST', '/api/connections/hosted/key', { key: `  ${KEY}\n`, remember: true })).body, { note: null });
  const ok = await conn('hosted'); assert.equal(ok.status, 'connected'); assert.equal(ok.key, 'keychain'); assert.deepEqual(ok.models.map((m: { id: string; tier: string }) => [m.id, m.tier]), [['big-one', 'T2']]);
  // What the provider's listing says about a model is kept: how much it can write in one reply, and what it costs.
  assert.equal(ok.models[0].maxOutput, 64000); assert.deepEqual(ok.models[0].price, { in: 3, out: 15, cacheRead: 0.3 });
  assert.equal(kept.get('hosted'), KEY); assert.equal(hostedKeys.at(-1), KEY);
  // Anthropic takes the same key shape; its current models come with prices.
  assert.equal((await call('POST', '/api/connections/anthropic/key', { key: KEY })).status, 200);
  const anthropic = await conn('anthropic'); assert.equal(anthropic.status, 'connected'); assert.equal(anthropic.key, 'session');
  assert.deepEqual(anthropic.models.map((m: { spec: string; price: unknown }) => [m.spec, m.price]), [['anthropic:claude-sonnet-5-5', { in: 2, out: 10, cacheRead: 0.1, cacheWrite: 2.5 }]]);
  // The key never comes back to the window, is never written to a file of the app's, and is not put in the environment.
  const state = JSON.stringify((await call('GET', '/api/app')).body); assert.ok(!state.includes(KEY) && !state.includes('sk-'));
  assert.ok(walk(work).every(f => !readFileSync(f).includes(KEY))); assert.ok(!Object.values(process.env).includes(KEY));
  // Forgetting a key takes it out of memory and out of the store.
  assert.equal((await call('DELETE', '/api/connections/anthropic/key')).status, 200); assert.equal((await conn('anthropic')).key, 'none'); assert.ok(vaultCalls.includes('remove anthropic'));
  // An address of the user's own: checked, kept without any key, and removable. A built-in one is not.
  assert.match((await call('POST', '/api/connections', { name: 'Mine', baseUrl: 'not an address' })).body!.error, /not an address/);
  assert.match((await call('POST', '/api/connections', { name: 'Mine', baseUrl: 'ftp://host/v1' })).body!.error, /must start with http/);
  const added = (await call('POST', '/api/connections', { name: 'Mine', baseUrl: `${new URL(SPEC.split('@')[1]).origin}/v1/` })).body!.id as string;
  const mine = await conn(added); assert.equal(mine.custom, true); assert.equal(mine.local, true); assert.equal(mine.status, 'connected');
  assert.deepEqual(JSON.parse(readFileSync(path.join(work, 'state', 'app', 'connections.json'), 'utf8')).map((c: object) => Object.keys(c)), [['id', 'name', 'baseUrl']]);
  assert.equal((await call('DELETE', `/api/connections/${added}`)).status, 200); assert.equal(await conn(added), undefined);
  assert.match((await call('DELETE', '/api/connections/hosted')).body!.error, /only a connection you added/);
});

test('a scene is built by a model: its questions come to the user, a failing revision is fixed, and the result is shown and exported', async () => {
  assert.equal(titleOf('Please build a red cube resting on a floor. Name them.'), 'Red cube resting on a floor'); assert.equal(titleOf('  '), 'Untitled scene');
  assert.match((await call('POST', '/api/scenes', { brief: 'A red cube resting on a floor.', model: 'openai:nothing@http://127.0.0.1:9/v1', tier: 'auto' })).body!.error, /choose a model first/);
  assert.match((await call('POST', '/api/scenes', { brief: ' ', model: SPEC, tier: 'auto' })).body!.error, /describe what to build/);
  const id = (await call('POST', '/api/scenes', { brief: 'A red cube resting on a floor.', model: SPEC, tier: 'T2' })).body!.id as string;
  // What the brief leaves open is put to the person at the window before anything is built.
  let s = await until(id, x => !!x.running?.waiting, 'a question');
  const q = s.items.find((i: { kind: string }) => i.kind === 'question');
  assert.equal(s.state, 'running'); assert.equal(q.id, s.running.waiting); assert.equal(q.answers, null);
  assert.ok(q.questions.length >= 2 && q.questions.every((x: { text: string; options: string[]; default: string; why: string }) => x.text && x.options.includes(x.default) && x.why));
  assert.match((await call('POST', `/api/scenes/${id}/answer`, { question: 'wrong', answers: {} })).body!.error, /no longer open/);
  assert.equal((await call('POST', `/api/scenes/${id}/answer`, { question: q.id, answers: { style: 'Low-poly', nonsense: 7 } })).status, 200);
  // It makes a first version and a second that both fail a check, keeps the better, looks at it once, and what comes of that passes.
  s = await until(id, x => !x.running && x.items.some((i: { kind: string }) => i.kind === 'end'), 'the end of the run');
  const kinds = s.items.map((i: { kind: string }) => i.kind), runs = s.items.filter((i: { kind: string }) => i.kind === 'run'), end = s.items.at(-1);
  assert.deepEqual(kinds.filter((k: string) => k !== 'model' && k !== 'tool' && k !== 'note'), ['user', 'question', 'run', 'run', 'run', 'end']);
  assert.deepEqual(s.items.find((i: { kind: string }) => i.kind === 'question').answers, { style: 'Low-poly' });
  // What was studied and judged is told in the window's own words.
  assert.deepEqual(s.items.filter((i: { kind: string }) => i.kind === 'note').map((i: { text: string }) => i.text), ['Reading how to describe made objects: tools, machines, instruments, lamps, pots, toys, food.', 'First version 2, by itself; the better one is kept', 'Looking at the picture (1 of 1) and bettering what matters most.', 'Side by side, the new picture was judged the better. It stays.']); assert.ok(!s.items.some((i: { text?: string }) => /WRONG:|sharp edges/.test(i.text ?? '')));
  assert.ok(runs[0].fail >= 1 && runs[0].failing.some((f: { gate: string; message: string }) => f.gate === 'supported' && /cube/.test(f.message))); assert.ok(runs[1].fail >= 1); assert.equal(runs[2].fail, 0); assert.equal(runs[2].pass, GATES.length);
  assert.deepEqual([end.stop, end.passes, end.error, end.dollars], ['complete', true, null, null]); assert.ok(end.turns >= 4 && end.tokens === end.turns * 1200);
  assert.deepEqual([s.title, s.state, s.current, s.failing], ['Red cube resting on a floor', 'passing', 3, 0]); assert.deepEqual(s.revisionList.map((r: { n: number; failing: number }) => [r.n, r.failing > 0]), [[1, true], [2, true], [3, false]]);
  assert.ok(seen.some(b => b.messages.some(m => /The user was asked and answered:[\s\S]*style: Low-poly/.test(String(m.content)))));
  assert.deepEqual((await call('GET', '/api/app')).body!.scenes.map((x: { id: string; state: string; revisions: number }) => [x.id, x.state, x.revisions]), [[id, 'passing', 3]]);
  // What the window shows of a revision: its checks, its measurements, its program and its views.
  const rev = (await call('GET', `/api/scenes/${id}/revision?n=3`)).body!;
  assert.equal(rev.gates.length, GATES.length); assert.ok(rev.gates.every((g: { ok: boolean }) => g.ok)); assert.match(rev.program, /BoxGeometry\(1, 1, 1\)/); assert.match(rev.digest, /^REV 3 /);
  assert.match((await call('GET', `/api/scenes/${id}/revision?n=9`)).body!.error, /no such revision/);
  const png = Buffer.from(await (await raw(`/api/scenes/${id}/view?n=1&kind=overview`)).arrayBuffer()); assert.equal(png.subarray(1, 4).toString(), 'PNG'); assert.ok(png.length > 2000);
  assert.equal((await call('GET', `/api/scenes/${id}/view?n=2&kind=secrets`)).status, 400);
  // The scene itself runs in a frame of its own: reached by its own address, with no network and no way back to the app.
  const live = (await call('POST', `/api/scenes/${id}/live`, {})).body!; assert.match(live.token ?? JSON.stringify(live), /^[0-9a-f]{32}$/); assert.equal(live.revision, 3);
  const frame = await fetch(`${base}/live/${live.token}`), frameCsp = frame.headers.get('content-security-policy')!, frameHtml = await frame.text();
  assert.equal(frame.status, 200); assert.match(frameCsp, /^sandbox allow-scripts allow-pointer-lock; default-src 'none';/); assert.doesNotMatch(frameCsp, /allow-same-origin|connect-src[^;]*(http|'self')/);
  assert.match(frameHtml, /ArmatureScene\.mount/); assert.ok(!frameHtml.includes(secret)); assert.equal((await fetch(`${base}/live/${'0'.repeat(32)}`)).status, 404);
  // Exports are files that run without Armature.
  const out = (await call('POST', `/api/scenes/${id}/export`, { formats: ['html', 'module', 'glb'] })).body!;
  assert.deepEqual(out.files.map((f: { name: string }) => f.name).sort(), ['scene.glb', 'scene.html', 'scene.mjs']);
  const glb = await raw(`/api/scenes/${id}/file?name=scene.glb`); assert.equal(glb.status, 200); assert.match(glb.headers.get('content-disposition')!, /attachment; filename="scene\.glb"/); assert.equal(Buffer.from(await glb.arrayBuffer()).subarray(0, 4).toString(), 'glTF');
  for (const name of ['../app.json', 'export.json', 'scene.html/../../app.json']) assert.equal((await raw(`/api/scenes/${id}/file?name=${encodeURIComponent(name)}`)).status, 404, name);
  assert.match((await call('GET', '/api/scenes/nothing-here')).body!.error, /no such scene/); assert.equal((await call('GET', '/api/scenes/..%2F..')).status, 404);

  // The deep build is a switch of one message: what it costs is told beside it, and in the scene that is built so.
  const deep = (await call('GET', '/api/app')).body!.deep; assert.match(deep.cost, /^about [\d.]+x the tokens, [\d.]+x the time$/); assert.equal(deep.low, '');
  assert.equal((await call('POST', '/api/settings', { budget: { maxTurns: 40, maxMinutes: 60, maxTokens: 300_000 } })).status, 200); assert.match((await call('GET', '/api/app')).body!.deep.low, /of a large scene takes about .* and this run may use 300,000/);
  const id2 = (await call('POST', '/api/scenes', { brief: 'A red cube resting on a floor.', model: SPEC, tier: 'T2', deep: true })).body!.id as string; let d = await until(id2, x => !!x.running?.waiting, 'a question');
  assert.match(d.items.find((i: { kind: string }) => i.kind === 'note').text, /^Deep build: about [\d.]+x the tokens, [\d.]+x the time of an ordinary one\. A deep build of a large scene takes about/); await call('POST', `/api/scenes/${id2}/answer`, { question: d.running.waiting, answers: {} });
  await call('POST', `/api/scenes/${id2}/stop`, {}); d = await until(id2, x => !x.running, 'the end of the deep build'); await call('DELETE', `/api/scenes/${id2}`); await call('POST', '/api/settings', { budget: { maxTurns: 100, maxMinutes: 60, maxTokens: 2_000_000 } });

  // A change, in the user's words: the model is given the program that stands and edits it.
  delay = 500;
  assert.equal((await call('POST', `/api/scenes/${id}/message`, { text: 'Make the cube brass.', model: SPEC, tier: 'T1' })).status, 200);
  assert.match((await call('POST', `/api/scenes/${id}/message`, { text: 'And bigger.', model: SPEC, tier: 'T1' })).body!.error, /already being worked on/);
  assert.match((await call('POST', `/api/scenes/${id}/revert`, { revision: 1 })).body!.error, /stop the scene before going back/);
  assert.match((await call('DELETE', `/api/scenes/${id}`)).body!.error, /stop the scene before deleting it/);
  s = await until(id, x => !x.running && x.items.filter((i: { kind: string }) => i.kind === 'end').length === 2, 'the end of the change'); delay = 0;
  assert.deepEqual([s.state, s.current, s.revisions], ['passing', 4, 4]); assert.equal(s.items.filter((i: { kind: string }) => i.kind === 'user').at(-1).text, 'Make the cube brass.');
  const change = seen.find(b => /NOW THEY ASK: Make the cube brass\./.test(String(b.messages.find(m => m.role === 'user')?.content)))!;
  assert.match(String(change.messages.find(m => m.role === 'user')!.content), /A scene stands\. It was asked for so: A red cube resting on a floor\.[\s\S]*BoxGeometry\(1, 1, 1\)/);
  assert.match((await call('GET', `/api/scenes/${id}/revision?n=4`)).body!.program, /0xb08d3c/);

  // Going back to an earlier revision makes it the one the scene stands at, and the app remembers that.
  assert.equal((await call('POST', `/api/scenes/${id}/revert`, { revision: 1 })).status, 200);
  s = (await call('GET', `/api/scenes/${id}`)).body!; assert.deepEqual([s.current, s.state, s.revisions], [1, 'failing', 4]);
  assert.equal(JSON.parse(readFileSync(path.join(work, 'state', 'sessions', id, 'app.json'), 'utf8')).current, 1);
  assert.equal((await call('POST', `/api/scenes/${id}/live`, {})).body!.revision, 1);
  assert.match((await call('POST', `/api/scenes/${id}/revert`, { revision: 8 })).body!.error, /no revision 8/);

  // Stop: the run ends after the step it is on, and says so.
  delay = 1200;
  assert.equal((await call('POST', `/api/scenes/${id}/message`, { text: 'Make it blue.', model: SPEC, tier: 'T1' })).status, 200);
  assert.equal((await call('POST', `/api/scenes/${id}/stop`, {})).status, 200);
  s = await until(id, x => !x.running && x.items.filter((i: { kind: string }) => i.kind === 'end').length === 3, 'the stop'); delay = 0;
  assert.equal(s.items.at(-1).stop, 'stopped');

  // Renaming, and removing: the folder is moved aside, not destroyed.
  assert.equal((await call('POST', `/api/scenes/${id}/rename`, { title: '  The cube  ' })).status, 200); assert.equal((await call('GET', '/api/app')).body!.scenes[0].title, 'The cube');
  assert.equal((await call('POST', '/api/settings', { budget: { maxTurns: 12, maxMinutes: 9000, maxTokens: 'many' } })).status, 200);
  assert.deepEqual((await call('GET', '/api/app')).body!.settings, { budget: { maxTurns: 12, maxMinutes: 60, maxTokens: 2_000_000 }, lastModel: SPEC, lastTier: 'T1' });
  assert.equal((await call('DELETE', `/api/scenes/${id}`)).status, 200); assert.deepEqual((await call('GET', '/api/app')).body!.scenes, []);
  // Deleting removes the scene for good: nothing is kept in a trash folder.
  assert.ok(!existsSync(path.join(work, 'state', 'sessions', id))); assert.ok(!existsSync(path.join(work, 'state', 'trash'))); assert.deepEqual((await call('GET', '/api/app')).body!.trash, { scenes: 0 });
  assert.ok(walk(work).every(f => !readFileSync(f).includes(KEY)));
});

test('reference pictures go with a message to a model that can see; scenes can be archived and brought back', async () => {
  const PNG1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', pic = 'data:image/png;base64,' + PNG1;
  // What is not a small PNG, or too many of them, is refused before anything is written.
  const bad = async (images: unknown) => (await call('POST', '/api/scenes', { brief: 'A red cube like this one.', model: SPEC, tier: 'T2', images })).body!.error as string;
  assert.match(await bad(['data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=']), /must be a PNG image/); assert.match(await bad(['data:image/png;base64,' + Buffer.from('<script>alert(1)</script>'.repeat(4)).toString('base64')]), /must be a PNG image/);
  assert.match(await bad([pic, pic, pic, pic, pic]), /at most 4 pictures/); assert.match(await bad('x'), /images must be a list/); assert.match(await bad(['../../etc/passwd']), /must be a PNG image/);
  const before = (await call('GET', '/api/app')).body!.scenes.length;
  seen.length = 0;
  const id = (await call('POST', '/api/scenes', { brief: 'A red cube like this one.', model: SPEC, tier: 'T2', images: [pic, pic] })).body!.id as string;
  let s = await until(id, x => !!x.running?.waiting, 'a question');
  await call('POST', `/api/scenes/${id}/answer`, { question: s.running.waiting, answers: {} });
  s = await until(id, x => !x.running, 'the run to end');
  // The message shows its pictures, they are kept beside the scene, and the window can fetch them (with the secret only).
  assert.deepEqual(s.items[0].images, ['1.png', '2.png']);
  assert.deepEqual(readdirSync(path.join(work, 'state', 'sessions', id, 'references')), ['1.png', '2.png']);
  const got = await raw(`/api/scenes/${id}/reference?name=1.png`);
  assert.equal(got.status, 200); assert.equal(got.headers.get('content-type'), 'image/png'); assert.equal(Buffer.from(await got.arrayBuffer()).toString('base64'), PNG1);
  assert.equal((await raw(`/api/scenes/${id}/reference?name=..%2Fapp.json`)).status, 404); assert.equal((await fetch(`${base}/api/scenes/${id}/reference?name=1.png`)).status, 403);
  // The model was shown both, with the brief, in its first message.
  const asked = (q: RegExp) => seen.find(b => { const c = b.messages.findLast(m => m.role === 'user')!.content; return q.test(Array.isArray(c) ? c.map(p => (p as { text?: string }).text ?? '').join('\n') : String(c)); })!.messages.findLast(m => m.role === 'user')!.content;
  const first = asked(/THE REQUEST: /) as { type: string; text?: string; image_url?: { url: string } }[];
  assert.equal(first.filter(p => p.type === 'image_url').length, 2); assert.equal(first.findLast(p => p.type === 'image_url')!.image_url!.url, pic);
  assert.match(first.map(p => p.text ?? '').join('\n'), /THE REQUEST: A red cube like this one\.[\s\S]*The pictures that came with it are below; the last is the one to match/);
  // A mode that cannot see is told the pictures exist, and is not sent them.
  seen.length = 0;
  await call('POST', `/api/scenes/${id}/message`, { text: 'Make it brass.', model: SPEC, tier: 'T1', images: [pic] });
  s = await until(id, x => !x.running, 'the change to end');
  const told = asked(/NOW THEY ASK: Make it brass\./);
  assert.equal(typeof told, 'string'); assert.match(String(told), /A picture came with it, but this run cannot see pictures/);
  // A later message with no picture is shown the scene's newest ones, beside the scene as it stands.
  seen.length = 0;
  await call('POST', `/api/scenes/${id}/message`, { text: 'Make it steel.', model: SPEC, tier: 'T2' });
  s = await until(id, x => !x.running, 'the second change to end');
  const later = asked(/NOW THEY ASK: Make it steel\./) as { type: string; text?: string }[];
  assert.equal(later.filter(p => p.type === 'image_url').length, 4); assert.match(later.map(p => p.text ?? '').join('\n'), /Its picture:[\s\S]*cube: \d+% of the picture's width[\s\S]*Sent with the request:/);
  // A cut-off PNG, or one with an absurd size, is refused: it would break every later run on the scene.
  const cut = Buffer.from(PNG1, 'base64').subarray(0, 60), huge = Buffer.from(PNG1, 'base64'); huge.writeUInt32BE(100000, 16);
  const tryPic = async (b: Buffer) => (await call('POST', `/api/scenes/${id}/message`, { text: 'x', model: SPEC, tier: 'T2', images: ['data:image/png;base64,' + Buffer.concat([b, Buffer.alloc(Math.max(0, 67 - b.length))]).toString('base64')] })).body!.error as string;
  assert.match(await tryPic(cut), /must be a PNG image/); assert.match(await tryPic(huge), /at most 4096 pixels on a side/);
  assert.equal(readdirSync(path.join(work, 'state', 'sessions', id, 'references')).length, 3);
  assert.deepEqual(s.items.filter((i: { kind: string }) => i.kind === 'user').map((i: { images?: string[] }) => i.images).slice(0, 2), [['1.png', '2.png'], ['3.png']]);

  // Archiving puts a scene away without touching it or its place in time; it comes back the same.
  const listed = async () => ((await call('GET', '/api/app')).body!.scenes as { id: string; archived: boolean; updated: string }[]).find(x => x.id === id)!;
  const was = await listed(); assert.equal(was.archived, false);
  assert.equal((await call('POST', `/api/scenes/${id}/archive`, { archived: true })).status, 200);
  assert.deepEqual(await listed(), { ...was, archived: true });
  assert.equal((await call('POST', `/api/scenes/${id}/archive`, { archived: false })).status, 200); assert.deepEqual(await listed(), was);
  assert.match((await call('POST', '/api/scenes/nope/archive', {})).body!.error, /no such scene/);
  assert.equal((await call('GET', '/api/app')).body!.scenes.length, before + 1);
  assert.ok(walk(work).every(f => !readFileSync(f).includes(KEY)));
});

test('a clip comes with a message: its movement is read before anything is built, by another model where the chosen one cannot, and stays with the scene', async () => {
  const film = await asFilm(filmTo(path.join(work, 'film')), path.join(work, 'walk.webm')), send = async (body: Buffer, name: string, headers: Record<string, string> = { 'x-armature-secret': secret }) => { const r = await fetch(base + '/api/clip', { method: 'POST', headers: { ...headers, 'x-armature-name': encodeURIComponent(name) }, body: new Uint8Array(body) }); return { status: r.status, body: await r.json().catch(() => null) as Record<string, any> | null }; }, clips = path.join(work, 'state', 'clips'), kept = () => (existsSync(clips) ? readdirSync(clips) : []);
  assert.equal((await send(film, 'walk.webm', {})).status, 403); assert.match((await send(film, 'walk.txt')).body!.error, /a movement is read from a film: mp4, mov, webm or gif/); assert.match((await send(Buffer.alloc(0), 'walk.webm')).body!.error, /the film is empty/); assert.deepEqual(kept(), []);
  const refused = async (clip: unknown) => (await call('POST', '/api/scenes', { brief: 'Somebody walks past a cube.', model: SPEC, tier: 'T2', clip })).body!.error as string; for (const c of ['../../app.json', '/etc/hosts', `${'0'.repeat(24)}.webm`]) assert.match(await refused({ clip: c }), /the film is no longer there/);

  // The model that builds cannot point at joints: whoever asked is told so, and chooses who reads.
  const sees = (await call('POST', '/api/connections', { name: 'Sees well', baseUrl: 'https://hosted.test/v2' })).body!.id as string; assert.equal((await call('POST', `/api/connections/${sees}/key`, { key: KEY })).status, 200); assert.equal((await conn(sees)).status, 'connected');
  const sent = await send(film, 'A walk.webm'); assert.match(sent.body!.clip, /^[0-9a-f]{24}\.webm$/); seen.length = 0;
  const id = (await call('POST', '/api/scenes', { brief: 'Somebody walks past a cube, like in my clip.', model: SPEC, tier: 'T2', clip: { clip: sent.body!.clip, name: 'A walk.webm', who: 'a person in grey' } })).body!.id as string; let s = await until(id, x => !!x.running?.waiting, 'who is to read it');
  assert.equal(s.items[0].clip, 'A walk.webm'); const q = s.items.at(-1).questions[0]; assert.match(q.text, /small-one cannot point at joints closely enough to read the movement in your clip\. Another model can read it, once; small-one still builds the scene\./); assert.ok(q.options.includes(q.default) && q.options.at(-1) === 'Build it without the movement' && q.options.some((o: string) => /sonnet/.test(o)), JSON.stringify(q.options)); assert.equal(seen.filter(b => /^You mark/.test(String(b.messages[0].content))).length, 1, 'three known pictures were asked of it, and not the clip');
  await call('POST', `/api/scenes/${id}/answer`, { question: s.running.waiting, answers: { reader: q.options.find((o: string) => /sonnet/.test(o)) } });
  s = await until(id, x => !x.running || !!x.running.waiting, 'the movement'); while (s.running) { if (s.running.waiting) await call('POST', `/api/scenes/${id}/answer`, { question: s.running.waiting, answers: {} }); s = await until(id, x => !x.running || (!!x.running.waiting && x.running.waiting !== s.running?.waiting), 'the end'); }
  const m = s.items.find((i: { kind: string }) => i.kind === 'movement'); assert.ok(m, JSON.stringify(s.items)); assert.equal(m.name, 'a-walk'); assert.match(m.what, /^a person in grey, walks to the right, over and over, once round in (?:0\.9\d|1\.0\d) s, going ahead$/); assert.match(m.by, /sonnet/); assert.deepEqual([s.items.at(-1).kind, s.items.at(-1).stop], ['end', 'complete'], JSON.stringify(s.items.at(-1)));
  const strip = await raw(`/api/scenes/${id}/movement?name=a-walk`); assert.equal(strip.status, 200); assert.equal(Buffer.from(await strip.arrayBuffer()).subarray(1, 4).toString(), 'PNG'); for (const n of ['..%2F..%2Fapp', 'nothing', 'a-walk.json']) assert.equal((await raw(`/api/scenes/${id}/movement?name=${n}`)).status, 404, n); assert.deepEqual(kept(), [], 'the film itself is not kept');
  const told = seen.find(b => /^You are an experienced 3D artist/.test(String(b.messages[0].content)) && b.model === 'small-one')!; assert.match(JSON.stringify(told.messages), /THEIR CLIP: with the request came a clip/);
  // It goes out with the scene, and an exported page moves without Armature.
  const out = await call('POST', `/api/scenes/${id}/export`, { formats: ['armature'] }); assert.equal(out.status, 200, JSON.stringify(out.body)); const file = Buffer.from(await (await raw(`/api/scenes/${id}/file?name=scene.armature`)).arrayBuffer()), back = await (await fetch(base + '/api/import', { method: 'POST', headers: { 'x-armature-secret': secret, 'x-armature-name': 'walk.armature' }, body: new Uint8Array(file) })).json() as { id: string }, again = (await call('GET', `/api/scenes/${back.id}?since=0`)).body!; assert.ok(again.items.some((i: { kind: string; name?: string }) => i.kind === 'movement' && i.name === 'a-walk')); assert.equal((await raw(`/api/scenes/${back.id}/movement?name=a-walk`)).status, 200); assert.equal((await call('POST', `/api/scenes/${id}/export`, { formats: ['html'] })).status, 200); assert.match(await (await raw(`/api/scenes/${id}/file?name=scene.html`)).text(), /movements:\{"a-walk":\{armature:"movement"/, 'the exported page holds the movement'); await call('DELETE', `/api/scenes/${back.id}`);

  // A film that shows no movement: it is said why, and nothing is built unless they want it so.
  const bad = await send(Buffer.from('GIF89a and nothing more'), 'torn.gif'), id2 = (await call('POST', '/api/scenes', { brief: 'Somebody walks past a cube.', model: SPEC, tier: 'T2', clip: { clip: bad.body!.clip, name: 'torn.gif' } })).body!.id as string; let t = await until(id2, x => !!x.running?.waiting, 'whether to go on'); const w = t.items.at(-1).questions[0]; assert.match(w.text, /The movement in your clip could not be read: [^]*Build the scene without it\?/); assert.deepEqual(w.options, ['Stop here', 'Build it without the movement']); await call('POST', `/api/scenes/${id2}/answer`, { question: t.running.waiting, answers: { without: 'Stop here' } }); t = await until(id2, x => !x.running, 'the stop'); assert.deepEqual([t.items.at(-1).kind, t.items.at(-1).stop, t.items.at(-1).error, t.revisions], ['end', 'stopped', null, 0]); assert.deepEqual(kept(), []); await call('DELETE', `/api/scenes/${id2}`);

  // With nobody connected who can point, whoever asked is told what would help.
  assert.equal((await call('DELETE', `/api/connections/${sees}`)).status, 200); const third = await send(film, 'walk.webm'), id3 = (await call('POST', '/api/scenes', { brief: 'Somebody walks past a cube.', model: SPEC, tier: 'T2', clip: { clip: third.body!.clip, name: 'walk.webm' } })).body!.id as string; t = await until(id3, x => !!x.running?.waiting, 'what to do'); assert.match(t.items.at(-1).questions[0].text, /no model that is connected can\. Connect one that sees better/); await call('POST', `/api/scenes/${id3}/stop`, {}); t = await until(id3, x => !x.running, 'the stop'); assert.equal(t.items.at(-1).stop, 'stopped'); await call('DELETE', `/api/scenes/${id3}`);
});

test('a movement is read once and then belongs to every scene: it is shown, tried on a body, renamed, and used by a model that cannot read one', async () => {
  const film = readFileSync(path.join(work, 'walk.webm')), send = async () => (await (await fetch(base + '/api/clip', { method: 'POST', headers: { 'x-armature-secret': secret, 'x-armature-name': 'walk.webm' }, body: new Uint8Array(film) })).json() as { clip: string }).clip, moves = async () => (await call('GET', '/api/movements')).body!, clips = path.join(work, 'state', 'clips');
  // The scenes of the test before this one read one: it was kept for all of them. Nobody is connected who could read another.
  const at0 = await moves(); assert.deepEqual(at0.movements.map((m: { name: string }) => m.name), ['a-walk']); assert.deepEqual([at0.movements[0].what, at0.movements[0].body, at0.movements[0].loops, at0.movements[0].strip], ['A person in grey walks to the right', 'two', true, true]); assert.deepEqual(at0.readers, []); assert.equal(at0.reading, null); assert.ok(at0.bodies.some((b: { id: string; for: string }) => b.id === 'robot' && b.for === 'two'));
  assert.match((await call('POST', '/api/movements', { model: SPEC })).body!.error, /attach a clip first/); for (const p of ['/api/movements/nothing/figure', '/api/movements/nothing/try']) assert.equal((await call(p.endsWith('try') ? 'POST' : 'GET', p, p.endsWith('try') ? {} : undefined)).status, 400);
  const sees = (await call('POST', '/api/connections', { name: 'Sees well', baseUrl: 'https://hosted.test/v2' })).body!.id as string; await call('POST', `/api/connections/${sees}/key`, { key: KEY }); assert.equal((await conn(sees)).status, 'connected');

  // One by itself, step by step.
  const reader = (await moves()).readers[0]; assert.match(reader.spec, /sonnet/); assert.equal(reader.ready, true, 'its eye was measured in the test before'); const started = await call('POST', '/api/movements', { clip: { clip: await send(), name: 'walk.webm' }, model: reader.spec, name: 'My Walk' }); assert.equal(started.status, 200, JSON.stringify(started.body)); const second = await send(); assert.match((await call('POST', '/api/movements', { clip: { clip: second }, model: reader.spec })).body!.error, /is being read already/);
  assert.equal((await moves()).reading.id, started.body!.id); let j: Record<string, any> = {}; const steps = new Set<number>(); for (let i = 0; i < 1200; i++) { j = (await call('GET', `/api/reading/${started.body!.id}`)).body!; steps.add(j.step); if (j.state !== 'reading') break; await new Promise(r => setTimeout(r, 60)); } assert.deepEqual([j.state, j.name, j.error], ['done', 'my-walk', null], JSON.stringify(j)); assert.ok(steps.has(3) && j.done === j.of && j.of >= 6 && j.tokens > 0, `${[...steps]} ${j.done} of ${j.of}`); assert.deepEqual(readdirSync(clips), [second], 'the film that was read is gone');
  const f = (await call('GET', '/api/movements/my-walk/figure')).body!; assert.deepEqual([f.body, f.frames.length, f.stands.length], ['two', 48, 2]); const strip = await raw('/api/movements/my-walk/strip'); assert.equal(Buffer.from(await strip.arrayBuffer()).subarray(1, 4).toString(), 'PNG');

  // On a body, without a model: made once, and no scene of anybody's.
  seen.length = 0; const before = (await call('GET', '/api/app')).body!.scenes.length, on = await call('POST', '/api/movements/my-walk/try', { body: 'robot' }); assert.equal(on.status, 200, JSON.stringify(on.body)); assert.match(await (await fetch(`${base}/live/${on.body!.token}`)).text(), /ArmatureScene/); assert.equal((await call('POST', '/api/movements/my-walk/try', { body: 'robot' })).body!.token, on.body!.token); assert.match((await call('POST', '/api/movements/my-walk/try', { body: 'tiger' })).body!.error, /no such body for somebody on two legs/); assert.equal((await call('GET', '/api/app')).body!.scenes.length, before); assert.ok(!readdirSync(path.join(work, 'state', 'sessions')).some(n => /^tryon-/.test(n))); assert.equal(seen.length, 0, 'no model was asked');
  assert.match((await call('POST', '/api/movements/my-walk/rename', { name: 'A walk' })).body!.error, /already/); assert.equal((await call('POST', '/api/movements/my-walk/rename', { name: 'Off to work' })).body!.name, 'off-to-work');

  // A scene takes it along. Nobody reads anything again, and what they gave they are not asked about.
  assert.match((await call('POST', '/api/scenes', { brief: 'Somebody walks.', model: SPEC, tier: 'T2', movement: 'off-to-work', clip: { clip: second } })).body!.error, /one movement along/); assert.match((await call('POST', '/api/scenes', { brief: 'Somebody walks.', model: SPEC, tier: 'T2', movement: 'my-walk' })).body!.error, /no longer there/);
  const id = (await call('POST', '/api/scenes', { brief: 'Somebody walks past a cube.', model: SPEC, tier: 'T2', movement: 'off-to-work', way: 'kit' })).body!.id as string; let s = await until(id, x => !x.running || !!x.running.waiting, 'a question or the end'); while (s.running) { for (const q of s.items.filter((i: { kind: string }) => i.kind === 'question').flatMap((i: { questions: { id: string }[] }) => i.questions)) assert.doesNotMatch(q.id, /motion|moments/); if (s.running.waiting) await call('POST', `/api/scenes/${id}/answer`, { question: s.running.waiting, answers: {} }); s = await until(id, x => !x.running || (!!x.running.waiting && x.running.waiting !== s.running?.waiting), 'the end'); }
  assert.deepEqual([s.items[0].moves, s.items.at(-1).kind, s.items.at(-1).stop], ['off-to-work', 'end', 'complete'], JSON.stringify(s.items.at(-1))); assert.ok(!s.items.some((i: { kind: string }) => i.kind === 'movement')); assert.ok(!seen.some(b => /^You (?:mark|look at pictures of a movement)/.test(String(b.messages[0].content)))); assert.match(JSON.stringify(seen.map(b => b.messages)), /THEIR CLIP[^]*off-to-work/); assert.ok(existsSync(path.join(work, 'state', 'sessions', id, 'movements', 'off-to-work.json')), 'the scene has its own copy');
  assert.equal((await call('DELETE', '/api/movements/off-to-work')).status, 200); assert.equal((await call('GET', '/api/movements/off-to-work/figure')).status, 400); assert.equal((await call('POST', `/api/scenes/${id}/live`, {})).status, 200, 'the scene goes on moving without it');

  // Stopped on the way, nothing is left of it.
  const third = (await call('POST', '/api/movements', { clip: { clip: second, name: 'walk.webm' }, model: reader.spec })).body!.id as string; assert.equal((await call('POST', `/api/reading/${third}/stop`, {})).status, 200); for (let i = 0; i < 600; i++) { j = (await call('GET', `/api/reading/${third}`)).body!; if (j.state !== 'reading') break; await new Promise(r => setTimeout(r, 60)); } assert.deepEqual([j.state, j.error, j.name], ['failed', 'Stopped.', null]); assert.deepEqual(readdirSync(clips), []); assert.deepEqual((await moves()).movements.map((m: { name: string }) => m.name), ['a-walk']);
  await call('DELETE', `/api/scenes/${id}`); await call('DELETE', `/api/connections/${sees}`);
});

test('a scene goes out as one Armature file and comes in again, from the window or not at all, with its history, and runs', async () => {
  const mine = (await call('GET', '/api/app')).body!.scenes.find((s: { revisions: number; state: string }) => s.revisions > 1 && s.state !== 'running') as Record<string, any>; assert.ok(mine, 'a scene of the tests before this one');
  const before = (await call('GET', `/api/scenes/${mine.id}?since=0`)).body!, out = await call('POST', `/api/scenes/${mine.id}/export`, { formats: ['armature'] }); assert.equal(out.status, 200, JSON.stringify(out.body)); assert.equal(out.body!.files[0].name, 'scene.armature');
  const file = Buffer.from(await (await raw(`/api/scenes/${mine.id}/file?name=scene.armature`)).arrayBuffer()), send = (body: Buffer, headers: Record<string, string>) => fetch(base + '/api/import', { method: 'POST', headers, body: new Uint8Array(body) });
  assert.equal((await send(file, {})).status, 403); const wrong = await send(Buffer.from('not one'), { 'x-armature-secret': secret }); assert.equal(wrong.status, 400); assert.match((await wrong.json() as { error: string }).error, /not an Armature file/);
  const r = await (await send(file, { 'x-armature-secret': secret, 'x-armature-name': encodeURIComponent('my scene.armature') })).json() as { id: string; title: string; revisions: number }; assert.notEqual(r.id, mine.id); assert.equal(r.title, mine.title); assert.equal(r.revisions, mine.revisions);
  const s = (await call('GET', `/api/scenes/${r.id}?since=0`)).body!; assert.equal(s.current, before.current); const toTheSecond = (l: { at: string }[]) => l.map(x => ({ ...x, at: x.at.slice(0, 19) })); assert.deepEqual(toTheSecond(s.revisionList), toTheSecond(before.revisionList)); assert.equal(s.model, null); assert.match(s.items.at(-1).text, /Brought in from my scene\.armature/);
  const seenOf = async (id: string) => (await call('GET', `/api/scenes/${id}/revision?n=1`)).body!; assert.deepEqual(await seenOf(r.id), await seenOf(mine.id));
  const live = await call('POST', `/api/scenes/${r.id}/live`, {}); assert.equal(live.status, 200, JSON.stringify(live.body)); assert.match(await (await fetch(`${base}/live/${live.body!.token}`)).text(), /ArmatureScene/);
  assert.equal((await call('DELETE', `/api/scenes/${r.id}`)).status, 200); assert.equal((await call('GET', `/api/scenes/${mine.id}?since=0`)).body!.revisionList.length, before.revisionList.length);
});

test('the window draws each message once, also when several of its calls are under way at the same time', async () => {
  const mine = (await call('GET', '/api/app')).body!.scenes.find((s: { revisions: number; state: string }) => s.revisions > 0 && s.state !== 'running') as Record<string, any>, said = (await call('GET', `/api/scenes/${mine.id}?since=0`)).body!.items.filter((i: { kind: string }) => i.kind === 'user').length;
  const { browser } = await launchBrowser(); try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 700 } }); await page.goto(app.url); await page.waitForSelector('#app *');
    // Every answer takes its time, as on a busy machine, and the window asks again before the first one is there.
    await page.route(/\/api\/scenes\/[^/]+\?since=/, async r => { await wait(500); await r.continue(); }); await page.locator('button.item', { hasText: mine.title }).first().click();
    for (let i = 0; i < 3; i++) { await wait(80); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); }
    await page.locator('.msg.user').first().waitFor(); await wait(900); assert.equal(await page.locator('.msg.user').count(), said);
  } finally { await browser.close(); }
});

test('the evaluation runs on the app\'s models: seats, a paid run only when the owner says so, progress and a report', async () => {
  const SEL = '/api/eval?briefs=lamp&conditions=A,B';
  let e = (await call('GET', SEL)).body!;
  assert.deepEqual(e.config.seats.map((s: { role: string; model: unknown }) => [s.role, s.model]), [['top', null], ['mid', null], ['local', null], ['text', null]]); assert.equal(e.plan.total, 0); assert.equal(e.config.error, null);
  assert.match((await call('POST', '/api/eval/run', { briefs: ['lamp'], conditions: ['A', 'B'] })).body!.error, /nothing is selected: put a model in a seat/);
  assert.match((await call('POST', '/api/eval/seat', { role: 'boss', model: SPEC })).body!.error, /no such seat/);
  assert.match((await call('POST', '/api/eval/seat', { role: 'mid', model: 'openai:nothing@http://127.0.0.1:9/v1' })).body!.error, /not connected/);
  // A hosted model in a seat: its price comes with it, the ceiling is worked out, and nothing starts without the owner's word that it is paid.
  assert.equal((await call('POST', '/api/connections/anthropic/key', { key: KEY })).status, 200);
  assert.equal((await call('POST', '/api/eval/seat', { role: 'mid', model: 'anthropic:claude-sonnet-5-5' })).status, 200);
  assert.equal((await call('POST', '/api/eval/options', { caps: { maxTurns: 6, maxMinutes: 5, maxTokens: 200_000 } })).status, 200);
  e = (await call('GET', SEL)).body!;
  assert.deepEqual(e.config.seats[1], { role: 'mid', model: 'anthropic:claude-sonnet-5-5', name: 'anthropic:claude-sonnet-5-5', hosted: true, connected: true, priced: true });
  assert.equal(e.plan.total, 2); assert.deepEqual(e.plan.hosted, ['anthropic:claude-sonnet-5-5']); assert.ok(Math.abs(e.plan.ceiling - ((16000 * 10 + 4000 * 2) + (96000 * 10 + 104000 * 2)) / 1e6) < 1e-9);
  assert.match((await call('POST', '/api/eval/run', { briefs: ['lamp'], conditions: ['A', 'B'] })).body!.error, /is a hosted model: every call is billed\. Tick the box/);
  assert.equal((await call('DELETE', '/api/connections/anthropic/key')).status, 200);
  assert.match((await call('POST', '/api/eval/run', { briefs: ['lamp'], conditions: ['A', 'B'], paid: true })).body!.error, /anthropic:claude-sonnet-5-5 is not connected: open Models/);
  assert.equal((await call('POST', '/api/eval/seat', { role: 'mid', model: '' })).status, 200);
  // The hidden sheet is only ever a path, and never one inside the project.
  assert.match((await call('POST', '/api/eval/options', { hidden: path.resolve('eval/briefs.json') })).body!.error, /outside the repository/);
  assert.match((await call('POST', '/api/eval/options', { hidden: 'hidden.json' })).body!.error, /whole path/);
  // A run on a model on this machine: free, so no tick is asked for.
  assert.equal((await call('POST', '/api/eval/seat', { role: 'local', model: SPEC })).status, 200);
  e = (await call('GET', SEL)).body!; assert.equal(e.plan.total, 2); assert.deepEqual(e.plan.hosted, []); assert.equal(e.plan.ceiling, 0);
  delay = 300;
  const started = (await call('POST', '/api/eval/run', { briefs: ['lamp'], conditions: ['A', 'B'] })).body!; assert.equal(started.total, 2); assert.match(started.folder, /^bench-test\d+$/);
  assert.match((await call('POST', '/api/eval/run', { briefs: ['lamp'], conditions: ['A'] })).body!.error, /already going/);
  assert.match((await call('POST', '/api/eval/seat', { role: 'local', model: '' })).body!.error, /cannot change while a run is going/);
  assert.equal(app.busy(), true);
  for (let i = 0; i < 3000 && e.run.status !== 'done' && e.run.status !== 'failed'; i++) { await wait(100); e = (await call('GET', `${SEL}&folder=${started.folder}`)).body!; }
  delay = 0;
  assert.equal(e.run.status, 'done', JSON.stringify(e.run)); assert.match(e.run.lines.at(-1), /^Finished: ran 2, judged 2, already done 0\.$/);
  assert.deepEqual(e.grid.map((g: { condition: string; state: string; turns: number; dollars: unknown }) => [g.condition, g.state, g.turns >= 1, g.dollars]), [['A', 'passing', true, null], ['B', 'passing', true, null]]);
  assert.equal(e.runs, 2); assert.deepEqual(e.folders, [started.folder]); assert.equal(app.busy(), false);
  const report = (await call('POST', '/api/eval/report', { folder: started.folder })).body!; assert.match(report.text, /^# Armature pilot: results/); assert.ok(existsSync(report.path));
  assert.match((await call('POST', '/api/eval/vote', { folder: started.folder })).body!.error, /no pair to vote on yet/);
  // The settings are a file the command line reads too.
  const config = JSON.parse(readFileSync(path.join(work, 'state', 'eval', 'config.json'), 'utf8'));
  assert.deepEqual(config.models, [{ role: 'local', model: SPEC, sees: true, contextTokens: 12000 }]); assert.deepEqual(config.caps, { maxTurns: 6, maxMinutes: 5, maxTokens: 200_000 });
});

test('closing the window is noticed only when no window calls again', async () => {
  assert.equal((await call('POST', '/api/bye', {})).status, 200); await call('GET', '/api/app');
  await wait(5000); assert.equal(closed, 0);
  assert.equal((await call('POST', '/api/bye', {})).status, 200);
  for (let i = 0; i < 150 && !closed; i++) await wait(100);
  assert.equal(closed, 1);
});
