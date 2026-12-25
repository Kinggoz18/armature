// How well a model sees where things are. Before one reads a movement it marks three pictures of people whose joints are known, drawn by Armature itself, and how far off it is decides. Measured, not looked
// up by name: Sonnet 5.6 and Opus 5.6 were off by one to two hundredths of the height, Sonnet 4.6 by four to eight and Haiku 4.5 by eight to thirteen, and what the last two mark is a body as bodies
// usually are, not the one in the picture. Asked once for a model, and kept.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chatWithRetry, count, noUsage, type Usage } from './driver.ts';
import type { ModelClient, Part } from './models.ts';
import { MARKING, twoAsk, twoOf } from '../shared/clip/asks.ts';
import { median } from '../shared/clip/sums.ts';
import type { TwoJoint } from '../shared/clip/movement.ts';

/** The most a model may be off in the middle, in hundredths of the height, for its marks to make a movement. */
export const KEEN = 3.4, SIZE: [number, number] = [560, 640], TALL = 560;
const J = ['shoulder-right', 'elbow-right', 'wrist-right', 'shoulder-left', 'elbow-left', 'wrist-left', 'hip-right', 'knee-right', 'ankle-right', 'hip-left', 'knee-left', 'ankle-left'] as const satisfies readonly TwoJoint[];
/** Where each of those joints is in each picture, from the left and from the top. */
export const KNOWN: number[][] = [
  [263, 161, 334, 216, 303, 290, 258, 167, 244, 257, 170, 231, 268, 324, 211, 443, 227, 574, 291, 322, 298, 456, 423, 466],
  [246, 141, 200, 139, 228, 65, 323, 150, 346, 241, 369, 318, 265, 309, 264, 442, 257, 575, 315, 313, 325, 445, 303, 575],
  [268, 157, 241, 247, 213, 270, 349, 158, 362, 241, 316, 206, 272, 314, 229, 416, 237, 527, 332, 320, 315, 448, 313, 575],
];
export const PICTURES = [1, 2, 3].map(n => path.join(import.meta.dirname, 'eye', `${n}.png`));
/** Where it is kept what was measured, by model. */
export class Eyes {
  private readonly file: string | null; private readonly kept: Record<string, number>;
  constructor(file: string | null) { this.file = file; let k: Record<string, number> = {}; try { if (file && existsSync(file)) k = JSON.parse(readFileSync(file, 'utf8')) as Record<string, number>; } catch { /* measured again */ } this.kept = Object.fromEntries(Object.entries(k ?? {}).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))); }
  get(model: string): number | undefined { return this.kept[model]; }
  set(model: string, off: number): void { this.kept[model] = Math.round(off * 10) / 10; if (this.file) try { writeFileSync(this.file, `${JSON.stringify(this.kept, null, 1)}\n`); } catch { /* measured again next time */ } }
}
/** How far off marks are in the middle, in hundredths of the height; infinite where hardly anything was marked. */
export function offOf(said: string): number {
  const got = twoOf(said, KNOWN.map((_, i) => ({ t: i, crop: { x: 0, y: 0, scale: 1 } }))), d: number[] = []; for (const g of got) J.forEach((j, k) => { const p = g.at[j]; if (p) d.push((100 * Math.hypot(p[0] - KNOWN[g.t][2 * k], -p[1] - KNOWN[g.t][2 * k + 1])) / TALL); }); return d.length < 24 ? Infinity : median(d);
}
export async function eyeOf(client: ModelClient, eyes: Eyes, o: { log?: (e: Record<string, unknown>) => void; waits?: number[]; shouldStop?: () => boolean } = {}): Promise<{ off: number; keen: boolean; most: number; usage: Usage | null }> {
  const model = client.spec.model, had = eyes.get(model); if (had !== undefined) return { off: had, keen: had <= KEEN, most: KEEN, usage: null };
  const usage = noUsage(), parts: Part[] = [...PICTURES.flatMap((f, i): Part[] => [{ type: 'text', text: `picture ${i + 1}:` }, { type: 'image', png: readFileSync(f).toString('base64') }]), { type: 'text', text: twoAsk(PICTURES.map(() => SIZE), 'the person') }], t = await chatWithRetry(client, { system: MARKING, messages: [{ role: 'user', parts }] }, { waits: o.waits, log: o.log, shouldStop: o.shouldStop }); count(usage, t);
  const off = offOf(t.text); o.log?.({ event: 'part', name: 'eye', text: `${model} is off by ${Number.isFinite(off) ? off.toFixed(1) : 'more than can be measured'} hundredths of the height when it points at joints that are known; ${KEEN} is the most that will do` }); if (Number.isFinite(off)) eyes.set(model, off); return { off, keen: off <= KEEN, most: KEEN, usage };
}
