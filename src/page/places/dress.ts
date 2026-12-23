// What belongs round the walls of a room, for one of which only the middle was said: a kitchen has its dresser and its pans, a study its shelves and a
// map, and hardly any room has three bare walls and nothing on its floor. What the room is for is read from what stands in it. Only free stretches of
// wall are used, and only as many as make it look lived in; whoever wants it empty says bare: true.
import type { Plan } from './plan.ts';
import type { Say } from './words.ts';

export type Wall = 'back' | 'left' | 'right';
/** One piece to be put up: which call makes it, its name and its words. */
export interface Extra { call: 'shelf' | 'table' | 'hanging' | 'potted' | 'rug' | 'radiator'; name: string; spec: Say }
type Use = 'kitchen' | 'bath' | 'bed' | 'child' | 'study' | 'studio' | 'workshop' | 'living' | 'tables' | 'plain';
interface Set1 { floor: [Extra['call'], string, Say][]; wall: Say[]; rug: Say | null; plant: boolean; about: string[] }
const P = (shows: string, width: number, height: number, frame?: string): Say => ({ kind: 'picture', shows, width, height, ...(frame ? { frame } : {}) }), SETS: Record<Use, Set1> = {
  kitchen: { floor: [['shelf', 'dresser', { width: 1.3, height: 2, doors: 0.4, drawers: 2, holds: ['plates', 'bowls', 'cups', 'jars'] }], ['shelf', 'larder', { width: 1, height: 1.9, made: 'planks', holds: ['jars', 'bottles', 'baskets', 'pans'] }]], wall: [{ kind: 'pans', width: 1 }, { kind: 'clock', width: 0.34 }, { kind: 'plates', width: 0.9 }, P('fruit', 0.5, 0.4), { kind: 'herbs', width: 0.8 }], rug: null, plant: false, about: [] },
  bath: { floor: [['shelf', 'linen', { width: 0.6, height: 1.7, depth: 0.32, made: 'white', holds: ['baskets', 'jars', 'bottles'] }]], wall: [{ kind: 'mirror', width: 0.55, height: 0.75 }, P('sea', 0.5, 0.4), P('flowers', 0.36, 0.46)], rug: { width: 0.9, depth: 0.55, pattern: 'plain', color: '#d9d2c2' }, plant: true, about: [] },
  bed: { floor: [['shelf', 'chest', { width: 1, height: 0.95, depth: 0.45, drawers: 4, top: ['books', 'flowers', 'clock'] }], ['shelf', 'wardrobe', { width: 1.1, height: 2, depth: 0.55, doors: 1 }]], wall: [P('landscape', 0.75, 0.55), { kind: 'mirror', width: 0.5, height: 0.85 }, P('flowers', 0.4, 0.52), P('sea', 0.6, 0.44)], rug: { width: 1.8, depth: 1.2 }, plant: true, about: [] },
  child: { floor: [['shelf', 'toys', { width: 1.3, height: 1.15, holds: ['toys', 'books', 'boxes'] }]], wall: [{ kind: 'pictures', width: 1.2, height: 0.7 }, { kind: 'bunting', width: 2 }, P('hills', 0.5, 0.4)], rug: { shape: 'round', width: 1.6 }, plant: false, about: ['toys'] },
  study: { floor: [['shelf', 'books', { width: 1.2, height: 2.15, holds: ['books'] }], ['shelf', 'more-books', { width: 1, height: 2.15, holds: ['books', 'boxes', 'globes'] }]], wall: [P('map', 0.95, 0.68), P('landscape', 0.6, 0.45, 'gilt'), { kind: 'clock', width: 0.32 }, P('figure', 0.42, 0.55)], rug: { width: 2, depth: 1.4 }, plant: true, about: [] },
  studio: { floor: [['shelf', 'materials', { width: 1.2, height: 1.9, made: 'planks', holds: ['paints', 'jars', 'papers', 'books'] }], ['table', 'bench', { width: 1.3, depth: 0.65, made: 'planks', holds: ['paints', 'papers', 'jars'] }]], wall: [{ kind: 'pictures', width: 1.5, height: 1 }, P('figure', 0.6, 0.8, 'none'), P('sea', 0.8, 0.6, 'none'), P('abstract', 0.55, 0.7, 'none')], rug: null, plant: false, about: ['paints', 'papers'] },
  workshop: { floor: [['shelf', 'stores', { width: 1.2, height: 2, made: 'metal', holds: ['boxes', 'tools', 'jars'] }], ['table', 'workbench', { width: 1.6, depth: 0.65, height: 0.88, made: 'planks', holds: ['tools', 'papers'] }]], wall: [{ kind: 'tools', width: 1.6 }, { kind: 'clock', width: 0.36 }, { kind: 'board', width: 0.9 }, { kind: 'coats', width: 0.9 }], rug: null, plant: false, about: [] },
  living: { floor: [['shelf', 'books', { width: 1.1, height: 2.05, holds: ['books', 'vases', 'photos'] }], ['table', 'console', { width: 1.15, depth: 0.36, height: 0.8, drawers: 2, holds: ['flowers', 'photos', 'books'] }]], wall: [P('landscape', 0.95, 0.66, 'gilt'), { kind: 'mirror', width: 0.6, height: 0.85, frame: 'gilt' }, { kind: 'pictures', width: 1.5, height: 0.9 }, P('sea', 0.6, 0.45), { kind: 'clock', width: 0.34 }], rug: { width: 2.4, depth: 1.6 }, plant: true, about: [] },
  tables: { floor: [['shelf', 'bar', { width: 1.6, height: 2, holds: ['bottles', 'cups', 'jars', 'plates'] }], ['shelf', 'counter', { width: 1.6, counter: 'wood', height: 0.95, doors: 1, top: ['cups', 'jars', 'bread'] }]], wall: [{ kind: 'board', width: 1, text: 'MENU' }, { kind: 'pictures', width: 1.5, height: 0.9 }, { kind: 'clock', width: 0.4 }, { kind: 'mirror', width: 0.9, height: 0.65 }], rug: null, plant: true, about: [] },
  plain: { floor: [['shelf', 'shelves', { width: 1.1, height: 1.9, holds: ['books', 'boxes', 'vases', 'baskets'] }], ['table', 'side-table', { width: 1, depth: 0.38, height: 0.78, holds: ['flowers', 'books'] }]], wall: [P('landscape', 0.8, 0.58), { kind: 'clock', width: 0.34 }, P('sea', 0.55, 0.42), { kind: 'coats', width: 0.8 }], rug: { width: 1.9, depth: 1.3 }, plant: true, about: [] },
};

/** What a room is for, by what stands in it and what it is called. */
export function useOf(plan: Plan, called: string, made: string[]): Use {
  const f = plan.feet, n = `${called} ${made.join(' ')}`.toLowerCase().replace(/[-_]/g, ' '), of = (k: string) => f.filter(q => q.kind === k);
  return /\b(range|stove|cooker|oven|hob|kitchen|scullery|larder)\b/.test(n) && !of('bed').length && !of('easel').length && !/work ?bench|workshop/.test(n) ? 'kitchen' : of('basin').length || /\bbath ?room|wash ?room\b/.test(n) ? 'bath' : of('easel').length || /studio|\bpaint/.test(n) ? 'studio' : /\b(sink|counter)\b/.test(n) && of('seat').length < 7 ? 'kitchen' : of('bed').length ? (/nursery|child|kid|toy|cot\b|play/.test(n) || of('bed').some(q => q.hd < 0.85) ? 'child' : 'bed') : /nursery|play ?room/.test(n) ? 'child' : /work ?bench|workshop|lathe|\btools?\b|garage/.test(n) ? 'workshop' : /\bdesk|study|office|bureau/.test(n) ? 'study' : of('table').filter(q => q.y1 > 0.6 && Math.min(q.hw, q.hd) > 0.25).length > 1 ? 'tables' : of('seat').some(q => q.hw > 0.6) || /sofa|living|lounge|parlou?r|sitting/.test(n) ? 'living' : 'plain';
}

/**
 * What to put up in a room. `made` is what its walls are of; `floor` what it is laid with; `old`: it has a fire or a stove, and no radiator.
 * What stands on the floor is thought of first, then what hangs over it, so that a picture hangs where there is still wall.
 */
export function standing(plan: Plan, use: Use): Extra[] {
  const R = plan.room; if (!R) return []; const S = SETS[use], out: Extra[] = [], big = plan.feet.filter(f => /shelf|table|bed|basin|easel/.test(f.kind) || (f.kind === 'seat' && f.hw > 0.6)).length, shelves = plan.feet.filter(f => f.kind === 'shelf').length, most = Math.max(0, Math.min(S.floor.length, R.w * R.d < 9 ? 1 : 2, 6 - big - Math.max(0, shelves - 1)));
  for (const [call, name, spec] of S.floor) { if (out.length >= most) break; if (call === 'shelf' ? shelves > (use === 'study' ? 2 : 1) : plan.feet.some(f => f.kind === 'table' && f.hw * f.hd > 0.12)) continue; out.push({ call, name, spec }); } return out;
}
/** Where on a wall something so wide goes, for a piece that stands on the floor: the back wall first, then where one sees it from the front. */
export function wallFor(plan: Plan, w: number, d: number, h: number, turn: number): { wall: Wall; at: [number, number] } | null {
  const R = plan.room!, order: Wall[] = turn % 2 ? ['right', 'back', 'left'] : ['back', 'left', 'right']; for (const wall of order) { if (wall !== 'back' && h > R.low - 0.05) continue; const half = (wall === 'back' ? R.w : R.d) / 2, q = plan.stretch(wall, wall === 'back' ? (turn % 2 ? -0.5 : 0.55) * half : -0.25 * half, w + 0.12, d, h); if (q && q.w >= w + 0.1 && (wall === 'back' || q.s + w / 2 < R.d * 0.24)) return { wall, at: wall === 'back' ? [q.s, 0] : [0, q.s] }; } return null;
}
/** What hangs on what is left of the walls: one piece to a stretch, in its middle or over what stands there, none before a window. */
export function hung(plan: Plan, use: Use, there: string[]): Extra[] {
  const R = plan.room; if (!R) return []; const list = SETS[use].wall.filter(s => !there.includes(String(s.kind)) || s.kind === 'picture'), out: Extra[] = []; let n = 0; for (const wall of ['back', 'right', 'left'] as const) {
    if (wall !== 'back' && R.low < 2.05) continue; let here = 0; for (let [a, e] of plan.bare(wall, 1.12, 2).sort((p, q) => q[1] - q[0] - (p[1] - p[0]))) { if (here > 1 || n >= 5 || !list.length) break; if (wall === 'back' && R.low < R.h - 0.05) { const r = (R.w / 2) * Math.max(0, Math.min(1, (R.h - 2.1) / (R.h - R.low))); a = Math.max(a, -r); e = Math.min(e, r); } const free = e - a; if (free < 0.75) continue; const k = list.findIndex(s => Number(s.width) < free - 0.28); if (k < 0) continue; const s = list.splice(k, 1)[0], w = Number(s.width), mid = wall === 'back' ? (a + e) / 2 : Math.max(a + w / 2 + 0.12, Math.min(e - w / 2 - 0.12, Math.min((a + e) / 2, R.d * 0.06))); out.push({ call: 'hanging', name: `${String(s.kind)}-${++n}`, spec: { ...s, against: wall, at: wall === 'back' ? [mid, 0] : [0, mid] } }); here++; }
  } return out;
}
export const rugOf = (use: Use): Say | null => SETS[use].rug, plantIn = (use: Use): boolean => SETS[use].plant, aboutIn = (use: Use): string[] => SETS[use].about;
