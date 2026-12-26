// How a land lies and from where it is looked at, cut flowers, and a fence, in plain Node: steps that hold water are low and many, what is known by its lie is seen from above, a bunch is held together where it is tied.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ground } from '../src/page/nature/ground.ts';
import { flowerKind, grow } from '../src/page/nature/flower.ts';
import { fence } from '../src/page/nature/midst.ts';
import { rooted, ROOTS } from '../src/page/nature/roots.ts';
import { Heap } from '../src/page/nature/tools.ts';
import { fallingOf, hailstones } from '../src/page/nature/falling.ts';
import { BREAK, behind, tracksOf } from '../src/page/nature/tracks.ts';
import { several } from '../src/page/nature/flower.ts';

const ground = (spec: object): Ground => { const g = new Ground({ relief: 'level', ...spec } as never, 5); g.bare = true; g.face(0, [0, 0]); return g; };
const box = (h: Heap): { min: number[]; max: number[] } => { const P = h.geometry().getAttribute('position'), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.count; i++) for (let k = 0; k < 3; k++) { const v = P.array[3 * i + k]; min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v); } return { min, max }; };

test('steps that hold water are low, however many and however high all of them were said to be', () => {
  for (const relief of [{ kind: 'terraces', height: 2.5, width: 15, steps: 4 }, { kind: 'terraces', height: 40 }, { kind: 'terraces', height: 1 }]) {
    const g = ground({ relief, water: { kind: 'terraces' } }); assert.equal(g.water?.kind, 'flood'); const levels = new Set<string>(); for (let x = -60; x <= 60; x += 3) for (let z = -160; z <= 10; z += 1.5) levels.add(g.floodAt(x, z).toFixed(2));
    const l = [...levels].map(Number).sort((a, b) => a - b), up = l[1] - l[0]; assert.ok(up >= 0.74 && up <= 1.51, `one step is ${up} m high`); assert.ok(l.length >= 10, `${l.length} steps`);
  }
});

test('steps and the bends of a river are looked at from above, a straight river and a meadow are not', () => {
  const from = (spec: object) => ground(spec).lift(0, 1), bends = [[-60, 10], [-20, -30], [40, -60], [10, -110], [-50, -150], [20, -210]];
  assert.ok(from({ relief: 'terraces', water: 'flood' })!.up > 5); assert.ok(from({ water: { kind: 'river', wide: 14, along: bends } })!.up > 10);
  assert.equal(from({ water: { kind: 'river', wide: 14, along: [[-60, -10], [-20, -12], [40, -14], [90, -16]] } }), null); assert.equal(from({ cover: 'meadow' }), null);
});

test('the swell comes round to where it began', () => { const g = ground({ water: { kind: 'open sea', waves: 0.7 } }); for (const [x, z] of [[0, 0], [12, -7], [-30, 44]]) { assert.ok(Math.abs(g.seaAt(x, z, 0) - g.seaAt(x, z, 1)) < 1e-6); assert.ok(Math.abs(g.seaAt(x, z, 0) - g.seaAt(x, z, 0.13)) > 1e-3); } });

test('a bunch is narrow where it is tied and wide where it flowers, and has no leaves from the ground', () => {
  const k = flowerKind('tulips', { form: 'cup', height: 0.42, size: 0.065, count: 9, bunch: true, leaves: { shape: 'strap', count: 3, length: 0.26 } } as never, 3); assert.equal(k.tie, 'twine');
  const deep = 0.15, b = grow(k, () => 0, { at: [0, 0, 0], r: 0.02, deep, had: 0, soil: null, tied: true }, 30_000), P = b.stems.geometry().getAttribute('position'); let tie = 0, below = 0; for (let i = 0; i < P.count; i++) { const r = Math.hypot(P.getX(i), P.getZ(i)), y = P.getY(i); if (Math.abs(y) < 0.004) tie = Math.max(tie, r); if (y < -0.8 * deep) below = Math.max(below, r); }
  assert.ok(tie > 0 && tie < 0.035, `at the tie ${tie}`); assert.ok(below > tie, 'the stems part again below'); const { max } = box(b.petals); assert.ok(max[0] > 3 * tie, 'the heads stand apart'); assert.ok(b.places.tie, 'hands know where to hold it');
  assert.equal(flowerKind('roses', { form: 'rings', count: 5 } as never, 3).tie, ''); assert.equal(flowerKind('bouquet', { form: 'rings' } as never, 3).tie, 'twine'); assert.equal(flowerKind('bouquet', { form: 'rings', in: 'vase' } as never, 3).tie, '');
});

test('a fence stands on the land along its line, and its wires can be seen from afar', () => {
  const lie = (x: number, z: number): number => 0.1 * x + 0.02 * z; for (const rails of [true, false]) { const f = fence([[10, -5], [0, -60], [-20, -140]], lie, { rails, high: 1.2, seed: 4, tones: [[0.3, 0.27, 0.23], [0.42, 0.39, 0.35]], eye: [0, 1.6, 10], tan: 0.3 }), P = f.wood.geometry().getAttribute('position'); assert.ok(f.wood.triangles < 40_000); let low = Infinity, high = -Infinity; for (let i = 0; i < P.count; i++) { const y = P.getY(i) - lie(P.getX(i), P.getZ(i)); low = Math.min(low, y); high = Math.max(high, y); } assert.ok(low < 0 && low > -0.3, `foot ${low}`); assert.ok(high > 1 && high < 1.6, `top ${high}`); }
});

test('every kind of root reaches the ground and stays near its tree', () => {
  for (const kind of ROOTS) { const h = new Heap(); h.at(0.2, 3, 0, 1, 0, 0, 0, 0, 1, 1, 1); rooted(h, kind, { tall: 9, thick: 0.5, clear: 3, perch: Array.from({ length: 40 }, (_, i) => ({ at: [2 * Math.sin(i), 4 + (i % 3), 2 * Math.cos(i)] as [number, number, number] })) }, false, [[0.3, 0.25, 0.2], [0.4, 0.35, 0.3]], 7); const { min, max } = box(h); assert.ok(min[1] <= 0.01 && min[1] > -0.6, `${kind} ends at ${min[1]}`); assert.ok(Math.max(max[0], max[2], -min[0], -min[2]) < 9, kind); assert.ok(h.triangles > 200, kind); }
});

test('a hill is level where things stand on it and falls away on every side; a ridge no higher than a house is one', () => {
  for (const relief of ['hill', { kind: 'hill', height: 12 }, { kind: 'ridge', height: 9 }, { kind: 'knoll' }]) { const g = new Ground({ relief } as never, 5); g.clear = 6; g.face(0, [0, 0]); assert.equal(g.kind, 'hill', JSON.stringify(relief)); assert.equal(g.great, null, 'no great form behind'); assert.ok(Math.abs(g.height(1, 1)) < 0.05, 'level on top'); const tall = g.tall; for (const [x, z] of [[0, 70], [0, -70]]) assert.ok(g.height(x, z) < -0.55 * tall, `${JSON.stringify(relief)} at ${x}, ${z}: ${g.height(x, z)}`); }
  assert.ok(new Ground({ relief: { kind: 'ridge', height: 300 } } as never, 5).great, 'a high one stands behind');
});

test('a river comes out of the hills through a valley', () => {
  const at = (water: object | undefined): Ground => { const g = new Ground({ relief: 'level', far: { kind: 'hills', height: 80, from: 150 }, ...(water ? { water } : {}) } as never, 5); g.face(0, [0, 0]); return g; }, wet = at({ kind: 'river', wide: 12, along: [[0, 30], [0, -100], [0, -500]] }), dry = at(undefined);
  let cut = 0; for (let z = -260; z > -420; z -= 10) { cut = Math.max(cut, wet.height(16, z)); } assert.ok(cut < 14, `its bank is ${cut} m high`); assert.ok(Math.max(...[-260, -300, -340, -380].map(z => dry.height(16, z))) > 14, 'there are hills without it'); assert.ok(Math.max(...[-260, -300, -340, -380].map(z => wet.height(150, z))) > 14, 'and beside it');
});

test('hail falls, and lies where it fell', () => { for (const k of ['hail', 'hailstones', 'hailstorm']) assert.equal(fallingOf(k)?.kind, 'hail'); const g = hailstones(fallingOf('hail')!, { at: [0, 1.6, 6], way: [0, -1], up: -0.1, tan: 0.3, wide: 0.5 } as never, (x, z) => (x > 0 ? null : 0.1 * z), 0, 3, 50_000)!; g.computeBoundingBox(); assert.ok(g.boundingBox!.max.x < 0.05, 'none lies in the water'); assert.ok(g.index!.count / 3 > 5000 && g.index!.count / 3 < 51_000); });

test('the tracks of several are kept apart', () => { const a = behind(0, 0, 0, 0.3, 0.03).slice(0, 10), b = behind(5, 0, 1, 0.3, -0.03).slice(0, 14), t = tracksOf(true, [...a, BREAK, ...b], 0.5, 'snow', 'feet')!, long = (l: [number, number][]): number => l.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0); assert.ok(Math.abs(t.long - Math.max(long(a), long(b))) < 1e-6); });

test('one flower or several, by its name', () => { for (const n of ['roses', 'tulips', 'peonies', 'a-bunch', 'wild-flowers-2']) assert.ok(several(n), n); for (const n of ['rose', 'orchid', 'iris', 'lotus', 'hibiscus', 'lily-1']) assert.ok(!several(n), n); });

test('deep snow drifts, lies no deeper about somebody than their knees, is gone where a road was cleared and thrown up beside it', async () => {
  const { depths, Field } = await import('../src/page/nature/drifts.ts'), { Noise } = await import('../src/page/nature/tools.ts'), road = new Field([0, 0], 80), D = 0.6; road.line([[-40, 10], [40, 10]], 3);
  const deep = depths({ depth: D, wind: [0.6, 0.8], mid: [0, 0], reach: 60, in: [{ box: [-0.3, 0.3, -0.2, 0.2], most: 0.45, wall: false }], cuts: [{ field: road, left: 0, bank: 0.5 }], noise: new Noise(3) }), all: number[] = [];
  for (let x = -20; x <= 20; x += 1.3) for (let z = -20; z <= 4; z += 1.3) all.push(deep(x, z)); assert.ok(Math.min(...all) > 0.1 && Math.max(...all) < 2.2 * D, `${Math.min(...all)} to ${Math.max(...all)}`); assert.ok(Math.max(...all) - Math.min(...all) > 0.35 * D, 'it lies in drifts, not even');
  assert.ok(deep(0.1, 0.1) <= 0.46, 'no deeper than was said about somebody'); for (const x of [-12, -3, 0, 7]) { assert.ok(deep(x, 10) < 0, `the road is clear at ${x}`); const bank = Math.max(...[13.3, 13.6, 13.9].map(z => deep(x, z))); assert.ok(bank > 0.55, `a bank beside it: ${bank}`); }
  assert.ok(Math.abs(road.edge(0, 10) + 3) < 0.4 && Math.abs(road.edge(0, 15) - 2) < 0.4 && road.any, 'how far a place is from the road');
});

test('fire leaves its place black, with coals about it that glow in the middle, and singes what grows beside it', async () => {
  const { coals, singed } = await import('../src/page/nature/burnt.ts'), { coverOf } = await import('../src/page/nature/covers.ts'), list = [{ x: 2, z: -1, r: 0.8, heat: 1 }, { x: 30, z: 0, r: 3, heat: 0 }];
  assert.equal(singed(list, 2, -1), 1); assert.equal(singed(list, 2, 3), 0); const beside = singed(list, 3.1, -1); assert.ok(beside > 0.05 && beside < 0.95, `beside it: ${beside}`);
  const c = coals(list, () => 0.5, 7), box = c.dark.geometry(); box.computeBoundingBox(); assert.ok(c.hot.triangles > 20 && c.dark.triangles > 400 && c.dark.triangles + c.hot.triangles < 9200, `${c.hot.triangles} hot, ${c.dark.triangles} dark`); assert.ok(box.boundingBox!.min.y > 0.4 && box.boundingBox!.max.y < 1, 'they lie on the ground'); const hot = c.hot.geometry(); hot.computeBoundingBox(); assert.ok(hot.boundingBox!.max.x < 4, 'what went out long ago does not glow');
  assert.equal(coverOf('land cover', { kind: 'embers' as 'ash' }, 'grass').kind, 'ash'); assert.ok((coverOf('land cover', { kind: 'embers' as 'ash' }, 'grass').skin.hot ?? 0) < 0, 'embers glow'); assert.equal(coverOf('land cover', 'ash', 'grass').skin.hot, undefined);
});

test('an arm of water between steep walls is one wherever its word was said: water in the middle, a wall on either side, and one looks along it', () => {
  const g = new Ground({ relief: { kind: 'gorge', height: 160 }, water: { kind: 'river', wide: 100 }, path: { wide: 2 } }, 5); g.bare = true; assert.ok(g.narrows()); g.face(0); const at = (a: number, b: number): number => { const [x, z] = g.place(a, b); return g.height(x, z); }, w = g.water!;
  assert.equal(w.kind, 'lake'); assert.ok(at(0, 0) < w.level && at(0, -10) < w.level, 'the viewer is over water'); for (const side of [-1, 1]) { let most = -9; for (let a = 40; a < 200; a += 5) most = Math.max(most, at(side * a, 40)); assert.ok(most > 60, `a wall on side ${side}: ${most.toFixed(0)} m`); }
  assert.equal(g.path, null); const l = g.lift(0, 1)!; assert.ok(l.up >= 1.5 && l.up <= 9 && l.on === w.level); assert.equal(new Ground({ relief: 'headland' }, 5).narrows(), false);
});

test('the banks of terraces are lines along the slope, each at one height of it', async () => {
  const { contours } = await import('../src/page/nature/steps.ts'), round = contours((x, z) => 5 - Math.hypot(x, z) / 4, -30, -30, 60, 1.5).filter(q => q.level < 5 && q.level > -3); /* those that lie wholly within the square */ assert.equal(round.length, 7); for (const q of round) { const R = (5 - q.level) * 4; assert.ok(q.line.length > 8); assert.deepEqual(q.line[0], q.line[q.line.length - 1], 'a ring is closed'); for (const [x, z] of q.line) assert.ok(Math.abs(Math.hypot(x, z) - R) < 0.2, `${Math.hypot(x, z)} where ${R} was meant`); }
});

test('a bush that is dry, or that the wind rolls along, is a tangle of twigs without leaves', async () => {
  const { plantKind, growPlant } = await import('../src/page/nature/plants.ts'); for (const id of ['tumbleweed', 'dead-bush', 'dry-shrubs']) assert.equal(plantKind(id, { form: 'bush' }, 1).form, 'tumbleweed', id); for (const id of ['bush', 'berry-bush', 'laundry']) assert.equal(plantKind(id, { form: 'bush' }, 1).form, 'bush', id);
  const k = plantKind('tumbleweed', { height: 0.8, width: 0.8 }, 1), h = growPlant(k, 0, 3), r = h.reach(); assert.ok(h.triangles > 1500 && h.triangles < 24_000, `${h.triangles}`); assert.ok(r.low > -0.02 && r.top > 0.6 && r.top < 1.05 && r.r > 0.3 && r.r < 0.62, JSON.stringify(r));
});

test('a glacier that ends in the water is a wall of towers there, with open water before it and the ice going up behind', async () => {
  const { icefront } = await import('../src/page/nature/icefront.ts'), g = new Ground({ relief: { kind: 'glacier' as 'cliff', height: 40, from: 20 }, water: 'sea' }, 9); g.bare = true; assert.ok(g.calves()); g.face(0); const at = (a: number, b: number): number => { const [x, z] = g.place(a, b); return g.height(x, z); };
  assert.ok(at(0, 0) < g.water!.level && at(30, -40) < g.water!.level, 'water before it'); assert.ok(at(0, 120) > 30 && at(-60, 120) > 30, `the ice behind it is high: ${at(0, 120).toFixed(0)}`);
  const h = icefront({ place: (a, b) => g.place(a, b), line: a => g.frontAt(a), high: 40, level: g.water!.level, seed: 9, from: -90, to: 90, falls: null, most: 60_000 }), box = h.geometry(); box.computeBoundingBox(); const b = box.boundingBox!; assert.ok(h.triangles > 4000 && h.triangles < 60_100, `${h.triangles}`); assert.ok(b.max.y > 34 && b.max.y < 60 && b.min.y < g.water!.level, `${b.min.y.toFixed(1)} to ${b.max.y.toFixed(1)}`); assert.ok(b.max.x - b.min.x > 150);
  const l = g.lift(0, 1)!; assert.ok(l.back! > 100, 'it is seen from the water, far enough off to see all of it');
});

test('a tree in a strong wind goes over the way the wind goes, all in one piece, and what hangs from it streams', async () => {
  const { galeOf, sweep } = await import('../src/page/nature/gale.ts'), { Heap } = await import('../src/page/nature/tools.ts');
  assert.equal(galeOf([1, 0], 0.2, { tall: 8, thick: 0.3 }), null, 'a breeze only stirs it'); const own = galeOf([1, 0], 0.9, { tall: 8, thick: 0.27 })!, bent = galeOf([1, 0], 0.9, { tall: 8, thick: 0.27, bend: 0.9 })!, stout = galeOf([1, 0], 0.9, { tall: 8, thick: 2 })!; assert.ok(own.turn > 0.4 && own.turn < 1.1 && bent.turn > 1.9 && stout.turn < 0.3, `${own.turn.toFixed(2)} ${bent.turn.toFixed(2)} ${stout.turn.toFixed(2)}`);
  // A post of rings with a switch that hangs from beside its top.
  const post = (g: typeof bent): { top: number[]; foot: number[]; end: number[] } => { const h = new Heap(); for (let i = 0; i <= 8; i++) h.at(0, i, 0, 1, 0, 0, 0, 0, 1, 1, 1); const n = h.n; for (let i = 0; i <= 4; i++) h.at(0.5, 7 - i, 0, 1, 0, 0, 0, 0, 1, 1, 1); sweep(h, [0, 0, 0], 8, 6, g, [{ from: n, to: h.n, at: [0.5, 7, 0] }]); const P = h.geometry().getAttribute('position'), p = (i: number): number[] => [P.getX(i), P.getY(i), P.getZ(i)]; return { foot: p(0), top: p(8), end: p(h.n - 1) }; };
  const a = post(own), b = post(bent); assert.deepEqual(a.foot.map(v => Math.round(v * 100)), [0, 0, 0]); assert.ok(a.top[0] > 1.2 && a.top[1] < 8, 'its top has gone over'); assert.ok(b.top[1] < 4.5 && b.top[0] > 3.5, `almost double: ${b.top.map(v => v.toFixed(1))}`); assert.ok(b.end[0] > b.top[0], 'the switch streams out beyond it');
});

test('round things in a pile lie in the hollows of those under them, and earth is thrown up round a hole', async () => {
  const { stacked, torn } = await import('../src/page/nature/heaped.ts'), p = stacked(14, 0.2, 3), up = [...new Set(p.map(q => q[1].toFixed(3)))]; assert.equal(up.length, 3, 'three layers of nine, four and one'); for (let i = 0; i < p.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1], p[i][2] - p[j][2]) > 0.199, 'none is in another');
  assert.equal(stacked(15, 0.2, 3).length, 15); const h = torn([{ x: 1, z: 2, r: 0.1 }], () => 0, [0.1, 0.06, 0.03], [0.1, 0.3, 0.05], 4).geometry(); h.computeBoundingBox(); const b = h.boundingBox!; assert.ok(b.max.y > 0.025 && b.max.y < 0.15 && b.max.x - b.min.x > 0.3, `${b.max.y.toFixed(3)}`);
});

test('a log is known by its name or by lying level, short and thick; a bough that bears leaves or a perch up in a tree is none', async () => {
  const { lies } = await import('../src/page/nature/bough.ts'), flat = (): number => 0;
  assert.ok(lies('log1', { from: [-0.4, 0.1, 0], to: [0.4, 0.1, 0], thick: 0.18 }, flat)); assert.ok(lies('log4', { from: [-0.2, 1.4, 0], to: [0.2, 1.4, 0], thick: 0.12 }, flat)); assert.ok(lies('firewood', { at: [0, 0, 0] }, flat)); assert.ok(lies('beam', { from: [-1, 0.1, 0], to: [1, 0.12, 0], thick: 0.2 }, flat));
  assert.ok(!lies('perch', { from: [-0.5, 1.2, 0], to: [0.5, 1.25, 0], thick: 0.05 }, flat)); assert.ok(!lies('bough', { from: [-1.6, 1.1, 0], to: [1.5, 1.25, 0], thick: 0.12, leaf: 'broad' }, flat)); assert.ok(!lies('stick', { from: [0, 0, 0], to: [0, 1, 0], thick: 0.03 }, flat), 'what stands up does not lie');
});

test('water that lies all round where a boat is lies under it, and a puddle is where somebody lands in one', () => {
  const g = new Ground({ relief: 'level', covered: true, water: { kind: 'lake', side: 'all' as never, deep: 0.4 } }, 5); g.face(0); assert.ok(g.water!.edge(0, 0) > 0, 'an island, while nothing floats there'); g.afloat = [{ x: 0, z: 0, facing: 0, long: 2.6, beam: 1.1, draft: 0.2 }]; g.face(0); assert.equal(g.water!.kind, 'shallows'); assert.ok(g.water!.edge(0, 0) < 0 && g.water!.edge(20, 20) < 0 && Math.abs(g.water!.level - 0.4) < 0.01);
  const p = new Ground({ relief: 'level', water: { kind: 'puddles', wide: 1.4 } }, 5); p.trod = { x: 1, z: 2, r: 0.8 }; p.face(0); assert.ok(p.water!.edge(1, 2) < -0.4 && p.water!.edge(1.4, 2.2) < 0);
});

test('snow is heaped over what is buried in it and dug away where somebody stands', async () => {
  const { depths } = await import('../src/page/nature/drifts.ts'), { Noise } = await import('../src/page/nature/tools.ts'), at = depths({ depth: 0.4, wind: [1, 0], mid: [0, 0], reach: 60, cuts: [], noise: new Noise(3), in: [{ box: [-0.9, 0.9, -2.2, 2.2], most: 0.3, wall: false, heap: 0.9 }, { box: [1.6, 2.1, -0.3, 0.3], most: 0.3, wall: false }] }); assert.ok(at(-1.2, 0) > 0.6 && at(0, 0) > 0.6, 'it lies high at its side and over it'); assert.ok(at(1.85, 0) < 0.35, 'and low at whoever digs');
});

test('whoever goes over dry land has the water beside them all the way, on the side it was said to be or behind', () => {
  const way = (a: [number, number], b: [number, number]): [number, number][] => Array.from({ length: 25 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 24, a[1] + ((b[1] - a[1]) * i) / 24]), across = way([-8, 0], [8, 0]), deep = way([1, 6], [-3, -20]);
  for (const water of [{ kind: 'river', side: 'left', from: 3, wide: 12 }, { kind: 'river', side: 'right', wide: 9 }, { kind: 'river' }, { kind: 'stream', side: 'left', from: 1 }, { kind: 'river', side: 'behind', from: 2, wide: 10 }, { kind: 'lake', side: 'left', from: 2 }, { kind: 'sea', side: 'behind', from: 0.5 }, { kind: 'pond', side: 'right', from: 1 }]) for (const ways of [across, deep]) {
    const g = new Ground({ relief: 'level', water } as never, 5); g.bare = true; g.ways = ways; g.face(0, [0, 0]); const w = g.water!, least = Math.min(...ways.map(([x, z]) => w.edge(x, z))); assert.ok(least > 0.29, `${JSON.stringify(water)}: the way comes ${(-least).toFixed(2)} m into the water`);
    // It is still there to be seen, and not somewhere over the hills.
    let near = Infinity; for (let x = -60; x <= 60; x += 2) for (let z = -80; z <= 60; z += 2) if (w.edge(x, z) < 0) near = Math.min(near, ...ways.map(p => Math.hypot(p[0] - x, p[1] - z))); assert.ok(near < 12, `${JSON.stringify(water)}: the nearest water is ${near.toFixed(1)} m off`);
  }
  const g = new Ground({ relief: 'level', water: { kind: 'river', side: 'left', from: 3, wide: 12 } } as never, 5); g.bare = true; g.face(0, [0, 0]); assert.ok(Math.min(...across.map(([x, z]) => g.water!.edge(x, z))) < 0, 'nothing is moved where nobody goes');
});
