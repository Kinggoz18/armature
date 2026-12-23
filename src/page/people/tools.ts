// Plain implements by their word, for whoever is said to work with a spoon or a brush that nobody made: the hands are not left empty. Each is described
// in the words of thing(), its handle at the foot and its head on top, as a program would do it.
type Told = { material: string; metal?: string; parts: Record<string, unknown>[] };
const shaft = (height: number, width = 0.026): Record<string, unknown> => ({ part: 'turned', id: 'shaft', width, height });
const TOOLS: Record<string, () => Told> = {
  spoon: () => ({ material: 'ash', parts: [{ part: 'cast', id: 'spoon', path: [[0, 0, 0], [0, 0.1, 0], [0, 0.215, 0], [0, 0.25, 0.002], [0, 0.285, 0.003], [0, 0.312, 0]], thick: [[0.013, 0.01], [0.011, 0.009], [0.012, 0.009], [0.036, 0.012], [0.046, 0.013], [0.024, 0.008]] }] }),
  brush: () => ({ material: 'ash', parts: [{ part: 'turned', width: 0.011, height: 0.2, profile: [[0.45, 0], [0.75, 0.3], [1, 0.8], [0.7, 1]] }, { part: 'turned', at: [0, 0.2, 0], width: 0.01, height: 0.03, material: 'brass' }, { part: 'turned', at: [0, 0.23, 0], width: 0.012, height: 0.034, profile: [[0.85, 0], [1, 0.4], [0.12, 1]], material: 'dark leather' }] }),
  pencil: () => ({ material: 'dark green enamel', parts: [{ part: 'turned', width: 0.008, height: 0.15, sides: 6 }, { part: 'turned', at: [0, 0.15, 0], width: 0.008, height: 0.02, profile: [[1, 0], [0.12, 1]], material: 'pine' }] }),
  chalk: () => ({ material: 'white cork', parts: [{ part: 'turned', width: 0.011, height: 0.075 }] }),
  knife: () => ({ material: 'steel', parts: [{ part: 'case', id: 'handle', size: [0.026, 0.11, 0.016], corner: 0.3, material: 'dark walnut' }, { part: 'case', id: 'blade', at: [0, 0.11, 0], size: [0.04, 0.18, 0.0025], outline: [[0.1, 0], [1, 0], [1, 0.72], [0.55, 1], [0.1, 0.94]] }] }),
  cup: () => ({ material: 'white porcelain', parts: [{ part: 'vessel', id: 'cup', width: 0.085, height: 0.08, profile: [[0.55, 0], [0.85, 0.3], [1, 1]], fill: { color: '#4a2817', level: 0.8 } }, { part: 'handle', style: 'ear', on: 'cup right', size: [0.03, 0.045] }] }),
  cloth: () => ({ material: 'cream cotton', parts: [{ part: 'case', size: [0.13, 0.022, 0.1], shape: 'soft' }] }),
  'rolling-pin': () => ({ material: 'beech', parts: [{ part: 'turned', width: 0.055, height: 0.42, profile: [[0.35, 0], [0.5, 0.06], [0.45, 0.16], [1, 0.18], [1, 0.82], [0.45, 0.84], [0.5, 0.94], [0.35, 1]] }] }),
  broom: () => ({ material: 'ash', parts: [{ ...shaft(1.25), at: [0, 0, 0] }, { part: 'case', id: 'head', at: [0, 1.25, 0], size: [0.32, 0.05, 0.065], material: 'beech' }, { part: 'tuft', on: 'head top', size: [0.3, 0.055], long: 0.09, count: 420, spread: 5, droop: 0 }] }),
  spade: () => ({ material: 'ash', parts: [{ ...shaft(0.72, 0.036) }, { part: 'case', id: 'grip', size: [0.13, 0.032, 0.032] }, { part: 'case', id: 'blade', at: [0, 0.68, 0], size: [0.18, 0.3, 0.01], outline: [[0, 0], [1, 0], [1, 0.75], [0.7, 0.95], [0, 1]], material: 'worn steel' }] }),
  rake: () => ({ material: 'ash', parts: [{ ...shaft(1.45) }, { part: 'case', id: 'head', at: [0, 1.44, 0], size: [0.38, 0.03, 0.02], material: 'dark iron' }, { part: 'case', on: 'head front', size: [0.008, 0.012, 0.07], row: 12, gap: 0.024, material: 'dark iron' }] }),
  hoe: () => ({ material: 'ash', parts: [{ ...shaft(1.35) }, { part: 'case', id: 'blade', at: [0, 1.33, 0.05], size: [0.16, 0.012, 0.12], material: 'worn steel' }] }),
};
const ALSO: [RegExp, string][] = [[/spoon|ladle|spatula/, 'spoon'], [/paint.?brush|\bbrush\b/, 'brush'], [/pencil|\bpen\b|crayon|quill/, 'pencil'], [/chalk/, 'chalk'], [/knife/, 'knife'], [/cloth|\brag\b|duster|sponge|towel/, 'cloth'], [/\bcup\b|\bmug\b|tea.?cup|\btea\b|coffee|cocoa/, 'cup'], [/rolling.?pin/, 'rolling-pin'], [/broom|besom/, 'broom'], [/spade|shovel/, 'spade'], [/\brake\b/, 'rake'], [/\bhoe\b/, 'hoe']];
/** The implement that a word or a few come to; null when it is none of these. */
export function implement(words: string): { word: string; spec: Told } | null { const w = words.toLowerCase().trim(); if (!w || w.split(/\s+/).length > 4) return null; const k = ALSO.find(([re]) => re.test(w))?.[1]; return k ? { word: k, spec: TOOLS[k]() } : null; }
