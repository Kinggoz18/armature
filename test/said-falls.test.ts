// What the request says of a thing falling, rolling and the like (src/page/meant.ts). No test calls a real model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tumbleSaid } from '../src/page/meant.ts';

test('a thing goes only when the request says so of that very thing', () => {
  const cases: [string, string, string | null][] = [
    ['A red ball rolls off a table.', 'red-ball', 'rolls'], ['A red ball rolls off a table.', 'table', null],
    ['Rain falls on a phone box.', 'phone-box', null], ['Leaves fall beside a bench.', 'bench', null],
    ['A bottle topples over on a kitchen counter.', 'bottle', 'topples'], ['A bottle topples over on a kitchen counter.', 'kitchen-counter', null],
    ['A chair is knocked over in a kitchen.', 'chair', 'topples'], ['A vase tips over.', 'vase-2', 'topples'], ['An apple drops from a branch.', 'apple', 'falls'],
    ['Let the ball fall.', 'ball', 'falls'], ['Make a crate slide down a ramp.', 'crate', 'slides'], ['Two balls bounce in a yard.', 'ball', 'bounces'],
    ['A fallen log lies in the grass.', 'log', null], ['A barrel stands by a door.', 'barrel', null], ['The leaf has fallen.', 'leaf', null],
    ['A dog has knocked over the bin.', 'dog', null], ['A man rolls a barrel.', 'man', null], ['A man watches a ball roll.', 'man', null],
    ['A man stands and a ball rolls past.', 'ball', 'rolls'], ['A house with a sliding door.', 'house', null], ['A ball that does not roll.', 'ball', null],
  ];
  for (const [text, id, want] of cases) assert.equal(tumbleSaid(text, id), want, `${text} [${id}]`);
});
