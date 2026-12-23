// What a building is called says what it has. "mill", by a stream, has a wheel; a barn has big doors and a roof with a hay loft under it; a chapel has
// pointed windows. Only what nothing was said of is filled in, with the same words anybody could have written, and it is told which: whoever
// wants a barn of glass says so, and has one.
import type { Say } from './words.ts';

const has = (x: unknown): boolean => x !== undefined && x !== null, obj = (x: unknown, k: string): Say => (x && typeof x === 'object' && !Array.isArray(x) ? x as Say : has(x) && x !== true ? { [k]: x } : {}), num = (x: unknown, d: number): number => (typeof x === 'number' && Number.isFinite(x) ? x : d);
export type Side = 'front' | 'right' | 'back' | 'left';
/** A habit: which names have it, and what they have. A value inside a member (the pitch of a roof) is filled in beside what was said of that member. */
type Habit = [RegExp, (g: Say, water: Side | null) => Say];
const title = (n: string): string => n.replace(/\b(the|a|an|little|old|corner|village|street)\b/gi, ' ').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 18);
const HABITS: Habit[] = [
  [/\bwind ?mill\b/, g => ({ sails: true, ...(has(g.plan) || has(g.depth) ? {} : { plan: 'round', width: num(g.width, 6.5), taper: 0.3, storeys: num(g.storeys, 3) }), roof: { kind: 'dome', made: 'shingles' } })],
  [/\bwater ?mill\b/, (_g, water) => ({ wheel: { side: water ?? 'right' } })],
  [/\b(saw|grist|flour|corn|paper|fulling)? ?mill\b/, (g, water): Say => (water ? { wheel: { side: water } } : g.plan === 'round' || has(g.taper) ? { sails: true } : {})],
  [/\b(church|minster|abbey|priory|kirk)\b/, g => ({ storeys: 1, height: 5.4, depth: num(g.width, 8) * 1.8, walls: 'stone', windows: { shape: 'pointed', kind: 'leaded', across: 0, sides: 4, size: [1.1, 2.9] }, roof: { kind: 'gable', pitch: 50, gables: 'front' }, door: 'none', ...(has((obj(g.roof, 'kind')).finial) || has(g.wings) ? {} : { towers: [{ at: 'front', width: Math.max(3.4, num(g.width, 8) * 0.55), storeys: 4, height: 3.6, clock: true, door: { made: 'boards', shape: 'pointed' }, roof: { kind: 'spire', finial: 'cross' } }] }) })],
  [/\b(chapel|oratory)\b/, g => ({ width: num(g.width, 5.6), storeys: 1, height: 3.8, depth: num(g.width, 5.6) * 1.6, windows: { shape: 'pointed', kind: 'leaded', across: 0, sides: 3, size: [0.8, 1.9] }, roof: { kind: 'gable', pitch: 50, gables: 'front', finial: 'cross' }, door: { made: 'boards', shape: 'pointed' } })],
  [/\bbarn\b/, g => ({ width: num(g.width, 11), storeys: 1, height: 4.2, depth: num(g.width, 11) * 1.4, walls: { made: 'battens', color: '#8f3a2c' }, trim: 'white', windows: { across: 2, sides: 4, gable: 'loft' }, roof: { kind: 'gambrel', gables: 'front' }, door: { made: 'barn', width: 3.4, height: 3.4 } })],
  [/\b(greenhouse|glass ?house|conservatory|hot ?house|orangery|palm ?house)\b/, g => ({ width: num(g.width, 6), storeys: 1, height: 2.6, depth: num(g.width, 6) * 2, walls: { made: 'glass', color: 'white' }, trim: 'white', roof: { kind: 'gable', made: 'glass', pitch: 35, gables: 'front' }, door: 'glass', foot: { height: 0.6, made: 'brick' } })],
  [/\b(station|railway station|depot)\b/, g => ({ width: num(g.width, 17), depth: num(g.depth, 8), storeys: 1, height: 4, walls: 'brick', windows: { across: 6, shape: 'round' }, clock: true, awning: ['#5a3a2c', '#ece6d6'], chimneys: 2 })],
  [/\b(log cabin|cabin)\b/, () => ({ storeys: 1, walls: 'logs', roof: { made: 'shingles', pitch: 38 }, door: { made: 'boards', porch: 'veranda' } })],
  [/\b(shed|hut|shack|outhouse|boat ?house)\b/, g => ({ width: num(g.width, 4), depth: num(g.depth, 3.2), storeys: 1, height: 2.3, walls: 'boards', windows: { across: 1, sides: 1 }, door: 'boards', chimneys: 0 })],
  [/\b(castle|fortress|fort|citadel|stronghold)\b/, g => ({ width: num(g.width, 14), depth: num(g.depth, 13), storeys: 3, height: 3.8, walls: 'stone', roof: 'battlements', door: { made: 'portcullis', width: 2.4, height: 3.4, shape: 'round' }, towers: ['front-left', 'front-right', 'back-left', 'back-right'].map(at => ({ at, plan: 'round', width: num(g.width, 14) * 0.36, storeys: num(g.storeys, 3) + 1, windows: 'slit' })) })],
  [/\bkeep\b/, () => ({ storeys: 4, height: 3.6, walls: 'stone', roof: 'battlements', windows: { shape: 'round' } })],
  [/\b(factory|foundry|brewery|distillery|works)\b/, g => ({ width: num(g.width, 22), depth: num(g.depth, 14), storeys: 2, height: 4.4, walls: 'brick', windows: { across: 7, sides: 4, kind: 'steel', size: [1.9, 2.4] }, towers: [{ at: 'back-right', plan: 'round', width: 2.4, storeys: 6, height: 3.6, taper: 0.35, walls: 'brick', windows: 'none', door: 'none', roof: 'none' }] })],
  [/\b(observatory|planetarium)\b/, () => ({ plan: 'round', storeys: 1, height: 4.5, roof: { kind: 'dome', made: 'metal' } })],
  [/\b(bandstand|gazebo|rotunda)\b/, g => ({ plan: 'eight', width: num(g.width, 7), storeys: 1, height: 3.2, walls: 'open', foot: { height: 0.8 }, roof: { kind: 'cone', made: 'metal' } })],
  [/\bsilo\b/, () => ({ plan: 'round', width: 4.4, storeys: 3, height: 3.6, walls: 'concrete', windows: 'none', door: 'none', roof: { kind: 'dome', made: 'metal' } })],
  [/\bwater ?tower\b/, () => ({ plan: 'round', width: 5, storeys: 1, height: 4, walls: 'boards', windows: 'none', door: 'none', roof: 'cone', legs: { height: 8, made: 'steel' } })],
  [/\bpagoda\b/, () => ({ width: 9, depth: 9, storeys: 5, height: 3, walls: 'framed', roof: { kind: 'pagoda', made: 'tiles' } })],
  [/\b(town ?hall|city ?hall|school|courthouse)\b/, () => ({ clock: true, windows: { across: 5 } })],
  [/\b(warehouse|hangar)\b/, () => ({ storeys: 1, height: 6, walls: 'metal', windows: { kind: 'steel', across: 0, sides: 4, size: [1.8, 1.4], sill: 3.4, gable: 'none' }, roof: { kind: 'gable', made: 'metal', pitch: 14, gables: 'front' }, door: { made: 'metal', width: 4, height: 4 }, chimneys: 0 })],
];
const SHOP = /\b(shop|store|caf[eé]|bakery|bookshop|bookstore|florist|grocers?|butchers?|barbers?|pharmacy|tea ?room|restaurant|bistro|deli|pizzeria|boutique)\b/;

/** What a name goes on with that makes it the name of something else: the gate of a castle is no castle, and Mill Lane has no wheel. */
const OTHER = /^\s*(s )?(tower|gate|gatehouse|wall|walls|porch|wing|annexe?|turret|belfry|steeple|spire|shed|hut|cottage|cottages|stall|office|lodge|kiosk|shelter|platform|street|lane|road|row|square|terrace|quay|yard|bridge|end|view|side|hill|green|keeper|owner|worker|neighbou?r)\b/, called = (re: RegExp, name: string): string | null => { const m = re.exec(name); return m && !OTHER.test(name.slice(m.index + m[0].length)) ? m[0] : null; };
/** The description of a building, with what its name says it has. `gave` names the members that were filled in. */
export function namesake(id: string, given: Say, water: Side | null): { spec: Say; gave: string[]; by: string } {
  const name = id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_\d]+/g, ' ').toLowerCase().trim(), gave: string[] = [], none = { spec: given, gave, by: '' }; if (!name || given.ruin !== undefined && /castle|fort|keep/.test(name) && has(given.towers)) return none;
  /* The last word says what it is: a barn's silo is a silo. */ const ends = (re: RegExp): number => { const m = re.exec(name); return m && called(re, name) !== null ? m.index + m[0].length : -1; }, hit = HABITS.filter(([re]) => ends(re) >= 0).sort((p, q) => ends(q[0]) - ends(p[0]))[0], habit = hit ? hit[1](given, water) : {}, by = hit ? called(hit[0], name)!.trim() : ''; if (!hit && called(SHOP, name) !== null && !has(given.shop) && !has(given.shopfront) && !has(given.storefront)) return { spec: { ...given, shop: { sign: title(name) } }, gave: ['shop'], by: SHOP.exec(name)![0] }; if (!hit) return none;
  const out: Say = { ...given }, SHUT = (k: string): boolean => given[k] === false || given[k] === 'none' || given[k] === 0; for (const [k, v] of Object.entries(habit)) {
    if (SHUT(k)) continue; if (!has(given[k])) { out[k] = v; gave.push(k); continue; }
    // A member something was said of keeps every word of it, and has the rest from its kind, unless it is another sort of thing altogether.
    if (v && typeof v === 'object' && !Array.isArray(v) && !['shop', 'towers', 'wheel'].includes(k)) { const said = obj(given[k], k === 'windows' ? 'shape' : k === 'roof' ? 'kind' : 'made'), add = Object.entries(v as Say).filter(([q]) => !has(said[q]) && !(k === 'roof' && has(said.kind) && ['pitch', 'gables'].includes(q) && said.kind !== (v as Say).kind)); if (add.length && typeof given[k] === 'object') { out[k] = { ...Object.fromEntries(add), ...said }; } }
  }
  // Its measures are not told of: they are guesses as any other default is.
  return { spec: out, gave: gave.filter(k => !['width', 'depth', 'height', 'storeys', 'taper', 'plan', 'chimneys', 'trim'].includes(k)), by };
}
