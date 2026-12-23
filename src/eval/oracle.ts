// The oracle (docs/evaluation.md): every final output, whatever condition
// made it, is run after the fact through the same measurements. A program is run by the harness as
// usual. A page from condition A or B is opened in the sandbox and the scene it draws is adopted
// (generic.ts). Hidden checks, written by someone other than the builder and kept outside the
// repository, are claims in a JSON form of the harness's claim kinds.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Harness } from '../host/harness.ts';
import type { GateResult } from '../page/gates.ts';
import { openHtml } from './generic.ts';

export type HiddenClaim =
  | { type: 'present'; id: string }
  | { type: 'count'; prefix: string; n: number }
  | { type: 'visible'; id: string; camera?: string; minFrame?: number }
  | { type: 'state'; path: string; equals: unknown }
  | { type: 'animates'; id: string; channel?: 'position' | 'rotation' | 'scale'; minRange?: number }
  | { type: 'responds'; click: string; state: string; becomes: unknown };
export interface Verdict {
  kind: 'page' | 'program'; runs: boolean; error?: string; objects: number;
  /** Each gate that reported, and whether it passed. A page has no hygiene, facts or motion-purity result. */
  gates: Record<string, boolean>; failing: string[]; messages: Record<string, string>;
  /** M1: the physical faults the plan names. */
  physical: { interpenetration: boolean; floating: boolean; disconnected: boolean; offscreen: boolean; any: boolean };
  /** M8: any depth conflict across the cameras' allowed ranges. */
  zfighting: boolean;
  /** M2: hidden claims, if a sheet was given. */
  hidden?: { total: number; verified: number; results: { claim: string; ok: boolean; detail: string }[] };
  views: string[]; notes: string[];
}

const lit = (v: unknown) => JSON.stringify(v);
const text = (c: HiddenClaim) => (c.type === 'present' ? `present(${c.id})` : c.type === 'count' ? `count(${c.prefix}, ${c.n})` : c.type === 'visible' ? `visible(${c.id})` : c.type === 'state' ? `state(${c.path} = ${lit(c.equals)})` : c.type === 'animates' ? `animates(${c.id})` : `responds(click ${c.click} -> ${c.state} = ${lit(c.becomes)})`);
const ID = /^[a-z0-9][a-z0-9._~#-]{0,63}$/, PATH = /^[A-Za-z_][\w.]{0,80}$/;

/** Check a sheet of hidden claims before it is used: it is the owner's file, but a slip in it must
 * be an error with the entry named, not a claim that silently never verifies. */
export function parseHidden(raw: unknown): HiddenClaim[] {
  if (!Array.isArray(raw)) throw new Error('hidden claims: a list of { type, ... }');
  return raw.map((c: Record<string, unknown>, i) => {
    const bad = (why: string): never => { throw new Error(`hidden claims[${i}]: ${why}`); };
    const id = (v: unknown, what: string) => (typeof v === 'string' && ID.test(v) ? v : bad(`${what} must be an object id`));
    switch (c?.type) {
      case 'present': return { type: 'present', id: id(c.id, 'id') };
      case 'count': return { type: 'count', prefix: id(c.prefix, 'prefix'), n: Number.isInteger(c.n) && (c.n as number) >= 0 ? (c.n as number) : bad('n must be a whole number') };
      case 'visible': return { type: 'visible', id: id(c.id, 'id'), camera: c.camera === undefined ? undefined : id(c.camera, 'camera'), minFrame: c.minFrame === undefined ? undefined : Number(c.minFrame) };
      case 'state': return { type: 'state', path: typeof c.path === 'string' && PATH.test(c.path) ? c.path : bad('path must be a state path such as door.open'), equals: c.equals };
      case 'animates': return { type: 'animates', id: id(c.id, 'id'), channel: ['position', 'rotation', 'scale'].includes(String(c.channel ?? 'position')) ? (String(c.channel ?? 'position') as 'position') : bad('channel is position, rotation or scale'), minRange: c.minRange === undefined ? undefined : Number(c.minRange) };
      case 'responds': return { type: 'responds', click: id(c.click, 'click'), state: typeof c.state === 'string' && PATH.test(c.state) ? c.state : bad('state must be a state path'), becomes: c.becomes };
      default: return bad('type is present, count, visible, state, animates or responds');
    }
  });
}

/** Hidden claims as code that runs after a program (or an adopted page) has built its scene. */
function afterCode(claims: HiddenClaim[], forPage: boolean): string {
  const lines: string[] = ['const { claim } = arm.sdk;'];
  for (const c of claims) {
    if (c.type === 'present') lines.push(`claim.present(${lit(c.id)});`);
    else if (c.type === 'count') lines.push(`claim.count(${lit(c.prefix)}, ${c.n});`);
    else if (c.type === 'visible') lines.push(`claim.visible(${lit(c.id)}, ${lit({ ...(c.camera && !forPage ? { camera: c.camera } : {}), ...(c.minFrame !== undefined ? { minFrame: c.minFrame } : {}) })});`);
    else if (c.type === 'state') lines.push(`claim.state(${lit(c.path)}, { equals: ${lit(c.equals)} });`);
    // A page's motion and clicks are its own code's, not the SDK's: the oracle checks those two itself.
    else if (c.type === 'animates' && !forPage) lines.push(`claim.animates(${lit(c.id)}, ${lit({ channel: c.channel ?? 'position', ...(c.minRange !== undefined ? { minRange: c.minRange } : {}) })});`);
    else if (c.type === 'responds' && !forPage) lines.push(`claim.responds({ click: ${lit(c.click)} }, { state: ${lit(c.state)}, becomes: ${lit(c.becomes)} });`);
  }
  return lines.join('\n');
}

function verdictFrom(kind: Verdict['kind'], gates: GateResult[], objects: number): Verdict {
  const ok = (g: string) => gates.find(x => x.gate === g)?.ok !== false, failing = gates.filter(g => !g.ok).map(g => g.gate);
  const physical = { interpenetration: !ok('no-overlap'), floating: !ok('supported'), disconnected: !ok('connected'), offscreen: !ok('frame'), any: false };
  physical.any = physical.interpenetration || physical.floating || physical.disconnected || physical.offscreen;
  return { kind, runs: ok('runs'), objects, gates: Object.fromEntries(gates.map(g => [g.gate, g.ok])), failing, messages: Object.fromEntries(gates.filter(g => !g.ok).map(g => [g.gate, (g.message ?? '').slice(0, 400)])), physical, zfighting: !ok('depth-conflict'), views: [], notes: [] };
}
const savePng = (file: string, dataUrl: string) => writeFileSync(file, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));

/** Judge one final output. `out` receives the views used for voting: overview.png (an unlabelled
 * sheet) and, with `frames` (a brief that asks for motion), three frames at a quarter, a half and
 * three quarters of the motion, saved the same way for a page and for a program. */
export async function judge(harness: Harness, output: { kind: 'page' | 'program'; file: string }, opts: { seed?: number; hidden?: HiddenClaim[]; out: string; seconds?: number; frames?: boolean }): Promise<Verdict> {
  mkdirSync(opts.out, { recursive: true });
  const source = readFileSync(output.file, 'utf8'), seed = opts.seed ?? 1, hidden = opts.hidden ?? [];
  if (output.kind === 'program') {
    const s = harness.session();
    try {
      const r = await s.run(source, { seed, after: hidden.length ? afterCode(hidden, false) : undefined });
      const v = verdictFrom('program', r.gates, r.facts?.objects.length ?? 0);
      if (!r.facts) { v.runs = false; v.error = r.gates.find(g => g.gate === 'runs')?.message; return v; }
      // The measured facts stay with the verdict: fact accuracy (M7) is computed from them later.
      writeFileSync(path.join(opts.out, 'facts.json'), JSON.stringify(r.facts));
      if (hidden.length) {
        // The program's own claims come first in the ledger; the hidden ones are the last ones.
        const mine = r.claims.slice(-hidden.length);
        v.hidden = { total: hidden.length, verified: mine.filter(c => c.ok).length, results: mine.map((c, i) => ({ claim: text(hidden[i]), ok: c.ok, detail: c.detail.slice(0, 200) })) };
      }
      const page = await s.ensurePage();
      const sheet = await page.call('look', 'blind', 384); savePng(path.join(opts.out, 'overview.png'), sheet.png); v.views.push('overview.png');
      if (opts.frames) {
        // The program's own length if it declares motion, else the same span a page is given.
        const at0 = await page.call('renderAt', 0), span = at0.moves && Number.isFinite(at0.duration) && at0.duration > 0 ? at0.duration : opts.seconds ?? 8;
        for (const [i, f] of [0.25, 0.5, 0.75].entries()) { await page.call('renderAt', span * f); const b = await page.call('beauty', undefined, 384, true); savePng(path.join(opts.out, `frame-${i + 1}.png`), b.png!); v.views.push(`frame-${i + 1}.png`); }
        await page.call('renderAt', 0);
      }
      return v;
    } finally { await s.close(); }
  }
  // A page: adopt the scene it draws, then measure it.
  const first = await openHtml(harness, source, seed);
  try {
    if (!first.load.ok || !first.page) { const v = verdictFrom('page', [{ gate: 'runs', ok: false, message: first.load.error }], 0); v.error = first.load.error; if (first.blocked.length) v.notes.push(`the page asked for ${first.blocked.length} thing(s) from the network, which is blocked: ${first.blocked[0].slice(0, 120)}`); return v; }
    const page = first.page;
    const simple = hidden.filter(c => c.type !== 'animates' && c.type !== 'responds');
    if (simple.length) await page.call('after', afterCode(simple, true));
    const res = await page.timed(90_000, 'check');
    const errors = first.errors;
    const gates: GateResult[] = [{ gate: 'runs', ok: !errors.length, message: errors.length ? `${errors.length} error(s) in the page: ${errors[0].split('\n')[0].slice(0, 300)}` : undefined }, 
      // A page's own frame loop is how it moves, so the motion gate (which asks a program to move by time alone) does not apply to it.
      ...res.gates.filter(g => g.gate !== 'motion')];
    const v = verdictFrom('page', gates, res.facts.objects.length);
    writeFileSync(path.join(opts.out, 'facts.json'), JSON.stringify(res.facts));
    const results: { claim: string; ok: boolean; detail: string }[] = res.claims.slice(-simple.length || res.claims.length).map((c, i) => ({ claim: text(simple[i]), ok: c.ok, detail: c.detail.slice(0, 200) }));
    const sheet = await page.call('look', 'blind', 384); savePng(path.join(opts.out, 'overview.png'), sheet.png); v.views.push('overview.png');
    // Motion: let the page's own loop run on, and see whether the named object changed.
    const seconds = opts.seconds ?? 8, moving = hidden.filter(c => c.type === 'animates');
    const before = moving.length ? await page.call('poses', moving.map(c => (c as { id: string }).id)) : [];
    for (const [i, f] of [0.25, 0.5, 0.75].entries()) {
      await page.call('advance', (seconds * f - (i ? seconds * [0.25, 0.5, 0.75][i - 1] : 0)));
      if (opts.frames) { const b = await page.call('beauty', undefined, 384, true); savePng(path.join(opts.out, `frame-${i + 1}.png`), b.png!); v.views.push(`frame-${i + 1}.png`); }
    }
    const after = moving.length ? await page.call('poses', moving.map(c => (c as { id: string }).id)) : [];
    moving.forEach((c, i) => {
      const m = c as Extract<HiddenClaim, { type: 'animates' }>, a = before[i], b = after[i], channel = m.channel ?? 'position', need = m.minRange ?? 0.01;
      if (!a || !b) { results.push({ claim: text(c), ok: false, detail: `no object named ${m.id}` }); return; }
      const change = channel === 'position' ? Math.hypot(b.position[0] - a.position[0], b.position[1] - a.position[1], b.position[2] - a.position[2]) : channel === 'scale' ? Math.abs(b.scale - a.scale) : b.turned;
      results.push({ claim: text(c), ok: change >= need, detail: `${channel} changed by ${change.toFixed(3)} over ${(seconds * 0.75).toFixed(1)} s (needs ${need})` });
    });
    // Clicks: each in a page of its own, as a real pointer event on the page's canvas.
    for (const c of hidden.filter(x => x.type === 'responds') as Extract<HiddenClaim, { type: 'responds' }>[]) {
      const fresh = await openHtml(harness, source, seed);
      try {
        if (!fresh.load.ok || !fresh.page) { results.push({ claim: text(c), ok: false, detail: 'the page did not open again for the click' }); continue; }
        const r = await fresh.page.call('clickPage', c.click, c.state);
        results.push({ claim: text(c), ok: r.ok && JSON.stringify(r.after) === JSON.stringify(c.becomes), detail: r.ok ? `${c.state} was ${JSON.stringify(r.before)}, is ${JSON.stringify(r.after)} after the click` : r.detail });
      } finally { if (fresh.page) await harness.discard(fresh.page); }
    }
    if (hidden.length) v.hidden = { total: hidden.length, verified: results.filter(r => r.ok).length, results };
    v.notes.push('a page is judged on the scene it draws: motion by letting its own loop run on, clicks as pointer events on its canvas, state from window.state');
    return v;
  } finally { if (first.page) await harness.discard(first.page); }
}
