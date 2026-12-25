// A part that is to be made: a bracket, a case with its lid, a cap for a thread. Whoever asks for one wants its sizes right and to have it soon, and no room round it. So there is one page to
// read and no book, one reply that writes it, and measuring in place of taste: what was asked for is held against the finished part, and only what is off is mended. A change to
// one is one reply, which touches what was asked and nothing else.
import { count, chatWithRetry, noUsage, type Stop, type Usage } from './driver.ts';
import type { Message, Part, Turn } from './models.ts';
import { applyEdits, plainly, programIn, type DescribedContext } from './described.ts';
import { readFileSync } from 'node:fs';
import { syntaxAt } from './syntax.ts';
import { LIGHT, PAGES } from '../shared/describe.ts';
import { nearest } from '../shared/worked.ts';
import { modelsFreely } from './free.ts';

const PRINT = /\b3-?d[- ]?print|\bstl\b|\b3mf\b|\bcnc\b|\bprintable\b|\b(?:for|on) (?:my |the |a |an )?(?:3-?d |fdm |resin )?printer\b/i;
/** What has a size in millimetres and is no part: a film, a lens, a gun. */
const SIZE = /\b\d+(?:[.,]\d+)?\s*(?:mm|millimet(?:er|re)s?)\b(?!\s*(?:film|lens|lenses|camera|photo|slide|movie|projector|gun|cannon|pistol|rifle|shell|bullet|round|calib))/gi, MADE = /\b(?:bracket|mount|holder|enclosure|case|housing|box|lid|cap|clip|clamp|hook|hinge|knob|spacer|washer|gear|adapt[eo]r|jig|plate|flange|coupler|coupling|bushing|bearing|tray|handle|nut|bolt|screw|thread|hole|slot|peg|pin|shim|stand-?off|stencil|insert|grommet|pulley|wedge|foot|feet|ring|tube|pipe)s?\b/i;
/** Whether what is asked for is to be made: printed or milled, or given in millimetres as a drawing gives it. */
export const toBeMade = (t: string): boolean => PRINT.test(t) || (MADE.test(t) && (t.match(SIZE)?.length ?? 0) > 0) || (t.match(SIZE)?.length ?? 0) > 2;

const FENCE = '```', text = (t: string): Part => ({ type: 'text', text: t }), picture = (png: string): Part => ({ type: 'image', png });
const SYSTEM = `You design parts that are to be made. Exact sizes come first, then that it does its work, goes together and can be printed.

You write one ES module; the harness runs it, measures the part and shows it to you.
  export default async function (arm) {
    const { solid, look, photo, solve } = arm.sdk;
    ...
    await solve();
  }

${PAGES.making.text}

${LIGHT.split('\n').filter(l => /look\.studio/.test(l)).slice(0, 2).join('\n')}`;
const CHANGE = `Reply with edits, one ${FENCE}edit block for each place: the lines that change, copied exactly from the program, then a line =====, then what takes their place. Nothing else changes: no other improvements, no explanations.`, WHOLE = `Answer with the whole program in one ${FENCE}js block.`;

export async function parted(c: DescribedContext): Promise<{ stop: Stop; usage: Usage; error?: string }> {
  const s = c.session; s.described = true; s.goes = null; const total = noUsage(), started = Date.now(), minutes = (): number => (Date.now() - started) / 60000; let error: string | undefined;
  const over = (): Stop | null => (c.shouldStop() ? 'stopped' : total.turns >= c.budget.maxTurns ? 'turns' : minutes() >= c.budget.maxMinutes ? 'time' : total.input + total.output >= c.budget.maxTokens ? 'tokens' : null), ended = (stop: Stop): { stop: Stop; usage: Usage; error?: string } => ({ stop: error ? 'error' : over() ?? stop, usage: { ...total, minutes: minutes() }, error });
  const refs = s.references(), refPart: Part[] = !c.sees ? [] : (refs.length ? refs.slice(-4).map(f => readFileSync(f).toString('base64')) : c.pictures ?? []).map(picture); s.shape ??= 1.4; const shape = s.shape;
  const reply = async (kind: string, messages: Message[]): Promise<string | null> => { if (over()) return null; let t: Turn; try { t = await chatWithRetry(c.client, { system: SYSTEM, messages, writes: true, ...(c.maxOutput ? { maxTokens: c.maxOutput } : {}) }, { waits: c.retryWaits, log: c.log, shouldStop: c.shouldStop }); } catch (e) { error = String((e as Error)?.message ?? e); c.log({ event: kind, error: error.slice(0, 200) }); return null; } count(total, t); c.log({ event: 'turn', n: total.turns, about: kind, text: t.text, calls: [], stop: t.stop, usage: t.usage }); return t.stop === 'refusal' ? null : t.text; };
  const shots = async (): Promise<string[]> => { if (!c.sees) return []; const h = Math.round(Math.sqrt(330_000 / shape)), out: string[] = []; try { const p = await s.ensurePage(); for (const turn of [0, 180]) { const q = await p.call('round', turn, Math.round(h * shape), h); if (q) out.push(q.replace(/^data:image\/png;base64,/, '')); } } catch { /* what there is */ } return out; };
  interface Version { code: string; rev: number; /** What does not hold: a size, a hole, a fit, or a check of the scene. */ off: string[]; /** What it measures and what a printer would have against it. */ told: string[]; /** The forms of a part that is off, with where each reaches. */ made: string[] }
  const run = async (code: string): Promise<{ st: Version | null; said: string }> => {
    const r = await (c.around ?? (<T>(w: () => Promise<T>) => w()))(() => s.run(code, { seed: c.seed ?? 1 })), off = r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${plainly(g.message ?? '').slice(0, 900)}`); c.log({ event: 'tool', name: 'arm_run', isError: !r.facts, text: r.digest.slice(0, 6000), images: 0, revision: r.revision }); c.passed?.();
    if (r.facts) off.push(...unmet(r.notes)); if (r.facts && !/\bsolid\s*\(/.test(code)) off.push('nothing in it is a solid(): only what is made with it is measured and can be saved to be made');
    return r.facts ? { st: { code: s.program(r.revision), rev: r.revision, off, told: r.notes.filter(n => / mm/.test(n) && !/ is made of, in mm: /.test(n)).slice(0, 10), made: r.notes.filter(n => / is made of, in mm: /.test(n)).map(n => n.slice(0, 1200)) }, said: '' } : { st: null, said: off.join('\n') || r.digest.slice(0, 1200) };
  };
  /** Three sizes that were asked for together: some part has them, whatever the program says of itself. */
  const asked = [...`${c.brief}`.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:mm)?\s*(?:x|\u00d7|by)\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?\s*(?:x|\u00d7|by)\s*(\d+(?:[.,]\d+)?)/gi)].map(m => m.slice(1, 4).map(v => Number(v.replace(',', '.')))), theirs = new Set([...`${c.brief} ${c.change ?? ''}`.matchAll(/\d+(?:[.,]\d+)?/g)].map(m => Number(m[0].replace(',', '.'))));
  const unmet = (told: string[]): string[] => { if (changing || !asked.length) return []; const have = told.flatMap(l => { const m = /^([\w-]+): ([\d.]+) x ([\d.]+) x ([\d.]+) mm,/.exec(l); return m ? [{ id: m[1], s: m.slice(2, 5).map(Number) }] : []; }), sorted = (l: number[]): number[] => [...l].sort((a, b) => a - b); return asked.filter(a => !have.some(h => sorted(h.s).every((v, i) => Math.abs(v - sorted(a)[i]) < 0.15))).map(a => `they asked for ${a.join(' x ')} mm, and no part measures that (${have.map(h => `${h.id}: ${h.s.join(' x ')}`).join('; ')})`); };
  /** What is off, with whose number it is: a size that was asked for stays, and the part is brought to it. */
  const whose = (l: string): string => { const m = /size\([\w-]+: ([^)]*) mm\)/.exec(l); if (!m) return l; const own = m[1].split(' x ').map(Number).filter(v => Number.isFinite(v)), yes = own.filter(v => theirs.has(v)), no = own.filter(v => !theirs.has(v)); return `${l}${yes.length ? ` (${yes.join(' and ')} ${yes.length > 1 ? 'are their sizes: they stay' : 'is their size: it stays'}, change the forms in build)` : ''}${no.length ? ` (${no.join(' and ')} ${no.length > 1 ? 'are no sizes' : 'is no size'} of theirs: null there, or what follows from the rest)` : ''}`; };
  /** The program a reply holds: whole, or its edits put into the one it speaks of. */
  const nextOf = async (said: string, base: string): Promise<{ code: string | null; why: string }> => { const whole = programIn(said); if (whole) return { code: whole, why: '' }; const e = base ? applyEdits(base, said) : { done: 0, lost: [] as string[], code: '' }; if (!e.done) return { code: null, why: e.lost.length ? `These lines are not in the program as you copied them: ${e.lost.map(l => `"${l}"`).join(', ')}.` : 'There is no change and no program in that.' }; const bad = await syntaxAt(e.code); return bad ? { code: null, why: `With these edits it would not run: ${bad.slice(0, 240)}.` } : { code: e.code, why: '' }; };

  const rev0 = s.standing(), code0 = rev0 ? s.program(rev0) : '', changing = !!c.change && !!rev0; let talk: Message[], base = changing || c.stands ? code0 : '', now: Version | null = null;
  if (changing) talk = [{ role: 'user', parts: [text(`This part stands. It was asked for so: ${c.brief}\n\n${FENCE}js\n${code0}\n${FENCE}`), ...(refPart.length ? [text('Sent with the request:'), ...refPart] : []), text(`NOW THEY ASK: ${c.change}\n\nDo that, all of it, with the sizes that follow from it (and size and check, where what was asked for is another now), and touch nothing else. ${CHANGE}`)] }];
  else talk = [{ role: 'user', parts: [text(`THE REQUEST: ${c.brief}`), ...refPart, ...(modelsFreely(c.client.spec.model) || base ? [] : nearest(c.brief).map((w, i) => text(`${i ? 'And' : 'WORKED OUT BEFORE, run and measured, to start from where yours is built like it: take over how it is put together, with your sizes. '}${i ? ' ' : ''}${w.name.toUpperCase()}:\n${FENCE}js\n${w.code}\n${FENCE}`))), text(`${base ? `An unfinished version stands:\n${FENCE}js\n${base}\n${FENCE}\n\n` : ''}First, in at most 140 words: every size they give, one line each, and what of the part it is; then the sizes that follow from them, added up; then how it goes together and which side it is printed on. What they leave open you decide, as somebody would who has made many. Then ${WHOLE.replace('Answer with ', '')}`)] }];
  // Written, run and measured; what is off is told with by how much, and mended.
  for (let k = 0; k < 6 && !over(); k++) {
    const said = await reply(k ? 'mend' : changing ? 'change' : 'first', talk); if (said === null) break; talk.push({ role: 'assistant', text: said, calls: [] }); const n = await nextOf(said, base); if (!n.code) { talk.push({ role: 'user', parts: [text(`${n.why} ${base ? CHANGE : WHOLE}`)] }); continue; }
    const r = await run(n.code); base = n.code; if (r.st && (!now || r.st.off.length <= now.off.length)) now = r.st; else if (r.st && now) base = now.code; if (r.st && !r.st.off.length) break;
    talk.push({ role: 'user', parts: [text(r.st ? `It runs. Measured on the finished part, this does not hold:\n${r.st.off.map(f => `- ${whose(f)}`).join('\n')}${r.st.made.length ? `\n\nWhere its forms reach (+ added, - cut away):\n${r.st.made.join('\n')}` : ''}\n\nFind the form whose numbers are wrong and put them right; a check of your own that looks in the wrong place gets its at put right, or is left out. ${CHANGE}` : `It does not run.\n${r.said}\n\nPut that right. ${CHANGE}`)] });
  }
  if (!now) { if (rev0) await s.revert(rev0); return ended('gave-up'); }
  // Looked at once from both sides, and not at all after a small change that measures as it should: whoever asked for one wants it now.
  const looks = changing ? 0 : Math.max(1, Math.min(2, c.looks)); for (let k = 1; k <= looks && !over(); k++) {
    const png = await shots(); if (!png.length && !now.off.length && !now.told.length) break; c.log({ event: 'part', name: 'look', round: k, of: looks });
    const said = await reply('look', [talk[0], { role: 'assistant', text: `${FENCE}js\n${now.code}\n${FENCE}`, calls: [] }, { role: 'user', parts: [...(png.length ? [text('The part, from the front and from behind:'), ...png.map(picture)] : []), text(`Measured:\n${[...now.off.map(f => `OFF: ${f}`), ...now.told].map(l => `- ${l}`).join('\n')}\n\nThey asked for: ${c.brief}\nIs everything they asked for there, in the right place and the right way round? Would it do its work, go together, hold and print? Put right what would not. If nothing is wrong, answer with the one word DONE. ${CHANGE}`)] }]); if (said === null || /^\W*DONE\W*$/i.test(said.trim())) break;
    const n = await nextOf(said, now.code); if (!n.code) break; const r = await run(n.code), keep: boolean = !!r.st && r.st.off.length <= now.off.length; c.log({ event: 'review', revision: now.rev, against: r.st?.rev ?? null, kept: keep ? r.st!.rev : now.rev, wrong: [] }); if (!keep) { await s.revert(now.rev); break; } now = r.st!;
  }
  if (s.standing() !== now.rev) await s.revert(now.rev); c.log({ event: 'kept', revision: now.rev, tokens: total.input + total.output }); return ended('complete');
}
