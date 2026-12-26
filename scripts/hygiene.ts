// Keeps private things out of a public repository.
//   node scripts/hygiene.ts              every tracked file (npm run hygiene)
//   node scripts/hygiene.ts --staged     what is about to be committed
//   node scripts/hygiene.ts --msg FILE   a commit message
//   node scripts/hygiene.ts --install    run the last two at every commit in this copy (npm run hooks)
// It looks for keys, e-mail addresses, paths on somebody's computer, folders that must stay out, and very large files.
// A copy that has a folder .internal can add words of its own, one a line, in .internal/private-terms.txt: a plain
// line is matched as a whole word in any case, a line between slashes is a regular expression, # starts a comment.
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import path from 'node:path';

export interface Finding { file: string; line: number; rule: string; text: string }
export type Rule = [name: string, find: RegExp];

const PATHS = /^(\.internal|internal|\.armature|\.artifacts|\.claude|\.cursor|notes|planning|scratch)(\/|$)|(^|\/)\.env(\.(?!example$).*)?$|\.(pem|key|p12|pfx|sqlite3?|db)$|(^|\/)id_(rsa|ed25519|ecdsa)|(^|\/)(PROMPT\.md|\.cursorrules|\.DS_Store)$|\.mdc$|^\.github\/workflows\/|^node_modules/i;
const SECRETS: Rule[] = [
  ['key', /\bsk-[A-Za-z0-9_-]{24,}|\bAIza[0-9A-Za-z_-]{35}\b|\b(AKIA|ASIA)[0-9A-Z]{16}\b|\b(gh[pousr]|github_pat)_[A-Za-z0-9_]{20,}|\bxox[abprs]-[A-Za-z0-9-]{10,}|\bhf_[A-Za-z0-9]{30,}/],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];
const PERSONAL: Rule[] = [
  ['path on a computer', /(\/Users\/|\/home\/|[A-Z]:\\Users\\)(?!(?:x|you|name|somebody)\b)[A-Za-z0-9._-]+|\/private\/(tmp|var)\/|\/var\/folders\//],
  ['e-mail address', /[A-Za-z0-9._%+-]+@(?!\d+x\.)(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}\b/],
];
const NOTES: Rule[] = [['unfinished note', new RegExp(`\\b(${['TO' + 'DO', 'FIX' + 'ME', 'XX' + 'X'].join('|')})\\b`)]];
/** Addresses that belong to nobody: the reserved example names, and the handles in package and import names. */
const NOBODY = /@(?:[A-Za-z0-9-]+\.)*(example\.(com|org|net)|[a-z-]+\.(example|test|invalid|localhost))\b/;
const BINARY = /\.(png|jpe?g|webp|avif|gif|ico|woff2?|ttf|wasm|glb|zip|armature)$/i;
/** Kept word for word from elsewhere: only keys are looked for. */
const VERBATIM = /^(LICENSE|CODE_OF_CONDUCT\.md|package-lock\.json|vendor\/.*)$/;
const LARGEST = 1_000_000;
/** The showcase's scenes share one built file with the whole kit in it, about six megabytes; its script writes it under this name. */
const ENGINE = /^public\/scenes\/(?:[\w-]+\/)?engine-[\w-]+\.js$/, ENGINE_LARGEST = 8_000_000;

export function privateRules(text: string): Rule[] {
  return text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => {
    const re = /^\/(.+)\/(i?)$/.exec(l);
    return ['private word', re ? new RegExp(re[1], re[2]) : new RegExp(`(?<![A-Za-z0-9])${l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s_-]+')}(?![A-Za-z0-9])`, 'i')];
  });
}
const scan = (file: string, text: string, rules: Rule[]): Finding[] => text.split('\n').flatMap((l, i) => rules.flatMap(([rule, find]) => {
  const m = find.exec(l); return m && !(rule === 'e-mail address' && NOBODY.test(m[0])) ? [{ file, line: i + 1, rule, text: rule === 'key' ? '(not shown)' : m[0].slice(0, 80) }] : [];
}));

export function checkFile(file: string, bytes: number, text: string | null, words: Rule[]): Finding[] {
  const out: Finding[] = [];
  if (PATHS.test(file)) out.push({ file, line: 0, rule: 'must stay out', text: file });
  const most = ENGINE.test(file) ? ENGINE_LARGEST : LARGEST; if (bytes > most) out.push({ file, line: 0, rule: 'too large', text: `${bytes} bytes, the most is ${most}` });
  out.push(...scan(file, file, words).map(f => ({ ...f, line: 0 })));
  if (text === null || BINARY.test(file)) return out;
  return [...out, ...scan(file, text, VERBATIM.test(file) ? SECRETS : [...SECRETS, ...PERSONAL, ...NOTES, ...words])];
}

export function checkMessage(message: string, words: Rule[]): Finding[] {
  const text = message.split('\n').filter(l => !l.startsWith('#')).join('\n'), first = text.trim().split('\n')[0] ?? '', file = 'commit message';
  const out = scan(file, text, [...SECRETS, ...PERSONAL, ...words, ['trailer', /^\s*(co-authored-by|signed-off-by|made-with|generated-by|assisted-by)\s*:/i]]);
  if (!/^(feat|fix|refactor|perf|test|docs|build|chore|style|revert)(\([a-z0-9._/-]+\))?!?: \S|^(Merge|Revert) /.test(first)) out.push({ file, line: 1, rule: 'not a Conventional Commit', text: first.slice(0, 80) });
  return out;
}

function main(args: string[]): void {
  const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64 * 2 ** 20 }), root = git('rev-parse', '--show-toplevel').trim(), common = path.resolve(git('rev-parse', '--git-common-dir').trim());
  if (args[0] === '--install') {
    const hooks = path.join(common, 'hooks'); mkdirSync(hooks, { recursive: true });
    for (const [name, how] of [['pre-commit', '--staged'], ['commit-msg', '--msg "$1"']]) {
      const at = path.join(hooks, name), mine = '# Armature: scripts/hygiene.ts';
      if (existsSync(at) && !readFileSync(at, 'utf8').includes(mine)) { console.error(`${name}: there is a hook already, so it is left alone. Add this line to it: node scripts/hygiene.ts ${how}`); process.exitCode = 1; continue; }
      writeFileSync(at, `#!/bin/sh\n${mine}\nexec node "$(git rev-parse --show-toplevel)/scripts/hygiene.ts" ${how}\n`); chmodSync(at, 0o755); console.log(`${name}: in place`);
    }
    return;
  }
  // A second working copy (git worktree) has no .internal, so the main one's is read.
  const list = [root, path.dirname(common)].map(d => path.join(d, '.internal', 'private-terms.txt')).find(f => existsSync(f)), me = userInfo().username;
  const words = privateRules([list ? readFileSync(list, 'utf8') : '', me.length > 5 && !/^(runner|ubuntu|admin)/.test(me) ? me : ''].join('\n'));
  let found: Finding[];
  if (args[0] === '--msg') found = checkMessage(readFileSync(args[1], 'utf8'), words);
  else {
    const staged = args[0] === '--staged', files = git(...(staged ? ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'] : ['ls-files', '-z'])).split('\0').filter(Boolean);
    found = files.flatMap(f => {
      const at = path.join(root, f), bytes = staged ? Number(git('cat-file', '-s', `:${f}`)) : existsSync(at) ? statSync(at).size : 0;
      return checkFile(f, bytes, BINARY.test(f) ? null : staged ? git('show', `:${f}`) : existsSync(at) ? readFileSync(at, 'utf8') : null, words);
    });
    console.log(`hygiene: ${files.length} files looked at${list ? ', with this copy\'s own words' : ''}`);
  }
  for (const f of found) console.error(`hygiene: ${f.file}${f.line ? `:${f.line}` : ''}: ${f.rule}: ${f.text}`);
  if (found.length) { console.error(`hygiene: ${found.length} to put right, then commit again`); process.exitCode = 1; } else console.log('hygiene: nothing private found');
}
if (import.meta.main ?? process.argv[1] === import.meta.filename) main(process.argv.slice(2));
