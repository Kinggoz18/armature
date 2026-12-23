// The pieces of the worked examples: each is still where its headings say, and a part finds its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allPieces, cut, pieceFor } from '../src/shared/pieces.ts';

test('every piece is found in its topic, and is a piece and not the whole', () => {
  for (const p of allPieces()) { const t = cut(p); assert.ok(t, `${p[0]}: "${p[2]}" to "${p[3]}" is not in the topic any more`); assert.ok(t.length > 150 && t.length < 9000, `${p[0]} "${p[2]}" is ${t.length} characters`); }
});
test('a part is given the piece of its own kind', () => {
  const of = (name: string, topics: string[], what = '') => pieceFor({ name, what }, topics)?.text.split('\n')[0].trim().slice(0, 24);
  assert.match(of('left-hand', ['anatomy', 'nature'])!, /^\/\/ 3\. ARMS/); assert.match(of('head', ['anatomy'])!, /^\/\/ 4\. THE HEAD/); assert.match(of('head', ['animal'])!, /^\/\/ head: poll/);
  assert.match(of('front-wheels', ['vehicle'])!, /^WHEELS/); assert.match(of('headlamps', ['vehicle'])!, /^DETAIL/); assert.match(of('strap', ['product'])!, /^\/\/ A STRAP/);
  // By what it is said to be, when its name says nothing; and a neighbour's topic when the brief's own has none.
  assert.match(of('horse-skin', ['animal'], 'the trunk, one body')!, /^const body/); assert.match(of('rope', ['anatomy'], 'a cord in a coil') ?? '', /STRAP/); assert.equal(of('zzz', ['anatomy']), undefined); assert.equal(of('head', []), undefined);
});
