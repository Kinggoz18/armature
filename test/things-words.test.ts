// How people say what something is of, and what it becomes: words in, a stuff and its colour out (src/page/things/wording.ts and stuff.ts). No browser.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { onMend } from '../src/page/mend.ts';
import { read, stuffs } from '../src/page/things/stuff.ts';
import { inWords, paler } from '../src/page/things/wording.ts';

const seen = (said: string): { name: string; color?: THREE.Color; under?: string; wear?: number; l: string[] } => { const l: string[] = []; onMend(t => l.push(t)); try { const q = read('x', said, 'matt'); return { name: q.name, color: q.color, under: q.under && `#${q.under.getHexString()}`, wear: q.wear, l }; } finally { onMend(null); } };
/** Hue in degrees, how strong and how light, as a colour picker has them. */
const hsl = (c: THREE.Color): [number, number, number] => { const h = c.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace); return [h.h * 360, h.s, h.l]; };

test('a colour called after a thing is a colour, and a thing in its colour is that thing', () => {
  for (const [said, name] of [['tomato red', 'matt'], ['lettuce green', 'matt'], ['steel blue', 'matt'], ['iron gall ink', 'matt'], ['brick red enamel', 'enamel'], ['chocolate brown leather', 'leather'], ['bottle green glass', 'glass'], ['tomato', 'fruit'], ['red onion', 'fruit'], ['oak', 'oak'], ['rubber black', 'rubber'], ['gunmetal grey', 'gunmetal'], ['wrought iron', 'iron']] as const) { const q = seen(said); assert.equal(q.name, name, said); assert.deepEqual(q.l, [], said); }
  const [h, s] = hsl(seen('tomato red').color!); assert.ok((h < 20 || h > 350) && s > 0.5); assert.ok(hsl(seen('lettuce green').color!)[0] > 70 && hsl(seen('lettuce green').color!)[2] > 0.4, 'the green of a lettuce is a light one'); assert.ok(hsl(seen('iron gall ink').color!)[2] < 0.15);
  assert.ok(hsl(seen('apple red').color!)[0] < 20 || hsl(seen('apple red').color!)[0] > 340, 'apple red is no apple green'); assert.ok(hsl(seen('red onion').color!)[0] > 300, 'a red onion is purple');
});
test('the exact word wins over the general one, and paint over what is under it', () => {
  for (const [said, name] of [['pale ash wood', 'beech'], ['dark walnut wood', 'walnut'], ['cherry wood', 'mahogany'], ['brushed steel metal', 'steel'], ['worn cast iron, dark grey-green paint, chipped', 'paint'], ['painted steel light grey', 'paint'], ['painted wood, blue', 'paint'], ['black enamelled steel', 'enamel'], ['clear plastic', 'glass'], ['transparent acrylic', 'glass'], ['white plastic', 'plastic']] as const) assert.equal(seen(said).name, name, said);
  const paint = seen('worn cast iron, dark grey-green paint, chipped'); assert.ok(paint.wear! > 0.5 && hsl(paint.color!)[0] > 90 && hsl(paint.color!)[0] < 200);
});
test('what is like another stuff has its own colour all the same, and a wood keeps that of wood', () => {
  for (const [said, name, light] of [['chalk', 'stone', 0.85], ['concrete', 'stone', 0.6], ['plaster', 'stone', 0.8], ['skin', 'wax', 0.6], ['cane', 'wicker', 0.5]] as const) { const q = seen(said); assert.equal(q.name, name, said); assert.ok(q.color && hsl(q.color)[2] > light - 0.12, `${said}: ${q.color?.getHexString()}`); } assert.equal(seen('ash').color, undefined, 'ash is a wood here, and no grey'); assert.equal(seen('painted plaster, blue').name, 'paint'); assert.ok(hsl(seen('painted plaster, blue').color!)[0] > 190);
});
test('silk and satin after their colour are cloth, before a metal or a paint satin is how it shines', () => {
  for (const said of ['gold satin', 'gold silk', 'gold ribbon', 'cream satin', 'burgundy silk', 'red satin ribbon']) assert.equal(seen(said).name, 'silk', said); for (const [said, name] of [['satin nickel', 'nickel'], ['satin black paint', 'paint'], ['velvet ribbon', 'velvet'], ['gold leaf', 'gold'], ['walnut, satin finish', 'walnut']] as const) assert.equal(seen(said).name, name, said);
  assert.ok(Math.abs(hsl(seen('gold satin').color!)[0] - 40) < 12);
});
test('pale stays the colour it was, a number that was said stays that number, and two colours meet where the eye has them', () => {
  const [h, s, l] = hsl(seen('pale yellow enamel').color!); assert.ok(h > 35 && h < 60 && s > 0.4 && l > 0.75, `a pale yellow is yellow: ${h} ${s} ${l}`); const green = hsl(seen('pale green').color!); assert.ok(green[0] > 90 && green[0] < 160 && green[2] > 0.65); assert.ok(hsl(seen('pale blue').color!)[2] > hsl(seen('light blue').color!)[2]);
  for (const [said, hex] of [['light grey plastic #cccccc', 'cccccc'], ['dark charcoal plastic #2a2a2e', '2a2a2e'], ['glossy red enamel #cc1122', 'cc1122']] as const) assert.equal(seen(said).color!.getHexString(), hex, said); const mix = hsl(seen('blue-green enamel').color!); assert.ok(mix[0] > 160 && mix[0] < 210); assert.ok(paler(new THREE.Color('#ffffff')).getHexString() >= 'f0f0f0');
});
test('rust, patina and light are said in words as well, and ridges are not painted on', () => {
  const rusty = seen('rust-streaked cast iron'); assert.equal(rusty.name, 'iron'); assert.ok(rusty.under && rusty.wear! > 0.8); assert.equal(seen('rusted steel').name, 'rust'); const old = seen('bronze with green patina'); assert.equal(old.name, 'bronze'); assert.ok(old.under && old.wear! > 0.8);
  assert.equal(stuffs('x', 'glowing red metal', 'matt', 1).name, 'light'); assert.equal(stuffs('x', 'red-hot iron', 'matt', 1).name, 'light'); assert.notEqual(stuffs('x', 'worn iron', 'matt', 1).name, 'light'); assert.equal(stuffs('x', 'off-white shell, rough ridged exterior', 'matt', 1).pattern, undefined); assert.ok(stuffs('x', 'red and white striped canvas', 'matt', 1).pattern);
  assert.equal(inWords('WORN  Brass', () => undefined, () => true).text, 'worn brass');
});
