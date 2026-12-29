// What the request says of a thing falling, rolling and the like (src/page/meant.ts). No test calls a real model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fallsSaid, swungOpen, tumbleSaid, vapourSaid } from '../src/page/meant.ts';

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

test('what comes down through the air', () => {
  const cases: [string, string | null][] = [['Leaves fall beside a bench.', 'leaves'], ['Petals drift past a window.', 'petals'], ['Falling leaves in a park.', 'leaves'], ['Snow is falling on a square.', 'snow'], ['It is raining in a street.', 'rain'], ['Rain falls on a phone box.', 'rain'], ['Fallen leaves lie on a path.', null], ['Snow drifts beside a hut.', null], ['A man leaves as night falls.', null]];
  for (const [text, want] of cases) assert.equal(fallsSaid(text), want, text);
});

test('a door or shutters said to swing are set going, and nothing else', () => {
  assert.deepEqual(swungOpen('A barn door swings in the wind.', 'building', 'barn', { door: 'barn', width: 6 }), { door: { made: 'barn', moves: true, open: 0.7 }, width: 6 });
  assert.deepEqual(swungOpen('The door opens and closes.', 'room', 'room', {}).door, { moves: true, open: 0.7 });
  assert.deepEqual(swungOpen('The door of an old stone cottage swings open.', 'building', 'cottage', {}).door, { moves: true, open: 0.7 });
  assert.deepEqual(swungOpen('Shutters bang on a cottage.', 'building', 'cottage', { windows: { across: 2, shutters: 'blue' } }).windows, { across: 2, shutters: { color: 'blue', moves: true } });
  for (const text of ['A house with an open door.', 'A shop closes for the night.', 'A garden gate swings beside a cottage.', 'A woman by the door opens a parcel.', 'A cat sits at the door and opens one eye.']) assert.deepEqual(swungOpen(text, 'building', 'cottage', {}), {}, text);
});

test('steam and smoke that are said to rise', () => {
  assert.deepEqual(vapourSaid('Steam rises from a cup of coffee.'), { kind: 'steam', of: ['cup', 'coffee'] });
  assert.deepEqual(vapourSaid('A steaming pot on a stove.'), { kind: 'steam', of: ['pot'] });
  assert.deepEqual(vapourSaid('Smoke rising from a chimney.'), { kind: 'smoke', of: ['chimney'] });
  assert.deepEqual(vapourSaid('A cottage with a smoking chimney.'), { kind: 'smoke', of: ['chimney'] });
  for (const text of ['A man smoking a pipe.', 'A steam engine in a shed.']) assert.equal(vapourSaid(text), null, text);
});
