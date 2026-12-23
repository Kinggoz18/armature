// What a sentence says of one person, taken for what has to change in their description.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asSaid } from '../src/page/people/said.ts';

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
    ['cuts the hair of the customer', anybody, { doing: { what: 'cuts hair', at: 'customer' } }], ['leans close to the boy\'s ear', anybody, { doing: { what: 'leans close to ear', at: 'boy' } }], ['whispers to the child', anybody, { doing: { what: 'whispers to the child', with: 'child' } }], ['plays the violin', anybody, { doing: { what: 'plays', with: 'violin' } }], ['gives her mother a flower', anybody, { doing: { what: 'gives', with: 'flower', to: 'mother' } }], ['holds the spoon to the baby\'s mouth', anybody, { doing: { what: 'holds to mouth', with: 'spoon', at: 'baby' } }], ['reaches for the top shelf', anybody, { doing: { what: 'reaches for', at: 'top shelf' } }], ['sitting on a rock, combing her long hair', anybody, { pose: 'sit', on: 'rock', doing: 'combing hair' }],
    // The same deed was aimed at a number: whom the sentence names it is done to.
    ['examines the boy', { doing: { what: 'examine', at: [0, 0.5, 0] } }, { doing: { what: 'examines', at: 'boy' } }], ['examines the boy', { doing: { what: 'examines', at: 'boy' } }, null],
  ]);
  const steps = asSaid('takes tentative steps toward her kneeling father', stands); assert.equal((steps?.doing as Spec | undefined)?.with, 'father'); assert.equal(steps?.pose, undefined);
});

test('where they look is where the sentence says, before the viewer', () => {
  all([
    ['looks up at the sky', anybody, { look: 'sky' }], ['gazes out of the window', anybody, { look: 'window' }], ['watches the sunset', anybody, { look: 'sunset' }], ['looks at the camera', { look: 'down' }, { look: 'viewer' }], ['looks down', anybody, { look: 'down' }], ['focuses on her destination', anybody, { expression: 'thoughtful' }],
  ]);
});

test('what is no deed, pose or feeling changes nothing', () => {
  all([['wears a red hat', anybody, null], ['beside the bench', anybody, null], ['has brown hair', anybody, null], ['', anybody, null], ['blue shirt with white buttons', anybody, null], ['the light falls from the left', anybody, null], ['left of the door', anybody, null]]);
});
