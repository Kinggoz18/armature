// The boundary between a generated program and the host: network, time, the local server, the
// page API, seeds and declared exceptions. Each test reproduces a finding of a review.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Short budgets so the hung-program tests finish quickly; read when the harness loads.
process.env.ARMATURE_LOAD_TIMEOUT_MS = '3000';
process.env.ARMATURE_CHECK_TIMEOUT_MS = '5000';
// Loaded here, not with a static import: a static import would load the harness before the budgets above are set.
const { Harness, GATES } = await import('../src/host/harness.ts');

let h: InstanceType<typeof Harness>, work: string;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-safety-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

const box = (name: string, x: number, y: number, z = 0) =>
  `{ const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()); m.name = '${name}'; m.position.set(${x}, ${y}, ${z}); arm.scene.add(m); }`;
const scene = (body: string, head = '') => `import * as THREE from 'three';
export default ${head.includes('await') ? 'async ' : ''}function (arm) {
  ${head}
  arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
  ${body}
}`;

test('F1: a program reaches no other local port by WebSocket or fetch, and has no WebRTC', async () => {
  let connections = 0;
  const listener = http.createServer((_q, s) => s.end('reached'));
  listener.on('connection', () => { connections++; });
  await new Promise<void>(r => listener.listen(0, '127.0.0.1', r));
  const port = (listener.address() as { port: number }).port;
  try {
    const s = h.session('f1');
    // Each socket reports back when it opens, fails or closes; the program waits for all four.
    const socket = (path: string, report: string) => `const ws = new WebSocket('ws://127.0.0.1:${port}/${path}'); ws.onopen = ws.onerror = ws.onclose = () => ${report};`;
    const blob = (src: string) => `URL.createObjectURL(new Blob([${JSON.stringify(src)}], { type: 'text/javascript' }))`;
    const r = await s.run(scene(box('rtc-' + "' + typeof RTCPeerConnection + '", 0, 0.5), `
      await new Promise(done => { ${socket('ws', 'done()')} });
      const worker = new Worker(${blob(socket('worker-ws', "postMessage('done')"))});
      await new Promise(done => { worker.onmessage = worker.onerror = done; });
      const shared = new SharedWorker(${blob(`onconnect = e => { const p = e.ports[0]; ${socket('shared-ws', "p.postMessage('done')")} };`)});
      await new Promise(done => { shared.port.onmessage = shared.onerror = done; shared.port.start(); });
      const frame = document.createElement('iframe'); document.body.appendChild(frame);
      await new Promise(done => { frame.contentWindow.done = done; frame.contentWindow.eval(${JSON.stringify(socket('iframe-ws', 'done()'))}); });
      try { await fetch('http://127.0.0.1:${port}/x'); } catch {}`));
    assert.equal(r.load.ok, true, r.load.error);
    assert.equal(connections, 0, 'the listener received a connection');
    assert.ok(r.blocked.some(u => u.startsWith(`ws://127.0.0.1:${port}/ws`)), JSON.stringify(r.blocked));
    assert.ok(r.blocked.some(u => u.startsWith(`http://127.0.0.1:${port}/x`)), JSON.stringify(r.blocked));
    // Worker sockets get past `routeWebSocket` and are refused by the proxy, which records them.
    assert.ok(r.blocked.filter(u => u === `connect 127.0.0.1:${port}`).length >= 2, JSON.stringify(r.blocked));
    assert.ok(r.facts!.objects.some(o => o.id === 'rtc-undefined'), 'RTCPeerConnection is still defined');
    await s.close();
  } finally { listener.close(); }
});

test('F2: a program that never returns fails `runs` with a timeout, and the harness keeps working', async () => {
  const s = h.session('f2');
  for (const hang of ['while (true) {}', 'await new Promise(() => {});']) {
    const t0 = performance.now();
    const r = await s.run(scene(box('cube', 0, 0.5), hang));
    assert.equal(r.ok, false);
    assert.match(r.gates.find(g => g.gate === 'runs')!.message ?? '', /timed out after 3 s/);
    assert.ok(performance.now() - t0 < 15_000, `took ${Math.round(performance.now() - t0)} ms`);
  }
  // Returns at once, then spins: the load passes and measuring hits its own budget.
  const t0 = performance.now();
  const spin = await s.run(scene(box('cube', 0, 0.5), 'setTimeout(() => { for (;;) {} }, 0);'));
  assert.equal(spin.ok, false);
  assert.match(spin.gates.find(g => g.gate === 'runs')!.message ?? '', /measuring the scene timed out after 5 s|timed out after 3 s while the program ran; it was at line \d+ then: setTimeout/); // whichever of the two it falls in
  assert.ok(performance.now() - t0 < 20_000, `took ${Math.round(performance.now() - t0)} ms`);
  const good = await s.run(scene(box('cube', 0, 0.5)));
  assert.equal(good.ok, true, good.digest);
  await s.close();
});

test('F2: after a browser restart, a session reloads its revision, with its seed, on next use', async () => {
  const s = h.session('f2-restart');
  const r = await s.run(scene(`const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()); m.name = 'cube'; m.position.set(Math.random() * 4, 0.5, 0); arm.scene.add(m);`), { seed: 7 });
  const before = h.launched.browser;
  await h.restartBrowser();
  assert.notEqual(h.launched.browser, before);
  const live = await (await s.ensurePage()).call('check');
  assert.equal(live.facts.objects.find(o => o.id === 'cube')!.centre[0], r.facts!.objects.find(o => o.id === 'cube')!.centre[0]);
  await s.close();
});

test('F2: when the graphics process dies, the browser is replaced and the program run again, before a run and in the middle of one', async () => {
  const s = h.session('f2-graphics'), slow = scene(box('cube', 0, 0.5), 'await new Promise(r => setTimeout(r, 1500));');
  const crash = async (times: number) => { const c = await h.launched.browser.newBrowserCDPSession(); for (let i = 0; i < times; i++) { await c.send('Browser.crashGpuProcess').catch(() => undefined); await new Promise(r => setTimeout(r, 400)); } };
  const first = h.launched.browser; assert.equal((await s.run(slow)).ok, true); await crash(4);
  const after = await s.run(slow); assert.equal(after.ok, true, after.digest);
  const running = s.run(slow); await new Promise(r => setTimeout(r, 700)); await crash(1); const through = await running; assert.equal(through.ok, true, through.digest);
  assert.ok(h.launched.browser !== first); assert.equal(s.revisions().length, 3); await s.close();
});

test('F2: a browser is replaced once for all who ask, only when its graphics are really gone, and never under somebody\'s work', async () => {
  const [a, b] = [h.session('f2-a'), h.session('f2-b')], slow = scene(box('cube', 0, 0.5), 'await new Promise(r => setTimeout(r, 1500));'), crash = async (times: number) => { const c = await h.launched.browser.newBrowserCDPSession(); for (let i = 0; i < times; i++) { await c.send('Browser.crashGpuProcess').catch(() => undefined); await new Promise(r => setTimeout(r, 400)); } };
  // Work under way in the old browser is finished there. It goes when that is done, or after a minute; on a busy machine that is not at once.
  const old = h.launched.browser, running = a.run(slow); await new Promise(r => setTimeout(r, 700)); const [x, y] = [h.restartBrowser(), h.restartBrowser()]; assert.ok(x === y); await x; assert.ok(h.launched.browser !== old);
  const r = await running; assert.equal(r.ok, true, r.digest); await a.ensurePage(); await a.rest();
  for (let i = 0; i < 280 && old.isConnected(); i++) await new Promise(r => setTimeout(r, 250)); assert.equal(old.isConnected(), false);
  // A program that only writes the message of a crash takes the browser from nobody.
  const mine = h.launched.browser, liar = await b.run(scene(box('cube', 0, 0.5), "console.log('WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost');")); assert.equal(liar.ok, false); assert.ok(h.launched.browser === mine);
  // A scene that stood idle when the graphics died is opened again when somebody looks at it.
  assert.equal((await a.run(slow)).ok, true); await crash(4); assert.ok((await (await a.ensurePage()).call('look', 'overview', 64)).png.length > 100);
  // Two scenes meet the same crash; both come through.
  const both = [a.run(slow), b.run(slow)]; await new Promise(r => setTimeout(r, 700)); await crash(4); for (const r of await Promise.all(both)) assert.equal(r.ok, true, r.digest);
  // And one whose page is only being opened keeps its browser too (it was closed under it on a busy machine, 2026-12-23).
  await a.close(); await b.close(); await new Promise(r => setTimeout(r, 3300));   // nothing else holds the browser
  const opening = h.newPage(); await new Promise(r => setTimeout(r, 15)); void h.restartBrowser(); const page = await opening; assert.equal(page.closed(), false); assert.ok(await page.call('info')); await page.close();
});

test('F7: a malformed path is a 400 and a foreign Host header a 403; the server stays up', async () => {
  const get = (p: string, host?: string) => new Promise<number>((resolve, reject) => {
    const u = new URL(h.server.origin);
    http.get({ host: u.hostname, port: u.port, path: p, headers: host ? { host } : {} }, res => { res.resume(); resolve(res.statusCode!); }).on('error', reject);
  });
  assert.equal(await get('/%E0%A4%A'), 400);
  assert.equal(await get('/index.html', 'evil.example:80'), 403);
  assert.equal(await get('/index.html'), 200);
  const s = h.session('f7');
  // From inside a program: the host answers 400 (which the page logs, so `runs` reports it) and
  // goes on measuring.
  const r = await s.run(scene(box('cube', 0, 0.5), `try { await fetch('/%E0%A4%A'); } catch {}`));
  assert.equal(r.load.ok, true, r.load.error);
  assert.match(r.gates.find(g => g.gate === 'runs')!.message ?? '', /400 \(Bad Request\)/);
  assert.ok(r.facts && r.gates.length === GATES.length, r.digest);
  assert.equal(await get('/index.html'), 200);
  await s.close();
});

test('F8: a program cannot replace the page API to pass its own gates', async () => {
  const s = h.session('f8');
  const r = await s.run(scene(box('floater', 0, 3), `
    const fake = async () => ({ facts: null, gates: [], notes: [] });
    try { window.__armature.check = fake; } catch {}
    try { window.__armature = { check: fake }; } catch {}
    try { Object.defineProperty(window, '__armature', { value: { check: fake } }); } catch {}`));
  assert.equal(r.load.ok, true, r.load.error);
  assert.equal(r.ok, false);
  assert.equal(r.gates.length, GATES.length);
  assert.equal(r.gates.find(g => g.gate === 'supported')!.ok, false);
  await s.close();
});

test('F10: reverting reloads a revision with the seed it ran with', async () => {
  const s = h.session('f10');
  const code = scene(`const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()); m.name = 'cube'; m.position.set(Math.random() * 4, 0.5, 0); arm.scene.add(m);`);
  const seven = await s.run(code, { seed: 7 });
  const one = await s.run(code, { seed: 1 });
  const x = (f: typeof seven.facts) => f!.objects.find(o => o.id === 'cube')!.centre[0];
  assert.notEqual(x(seven.facts), x(one.facts));
  await s.revert(1);
  const live = await (await s.ensurePage()).call('check');
  assert.equal(x(live.facts), x(seven.facts));
  await s.close();
});

test('F11: declared exceptions match ids however they are spelled, and unknown ids are noted', async () => {
  const s = h.session('f11');
  const r = await s.run(scene(`${box('Chair', 0, 0.5)} ${box('Desk', 0.5, 0.5)}
    arm.allow.overlap('Chair', 'Desk', 'the chair is pushed under the desk');
    arm.allow.floating('Lamp', 'there is no lamp');`));
  assert.equal(r.gates.find(g => g.gate === 'no-overlap')!.ok, true, r.digest);
  assert.ok(r.notes.some(n => /no object or group named "lamp"/.test(n)), JSON.stringify(r.notes));
  assert.match(r.digest, /NOTES[\s\S]*"lamp"/);
  await s.close();
});
