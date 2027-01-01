// Models for the app: every place a model can come from, treated alike.
// Hosted APIs (Anthropic, and anything that speaks the OpenAI chat-completions shape: OpenAI,
// OpenRouter, Google, xAI, Groq, Mistral, or an address the user gives) and runtimes on this
// machine (Ollama, LM Studio, llama.cpp, found by asking their usual ports).
//
// A key is held in memory. If the user asks, it is also kept in the macOS Keychain, the system's
// own store for secrets; it is never written to a file of ours, logged, sent back to the app's
// window, or put in the environment.
import { modelsFreely } from '../host/free.ts';
import Anthropic from '@anthropic-ai/sdk';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isLocal, makeClient, modelLabel, parseModel, type ModelClient } from '../host/models.ts';

export interface Preset { id: string; name: string; api: 'anthropic' | 'openai'; baseUrl?: string; local: boolean; envKey?: string; keysUrl?: string; custom?: boolean }
export const PRESETS: Preset[] = [
  { id: 'anthropic', name: 'Anthropic', api: 'anthropic', local: false, envKey: 'ANTHROPIC_API_KEY', keysUrl: 'https://platform.claude.com/settings/keys' },
  { id: 'openai', name: 'OpenAI', api: 'openai', baseUrl: 'https://api.openai.com/v1', local: false, envKey: 'OPENAI_API_KEY', keysUrl: 'https://platform.openai.com/api-keys' },
  { id: 'openrouter', name: 'OpenRouter', api: 'openai', baseUrl: 'https://openrouter.ai/api/v1', local: false, envKey: 'OPENROUTER_API_KEY', keysUrl: 'https://openrouter.ai/keys' },
  { id: 'google', name: 'Google Gemini', api: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', local: false, envKey: 'GEMINI_API_KEY', keysUrl: 'https://aistudio.google.com/apikey' },
  { id: 'xai', name: 'xAI', api: 'openai', baseUrl: 'https://api.x.ai/v1', local: false, envKey: 'XAI_API_KEY' },
  { id: 'groq', name: 'Groq', api: 'openai', baseUrl: 'https://api.groq.com/openai/v1', local: false, envKey: 'GROQ_API_KEY' },
  { id: 'mistral', name: 'Mistral', api: 'openai', baseUrl: 'https://api.mistral.ai/v1', local: false, envKey: 'MISTRAL_API_KEY' },
  { id: 'ollama', name: 'Ollama', api: 'openai', baseUrl: 'http://127.0.0.1:11434/v1', local: true },
  { id: 'lmstudio', name: 'LM Studio', api: 'openai', baseUrl: 'http://127.0.0.1:1234/v1', local: true },
  { id: 'llamacpp', name: 'llama.cpp', api: 'openai', baseUrl: 'http://127.0.0.1:8080/v1', local: true },
];

/** Prices in dollars per million tokens, for the cost shown beside a run. From Anthropic's price list
 * as read on 2026-12-26; the owner can change them, and other providers have none here. Haiku 5.5 costs
 * five times as much for a prompt over 100,000 tokens, which no request of Armature's has. */
export const PRICES: Record<string, { in: number; out: number; cacheRead?: number; cacheWrite?: number }> = {
  'anthropic:claude-fable-5-2': { in: 8, out: 40, cacheRead: 0.2, cacheWrite: 10 },
  'anthropic:claude-opus-5-6': { in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5 },
  'anthropic:claude-opus-5-5': { in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5 },
  'anthropic:claude-sonnet-5-6': { in: 2, out: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'anthropic:claude-sonnet-5-5': { in: 2, out: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'anthropic:claude-sonnet-5': { in: 2, out: 10, cacheRead: 0.2, cacheWrite: 2.5 },
  'anthropic:claude-sonnet-4-6': { in: 3, out: 15, cacheRead: 0.3, cacheWrite: 3.75 },
  'anthropic:claude-haiku-5-5': { in: 0.1, out: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  'anthropic:claude-haiku-4-5': { in: 1, out: 5, cacheRead: 0.1, cacheWrite: 1.25 },
};
/** What a model costs, by its name with or without the date behind it. */
export const priceOf = (spec: string): (typeof PRICES)[string] | null => PRICES[spec] ?? PRICES[spec.replace(/-20\d{6}$/, '')] ?? null;
const ANTHROPIC_MODELS = ['claude-fable-5-2', 'claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-opus-5-5', 'claude-sonnet-5-5'];

/** Where a key may be remembered between launches: the operating system's own store. */
export interface Vault { available: boolean; get(id: string): Promise<string | null>; set(id: string, key: string): Promise<void>; remove(id: string): Promise<void> }
const KEY_SHAPE = /^[\x21-\x7e]{12,400}$/, VAULT_SAFE = /^[A-Za-z0-9_.:+/=~-]+$/;

/** The macOS Keychain through its own `security` tool. The key goes in on standard input, so it
 * never shows in the list of running commands. */
export function keychain(tool = '/usr/bin/security'): Vault {
  const service = 'Armature', run = (args: string[], input?: string) => new Promise<{ code: number; out: string }>(resolve => {
    const p = spawn(tool, args, { stdio: ['pipe', 'pipe', 'ignore'] }); let out = '';
    p.stdout.on('data', d => { out += String(d); }); p.on('error', () => resolve({ code: 1, out: '' })); p.on('close', code => resolve({ code: code ?? 1, out }));
    // The tool may have answered and gone before this is written; that is no fault, and must not stop the app.
    p.stdin.on('error', () => {}); p.stdin.end(input ?? '');
  });
  return {
    available: process.platform === 'darwin' && existsSync(tool),
    async get(id) { const r = await run(['find-generic-password', '-a', id, '-s', service, '-w']); const k = r.out.trim(); return r.code === 0 && KEY_SHAPE.test(k) ? k : null; },
    async set(id, key) {
      if (!VAULT_SAFE.test(key) || !/^[a-z0-9-]{1,60}$/.test(id)) throw new Error('this key has characters the Keychain command cannot take; it is kept for this session only');
      const r = await run(['-i'], `add-generic-password -U -a ${id} -s ${service} -w ${key}\n`);
      if (r.code !== 0) throw new Error('the Keychain did not take the key; it is kept for this session only');
    },
    async remove(id) { await run(['delete-generic-password', '-a', id, '-s', service]); },
  };
}
export const noVault: Vault = { available: false, async get() { return null; }, async set() { throw new Error('there is no key store on this system; the key is kept for this session only'); }, async remove() { /* nothing kept */ } };

export interface ModelInfo { id: string; spec: string; local: boolean; price: (typeof PRICES)[string] | null; tier: string; probed: boolean;
  /** Whether it models everything by itself when nobody says otherwise; the others describe, and the kit builds. */
  free: boolean;
  /** What a probe measured, in words for the window; absent until the model is probed. */
  measured?: string[];
  /** The most tokens the model can write in one reply, where its provider's listing says. */
  maxOutput?: number;
  /** How many tokens the model can read at once, where its provider's listing says. */
  context?: number }
export interface ConnectionView {
  id: string; name: string; local: boolean; custom: boolean; baseUrl: string | null; keysUrl: string | null;
  /** connected: models are listed. needs-key: a hosted API with no key. offline: nothing answers at the address. error: it answered, but refused. */
  status: 'connected' | 'needs-key' | 'offline' | 'error' | 'unknown';
  detail: string; key: 'none' | 'session' | 'keychain' | 'environment'; models: ModelInfo[]; checked: string | null;
}
export interface ConnectionsOptions { dir: string; vault?: Vault; fetch?: typeof fetch; profilesDir?: string; presets?: Preset[] }

export function createConnections(opts: ConnectionsOptions) {
  const vault = opts.vault ?? noVault, doFetch = opts.fetch ?? fetch, file = path.join(opts.dir, 'connections.json');
  const keys = new Map<string, { key: string; kept: boolean }>();
  const listed = new Map<string, { context?: number; maxOutput?: number; price?: (typeof PRICES)[string] }>();
  const state = new Map<string, { status: ConnectionView['status']; detail: string; models: string[]; checked: string | null }>();
  const readCustom = (): Preset[] => { try { return (JSON.parse(readFileSync(file, 'utf8')) as Preset[]).filter(p => p && typeof p.id === 'string' && typeof p.baseUrl === 'string').map(p => ({ ...p, api: 'openai' as const, custom: true, local: isLocal({ api: 'openai', model: 'x', baseUrl: p.baseUrl }) })); } catch { return []; } };
  const all = (): Preset[] => [...(opts.presets ?? PRESETS), ...readCustom()];
  const find = (id: string): Preset => { const p = all().find(x => x.id === id); if (!p) throw new Error(`no such connection: ${String(id).slice(0, 40)}`); return p; };
  const keyOf = (p: Preset): { key: string | undefined; source: ConnectionView['key'] } => {
    const k = keys.get(p.id); if (k) return { key: k.key, source: k.kept ? 'keychain' : 'session' };
    const env = p.envKey ? process.env[p.envKey] : undefined; return env ? { key: env, source: 'environment' } : { key: undefined, source: 'none' };
  };
  const specOf = (p: Preset, model: string) => (p.api === 'anthropic' ? `anthropic:${model}` : `openai:${model}@${p.baseUrl}`);
  type Seen = { tier?: string; tools?: { attempts: number; wellFormed: number }; schema?: { attempts: number; valid: number }; vision?: { attempts: number; correct: number }; context?: { tokens: number | null } };
  const profileOf = (spec: string): Seen | null => {
    if (!opts.profilesDir) return null;
    const f = path.join(opts.profilesDir, `${modelLabel(parseModel(spec)).replace(/[^a-z0-9.]+/gi, '-').replace(/^-|-$/g, '').slice(0, 80)}.json`);
    try { return JSON.parse(readFileSync(f, 'utf8')) as Seen; } catch { return null; }
  };
  /** Until a model is probed: hosted models are taken to read images and call tools, local ones to call tools. */
  const tierOf = (p: Preset, spec: string) => {
    const prof = profileOf(spec); if (!prof?.tier) return { tier: p.local ? 'T1' : 'T2', probed: false };
    const n = (a: unknown) => (typeof a === 'number' && Number.isFinite(a) ? a : 0), measured: string[] = [];
    if (prof.tools) measured.push(`Tool calls: ${n(prof.tools.wellFormed)} of ${n(prof.tools.attempts)} well formed`);
    if (prof.schema) measured.push(`Scene as data: ${n(prof.schema.valid)} of ${n(prof.schema.attempts)} valid`);
    if (prof.vision) measured.push(`Reading pictures: ${n(prof.vision.correct)} of ${n(prof.vision.attempts)} right`);
    if (prof.context?.tokens) measured.push(`Holds about ${Math.round(n(prof.context.tokens) / 1000)}k tokens of conversation`);
    return { tier: String(prof.tier).slice(0, 2), probed: true, measured };
  };

  async function listModels(p: Preset, key: string | undefined): Promise<string[]> {
    if (p.api === 'anthropic') {
      const client = new Anthropic({ ...(key ? { apiKey: key } : {}), ...(opts.fetch ? { fetch: opts.fetch, apiKey: key ?? 'stand-in' } : {}), maxRetries: 1 });
      const ids: string[] = []; for await (const m of client.models.list({ limit: 100 }, { timeout: 20_000 })) { ids.push(m.id); if (ids.length >= 200) break; }
      // The current models first, then whatever else the account lists.
      return [...ANTHROPIC_MODELS.filter(m => ids.includes(m)), ...ids.filter(m => !ANTHROPIC_MODELS.includes(m))];
    }
    const r = await doFetch(`${p.baseUrl}/models`, { headers: key ? { authorization: `Bearer ${key}` } : {}, signal: AbortSignal.timeout(p.local ? 2500 : 15_000) });
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('the key was refused'), { refused: true });
    if (!r.ok) throw new Error(`it answered HTTP ${r.status}`);
    const data = await r.json() as { data?: { id?: unknown; context_length?: unknown; top_provider?: { max_completion_tokens?: unknown }; pricing?: Record<string, unknown> }[]; models?: { name?: unknown }[] };
    // What a listing says about each model, where it says it (OpenRouter does): the most it can write in one reply,
    // so the app asks for that and not a number of its own, and its prices, so the meter can show dollars.
    for (const m of data.data ?? []) {
      const id = String(m.id ?? ''); if (!id) continue;
      const most = Number(m.top_provider?.max_completion_tokens), perM = (v: unknown) => { const x = Number(v) * 1e6; return Number.isFinite(x) && x > 0 && x < 1e5 ? +x.toPrecision(4) : undefined; };
      const cost = { in: perM(m.pricing?.prompt), out: perM(m.pricing?.completion), cacheRead: perM(m.pricing?.input_cache_read), cacheWrite: perM(m.pricing?.input_cache_write) };
      const room = Number(m.context_length);
      listed.set(specOf(p, id), { ...(Number.isInteger(room) && room >= 2048 && room <= 20_000_000 ? { context: room } : {}), ...(Number.isInteger(most) && most >= 256 && most <= 1_000_000 ? { maxOutput: most } : {}), ...(cost.in !== undefined && cost.out !== undefined ? { price: { in: cost.in, out: cost.out, ...(cost.cacheRead !== undefined ? { cacheRead: cost.cacheRead } : {}), ...(cost.cacheWrite !== undefined ? { cacheWrite: cost.cacheWrite } : {}) } } : {}) });
    }
    return [...(data.data ?? []).map(m => String(m.id ?? '')), ...(data.models ?? []).map(m => String(m.name ?? ''))].filter(Boolean).slice(0, 500);
  }

  async function check(id: string): Promise<void> {
    const p = find(id), { key } = keyOf(p), at = new Date().toISOString();
    if (!p.local && !key && p.api !== 'anthropic') { state.set(id, { status: 'needs-key', detail: 'Add a key to use it.', models: [], checked: at }); return; }
    try {
      const models = await listModels(p, key);
      state.set(id, { status: 'connected', detail: models.length === 1 ? '1 model' : `${models.length} models`, models, checked: at });
    } catch (e) {
      const msg = String((e as Error).message ?? e), refused = (e as { refused?: boolean }).refused || e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError;
      const noKey = /resolve authentication|apiKey|authToken/i.test(msg);
      state.set(id, p.local ? { status: 'offline', detail: 'Not running on this machine.', models: [], checked: at }
        : noKey ? { status: 'needs-key', detail: 'Add a key to use it.', models: [], checked: at }
        : refused ? { status: 'error', detail: 'The key was refused. Check that it was copied whole and has not been revoked.', models: [], checked: at }
        : { status: 'error', detail: e instanceof Anthropic.APIConnectionError || /fetch failed|timed out|aborted|ENOTFOUND|ECONN/i.test(msg) ? 'It could not be reached. Check the network.' : `It could not list its models (${msg.slice(0, 80)}).`, models: [], checked: at });
    }
  }

  return {
    vault: { available: vault.available },
    /** Keys remembered in the system store are read once, at start. */
    async load(): Promise<void> { if (vault.available) for (const p of all()) if (!p.local) { const k = await vault.get(p.id).catch(() => null); if (k) keys.set(p.id, { key: k, kept: true }); } },
    async checkAll(only?: 'local'): Promise<void> { await Promise.all(all().filter(p => !only || p.local).map(p => check(p.id))); },
    check,
    view(): ConnectionView[] {
      return all().map(p => {
        const s = state.get(p.id) ?? { status: 'unknown' as const, detail: '', models: [], checked: null }, { source } = keyOf(p);
        return { id: p.id, name: p.name, local: p.local, custom: !!p.custom, baseUrl: p.baseUrl ?? null, keysUrl: p.keysUrl ?? null, status: s.status, detail: s.detail, key: source, checked: s.checked,
          models: s.models.map(m => { const spec = specOf(p, m); return { id: m, spec, local: p.local, price: priceOf(spec) ?? listed.get(spec)?.price ?? null, free: modelsFreely(m), ...(listed.get(spec)?.maxOutput ? { maxOutput: listed.get(spec)!.maxOutput } : {}), ...(listed.get(spec)?.context ? { context: listed.get(spec)!.context } : {}), ...tierOf(p, spec) }; }) };
      });
    },
    /** Take a key for a connection; `remember` also puts it in the system's key store. Returns a note if it could not be remembered. */
    async setKey(id: string, key: string, remember: boolean): Promise<{ note: string | null }> {
      const p = find(id), k = String(key ?? '').trim();
      if (!KEY_SHAPE.test(k)) throw new Error('that does not look like a key: paste it whole, with no spaces');
      let note: string | null = null, kept = false;
      if (remember) { try { await vault.set(p.id, k); kept = true; } catch (e) { note = String((e as Error).message); } }
      keys.set(p.id, { key: k, kept }); await check(p.id); return { note };
    },
    async forgetKey(id: string): Promise<void> { const p = find(id); keys.delete(p.id); await vault.remove(p.id).catch(() => undefined); await check(p.id); },
    /** Add an address that speaks the OpenAI chat-completions shape (a hosted broker, or a server on this machine). */
    async add(name: string, baseUrl: string): Promise<string> {
      const n = String(name ?? '').trim().slice(0, 40), url = String(baseUrl ?? '').trim().replace(/\/+$/, '');
      let u: URL; try { u = new URL(url); } catch { throw new Error('that is not an address: write it like https://host/v1'); }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('the address must start with http:// or https://');
      if (!n) throw new Error('give the connection a name');
      const id = `custom-${n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'api'}-${Date.now().toString(36).slice(-4)}`;
      mkdirSync(opts.dir, { recursive: true }); writeFileSync(file, JSON.stringify([...readCustom().map(({ id: i, name: nm, baseUrl: b }) => ({ id: i, name: nm, baseUrl: b })), { id, name: n, baseUrl: url }], null, 2));
      await check(id); return id;
    },
    async remove(id: string): Promise<void> {
      const p = find(id); if (!p.custom) throw new Error('only a connection you added can be removed');
      writeFileSync(file, JSON.stringify(readCustom().filter(x => x.id !== id).map(({ id: i, name: nm, baseUrl: b }) => ({ id: i, name: nm, baseUrl: b })), null, 2));
      keys.delete(id); state.delete(id); await vault.remove(id).catch(() => undefined);
    },
    /** A client for one model of one connection, with the key from memory. `spec` must be one the connection offers. */
    client(spec: string): ModelClient {
      const parsed = parseModel(spec), p = all().find(x => (x.api === 'anthropic' ? parsed.api === 'anthropic' : parsed.api === 'openai' && x.baseUrl === parsed.baseUrl));
      if (!p) throw new Error('that model is from a connection the app does not have');
      const { key } = keyOf(p);
      if (!p.local && !key && p.api !== 'anthropic') throw new Error(`${p.name} has no key yet: add one under Models`);
      return makeClient(parsed, { allowHosted: true, apiKey: key, fetch: opts.fetch });
    },
    info(spec: string): ModelInfo | null { for (const c of this.view()) { const m = c.models.find(x => x.spec === spec); if (m) return m; } return null; },
    connectionOf(spec: string): string | null { for (const c of this.view()) if (c.models.some(x => x.spec === spec)) return c.name; return null; },
  };
}
export type Connections = ReturnType<typeof createConnections>;
