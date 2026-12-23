// Rocks by their form, in plain Node: a slab that is nearly as high as it is long stands on its edge.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lonely, rockKind } from '../src/page/nature/rocks.ts';

const own: [[number, number, number], [number, number, number]] = [[0.3, 0.3, 0.3], [0.2, 0.2, 0.2]], measures = (spec: object, i = 0): [number, number, number] => { const { heap } = lonely(rockKind('stones', { at: [0, 0], ...spec } as never, 3, own), i), P = heap.geometry().getAttribute('position'), a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity]; for (let k = 0; k < P.count; k++) [P.getX(k), P.getY(k), P.getZ(k)].forEach((v, q) => { a[q] = Math.min(a[q], v); b[q] = Math.max(b[q], v); }); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; };

test('a slab nearly as high as it is long stands upright, thin and broad; a flat one lies', () => {
  for (let i = 0; i < 6; i++) { const [x, y, z] = measures({ shape: 'slab', size: 1, tall: 0.9, sharp: 0.8 }, i); assert.ok(y > 0.7 && y < 1.25, `about as high as was said: ${y.toFixed(2)}`); assert.ok(Math.min(x, z) < 0.62 * Math.max(x, z) && Math.min(x, z) < 0.45, `thin for its breadth: ${x.toFixed(2)} by ${z.toFixed(2)}`); }
  const [x, y, z] = measures({ shape: 'slab', size: 1 }); assert.ok(y < 0.5 * Math.max(x, z), `one of which no height was said lies flat: ${y.toFixed(2)}`); const h = measures({ shape: 'standing-stone', size: 2 }); assert.ok(h[1] > 1.4, 'and what is called a standing stone stands');
});
