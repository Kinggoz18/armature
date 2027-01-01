// The HTTP facade: the same thirteen tools for a
// hand-rolled API loop, with their schemas in the shapes hosted APIs take. Node's own http, bound
// to this machine, answering only requests that carry the token printed at start-up.
import http from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { callTool, createTools, toolSchemas, type Host } from './tools.ts';

export interface Facade { url: string; token: string; close(): Promise<void> }
const MAX_BODY = 20 * 2 ** 20;

export async function startFacade(host: Host, opts: { port?: number; token?: string } = {}): Promise<Facade> {
  const tools = createTools(host), token = opts.token ?? randomBytes(24).toString('hex');
  let authority = '';
  const send = (res: http.ServerResponse, status: number, body: unknown) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
  const allowed = (req: http.IncomingMessage) => {
    const given = Buffer.from(String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')), want = Buffer.from(token);
    return given.length === want.length && timingSafeEqual(given, want);
  };
  const server = http.createServer(async (req, res) => {
    try {
      // Only this origin may ask (a web page elsewhere cannot reach it by rebinding a name), and only with the token.
      if (req.headers.host !== authority) return send(res, 403, { error: 'forbidden' });
      const url = new URL(req.url ?? '/', 'http://x');
      if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, { ok: true });
      if (!allowed(req)) return send(res, 401, { error: 'send the token printed at start-up: Authorization: Bearer <token>' });
      if (req.method === 'GET' && url.pathname === '/tools') {
        const shape = url.searchParams.get('shape') ?? 'json';
        if (!['anthropic', 'openai', 'gemini', 'json'].includes(shape)) return send(res, 400, { error: 'shape is anthropic, openai, gemini or json' });
        return send(res, 200, toolSchemas(tools, shape as 'json'));
      }
      const m = /^\/tools\/([a-z_]{1,40})$/.exec(url.pathname);
      if (req.method === 'POST' && m) {
        const chunks: Buffer[] = []; let size = 0;
        for await (const c of req) { size += (c as Buffer).length; if (size > MAX_BODY) return send(res, 413, { error: 'the request body is over 20 MB' }); chunks.push(c as Buffer); }
        let args: unknown;
        try { args = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; } catch { return send(res, 400, { error: 'the body must be one JSON object: the tool\'s arguments' }); }
        return send(res, 200, await callTool(tools, m[1], args));
      }
      return send(res, 404, { error: 'GET /tools?shape=anthropic|openai|gemini|json, POST /tools/<name> with the arguments as JSON, GET /health' });
    } catch (e) { send(res, 500, { error: String((e as Error).message ?? e).slice(0, 300) }); }
  });
  server.on('clientError', (_e, socket) => socket.destroy());
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(opts.port ?? 0, '127.0.0.1', resolve); });
  const { port } = server.address() as { port: number };
  authority = `127.0.0.1:${port}`;
  return { url: `http://127.0.0.1:${port}`, token, close: () => new Promise<void>(r => server.close(() => r())) };
}
