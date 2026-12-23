// The shape of the subject in a picture with a plain background. Pure: no environment imports.

/** What is not background in a picture with a plain one: the background is what can be reached from its edges without
 * crossing a step in colour, so a white horse on grey keeps its shaded side. Null when the edges are not plain. */
export function subjectMask(rgba: Uint8ClampedArray, w: number, h: number): Uint8Array | null {
  const back = new Uint8Array(w * h), stack: number[] = [], edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(x); for (let y = 0; y < h * 0.6; y++) edge.push(y * w, y * w + w - 1);
  const mean = [0, 1, 2].map(k => edge.reduce((s, i) => s + rgba[4 * i + k], 0) / edge.length), far = (i: number, c: number[]) => Math.max(...[0, 1, 2].map(k => Math.abs(rgba[4 * i + k] - c[k])));
  if (edge.filter(i => far(i, mean) > 16).length > edge.length * 0.04) return null;
  // As far from the background's colour as its own edges go, and a little more: more than that is the subject, however pale.
  const spread = edge.map(i => far(i, mean)).sort((a, b) => a - b)[Math.floor(edge.length * 0.95)], most = Math.max(7, spread * 1.5 + 3);
  for (const i of edge) if (far(i, mean) <= most && !back[i]) { back[i] = 1; stack.push(i); }
  while (stack.length) { const i = stack.pop()!, x = i % w, c = [rgba[4 * i], rgba[4 * i + 1], rgba[4 * i + 2]]; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !back[j] && far(j, c) <= 5 && far(j, mean) <= most) { back[j] = 1; stack.push(j); } }
  // What the subject closes in (the inside of a strap lying in a loop) is background too when it is exactly that colour.
  const seen = new Uint8Array(w * h);
  for (let i0 = 0; i0 < w * h; i0++) if (!back[i0] && !seen[i0] && far(i0, mean) <= 4) { const region = [i0]; seen[i0] = 1; for (let n = 0; n < region.length; n++) { const i = region[n], x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !back[j] && !seen[j] && far(j, mean) <= 4) { seen[j] = 1; region.push(j); } } if (region.length > 0.003 * w * h) for (const i of region) back[i] = 1; }
  const out = back.map(v => 1 - v); let area = 0, rim = 0, weak = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!out[i]) continue; area++; for (const j of [i - 1, i + 1, i - w, i + w]) if (!out[j]) { rim++; if (far(i, [rgba[4 * j], rgba[4 * j + 1], rgba[4 * j + 2]]) < 12) weak++; } }
  // A real outline is a step in colour nearly all the way round; where it is not, the background has run into a pale
  // subject, and no outline is better than a wrong one.
  return area > 0.01 * w * h && area < 0.9 * w * h && weak < rim * 0.35 ? out : null;
}
