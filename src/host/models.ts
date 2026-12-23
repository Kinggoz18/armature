// Model clients for the driver, the doctor and the critic: two thin clients
// behind one interface. `anthropic` uses the official SDK; `openai` speaks the chat-completions
// shape that Ollama, llama.cpp and hosted brokers expose. Keys are read from environment variables
// by name, never from files. A call to anything but this machine is a paid hosted call and is
// refused unless the owner allowed it.
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';

export type Part = { type: 'text'; text: string } | { type: 'image'; png: string };
export interface ToolDef { name: string; description: string; schema: Record<string, unknown> }
/** `args` is null when the model's arguments were not valid JSON; `malformed` then holds what it sent. */
export interface ToolCall { id: string; name: string; args: Record<string, unknown> | null; malformed?: string }
export type Message =
  | { role: 'user'; parts: Part[] }
  | { role: 'assistant'; text: string; calls: ToolCall[]; raw?: unknown }
  | { role: 'tool'; id: string; name: string; parts: Part[]; isError?: boolean };
/** `usage.input` is the whole prompt. Of it, `cacheRead` tokens were served from the prompt cache and
 * `cacheWrite` were written to it; the rest was read at the full price. */
export interface Turn { text: string; calls: ToolCall[]; stop: 'end' | 'tools' | 'length' | 'refusal' | 'other'; usage: { input: number; output: number; cacheRead?: number; cacheWrite?: number }; raw?: unknown }
export interface ChatRequest { system: string; messages: Message[]; tools?: ToolDef[]; json?: { name: string; schema: Record<string, unknown> }; maxTokens?: number; /** The answer is a program, or changes to one, written out in the reply. For whoever leads somebody through a build; no provider is told. */ writes?: boolean }
export interface ModelClient {
  readonly spec: ModelSpec;
  /** True when tool results can carry images; otherwise the caller attaches them to a user turn. */
  readonly toolImages: boolean;
  chat(req: ChatRequest): Promise<Turn>;
}
export interface ModelSpec { api: 'anthropic' | 'openai'; model: string; baseUrl?: string; keyEnv?: string }
/** `apiKey` is a key the caller holds in memory (the control page takes one from its user). It is
 * never read from a file, written anywhere or put in the environment, where child processes would see it. */
export interface ClientOptions { fetch?: typeof fetch; allowHosted?: boolean; timeoutMs?: number; effort?: 'low' | 'medium' | 'high'; apiKey?: string }

const fail = (msg: string): never => { throw new Error(msg); };

/** Whether a model can tell which of two versions of one picture is the better: every look at its own work rests on that. Marked blind by a much stronger judge, of the pairs of versions within
 * one build Sonnet 4.6 puts 24 right and 8 wrong, Haiku 4.5 26 and 26, a coin tossed; between two first versions made apart from each other Haiku too is right in 9 of 13. What is small is
 * taken to see like the second until somebody has measured it. */
export const keenEyes = (model: string): boolean => !/haiku-[34]|[-_.:](?:mini|nano|lite|small|tiny)\b|(?:^|[^\d.])\d{1,2}(?:\.\d)?b\b/i.test(model);

/** `anthropic:<model>` or `openai:<model>@<base-url>`, for example `openai:qwen3:8b@http://127.0.0.1:11434/v1`. */
export function parseModel(text: string, keyEnv?: string): ModelSpec {
  const m = /^(anthropic|openai):(.+)$/.exec(String(text ?? '').trim());
  if (!m) return fail(`model "${text}": write anthropic:<model> or openai:<model>@<base-url> (an OpenAI-compatible endpoint such as http://127.0.0.1:11434/v1)`);
  if (m[1] === 'anthropic') return { api: 'anthropic', model: m[2], keyEnv };
  const at = m[2].lastIndexOf('@http');
  if (at < 1) return fail(`model "${text}": an openai model needs its endpoint: openai:<model>@<base-url>`);
  const baseUrl = m[2].slice(at + 1).replace(/\/+$/, '');
  try { new URL(baseUrl); } catch { fail(`model "${text}": "${baseUrl}" is not a URL`); }
  return { api: 'openai', model: m[2].slice(0, at), baseUrl, keyEnv };
}
export const modelLabel = (s: ModelSpec) => (s.api === 'anthropic' ? `anthropic:${s.model}` : `openai:${s.model}@${s.baseUrl}`);

/** A model on this machine costs nothing to call; anything else is hosted. */
export function isLocal(spec: ModelSpec): boolean {
  if (spec.api === 'anthropic' || !spec.baseUrl) return false;
  const host = new URL(spec.baseUrl).hostname.replace(/^\[|\]$/g, '');
  return host === 'localhost' || host === '::1' || /^127\./.test(host);
}

export function makeClient(spec: ModelSpec, opts: ClientOptions = {}): ModelClient {
  // Spending is the owner's decision: a hosted model is called only with their switch.
  // A stand-in fetch (tests) reaches no network, so it needs none.
  if (!isLocal(spec) && !opts.fetch && !opts.allowHosted && process.env.ARMATURE_ALLOW_HOSTED !== '1') {
    fail(`${modelLabel(spec)} is a hosted model: every call is billed. The owner allows it with --allow-hosted (or ARMATURE_ALLOW_HOSTED=1); a model on this machine (an endpoint on 127.0.0.1) needs no switch.`);
  }
  return spec.api === 'anthropic' ? anthropicClient(spec, opts) : openaiClient(spec, opts);
}

// ---------- Anthropic ----------
function anthropicClient(spec: ModelSpec, opts: ClientOptions): ModelClient {
  const key = opts.apiKey ?? (spec.keyEnv ? process.env[spec.keyEnv] : undefined);
  if (spec.keyEnv && !key) fail(`the environment variable ${spec.keyEnv} is not set`);
  const client = new Anthropic({ ...(key ? { apiKey: key } : {}), ...(opts.fetch ? { fetch: opts.fetch, apiKey: key ?? 'stand-in' } : {}), maxRetries: 2 });
  const content = (parts: Part[]): Anthropic.ContentBlockParam[] => parts.map(p => (p.type === 'text' ? { type: 'text', text: p.text } : { type: 'image', source: { type: 'base64', media_type: 'image/png', data: p.png } }));
  return {
    spec, toolImages: true,
    async chat(req) {
      const messages: Anthropic.MessageParam[] = [];
      for (const m of req.messages) {
        if (m.role === 'user') messages.push({ role: 'user', content: content(m.parts) });
        // The model's own blocks go back unchanged (its thinking blocks must).
        else if (m.role === 'assistant') messages.push({ role: 'assistant', content: (m.raw as Anthropic.ContentBlockParam[] | undefined) ?? [...(m.text ? [{ type: 'text' as const, text: m.text }] : []), ...m.calls.map(c => ({ type: 'tool_use' as const, id: c.id, name: c.name, input: c.args ?? {} }))] });
        else {
          const block: Anthropic.ToolResultBlockParam = { type: 'tool_result', tool_use_id: m.id, content: content(m.parts) as Anthropic.ToolResultBlockParam['content'], ...(m.isError ? { is_error: true } : {}) };
          const last = messages.at(-1);
          // Results of one turn's calls share one user message.
          if (last?.role === 'user' && Array.isArray(last.content) && last.content.every(b => b.type === 'tool_result')) (last.content as Anthropic.ToolResultBlockParam[]).push(block);
          else messages.push({ role: 'user', content: [block] });
        }
      }
      let res: Anthropic.Message;
      try {
        res = await client.messages.stream({
          model: spec.model, max_tokens: req.maxTokens ?? 16000, messages,
          // Prompt caching. The mark on the system prompt lets every later call read the tools
          // and the system prompt back at the cache price. A tool loop also asks for automatic
          // caching, which moves the read point to the end of the conversation each turn, so a turn
          // pays the full price only for what the last turn added. Nothing here changes a reply.
          system: [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } }],
          ...(req.tools?.length ? { cache_control: { type: 'ephemeral' as const } } : {}),
          ...(req.tools?.length ? { tools: req.tools.map(t => ({ name: t.name, description: t.description, input_schema: t.schema as Anthropic.Tool.InputSchema })) } : {}),
          ...(req.json || opts.effort ? { output_config: { ...(opts.effort ? { effort: opts.effort } : {}), ...(req.json ? { format: jsonSchemaOutputFormat(req.json.schema as never) } : {}) } } : {}),
        }, { timeout: opts.timeoutMs ?? 600_000 }).finalMessage();
      } catch (e) {
        if (e instanceof Anthropic.AuthenticationError) throw new Error('no usable credentials: sign in with ant auth login, or set ANTHROPIC_API_KEY');
        if (e instanceof Anthropic.RateLimitError) throw new Error('rate limited by the API');
        if (e instanceof Anthropic.APIError) throw new Error(`API error ${e.status ?? ''}: ${String(e.message).slice(0, 200)}`.trim());
        throw e;
      }
      const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('');
      const calls = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use').map(b => ({ id: b.id, name: b.name, args: (b.input && typeof b.input === 'object' ? b.input : null) as Record<string, unknown> | null }));
      const stop = res.stop_reason === 'tool_use' ? 'tools' : res.stop_reason === 'end_turn' || res.stop_reason === 'stop_sequence' ? 'end' : res.stop_reason === 'max_tokens' ? 'length' : res.stop_reason === 'refusal' ? 'refusal' : 'other';
      const read = res.usage.cache_read_input_tokens ?? 0, write = res.usage.cache_creation_input_tokens ?? 0;
      // The API reports the uncached remainder as input_tokens; the prompt's size is the sum of the three.
      return { text, calls, stop, usage: { input: res.usage.input_tokens + read + write, output: res.usage.output_tokens, cacheRead: read, cacheWrite: write }, raw: res.content };
    },
  };
}

// ---------- OpenAI-compatible chat completions ----------
interface OaMessage { role: string; content: unknown; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[]; tool_call_id?: string }
function openaiClient(spec: ModelSpec, opts: ClientOptions): ModelClient {
  const doFetch = opts.fetch ?? fetch;
  const keyName = spec.keyEnv ?? (isLocal(spec) ? undefined : 'OPENAI_API_KEY');
  const key = opts.apiKey ?? (keyName ? process.env[keyName] : undefined);
  if (keyName && !key && !opts.fetch) fail(`the environment variable ${keyName} is not set`);
  const content = (parts: Part[]) => (parts.every(p => p.type === 'text') ? parts.map(p => (p as { text: string }).text).join('\n') : parts.map(p => (p.type === 'text' ? { type: 'text', text: p.text } : { type: 'image_url', image_url: { url: `data:image/png;base64,${p.png}` } })));
  let schemaMode: 'schema' | 'object' | 'none' = 'schema';
  // The most this endpoint's model has said it can write in one reply, once it has said so; and, for one request only, what the key can pay for.
  let cap = Infinity, once = Infinity;
  // A Claude model reached through OpenRouter caches a prompt only where a part is marked (openrouter.ai/docs/features/prompt-caching,
  // read 2026-12-20): the instructions, and the newest message, so each turn reads the conversation so far from the cache.
  // A real run resent 171,000 input tokens in 14 turns with none cached. If the endpoint rejects the marks, they are dropped for good.
  let marks = /(^|\.)openrouter\.ai$/.test((() => { try { return new URL(spec.baseUrl ?? '').hostname; } catch { return ''; } })()) && /^anthropic\//.test(spec.model);
  const EPHEMERAL = { type: 'ephemeral' };
  return {
    spec, toolImages: false,
    async chat(req) {
      const messages: OaMessage[] = [{ role: 'system', content: req.system }];
      for (const m of req.messages) {
        if (m.role === 'user') messages.push({ role: 'user', content: content(m.parts) });
        else if (m.role === 'assistant') messages.push({ role: 'assistant', content: m.text || null, ...(m.calls.length ? { tool_calls: m.calls.map(c => ({ id: c.id, type: 'function' as const, function: { name: c.name, arguments: c.malformed ?? JSON.stringify(c.args ?? {}) } })) } : {}) });
        // Tool results are text here; the caller sends any images in a user turn (toolImages is false).
        else messages.push({ role: 'tool', tool_call_id: m.id, content: m.parts.filter(p => p.type === 'text').map(p => (p as { text: string }).text).join('\n') || '(no text)' });
      }
      const marked = (): OaMessage[] => {
        const out = messages.map(m => ({ ...m }));
        out[0].content = [{ type: 'text', text: req.system, cache_control: EPHEMERAL }];
        const last = out.at(-1)!;
        if (out.length > 1 && (last.role === 'user' || last.role === 'tool')) {
          const parts = typeof last.content === 'string' ? [{ type: 'text', text: last.content }] : (last.content as Record<string, unknown>[]).map(p => ({ ...p }));
          const at = parts.map(p => p.type).lastIndexOf('text'); if (at >= 0) { parts[at] = { ...parts[at], cache_control: EPHEMERAL }; last.content = parts; }
        }
        return out;
      };
      const body = (mode: typeof schemaMode) => JSON.stringify({
        model: spec.model, messages: marks ? marked() : messages, max_tokens: Math.max(256, Math.min(want, cap, once)), stream: false,
        ...(req.tools?.length ? { tools: req.tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.schema } })) } : {}),
        ...(req.json && mode === 'schema' ? { response_format: { type: 'json_schema', json_schema: { name: req.json.name, schema: req.json.schema, strict: true } } } : {}),
        ...(req.json && mode === 'object' ? { response_format: { type: 'json_object' } } : {}),
      });
      const want = req.maxTokens ?? (spec.baseUrl && /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])[:/]/.test(spec.baseUrl) ? 8000 : 32000);
      const post = async (mode: typeof schemaMode) => {
        let r: Response;
        try { r = await doFetch(`${spec.baseUrl}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: body(mode), signal: AbortSignal.timeout(opts.timeoutMs ?? 600_000) }); }
        catch (e) { throw new Error((e as Error).name === 'TimeoutError' ? `the model did not answer within ${(opts.timeoutMs ?? 600_000) / 1000} s` : `could not reach ${spec.baseUrl} (${String((e as Error).message ?? e).slice(0, 120)}); is the model server running?`); }
        return r;
      };
      once = Infinity;
      let r = await post(schemaMode);
      // Only a refusal that names the marks drops them; any other 400 is the request's own and is reported as it is.
      // An endpoint whose model cannot write that much says so: the limit is halved until it is accepted.
      // It names the limit ("at most 8192"), and that is used from then on; one that names none gets half, at most four times.
      // A key that cannot pay for that much (HTTP 402, "can only afford N") gets what it can pay for, this once.
      // A prompt that is too long is a different refusal and is left alone.
      for (let k = 0; k < 4 && (r.status === 400 || r.status === 402); k++) {
        const said = await r.clone().text().catch(() => ''), asked = Math.min(want, cap, once);
        if (!/max_tokens|max_completion_tokens|maximum.{0,30}(output|completion)|can only afford/i.test(said) || asked <= 256) break;
        const named = [...said.matchAll(/(?:at most|maximum of|up to|can only afford|limit of|<=)\s*(\d{3,7})/gi)].map(m => Number(m[1])).find(n => n >= 256 && n < asked) ?? NaN, next = Number.isFinite(named) && named >= 256 && named < asked ? named : Math.floor(asked / 2);
        if (r.status === 402) once = next; else cap = next;
        r = await post(schemaMode);
      }
      if (marks && r.status === 400 && /cache_control|cache control|ephemeral/i.test(await r.clone().text().catch(() => ''))) { marks = false; r = await post(schemaMode); }
      // A server that rejects the schema form gets plain JSON mode, then none; the host validates either way.
      while (req.json && r.status === 400 && schemaMode !== 'none') { schemaMode = schemaMode === 'schema' ? 'object' : 'none'; r = await post(schemaMode); }
      if (r.status === 401 || r.status === 403) throw new Error(`the endpoint refused the credentials${keyName ? ` in ${keyName}` : ''} (HTTP ${r.status})`);
      if (r.status === 429) throw new Error('rate limited by the endpoint');
      if (!r.ok) throw new Error(`the endpoint answered HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const data = await r.json() as { choices?: { message?: { content?: string | null; tool_calls?: { id?: string; function?: { name?: string; arguments?: unknown } }[] }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number } } };
      const choice = data.choices?.[0], msg = choice?.message;
      // prompt_tokens is the whole prompt; of it, these were read from or written to the provider's cache (OpenAI caches by itself).
      const n = (v: unknown) => (typeof v === 'number' && v > 0 ? v : 0), cached = n(data.usage?.prompt_tokens_details?.cached_tokens), written = n(data.usage?.prompt_tokens_details?.cache_write_tokens);
      if (!msg) throw new Error('the endpoint returned no message');
      const calls: ToolCall[] = (msg.tool_calls ?? []).map((c, i) => {
        const raw = c.function?.arguments, id = c.id || `call_${Date.now().toString(36)}_${i}`, name = String(c.function?.name ?? '');
        if (raw && typeof raw === 'object') return { id, name, args: raw as Record<string, unknown> };
        try { const v = JSON.parse(String(raw ?? '{}')); return v && typeof v === 'object' && !Array.isArray(v) ? { id, name, args: v as Record<string, unknown> } : { id, name, args: null, malformed: String(raw).slice(0, 2000) }; }
        catch { return { id, name, args: null, malformed: String(raw).slice(0, 2000) }; }
      });
      const stop = choice?.finish_reason === 'length' ? 'length' : calls.length ? 'tools' : choice?.finish_reason === 'stop' ? 'end' : choice?.finish_reason === 'content_filter' ? 'refusal' : 'other';
      return { text: String(msg.content ?? ''), calls, stop, usage: { input: data.usage?.prompt_tokens ?? 0, output: data.usage?.completion_tokens ?? 0, ...(cached ? { cacheRead: cached } : {}), ...(written ? { cacheWrite: written } : {}) } };
    },
  };
}

/** The first JSON object in a model's text: models wrap JSON in prose or code fences. */
export function firstJson(text: string): unknown {
  const s = String(text ?? '');
  for (let start = s.indexOf('{'); start >= 0; start = s.indexOf('{', start + 1)) {
    let depth = 0, inString = false, escaped = false;
    for (let i = start; i < s.length; i++) {
      const c = s[i];
      if (inString) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') inString = false; continue; }
      if (c === '"') inString = true; else if (c === '{') depth++; else if (c === '}') { depth--; if (depth === 0) { try { return JSON.parse(s.slice(start, i + 1)); } catch { break; } } }
    }
  }
  return undefined;
}

