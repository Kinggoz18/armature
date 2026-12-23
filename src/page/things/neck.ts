// What closes a vessel or pours from it is as wide as the vessel's neck. A bottle that was given a cap and no neck gets one of the cap's own width, and a
// shoulder that leads up to it; without that the cap floats over the middle of an open beaker.
import { mended } from '../mend.ts';
import type { Spec } from './job.ts';
import { clamp, mix, type V2 } from './mesh.ts';

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), few = (x: unknown): number[] => (Array.isArray(x) ? x : [x]).filter(num).map(Math.abs);
/** What goes on a neck or into it, by its name. */
const CLOSES = /(^|-)(cap|cork|stopper|pump|dropper|nozzle|spray|sprayer|atomi[sz]er|bung|plug|closure|collar|neck|pipette|teat|bottle-?top|screw-?top)(-|\d|$)/, BOTTLE = /(^|-)(bottle|flask|vial|phial|decanter|carafe|perfume|flacon|ampoule|canteen|gourd|cruet)/;
/** The outline of a vessel, with a neck as wide as what closes it where that is much narrower than its mouth. */
export function necked(where: string, all: { p: Spec; kind: string; id: string }[], hostOf: (p: Spec) => { host: string; face: string }): void {
  for (const v of all) {
    if (v.kind !== 'vessel' || ['bars', 'mesh', 'rings'].some(k => v.p[k] !== undefined) || v.p.lie !== undefined && v.p.solid === true) continue; const glass = /glass|crystal/.test(String((v.p.material as { material?: string } | undefined)?.material ?? v.p.material ?? '')); if (v.p.solid === true && !glass && !BOTTLE.test(v.id)) continue;
    const W = few(v.p.width ?? v.p.diameter ?? v.p.size)[0], H = few(v.p.height)[0] ?? few(v.p.size)[1]; if (!(W > 0) || !(H > 0)) continue;
    const top = all.filter(x => { const h = hostOf(x.p), A = few(x.p.at); return x !== v && h.host === v.id && ['top', 'inside', 'end', ''].includes(h.face) && !(num(x.p.around) && x.p.around > 1) && !(num(x.p.row) && x.p.row > 1) && A.every(a => a < 0.12) && (CLOSES.test(x.id) || (x.kind === 'lid' && ['cork', 'stopper', 'screw'].includes(String(x.p.style))) || (BOTTLE.test(v.id) && ['vessel', 'lid', 'knob', 'case'].includes(x.kind) && !/liquid|water|wine|oil|perfume|juice|foam|flower|stem|straw/.test(x.id))); });
    const wide = top.map(x => ({ x, w: few(x.p.width ?? x.p.diameter ?? x.p.size)[0] })).filter(q => q.w > 0 && q.w < 1.2 * W).sort((a, b) => b.w - a.w)[0]; if (!wide) continue;
    const said = (Array.isArray(v.p.profile) ? v.p.profile as unknown[] : []).filter((p): p is V2 => Array.isArray(p) && p.length > 1 && num(p[0]) && num(p[1])).map(p => [Math.abs(p[0]), p[1]] as V2), up = said.length > 1 && said[0][1] > said[said.length - 1][1] ? [...said].reverse() : said, R = Math.max(1e-9, ...up.map(p => p[0])), y0 = Math.min(0, ...up.map(p => p[1])), y1 = Math.max(1e-9, ...up.map(p => p[1])), line: V2[] = up.length > 1 ? up.map(p => [p[0] / R, (p[1] - y0) / (y1 - y0)]) : [[0.9, 0], [1, 0.05], [1, 1]], mouth = line[line.length - 1][0];
    if (wide.w > 0.66 * mouth * W) continue; const inIt = /cork|stopper|bung|plug|dropper|pipette/.test(`${wide.x.id} ${String(wide.x.p.style ?? '')}`), isNeck = /(^|-)(neck|collar)(-|$)/.test(wide.x.id), r = clamp((wide.w * (inIt ? 1.24 : isNeck ? 1 : 0.88)) / W, 0.05, 0.8);
    // One that narrows already narrows further; one that goes straight up is drawn in at its shoulder.
    const widest = line.reduce((a, p, i) => (p[0] > line[a][0] + 1e-6 ? i : a), 0), last = line.length - 1; if (mouth < 0.72 && widest < last - 1) { v.p.profile = line.map((p, i) => (i <= widest ? p : [mix(line[widest][0], r, clamp((line[widest][0] - p[0]) / Math.max(1e-6, line[widest][0] - mouth), 0, 1)), p[1]])); }
    else {
      const tall = H > 2.8 * W /* a wine bottle has a long neck */, neck = clamp((wide.w * (isNeck ? 0.12 : 0.85)) / H, tall && !isNeck ? 0.2 : 0.02, tall ? 0.26 : 0.2), rise = clamp((((1 - r) * W) / 2) * (tall ? 1.5 : 0.6) / H, 0.05, 0.3), ys = 1 - neck - rise, low = line.filter(p => p[1] < ys - 0.02), i = line.findIndex(p => p[1] >= ys - 0.02), a = line[Math.max(0, i - 1)], b = line[Math.max(0, i)], rs = i <= 0 ? line[0][0] : mix(a[0], b[0], clamp((ys - a[1]) / Math.max(1e-6, b[1] - a[1]), 0, 1)), at = (k: number, t: number): V2 => [mix(r, rs, k), ys + rise * t];
      v.p.profile = [...(low.length ? low : [[0.92, 0] as V2]), [rs, ys], at(0.95, 0.3), at(0.74, 0.62), at(0.36, 0.88), at(0.08, 0.99), at(0, 1.08), [r, 1 - Math.min(0.02, neck * 0.3)], [r * 1.07, 1 - Math.min(0.012, neck * 0.2)], [r * 1.07, 1]];
    }
    v.p.shoulder = true; mended(`${where} part "${v.id}": "${wide.x.id}" is ${+(wide.w * 100).toPrecision(2)} cm wide and its mouth ${+(mouth * W * 100).toPrecision(2)}; it has a neck of the width of what closes it, and a shoulder below that`);
  }
}
