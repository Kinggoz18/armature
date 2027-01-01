// The MCP server: the thirteen tools over stdio, serving the 2026-07-28 revision and 2025-era clients
// from one factory. The harness (browser and server) starts on the first tool
// call and is shared by every connection in this process. The tools themselves are in tools.ts.
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './server.ts';
import { createHost, createTools, type Host } from './tools.ts';

export { PROGRAM_GUIDE, briefText } from './tools.ts';

let shared: Host | null = null;
const sharedHost = () => (shared ??= createHost({ files: true }));

/** Armature's version is written once, in package.json. */
const VERSION = (JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;

export function createServer(host: Host = sharedHost()): McpServer {
  const server = new McpServer({ name: 'armature', version: VERSION }, { capabilities: { tools: {} } });
  // The registry holds each schema as a plain ZodObject; the SDK's overloads want its exact type.
  const register = server.registerTool.bind(server) as unknown as (name: string, config: { title: string; description: string; inputSchema: unknown }, run: (args: Record<string, unknown>) => Promise<unknown>) => void;
  for (const t of createTools(host)) register(t.name, { title: t.title, description: t.description, inputSchema: t.schema }, args => t.run(args));
  return server;
}

export function serve(): void {
  // Keep serving other sessions if one request trips an unexpected error; log it for diagnosis.
  process.on('uncaughtException', e => { process.stderr.write(`armature: uncaught error: ${String((e as Error)?.stack ?? e)}\n`); });
  serveStdio(() => createServer());
  const stop = async () => { await shared?.stop(); process.exit(0); };
  process.stdin.on('end', stop);
  process.on('SIGTERM', stop);
}
