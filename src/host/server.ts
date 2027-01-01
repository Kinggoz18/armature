// Local static server for the page: the runtime bundle, pinned three.js, Rapier, Manifold,
// and program files. Bound to 127.0.0.1; serves only what is mounted.
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.map': 'application/json', '.gltf': 'model/gltf+json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png' };

const IMPORT_MAP = {
  imports: {
    three: '/vendor/three/build/three.module.js',
    'three/addons/': '/vendor/three/examples/jsm/',
    rapier: '/vendor/rapier/rapier.mjs',
    'manifold-3d': '/vendor/manifold/manifold.js',
  },
};
const INDEX = `<!doctype html><html><head><meta charset="utf-8"><title>Armature</title>
<script type="importmap">${JSON.stringify(IMPORT_MAP)}</script></head><body>
<script type="module">import('/runtime/runtime.js').catch(e => { window.__armatureError = String(e && e.stack || e); });</script>
</body></html>`;

export interface Server { origin: string; mount(prefix: string, dir: string): void; unmount(prefix: string): void; put(urlPath: string, body: string, type?: string): void; drop(urlPath: string): void; close(): Promise<void> }

export async function startServer(): Promise<Server> {
  const mounts = new Map<string, string>([
    ['/runtime/', path.join(ROOT, 'dist/page')],
    ['/vendor/three/', path.join(ROOT, 'node_modules/three')],
    ['/vendor/rapier/', path.join(ROOT, 'node_modules/@dimforge/rapier3d-deterministic-compat/dist')],
    ['/vendor/manifold/', path.join(ROOT, 'vendor/manifold-3d-3.5.5')],
  ]);
  const files = new Map<string, { body: string; type: string }>([['/index.html', { body: INDEX, type: MIME['.html'] }]]);
  let host = '';
  const server = http.createServer((req, res) => {
    // Only this origin may ask (blocks DNS rebinding), and a malformed path is a 400, not a crash.
    if (req.headers.host !== host) { res.writeHead(403); res.end('forbidden'); return; }
    // The page only reads: nothing here accepts a write, the content cache included.
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { allow: 'GET, HEAD' }); res.end('method not allowed'); return; }
    let p: string;
    try { p = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { res.writeHead(400); res.end('bad request'); return; }
    const mem = files.get(p);
    if (mem) { res.writeHead(200, { 'content-type': mem.type, 'cache-control': 'no-store' }); res.end(mem.body); return; }
    for (const [prefix, dir] of mounts) {
      if (!p.startsWith(prefix)) continue;
      const file = path.resolve(dir, '.' + p.slice(prefix.length - 1));
      if (!file.startsWith(dir + path.sep) || !existsSync(file) || !statSync(file).isFile()) break;
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      createReadStream(file).pipe(res); return;
    }
    // A cache miss is an ordinary answer, not an error: a 404 would be logged in the page and fail the `runs` gate.
    if (/^\/cache\/[0-9a-f]{64}$/.test(p)) { res.writeHead(204, { 'cache-control': 'no-store' }); res.end(); return; }
    res.writeHead(404); res.end('not found');
  });
  server.on('clientError', (_err, socket) => socket.destroy());
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as { port: number };
  host = `127.0.0.1:${port}`;
  return {
    origin: `http://127.0.0.1:${port}`,
    mount: (prefix, dir) => { mounts.set(prefix, path.resolve(dir)); },
    unmount: prefix => { mounts.delete(prefix); },
    put: (urlPath, body, type = MIME['.js']) => { files.set(urlPath, { body, type }); },
    drop: urlPath => { files.delete(urlPath); },
    close: () => new Promise<void>(r => server.close(() => r())),
  };
}
