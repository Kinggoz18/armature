// The app's server: one address on this machine that serves the app's window
// and answers its calls. It is the graphical front end of the same core the command line drives.
//
// Who may call it: only this machine, with the secret from the address printed at start-up (in the
// address for the window itself, in a header for every call). A scene is shown by running its
// exported page in a sandboxed frame with no network and no way back to the app.
import { FORMATS, type ExportFormat } from '../host/export.ts';
import { deepCost, tooSmall } from '../shared/deep.ts';
import http from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { doctor } from '../host/doctor.ts';
import { modelLabel, parseModel } from '../host/models.ts';
import { ROOT } from '../host/server.ts';
import { createHost, type Host } from '../host/tools.ts';
import { createBench } from './bench.ts';
import { createConnections, keychain, type Preset, type Vault } from './connections.ts';
import { createStudio } from './studio.ts';

export interface AppOptions { workDir?: string; port?: number;
  /** Where evaluation runs are written (default: .artifacts beside the working folder). */
  artifacts?: string; fetch?: typeof fetch; vault?: Vault; presets?: Preset[]; host?: Host; stamp?: () => string;
  /** Called a few seconds after the window says it is closing, if nothing has called since (a reload calls again at once). */
  onWindowClosed?: () => void }
export interface App { url: string; origin: string; secret: string;
  /** An address that lets one window in, once: it can be shown in a list of running commands without giving the secret away. */
  door(): string;
  /** Whether a scene is being worked on. */
  busy(): boolean; close(): Promise<void> }

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), 'web');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const PAGE_CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src blob:; connect-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
// A scene's page runs a model's program: no network, no same-origin access, nothing but its own script.
const SCENE_CSP = "sandbox allow-scripts allow-pointer-lock; default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'unsafe-inline'; img-src data: blob:; connect-src data: blob:; worker-src blob:; base-uri 'none'; form-action 'none'";
// Large enough for four reference pictures of 4 MB each, as base64, with a message.
import { chooseBrowser } from '../host/browser.ts';
const MAX_BODY = 24 * 2 ** 20;

export async function startApp(opts: AppOptions = {}): Promise<App> {
  const workDir = path.resolve(opts.workDir ?? path.join(ROOT, '.armature')), secret = randomBytes(18).toString('hex');
  mkdirSync(path.join(workDir, 'app'), { recursive: true });
  const host = opts.host ?? createHost({ workDir });
  const connections = createConnections({ dir: path.join(workDir, 'app'), vault: opts.vault ?? keychain(), fetch: opts.fetch, profilesDir: path.join(workDir, 'profiles'), presets: opts.presets });
  const studio = createStudio({ host, connections, workDir, stamp: opts.stamp });
  const bench = createBench({ connections, configPath: path.join(workDir, 'eval', 'config.json'), artifacts: opts.artifacts ?? path.join(path.dirname(workDir), '.artifacts'), stamp: opts.stamp });
  await connections.load(); void connections.checkAll();
  const probes = new Map<string, { spec: string; lines: string[]; done: boolean; error: string | null }>();

  let authority = '', seen = 0, bye: ReturnType<typeof setTimeout> | null = null;
  const doors = new Set<string>();
  const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
  const server = http.createServer(async (req, res) => {
    const head = (type: string, extra: Record<string, string> = {}) => ({ 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...extra });
    const json = (status: number, body: unknown) => { res.writeHead(status, head('application/json; charset=utf-8')); res.end(JSON.stringify(body)); };
    try {
      if (req.headers.host !== authority) { res.writeHead(403, head('text/plain')); res.end('forbidden'); return; }
      const url = new URL(req.url ?? '/', 'http://x'), p = url.pathname;
      if (req.method === 'GET' && p === '/') {
        const door = url.searchParams.get('door');
        if (door && doors.delete(door)) { res.writeHead(302, head('text/plain', { location: `/?k=${secret}` })); res.end(); return; }
        if (!same(url.searchParams.get('k') ?? '', secret)) { res.writeHead(403, head('text/plain; charset=utf-8')); res.end('Open the address Armature printed when it started: it carries a secret this window needs.'); return; }
        res.writeHead(200, head(TYPES['.html'], { 'content-security-policy': PAGE_CSP })); res.end(readFileSync(path.join(WEB, 'index.html'))); return;
      }
      // The window's own files hold nothing private.
      const asset = /^\/web\/([a-z0-9-]+\.(?:js|css|svg))$/.exec(p);
      if (req.method === 'GET' && asset && existsSync(path.join(WEB, asset[1]))) { res.writeHead(200, head(TYPES[path.extname(asset[1])])); res.end(readFileSync(path.join(WEB, asset[1]))); return; }
      // A scene's page is reached by a one-time address of its own, never by the app's secret.
      const liveAt = /^\/live\/([0-9a-f]{32})$/.exec(p);
      if (req.method === 'GET' && liveAt) { const f = studio.liveFile(liveAt[1]); if (!f) { res.writeHead(404, head('text/plain')); res.end('gone'); return; } res.writeHead(200, head(TYPES['.html'], { 'content-security-policy': SCENE_CSP })); res.end(readFileSync(f)); return; }
      if (!p.startsWith('/api/')) { res.writeHead(404, head('text/plain')); res.end('not found'); return; }
      if (!same(String(req.headers['x-armature-secret'] ?? ''), secret)) return json(403, { error: 'forbidden' });

      // An Armature file comes as it is, not as JSON: it may be larger than any message, and is read as it arrives.
      if (req.method === 'POST' && p === '/api/import') { seen = Date.now(); let name = 'a file'; try { name = decodeURIComponent(String(req.headers['x-armature-name'] ?? name)); } catch { /* not a name */ } try { return json(200, await studio.takeIn(req, name)); } finally { seen = Date.now(); req.resume(); } }

      // A film comes as it is too: what moves in it is read before anything is built.
      if (req.method === 'POST' && p === '/api/asset') { seen = Date.now(); let name = 'model'; try { name = decodeURIComponent(String(req.headers['x-armature-name'] ?? name)); } catch { /* not a name */ } try { return json(200, await studio.takeAsset(req, name)); } finally { seen = Date.now(); req.resume(); } }
      if (req.method === 'POST' && p === '/api/clip') { seen = Date.now(); let name = 'clip'; try { name = decodeURIComponent(String(req.headers['x-armature-name'] ?? name)); } catch { /* not a name */ } try { return json(200, await studio.library.takeClip(req, name)); } finally { seen = Date.now(); req.resume(); } }

      let body: Record<string, unknown> = {};
      if (req.method === 'POST') {
        const chunks: Buffer[] = []; let size = 0;
        for await (const c of req) { size += (c as Buffer).length; if (size > MAX_BODY) return json(413, { error: 'too large' }); chunks.push(c as Buffer); }
        try { body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; } catch { return json(400, { error: 'the body must be JSON' }); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, { error: 'the body must be a JSON object' });
      }
      const route = `${req.method} ${p}`, str = (v: unknown) => (typeof v === 'string' ? v : '');
      if (route === 'POST /api/bye') { if (bye) clearTimeout(bye); const at = Date.now(); bye = setTimeout(() => { bye = null; if (seen <= at) opts.onWindowClosed?.(); }, 4000); bye.unref(); return json(200, { ok: true }); }
      seen = Date.now();
      const sceneAt = /^\/api\/scenes\/([a-z0-9-]{1,40})(?:\/([a-z]+))?$/.exec(p), connAt = /^\/api\/connections\/([a-z0-9-]{1,60})(?:\/([a-z]+))?$/.exec(p), moveAt = /^\/api\/movements\/([a-z0-9-]{1,40})(?:\/([a-z]+))?$/.exec(p), readAt = /^\/api\/reading\/([0-9a-f]{16})(?:\/([a-z]+))?$/.exec(p), moves = studio.library;

      if (route === 'GET /api/app') return json(200, { scenes: studio.list(), connections: connections.view(), settings: studio.settings(), deep: { cost: deepCost(), low: tooSmall(studio.settings().budget.maxTokens, studio.settings().budget.maxTurns) }, trash: studio.trashInfo(), browser: { source: chooseBrowser().source, pinned: chooseBrowser().source === 'playwright' }, keychain: connections.vault.available, probes: [...probes.values()].map(x => ({ spec: x.spec, done: x.done, error: x.error, line: x.lines.at(-1) ?? '' })), version: 1 });
      if (route === 'POST /api/scenes') return json(200, { id: await studio.create(str(body.brief), str(body.model), str(body.tier) || 'auto', { images: body.images, deep: body.deep === true, clip: body.clip, movement: body.movement, way: body.way, assets: body.assets }) });
      if (route === 'POST /api/trash/empty') { studio.emptyTrash(); return json(200, { ok: true }); }
      if (route === 'POST /api/settings') { const b = (body.budget ?? {}) as Record<string, unknown>, num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && v >= lo && v <= hi ? Math.round(v) : d), cur = studio.settings().budget; studio.saveSettings({ budget: { maxTurns: num(b.maxTurns, 1, 200, cur.maxTurns), maxMinutes: num(b.maxMinutes, 1, 240, cur.maxMinutes), maxTokens: num(b.maxTokens, 10_000, 50_000_000, cur.maxTokens) } }); return json(200, { ok: true }); }
      if (sceneAt) {
        const [, id, what] = sceneAt;
        if (req.method === 'GET' && !what) return json(200, studio.scene(id, Number(url.searchParams.get('since')) || 0));
        if (req.method === 'DELETE' && !what) { studio.remove(id); return json(200, { ok: true }); }
        if (req.method === 'GET' && what === 'revision') return json(200, studio.revision(id, Number(url.searchParams.get('n'))));
        if (req.method === 'GET' && what === 'view') { const kind = url.searchParams.get('kind') ?? 'overview'; if (!['overview', 'form', 'marks', 'ortho', 'wire'].includes(kind)) return json(400, { error: 'no such view' }); const png = await studio.view(id, Number(url.searchParams.get('n')), kind as 'overview'); res.writeHead(200, head('image/png')); res.end(png); return; }
        if (req.method === 'GET' && what === 'file') { const name = url.searchParams.get('name') ?? '', f = studio.exportFile(id, name); if (!f) return json(404, { error: 'export it first' }); res.writeHead(200, head('application/octet-stream', { 'content-disposition': `attachment; filename="${name}"` })); res.end(readFileSync(f)); return; }
        if (req.method === 'POST' && what === 'message') { await studio.message(id, str(body.text), str(body.model), str(body.tier) || 'auto', { images: body.images, deep: body.deep === true, clip: body.clip, movement: body.movement, way: body.way, assets: body.assets }); return json(200, { ok: true }); }
        if (req.method === 'POST' && what === 'answer') { studio.answer(id, str(body.question), (body.answers ?? {}) as Record<string, unknown>); return json(200, { ok: true }); }
        if (req.method === 'POST' && what === 'stop') { studio.stop(id); return json(200, { ok: true }); }
        if (req.method === 'POST' && what === 'archive') { studio.archive(id, body.archived !== false); return json(200, { ok: true }); }
        if (req.method === 'GET' && what === 'reference') { const f = studio.reference(id, url.searchParams.get('name') ?? ''); if (!f) return json(404, { error: 'no such picture' }); res.writeHead(200, head('image/png')); res.end(readFileSync(f)); return; }
        // The bones that were read of a clip, over its moments; and the clip itself, for whoever wants to see both again.
        if (req.method === 'GET' && what === 'movement') { const f = studio.movementFile(id, url.searchParams.get('name') ?? ''); if (!f) return json(404, { error: 'no such picture' }); res.writeHead(200, head('image/png')); res.end(readFileSync(f)); return; }
        if (req.method === 'POST' && what === 'rename') { studio.rename(id, str(body.title)); return json(200, { ok: true }); }
        if (req.method === 'POST' && what === 'live') return json(200, await studio.live(id));
        if (req.method === 'POST' && what === 'revert') { await studio.revert(id, Number(body.revision)); return json(200, { ok: true }); }
        if (req.method === 'POST' && what === 'export' && Array.isArray(body.formats) && body.formats.includes('armature')) return json(200, await studio.pack(id));
        if (req.method === 'POST' && what === 'export') { const want = (Array.isArray(body.formats) ? body.formats : ['html', 'module', 'glb']).filter((f): f is ExportFormat => (FORMATS as string[]).includes(String(f))), longest = Number(body.longest); return json(200, await studio.export(id, want, longest > 0 && longest <= 5000 ? longest : undefined)); }
      }
      // The movements that were read from clips: kept for every scene, shown as a figure, tried on a body without a model.
      if (route === 'GET /api/movements') return json(200, { movements: moves.list(), readers: moves.readers(), bodies: moves.bodies, reading: moves.reading() });
      if (route === 'POST /api/movements') return json(200, { id: moves.read(body.clip, str(body.model), str(body.name)) });
      if (readAt) { const [, id, what] = readAt; if (req.method === 'POST' && what === 'stop') { moves.stopJob(id); return json(200, { ok: true }); } if (req.method === 'GET' && !what) return json(200, moves.job(id)); }
      if (moveAt) {
        const [, name, what] = moveAt;
        if (req.method === 'GET' && what === 'figure') return json(200, moves.figure(name));
        if (req.method === 'GET' && what === 'strip') { const f = moves.strip(name); if (!f) return json(404, { error: 'no such picture' }); res.writeHead(200, head('image/png')); res.end(readFileSync(f)); return; }
        if (req.method === 'POST' && what === 'try') return json(200, await studio.tryOn(name, str(body.body)));
        if (req.method === 'POST' && what === 'rename') return json(200, { name: moves.rename(name, str(body.name)) });
        if (req.method === 'DELETE' && !what) { moves.remove(name); return json(200, { ok: true }); }
      }
      if (route === 'POST /api/connections') return json(200, { id: await connections.add(str(body.name), str(body.baseUrl)) });
      if (route === 'POST /api/connections/check') { await connections.checkAll(body.only === 'local' ? 'local' : undefined); return json(200, { ok: true }); }
      if (connAt) {
        const [, id, what] = connAt;
        if (req.method === 'POST' && what === 'key') return json(200, await connections.setKey(id, str(body.key), body.remember === true));
        if (req.method === 'DELETE' && what === 'key') { await connections.forgetKey(id); return json(200, { ok: true }); }
        if (req.method === 'POST' && what === 'check') { await connections.check(id); return json(200, { ok: true }); }
        if (req.method === 'DELETE' && !what) { await connections.remove(id); return json(200, { ok: true }); }
      }
      // The evaluation: the same runs as `armature eval`, on models from the app's connections.
      if (route === 'GET /api/eval') { const list = (name: string) => { const x = url.searchParams.get(name); return x === null ? null : x.split(',').filter(Boolean).slice(0, 40); }; return json(200, bench.state({ briefs: list('briefs'), roles: list('roles'), conditions: list('conditions') }, url.searchParams.get('folder'))); }
      if (route === 'POST /api/eval/seat') { bench.setSeat(str(body.role), str(body.model) || null); return json(200, { ok: true }); }
      if (route === 'POST /api/eval/options') { bench.setOptions(body); return json(200, { ok: true }); }
      if (route === 'POST /api/eval/run') return json(200, bench.start(body));
      if (route === 'POST /api/eval/stop') { bench.stop(); return json(200, { ok: true }); }
      if (route === 'POST /api/eval/report') return json(200, bench.report(body.folder));
      if (route === 'POST /api/eval/vote') return json(200, await bench.vote(body.folder));
      // Probe a model (about 35 short calls; billed on a hosted one): what it can do decides how the app works with it.
      if (route === 'POST /api/probe') {
        const spec = str(body.model); if (!connections.info(spec)) return json(400, { error: 'no such model' });
        if ([...probes.values()].some(x => !x.done)) return json(409, { error: 'a probe is already running' });
        const client = connections.client(spec), entry = { spec, lines: ['starting'], done: false, error: null as string | null }; probes.set(spec, entry);
        void doctor(client, { log: line => { entry.lines.push(line.slice(0, 200)); } }).then(profile => {
          const dir = path.join(workDir, 'profiles'); mkdirSync(dir, { recursive: true });
          writeFileSync(path.join(dir, `${modelLabel(parseModel(spec)).replace(/[^a-z0-9.]+/gi, '-').replace(/^-|-$/g, '').slice(0, 80)}.json`), JSON.stringify(profile, null, 2));
          entry.lines.push(`tier ${profile.tier}: ${profile.reasons.join('; ').slice(0, 160)}`); entry.done = true;
        }, e => { entry.error = String((e as Error).message ?? e).slice(0, 300); entry.done = true; });
        return json(200, { ok: true });
      }
      return json(404, { error: 'not found' });
    } catch (e) { json(400, { error: String((e as Error).message ?? e).slice(0, 400) }); }
  });
  server.on('clientError', (_e, socket) => socket.destroy());
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(opts.port ?? 0, '127.0.0.1', resolve); });
  authority = `127.0.0.1:${(server.address() as { port: number }).port}`;
  return {
    url: `http://${authority}/?k=${secret}`, origin: `http://${authority}`, secret,
    door() { const t = randomBytes(16).toString('hex'); doors.add(t); return `http://${authority}/?door=${t}`; },
    busy: () => studio.busy() || bench.busy(),
    async close() { if (bye) clearTimeout(bye); await bench.close(); await studio.idle(); if (!opts.host) await host.stop().catch(() => undefined); await new Promise<void>(r => server.close(() => r())); },
  };
}
