// A movement out of a clip, from the file to the data: a look at the whole, the joints of the body at a few moments, and the arithmetic that makes one movement of them (shared/clip). It takes a model once,
// and one that can point at a joint: small ones cannot, however they are asked, and say where a body usually has its joints instead of where this one has them. So the eye of a model is measured before it is
// trusted. What comes out is data: any model can then put it on a body, the smallest too.
import type { Browser } from 'playwright';
import path from 'node:path';
import { chatWithRetry, count, noUsage, type Usage } from './driver.ts';
import { Clip, type Box, type Line, type Shown } from './clip.ts';
import type { ModelClient, Part } from './models.ts';
import { fourAsk, fourOf, LOOKING, MARKING, twoAsk, twoOf, wholeAsk, wholeOf, type FourMarks, type Whole } from '../shared/clip/asks.ts';
import { readTwo, type TwoMarks } from '../shared/clip/two.ts';
import { readFour } from '../shared/clip/four.ts';
import type { FourJoint, Movement, TwoJoint } from '../shared/clip/movement.ts';
import { HOUND, RUN, TROT, WALK } from '../page/life/seen.ts';
import { clamp } from '../shared/clip/sums.ts';
import { eyeOf, type Eyes } from './eye.ts';
import { toldOf } from '../shared/clip/told.ts';
export { asking, toldOf } from '../shared/clip/told.ts';

export interface ReadOptions {
  client: ModelClient; browser: Browser; /** A film, an animated picture, or a folder of pictures. */ file: string | string[]; fps?: number; from?: number; to?: number; /** Which body is meant, where there are several. */ who?: string; name?: string; /** How many moments are marked: more cost more and find more. */ moments?: number;
  /** Where it is kept how well a model sees; without it nothing is asked. */ eyes?: Eyes | null; log?: (e: Record<string, unknown>) => void; shouldStop?: () => boolean; waits?: number[]; /** How many requests go out at once, and how many pictures go in one. */ at?: number; each?: number;
}
export interface ReadResult { movement: Movement; whole: Whole; /** Moments of the clip with the bones that were read laid over them. */ strip: string; /** What somebody should know who uses it. */ told: string[]; usage: Usage; seconds: number }
const text = (t: string): Part => ({ type: 'text', text: t }), picture = (png: string): Part => ({ type: 'image', png });
export const slug = (s: string): string => s.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'clip';
const TWO_BONES: [TwoJoint[], string][] = [[['top', 'neck'], '#ffd34d'], [['neck', 'hip-right'], '#ffd34d'], [['neck', 'hip-left'], '#ffd34d'], [['hip-right', 'hip-left'], '#ffd34d'], [['shoulder-right', 'neck', 'shoulder-left'], '#ffd34d'], [['shoulder-left', 'elbow-left', 'wrist-left'], '#8fb4ff'], [['hip-left', 'knee-left', 'ankle-left', 'toe-left'], '#8fb4ff'], [['shoulder-right', 'elbow-right', 'wrist-right'], '#ff7a66'], [['hip-right', 'knee-right', 'ankle-right', 'toe-right'], '#ff7a66']];
const FOUR_BONES: [FourJoint[], string][] = [[['fore-far-shoulder', 'fore-far-elbow', 'fore-far-wrist', 'fore-far-paw', 'fore-far-toe'], '#8fb4ff'], [['hind-far-hip', 'hind-far-knee', 'hind-far-heel', 'hind-far-paw', 'hind-far-toe'], '#8fb4ff'], [['nose', 'skull', 'withers', 'back', 'loin', 'croup', 'tail0', 'tail1', 'tail2', 'tail3'], '#ffd34d'], [['fore-near-shoulder', 'fore-near-elbow', 'fore-near-wrist', 'fore-near-paw', 'fore-near-toe'], '#ff7a66'], [['hind-near-hip', 'hind-near-knee', 'hind-near-heel', 'hind-near-paw', 'hind-near-toe'], '#ff7a66']];
/** The bones of a moment as lines, in the clip's own picture. */
export const linesOf = (at: Partial<Record<string, readonly number[]>>, body: 'two' | 'four'): Line[] => (body === 'two' ? TWO_BONES : FOUR_BONES).map(([js, colour]) => ({ colour, points: js.map(j => { const p = at[j]; return p && Number.isFinite(p[0]) ? [p[0], -p[1]] as [number, number] : null; }) }));

/** Between the pictures in which the body was found, the box around it goes on evenly; larger than it was said, since nobody says to the hair where a tail ends. */
function boxes(whole: Whole, times: number[], width: number, height: number): (t: number) => Box {
  const l = [...whole.boxes].sort((a, b) => a[0] - b[0]).map(([k, b]) => ({ t: times[k - 1], b })); return t => {
    let a = l[0], c = l[l.length - 1]; for (const q of l) { if (q.t <= t) a = q; if (q.t >= t) { c = q; break; } } const f = c.t > a.t ? clamp((t - a.t) / (c.t - a.t), 0, 1) : 0, [x0, y0, x1, y1] = a.b.map((v, i) => v + (c.b[i] - v) * f); const w = (x1 - x0) * width, h = (y1 - y0) * height, m = 0.16 * Math.max(w, h) + 6; return [Math.max(0, x0 * width - m), Math.max(0, y0 * height - m), Math.min(width, x1 * width + m), Math.min(height, y1 * height + m)];
  };
}
/** Moments of what is done once: closer together where more happens. */
function spread(from: number, to: number, n: number, stirs: number[]): number[] {
  const mean = stirs.reduce((a, v) => a + v, 0) / stirs.length || 1, sum = [0]; for (const s of stirs) sum.push(sum[sum.length - 1] + 0.55 * mean + 0.45 * Math.min(3 * mean, s)); const all = sum[sum.length - 1], step = (to - from) / stirs.length; return Array.from({ length: n }, (_, i) => { const want = (all * i) / (n - 1); let k = 0; while (k < stirs.length - 1 && sum[k + 1] < want) k++; return from + (k + clamp((want - sum[k]) / (sum[k + 1] - sum[k] || 1), 0, 1)) * step; });
}

export async function readMovement(o: ReadOptions): Promise<ReadResult> {
  const log = o.log ?? (() => undefined), usage = noUsage(), began = Date.now(), told: string[] = [], stopped = (): void => { if (o.shouldStop?.()) throw new Error('stopped'); };
  const ask = async (system: string, parts: Part[], about: string, from?: number): Promise<string> => { stopped(); const t = await chatWithRetry(o.client, { system, messages: [{ role: 'user', parts }] }, { waits: o.waits, log, shouldStop: o.shouldStop }); count(usage, t); log({ event: 'turn', n: usage.turns, about, ...(from === undefined ? {} : { from }), text: t.text, calls: [], stop: t.stop, usage: t.usage }); return t.text; };
  const clip = await Clip.open(o.browser, o.file, { fps: o.fps });
  try {
    const { width, height, seconds } = clip.info, start = clamp(o.from ?? 0, 0, seconds), end = clamp(o.to ?? seconds, start, seconds), first = Array.isArray(o.file) ? o.file[0] : o.file; if (end - start < 0.15) throw new Error(`from ${start} s to ${end} s there is no movement to see: the clip is ${seconds.toFixed(1)} s long`);
    if (o.eyes !== null && o.eyes) { const eye = await eyeOf(o.client, o.eyes, { log, waits: o.waits, shouldStop: o.shouldStop }); if (eye.usage) { usage.turns += eye.usage.turns; usage.input += eye.usage.input; usage.output += eye.usage.output; usage.cacheRead += eye.usage.cacheRead; usage.cacheWrite += eye.usage.cacheWrite; } if (!eye.keen) throw new Error(`${o.client.spec.model} cannot point at joints closely enough to read a movement: on pictures whose joints are known it was off by ${Number.isFinite(eye.off) ? `${eye.off.toFixed(0)} hundredths of the height, and ${eye.most} is the most that works` : 'more than could be measured'}. Read the clip with a model that sees better (of Anthropic's Sonnet 5.6, Opus 5.6 or newer); once read, every model can use the movement`); }
    // ----- the whole of it on one sheet
    log({ event: 'part', name: 'clip', text: `${path.basename(first)}: ${seconds.toFixed(1)} s, ${width} x ${height}` }); const n0 = Math.max(6, Math.min(16, Math.round((end - start) * 12))), sheet = await clip.sheet(Array.from({ length: n0 }, (_, i) => start + ((end - start) * i) / (n0 - 1))); let whole: Whole | null = null;
    for (let k = 0; k < 2 && !whole; k++) whole = wholeOf(await ask(LOOKING, [picture(sheet.png), text(wholeAsk(sheet.times.length, sheet.times, o.who))], 'clip'), sheet.times.length, sheet.cols); if (!whole) throw new Error('the model did not say who moves in the clip');
    if (whole.legs === 'other') throw new Error(`what moves there is ${whole.who || 'on neither two legs nor four'}: so far a movement can be read of people and of animals on four legs`); if (whole.boxes.size < 3) throw new Error(`${whole.who || 'whoever moves'} is to be seen in fewer than three of ${sheet.times.length} moments of the clip`);
    const boxAt = boxes(whole, sheet.times, width, height), seen = [...whole.boxes.keys()].sort((a, b) => a - b), gap = (end - start) / (n0 - 1), t0 = Math.max(start, sheet.times[Math.max(whole.from, seen[0]) - 1] - 0.5 * gap), t1 = Math.min(end, sheet.times[Math.min(whole.to, seen[seen.length - 1]) - 1] + 0.5 * gap), four = whole.legs === 'four'; if (four && whole.loops === false) throw new Error(`${whole.who} does that once (${whole.does}): of animals on four legs only what repeats itself can be read so far, a walk, a trot, a run`);
    // ----- which moments are marked
    const want = clamp(Math.round(o.moments ?? 24), 9, 60); let times: number[], about: number | null = null; if (whole.loops || four) {
      // Two or three rounds are enough, and all of them would leave too few pictures of each.
      const round = about = await clip.round(t0, t1, boxAt), long = Math.min(t1 - t0, round ? clamp(4.2 * round, 0.6, 14) : four ? 1.8 : 3.2), mid = (t0 + t1) / 2; times = Array.from({ length: want }, (_, i) => mid - long / 2 + (long * (i + (i && i < want - 1 ? 0.36 * Math.sin(i * 2.4) : 0))) / (want - 1)); /* not quite evenly: else a round and a third would look like a round */ log({ event: 'part', name: 'round', text: round ? `about ${round.toFixed(2)} s a round` : 'no round to be told from the pictures' });
    } else { const n = Math.min(160, Math.max(20, Math.round((t1 - t0) * 24))), at = Array.from({ length: n + 1 }, (_, i) => t0 + ((t1 - t0) * i) / n), all = at.map(boxAt), u: Box = [Math.min(...all.map(b => b[0])), Math.min(...all.map(b => b[1])), Math.max(...all.map(b => b[2])), Math.max(...all.map(b => b[3]))]; times = spread(t0, t1, want, await clip.stir(at, u)); }
    // Where there are few pictures each is marked once, and none twice.
    const { fps: rate } = clip.info; if (rate) { const a = Math.ceil(t0 * rate - 1e-6), n = Math.floor(t1 * rate + 1e-6) - a + 1; if (n <= want) times = Array.from({ length: n }, (_, i) => (a + i) / rate); }
    // ----- the joints, a few pictures at a time
    const shown = (await clip.crops(times.map(t => ({ t, box: boxAt(t) })))).filter((s, i, a) => !i || s.t > a[i - 1].t + 1e-6), sets: Shown[][] = [], each = clamp(Math.round(o.each ?? 3), 1, 6); for (let i = 0; i < shown.length; i += each) sets.push(shown.slice(i, i + each)); const marks: (TwoMarks | FourMarks)[] = []; let done = 0;
    const one = async (set: Shown[]): Promise<void> => { for (let k = 0; k < 2; k++) { const said = await ask(MARKING, [...set.flatMap((s, i) => [text(`picture ${i + 1}:`), picture(s.png)]), text((four ? fourAsk : twoAsk)(set.map(s => s.size), whole!.who))], 'joints', shown.indexOf(set[0])), got = four ? fourOf(said, set) : twoOf(said, set); if (got.length >= set.length || k) { marks.push(...got); break; } } done += set.length; log({ event: 'part', name: 'joints', round: done, of: shown.length }); };
    const queue = [...sets]; await Promise.all(Array.from({ length: Math.min(o.at ?? 4, queue.length) }, async () => { for (let s = queue.shift(); s; s = queue.shift()) await one(s); })); if (shown.length < 6) throw new Error(`a movement takes six pictures at least, and there are ${shown.length} of it`); if (marks.length < Math.max(6, 0.6 * shown.length)) throw new Error(`the joints could be marked in only ${marks.length} of ${shown.length} moments: ${o.client.spec.model} could not find them, or the body is not wholly to be seen`);
    const drift = await clip.drift(shown.map(s => ({ t: s.t, box: boxAt(s.t) }))), still = drift.every(d => d.sure && Math.abs(d.x) < 0.012 && Math.abs(d.y) < 0.012), name = slug(o.name ?? path.basename(first)), what = `${whole.who}${whole.does ? `, ${whole.does}` : ''}`.slice(0, 140), by = o.client.spec.model;
    // ----- one movement out of all of them
    const read = four ? readFour(marks as FourMarks[], { name, what, by, still, ...(about ? { about } : {}), ...(whole.height ? { height: whole.height } : {}), known: { hound: HOUND, run: RUN, trot: TROT, walk: WALK } }) : readTwo(marks as TwoMarks[], { name, what, by, still, ...(about ? { about } : {}), ...(whole.loops === null ? {} : { loops: whole.loops }), ...(whole.height ? { height: whole.height } : {}) }), m = read.movement;
    const lost = read.out.length / Math.max(1, marks.reduce((a, q) => a + Object.keys(q.at).length, 0)); if (m.read.off > 7 || lost > 0.3) throw new Error(`the joints ${by} marked do not make one movement (they lie ${m.read.off} hundredths of the height off, and ${Math.round(100 * lost)}% go with no others): the body may be too small, too dark or half hidden in the clip, or the model cannot point closely enough`);
    if (m.read.slowed) told.push(m.read.slowed > 1 ? `the clip shows it about ${m.read.slowed.toFixed(1)} times slower than life; the movement goes as fast as in life` : 'the clip is quicker than life; the movement goes as fast as in life'); if (read.one) told.push(`no two rounds in the clip were alike: the movement is the one from ${read.one[0].toFixed(1)} s to ${read.one[1].toFixed(1)} s`); if (whole.loops && !m.loops) told.push('it was said to repeat itself, and no round could be found: it is done once and begins again'); if (lost > 0.12 || m.read.off > 4.5) told.push('some joints were hard to see: look at the strip before you trust it');
    const keep = read.found.filter((_, i, a) => a.length <= 12 || Math.round((i * 11) / (a.length - 1)) !== Math.round(((i - 1) * 11) / (a.length - 1))), strip = await clip.laid(keep.map(f => ({ t: f.t, box: boxAt(f.t), lines: linesOf(f.at as Partial<Record<string, readonly number[]>>, m.body) })), { cols: 6 });
    log({ event: 'part', name: 'movement', text: toldOf(m) }); return { movement: m, whole, strip, told, usage, seconds: (Date.now() - began) / 1000 };
  } finally { await clip.close(); }
}
