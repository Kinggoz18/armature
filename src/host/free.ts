// The free way: for a model that models better by itself than from ready-made calls. Asked alone for five scenes, Sonnet 5.6 and Opus 5.6 had 7.6 and 7.8 of 10; led step by step
// through the describing calls, 6.4 and 6.5, with a third of the program. So nothing here tells it how to model. It writes its scene in three.js, and is given what it cannot have alone:
// the picture its program makes, what was measured in it, and an eye that has not seen the program. The calls of the kit are tools it may ask for, never the way it has to go.
import { readFileSync } from 'node:fs';
import { chatWithRetry, count, noUsage, type Stop, type Usage } from './driver.ts';
import type { Message, Part, Turn } from './models.ts';
import { applyEdits, byItself, plainly, programIn, type DescribedContext } from './described.ts';
import { speaksOf } from '../shared/remedy.ts';
import { syntaxAt } from './syntax.ts';
import { PAGES } from '../shared/describe.ts';

/** Which models go the free way when nobody says: those that were measured to be better alone, and what is newer or larger of the same makers.
 * A gateway may write a version with a dot where the maker writes a hyphen (claude-sonnet-5.6). */
export const modelsFreely = (model: string): boolean => /(?:opus|fable|mythos)-(?:[5-9]|\d\d)|sonnet-(?:5[-.][5-9]|[6-9]|\d\d)|gpt-(?:[6-9]|\d\d)(?![\w-]*(?:mini|nano))|gemini-(?:[4-9]|\d\d)[\w.-]*pro/i.test(model);

const text = (t: string): Part => ({ type: 'text', text: t }), picture = (png: string): Part => ({ type: 'image', png }), FENCE = '```';
const WHITE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC';
/** What a program of its own has to know, and nothing on how to model. */
const SYSTEM = `You are an experienced three.js developer who makes finished, realistic scenes and objects.

You write one ES module for three.js r187. It is run for you, and you are shown its picture.

import * as THREE from 'three';                       // addons: 'three/addons/...'
export default async function (arm) {
  arm.scene.add(...);                                 // units are metres, +Y is up; name the things of the request (object.name)
  const cam = new THREE.PerspectiveCamera(35, ASPECT, 0.05, 500); cam.position.set(...); cam.lookAt(...);
  arm.camera('hero', cam);                            // the picture is taken with this one
}

- The renderer is arm.renderer: set its tone mapping, exposure and shadow map type as you like. Do not make one, and write no render loop.
- What moves: arm.sdk.animate('name', t => { ... }, { duration, loop: 'repeat' }), everything worked out from t in seconds.
- Nothing can be loaded from the network: every form, texture (canvas, data, shader) and environment comes from the program.

How you model, light and compose it is up to you.`;
/** The same for a model that comes in over MCP and calls the tools itself. */
export const FREE_GUIDE = `${SYSTEM.split('\n').slice(2).join('\n').replace('It is run for you, and you are shown its picture.', 'arm_run runs it.').replace('ASPECT', '1.5')}

What the harness gives you that you do not have alone:
- arm_look: the picture your program makes, a part of it from close by, several views, or moments of what moves. Look before you say it is done, and ask first whether what was asked for really happens in it.
- arm_run and arm_check measure the scene: what floats, sinks, goes into something else, flickers, is hidden or moves so little that nobody sees it. That is told to you as "noted" and is yours to weigh; only a scene that does not run, shows nothing or fails a claim of its own is held back.
- arm_sense: distances, clearances and what each camera sees, in numbers. arm_state revert goes back to any earlier version; arm_run edits: [{ find, replace }] changes a few lines without sending all of them again.
- Calls of the kit, as tools and not as the way to go: arm.sdk.geo (solids cut and joined, rounded and bevelled forms, tubes, lathes, cloth), and calls that make land, trees, rooms, buildings, people, animals or vehicles from a few numbers. arm_docs topic describe names their pages.
- For a part with exact sizes, or one that is to be printed or milled: solid(id, spec), in millimetres, measured against what was asked for and saved as STL or 3MF. arm_docs topic making.`;
const TOOLS = `Some tools are there if you want them; none has to be used, and your own work is as welcome: arm.sdk.geo (solids cut and joined, rounded and bevelled forms, tubes, lathes, cloth), and calls that make land, trees, plants, rooms, buildings, people, animals or vehicles from a few numbers and words. To read how some are used, answer first with nothing but one line, PAGES: and any of ${Object.keys(PAGES).join(', ')}.`;
const CHANGE = `Reply with edits, one ${FENCE}edit block for each place: the lines that change, copied exactly from the program, then a line =====, then what takes their place. Give the whole program in one ${FENCE}js block instead where much of it changes.`;

/** A build, or a change to what stands, by a model that models freely. */
export async function freely(c: DescribedContext): Promise<{ stop: Stop; usage: Usage; error?: string }> {
  const s = c.session; s.described = false; s.free = true; s.goes = null; s.checkMs = 60_000; const total = noUsage(), started = Date.now(), minutes = (): number => (Date.now() - started) / 60000; let error: string | undefined;
  const over = (): Stop | null => (c.shouldStop() ? 'stopped' : total.turns >= c.budget.maxTurns ? 'turns' : minutes() >= c.budget.maxMinutes ? 'time' : total.input + total.output >= c.budget.maxTokens ? 'tokens' : null);
  const refs = s.references(), size = s.referenceSize(), shape = s.shape ?? (size ? size.width / size.height : 1.5); s.shape = shape;
  const refPart: Part[] = !c.sees ? [] : (refs.length ? refs.slice(-4).map(f => readFileSync(f).toString('base64')) : c.pictures ?? []).map(picture), system = SYSTEM.replace('ASPECT', shape.toFixed(3));
  const ended = (stop: Stop): { stop: Stop; usage: Usage; error?: string } => ({ stop: error ? 'error' : over() ?? stop, usage: { ...total, minutes: minutes() }, error });
  const reply = async (kind: string, messages: Message[], sys = system): Promise<string | null> => {
    if (over()) return null; let t: Turn; try { t = await chatWithRetry(c.client, { system: sys, messages, ...(kind === 'judge' ? {} : { writes: true }), ...(c.maxOutput ? { maxTokens: c.maxOutput } : {}) }, { waits: c.retryWaits, log: c.log, shouldStop: c.shouldStop }); } catch (e) { error = String((e as Error)?.message ?? e); c.log({ event: kind, error: error.slice(0, 200) }); return null; }
    count(total, t); c.log({ event: 'turn', n: total.turns, about: kind, text: t.text, calls: [], stop: t.stop, usage: t.usage }); return t.stop === 'refusal' ? null : t.text;
  };
  const shoot = async (pixels: number): Promise<string | null> => { try { const p = await s.ensurePage(), r = await p.call('referenceFrame', refs.length ? readFileSync(refs.at(-1)!).toString('base64') : WHITE, 60, Math.max(8, Math.round(60 / shape)), Math.round(Math.sqrt(pixels * shape))); return r.png.replace(/^data:image\/png;base64,/, ''); } catch { return null; } };
  /** Small pictures of its moments, where something is to move. */
  const moments = async (): Promise<{ at: number; png: string }[] | null> => { if (!c.moving || !c.sees) return null; const p = await s.ensurePage(), out: { at: number; png: string }[] = []; try { for (const at of await p.call('moments', 6, 9)) { await p.call('renderAt', at); const png = await shoot(130_000); if (png) out.push({ at, png }); } } catch { /* what there is */ } finally { await p.call('renderAt', 0).catch(() => null); } return out; };
  interface Version { code: string; rev: number; png: string | null; small: string | null; moments: { at: number; png: string }[] | null; failing: string[]; /** From behind, where it is one thing by itself. */ back: string | null; /** What is seen to move and what is hidden, measured. */ seen: string[]; /** What was measured and is not held against it. */ noted: string[] }
  const lone = !c.change && byItself(c.brief), behind = async (): Promise<string | null> => { if (!lone || !c.sees) return null; try { const h = Math.round(Math.sqrt(300_000 / shape)), q = await (await s.ensurePage()).call('round', 160, Math.round(h * shape), h); return q ? q.replace(/^data:image\/png;base64,/, '') : null; } catch { return null; } };
  const measured = async (): Promise<string[]> => { try { const p = await s.ensurePage(), q = (await p.call('pictured', shape)).lines.filter((l: string) => /NOT TO BE SEEN|NOT IN THE PICTURE|[3-9]\d% of it hidden|100% of it hidden/.test(l) && speaksOf(`${c.brief} ${c.change ?? ''}`, l.split(/[:(]/)[0])), m = c.moving ? await p.call('stirs', shape) : null; return [...q.slice(0, 4), ...(m ? [m.fault ?? m.line] : [])]; } catch { return []; } };
  const looked = async (code: string, rev: number, failing: string[], noted: string[] = []): Promise<Version> => ({ code, rev, png: c.sees ? await shoot(900_000) : null, small: c.sees ? await shoot(400_000) : null, moments: await moments(), failing, back: await behind(), seen: c.sees ? await measured() : [], noted });
  const run = async (code: string): Promise<{ st: Version | null; said: string }> => {
    const r = await (c.around ?? (<T>(w: () => Promise<T>) => w()))(() => s.run(code, { seed: c.seed ?? 1 })), failing = r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${plainly(g.message ?? '').slice(0, 320)}`), noted = r.gates.filter(g => g.noted !== undefined).map(g => `${g.gate}: ${plainly(g.noted!).slice(0, 320)}`);
    c.log({ event: 'tool', name: 'arm_run', isError: !r.facts && !r.gates.some(g => g.gate === 'runs' && g.ok), text: r.digest.slice(0, 6000), images: 0, revision: r.revision }); c.passed?.();
    // It ran, and only the measuring took too long, as with thousands of separate pieces: its picture says enough, and its writer is told once what was not done.
    if (!r.facts && r.gates.some(g => /measuring the scene timed out/.test(g.noted ?? g.message ?? ''))) return { st: await looked(code, r.revision, [], ['nothing could be measured in the time there is: too many separate meshes (many of one thing are better one InstancedMesh, which also runs far better), or finely made surfaces that touch one another']), said: '' };
    return r.facts ? { st: await looked(code, r.revision, failing, noted), said: '' } : { st: null, said: failing.join('\n') || r.digest.slice(0, 1200) };
  };
  /** The program a reply holds: whole, or its edits put into the one that stands. */
  const nextOf = async (said: string, base: string): Promise<{ code: string | null; why: string }> => { const whole = programIn(said); if (whole) return { code: whole, why: '' }; const e = applyEdits(base, said); if (!e.done) return { code: null, why: e.lost.length ? `These lines are not in the program as you copied them: ${e.lost.map(l => `"${l}"`).join(', ')}` : 'There is no change and no program in that.' }; const bad = await syntaxAt(e.code); return bad ? { code: null, why: `With these edits it would not run: ${bad.slice(0, 240)}` } : { code: e.code, why: e.lost.length ? `Not found, and left out: ${e.lost.map(l => `"${l}"`).join(', ')}` : '' }; };
  /** Asks until a program runs, at most four times. */
  const made = async (talk: Message[], base: string | null): Promise<Version | null> => {
    let last = base ?? '', read = 0;
    for (let k = 0; k < 5; k++) {
      const said = await reply(k ? 'mend' : base ? 'change' : 'first', talk); if (said === null) return null; talk.push({ role: 'assistant', text: said, calls: [] });
      const wants = !/```/.test(said) ? /PAGES?\s*:\s*([^\n]+)/i.exec(said)?.[1].split(/[,\s]+/).filter(n => PAGES[n]) ?? [] : [];
      if (wants.length && read++ < 1) { talk.push({ role: 'user', parts: [text(`${wants.slice(0, 4).map(n => PAGES[n].text).join('\n\n')}\n\nThe calls are members of arm.sdk. Use of them what serves you. ${base ? CHANGE : `Now the whole program, in one ${FENCE}js block.`}`)] }); k--; continue; }
      const n = await nextOf(said, last); if (!n.code) { talk.push({ role: 'user', parts: [text(`${n.why} ${last ? CHANGE : `Answer with the whole program in one ${FENCE}js block.`}`)] }); continue; }
      last = n.code; const r = await run(n.code); if (r.st) return r.st; talk.push({ role: 'user', parts: [text(`It does not run.\n${r.said}\n\nPut that right. ${CHANGE}`)] });
    }
    return null;
  };
  /** Which of two answers the request better, by an eye that has seen neither program: asked twice, the other way round the second time. The new one stays only if it wins both. */
  const better = async (was: Version, now: Version, asked: string): Promise<boolean> => {
    if (!was.small || !now.small) return now.failing.length <= was.failing.length; const vote = async (a: Version, b: Version): Promise<string> => { const strip = (v: Version): Part[] => (v.moments?.length ? [text('Moments of it:'), ...v.moments.filter((_, i) => i % 2 === 0).map(m => picture(m.png))] : []), said = await reply('judge', [{ role: 'user', parts: [text(`Somebody asked for this: ${asked}\n\nPicture A:`), picture(a.small!), ...strip(a), text('Picture B:'), picture(b.small!), ...strip(b), text('Which one answers it better, as a finished picture? Does what the request says happen in it, is everything named there, are form and proportion right, does it join and stand, how are detail, light and framing? One sentence on each, then a last line: BETTER: A, BETTER: B or BETTER: SAME.')] }], 'You are an art director, exact and hard to please. You judge only what you see.'); return /BETTER:\s*\**\s*(A|B|SAME)/i.exec(said ?? '')?.[1].toUpperCase() ?? 'SAME'; };
    const [x, y] = await Promise.all([vote(was, now), vote(now, was)]); return x === 'B' && y === 'A';
  };

  // ---------- a first version, or the change that was asked for
  const rev0 = s.standing(), code0 = rev0 ? s.program(rev0) : null, asked = c.change ? `${c.brief}\nThen they asked: ${c.change}` : c.brief; let now: Version | null, talk: Message[];
  if (c.change && rev0 && code0) {
    const was = await looked(code0, rev0, []);
    talk = [{ role: 'user', parts: [text(`This stands. It was asked for so: ${c.brief}\n\n${FENCE}js\n${code0}\n${FENCE}`), ...(was.png ? [text('Its picture:'), picture(was.png)] : []), ...(refPart.length ? [text('Sent with the request:'), ...refPart] : []), text(`NOW THEY ASK: ${c.change}${c.movement ?? ''}\n\nDo that, all of it, and touch nothing else: no other improvements, no explanations. ${CHANGE}`)] }];
    now = await made(talk, code0); if (!now) { await s.revert(rev0); return ended('gave-up'); }
  } else if (c.stands && rev0 && code0) { now = await looked(code0, rev0, s.record(rev0).gates.filter(g => !g.ok).map(g => `${g.gate}: ${plainly(g.message ?? '').slice(0, 320)}`), s.record(rev0).gates.filter(g => g.noted !== undefined).map(g => `${g.gate}: ${plainly(g.noted!).slice(0, 320)}`)); talk = [{ role: 'user', parts: [text(`This stands, not finished. It was asked for so: ${c.brief}\n\n${FENCE}js\n${code0}\n${FENCE}`)] }, { role: 'assistant', text: 'I know it now.', calls: [] }]; }
  else {
    talk = [{ role: 'user', parts: [text(`${c.brief}${c.movement ?? ''}${refPart.length ? '\n\nThe picture that came with it is below: match what it shows, seen from where it was taken.' : ''}`), ...refPart, text(`${lone ? 'They want this one thing by itself, with nothing round it. It is turned round and looked at from every side.\n\n' : ''}${c.moving ? 'It is to move, and the movement is looked at as closely as the picture.\n\n' : ''}${TOOLS}\n\nAnswer with the whole program in one ${FENCE}js block.`)] }];
    now = await made(talk, null); if (!now) return ended('gave-up');
  }

  // ---------- its own picture, and what was measured in it. What is measured is told as it is: what of it matters is for the model to say.
  const looks = c.change ? Math.min(1, c.looks) : c.looks;
  for (let k = 1; k <= looks && !over() && c.sees && now.png; k++) {
    c.log({ event: 'part', name: 'look', round: k, of: looks }); const still = c.moving && now.moments && !now.moments.length;
    const facts = [...now.failing.slice(0, 4), ...now.noted.slice(0, 8), ...(still ? ['nothing in it moves, and it is to move'] : now.seen)];
    const said = await reply('look', [...talk, { role: 'user', parts: [text('This is the picture it makes:'), picture(now.png), ...(now.back ? [text('And from behind:'), picture(now.back)] : []), ...(now.moments?.length ? [text(`Moments of it, at ${now.moments.map(m => `${m.at.toFixed(1)} s`).join(', ')}:`), ...now.moments.map(m => picture(m.png))] : []), text(`They asked for: ${asked}\n\n${facts.length ? `Measured in the scene (some of it may be meant so; then leave it):\n${facts.map(f => `- ${f}`).join('\n')}\n\n` : ''}Look at it as they will. Does what they asked for really happen in it? What would they object to first? Put that right, as far as it is worth it, and leave alone what is good. If nothing is worth changing, answer with the one word DONE. ${CHANGE}`)] }]);
    if (said === null || /^\W*DONE\W*$/i.test(said.trim())) break; const n = await nextOf(said, now.code); if (!n.code) { c.log({ event: 'review', revision: now.rev, against: null, kept: now.rev, wrong: [n.why] }); break; }
    const r = await run(n.code), keep: boolean = !!r.st && (await better(now, r.st, asked)); c.log({ event: 'review', revision: now.rev, against: r.st?.rev ?? null, kept: keep ? r.st!.rev : now.rev, wrong: [] });
    if (!keep) { await s.revert(now.rev); break; } now = r.st!; talk = [talk[0], { role: 'assistant', text: `${FENCE}js\n${now.code}\n${FENCE}`, calls: [] }];
  }
  // What makes it no scene (nothing in the frame, a name this three.js has not) is put right whatever the picture is like.
  for (let k = 0; k < 2 && now.failing.length && !over(); k++) {
    c.log({ event: 'part', name: 'checks', round: k + 1 }); const said = await reply('mend', [{ role: 'user', parts: [text(`This program makes a scene that was asked for so: ${asked}\n\n${FENCE}js\n${now.code}\n${FENCE}\n\nThis has to be put right, and nothing else changes:\n${now.failing.map(f => `- ${f}`).join('\n')}\n\n${CHANGE}`)] }]); if (said === null) break; const n = await nextOf(said, now.code); if (!n.code) continue; const r = await run(n.code); if (r.st && r.st.failing.length < now.failing.length) now = r.st; else await s.revert(now.rev);
  }
  if (s.standing() !== now.rev) await s.revert(now.rev);
  c.log({ event: 'kept', revision: now.rev, tokens: total.input + total.output }); return ended('complete');
}
