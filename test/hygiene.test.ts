// The check that keeps private things out of the repository (scripts/hygiene.ts): what it refuses, and what it lets through.
// Anything that would set it off is put together from halves, so this file passes it too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkFile, checkMessage, privateRules } from '../scripts/hygiene.ts';

const rules = (file: string, text = '', words = '', bytes = 10) => checkFile(file, bytes, text, privateRules(words)).map(f => f.rule);

test('keys, addresses and paths on a computer are refused, with the line, and a key is never printed', () => {
  const key = 'sk-' + 'a1B2'.repeat(10);
  assert.deepEqual(checkFile('src/a.ts', 10, `one\nconst k = '${key}'`, []), [{ file: 'src/a.ts', line: 2, rule: 'key', text: '(not shown)' }]);
  assert.deepEqual(rules('a.md', '-----BEGIN ' + 'PRIVATE KEY-----'), ['private key']);
  assert.deepEqual(rules('a.md', 'see /Use' + 'rs/ada/scene'), ['path on a computer']);
  assert.deepEqual(rules('a.md', 'write to somebody' + '@mail.com'), ['e-mail address']);
  assert.deepEqual(rules('a.md', 'npm i @types/node@22.20.7, someone@one.example, a picture@2x.png, /Users/somebody/scene'), []);
});

test('folders and files that must stay out are refused wherever they are, and an example of settings is not', () => {
  for (const f of ['.internal/plan.md', '.armature/x.json', '.artifacts/a.png', '.env', 'src/.env.local', 'a/server.pem', '.github/workflows/ci.yml', 'PROMPT.md']) assert.deepEqual(rules(f), ['must stay out'], f);
  for (const f of ['.env.example', '.github/CODEOWNERS', 'docs/architecture.md', 'src/page/keys.ts']) assert.deepEqual(rules(f), [], f);
  assert.deepEqual(rules('a.png', '', '', 2_000_000), ['too large']);
  assert.deepEqual(rules('public/scenes/2/engine-AB12.js', '', '', 6_000_000), [], 'the built engine of the showcase'); assert.deepEqual(rules('public/scenes/2/engine-AB12.js', '', '', 9_000_000), ['too large']); assert.deepEqual(rules('src/engine-AB12.js', '', '', 6_000_000), ['too large']);
});

test('a copy\'s own words are matched whole and in any case, as patterns between slashes, and in names of files', () => {
  const words = '# a comment\nmoon base\n/\\bQ-\\d{3}\\b/';
  assert.deepEqual(rules('a.md', 'the Moon  Base opens', words), ['private word']); assert.deepEqual(rules('docs/moon-base.md', '', words), ['private word']);
  assert.deepEqual(rules('a.md', 'see Q-042', words), ['private word']); assert.deepEqual(rules('a.md', 'moon bases, Q-42', words), []);
});

test('texts kept word for word are only looked through for keys', () => {
  assert.deepEqual(rules('LICENSE', 'somebody' + '@mail.com'), []); assert.deepEqual(rules('LICENSE', 'sk-' + 'a1B2'.repeat(10)), ['key']);
});

test('a commit message is plain: a known kind, no trailer, nothing private', () => {
  assert.deepEqual(checkMessage('fix(app): keep the picture\n\nIt was lost.\n# a comment of git\'s', []), []);
  assert.deepEqual(checkMessage('feat: a thing\n\nCo-Authored' + '-By: Tool <a@one.example>', []).map(f => f.rule), ['trailer']);
  assert.deepEqual(checkMessage('stuff', []).map(f => f.rule), ['not a Conventional Commit']);
});
