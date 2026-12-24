// Where somebody goes who is said to be in, over or out of a thing, and what a sentence says of that (src/page/life/where.ts, src/page/wings/swarm.ts, src/page/meant.ts). Plain Node: no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { acrossOf, holesOf, hollowOf, outAt, panesOf } from '../src/page/life/where.ts';
import { manySaid, swarmOf } from '../src/page/wings/swarm.ts';
import { aloft, meanings } from '../src/page/meant.ts';

const near = (a: number, b: number, by: number, what = ''): void => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`), of = (...m: THREE.Mesh[]): THREE.Group => { const g = new THREE.Group(); g.add(...m); g.updateMatrixWorld(true); return g; };
/** A board as wide and as high as it says, standing on the ground, with holes cut through it. */
const board = (w: number, h: number, thick: number, cut: (s: THREE.Shape) => void, line: [number, number][] = [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]): THREE.Mesh => { const s = new THREE.Shape(line.map(p => new THREE.Vector2(p[0], p[1]))); cut(s); return new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -thick / 2)); };

test('a hole is found in a board and in the front of a box, wherever it is and whichever way that is turned, and none in what has none', () => {
  const one = of(board(1.4, 0.3, 0.02, s => { const p = new THREE.Path(); p.absarc(0.35, 0.14, 0.04, 0, 2 * Math.PI, true); s.holes.push(p); })), l = holesOf(one, 0, 0.03), front = l.find(q => q.out.z > 0.9)!; assert.equal(l.length, 2, 'one from either side'); near(front.at.x, 0.35, 0.02, 'x'); near(front.at.y, 0.14, 0.02, 'y'); near(front.at.z, 0.01, 0.004, 'z'); near(front.wide, 0.08, 0.03, 'wide'); assert.equal(front.low, false);
  one.rotation.y = Math.PI / 3; one.updateMatrixWorld(true); const turned = holesOf(one, Math.PI / 3, 0.03).find(q => q.out.z > 0.4)!; near(turned.at.x, 0.35 * Math.cos(Math.PI / 3) + 0.01 * Math.sin(Math.PI / 3), 0.03, 'turned x');
  const door = of(board(1, 0.5, 0.03, () => {}, [[-0.5, 0], [-0.1, 0], [-0.1, 0.18], [0.1, 0.18], [0.1, 0], [0.5, 0], [0.5, 0.5], [-0.5, 0.5]])); const d = holesOf(door, 0, 0.08)[0]; assert.ok(d?.low, 'what begins at the ground is a doorway'); near(d.high, 0.18, 0.05, 'high');
  assert.deepEqual(holesOf(of(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4))), 0, 0.05), []); assert.deepEqual(holesOf(of(new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 20))), 0, 0.05), []);
  const wall = 0.01, house = of(board(0.2, 0.3, wall, s => { const p = new THREE.Path(); p.absarc(0, 0.2, 0.025, 0, 2 * Math.PI, true); s.holes.push(p); }), new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, wall).translate(0, 0.15, -0.18)), ...[-1, 1].map(x => new THREE.Mesh(new THREE.BoxGeometry(wall, 0.3, 0.18).translate(0.1 * x, 0.15, -0.09)))); const h = holesOf(house, 0, 0.03).filter(q => q.out.z > 0.9); assert.equal(h.length, 1, 'it goes in, and not through'); assert.ok(h[0].deep > 0.12);
});

test('what is open on top has a floor, a rim and room in it; what is poured in stands in it; what is solid has none', () => {
  const pot = (at: number, more: THREE.Mesh[] = []): THREE.Group => of(new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.22, 0.3], [0.2, 0.3], [0.18, 0.02], [0, 0.02]].map(p => new THREE.Vector2(p[0], p[1] + at)), 48), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide })), ...more), empty = hollowOf(pot(0.5))!; near(empty.floor, 0.52, 0.004, 'floor'); near(empty.rim, 0.8, 0.02, 'rim'); assert.equal(empty.level, null); near(empty.free(0.6), 0.186, 0.01, 'room');
  const full = hollowOf(pot(0, [new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.18, 0.2, 40).translate(0, 0.121, 0))]))!; near(full.level!, 0.221, 0.004, 'level'); near(full.floor, 0.02, 0.004, 'floor under it'); assert.equal(hollowOf(of(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4)))), null);
});

test('what is long is crossed where it is nearest, away from its ends, and what is round has no way across', () => {
  const wall = of(new THREE.Mesh(new THREE.BoxGeometry(8, 1.1, 0.4, 40, 4, 2).translate(0, 0.55, 0))); wall.rotation.y = 0.5; wall.updateMatrixWorld(true); const x = acrossOf(wall, new THREE.Vector3(1, 0, 3), 1.5)!; near(Math.abs(x.way!.dot(new THREE.Vector3(Math.sin(0.5), 0, Math.cos(0.5)))), 1, 0.01, 'square to it'); near(x.top, 1.1, 0.01, 'top'); near(x.wide, 0.4, 0.08, 'wide');
  const end = acrossOf(wall, new THREE.Vector3(9, 0, -5), 1.5)!; assert.ok(end.at.length() < 3.2, 'not at its end'); assert.equal(acrossOf(of(new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16))), new THREE.Vector3(2, 0, 0), 1)!.way, null);
  const at = outAt(of(new THREE.Mesh(new THREE.BoxGeometry(6, 3, 4))), new THREE.Vector3(1, 0.5, 2), new THREE.Vector3(0, 0, 1))!; near(at.out.z, 1, 0.01, 'out of the front'); near(at.p.z, 2, 0.01, 'on it');
});

test('the panes of a window are one window, and what is not glass is none', () => {
  const glass = new THREE.MeshPhysicalMaterial({ transmission: 0.9, transparent: true, opacity: 0.4 }), pane = (x: number, y: number): THREE.Mesh => new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.01).translate(x, y, 2), glass), house = of(new THREE.Mesh(new THREE.BoxGeometry(6, 3, 4).translate(0, 1.5, 0)), ...[-2, 2].flatMap(x => [-0.22, 0.22].flatMap(a => [1.2, 1.74].map(y => pane(x + a, y))))), l = panesOf(house).sort((a, b) => a.min.x - b.min.x); assert.equal(l.length, 2); near(l[0].getCenter(new THREE.Vector3()).x, -2, 0.01); near(l[0].max.y - l[0].min.y, 1.04, 0.02);
});

test('many of one kind: as many as were said, by a number or a word, apart from each other, in the room there is for them, or on the ground', () => {
  assert.equal(manySaid('x', 40, 0.1, 100)!.count, 40); assert.equal(manySaid('x', 'hundreds', 0.1, 100)!.count, 200); assert.equal(manySaid('x', true, 0.1, 100)!.count, 100); assert.equal(manySaid('x', { count: 9e5, spread: 3 }, 0.1, 100)!.count, 400); assert.deepEqual(manySaid('x', { count: 20, spread: [4, 1, 2] }, 0.1, 100)!.spread, [4, 1, 2]); for (const none of [undefined, false, null, 'none']) assert.equal(manySaid('x', none, 0.1, 100), null);
  const bit = (): { name: string; geometry: THREE.BufferGeometry; material: THREE.Material }[] => [{ name: 'body', geometry: new THREE.IcosahedronGeometry(0.05, 1), material: new THREE.MeshStandardMaterial() }], many = manySaid('x', 60, 0.1, 9)!, s = swarmOf([bit(), bit()], many, 0.1, 5); assert.equal(s.at.length, 60); assert.equal(s.bits.length, 1); for (const [i, p] of s.at.entries()) { assert.ok(Math.abs(p.x) < 0.6 * many.spread[0] && Math.abs(p.z) < 0.6 * many.spread[2]); for (const q of s.at.slice(i + 1)) assert.ok(p.distanceTo(q) > 0.03); }
  assert.deepEqual(swarmOf([bit()], many, 0.1, 5).at.map(p => p.toArray()), s.at.map(p => p.toArray()), 'the same every time'); for (const p of swarmOf([bit()], { count: 20, spread: [3, 1, 3] }, 0.1, 5, { y: (x, z) => 0.2 * x + z, turn: 90 }).at) near(p.y, 0.2 * p.x + p.z, 1e-9, 'on the ground');
});

test('what looks out of, leaps over, holds and is seen in the air is told apart by the words, and what a thing is called is no deed', () => {
  const is = (t: string): string => meanings(t).map(m => `${m.a} ${m.how} ${m.b}`).join('; ');
  assert.equal(is('A hedgehog peeping out of a flower pot'), 'hedgehog peeks flower pot'); assert.equal(is('the calf sticks its head out of the stable door'), 'calf peeks stable door'); assert.equal(is('a lizard climbing out of a bucket'), 'lizard peeks bucket'); assert.equal(is('a pony jumps a hedge'), 'pony over hedge'); assert.equal(is('the foal leaps over a stream'), 'foal leaps over stream');
  assert.equal(is('the terrier carries a stick in its mouth'), 'terrier holds stick in its mouth'); assert.equal(is('a pelican with an eel in its bill'), 'pelican holds eel in its bill'); assert.equal(is('two hens beak to beak in a yard'), 'two hens in yard'); assert.equal(is('a girl on a swing hanging on for dear life'), 'girl on swing hanging on for dear life'); assert.equal(is('a sparrow weaving straw into a nest'), 'sparrow at nest; straw in nest');
  assert.equal(aloft('The heron lands on a post, wings folded, slightly airborne')?.of, 'heron'); assert.equal(aloft('A terrier digs in the sand, earth flying')?.of, 'earth'); assert.equal(aloft('a balloon rises over the roofs')?.of, 'balloon');
});
