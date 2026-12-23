// Where people put things, for a piece of furniture nobody said a place for: the table in the middle of the room with its chairs drawn up, the
// dresser where the wall is free, the sink under the window, the range at a wall with its pipe, a lamp over the table, a rug under it. It only
// adds the words that were left out; the plan (plan.ts) then finds the free place, as for one that was said.
import type { Foot, Plan } from './plan.ts';
import type { Say } from './words.ts';

const PLACE = ['at', 'position', 'against', 'wall', 'along', 'on', 'around', 'from', 'y', 'in'] as const;
/** Whether nothing was said of where it goes. */
export const unsaid = (s: Say): boolean => PLACE.every(k => s[k] === undefined);
const num = (x: unknown, d: number): number => (typeof x === 'number' && Number.isFinite(x) ? x : d), has = (x: unknown): boolean => x !== undefined && x !== false && x !== 'none' && x !== null, deg = (r: number): number => (r * 180) / Math.PI;
type Wall = 'back' | 'left' | 'right';

/** The words for its place, added to what was said of it. `name` tells a desk from a table, a range from a dresser. */
export function habit(plan: Plan, kind: string, name: string, spec: Say): Say {
  const R = plan.room; if (!R || !unsaid(spec)) return spec; const n = `${name} ${String(spec.kind ?? '')} ${String(spec.made ?? '')}`.toLowerCase().replace(/[-_]/g, ' '), of = (k: string): Foot[] => plan.feet.filter(f => f.kind === k), sofa = of('seat').find(f => f.hw > 0.58), dining = of('table').filter(f => f.y1 > 0.58 && Math.min(f.hw, f.hd) > 0.32).at(-1), beds = of('bed');
  /** The nearest free stretch of a wall so wide; the first of the walls that has one. */
  const along = (walls: Wall[], w: number, d: number, h: number, want: number): Say | null => { for (const wall of walls) { const half = (wall === 'back' ? R.w : R.d) / 2, q = plan.stretch(wall, want * half, w + 0.06, d, h); if (q && q.w >= w + 0.02) return { against: wall, at: wall === 'back' ? [q.s, 0] : [0, q.s] }; } return null; };
  /** A window whose sill is higher than so much, on one of the walls: what one works at stands under it. */
  const window1 = (low: number): Say | null => { for (const wall of ['left', 'right', 'back'] as const) { const q = R.taken[wall].find(e => e.what === 'window' && e.y0 > low - 0.12); if (q) { const mid = (q.a + q.b) / 2; return { against: wall, at: wall === 'back' ? [mid, 0] : [0, wall === 'left' ? -mid : mid] }; } } return null; };
  const beside = (f: Foot, w: number, d: number, side: number): Say => { const c = Math.cos(f.yaw), s = Math.sin(f.yaw), u = side * (f.hw + w / 2 + 0.06), v = -f.hd + d / 2 + 0.02; return { at: [f.x + u * c + v * s, f.z - u * s + v * c], facing: deg(f.yaw) }; }, before = (f: Foot, gap: number): Say => { const v = f.hd + gap; return { at: [f.x + v * Math.sin(f.yaw), f.z + v * Math.cos(f.yaw)], facing: deg(f.yaw) }; };
  const cooks = has(spec.oven) || has(spec.hob) || has(spec.range) || has(spec.stove) || /range|stove|cooker|\baga\b/.test(n), wet = has(spec.sink) || /\bsink\b/.test(n), kitchen = of('shelf').find(f => /range|stove|cooker|oven|hob|counter|sink|kitchen/i.test(f.name)), hearth = R.places.hearth;
  let put: Say | null = null;
  if (kind === 'shelf') {
    const w = num(spec.width, cooks ? 1.15 : has(spec.counter) ? 1.6 : 1), d = num(spec.depth, has(spec.counter) || cooks || wet ? 0.62 : has(spec.doors) ? 0.45 : 0.32), h = num(spec.height, has(spec.counter) || wet ? 0.92 : cooks ? 2.3 : 2);
    // What water runs into goes under the window, fire and iron to a wall of their own; the rest where a wall is free, not all at one end.
    if (wet) put = window1(num(spec.height, 0.9)); const many = of('shelf').length; put ??= along(cooks ? ['back', 'right', 'left'] : has(spec.counter) && kitchen ? ['back', 'left', 'right'] : ['back', 'right', 'left'], w, d, h, cooks ? (many ? -0.4 : 0) : many % 2 ? -0.55 : 0.5) ?? along(['right', 'left', 'back'], w, d, h, -0.3);
  } else if (kind === 'table') {
    const w = num(spec.width, 1.4), d = num(spec.depth, Math.min(0.85, w * 0.6)), low = num(spec.height, 0.75) < 0.56 || /coffee|low table|cocktail|tea table/.test(n), small = w < 0.62 || /side|bedside|night|occasional|lamp/.test(n), desk = /desk|writing|bureau|dressing|vanity|work ?bench|console|side ?board/.test(n);
    if (low && sofa) put = before(sofa, 0.42 + d / 2); else if (small && (beds[0] || sofa)) { const f = beds[0] ?? sofa!, used = of('table').filter(t => t.hw < 0.36).length; put = beside(f, w, d, used % 2 ? 1 : -1); } else if (desk || of('easel').length) put = (desk ? window1(num(spec.height, 0.75)) : null) ?? along(desk ? ['left', 'right', 'back'] : ['right', 'back', 'left'], w, d, 0.8, -0.2);
    // A long table runs away from the viewer in a room that does; else it lies across.
    else if (!beds.length) { const deep = w > 1.9 && R.d > R.w * 1.3, busy = !!sofa; put = { at: [busy ? -R.w * 0.2 : 0, busy ? -R.d * 0.12 : deep ? 0 : R.d * 0.02], ...(spec.facing === undefined && spec.yaw === undefined && spec.rotation === undefined && deep ? { facing: 90 } : {}) }; }
  } else if (kind === 'seat') {
    // A stool, or whatever is drawn up to an easel, stands before it, a little to one side.
    const stand = of('easel')[0]; if (stand && num(spec.width, 0.5) < 0.9 && !of('seat').some(q => Math.hypot(q.x - stand.x, q.z - stand.z) < 1.3)) { const c = Math.cos(stand.yaw), S = Math.sin(stand.yaw), u = 0.5, v = stand.hd + 0.34; return { ...spec, at: [stand.x + u * c + v * S, stand.z - u * S + v * c], facing: deg(stand.yaw) + 200 }; }
    const w = num(spec.width, has(spec.arms) || /sofa|couch|settee/.test(n) ? (/sofa|couch|settee/.test(n) ? 1.9 : 0.8) : 0.45), stuffed = w > 0.62 || /arm ?chair|easy|club|wing|reading chair|leather|velvet/.test(n), desk = of('table').find(t => /desk|writing|bureau|dressing|vanity/i.test(t.name) && !of('seat').some(q => Math.hypot(q.x - t.x, q.z - t.z) < 0.9));
    if (w > 1.15) put = hearth ? { ...(along(['right', 'left'], w, 0.92, 0.85, -0.12) ?? { against: 'right' }) } : along(['back', 'right', 'left'], w, 0.92, 0.85, 0) ?? { against: 'back' };
    else if (stuffed) { const x = hearth ? hearth[0] - 1.25 : -R.w * 0.28, z = hearth ? hearth[2] + 0.35 : -R.d * 0.22, turn = hearth ? (Math.atan2(hearth[0] - x + 0.6, 1.5) * 180) / Math.PI : 28; put = { at: [x, z], facing: Math.max(18, Math.min(50, turn)) }; if (of('seat').some(q => Math.hypot(q.x - x, q.z - z) < 0.8)) put = { at: [hearth ? hearth[0] + 1.25 : R.w * 0.28, z], facing: -36 }; }
    else if (desk) { const v = desk.hd + 0.12; put = { at: [desk.x + v * Math.sin(desk.yaw), desk.z + v * Math.cos(desk.yaw)], facing: deg(desk.yaw) + 180 }; } else if (dining) return { ...spec, around: dining.name, count: spec.count ?? 1 };
  } else if (kind === 'bed') put = along(['back', 'left', 'right'], num(spec.width, 1.5), num(spec.length, 2), 1.1, -0.2) ?? { against: 'back' };
  else if (kind === 'basin') { const w = num(spec.width, /bath|tub/.test(n) ? 1.7 : has(spec.seat) || /toilet|\bwc\b|\bloo\b/.test(n) ? 0.46 : 0.6), big = w > 1.15; put = along(big ? ['right', 'left', 'back'] : ['back', 'left', 'right'], w, big ? 0.8 : 0.6, big ? 0.6 : 0.9, big ? -0.1 : of('basin').length % 2 ? 0.1 : -0.5); }
  else if (kind === 'rug') { const f = of('table').find(t => t.y1 < 0.56) ?? dining ?? sofa; if (f) put = f === sofa ? before(f, 0.7) : { at: [f.x, f.z], ...(spec.facing === undefined ? { facing: deg(f.yaw) } : {}) }; }
  else if (kind === 'lamp') {
    if (/hang|pendant|ceiling|chandelier/.test(n)) { const f = dining ?? of('table').at(-1); if (f) put = { at: [f.x, f.z] }; } else if (/floor|standing|standard/.test(n)) { const f = sofa ?? of('seat').find(q => q.hw > 0.33) ?? beds[0]; put = f ? beside(f, 0.4, 0.4, f.x > 0 ? -1 : 1) : { at: [-R.w / 2 + 0.4, -R.d / 2 + 0.4] }; }
    else if (/table|desk|bedside|reading|candle/.test(n) || spec.kind === undefined) { const t = [...plan.tops].filter(([k, q]) => !q.bed && k !== 'sill'), by = t.find(([k]) => /desk|bedside|side|night|console|dressing/i.test(k)) ?? t.at(-1); if (by) put = { on: by[0] }; }
  } else if (kind === 'hanging') { if (/\bpans?\b|\bpots\b|utensil|ladle/.test(n) && kitchen) { const wall: Wall = Math.abs(kitchen.z + R.d / 2) < 0.8 ? 'back' : kitchen.x < 0 ? 'left' : 'right', c = wall === 'back' ? kitchen.x : kitchen.z, half = (wall === 'back' ? R.w : R.d) / 2, side = c > 0 ? -1 : 1; put = { against: wall, along: Math.max(-0.95, Math.min(0.95, (c + side * (kitchen.hw + 0.55)) / half)) }; } else if (/mirror/.test(n)) { const f = of('basin').find(q => q.hw < 0.5) ?? of('table').find(t => /dressing|vanity|console/i.test(t.name)); if (f) { const wall: Wall = Math.abs(f.z + R.d / 2) < 0.6 ? 'back' : f.x < 0 ? 'left' : 'right'; put = { against: wall, at: wall === 'back' ? [f.x, 0] : [0, f.z] }; } else if (R.mantel) put = { on: 'mantel' }; } }
  else if (kind === 'easel') put = { at: [-R.w * 0.14, -R.d * 0.06], ...(spec.facing === undefined ? { facing: 24 } : {}) };
  else if (kind === 'potted') { const h = num(spec.height, 0.9); if (h < 0.5 && R.sills.length) put = { on: 'sill' }; else if (h < 0.5 && dining) put = { on: dining.name }; else { const right = !of('shelf').some(f => f.x > R.w * 0.25 && f.z < -R.d * 0.2); put = { at: [(right ? 1 : -1) * (R.w / 2 - 0.42), -R.d / 2 + 0.45] }; } }
  return put ? { ...spec, ...put } : spec;
}

/** How large a table may be: as deep as two can reach across, and with room to walk round it. One that is longer from front to back is turned, so that its long side is its width. `less` is by how much each side came in, along its width and its depth. */
export function tableSize(spec: Say, room: { w: number; d: number } | null): { spec: Say; said: string | null; less: [number, number] } {
  const w = num(spec.width, NaN), d = num(spec.depth, NaN), round = /round|circ|oval/.test(String(spec.shape ?? '')), none = { spec, said: null, less: [0, 0] as [number, number] }; if (!Number.isFinite(w) || !Number.isFinite(d) || round) return none; const long = Math.max(w, d), wide = Math.min(w, d), turned = d > w * 1.02, yaw = spec.facing ?? spec.yaw ?? spec.rotation, turns = turned && long > 1.2 && (yaw === undefined || typeof yaw === 'number'), most = room ? Math.max(1.2, (turned ? room.d : room.w) - 1.6) : 8, W = Math.min(long, most, 8), D = wide > 1.45 ? 1.05 : wide, same = W === long && D === wide; if (same && !turns) return none;
  const { yaw: _y, rotation: _r, ...rest } = spec; void _y; void _r; return { spec: turns ? { ...rest, width: W, depth: D, facing: num(yaw, 0) + 90 } : { ...spec, width: turned ? D : W, depth: turned ? W : D }, less: turns || !turned ? [(long - W) / 2, (wide - D) / 2] : [(wide - D) / 2, (long - W) / 2], said: same ? null : `${w} by ${d} m is no table: ${D < wide ? 'nobody reaches across it' : 'nobody gets round it'}; it is ${(turned ? D : W).toFixed(1)} by ${(turned ? W : D).toFixed(1)}` };
}
