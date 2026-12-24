// What a sentence says of one person, taken for what has to change in their description.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dressFor, roleOf } from '../src/page/people/role.ts';
import { meaning, meanings, saidOf, whoIsMeant } from '../src/page/meant.ts';
import { asSaid, bearsOn } from '../src/page/people/said.ts';
import { stringKind } from '../src/page/people/strung.ts';

type Spec = Record<string, unknown>;
const anybody: Spec = { look: 'viewer' }, kneels: Spec = { pose: 'kneel', arms: { left: { reach: 'forward', bend: 20 }, right: { reach: 'forward', bend: 20 } }, look: 'viewer', expression: 'smile' }, stands: Spec = { pose: 'stand', arms: { left: { to: 'hip' }, right: { to: 'hip' } }, look: 'viewer', expression: 'thoughtful' }, sits: Spec = { pose: 'sit', on: 'garden-chair', expression: 'surprised', look: 'viewer' };
/** Each sentence, on whom, and what of it is asked for; null for nothing at all. */
const all = (rows: [string, Spec, Spec | null][]): void => { const wrong: string[] = []; for (const [text, on, want] of rows) { const got = asSaid(text, on), a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) wrong.push(`${text}: ${a} and not ${b}`); } assert.deepEqual(wrong, []); };

test('a sentence on the face changes the face and nothing else', () => {
  all([
    ['mouth open wide', sits, { mouth: 'wide open' }], ['his mouth is wide open', sits, { mouth: 'wide open' }], ['opens her mouth', anybody, { mouth: 'open' }], ['lips pressed', anybody, { mouth: 'closed' }], ['yawns', anybody, { mouth: 'wide open' }],
    ['with closed eyes', anybody, { eyes: 'closed' }], ['laughing', anybody, { expression: 'laughing' }], ['cries', anybody, { expression: 'sad' }], ['asleep', anybody, { expression: 'asleep' }], ['smiles warmly at the baby', anybody, { expression: 'smile', look: 'baby' }],
    ['not smiling', anybody, null], ['laughing', { expression: 'laughing' }, null], ['mouth wide open', { mouth: 'wide open' }, null], ['smiles', { expression: 'grin' }, null],
  ]);
});

test('a sentence on the body says how they stand, sit, lie or go', () => {
  all([
    ['on tiptoe', anybody, { pose: 'on tiptoe' }], ['jumps', anybody, { pose: 'jumps' }], ['runs', anybody, { pose: 'run' }], ['kneels on the grass', anybody, { pose: 'kneel' }], ['sits in the garden chair', anybody, { pose: 'sit', on: 'garden chair' }], ['sits in the garden chair', sits, null],
    ['climbs the wall', anybody, { pose: 'climbing', on: 'wall' }], ['sleeping in the armchair', anybody, { expression: 'asleep', pose: 'sit', on: 'armchair' }], ['sits cross-legged on the rug', anybody, { pose: 'cross-legged' }], ['stands beside the table', anybody, null], ['leans back in the chair', { pose: 'sit' }, { pose: 'lying back', on: 'chair' }],
  ]);
});

test('a sentence on the arms says where they are', () => {
  all([
    ['arms crossed', anybody, { arms: { both: { to: 'elbow' } } }], ['hands on hips', stands, null], ['hands on hips', kneels, { arms: { both: { to: 'hip' } } }], ['arms raised in triumph', anybody, { arms: { both: { reach: 'up-out', bend: 22, hand: 'open' } } }], ['waves', anybody, { doing: 'waves' }],
    ['holds a red balloon', anybody, { hold: { right: 'red balloon' } }], ['holds a red balloon', { hold: { right: 'balloon' } }, null], ['carries a basket of apples', anybody, { hold: { both: 'basket of apples' } }], ['reads a book', anybody, { hold: { both: 'open book' } }], ['one arm raised, holding a string', anybody, { arms: { right: { reach: 'up-out', bend: 22, hand: 'open' } }, hold: { right: 'string' } }], ['arms raised out for balance', anybody, { arms: { both: { reach: 'out', bend: 14, hand: 'open' } } }], ['holds a comb in her right hand', anybody, { hold: { right: 'comb' } }],
  ]);
});

test('a deed done with somebody or something names them as the sentence has it', () => {
  all([
    ['arms open, waiting to catch her', kneels, { doing: { what: 'opens arms to', with: 'her' } }], ['hugs her mother', anybody, { doing: { what: 'hugs her mother', with: 'mother' } }], ['points at the map', anybody, { doing: { what: 'points at', at: 'map' } }], ['feeds the ducks', anybody, { doing: { what: 'feeds', at: 'ducks' } }],
    ['cuts the hair of the customer', anybody, { doing: { what: 'cuts hair', at: 'customer' } }], ['leans close to the boy\'s ear', anybody, { doing: { what: 'leans close to ear', at: 'boy' } }], ['whispers to the child', anybody, { doing: { what: 'whispers to the child', with: 'child' } }], ['plays the violin', anybody, { doing: { what: 'plays', with: 'violin' } }], ['gives her mother a flower', anybody, { doing: { what: 'gives', with: 'flower', to: 'mother' } }], ['holds the spoon to the baby\'s mouth', anybody, { doing: { what: 'holds to mouth', with: 'spoon', at: 'baby' } }], ["gently taking an old man's blood pressure at home", anybody, { expression: 'smile', doing: { what: 'checks the pulse at the wrist', at: 'old man' } }], ['carrying a huge roast turkey to the table', { pose: 'stand', doing: { what: 'lift', with: 'platter' } }, { doing: { what: 'carries', with: 'platter' } }], ['taking the reading with concentration', { pose: 'stand', expression: 'thoughtful' }, null], ['howling from his balcony', anybody, { mouth: 'wide open', head: { nod: -15 } }],
    ['rolling a giant snowball to make a snowman', anybody, { doing: { what: 'pushes', at: 'giant snowball' } }],
    ["braiding a young girl's hair on the front step", anybody, { doing: { what: 'braiding hair', at: 'young girl' } }], ['sprays water from a hose at a burning house', anybody, { doing: { what: 'aims the hose', at: 'house' } }], ['watering the garden with a hose', anybody, { doing: { what: 'aims the hose', at: 'garden' } }], ['dancing tango in a square in Argentina', anybody, { doing: 'dancing tango in a square in argentina' }], ['stirring a bubbling cauldron of green potion', anybody, { doing: { what: 'stirring', at: 'cauldron' } }],
    ['hitting a heavy bag', anybody, { doing: { what: 'hitting', at: 'heavy bag' } }], ['throws powder at the boy', anybody, { doing: { what: 'throws', with: 'powder', at: 'boy' } }], ['throwing her cap in the air', anybody, { doing: { what: 'throwing up', with: 'cap' } }], ['holds it steady from behind', anybody, null], ['teaches his granddaughter how to knit', anybody, { doing: { what: 'teaches to knit', with: 'granddaughter' } }], ['floating above the Earth', anybody, { pose: 'floating above the earth' }], ['holds out one finger', anybody, { arms: { right: { reach: 'forward', bend: 46, hand: 'point', palm: 'down' } } }],
    ['reaches for the top shelf', anybody, { doing: { what: 'reaches for', at: 'top shelf' } }], ['sitting on a rock, combing her long hair', anybody, { pose: 'sit', on: 'rock', doing: 'combing hair' }],
    // The same deed was aimed at a number: whom the sentence names it is done to.
    ['examines the boy', { doing: { what: 'examine', at: [0, 0.5, 0] } }, { doing: { what: 'examines', at: 'boy' } }], ['examines the boy', { doing: { what: 'examines', at: 'boy' } }, null],
  ]);
  const steps = asSaid('takes tentative steps toward her kneeling father', stands); assert.equal((steps?.doing as Spec | undefined)?.with, 'father'); assert.equal(steps?.pose, undefined);
});

test('where they look is where the sentence says, before the viewer', () => {
  all([
    ['looks up at the sky', anybody, { look: 'sky' }], ['gazes out of the window', anybody, { look: 'window' }], ['watches the sunset', anybody, { look: 'sunset' }], ['looks at the camera', { look: 'down' }, { look: 'viewer', meets: true }], ['looks down', anybody, { look: 'down' }], ['focuses on her destination', anybody, { expression: 'thoughtful' }],
  ]);
});

test('what is no deed, pose or feeling changes nothing', () => {
  all([['owns a red hat', anybody, null], ['beside the bench', anybody, null], ['has brown hair', anybody, null], ['', anybody, null], ['blue shirt with white buttons', anybody, null], ['the light falls from the left', anybody, null], ['left of the door', anybody, null], ['drives through the arc', anybody, null], ['drives the tractor', anybody, { doing: { what: 'drives', at: 'tractor' } }]]);
});

test('a name or a deed brings what goes with it, and what was said comes first', () => {
  const role = (t: string) => roleOf(t), kinds = (l: unknown[] | null) => (l ?? []).map(x => (typeof x === 'string' ? x : String((x as Spec).kind)));
  assert.equal(role('skier')?.feet, 'skis'); assert.equal(role('plays ice hockey')?.feet, 'skates'); assert.equal(role('roller skating')?.feet, 'rollers'); assert.equal(role('cyclist')?.under?.vehicle, 'bicycle'); assert.equal(role('rides a bicycle')?.under?.vehicle, 'bicycle'); assert.equal(role('surfer')?.under?.make, 'surfboard');
  assert.equal(role('violinist')?.left?.make, 'violin'); assert.equal(role('plays tennis')?.right?.make, 'racket'); assert.equal(role('archer')?.left?.make, 'drawn-bow'); assert.equal(role('juggler')?.at?.make, 'juggling-balls'); assert.equal(role('bus conductor'), null); assert.equal(role('old man'), null); assert.equal(role(''), null);
  // Clothes: all of them when none are said, and only what is missing when some are.
  const ski = role('skier')!; assert.deepEqual(kinds(dressFor(ski, undefined, false, false)), ['jacket', 'trousers', 'boots', 'gloves', 'helmet', 'goggles']); const some = dressFor(ski, [{ kind: 'jacket', color: '#123456' }, 'jeans'], false, false)!; assert.deepEqual(kinds(some), ['jacket', 'jeans', 'boots', 'gloves', 'helmet', 'goggles']); assert.equal((some[0] as Spec).color, '#123456'); assert.equal((some[0] as Spec).padded, true);
  assert.ok(!kinds(dressFor(role('swimmer')!, ['shirt', 'trousers', 'shoes'], true, false)).some(k => /shirt|trousers|shoes/.test(k)), 'nobody swims in a shirt and trousers'); assert.equal(dressFor(role('boxer')!, ['vest', 'shorts', 'boxing-gloves', 'boots'], false, false)?.length, 4); assert.equal(dressFor(ski, false, false, false), null);
});

test('what the body is like is said of somebody and not of a thing', () => {
  for (const [said, spec, is] of [['pregnant', anybody, { belly: 0.8, arms: { right: { to: 'belly' } } }], ['with a pot belly', anybody, { belly: 0.55 }], ['heavily built', anybody, { build: 'heavy' }], ['very thin old', anybody, { build: 'thin' }], ['cuts a thin slice of bread', { doing: { what: 'cuts' } }, { doing: { what: 'cuts', at: 'thin slice of bread' } }], ['lying on her stomach reading a book', { pose: 'lying' }, { pose: 'lying on her stomach reading a book', hold: { both: 'open book' } }], ['paddling out to meet a wave', { pose: 'lying', on: 'board' }, { pose: 'paddling out to meet a wave' }], ['paddles toward incoming wave', { pose: 'lying' }, { pose: 'paddles toward incoming wave' }], ['smiles and waves', anybody, { expression: 'smile', doing: 'smiles and waves' }], ['with one arm in a sling', anybody, { sling: 'left' }], ['his right leg is in plaster', anybody, { plaster: 'right leg' }], ['wearing a patch over his left eye', anybody, { patch: 'left' }], ['missing a front tooth', anybody, { gap: true, expression: 'grin' }], ['with a hunched back', anybody, { stoop: 40 }], ['friendly three eyed', anybody, { expression: 'smile', eyes: { count: 3 } }], ['waving from its flying saucer', anybody, { doing: 'waving from its flying saucer' }]] as [string, Record<string, unknown>, unknown][]) assert.deepEqual(asSaid(said, spec), is, said);
});

test('what a sentence says somebody has on is put on, and what they have already is only given its cloth', () => {
  const worn = (said: string, wear: unknown): unknown => (asSaid(said, { ...anybody, wear }) as { wear?: unknown } | null)?.wear;
  assert.deepEqual(worn('wears a red hat', ['shirt', 'trousers']), ['shirt', 'trousers', { kind: 'hat', color: 'red' }]);
  assert.deepEqual(worn('in a striped apron', [{ kind: 'apron', color: 'white' }]), [{ kind: 'apron', color: 'white', pattern: { kind: 'stripes' } }]);
  assert.deepEqual(worn('sings in a sparkling green dress', [{ kind: 'dress', color: 'green' }]), [{ kind: 'dress', color: 'green', pattern: { kind: 'sequins' } }]);
  assert.deepEqual(worn('stand side by side in white masks', ['scrubs']), ['scrubs', { kind: 'mask', color: 'white' }]);
  for (const said of ['in a blue coat', 'with his hat in his hand', 'by the coat rack', 'with a cap in one hand']) assert.equal(worn(said, [{ kind: 'jacket', color: '#333' }, 'cap']), undefined, said);
});
test('what is said of a thing somebody has is not done by them, and where they are ends before what they do there', () => {
  assert.equal((asSaid('with a tray of cakes about to fly', { pose: 'stand' }) as { pose?: string } | null)?.pose, undefined);
  for (const [said, pose] of [['slipping, with a tray of cakes about to fly', /^slipping$/], ['spinning on one leg', /spinning/], ['trudging home', /trudging/], ['clearing the bar', /clearing/]] as [string, RegExp][]) assert.match(String((asSaid(said, { pose: 'stand' }) as { pose?: string } | null)?.pose), pose, said);
  assert.equal((asSaid('in a black gown seated on the bench', { pose: 'stand' }) as { on?: string } | null)?.on, 'bench');
  assert.deepEqual(asSaid('wiping flour from her face', anybody), { smudge: 'flour', doing: 'wipes face' }); assert.equal((asSaid('playing leapfrog', anybody) as { doing?: unknown } | null)?.doing, undefined);
  assert.deepEqual((asSaid('both arms extended upward', anybody) as { arms?: Record<string, { reach?: string }> } | null)?.arms?.both?.reach, 'up');
});

test('a deed that follows another is the deed, a tool that is struck is no place, and what is written is told apart from what it is written on', () => {
  all([
    ['reaches to take a biscuit', anybody, { doing: { what: 'reaches for', at: 'biscuit' } }], ['reaching out to touch the statue', anybody, { doing: { what: 'touches', at: 'statue' } }],
    ['strikes the wedge with the hammer', { doing: { what: 'strike', with: ['hammer', 'wedge'], at: [0, 1, 0] } }, null], ['painting a symbol onto the banner', anybody, { doing: { what: 'painting', at: 'banner', marks: 'symbol' } }],
    ['with a heavy bag of books', { wear: ['coat'] }, { wear: ['coat', { kind: 'bag', of: 'books' }] }], ['drinking from the spring', anybody, { doing: { what: 'drinks', at: 'spring' } }],
  ]);
});

test('hands that meet are a deed of two, one\'s own hands are not; a rolling pin does not roll; what is waved is in the hand', () => {
  all([
    ['strolling hand in hand', anybody, { doing: { what: 'strolling hand in hand', with: 'each other' } }], ['holds her mother\'s hand', anybody, { doing: { what: 'holds her mother\'s hand', with: 'mother' } }], ['leads the boy by the hand', anybody, { doing: { what: 'leads the boy by the hand', with: 'boy' } }], ['hands clasped in prayer', anybody, { arms: { both: { to: 'together' } } }],
    ['shaking a rolling pin at the boys', anybody, { doing: { what: 'waves', with: 'rolling pin', at: 'boys' } }], ['waves a flag', anybody, { doing: { what: 'waves', with: 'flag' } }], ['shaking her fist at the sky', anybody, { arms: { right: { reach: 'up-forward', bend: 70, hand: 'fist' } } }],
  ]);
});

test('a hand on a chin puts nobody on it, and who has a hand on a rail is at it', () => {
  assert.equal(meaning('the old queen sits watching, hand on chin'), null); assert.equal(meaning('her head on his shoulder'), null); const at = meaning('the captain stands, one hand on the rail'); assert.deepEqual([at?.a, at?.how, at?.b], ['captain stands', 'at', 'rail']);
  const on = meaning('a butterfly on a hand'); assert.deepEqual([on?.a, on?.how, on?.b], ['butterfly', 'on', 'hand']);
});

test('what goes with a trade is added to what was said and changes none of it', () => {
  const kinds = (l: unknown[] | null): string[] | null => l && l.map(x => String((x as { kind?: string }).kind ?? x)); const builder = roleOf('builder')!, cook = roleOf('baker')!;
  const all5 = [{ kind: 't-shirt', color: '#4a5560' }, 'waistcoat', 'jeans', 'hard-hat', 'boots']; assert.deepEqual(kinds(dressFor(builder, all5, false, false)) ?? kinds(all5), kinds(all5)); assert.ok(!kinds(dressFor(cook, ['shirt', 'trousers', 'apron', 'shoes'], false, false))?.includes('chef-jacket')); assert.ok(kinds(dressFor(builder, ['t-shirt', 'jeans', 'boots'], false, false))?.includes('hard-hat'));
});

test('a string of things is known by what hangs on it', () => {
  for (const [said, kind] of [['a garland of marigolds', 'flowers'], ['string of fairy lights', 'lights'], ['bunting', 'flags'], ['paper chain', 'rings'], ['a rosary', 'beads'], ['a string of sausages', 'sausages'], ['a scarf', null], ['a rope', null], ['a bunch of flowers', null]] as [string, string | null][]) assert.equal(stringKind(said), kind, said);
});

test('an arm is held out for what sits on its finger, in its palm or on its wrist', () => {
  assert.deepEqual(bearsOn('outstretched finger', anybody), { arms: { right: { reach: 'forward', bend: 46, hand: 'point', palm: 'down' } } }); assert.deepEqual(bearsOn('left palm', { arms: { right: { to: 'hip' } } }), { arms: { right: { to: 'hip' }, left: { reach: 'forward', bend: 58, hand: 'open', palm: 'up' } } });
  assert.deepEqual(bearsOn('finger', { arms: { right: { reach: 'forward', bend: 25 } } }), { arms: { right: { reach: 'forward', bend: 25, hand: 'point', palm: 'down' } } }); assert.equal(bearsOn('finger', { arms: { right: { reach: 'forward', hand: 'point' } } }), null); assert.equal(bearsOn('shoulder', anybody), null);
});

test('a sentence about several people is about every one of them, by whatever name they go; what is only like a word for people is about nobody', () => {
  const list = [['ole', 'male', 70], ['pia', 'female', 72], ['quin', 'male', 8]].map(([name, sex, age]) => ({ o: name as string, name: name as string, call: 'human', spec: { sex, age } as Spec })), who = (said: string, l = list): string => saidOf(said, w => whoIsMeant(w, l) as never[]).map(q => `${String(q.who)}: ${q.rest}`).join(' | ');
  for (const w of ['hikers', 'ramblers', 'nuns', 'villagers', 'people', 'they']) assert.equal(whoIsMeant(w, list).length, 3, w); for (const w of ['flowers', 'towers', 'papers', 'slippers', 'other', 'under']) assert.equal(whoIsMeant(w, list).length, 0, w); assert.deepEqual(whoIsMeant('boy', list), ['quin']); assert.deepEqual(whoIsMeant('rider', list.slice(0, 1)), ['ole']); assert.deepEqual(whoIsMeant('hiker', list), []);
  assert.equal(who('Three elderly ramblers walking one behind another'), 'ole: elderly | pia: elderly | quin: elderly | ole: walking one behind another | pia: walking one behind another | quin: walking one behind another'); assert.match(who('A long queue of people outside a shop'), /ole: outside a shop.*quin: in a queue/); assert.match(who('A dog chasing a frightened man', list.slice(0, 1)), /ole: runs away in terror/);
});

test('a word for a thing is no deed: a boulder that rolls, a box for a ring, rings of smoke, a bubble that wobbles, hair that hangs down, how somebody looks', () => {
  all([
    ['fleeing from a huge rolling boulder', { pose: 'run' }, { expression: 'worried' }], ['kneeling with a ring box', { pose: 'kneel' }, { hold: { right: 'ring box' } }], ['hair hanging down', anybody, null], ['looking sheepish', anybody, { expression: 'worried' }], ['holds still', anybody, null], ['holds nothing', anybody, null], ['sitting in a circle under a huge tree', { pose: 'cross-legged' }, null], 
    ['blowing an enormous wobbly soap bubble in a park', { doing: 'blowing bubbles' }, null], ['floating on an inflatable ring', { pose: 'lying', on: 'ring' }, null],
  ]);
});

test('what is eaten, drunk, blown, smoked or listened to goes to the face, the one they have in hand before any other; a tongue put out, somebody under a table, a stick that is leaned on', () => {
  all([
    ['biting into an enormous sandwich', { hold: { both: 'sandwich' } }, { doing: { what: 'eats', with: 'sandwich' } }], ['blowing softly into a set of panpipes', anybody, { doing: { what: 'plays', with: 'panpipes' } }], ['puffing smoke rings from a long pipe on his porch', { hold: { right: 'long-pipe' } }, { doing: { what: 'smokes', with: 'long-pipe' } }], ['gulping water', { hold: { right: 'bottle' } }, { doing: { what: 'drinks', with: 'bottle' } }],
    ['listening to a big seashell', anybody, { hold: { right: { part: 'big seashell', to: 'ear' } } }], ['eats lunch', anybody, null], ['with his tongue out', anybody, { tongue: 'out' }], ['hiding under a table with a long lace cloth', { pose: 'sit' }, { under: 'table' }], ['leaning on his spear', anybody, { pose: 'leaning on a stick', hold: { right: 'spear' } }], ['feeding a bottle of milk to a lamb', anybody, { doing: { what: 'feeds', with: 'bottle', at: 'lamb' } }], ['shaking hands across a desk', anybody, { doing: { what: 'shaking hands across a desk', with: 'each other' } }],
    ['striking a match to light the stove', anybody, { doing: { what: 'lights', with: 'match', at: 'stove' } }], ['playing a towering pipe organ', anybody, { doing: { what: 'plays', at: 'pipe organ' } }],
  ]); assert.deepEqual(meanings('A short man reaching for a jar on a high shelf').map(m => [m.a, m.how, m.b]), [['jar', 'on', 'high shelf']]);
});
