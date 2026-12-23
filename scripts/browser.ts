// The pinned browser. Look thresholds hold only on
// the Chromium build the pinned Playwright expects.
//   node scripts/browser.ts            say which browser the harness would use, and whether it is the pinned one
//   node scripts/browser.ts install    download that build (the owner runs this: it is a download of about 170 MB)
import { spawnSync } from 'node:child_process';
import { chooseBrowser } from '../src/host/browser.ts';
import { ROOT } from '../src/host/server.ts';

if (process.argv[2] === 'install') {
  const r = spawnSync('npx', ['playwright', 'install', 'chromium'], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) { console.error('the install did not finish'); process.exit(r.status ?? 1); }
}
const c = chooseBrowser();
console.log(`${c.source === 'playwright' ? 'pinned' : 'NOT pinned'}: ${c.source}\n${c.executablePath ?? `channel ${c.channel ?? 'default'}`}`);
process.exitCode = c.source === 'playwright' ? 0 : 1;
