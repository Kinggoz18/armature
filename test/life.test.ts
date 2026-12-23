// Animals on legs, read and not drawn: what a description says, in the units and the words people use, and what is made of it. Plain Node: no browser, and the same for every line of the book of animals.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { onMend } from '../src/page/mend.ts';
import { measured } from '../src/page/life/facts.ts';
import { heard, inHeights, natural } from '../src/page/life/said.ts';
import { beast, type Lent } from '../src/page/life/beast.ts';
import { sizeBird, birdSaid } from '../src/page/wings/bird.ts';
import { readFish, fishSaid } from '../src/page/wings/fish.ts';
import { sizeInsect, insectSaid } from '../src/page/wings/insect.ts';
import { makeGeo } from '../src/page/geo/index.ts';

const told: string[] = []; onMend(t => { told.push(t); });
const near = (a: number, b: number, by: number, what: string) => assert.ok(Math.abs(a / b - 1) < by, `${what}: ${a.toFixed(3)} for ${b}`);
/** Shapes that stand for shapes: what is read is asked for, not what is built of it. */
const ball = (): THREE.BufferGeometry => { const g = new THREE.IcosahedronGeometry(1, 2), n = g.getAttribute('position').count; g.setIndex(Array.from({ length: n }, (_, i) => i)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(3 * n).fill(0.5), 3)); return g; };
const lent: Lent = { form: ball, strands: ball, seed: 1, grow: (() => ball()) as Lent['grow'] };
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_t, k) => (/Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true }) }) };

test('from length, height and weight come the head, the trunk and the chest of real animals', () => {
  // Measured on photographs and skeletons, in metres: head, trunk from chest to buttocks, depth of the chest.
  for (const [name, feet, real, head, trunk, deep] of [['wolf', 'paws', { body: 1.25, height: 0.8, weight: 42 }, 0.28, 0.72, 0.34], ['cow', 'cloven', { body: 2.4, height: 1.45, weight: 650 }, 0.52, 1.65, 0.78], ['deer', 'cloven', { body: 2, height: 1.2, weight: 180 }, 0.4, 1.25, 0.55], ['camel', 'pads', { body: 3, height: 1.9, weight: 500 }, 0.5, 1.55, 0.8], ['pig', 'cloven', { body: 1.5, height: 0.75, weight: 150 }, 0.38, 1, 0.45], ['otter', 'paws', { body: 0.7, height: 0.28, weight: 8 }, 0.13, 0.45, 0.15]] as const) {
    const m = measured(name, real, feet, {})!; near(m.head!.length * m.height, head, 0.22, `${name} head`); near(m.torso!.length * m.height, trunk, 0.2, `${name} trunk`); near(m.torso!.deep! * m.height, deep, 0.2, `${name} chest`);
  }
});
test('a size is metres where the facts are, and what was written in shares still is what it was', () => {
  const real = { body: 0.21, height: 0.1, tail: 0.18, weight: 0.32 }, k = measured('squirrel', real, 'claws', {})!, metres = inHeights('squirrel', { real, tail: { shape: 'brush', length: 0.18, thick: 0.075 }, ears: { shape: 'pointed', length: 0.036 } }, k, real) as { tail: { thick: number }; ears: { length: number } };
  near(metres.tail.thick * k.height, 0.075, 0.02, 'tail in metres'); near(metres.ears.length * k.height, 0.036, 0.02, 'ear in metres');
  const cat = { body: 0.5, height: 0.25, tail: 0.3, weight: 4.5 }, c = measured('cat', cat, 'paws', {})!, shares = inHeights('cat', { real: cat, ears: { shape: 'pointed', length: 0.2 }, coat: { kind: 'fur', length: 0.06 } }, c, cat) as { ears: { length: number } }; near(shares.ears.length, 0.2, 0.02, 'ear in shares');
});
test('what is small was measured sitting up, and what stands upright to the top of its head', () => {
  const small = measured('squirrel', { body: 0.2, height: 0.15, weight: 0.3 }, 'claws', {})!; assert.ok(small.height < 0.11, `at the shoulder ${small.height}`);
  const up = measured('kangaroo', { body: 1.3, height: 1.45, weight: 60 }, 'paws', { upright: 58 })!; assert.ok(up.height < 1.1 && up.height > 0.4, `its shoulder would be at ${up.height}`);
});
test('none is none, and the words for what an animal does and wears are understood', () => {
  const h = heard('b', { horns: 'none', mane: false, tail: 'none', pose: 'curled asleep', antlers: undefined }) as { given: Record<string, unknown>; act: string; shut: boolean; curled: boolean };
  assert.equal(h.given.horns, undefined); assert.equal(h.given.mane, undefined); assert.equal(h.given.tail, 'none'); assert.deepEqual([h.act, h.shut, h.curled], ['sleep', true, true]);
  assert.equal(heard('b', { pose: 'howling' }).act, 'howl'); assert.equal(heard('b', { pose: 'kneeling' }).folded, true); assert.equal((heard('b', { nose: 'flat disc' }).given.nose), 'disc'); assert.equal((heard('b', { antlers: { length: 0.9 } }).given.horns as { curve: string }).curve, 'branched');
});
test('hair has the colours hair has; what is made up keeps its own', () => {
  const hue = (c: unknown) => { const q = { h: 0, s: 0, l: 0 }; new THREE.Color(c as string).getHSL(q, THREE.SRGBColorSpace); return q; };
  const red = natural('body "squirrel"', { color: '#c41e3a' }, 'fur').color; assert.ok(hue(red).h * 360 > 12 && hue(red).s < 0.7, `${red}`); assert.equal(natural('body "squirrel"', { color: '#a9542a', paint: { belly: '#f0e8d0' } }, 'fur').color, '#a9542a'); assert.deepEqual(natural('body "x"', { color: '#a9542a', paint: { belly: '#f0e8d0' } }, 'fur').paint, { belly: '#f0e8d0' });
  assert.equal(natural('body "monster"', { color: '#3f7fc4' }, 'fur').color, '#3f7fc4');
});
test('no number makes a bird a ball: a neck or a head "1.1" is a little more than usual', () => {
  const q = sizeBird('puffin', birdSaid('bird "puffin"', { real: { length: 0.29, span: 0.57, weight: 0.38, tail: 0.055, bill: 0.045, leg: 0.03 }, upright: 72, body: { plump: 1.15 }, neck: { hold: 'up', thick: 1.1 }, head: { size: 1.05, wide: 0.95, deep: 1 }, bill: { deep: 0.22, open: 0.35 } } as never)).read, s = q.shape;
  assert.ok(s.neck.thick < 0.6 && s.neck.length > 0.12, `neck ${s.neck.thick} thick, ${s.neck.length} long`); assert.ok(s.head.size < 0.5, `head ${s.head.size}`); assert.ok(s.body.deep < 0.65, `body ${s.body.deep}`); assert.equal(q.bill.open, 0);
});
test('every line of the book of animals is read as it is written, and is short', () => {
  const lines = readFileSync(new URL('../docs-book-animals.txt', import.meta.url), 'utf8').split('\n').map(l => /^ {2}(\S.*?): ((?:const |body|bird|fish|insect).*)$/.exec(l)).filter(m => !!m), thing = () => Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05)), { places: {} }), real = makeGeo(1) as unknown as Record<string, (...a: unknown[]) => unknown>, bad: string[] = [];
  // What is held is made with the real shapes: a call that is not there is found here and not in somebody's build.
  const geo = new Proxy({}, { get: (_t, k: string) => { if (typeof real[k] !== 'function') throw new Error(`geo has no ${k}`); return real[k]; } }), mat = { pbr: () => ({}) };
  assert.ok(lines.length >= 12, `${lines.length} lines`);
  for (const m of lines) {
    told.length = 0; const words = m![1].split(/[\s/]+/).length; if (m![2].length > 450 || words > 14) bad.push(`${m![1]}: ${m![2].length} characters, ${words} words`);
    try { new Function('body', 'bird', 'fish', 'insect', 'part', 'geo', 'mat', 'branch', 'flower', m![2])((id: string, s: never) => { const b = beast(id, s, lent, () => 0); return { places: b.places }; }, (id: string, s: never) => sizeBird(id, birdSaid(`bird "${id}"`, s)), (id: string, s: never) => readFish(id, fishSaid(`fish "${id}"`, s)), (id: string, s: never) => sizeInsect(id, insectSaid(`insect "${id}"`, s)), thing, geo, mat, thing, thing); } catch (e) { bad.push(`${m![1]}: ${(e as Error).message}`); }
    if (told.length) bad.push(`${m![1]}: ${told[0]}`);
  }
  assert.deepEqual(bad, []);
});
test('the page for animals on legs: its own program, and every member and word it names, is read as it is written', () => {
  const page = readFileSync(new URL('../docs-bodies.txt', import.meta.url), 'utf8'), code = page.slice(page.indexOf('const b = body('), page.indexOf('\n  });') + 6), thing = () => Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05)), { places: {} }), bad: string[] = [];
  assert.ok(page.length <= 4600, `${page.length} characters`); assert.match(code, /real:[\s\S]*pattern:/);
  const read = (what: string, spec: unknown) => { told.length = 0; try { beast('beast', spec as never, lent, () => 0); } catch (e) { bad.push(`${what}: ${(e as Error).message}`); } if (told.length) bad.push(`${what}: ${told[0]}`); };
  told.length = 0; new Function('body', 'log', 'nut', code)((id: string, s: never) => { beast(id, s, lent, () => 0); return {}; }, thing(), thing()); if (told.length) bad.push(`the program: ${told[0]}`);
  const real = { body: 1.2, height: 0.75, tail: 0.4, weight: 38 }, after = (k: string, to: RegExp) => (to.exec(page.slice(page.indexOf(k)))?.[1] ?? '').replace(/\([^)]*\)/g, ' ').split(/[\s;,]+/).filter(w => /^[a-z-]+$/.test(w) && w !== 'or' && w !== 'and');
  for (const pose of after("pose: 'stand',", /\/\/ ([\s\S]*?); with/)) read(`pose ${pose}`, { real, pose }); for (const act of ['howl', 'roar', 'yawn', 'call', 'asleep', 'curled', 'curled asleep', 'sit yawn']) read(`pose ${act}`, { real, pose: act });
  for (const shape of after("ears: { shape: 'pointed'", /\/\/ (.*?), or 'none'/)) read(`ears ${shape}`, { real, ears: { shape } }); for (const shape of after("tail: { shape: 'brush'", /\/\/ (.*?), or 'none'/)) read(`tail ${shape}`, { real, tail: { shape } }); for (const coat of after("coat: 'fur'", /\/\/ (.*)/)) read(`coat ${coat}`, { real, coat });
  for (const curve of ['out, then up', 'up', 'out', 'back', 'forward', 'down', 'round', 'twisted', 'branched', 'broad']) read(`horns ${curve}`, { real: { ...real, horn: 0.2 }, horns: { curve, color: '#cfc3ab' } }); read('a horn on the nose', { real: { ...real, horn: 0.2 }, horns: { on: 'nose' } });
  for (const kind of ['hanging', 'upright', 'ruff', 'fringe']) read(`mane ${kind}`, { real, mane: { kind, color: '#3a2a1a' } }); for (const kind of ['scutes', 'plates', 'spines', 'quills', 'shell']) read(`armour ${kind}`, { real, armour: { kind, size: 0.1, color: '#6b5b45', rows: 5 } }); for (const hold of ['spread', 'raised', 'folded']) read(`wings ${hold}`, { real: { ...real, span: 2 }, wings: { hold, color: '#553322' } });
  for (const kind of ['stripes', 'spots', 'rosettes', 'patches', 'net', 'mottle', 'bands']) read(`pattern ${kind}`, { real, pattern: { kind, color: '#221a12', scale: 0.08, amount: 0.4 } }); for (const part of [{ beard: { color: '#eeeeee' } }, { tusks: { color: '#eeeedd' } }, { udder: true }, { whiskers: true }, { nose: 'disc' }, { nose: 'skin' }, { nose: { hold: 'up' } }, { frill: {} }, { mouth: 'open' }, { mouth: 'wide' }, { mouth: 'closed' }]) read(JSON.stringify(part), { real, ...part });
  for (const place of after('// by place:', /by place: (.*)/)) read(`paint ${place}`, { real, paint: { [place]: '#8a6a4a' } });
  assert.deepEqual(bad, []);
});
test('the page for birds: its own program, and every word it names, is read as it is written', () => {
  const page = readFileSync(new URL('../docs-wings.txt', import.meta.url), 'utf8'), code = page.slice(page.indexOf('const b = bird('), page.indexOf('\n  });') + 6), thing = () => Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05)), { places: {} }), bad: string[] = [], real = { length: 0.47, span: 0.95, weight: 0.5, tail: 0.18 };
  assert.ok(page.length <= 4500, `${page.length} characters`); assert.match(code, /real:[\s\S]*paint:/);
  const read = (what: string, spec: Record<string, unknown>) => { told.length = 0; try { sizeBird('bird', birdSaid('bird "bird"', { real, ...spec } as never)); } catch (e) { bad.push(`${what}: ${(e as Error).message}`); } if (told.length) bad.push(`${what}: ${told[0]}`); };
  told.length = 0; new Function('bird', 'branch', 'fish', code)((id: string, s: never) => sizeBird(id, birdSaid(`bird "${id}"`, s)), thing(), thing()); if (told.length) bad.push(`the program: ${told[0]}`);
  const after = (k: string, to: RegExp) => (to.exec(page.slice(page.indexOf(k)))?.[1] ?? '').replace(/\([^)]*\)/g, ' ').split(/[\s;,]+/).filter(w => /^[a-z-]+$/.test(w)), all = (k: string, to: RegExp, least: number, spec: (w: string) => Record<string, unknown>) => { const l = after(k, to); assert.ok(l.length >= least, `${k}: only ${l.join(' ')} found on the page`); for (const w of l) read(`${k} ${w}`, spec(w)); };
  all("pose: 'perched',", /\/\/ (.*?); in the air/, 9, pose => ({ pose })); for (const pose of ['gliding', 'flapping', 'hovering', 'diving', 'landing']) read(`pose ${pose}`, { pose }); all("neck: { hold: 's' }", /\/\/ (.*?);/, 4, hold => ({ neck: { hold } })); all("bill: { shape: 'straight'", /\/\/ (.*?); color/, 7, shape => ({ bill: { shape } }));
  all("legs: { feet: 'perching'", /feet: (perching .*?);/, 5, feet => ({ legs: { feet } })); all("tail: { shape: 'round' }", /\/\/ (.*?) \(a cock/, 6, shape => ({ tail: { shape } })); read('tail train', { tail: { shape: 'train', spread: 200 } }); all("wings: { hold: 'folded'", /\/\/ (.*?); tip/, 4, hold => ({ wings: { hold } })); all("wings: { hold: 'folded'", /; tip: (.*?);/, 4, tip => ({ wings: { tip } }));
  all("crest: { shape: 'swept'", /color \} \((.*?)\);/, 6, shape => ({ crest: { shape } })); all('// upperparts', /\/\/ (upperparts.*)/, 30, k => ({ paint: { [k]: '#8a6a4a' } })); for (const kind of ['bars', 'spots', 'streaks', 'scales', 'speckles', 'tips', 'patches', 'eyes']) read(`pattern ${kind}`, { pattern: { kind, color: '#2a2018', size: 0.07, amount: 0.4, on: ['tail', 'flight'] } });
  for (const part of [{ comb: { points: 5 } }, { wattle: {} }, { bare: ['face'] }, { gloss: { on: ['head', 'back'], color: '#2a4ab0' } }, { bank: 25, pose: 'gliding' }, { head: { flat: 1, brow: 1 } }, { eyes: { color: '#241a14', ring: '#d8b020' } }, { neck: { hackles: 1 } }, { body: { plump: 1.2 } }, { bill: { color: ['#d8481c', '#3a6a9a'], lower: '#d8481c' } }]) read(JSON.stringify(part), part);
  told.length = 0; const q = sizeBird('bird', birdSaid('bird "bird"', { real: { ...real, crest: 0.05, comb: 0.03, wattle: 0.025 } } as never)).read, head = q.facts.head * q.facts.unit; near(q.crest!.length * head, 0.05, 0.02, 'crest in metres'); near(q.comb!.height * head, 0.03, 0.02, 'comb in metres'); assert.deepEqual([...bad, ...told], []);
});
test('the pages for fish and for insects: their own programs, and every word they name, are read as they are written', () => {
  const thing = () => Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05)), { places: {} }), bad: string[] = [], pageOf = (n: string) => readFileSync(new URL(`../docs-${n}.txt`, import.meta.url), 'utf8');
  const words = (page: string, k: string, to: RegExp, least: number): string[] => { const l = (to.exec(page.slice(page.indexOf(k)))?.[1] ?? '').replace(/\([^)]*\)/g, ' ').split(/[\s;,]+/).filter(w => /^[a-z-]+$/.test(w)); assert.ok(l.length >= least, `${k}: only ${l.join(' ')} found on the page`); return l; };
  { const page = pageOf('fins'), code = page.slice(page.indexOf('const f = fish('), page.indexOf('\n  });') + 6), real = { length: 0.6, weight: 3.5 }, read = (what: string, spec: Record<string, unknown>) => { told.length = 0; try { readFish('fish', fishSaid('fish "fish"', { real, ...spec } as never)); } catch (e) { bad.push(`fish ${what}: ${(e as Error).message}`); } if (told.length) bad.push(`fish ${what}: ${told[0]}`); };
    assert.ok(page.length <= 4500, `fish: ${page.length} characters`); told.length = 0; new Function('fish', code)((id: string, s: never) => readFish(id, fishSaid(`fish "${id}"`, s))); if (told.length) bad.push(`the program for fish: ${told[0]}`);
    for (const pose of words(page, "pose: 'swimming'", /\/\/ (.*)/, 6)) read(`pose ${pose}`, { pose }); for (const at of words(page, "mouth: { at: 'front'", /\/\/ (.*?);/, 3)) read(`mouth ${at}`, { mouth: { at } }); for (const gills of ['cover', 'slits', 'none']) read(`gills ${gills}`, { gills }); for (const shape of ['rounded', 'pointed', 'spiny', 'sail', 'ribbon', 'veil', 'blade']) read(`dorsal ${shape}`, { fins: { dorsal: { shape } } }); for (const shape of ['forked', 'crescent', 'rounded', 'square', 'pointed', 'veil', 'fluke', 'whip', 'none']) read(`tail ${shape}`, { tail: { shape } });
    for (const k of words(page, '// back sides', /\/\/ (back sides.*)/, 24)) read(`paint ${k}`, { paint: { [k]: '#8a6a4a' } }); for (const kind of ['bars', 'stripes', 'spots', 'patches', 'net', 'maze', 'speckles', 'eyespot']) read(`pattern ${kind}`, { pattern: { kind, color: '#2a2018', size: 0.05, amount: 0.4 } }); read('a deep one with a bill', { real: { ...real, depth: 0.2, bill: 0.1 }, scales: 'none', whiskers: 4, body: { belly: 1, hump: 1, taper: 1 } }); }
  { const page = pageOf('insects'), code = page.slice(page.indexOf('const i = insect('), page.indexOf('\n  });') + 6), real = { length: 0.03, span: 0.09 }, read = (what: string, spec: Record<string, unknown>) => { told.length = 0; try { sizeInsect('insect', insectSaid('insect "insect"', { real, ...spec } as never)); } catch (e) { bad.push(`insect ${what}: ${(e as Error).message}`); } if (told.length) bad.push(`insect ${what}: ${told[0]}`); };
    assert.ok(page.length <= 4500, `insects: ${page.length} characters`); told.length = 0; new Function('insect', code)((id: string, s: never) => sizeInsect(id, insectSaid(`insect "${id}"`, s))); if (told.length) bad.push(`the program for insects: ${told[0]}`); void thing;
    for (const pose of words(page, "pose: 'standing'", /\/\/ (.*?);/, 5)) read(`pose ${pose}`, { pose }); for (const shape of ['oval', 'round', 'long', 'pointed', 'waisted']) read(`abdomen ${shape}`, { abdomen: { shape } }); for (const shape of ['thread', 'club', 'feather', 'elbow', 'horns']) read(`antennae ${shape}`, { antennae: { shape } }); for (const kind of ['clear', 'scaled', 'shell']) read(`wings ${kind}`, { wings: { kind } }); for (const hold of ['spread', 'raised', 'folded', 'roof', 'open']) read(`wings ${hold}`, { wings: { kind: 'scaled', hold } }); for (const shape of ['rounded', 'pointed', 'tailed', 'narrow', 'broad']) read(`wings ${shape}`, { wings: { shape } });
    for (const k of words(page, '// head face', /\/\/ (head face.*)/, 20)) read(`paint ${k}`, { paint: { [k]: '#8a6a4a' } }); for (const kind of ['bars', 'stripes', 'spots', 'speckles', 'patches']) read(`pattern ${kind}`, { pattern: { kind, color: '#2a2018', amount: 0.4, on: ['abdomen'] } }); for (const kind of ['veins', 'edge', 'edge-spots', 'eyes', 'spots', 'bars', 'patches']) read(`wing pattern ${kind}`, { wings: { kind: 'scaled' }, pattern: { kind, color: '#2a2018', on: ['wings'] } }); for (const shape of ['pincers', 'antlers', 'fangs']) read(`jaws ${shape}`, { jaws: { shape } }); read('every size in metres', { real: { ...real, leg: 0.026, antenna: 0.015, jaw: 0.004, horn: 0.01 }, legs: { pairs: 3 }, jaws: { shape: 'pincers' } }); }
  assert.deepEqual(bad, []);
});
