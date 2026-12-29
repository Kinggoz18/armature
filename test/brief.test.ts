// The production brief: rules decide what is missing; at most five
// questions, most expensive to change first; defaults become assumptions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyBrief, setFields, questions, answer, assumeDefaults, MAX_QUESTIONS, isToMove, saysItMoves } from '../src/shared/brief.ts';

const MARS = 'a human who travels to Mars on a realistic spacecraft';
const mars = (extra: Record<string, unknown> = {}) => setFields(emptyBrief(), {
  request: MARS,
  subjects: [{ id: 'traveller', kind: 'human', given: { attire: 'a spacesuit' } }, { id: 'craft', kind: 'vehicle' }],
  profile: 'desktop-web', fidelity: 'detailed', motion: { scope: 'sequence', seconds: 20 }, ...extra,
});

test('the Mars brief, with device, detail and length from the form, asks the five questions the brief names', () => {
  const qs = questions(mars());
  // In the order the brief's worked example gives them: who, which craft, which moments, how realistic, markings.
  assert.deepEqual(qs.map(q => q.id), ['traveller.who', 'craft.identity', 'moments', 'style', 'craft.markings']);
  for (const q of qs) { assert.ok(q.options.length >= 2 && q.options.length <= 4, q.id); assert.ok(q.options.includes(q.default), q.id); assert.ok(q.why.length > 10); }
});

test('never more than five, in order of what is most expensive to change', () => {
  const b = setFields(emptyBrief(), { request: MARS, subjects: [{ id: 'traveller', kind: 'human' }, { id: 'craft', kind: 'vehicle' }, { id: 'dog', kind: 'animal' }], motion: { scope: 'loop' } });
  const qs = questions(b);
  assert.equal(qs.length, MAX_QUESTIONS);
  assert.deepEqual(qs.map(q => q.impact), [...qs.map(q => q.impact)].sort((a, c) => c - a));
  assert.deepEqual(qs.slice(0, 3).map(q => q.id), ['traveller.who', 'craft.identity', 'dog.species']);
  // Sizes, colours, camera and light are never asked.
  assert.ok(qs.every(q => !/size|colour|color|camera|light/i.test(q.text)));
});

test('answers fill the brief; an invented vehicle is not asked about real markings', () => {
  let b = mars();
  b = answer(b, { 'craft.identity': 'An invented but plausible one', 'traveller.who': 'An adult woman', style: 'Stylised' });
  const ids = questions(b).map(q => q.id);
  assert.deepEqual(ids, ['moments']);
  assert.equal(b.subjects.find(s => s.id === 'craft')!.given.identity, 'An invented but plausible one');
  assert.equal(b.style, 'stylised');
  assert.throws(() => answer(b, { 'nobody.who': 'x' }), /no such question/);
});

test('a phone answer sets the profile only when the form did not', () => {
  const free = setFields(emptyBrief(), { subjects: [{ id: 'lamp', kind: 'object' }] });
  assert.equal(questions(free).find(q => q.id === 'fidelity')!.text, 'How detailed, and for which device?');
  assert.equal(answer(free, { fidelity: 'Light enough for a phone' }).target.profile, 'mobile-web');
  const formed = setFields(free, { profile: 'showcase' });
  assert.equal(questions(formed).find(q => q.id === 'fidelity')!.text, 'How detailed?');
  assert.equal(answer(formed, { fidelity: 'A quick blockout' }).target.profile, 'showcase');
});

test('non-interactive: every open question takes its default and is written down as an assumption', () => {
  const b = assumeDefaults(setFields(emptyBrief(), { request: MARS, subjects: [{ id: 'traveller', kind: 'human' }, { id: 'craft', kind: 'vehicle' }], motion: { scope: 'sequence' } }));
  assert.deepEqual(questions(b), []);
  assert.ok(b.assumptions.length >= 6, b.assumptions.join('\n'));
  assert.ok(b.assumptions.some(a => /Which craft\? Assumed: An invented but plausible one/.test(a)));
  assert.equal(b.source['craft.identity'], 'default');
});

test('mistakes in the brief are loud', () => {
  assert.throws(() => setFields(emptyBrief(), { colour: 'red' }), /unknown field "colour"/);
  assert.throws(() => setFields(emptyBrief(), { subjects: [{ id: 'x' }] }), /kind "undefined": use one of human, vehicle/);
  assert.throws(() => setFields(emptyBrief(), { profile: 'toaster' }), /profile must be one of/);
  assert.throws(() => setFields(emptyBrief(), { subjects: Array.from({ length: 13 }, (_, i) => ({ id: 'a' + i, kind: 'object' })) }), /give 1 to 12 subjects as a list.*13 were given: keep the main things and fold the rest into one "scene" subject/);
});

test('the brief in a model\'s own words (real runs, 2026-12-20): other names for fields and kinds mean what they plainly mean', () => {
  // Every one of these was refused in a real run, one refusal a turn.
  const b = setFields(emptyBrief(), { subjects: [{ id: 'tower', kind: 'building' }, { id: 'monument', kind: 'landmark' }, { id: 'faces', kind: 'sculpture' }, { id: 'gate', kind: 'architecture' }, { id: 'hill', kind: 'terrain' }, { id: 'trees', kind: 'vegetation' }, { id: 'paths', kind: 'ground-feature' }, { id: 'houses', kind: 'building-cluster' }, { id: 'wall', kind: 'wall' }, { id: 'robot', kind: 'robot' }],
    style: 'realistic', detail: 'medium - blocky shapes', device: 'desktop', motion: 'none', description: 'A village on a hill' });
  assert.deepEqual(b.subjects.map(s => s.kind), ['building', 'building', 'object', 'building', 'scene', 'plant', 'scene', 'building', 'building', 'object']);
  assert.deepEqual([b.fidelity, b.target.profile, b.motion.scope, b.request], ['medium', 'desktop-web', 'still', 'A village on a hill']);
  // A request already given is not overwritten by a description; a sentence for the subjects is one scene.
  assert.equal(setFields(emptyBrief(), { request: 'the user\'s words', description: 'the model\'s summary' }).request, 'the user\'s words');
  assert.deepEqual(JSON.parse(JSON.stringify(setFields(emptyBrief(), { subjects: 'Konoha village with blocky graphics' }).subjects)), [{ id: 'scene', kind: 'scene', given: { description: 'Konoha village with blocky graphics' } }]);
  assert.equal(setFields(emptyBrief(), { device: 'phone' }).target.profile, 'mobile-web'); assert.equal(setFields(emptyBrief(), { motion: 'loop' }).motion.scope, 'loop');
  assert.equal(setFields(emptyBrief(), { profile: 'tablet' }).target.profile, 'mobile-web');
  // Whole words, not letters inside other words; a level is taken only when it stands alone or has a remark after it.
  const kinds = (...ks: string[]) => setFields(emptyBrief(), { subjects: ks.map((kind, i) => ({ id: 's' + i, kind })) }).subjects.map(s => s.kind);
  assert.deepEqual(kinds('cathedral', 'street', 'planet', 'carpet', 'location', 'village gate', 'Trees', 'romantic ruin'), ['building', 'scene', 'object', 'object', 'object', 'building', 'plant', 'object']);
  for (const f of ['A quick blockout', 'low-poly', 'photo-real', 'Detailed, for a desktop browser']) assert.equal(setFields(emptyBrief(), { fidelity: f }).fidelity, f);
  assert.equal(setFields(emptyBrief(), { motion: { scope: 'none', seconds: 0 } }).motion.scope, 'still');
  assert.equal(setFields(emptyBrief(), { fidelity: 'High' }).fidelity, 'high'); assert.throws(() => setFields(emptyBrief(), { profile: 'spc' }), /profile must be one of/);
  assert.throws(() => setFields(emptyBrief(), { motion: { scope: 'forever' } }), /motion.scope/);
});

// ---------- found in review ----------
test('the Mars example asks what the brief says it asks', () => {
  // Device and length come from the form.
  const b = setFields(emptyBrief('a human who travels to Mars on a realistic spacecraft'), { subjects: [{ id: 'traveller', kind: 'human' }, { id: 'craft', kind: 'vehicle' }], profile: 'desktop-web', motion: { scope: 'sequence', seconds: 20 } });
  assert.deepEqual(questions(b).map(q => q.id), ['traveller.who', 'craft.identity', 'moments', 'style', 'craft.markings']);
  // What the cap cuts is assumed and written down, never dropped.
  const done = assumeDefaults(b);
  assert.match(done.assumptions.join('\n'), /What does the traveller wear\? Assumed: Clothing that fits the scene\./);
  assert.match(done.assumptions.join('\n'), /How detailed\? Assumed: Detailed\./);
  assert.equal(questions(done).length, 0);
});

test('motion is asked or assumed, a scene is asked about its setting, and an option is not an answer', () => {
  const ask = (request: string, subjects: unknown[]) => questions(setFields(emptyBrief(request), { subjects }));
  // "turns on" responds to a click; "the knight moves" moves: both rank the motion question high, with a fitting default.
  const lamp = ask('a desk lamp that turns on', [{ id: 'lamp', kind: 'product' }]).find(q => q.id === 'motion')!;
  assert.equal(lamp.default, 'Interactive: it responds to clicks');
  const chess = ask('a chess set where the knight moves', [{ id: 'set', kind: 'object' }]);
  assert.equal(chess.find(q => q.id === 'motion')!.default, 'A sequence of moments'); assert.ok(chess.some(q => q.id === 'set.identity'));
  // A still request still records that it is a still.
  const still = assumeDefaults(setFields(emptyBrief('a red vase'), { subjects: [{ id: 'vase', kind: 'product' }] }));
  assert.match(still.assumptions.join('\n'), /Should anything move or respond\? Assumed: A still scene\./);
  const moving = assumeDefaults(setFields(emptyBrief('a desk lamp that turns on'), { subjects: [{ id: 'lamp', kind: 'product' }] }));
  assert.equal(moving.motion.scope, 'interactive'); assert.equal(moving.interactive, true);
  // A scene is asked when it is set and what the camera shows.
  assert.deepEqual(ask('a street', [{ id: 'street', kind: 'scene' }]).map(q => q.id).slice(0, 3), ['style', 'street.setting', 'street.focus']);
  // Answers: an option that asks for a name, an unknown level of detail and a made-up key are refused.
  const b = setFields(emptyBrief('a truck'), { subjects: [{ id: 'truck', kind: 'vehicle' }] });
  assert.throws(() => answer(b, { 'truck.identity': 'A named real one (say which)' }), /asks for more; give the name or the list itself/);
  assert.throws(() => answer(b, { fidelity: 'whatever looks nice' }), /names neither a level of detail/);
  assert.throws(() => answer(b, { 'truck.zzz': 'x' }), /no such question/);
  assert.equal(answer(b, { 'truck.identity': 'A 1965 Ford F-100' }).subjects[0].given.identity, 'A 1965 Ford F-100');
  assert.equal(answer(b, { motion: 'A short loop' }).motion.seconds, 4);
  // Every set of questions stays within five.
  for (const kind of ['human', 'vehicle', 'animal', 'building', 'product', 'plant', 'scene', 'object']) assert.ok(ask('something that moves', [{ id: 'a', kind }, { id: 'b', kind: 'human' }]).length <= 5);
});

test('an asset tier is the budget of one item; delivery names the cameras quality is measured from', () => {
  assert.throws(() => setFields(emptyBrief(), { tier: 'huge' }), /tier must be one of web-item, web-desktop-item, web-planning-item, banner, game-prop, showcase-item/);
  const b = setFields(emptyBrief(), { request: 'a desk lamp', subjects: [{ id: 'lamp', kind: 'product' }], tier: 'web-item', delivery: ['hero', 'detail 2'] });
  assert.equal(b.target.tier, 'web-item'); assert.equal(b.source.tier, 'form'); assert.deepEqual(b.delivery, ['hero', 'detail 2']);
  assert.deepEqual(JSON.parse(JSON.stringify(b)).target, { profile: 'desktop-web', tier: 'web-item' });
  assert.throws(() => setFields(emptyBrief(), { delivery: ['<script>'] }), /delivery: "<script>" is not a camera name/);
  assert.throws(() => setFields(emptyBrief(), { delivery: 'hero' }), /delivery must be a list of strings/);
  // The item's budget is offered only for one thing that is not a scene, and only until it is set.
  const options = (subjects: unknown[], extra: Record<string, unknown> = {}) => questions(setFields(emptyBrief(), { request: 'something', subjects, ...extra })).find(q => q.id === 'fidelity')?.options ?? [];
  const item = 'Detailed, one item for a web catalogue or AR on a phone';
  assert.ok(options([{ id: 'lamp', kind: 'product' }]).includes(item));
  assert.ok(!options([{ id: 'room', kind: 'scene' }]).includes(item)); assert.ok(!options([{ id: 'a', kind: 'product' }, { id: 'b', kind: 'product' }]).includes(item));
  assert.ok(!options([{ id: 'lamp', kind: 'product' }], { tier: 'banner' }).includes(item));
  // Choosing it sets the item's tier and the device together; a tier given outright is never overwritten by an answer.
  const one = setFields(emptyBrief(), { request: 'a lamp', subjects: [{ id: 'lamp', kind: 'product' }] });
  const answered = answer(one, { fidelity: item });
  assert.deepEqual([answered.target.tier, answered.source.tier, answered.target.profile, answered.fidelity], ['web-item', 'answer', 'mobile-web', 'detailed']);
  assert.equal(answer(setFields(one, { tier: 'banner' }), { fidelity: item }).target.tier, 'banner');
  assert.equal(answer(one, { fidelity: 'Detailed, for a desktop browser' }).target.tier, undefined);
  // Ordinary words that end in "ar" set nothing (review, 2026-12-20).
  for (const words of ['Detailed, for a desktop browser: a car', 'Light enough for a phone, something similar', 'Detailed, a guitar on a bar']) assert.equal(answer(one, { fidelity: words }).target.tier, undefined, words);
  assert.equal(answer(one, { fidelity: 'Detailed, for AR on a desktop' }).target.tier, 'web-desktop-item');
});

test('what a request says already is not asked for again', () => {
  const of = (request: string, ...kinds: string[]): string[] => questions(setFields({ ...emptyBrief(request) }, { subjects: kinds.map(kind => ({ id: kind, kind })) })).map(q => q.id);
  const boy = of('A boy in a yellow raincoat rides an elephant along a jungle path.', 'human', 'animal'); assert.ok(!boy.some(id => /^(human|animal)\./.test(id)), boy.join(', ')); assert.ok(of('Somebody walks an animal through the rain.', 'human', 'animal').includes('human.who') && of('Somebody walks an animal through the rain.', 'human', 'animal').includes('animal.species')); assert.ok(!of('A windmill on a hill', 'building').includes('building.identity')); assert.ok(of('A replica of a real station', 'building').includes('building.identity'));
});

test('a sentence that says when it is, or what the weather is, is not put down as a clear day', () => {
  const assumed = (request: string, id = 'scene'): string => assumeDefaults(setFields(emptyBrief(request), { subjects: [{ id, kind: 'scene' }] })).assumptions.join('\n');
  for (const said of ['A man running along a beach at sunset.', 'a rainy street at night', 'a table by candlelight', 'a pier in thick fog', 'a field on a sunny morning', 'a road in a snowstorm']) assert.doesNotMatch(assumed(said), /in what weather/, said);
  assert.doesNotMatch(assumed('a rainy street at night', 'street'), /in what weather/); assert.match(assumed('a bench in a park'), /in what weather\? Assumed: Daytime, clear\./);
});

test('a verb says that something moves, and a noun of the same letters does not', () => {
  const moves = 'A man running along a beach at sunset.|a dog running through a field|Two men walk down a road.|A boy in a yellow raincoat rides an elephant along a path.|a chess set where the knight moves|A train crossing a viaduct in autumn|A boat sailing across a bay|Leaves falling in a park|children flying kites on a hill|A camel galloping over dunes|Make the fish swim|let the ball roll down the ramp|a globe that spins|a door opening slowly|create a film of a man running|a red ball rolls off a table|a surfer riding a wave|A gull soaring over the cliffs|a boy cycling to school|a flower growing from a seed|Birds fly over a field|a man jogging|Two dogs chase a ball|a paper boat drifts and turns in the stream'.split('|');
  const stands = 'a pair of running shoes|a red vase|a desk lamp that turns on|bread rolls on a plate|a playground with swings and a slide|a walking stick by a door|an opening in the rock|the landing of an old staircase|a road running through a desert|a bridge crossing a river|big waves on a rocky shore|a fly on a wall|a ballet dancer|ivy growing up a wall|sunlight falling on a wooden floor|a swimming pool at noon|a rowing boat on the shore|a racing car in a garage|rolling hills with a farm|a flying buttress|a rocking chair on a porch|a garden walk with roses|a shop opening onto a square|a man sitting on a bench|a film of dust on a shelf'.split('|');
  assert.deepEqual(moves.filter(s => !saysItMoves(s)), []); assert.deepEqual(stands.filter(s => saysItMoves(s)), []);
});

test('what the user answered decides whether it moves, before any word of the sentence, and a change decides before that', () => {
  const b = emptyBrief('A man running along a beach'), said = (motion: string) => answer(b, { motion });
  // "A sequence of moments" was put down for him, and he stood there in the middle of a step.
  assert.equal(isToMove(assumeDefaults(b), b.request), true); assert.equal(isToMove(null, b.request), true); assert.equal(isToMove(said('A still scene'), b.request), false); assert.equal(isToMove(said('A short loop'), 'a red vase'), true); assert.equal(isToMove(assumeDefaults(emptyBrief('a red vase')), 'a red vase'), false);
  // "A light switch" is asked about as something to click, and nobody said that it moves.
  assert.equal(isToMove(assumeDefaults(emptyBrief('a light switch on a wall')), 'a light switch on a wall'), false);
  assert.equal(isToMove(said('A still scene'), b.request, 'let him run faster'), true); assert.equal(isToMove(assumeDefaults(b), b.request, 'make it a still picture'), false); assert.equal(isToMove(assumeDefaults(b), b.request, 'give him a red shirt'), true);
});
