// Blind voting (docs/evaluation.md): pairs of final outputs for the same
// brief, shown on identical views with the model and condition hidden and the sides in random order.
// A person votes in a small local page; the builder never does. Votes are fitted to a rating and
// counted per hypothesis.
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { firstJson, type ModelClient, type Part } from '../host/models.ts';
import { rng } from '../shared/optim.ts';

/** `images`: the unlabelled sheet of views, then frames of the motion if the scene moves. Empty
 * when the output did not run: there is nothing to show. */
export interface Entry { brief: string; model: string; condition: string; pre?: boolean; images: string[] }
/** `walkover`: one side did not run, so the other wins without a vote (and no one is shown the pair). */
export interface Pair { id: string; brief: string; hypothesis: string; question: string; a: Entry; b: Entry; aLeft: boolean; walkover?: 'a' | 'b' }
export interface Vote { pair: string; choice: 'left' | 'right' | 'tie'; at: string }
export interface Roles { top: string; mid: string; local?: string }

const key = (e: Entry) => `${e.brief}/${e.model}/${e.condition}${e.pre ? '+pre' : ''}`;

/** The comparisons the hypotheses need, and no others (voting every pair would be hundreds of votes):
 * H2 mid-tier at F against the top model at B; H3 top against mid at B and at F; H4 E against D and
 * H5 F against E for each model; H7 with against without pre-production. `a` is the side the
 * hypothesis expects to win. Sides are shuffled by a seeded generator. */
export function planPairs(entries: Entry[], roles: Roles, seed = 1): Pair[] {
  const random = rng(seed), out: Pair[] = [];
  const find = (brief: string, model: string, condition: string, pre = false) => entries.find(e => e.brief === brief && e.model === model && e.condition === condition && !!e.pre === pre);
  // A pair needs both runs to exist. If neither drew anything there is nothing to compare; if one
  // did not, the other wins: leaving such pairs out would hide a condition's failures to run.
  const add = (hypothesis: string, question: string, a?: Entry, b?: Entry) => {
    if (!a || !b || (!a.images.length && !b.images.length)) return;
    out.push({ id: `${hypothesis}:${key(a)}:${key(b)}`, brief: a.brief, hypothesis, question, a, b, aLeft: random() < 0.5, ...(!b.images.length ? { walkover: 'a' as const } : !a.images.length ? { walkover: 'b' as const } : {}) });
  };
  const overall = 'Which one fulfils the brief better?', look = 'Which one has the better composition and lighting?', real = 'Which one looks more like the real thing?';
  for (const brief of [...new Set(entries.map(e => e.brief))]) {
    add('H2', overall, find(brief, roles.mid, 'F'), find(brief, roles.top, 'B'));
    add('H3-B', overall, find(brief, roles.top, 'B'), find(brief, roles.mid, 'B'));
    add('H3-F', overall, find(brief, roles.top, 'F'), find(brief, roles.mid, 'F'));
    for (const model of [...new Set(entries.map(e => e.model))]) {
      add('H4', look, find(brief, model, 'E'), find(brief, model, 'D'));
      add('H5', overall, find(brief, model, 'F'), find(brief, model, 'E'));
      add('H7', real, find(brief, model, 'E', true), find(brief, model, 'E', false));
    }
  }
  // Shown in a shuffled order, so no run of votes is all one hypothesis.
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export const readVotes = (file: string): Vote[] => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as Vote) : []);
/** The last vote on each pair, as a result for `a`: 1 a win, 0 a loss, 0.5 a tie. A walkover is
 * a result without a vote. */
export function outcomes(pairs: Pair[], votes: Vote[]): Map<string, number> {
  const byId = new Map(pairs.map(p => [p.id, p])), out = new Map<string, number>();
  for (const p of pairs) if (p.walkover) out.set(p.id, p.walkover === 'a' ? 1 : 0);
  for (const v of votes) { const p = byId.get(v.pair); if (p && !p.walkover) out.set(p.id, v.choice === 'tie' ? 0.5 : (v.choice === 'left') === p.aLeft ? 1 : 0); }
  return out;
}
/** The pairs a person (or the machine judge) is shown. */
export const votable = (pairs: Pair[]): Pair[] => pairs.filter(p => !p.walkover);

/** Wilson interval for a share of k in n at 95%. */
export function wilson(k: number, n: number): [number, number] {
  if (!n) return [0, 1];
  const z = 1.96, p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), w = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - w) / d), Math.min(1, (c + w) / d)];
}

/** How often `a` won for one hypothesis; ties count half. */
export function share(pairs: Pair[], results: Map<string, number>, hypothesis: string): { wins: number; n: number; share: number | null; interval: [number, number]; walkovers: number } {
  const mine = pairs.filter(p => p.hypothesis === hypothesis && results.has(p.id)), rs = mine.map(p => results.get(p.id)!);
  const wins = rs.reduce((s, x) => s + x, 0), n = rs.length;
  return { wins, n, share: n ? wins / n : null, interval: wilson(wins, n), walkovers: mine.filter(p => p.walkover).length };
}

/** Bradley-Terry strengths from every voted pair (ties as half a win each way), by the usual
 * minorise-maximise steps. Returned as ratings with mean 0: a gap of 1 is odds of e to 1. */
export function ratings(pairs: Pair[], results: Map<string, number>, name: (e: Entry) => string = e => `${e.model} ${e.condition}${e.pre ? '+pre' : ''}`): { name: string; rating: number; games: number }[] {
  const wins = new Map<string, number>(), games = new Map<string, Map<string, number>>(), names = new Set<string>();
  for (const p of pairs) {
    const r = results.get(p.id); if (r === undefined) continue;
    const a = name(p.a), b = name(p.b); if (a === b) continue;
    names.add(a); names.add(b);
    wins.set(a, (wins.get(a) ?? 0) + r); wins.set(b, (wins.get(b) ?? 0) + 1 - r);
    for (const [x, y] of [[a, b], [b, a]]) { if (!games.has(x)) games.set(x, new Map()); games.get(x)!.set(y, (games.get(x)!.get(y) ?? 0) + 1); }
  }
  const list = [...names], strength = new Map(list.map(n => [n, 1]));
  for (let it = 0; it < 200; it++) {
    for (const n of list) {
      let denom = 0; for (const [m, g] of games.get(n) ?? []) denom += g / (strength.get(n)! + strength.get(m)!);
      // A small prior keeps a side that never won, or never lost, finite.
      strength.set(n, ((wins.get(n) ?? 0) + 0.1) / (denom + 0.2));
    }
    const mean = list.reduce((s, n) => s + Math.log(strength.get(n)!), 0) / (list.length || 1);
    for (const n of list) strength.set(n, strength.get(n)! / Math.exp(mean));
  }
  return list.map(n => ({ name: n, rating: Math.log(strength.get(n)!), games: [...(games.get(n) ?? new Map()).values()].reduce((s, g) => s + g, 0) })).sort((x, y) => y.rating - x.rating);
}

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Blind vote</title>
<style>body{margin:0;font:16px system-ui,sans-serif;background:#16171a;color:#e8e8ea}main{max-width:1280px;margin:0 auto;padding:16px}h1{font-size:18px;font-weight:600;margin:0 0 4px}p{margin:4px 0 12px;color:#b4b6bd}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}.side{background:#0c0d0f;border:1px solid #2c2e35;border-radius:6px;padding:8px;text-align:center}.side img{width:100%;height:auto;display:block;border-radius:3px;margin-bottom:6px}
.bar{display:flex;gap:8px;justify-content:center;margin:14px 0}button{font:inherit;padding:10px 18px;border-radius:6px;border:1px solid #454852;background:#24262c;color:inherit;cursor:pointer}button:hover{background:#30333b}
#brief{white-space:pre-wrap;background:#1e2025;border-radius:6px;padding:10px;margin-bottom:12px;color:#d6d7db}</style></head><body><main>
<h1 id="q">Loading</h1><p id="n"></p><div id="brief"></div>
<div class="pair"><div class="side"><div id="l"></div><div>Left</div></div><div class="side"><div id="r"></div><div>Right</div></div></div>
<div class="bar"><button data-c="left">Left is better (1)</button><button data-c="tie">No clear difference (2)</button><button data-c="right">Right is better (3)</button></div>
<p>Model and condition are hidden, and the sides are in random order. Keys 1, 2 and 3 vote.</p></main>
<script>
let current = null;
async function next() {
  const r = await fetch('pair' + location.search), p = await r.json(); current = p.done ? null : p;
  document.getElementById('q').textContent = p.done ? 'All pairs are voted. Thank you.' : p.question;
  document.getElementById('n').textContent = p.done ? '' : 'Pair ' + (p.voted + 1) + ' of ' + p.total;
  document.getElementById('brief').textContent = p.done ? '' : p.brief;
  for (const id of ['l', 'r']) { const box = document.getElementById(id); box.replaceChildren(); if (!p.done) for (const src of (id === 'l' ? p.left : p.right)) { const im = document.createElement('img'); im.alt = id === 'l' ? 'left' : 'right'; im.src = src + location.search; box.appendChild(im); } }
  document.querySelector('.pair').style.display = document.querySelector('.bar').style.display = p.done ? 'none' : '';
}
async function vote(choice) { if (!current) return; await fetch('vote' + location.search, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pair: current.token, choice }) }); next(); }
for (const b of document.querySelectorAll('button')) b.onclick = () => vote(b.dataset.c);
addEventListener('keydown', e => { const c = { 1: 'left', 2: 'tie', 3: 'right' }[e.key]; if (c) vote(c); });
next();
</script></body></html>`;

/** The voting page on this machine. Images and pairs are served under random tokens, so nothing in
 * the page or its addresses says which model or condition a side is. */
export async function serveVotes(opts: { pairs: Pair[]; briefs: Record<string, string>; votesFile: string; port?: number }): Promise<{ url: string; close(): Promise<void> }> {
  const secret = randomBytes(12).toString('hex'), imageOf = new Map<string, string>(), tokenOf = new Map<string, string>(), pairOf = new Map<string, Pair>();
  const imageToken = (file: string) => { let t = [...imageOf.entries()].find(([, f]) => f === file)?.[0]; if (!t) { t = randomBytes(10).toString('hex'); imageOf.set(t, file); } return t; };
  const shown = votable(opts.pairs);
  for (const p of shown) { const t = randomBytes(10).toString('hex'); tokenOf.set(p.id, t); pairOf.set(t, p); }
  let authority = '';
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://x'), json = (status: number, body: unknown) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
    if (req.headers.host !== authority || url.searchParams.get('k') !== secret) { res.writeHead(403); res.end('forbidden'); return; }
    if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(PAGE); return; }
    if (req.method === 'GET' && url.pathname === '/pair') {
      const done = new Set(readVotes(opts.votesFile).map(v => v.pair)), p = shown.find(x => !done.has(x.id));
      if (!p) return json(200, { done: true });
      const left = p.aLeft ? p.a : p.b, right = p.aLeft ? p.b : p.a;
      return json(200, { token: tokenOf.get(p.id), question: p.question, brief: opts.briefs[p.brief] ?? p.brief, left: left.images.map(f => `image/${imageToken(f)}`), right: right.images.map(f => `image/${imageToken(f)}`), voted: shown.filter(x => done.has(x.id)).length, total: shown.length });
    }
    const img = /^\/image\/([0-9a-f]{20})$/.exec(url.pathname);
    if (req.method === 'GET' && img && imageOf.has(img[1])) { res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' }); res.end(readFileSync(imageOf.get(img[1])!)); return; }
    if (req.method === 'POST' && url.pathname === '/vote') {
      const chunks: Buffer[] = []; let size = 0;
      for await (const c of req) { size += (c as Buffer).length; if (size > 4096) return json(413, { error: 'too large' }); chunks.push(c as Buffer); }
      let body: { pair?: string; choice?: string }; try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return json(400, { error: 'not JSON' }); }
      const p = pairOf.get(String(body.pair));
      if (!p || !['left', 'right', 'tie'].includes(String(body.choice))) return json(400, { error: 'unknown pair or choice' });
      appendFileSync(opts.votesFile, JSON.stringify({ pair: p.id, choice: body.choice, at: new Date().toISOString() }) + '\n');
      return json(200, { ok: true });
    }
    res.writeHead(404); res.end('not found');
  });
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(opts.port ?? 0, '127.0.0.1', resolve); });
  authority = `127.0.0.1:${(server.address() as { port: number }).port}`;
  return { url: `http://${authority}/?k=${secret}`, close: () => new Promise<void>(r => server.close(() => r())) };
}

/** M4, the secondary measure: the same pairs judged by a model from a different family than the
 * builders, each pair shown in both orders in separate fresh contexts. A side wins only if it is
 * chosen in both orders; anything else is a tie (an order effect is not a preference). Votes are
 * written in the same form as a person's, to a file of their own. */
export async function machineVotes(opts: { client: ModelClient; pairs: Pair[]; briefs: Record<string, string>; votesFile: string; limit?: number; onPair?: (line: string) => void }): Promise<{ judged: number; skipped: number; failed: number; tokens: number }> {
  const done = new Set(readVotes(opts.votesFile).map(v => v.pair));
  let judged = 0, skipped = 0, failed = 0, tokens = 0;
  const picture = (file: string): Part => ({ type: 'image', png: readFileSync(file).toString('base64') });
  const ask = async (p: Pair, first: Entry, second: Entry): Promise<'first' | 'second' | 'tie' | null> => {
    const turn = await opts.client.chat({
      system: 'You compare two results made for the same brief. You are shown the first result, then the second, on identical views. Answer the question from the images alone. Reply with one JSON object and nothing else: { "choice": "first" | "second" | "tie", "evidence": "one line" }. Say tie when there is no clear difference.',
      messages: [{ role: 'user', parts: [{ type: 'text', text: `Brief: ${opts.briefs[p.brief] ?? p.brief}\nQuestion: ${p.question}\nThe first result:` }, ...first.images.slice(0, 2).map(picture), { type: 'text', text: 'The second result:' }, ...second.images.slice(0, 2).map(picture)] }],
      json: { name: 'preference', schema: { type: 'object', properties: { choice: { type: 'string', enum: ['first', 'second', 'tie'] }, evidence: { type: 'string' } }, required: ['choice', 'evidence'], additionalProperties: false } }, maxTokens: 400,
    });
    tokens += turn.usage.input + turn.usage.output;
    const choice = (firstJson(turn.text) as { choice?: unknown } | undefined)?.choice;
    return choice === 'first' || choice === 'second' || choice === 'tie' ? choice : null;
  };
  for (const p of votable(opts.pairs)) {
    if (done.has(p.id)) { skipped++; continue; }
    if (opts.limit !== undefined && judged + failed >= opts.limit) break;
    try {
      const ab = await ask(p, p.a, p.b), ba = await ask(p, p.b, p.a);
      if (!ab || !ba) { failed++; opts.onPair?.(`${p.id}: the judge gave no usable answer`); continue; }
      const aWins = ab === 'first' && ba === 'second', bWins = ab === 'second' && ba === 'first';
      const choice: Vote['choice'] = aWins ? (p.aLeft ? 'left' : 'right') : bWins ? (p.aLeft ? 'right' : 'left') : 'tie';
      appendFileSync(opts.votesFile, JSON.stringify({ pair: p.id, choice, at: new Date().toISOString() }) + '\n');
      judged++; opts.onPair?.(`${p.id}: ${aWins ? 'the expected side' : bWins ? 'the other side' : 'no consistent preference'}`);
    } catch (e) { failed++; opts.onPair?.(`${p.id}: ${String((e as Error).message ?? e).slice(0, 160)}`); }
  }
  return { judged, skipped, failed, tokens };
}

/** How often the machine judge and the person agree, on pairs both voted (a tie agrees only with a tie). */
export function agreement(pairs: Pair[], human: Vote[], machine: Vote[]): { n: number; agree: number; share: number | null } {
  const shown = votable(pairs), h = outcomes(shown, human), m = outcomes(shown, machine);
  let n = 0, agree = 0;
  for (const [id, x] of h) { const y = m.get(id); if (y === undefined) continue; n++; if (x === y) agree++; }
  return { n, agree, share: n ? agree / n : null };
}
