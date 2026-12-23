// Opens a fresh browser context for one run: network blocked except
// the local origin, determinism shim installed before any script, console captured.
import net from 'node:net';
import type { CDPSession, Browser, BrowserContext, Page } from 'playwright';
import type { RuntimeApi } from '../page/runtime.ts';

/** Injected before any page script: seeded Math.random, a harness clock, stepped frames. */
function determinismShim(seed: number): void {
  let s = seed >>> 0;
  Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const w = window as unknown as Record<string, unknown>;
  w.__armatureRealNow = performance.now.bind(performance);
  let clock = 0;
  w.__armatureSetClock = (ms: number) => { clock = ms; };
  performance.now = () => clock;
  // new Date() with no arguments reads the harness clock too.
  const RealDate = Date;
  const VDate = function (this: unknown, ...a: unknown[]) {
    if (!new.target) return new RealDate(clock).toString();
    return a.length ? new (RealDate as unknown as new (...x: unknown[]) => Date)(...a) : new RealDate(clock);
  } as unknown as DateConstructor;
  Object.setPrototypeOf(VDate, RealDate); (VDate as unknown as { prototype: Date }).prototype = RealDate.prototype;
  VDate.now = () => clock;
  window.Date = VDate;
  const queue: FrameRequestCallback[] = [];
  window.requestAnimationFrame = cb => { queue.push(cb); return queue.length; };
  window.cancelAnimationFrame = () => {};
  w.__armatureStepFrame = () => { const q = queue.splice(0); for (const cb of q) cb(clock); return q.length; };
  // The program's own frame requests: the harness never runs them; the motion gate checks what they would change.
  w.__armatureFrameRequests = () => queue.length;
}

/** Removes peer-to-peer and QUIC transports that request routing cannot see. */
function lockdown(): void {
  for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'WebTransport']) {
    try { Object.defineProperty(window, k, { value: undefined, writable: false, configurable: false }); } catch { /* already absent */ }
  }
}

/** A per-run proxy that refuses every request and records it. It is the network layer behind
 * request routing: a Worker's WebSocket bypasses `routeWebSocket` and reached another local
 * port. Only the harness origin bypasses it. */
async function refusingProxy(blocked: string[]): Promise<net.Server> {
  const server = net.createServer(sock => {
    sock.on('error', () => { /* the browser may hang up first */ });
    sock.setTimeout(5000, () => sock.destroy());
    sock.once('data', d => {
      const [method, target] = (d.toString('latin1').split('\r\n')[0] ?? '').split(' ');
      if (method && target) blocked.push(method === 'CONNECT' ? `connect ${target}` : target);
      sock.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
    });
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  return server;
}

export interface ConsoleLine { type: string; text: string }
export interface RunPage {
  context: BrowserContext; page: Page; console: ConsoleLine[]; blocked: string[];
  call<K extends keyof RuntimeApi>(name: K, ...args: RuntimeApi[K] extends (...a: infer A) => unknown ? A : never): Promise<Awaited<RuntimeApi[K] extends (...a: never[]) => infer R ? R : never>>;
  /** Like call, but rejects with a TimeoutError once the page has worked for `ms` (it may still be busy). The limit is on its own work, not on the clock:
   * beside other programs on a full machine a sound scene was refused as too slow, and a model rewrote it four times for nothing. A page that is not
   * working (an await that never resolves) is given up at `ms`, any other at five times that. */
  timed<K extends keyof RuntimeApi>(ms: number, name: K, ...args: RuntimeApi[K] extends (...a: infer A) => unknown ? A : never): Promise<Awaited<RuntimeApi[K] extends (...a: never[]) => infer R ? R : never>>;
  /** Where a page that does not answer is at this moment: the line of the program and the helper it is inside. Ask only after `watch`. */
  whereNow(): Promise<{ line: number; helper: string } | null>; watch(): Promise<void>;
  webglProblems(): string[]; errors(): string[];
  /** Its graphics are gone: the browser's graphics process died, by this page or by anything else on the machine. */
  lost(): boolean;
  /** Whether it is closed, by whoever opened it or with its whole browser. */
  closed(): boolean;
  /** Milliseconds since it was last asked for something or handed to somebody; 0 while it answers. */
  idle(): number; touch(): void;
  close(): Promise<void>;
}

// Chrome reports WebGL errors as console warnings (S8): they count as failures.
const WEBGL_PROBLEM = /WebGL: |GL_INVALID|INVALID_(OPERATION|VALUE|ENUM|FRAMEBUFFER)|CONTEXT_LOST/;
const BENIGN = /GPU stall due to ReadPixels/;
/** What a page says whose graphics are gone, and one that is refused new ones, as every page is after that until the browser is started again. */
export const GRAPHICS_LOST = /CONTEXT_LOST_WEBGL|Error creating WebGL context/;

const meters = new WeakMap<Browser, Promise<CDPSession>>();
export async function openRunPage(browser: Browser, origin: string, { seed = 1, path = '/index.html' }: { seed?: number; path?: string } = {}): Promise<RunPage> {
  const blocked: string[] = [];
  const proxy = await refusingProxy(blocked);
  // `<-loopback>`: Chromium otherwise sends loopback addresses direct, past any proxy. Playwright
  // adds it too unless PLAYWRIGHT_DISABLE_FORCED_CHROMIUM_PROXIED_LOOPBACK is set; stating it removes
  // that dependency.
  const context = await browser.newContext({
    viewport: { width: 256, height: 256 }, deviceScaleFactor: 1, serviceWorkers: 'block',
    proxy: { server: `http://127.0.0.1:${(proxy.address() as net.AddressInfo).port}`, bypass: `<-loopback>,${new URL(origin).host}` },
  });
  let shut = false; context.on('close', () => { shut = true; proxy.close(); });
  await context.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith(origin + '/') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
    blocked.push(u); return route.abort();
  });
  // WebSockets bypass request routing: close every one and record it (review finding F1).
  await context.routeWebSocket(/.*/, ws => { blocked.push(ws.url()); ws.close(); });
  await context.addInitScript(lockdown);
  await context.addInitScript(determinismShim, seed);
  const page = await context.newPage();
  const lines: ConsoleLine[] = [];
  page.on('console', m => lines.push({ type: m.type(), text: m.text().slice(0, 1000) }));
  page.on('pageerror', e => lines.push({ type: 'pageerror', text: String(e.stack || e.message).slice(0, 2000) }));
  await page.goto(`${origin}${path}`);
  // Interval polling: the shim replaces requestAnimationFrame, which Playwright's default polling uses.
  await page.waitForFunction(() => (window as unknown as { __armature?: { ready: boolean } }).__armature?.ready || (window as unknown as { __armatureError?: string }).__armatureError, null, { polling: 25, timeout: 30000 });
  const bootError = await page.evaluate(() => (window as unknown as { __armatureError?: string }).__armatureError ?? null);
  if (bootError) throw new Error(`page runtime failed to load: ${bootError}`);
  /** Seconds of processor time each page process has used; null where the browser does not say. */
  const worked = async (): Promise<Map<number, number> | null> => { try { const c = meters.get(browser) ?? meters.set(browser, browser.newBrowserCDPSession()).get(browser)!, r = await (await c).send('SystemInfo.getProcessInfo'); return new Map(r.processInfo.filter(p => p.type === 'renderer').map(p => [p.id, p.cpuTime])); } catch { return null; } };
  let watcher: CDPSession | null = null; const programs = new Set<string>();
  let asked = 0, last = Date.now(); const during = <T>(work: Promise<T>): Promise<T> => { asked++; return work.finally(() => { asked--; last = Date.now(); }); };
  return {
    context, page, console: lines, blocked,
    async watch() { watcher = await context.newCDPSession(page); watcher.on('Debugger.scriptParsed', e => { if (/\/program\.js$/.test(e.url)) programs.add(e.scriptId); }); await watcher.send('Debugger.enable'); },
    async whereNow() {
      const cdp = watcher; if (!cdp) return null; type Frame = { functionName: string; url: string; location: { scriptId: string; lineNumber: number } };
      try {
        const at = await Promise.race([new Promise<Frame[]>(resolve => { cdp.once('Debugger.paused', e => resolve(e.callFrames as Frame[])); cdp.send('Debugger.pause').catch(() => { /* the page is gone */ }); }), new Promise<null>(r => setTimeout(() => r(null), 1500))]);
        if (!at) return null; const i = at.findIndex(f => programs.has(f.location.scriptId)); if (i < 0) return null;
        return { line: at[i].location.lineNumber + 1, helper: i > 0 ? at[i - 1].functionName || 'a helper' : '' };
      } catch { return null; }
    },
    idle: () => (asked ? 0 : Date.now() - last), touch: () => { last = Date.now(); },
    call: (name, ...args) => during(page.evaluate(([n, a]) => (window as unknown as { __armature: Record<string, (...x: unknown[]) => unknown> }).__armature[n as string](...(a as unknown[])), [name, args] as const)) as never,
    timed: (ms, name, ...args) => {
      let timer: ReturnType<typeof setTimeout> | undefined, over = false; const from = Date.now(), before = worked();
      const work = page.evaluate(([n, a]) => (window as unknown as { __armature: Record<string, (...x: unknown[]) => unknown> }).__armature[n as string](...(a as unknown[])), [name, args] as const);
      work.catch(() => { /* surfaced through the race or abandoned after a timeout */ });
      return during(Promise.race([work, new Promise((_, reject) => {
        const late = async () => {
          const a = await before, b = a ? await worked() : null, done = a && b ? Math.max(0, ...[...b].map(([id, s]) => s - (a.get(id) ?? 0))) * 1000 : ms;
          // One that answers is waiting for something, not working.
          const idle = done < ms * 0.95 && await Promise.race([page.evaluate(() => true).catch(() => true), new Promise<boolean>(r => setTimeout(() => r(false), 1500))]);
          if (over) return; if (idle || done >= ms * 0.95 || Date.now() - from >= ms * 5) reject(Object.assign(new Error(`timed out after ${ms / 1000} s`), { name: 'TimeoutError' })); else timer = setTimeout(late, Math.max(1000, ms - done));
        };
        timer = setTimeout(late, ms);
      })]).finally(() => { over = true; clearTimeout(timer); })) as never;
    },
    lost: () => lines.some(l => GRAPHICS_LOST.test(l.text)),
    webglProblems: () => lines.filter(l => WEBGL_PROBLEM.test(l.text) && !BENIGN.test(l.text)).map(l => l.text),
    errors: () => lines.filter(l => l.type === 'error' || l.type === 'pageerror').map(l => l.text),
    closed: () => shut,
    close: () => { shut = true; return context.close(); },
  };
}
