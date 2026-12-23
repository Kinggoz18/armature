// The app's own window: a Chromium-family browser already on the machine,
// started in app mode (no tabs, no address bar) on a profile of its own, so the window shares
// nothing with the user's browsing. With no such browser the caller prints the address instead.
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const MAC = ['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser', 'Vivaldi'];
const LINUX = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'];
const WINDOWS = ['Google\\Chrome\\Application\\chrome.exe', 'Microsoft\\Edge\\Application\\msedge.exe', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe'];

/** The browser to show the window in: ARMATURE_APP_BROWSER (a path), else the first one installed. */
export function findWindowBrowser(env: NodeJS.ProcessEnv = process.env, platform: string = process.platform, exists: (p: string) => boolean = existsSync): string | null {
  const given = env.ARMATURE_APP_BROWSER;
  if (given) return exists(given) ? given : null;
  if (platform === 'darwin') return ['/Applications', path.join(env.HOME ?? '', 'Applications')].flatMap(dir => MAC.map(n => `${dir}/${n}.app/Contents/MacOS/${n}`)).find(exists) ?? null;
  if (platform === 'win32') return [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter((d): d is string => !!d).flatMap(dir => WINDOWS.map(n => `${dir}\\${n}`)).find(exists) ?? null;
  return (env.PATH ?? '').split(':').filter(Boolean).flatMap(dir => LINUX.map(n => `${dir}/${n}`)).find(exists) ?? null;
}

/** Open `url` as an app window. Returns the browser's process, or null when there is none to use. */
export function openWindow(url: string, profileDir: string, browser: string | null = findWindowBrowser()): ChildProcess | null {
  if (!browser) return null;
  const child = spawn(browser, [`--app=${url}`, `--user-data-dir=${profileDir}`, '--no-first-run', '--no-default-browser-check', '--window-size=1360,880', '--disable-features=Translate,MediaRouter', '--disable-sync', '--disable-background-networking', '--password-store=basic', '--use-mock-keychain'], { stdio: 'ignore' });
  child.on('error', () => undefined);
  return child;
}
