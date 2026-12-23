// What the words and numbers of a described place are taken for, asked of the readers themselves: no page is opened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plantKind } from '../src/page/nature/plants.ts';
import { kindOf } from '../src/page/nature/grove.ts';
import { flowerKind } from '../src/page/nature/flower.ts';
import { rockKind } from '../src/page/nature/rocks.ts';
import { Ground, type Eye } from '../src/page/nature/ground.ts';
import { coverOf, coverWord, seasoned, shoreOf } from '../src/page/nature/covers.ts';
import { fallingOf } from '../src/page/nature/falling.ts';
import { Heap, renamed } from '../src/page/nature/tools.ts';
import { onMend } from '../src/page/mend.ts';
import { bookOfNature } from './support/nature-book.ts';
import { drift, plate } from '../src/page/nature/floes.ts';
import { Taken } from '../src/page/nature/things.ts';
import type { Stage } from '../src/page/nature/place.ts';

/** What was put right while something ran. */
function told(run: () => void): string[] { const said: string[] = []; onMend(t => { said.push(t); }); try { run(); } finally { onMend(null); } return said; }

test('every line of the book on nature says only what the kit knows, with nothing to put right', () => {
  const bare = (o: any) => { const { in: _in, ...rest } = o ?? {}; void _in; return rest; }, none = () => undefined, all = bookOfNature(), said: string[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  const kit: Record<string, unknown> = { look: { outdoor: none }, smoke: none, lamp: none, thing: none, fence: none, trees: (id: string, s: object) => kindOf(id, bare(s), 1), plants: (id: string, s: object) => plantKind(id, bare(s), 1), flower: (id: string, s: object) => flowerKind(id, bare(s), 1), rocks: (id: string, s: object) => rockKind(id, s, 1, [[0.5, 0.5, 0.5], [0.4, 0.4, 0.4]]), land: (s: any) => { new Ground({ relief: s.relief, water: s.water, path: s.path, clear: s.clear, far: s.far }, 1); for (const c of [s.cover].flat()) coverOf('land cover', c, 'grass'); fallingOf(s.falling); } }; // eslint-disable-line @typescript-eslint/no-explicit-any
  for (const { name, code } of all) { said.push(...told(() => { new Function(...Object.keys(kit), code)(...Object.values(kit)); }).map(t => `${name}: ${t}`)); assert.ok(code.length < 520, `${name}: ${code.length} characters`); }
  assert.ok(all.length > 40, `${all.length} lines are read`); assert.deepEqual(said, []); assert.equal(new Set(all.map(r => r.name)).size, all.length);
});

test('a plant called by its name has a height and a flower it can have, and keeps what was said where that is right or meant as a tale', () => {
  let k = plantKind('heather', { form: 'heath', height: [1.2, 1.6] }, 1); assert.ok(k.tall[1] <= 0.6, `heather: ${k.tall}`);
  const said = told(() => { k = plantKind('reeds', { form: 'reed', height: 7 }, 1); }); assert.ok(k.tall[1] <= 3.2); assert.ok(said.some(t => /reeds grows 0.8 to 3.2 m high, and 7 was given/.test(t)), said.join());
  assert.deepEqual(told(() => { assert.deepEqual(plantKind('heather', { form: 'heath', height: 0.4 }, 1).tall, [0.4, 0.4]); assert.equal(plantKind('giant-mushroom', { form: 'mushroom', height: 3 }, 1).tall[1], 3); assert.equal(kindOf('oak', { height: 21 }, 1).tall[1], 21); }), []);
  assert.ok(kindOf('apple-tree', { height: 20 }, 1).tall[1] <= 9); const f = flowerKind('daisy', { form: 'rays', size: 0.4, height: 0.3 }, 1); assert.ok(f.look.size <= 0.07, `a daisy ${f.look.size} m wide`);
});

test('a flower that is only named has the head it has', () => {
  for (const [id, form, head] of [['lavender', 'flower', 'spike'], ['tulips', 'flower', 'cup'], ['rose-bush', 'bush', 'double'], ['rhododendron', 'bush', 'ball'], ['cow-parsley', 'flower', 'umbel'], ['bluebells', 'flower', 'bell'], ['flowers', 'flower', 'daisy']] as const) assert.equal(plantKind(id, { form, flower: '#a06' }, 1).head, head, id);
  assert.equal(plantKind('tulips', { form: 'flower', head: 'daisy' }, 1).head, 'daisy', 'what was said is kept');
});

test('members called by another name are taken for what they mean, where the member itself was not given', () => {
  assert.deepEqual(renamed('trees', { leafColor: '#123456', spacing: 4 } as object), { color: '#123456', each: 4 }); assert.deepEqual(renamed('land', { ground: 'sand', cover: 'grass' } as object), { cover: 'grass' }); assert.deepEqual(renamed('plants', { flowerColor: '#fff', height: 1 } as object), { height: 1, flower: '#fff' });
});

test('the season changes what grows on the ground, unless its colour was said', () => {
  const grass = coverOf('land cover', 'grass', 'grass'), spring = seasoned(grass, 'spring'), autumn = seasoned(grass, 'autumn'), own = coverOf('land cover', { kind: 'grass', color: '#335522' }, 'grass'); assert.ok(spring.tints[0][1] > grass.tints[0][1], 'fresher'); assert.ok(autumn.tints[0][0] / autumn.tints[0][1] > grass.tints[0][0] / grass.tints[0][1], 'browner'); assert.ok(spring.flowers.length > 0); assert.equal(seasoned(own, 'autumn'), own); assert.equal(seasoned(coverOf('land cover', 'sand', 'grass'), 'winter').kind, 'sand');
});

test('trees stand in rows, a wood on the horizon is meant by trees far off, and asphalt is a path that was laid', () => {
  assert.equal(kindOf('orchard', { rows: 5, each: 4 }, 1).place.rows, 5); const g = new Ground({ far: 'forest' as never, path: { kind: 'asphalt', kerb: true } as never }, 1); assert.equal(g.far?.kind, 'hills'); assert.equal(g.far?.forest, 1); assert.ok(g.path?.hard); assert.ok(g.path?.kerb);
});

test('the shore is of what covers the land: sand only where sand, a beach or nothing was said', () => {
  for (const [cover, water, rock, want] of [[undefined, 'sea', undefined, 'beach'], ['sand', 'sea', undefined, 'beach'], [['grass', 'sand'], { kind: 'sea' }, undefined, 'beach'], ['grass', 'beach', undefined, 'beach'], ['snow', { kind: 'sea', from: 8 }, undefined, 'ice'], [{ kind: 'ice' }, 'sea', undefined, 'ice'], ['grass', 'sea', 'ice', 'ice'], ['gravel', 'sea', undefined, 'beach'], ['moss', 'sea', undefined, 'rocks'], [['grass', 'rock'], 'sea', undefined, 'rocks'], ['grass', 'sea', undefined, 'bank'], ['meadow', { kind: 'lake' }, undefined, 'bank']] as [unknown, unknown, unknown, string][]) assert.equal(shoreOf(cover, water, rock), want, `${JSON.stringify(cover)} by ${JSON.stringify(water)}`);
  const land = (ends: 'beach' | 'bank' | 'ice') => { const g = new Ground({ ends, relief: 'level', water: { kind: 'sea', from: 6 } }, 1); g.face(0, [0, 0]); return g; }, up = (g: Ground, off: number) => { let b = 0; while (g.water!.edge(0, -b) > 0 && b < 60) b += 0.02; return g.height(0, -(b - off)) - g.water!.level; };
  assert.ok(up(land('ice'), 0.15) > 0.25, 'ice ends in an edge over the water'); assert.ok(up(land('beach'), 0.15) < 0.1, 'a beach runs out under it'); assert.ok(up(land('bank'), 2) > 0.25 && up(land('beach'), 2) < 0.2, 'a bank is steeper than a beach');
});

test('more ice in plates covers more of the water, none lies on the land, and one that is stood on has its top where the ground would be', () => {
  const g = new Ground({ ends: 'ice', relief: 'level', water: { kind: 'sea', from: 6, ice: 0.4 } }, 1), eye = { at: [0, 1.65, 7], way: [0, -1], up: -0.05, tan: 0.34, wide: 0.5 } as Eye; g.face(0, [0, 0]); const site = { seed: 1, ground: g, eye, taken: new Taken(), room: () => 9 } as unknown as Stage;
  const cover = (share: number): number => { const { ice } = drift(site, share, 60_000), p = ice.geometry().getAttribute('position'), n = ice.geometry().getAttribute('normal'); let area = 0, dry = 0; const ix = ice.geometry().index!.array; for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]]; if (n.getY(a) < 0.7 || n.getY(b) < 0.7 || n.getY(c) < 0.7) continue; const z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3; if (z < -40) continue; area += Math.abs((p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)) - (p.getX(c) - p.getX(a)) * (p.getZ(b) - p.getZ(a))) / 2; if (g.water!.edge(p.getX(a), p.getZ(a)) > 0.4) dry++; } assert.equal(dry, 0, 'none lies on the land'); return area; };
  const few = cover(0.15), more = cover(0.6); assert.ok(few > 10 && more > 1.8 * few, `more ice covers more: ${few.toFixed(0)} and ${more.toFixed(0)} square metres`);
  const h = new Heap(), top = plate(h, 0, -0.25, 0, { size: 3, high: 0.25, sharp: 0.6, snow: 0.9, seed: 4 }, 3, null); assert.ok(Math.abs(-0.25 + top(0, 0)) < 0.09, 'its top is at the level of the ground'); assert.ok(h.triangles < 1500); const r = h.reach(); assert.ok(r.r > 1.2 && r.r < 1.9 && r.low < -0.4, 'it goes on below the water');
});

test('what covers the ground is known by its other words too', () => { for (const [word, kind] of [['snow', 'snow'], ['Ice', 'snow'], ['pine needles', 'needles'], ['wet sand', 'sand'], ['turf', 'lawn'], ['mud', 'mud'], ['marble', null]] as [string, string | null][]) assert.equal(coverWord(word), kind, word); });
