// How a land lies and from where it is looked at, cut flowers, and a fence, in plain Node: steps that hold water are low and many, what is known by its lie is seen from above, a bunch is held together where it is tied.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ground } from '../src/page/nature/ground.ts';
import { flowerKind, grow } from '../src/page/nature/flower.ts';
import { fence } from '../src/page/nature/midst.ts';
import { rooted, ROOTS } from '../src/page/nature/roots.ts';
import { Heap } from '../src/page/nature/tools.ts';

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
