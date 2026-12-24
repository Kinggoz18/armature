// The form of each object in a described scene is modelled in a request of its own (src/host/forms.ts): what is asked, what goes into the program, and when it is asked again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changes } from '../src/host/changes.ts';
import { folded, formed, hurtOf, known, type Form } from '../src/host/forms.ts';

const scene = (things: string): string => `export default async function (arm) {
  const { thing, human, look, photo, solve } = arm.sdk;
  look.outdoor({ time: 'noon' });
  human('cook', { holds: 'ladle' });
  ${things}
  photo({ of: 'kettle', touches: ['cook right hand > kettle handle'], shows: ['pail behind kettle'] });
  await solve();
}
`;
const reply = (id: string, build: string, before = ''): string => `KNOWN BY: its spout.\n\n\`\`\`js\n${before}thing('${id}', { real: [1, 1, 1], ${build} });\n\`\`\``;
const change = (code: string, said: string): string => changes(code, `\`\`\`js\n${said}\n\`\`\``).code;

test('a thing that says how it looks gets its form from a request of its own, with the names of what is touched', async () => {
  const asked: string[] = [], made = new Map<string, Form>(), code = scene(`thing('kettle', { real: [0.3, 0.3, 0.2], looks: 'round copper kettle', on: 'stove' });
  thing('pail', { looks: 'tin pail' });
  thing('tap', { parts: [{ rod: 'spout' }] });
  thing('own', { build(g, mat) { g.add(1); } });`);
  const r = await formed(code, { brief: 'a cook lifts a kettle', made, ask: async w => { asked.push(w); return /KETTLE/.test(w) ? reply('kettle', 'build(g, mat) { put(g); }', 'const put = g => g;\n') : reply('pail', 'build: (g, mat) => { g.add(2); }'); } });
  assert.deepEqual([...r.asked].sort(), ['kettle', 'pail']); assert.equal(asked.length, 2);
  const kettle = asked.find(w => /KETTLE/.test(w))!, rest = asked.find(w => !/KETTLE/.test(w))!;
  assert.match(kettle, /round copper kettle/); assert.match(kettle, /\[0\.3, 0\.3, 0\.2\]/); assert.match(kettle, /their names[^\n]*handle/); assert.match(rest, /stand in the background[\s\S]*tin pail/);
  assert.match(r.code, /on: 'stove',\s+build\(g, mat\) \{\s+const put = g => g; put\(g\); \}\s+\}\);/); assert.match(r.code, /looks: 'tin pail',\s+build: \(g, mat\) => \{ g\.add\(2\); \}/);
  assert.match(r.code, /thing\('tap', \{ parts: \[\{ rod: 'spout' \}\] \}\)/); assert.match(r.code, /thing\('own', \{ build\(g, mat\) \{ g\.add\(1\); \} \}\)/);
});

test('a form is made once: a change elsewhere keeps it, other looks have it made anew from what stands, an error is told', async () => {
  const made = new Map<string, Form>(), asked: string[] = []; let n = 0; const ask = async (w: string): Promise<string> => { asked.push(w); return reply('kettle', `build(g, mat) { g.add(${++n}); }`); }, o = { brief: 'a kettle', ask, made };
  const first = (await formed(scene(`thing('kettle', { looks: 'a round kettle', at: [0, 0] });`), o)).code; assert.match(first, /g\.add\(1\)/);
  const shown = folded(first, made); assert.doesNotMatch(shown, /g\.add/); assert.match(shown, /build: 'made'/);
  assert.match((await formed(shown, o)).code, /g\.add\(1\)/); assert.equal(asked.length, 1);
  assert.match((await formed(change(first, "change('kettle', { at: [1, 0] });"), o)).code, /at: \[1, 0\][\s\S]*g\.add\(1\)/); assert.equal(asked.length, 1);
  const r = await formed(change(first, "change('kettle', { looks: 'a tall kettle' });"), o); assert.match(r.code, /g\.add\(2\)/); assert.doesNotMatch(r.code, /g\.add\(1\)/); assert.match(asked[1], /tall kettle/); assert.match(asked[1], /So it stands now[\s\S]*g\.add\(1\)/);
  const hurt = hurtOf(['put right: thing "kettle": build stops at "x is not defined"; what it had made until then is kept']); assert.deepEqual([...hurt.keys()], ['kettle']);
  assert.match((await formed(r.code, { ...o, hurt })).code, /g\.add\(3\)/); assert.match(asked[2], /x is not defined/);
  const again = new Map<string, Form>(); known(r.code, again); assert.equal(again.get('kettle')?.looks, 'a tall kettle');
});

test('an answer that does not compile is asked for once more, and without any the thing is left as it was written', async () => {
  let n = 0; const code = scene(`thing('kettle', { looks: 'a kettle' });`), r = await formed(code, { brief: 'a kettle', made: new Map(), ask: async () => (++n === 1 ? reply('kettle', 'build(g, mat) { g.add(; }') : reply('kettle', 'build(g, mat) { g.add(7); }')) });
  assert.equal(n, 2); assert.match(r.code, /g\.add\(7\)/);
  assert.equal((await formed(code, { brief: 'a kettle', made: new Map(), ask: async () => null })).code, code);
});

test('another version of the scene takes the forms that are there, however it words them; copies share one', async () => {
  const made = new Map<string, Form>(); let n = 0; const o = { brief: 'cups', made, ask: async () => { n++; return reply('cup-', 'build(g, mat) { g.add(5); }'); } };
  const a = await formed(scene('for (let i = 0; i < 3; i++) thing(`cup-${i}`, { looks: \'white cup\', at: [i, 0] });'), o); assert.equal(n, 1); assert.match(a.code, /g\.add\(5\)/);
  const b = await formed(scene('for (let i = 0; i < 4; i++) thing(`cup-${i}`, { looks: \'a plain cup, white\', at: [i, 1] });'), { ...o, loose: true }); assert.equal(n, 1); assert.match(b.code, /g\.add\(5\)/);
});
