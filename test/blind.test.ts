import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { bare, make, makeKey, report, score, shuffle, type Key, type List } from '../scripts/blind.ts';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWmMIQAAAABJRU5ErkJggg==', 'base64');

test('the sheet says nothing about which picture is which', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blind-'));
  try {
    writeFileSync(path.join(dir, 'secret-first.png'), PNG);
    writeFileSync(path.join(dir, 'list.json'), JSON.stringify({ title: 'A <test> sheet', scenes: [{ id: 's1', sentence: 'A cup on a table', pictures: [
      { file: 'secret-first.png', from: 'maker-one', ai: 7.5 }, { file: 'secret-gone.png', from: 'maker-two' }] }] }));
    const out = path.join(dir, 'out'), key = make(path.join(dir, 'list.json'), out, 3), sheet = readFileSync(path.join(out, 'sheet.html'), 'utf8');
    for (const word of ['secret', 'maker-', '.png', '"ai"', '7.5', 'http://', 'https://', '<test>']) assert.ok(!sheet.includes(word), word);
    assert.equal(sheet.match(/src="data:image\//g)?.length, 1);
    assert.match(sheet, /This one did not run/);
    assert.doesNotThrow(() => new Function(/<script>([\s\S]*)<\/script>/.exec(sheet)![1]));
    assert.deepEqual(key.scenes[0].pictures.map(p => p.letter), ['A', 'B']);
    assert.deepEqual(readdirSync(out).sort(), ['key.json', 'sheet.html']);
    assert.throws(() => make(path.join(dir, 'list.json'), out, 4), /key\.json already/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('notes left inside a picture are taken out', () => {
  const note = Buffer.from('a note about the maker'), head = Buffer.alloc(8), end = PNG.length - 12;
  head.writeUInt32BE(note.length); head.write('tEXt', 4);
  assert.deepEqual(bare(Buffer.concat([PNG.subarray(0, end), head, note, Buffer.alloc(4), PNG.subarray(end)])).data, PNG);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xfe, 0, 4, 0x68, 0x69, 0xff, 0xda, 0, 2, 0xff, 0xd9]);
  assert.deepEqual([...bare(jpeg).data], [0xff, 0xd8, 0xff, 0xda, 0, 2, 0xff, 0xd9]);
});

test('a seed gives the same order every time', () => {
  const items = Array.from({ length: 12 }, (_, i) => i);
  assert.deepEqual(shuffle(items, 5), shuffle(items, 5));
  assert.notDeepEqual(shuffle(items, 5), shuffle(items, 6));
  assert.deepEqual([...shuffle(items, 5)].sort((a, b) => a - b), items);
  const list: List = { title: 't', scenes: [{ id: 'a', sentence: 'x', pictures: items.map(i => ({ file: `${i}`, from: `f${i}` })) }] };
  assert.deepEqual(makeKey(list, 9, () => true), makeKey(list, 9, () => true));
  const more: List = { title: 't', scenes: [...list.scenes, { ...list.scenes[0], id: 'b' }] };
  assert.deepEqual(makeKey(more, 9, () => true).scenes[0], makeKey(list, 9, () => true).scenes[0]);
});

test('the score of a small case', () => {
  const picture = (letter: string, from: string, ai?: number) => ({ letter, from, ai, file: letter, ran: true });
  const key: Key = { title: 't', seed: 1, scenes: [
    { id: 's1', sentence: 'x', pictures: [picture('A', 'before', 2), picture('B', 'after', 6), picture('C', 'other', 6)] },
    { id: 's2', sentence: 'y', pictures: [picture('A', 'after', 8), picture('B', 'before', 4), picture('C', 'other')] },
  ] };
  const [r] = score(key, [{ judge: 'one', sheet: 't', marks: [
    { scene: 's1', letter: 'A', mark: 3 }, { scene: 's1', letter: 'B', mark: 5 }, { scene: 's1', letter: 'C', mark: 2 },
    { scene: 's2', letter: 'A', mark: 3.5 }, { scene: 's2', letter: 'B', mark: 4 }, { scene: 's2', letter: 'C', mark: 10 },
  ] }]);
  assert.deepEqual(r.labels, [
    { from: 'after', judge: 4.25, judged: 2, ai: 7, aiJudged: 2 },
    { from: 'before', judge: 3.5, judged: 2, ai: 3, aiJudged: 2 },
    { from: 'other', judge: 6, judged: 2, ai: 6, aiJudged: 1 },
  ]);
  // s1: A-B the same way, A-C the other way, B-C a tie for the AI. s2: A-B the other way; C has no AI mark.
  assert.deepEqual([r.same, r.pairs, r.compared], [1, 3, 5]);
  assert.equal(r.apart, (1 + 1 + 4 + 4.5 + 0) / 5);
  assert.match(report([r]), /1 of 3 \(33 %\)/);
  assert.throws(() => score(key, [{ judge: 'one', sheet: 't', marks: [{ scene: 's1', letter: 'A', mark: 3.2 }] }]), /half steps/);
  assert.throws(() => score(key, [{ judge: 'one', sheet: 'u', marks: [] }]), /this key is for/);
});
