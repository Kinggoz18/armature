// Shared test setup: one browser and one server per test file, a fresh context per run.
import { after, before } from 'node:test';
import { launchBrowser, type Launched } from '../src/host/browser.ts';
import { startServer, type Server } from '../src/host/server.ts';
import { openRunPage, type RunPage } from '../src/host/page.ts';

export interface Env { launched: Launched; server: Server; open(seed?: number): Promise<RunPage>; program(name: string, source: string): string }

export function useBrowser(opts: { software?: boolean } = {}): Env {
  const env = {} as Env;
  before(async () => {
    env.launched = await launchBrowser(opts);
    env.server = await startServer();
    env.open = (seed = 1) => openRunPage(env.launched.browser, env.server.origin, { seed });
    env.program = (name, source) => { const p = `/programs/${name}.js`; env.server.put(p, source); return p; };
  });
  after(async () => { await env.launched?.browser.close(); await env.server?.close(); });
  return env;
}
