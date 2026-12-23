// What the words and numbers of a described place are taken for, asked of the readers themselves: no page is opened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plantKind } from '../src/page/nature/plants.ts';
import { kindOf } from '../src/page/nature/grove.ts';
import { flowerKind } from '../src/page/nature/flower.ts';
import { rockKind } from '../src/page/nature/rocks.ts';
import { Ground } from '../src/page/nature/ground.ts';
import { coverOf, seasoned } from '../src/page/nature/covers.ts';
import { fallingOf } from '../src/page/nature/falling.ts';
import { renamed } from '../src/page/nature/tools.ts';
import { onMend } from '../src/page/mend.ts';
import { bookOfNature } from './support/nature-book.ts';

/** What was put right while something ran. */
function told(run: () => void): string[] { const said: string[] = []; onMend(t => { said.push(t); }); try { run(); } finally { onMend(null); } return said; }

test('every line of the book on nature says only what the kit knows, with nothing to put right', () => {
  const bare = (o: any) => { const { in: _in, ...rest } = o ?? {}; void _in; return rest; }, none = () => undefined, all = bookOfNature(), said: string[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  const kit: Record<string, unknown> = { look: { outdoor: none }, smoke: none, thing: none, fence: none, trees: (id: string, s: object) => kindOf(id, bare(s), 1), plants: (id: string, s: object) => plantKind(id, bare(s), 1), flower: (id: string, s: object) => flowerKind(id, bare(s), 1), rocks: (id: string, s: object) => rockKind(id, s, 1, [[0.5, 0.5, 0.5], [0.4, 0.4, 0.4]]), land: (s: any) => { new Ground({ relief: s.relief, water: s.water, path: s.path, clear: s.clear, far: s.far }, 1); for (const c of [s.cover].flat()) coverOf('land cover', c, 'grass'); fallingOf(s.falling); } }; // eslint-disable-line @typescript-eslint/no-explicit-any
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
