// What touches what (src/page/touch.ts): how a contact is read, whom it means, how far apart its two sides are, and what somebody's hands are told for it to be so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { apart, endOf, heldBy, pairsIn, personAsks, sideOf, type Contact, type Names } from '../src/page/touch.ts';
import { LIVES } from '../src/page/marks.ts';

const box = (name: string, size: [number, number, number], at: [number, number, number]): THREE.Mesh => { const m = new THREE.Mesh(new THREE.BoxGeometry(...size)); m.name = name; m.position.set(...at); m.updateMatrixWorld(true); return m; };
const person = (name: string, x = 0): THREE.Group => { const g = new THREE.Group(); g.name = name; LIVES.add(g); g.userData.armatureTall = 1.7; g.userData.armatureFacing = 0; Object.assign(g, { places: { mouth: [x, 1.52, 0.1], chest: [x, 1.25, 0.12], hips: [x, 0.9, 0], 'right-hand': [x - 0.25, 0.8, 0.05], 'left-hand': [x + 0.25, 0.8, 0.05], 'right-shoulder': [x - 0.18, 1.4, 0], 'left-shoulder': [x + 0.18, 1.4, 0], 'right-foot': [x - 0.1, 0, 0], 'left-foot': [x + 0.1, 0, 0] } }); g.add(box(`${name}-body`, [0.4, 1.7, 0.25], [x, 0.85, 0])); g.updateMatrixWorld(true); return g; };
const names = (l: THREE.Object3D[]): Names => ({ exact: k => l.find(o => o.name === k.replace(/\s+/g, '-')) ?? null, close: k => l.find(o => o.name.split('-').at(-1) === k) ?? null });
const contacts = (l: THREE.Object3D[], ...said: string[]): Contact[] => pairsIn(said).map(q => ({ said: q.said, near: q.near, a: endOf(q.a, names(l)), b: endOf(q.b, names(l)) }));

test('contacts are read from a list, from one line, and with other arrows; what is no contact is left out', () => {
  assert.deepEqual(pairsIn(['cook right hand > ladle', 'ladle -> pot inside', 'dog > cat near', 'the light is warm']).map(q => [q.a, q.b, q.near]), [['cook right hand', 'ladle', false], ['ladle', 'pot inside', false], ['dog', 'cat', true]]);
  assert.equal(pairsIn('a > b | c > d; e touches f').length, 3); assert.equal(pairsIn([['cook left hand', 'spoon']])[0].b, 'spoon'); assert.deepEqual(pairsIn(undefined), []);
});
test('a name is the longest that is known, the rest is the place; the ground is the ground', () => {
  const cook = person('cook'), pot = box('soup-pot', [0.3, 0.25, 0.3], [0, 1, 0]), l = [cook, pot];
  const e = endOf('cook right hand', names(l)); assert.equal(e.o, cook); assert.equal(e.place, 'right hand'); const q = endOf("the pot's inside", names(l)); assert.equal(q.o, pot); assert.equal(q.place, 'inside'); assert.ok(endOf('floor', names(l)).ground); assert.equal(endOf('ladle', names(l)).o, null);
  assert.equal(sideOf('left hand'), 'left'); assert.equal(sideOf('hands'), 'both'); assert.equal(sideOf('mouth'), null);
});
test('how far two are apart is measured to the faces, and from a place on a body', () => {
  const wall = box('wall', [6, 3, 0.2], [0, 1.5, -2]), chair = box('chair', [0.5, 0.9, 0.5], [1.7, 0.45, -1.5]), cook = person('cook'), cup = box('cup', [0.08, 0.1, 0.08], [0, 1.52, 0.16]);
  assert.ok(Math.abs(apart(contacts([wall, chair], 'chair > wall')[0])! - 0.15) < 0.01); assert.ok(apart(contacts([cook, cup], 'cup > cook mouth')[0])! < 0.03); cup.position.y = 0.4; cup.updateMatrixWorld(true); assert.ok(apart(contacts([cook, cup], 'cup > cook mouth')[0])! > 0.9); assert.equal(apart(contacts([cook], 'cook feet > ground')[0]), null);
});
test('one hand has a cup or a pole, two a chest, and nobody a wall', () => {
  assert.ok(heldBy(box('cup', [0.08, 0.1, 0.08], [0, 0, 0]), 1.7, false)); const pole = box('pole', [0.04, 2.6, 0.04], [0, 0, 0]); assert.ok(heldBy(pole, 1.7, false)); pole.rotation.z = 0.7; assert.ok(heldBy(pole, 1.7, false)); const chest = box('chest', [0.9, 0.5, 0.5], [0, 0, 0]); assert.ok(!heldBy(chest, 1.7, false)); assert.ok(heldBy(chest, 1.7, true)); assert.ok(!heldBy(box('wall', [6, 3, 0.2], [0, 0, 0]), 1.7, true));
});
test('what the hands are told: a cup goes to the mouth, a spade to its work, a stick into each hand, and what one sits on is sat on', () => {
  const cook = person('cook'), other = person('guest', 1), cup = box('cup', [0.08, 0.1, 0.08], [0.4, 1, 0]), spade = box('spade', [0.04, 1.1, 0.04], [0.4, 0.5, 0]), a = box('stick-a', [0.03, 0.4, 0.03], [-0.4, 1, 0]), b = box('stick-b', [0.03, 0.4, 0.03], [0.4, 1, 0]), wall = box('wall', [4, 1, 0.3], [0, 0.5, 0]), l = [cook, other, cup, spade, a, b, wall], ask = (deed: string, ...said: string[]) => personAsks(cook, contacts(l, ...said), {}, deed, d => /dig/.test(d));
  const drinks = ask('drinks', 'cook right hand > cup', 'cup > cook mouth'); assert.deepEqual(drinks.is.hold, { right: { part: cup, to: 'mouth' } });
  const digs = ask('digging a bed', 'cook both hands > spade', 'spade > ground').is.doing as Record<string, unknown>; assert.equal(digs.with, spade); assert.equal((digs.at as number[]).length, 3); assert.match(String(digs.what), /dig/);
  assert.deepEqual(ask('drums', 'cook left hand > stick-a', 'cook right hand > stick-b').is.hold, { left: a, right: b });
  const feeds = ask('feeding the guest', 'cook right hand > cup', 'cup > guest mouth').is.doing as Record<string, unknown>; assert.equal(feeds.with, cup); assert.deepEqual((feeds.at as number[]).map(x => +x.toFixed(2)), [1, 1.52, 0.1]);
  const sits = ask('', 'cook seat > wall').is; assert.equal(sits.on, wall); assert.equal(sits.pose, 'sit');
});
