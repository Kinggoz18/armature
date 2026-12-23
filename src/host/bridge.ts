// A build whose model is on the other side of a tool. The driver asks a model client; here that client hands each
// question out and waits for the answer, so an agent connected over MCP or HTTP is led through the very same build a model in the
// app gets, ordinary or deep: the same instructions, the same rounds, the same picture kept at the end. The benchmark uses it too.
import type { ChatRequest, Message, ModelClient, Part, ToolCall, ToolDef, Turn } from './models.ts';

// What a build would cost through a provider, counted from what is sent, for a caller that does not report it. Fitted to 1,552 turns of
// Haiku 5.5 whose real usage was known: 2.44 characters to a token of this text, and a picture is its pixels over 750. The cached
// part is the start of a conversation that was already sent in it. What a model thinks before it answers is not seen here.
export const textTokens = (t: string): number => Math.ceil(t.length / 2.44);
const pictureTokens = (png: string) => { const b = Buffer.from(png.slice(0, 64), 'base64'); if (b.length < 24) return 1200; const w = b.readUInt32BE(16), h = b.readUInt32BE(20), k = Math.min(1, 1568 / Math.max(w, h)); return Math.min(1600, Math.ceil((w * h * k * k) / 750)); };
const partTokens = (p: Part) => (p.type === 'text' ? textTokens(p.text) : pictureTokens(p.png));
export function tokenCounter(): (req: ChatRequest) => { input: number; cacheRead: number; cacheWrite: number } {
  const sent = new Map<string, string[]>();
  return req => {
    const head = req.system + JSON.stringify(req.tools ?? []), before = sent.get(head), keys: string[] = []; let input = textTokens(head), cached = before ? input : 0, same = !!before;
    req.messages.forEach((m, i) => { const key = m.role === 'assistant' ? m.text + JSON.stringify(m.calls) : m.parts.map(p => (p.type === 'text' ? p.text : p.png.slice(0, 400) + p.png.length)).join('|'), n = m.role === 'assistant' ? textTokens(m.text) + (m.calls.length ? textTokens(JSON.stringify(m.calls)) : 0) : m.parts.reduce((t, p) => t + partTokens(p), 0); keys.push(key); input += n; same &&= before?.[i] === key; if (same) cached += n; });
    sent.set(head, keys); return { input, cacheRead: cached, cacheWrite: input - cached };
  };
}
/** One thing asked of whoever answers for the model. */
export interface Asked {
  /** True for a question by itself, answered in words; false for a step of the build, answered with a call. */
  question: boolean;
  /** A step whose answer is a program, or changes to one, written out in the reply (described.ts): it can be sent as text, as code or as edits. */
  writes: boolean;
  /** Whether this begins a conversation of its own. */
  begins: boolean;
  /** The instructions and tools, when they are not those of the last step. */
  system?: string; tools?: ToolDef[];
  /** The same whether they changed or not, for whoever hands steps to more than one. */
  full: { system: string; tools: ToolDef[] };
  parts: Part[]; json: boolean;
}
const said = (ms: Message[]) => ms.flatMap(m => (m.role === 'assistant' ? [] : m.parts));
export function bridge(label: string, on: (a: Asked) => void): { client: ModelClient; answer(a: { text?: string; call?: { name: string; args: Record<string, unknown> } }): void; waiting(): boolean } {
  // Several things may be asked at once (first versions of a scene): whoever answers is handed one after another.
  let line: Promise<unknown> = Promise.resolve();
  let wait: ((t: Turn) => void) | null = null, told = '', n = 0, sending = { input: 0, cacheRead: 0, cacheWrite: 0 }; const cost = tokenCounter();
  return {
    waiting: () => !!wait,
    answer(a) {
      if (!wait) throw new Error('the last answer is still being worked on: wait a minute, then send the same again'); const w = wait; wait = null;
      const calls: ToolCall[] = a.call ? [{ id: `c${n}`, name: a.call.name, args: a.call.args }] : [], out = textTokens(a.text ?? '') + (a.call ? textTokens(JSON.stringify([a.call])) : 0);
      w({ text: a.text ?? '', calls, stop: a.call ? 'tools' : 'end', usage: { ...sending, output: out } });
    },
    client: {
      spec: { api: 'openai', model: label, baseUrl: 'http://127.0.0.1:1' }, toolImages: true,
      chat(req) { const asked = line.then(() => ask(req)); line = asked.catch(() => undefined); return asked; },
    },
  };
  function ask(req: ChatRequest): Promise<Turn> {
    sending = cost(req); n++; const writes = !!req.writes, question = !req.tools?.length && !req.json && !writes, last = req.messages.map(m => m.role).lastIndexOf('assistant');
    return new Promise<Turn>(r => { wait = r; on({ question, writes, begins: last < 0, json: !!req.json, full: { system: req.system, tools: req.tools ?? [] }, ...(!question && req.system !== told ? { system: (told = req.system), tools: req.tools ?? [] } : question ? { system: req.system } : {}), parts: said(req.messages.slice(last + 1)) }); });
  }
}
