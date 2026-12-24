// Changes to a program said by name (src/host/changes.ts): put into its text, and nothing else in it touched.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { callsIn, changes, into } from '../src/host/changes.ts'; import { syntaxAt } from '../src/host/syntax.ts';
const code = `export default async function (arm) {
  const { land, seat, thing, look, photo, solve } = arm.sdk;
  // It's a room with (brackets) and a photo( in a remark
  look.outdoor({ time: 'day', sun: { azimuth: -40, elevation: 35 } });
  land({ relief: 'level', cover: 'grass' });
  const sofa = seat('old-sofa', {
    kind: 'sofa',
    color: '#4a2f2a',   // brown, isn't it
    cushions: ['#c4973c', '#7a3030'],
    at: [0.2, 0, -0.6]
  });
  const clock = thing('wall-clock', { material: 'oak', parts: [
    { part: 'case', id: 'box', size: [0.3, 0.6, 0.1] },
    { part: 'hand', long: 0.1 },
    { part: 'dial', width: 0.2 }
  ] });
  thing('mug', { at: [1, 0], parts: [{ part: 'vessel', width: 0.08 }] });
  photo({ of: [sofa, clock], side: 20, shows: ['mug on table', "photo('x', { side: 3 })"] });
  await solve();
}`;
const js = (s: string): string => 'Here it is.\n```js\n' + s + '\n```', made = (s: string) => changes(code, js(s));

test('the calls of a program are found by name and id, past strings and remarks', () => {
  assert.deepEqual(callsIn(code).map(c => `${c.kept ?? ''}:${c.name}:${c.id ?? ''}`), [':look.outdoor:', ':land:', 'sofa:seat:old-sofa', 'clock:thing:wall-clock', ':thing:mug', ':photo:', ':solve:']);
});
test('a member is changed, added, taken away, and what is inside braces one by one; everything else stays letter for letter', async () => {
  const r = made("change('old-sofa', { color: '#5a3a2a', cushions: null, wear: 0.6 });\nchange('look', { sun: { elevation: 12 }, time: 'golden' });"); assert.equal(r.done, 2); assert.deepEqual(r.lost, []); assert.equal(await syntaxAt(r.code), '');
  assert.match(r.code, /color: '#5a3a2a', {3}\/\/ brown, isn't it\n {4}at: \[0\.2, 0, -0\.6\],\n {4}wear: 0\.6\n {2}\}\);/); assert.match(r.code, /look\.outdoor\(\{ time: 'golden', sun: \{ azimuth: -40, elevation: 12 \} \}\);/);
  assert.equal(into('{ a: 1, b: { c: 2 } }', '{ b: 3, d: [1, 2] }'), '{ a: 1, b: 3, d: [1, 2] }'); assert.equal(into('{}', '{ a: 1 }'), '{ a: 1 }'); assert.equal(into('{ a: 1 }', '{ a: null }').replace(/\s/g, ''), '{}');
});
test('parts are meant by their id or their kind; one is taken out, one is put in', async () => {
  const r = made("change('clock', { parts: { hand: { long: 0.14, color: '#222222' }, dial: null, '+': [{ part: 'ball', id: 'knob', on: 'box top', width: 0.03 }] } });"); assert.equal(await syntaxAt(r.code), ''); assert.match(r.code, /\{ part: 'hand', long: 0\.14, color: '#222222' \}/); assert.doesNotMatch(r.code, /dial/); assert.match(r.code, /id: 'knob'/); assert.match(r.code, /\{ part: 'case', id: 'box', size: \[0\.3, 0\.6, 0\.1\] \}/);
});
test('what is new stands before the photograph, what has the name of one that stands takes its place, and what is dropped is gone', async () => {
  const r = made("drop('mug');\ndrop('sofa');\nlamp('lantern', { at: [1, 0], lit: true });\nthing('wall-clock', { material: 'brass', parts: [{ part: 'dial', width: 0.4 }] });\nchange('land', { cover: 'snow' });\nphoto({ of: 'lantern', fill: 0.5 });"); assert.equal(await syntaxAt(r.code), ''); assert.equal(r.done, 6);
  assert.doesNotMatch(r.code, /'mug',/); assert.match(r.code, /const sofa = null;/, 'something may still speak of it'); assert.match(r.code, /const clock = thing\('wall-clock', \{ material: 'brass'/); assert.match(r.code, /land\(\{ relief: 'level', cover: 'snow' \}\);/); assert.match(r.code, /lamp\('lantern'[^\n]*\n {2}photo\(\{ of: 'lantern', fill: 0\.5 \}\);\n {2}await solve\(\);/); assert.match(r.code, /photo, solve, lamp \} = arm\.sdk/);
});
test('a name nothing goes by is told, a reply without changes does nothing, and a whole program is none', () => {
  const r = made("change('zorblax', { a: 1 });\nchange('sofa', { wear: 0.2 });"); assert.deepEqual(r.lost, ['zorblax']); assert.equal(r.done, 1); assert.equal(changes(code, 'DONE').done, 0); assert.equal(changes(code, js(code)).done, 0);
});
