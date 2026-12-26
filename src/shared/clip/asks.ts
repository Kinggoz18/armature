// What a model is asked when a movement is read from a clip, and what its answers say. First a look at the whole on one sheet: who moves, on how many legs, from when to when. Then, a few pictures at a
// time, where every joint is. Pointing at joints is all that is asked of it: that no bone changes its length, which foot stands and how it all goes together is worked out (two.ts, four.ts).
import { FOUR, TWO, type FourJoint, type TwoJoint } from './movement.ts';
import type { TwoMarks, P3 } from './two.ts';

export const LOOKING = `You look at pictures of a movement, for a program that puts it on a 3D model. Be exact and short.`;
export interface Whole { who: string; legs: 'two' | 'four' | 'other'; does: string; loops: boolean | null; from: number; to: number; seen: string; still: boolean | null; /** How tall, or how high at the shoulders, in metres, as far as it can be told. */ height: number | null; /** Where they are in each picture: left, top, right, bottom, in shares of it. */ boxes: Map<number, [number, number, number, number]> }
/** About one sheet of `n` numbered moments of the clip. */
export const wholeAsk = (n: number, times: readonly number[], who?: string): string => `The sheet shows ${n} moments of one clip, numbered in order, at ${times.map((t, i) => `${i + 1}: ${t.toFixed(2)} s`).join(', ')}.${who ? `\nMeant is this one: ${who}. Whatever else moves is left out.` : ''}

Write these lines and nothing else:
who: who or what moves, in a few words (${who ? 'the one that is meant' : 'the main one, if there are several'})
legs: two, four or other (a person is two, also on hands and knees; a dog on its hind legs is four; birds, fish, snakes and machines are other)
does: what it does, in a few words
again: yes if the same movement is done over and over (steps, strides, waves of a hand, a skipping rope), no if it is done once
from: the number of the picture in which the movement begins
to: the number of the last picture that belongs to it
seen from: the side of the body that the camera sees (its front, its back, its left side, its right side, or between two of them)
camera: still, or moves along
height: how tall it is, for an animal at the shoulders, in metres: your best guess, one number
then for each picture in which it is wholly or mostly to be seen, one line: its number, a colon, and the box it fills in that picture, all of it with hands, feet and tail, as left top right bottom in hundredths of that one picture's width and height (0 0 100 100 would be all of that picture, and not of the sheet), such as "3: 41 12 63 90".`;
/** `cols`: how many pictures the sheet had beside each other. */
export function wholeOf(text: string, n: number, cols = 1): Whole | null {
  const line = (k: string): string => new RegExp(`^\\W*${k}\\W*:\\s*(.+)$`, 'im').exec(text)?.[1].replace(/\*+/g, '').trim() ?? '', legs = line('legs').toLowerCase(), boxes = new Map<number, [number, number, number, number]>(), num = (s: string, d: number): number => { const v = Number(/\d+/.exec(s)?.[0]); return Number.isFinite(v) && v >= 1 && v <= n ? v : d; };
  for (const m of text.matchAll(/^\W*(?:picture\s*)?(\d+)\W*:\W*(\d+(?:\.\d+)?)[\s,%]+(\d+(?:\.\d+)?)[\s,%]+(\d+(?:\.\d+)?)[\s,%]+(\d+(?:\.\d+)?)/gim)) { const [k, a, b, c, d] = m.slice(1).map(Number); if (k >= 1 && k <= n && c > a && d > b && c <= 101 && d <= 101) boxes.set(k, [a / 100, b / 100, Math.min(1, c / 100), Math.min(1, d / 100)]); }
  // Some say where it is on the whole sheet, and not in each picture: then every box lies where its picture does.
  const rows = Math.ceil(n / cols), cell = (k: number): [number, number] => [((k - 1) % cols) / cols, Math.floor((k - 1) / cols) / rows], lies = [...boxes].filter(([k, b]) => { const [x, y] = cell(k); return b[0] >= x - 0.03 && b[2] <= x + 1 / cols + 0.03 && b[1] >= y - 0.03 && b[3] <= y + 1 / rows + 0.03; }).length;
  if (n > 3 && boxes.size >= 4 && lies === boxes.size && new Set([...boxes.keys()].map(k => cell(k).join())).size >= 4) for (const [k, b] of boxes) { const [x, y] = cell(k), at = (v: number, o: number, m: number): number => Math.max(0, Math.min(1, (v - o) * m)); boxes.set(k, [at(b[0], x, cols), at(b[1], y, rows), at(b[2], x, cols), at(b[3], y, rows)]); }
  if (!legs || !boxes.size) return null; const again = line('again').toLowerCase(), camera = line('camera').toLowerCase(), from = num(line('from'), 1), to = num(line('to'), n);
  return { who: line('who').slice(0, 80), legs: /two|2/.test(legs) ? 'two' : /four|4/.test(legs) ? 'four' : 'other', does: line('does').slice(0, 100), loops: /^y/.test(again) ? true : /^n/.test(again) ? false : null, from: Math.min(from, to), to: Math.max(from, to), seen: line('seen from').slice(0, 40), still: /still|fixed|static/.test(camera) ? true : /mov|along|pan|follow/.test(camera) ? false : null, height: ((v: number): number | null => (v > 0.03 && v < 8 ? v : null))(Number(/\d*\.?\d+/.exec(line('height').replace(',', '.'))?.[0])), boxes };
}

export const MARKING = `You mark the joints of a body in pictures, for a program that puts its movement on a model. Be exact: look for each joint where the bones meet, under skin, fur and clothes, not at the outline.`;
const HOW = (n: number, sizes: readonly [number, number][]): string => `The ${n > 1 ? `${n} pictures are moments of one movement, in order` : 'picture is a moment of a movement'}. ${sizes.every(s => s[0] === sizes[0][0] && s[1] === sizes[0][1]) ? `${n > 1 ? 'Each' : 'It'} is ${sizes[0][0]} wide and ${sizes[0][1]} high` : `They are ${sizes.map(s => `${s[0]} wide and ${s[1]} high`).join('; ')}`}; x goes right, y goes down.`;
const TWO_LINES: [string, TwoJoint[]][] = [['head', ['top', 'nose', 'neck']], ...(['right', 'left'] as const).map((s): [string, TwoJoint[]] => [`${s} arm`, [`shoulder-${s}`, `elbow-${s}`, `wrist-${s}`]]), ...(['right', 'left'] as const).map((s): [string, TwoJoint[]] => [`${s} leg`, [`hip-${s}`, `knee-${s}`, `ankle-${s}`, `toe-${s}`]])];
const FOUR_LINES: [string, FourJoint[]][] = [['back', ['nose', 'skull', 'withers', 'back', 'loin', 'croup']], ['tail', ['tail0', 'tail1', 'tail2', 'tail3']], ...(['near', 'far'] as const).map((s): [string, FourJoint[]] => [`${s} fore leg`, (['shoulder', 'elbow', 'wrist', 'paw', 'toe'] as const).map(j => `fore-${s}-${j}` as FourJoint)]), ...(['near', 'far'] as const).map((s): [string, FourJoint[]] => [`${s} hind leg`, (['hip', 'knee', 'heel', 'paw', 'toe'] as const).map(j => `hind-${s}-${j}` as FourJoint)])];
const word = (j: string): string => j.replace(/^(?:fore|hind)-(?:near|far)-/, '').replace(/-(?:right|left)$/, ''), form = (l: [string, string[]][], z: boolean): string => l.map(([g, js]) => `${g}: ${js.map(j => `${word(j)} x y${z ? ' z' : ''}`).join(', ')}`).join('\n');
export const twoAsk = (sizes: readonly [number, number][], who: string): string => `${HOW(sizes.length, sizes)} Marked is ${who || 'the person'}. For each picture write its number and five lines:

picture 1
${form(TWO_LINES, true)}

Right and left are the person's own: the right hand of somebody who looks at you is at the left of the picture. "top" is the top of the skull, "neck" is where the neck leaves the shoulders, "toe" the tip of the foot or shoe. z is how much nearer to the camera the joint is than the middle of the hips, in the same units as x and y, and below nothing where it is further away: work it out from how much a limb is foreshortened and what lies before what, for each picture anew. A joint that is hidden you mark where it must be, with a ? after its numbers.

Only these lines, nothing else.`;
export const fourAsk = (sizes: readonly [number, number][], who: string): string => `${HOW(sizes.length, sizes)} Marked is ${who || 'the animal'}, seen from the side. For each picture write its number and six lines:

picture 1
${form(FOUR_LINES, false)}

"skull" is where the head meets the neck, "withers" the top of the shoulders, "back" the line of the back halfway to the loin, "loin" the line of the back over the end of the ribs, "croup" the highest place of the hips, "tail0" the root of the tail, "tail3" its tip, "tail1" and "tail2" between them. "near" is the leg on the side of the camera. The wrist and the heel are the joints high above the foot: such an animal stands on its toes. "paw" is the joint where the foot begins, "toe" its tip. It may run, with legs stretched far out or folded under it: look where each one really is, and tell the legs apart by what lies before what and by the pictures before and after. A joint that is hidden you mark where it must be, with a ? after its numbers.

Only these lines, nothing else.`;

/** What was marked in each picture, by the number it has in the request, in the picture's own units with y downwards. */
function read<J extends string>(text: string, lines: [string, J[]][], n: number): Map<number, { at: Partial<Record<J, number[]>>; unsure: J[] }> {
  const out = new Map<number, { at: Partial<Record<J, number[]>>; unsure: J[] }>(); let k = n === 1 ? 1 : 0;
  for (const l of text.split('\n')) {
    const p = /^\W*picture\W*(\d+)/i.exec(l); if (p) { k = Number(p[1]); continue; } if (k < 1 || k > n) continue; const m = /^\W*([a-z][a-z ]*?)\W*:\s*(.+)$/i.exec(l); if (!m) continue; const got = lines.find(([g]) => g === m[1].toLowerCase().trim()); if (!got) continue;
    const e: { at: Partial<Record<J, number[]>>; unsure: J[] } = out.get(k) ?? { at: {}, unsure: [] }; out.set(k, e); for (const q of m[2].split(/[,;|]/)) { const j = /([a-z]+\d?)\W+(-?\d+(?:\.\d+)?)\??[\s/]+(-?\d+(?:\.\d+)?)\??(?:[\s/]+([+-]?\d+(?:\.\d+)?))?\s*(\?)?/i.exec(q.trim()), name = j && got[1].find(x => word(x) === j[1].toLowerCase()); if (!j || !name) continue; e.at[name] = [Number(j[2]), Number(j[3]), ...(j[4] !== undefined ? [Number(j[4])] : [])]; if (/\?/.test(q)) e.unsure.push(name); }
  }
  return out;
}
/** Where a crop of the clip's picture lies in it, and how much larger it was shown: marks are brought back into the clip's own picture. */
export interface Crop { x: number; y: number; scale: number }
export function twoOf(text: string, shown: { t: number; crop: Crop }[]): TwoMarks[] { const r = read(text, TWO_LINES, shown.length); return shown.flatMap(({ t, crop }, i): TwoMarks[] => { const e = r.get(i + 1); if (!e || Object.keys(e.at).length < 10) return []; const at: Partial<Record<TwoJoint, P3>> = {}; for (const j of TWO) { const v = e.at[j]; if (v) at[j] = [crop.x + v[0] / crop.scale, -(crop.y + v[1] / crop.scale), v.length > 2 ? v[2] / crop.scale : NaN]; } return [{ t, at, unsure: e.unsure }]; }); }
export interface FourMarks { t: number; /** To the right in the picture, and up. */ at: Partial<Record<FourJoint, [number, number]>>; unsure?: readonly FourJoint[] }
export function fourOf(text: string, shown: { t: number; crop: Crop }[]): FourMarks[] { const r = read(text, FOUR_LINES, shown.length); return shown.flatMap(({ t, crop }, i): FourMarks[] => { const e = r.get(i + 1); if (!e || Object.keys(e.at).length < 14) return []; const at: Partial<Record<FourJoint, [number, number]>> = {}; for (const j of FOUR) { const v = e.at[j]; if (v) at[j] = [crop.x + v[0] / crop.scale, -(crop.y + v[1] / crop.scale)]; } return [{ t, at, unsure: e.unsure }]; }); }
