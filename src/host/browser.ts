// Finds and launches the browser. Order: ARMATURE_BROWSER (a path), Playwright's own
// Chromium if installed, the Chrome for Testing build in Puppeteer's cache, then the
// system Chrome. GPU rendering is the default; `software` requests SwiftShader.
import { chromium, type Browser } from 'playwright';
import { existsSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface BrowserChoice { executablePath?: string; channel?: string; source: string }

export function chooseBrowser(): BrowserChoice {
  const env = process.env.ARMATURE_BROWSER;
  if (env) return { executablePath: env, source: 'ARMATURE_BROWSER' };
  try {
    const p = chromium.executablePath();
    if (p && existsSync(p)) return { executablePath: p, source: 'playwright' };
  } catch { /* not installed */ }
  const cache = path.join(os.homedir(), '.cache/puppeteer/chrome');
  if (existsSync(cache)) {
    for (const dir of readdirSync(cache).sort().reverse()) {
      const app = path.join(cache, dir, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
      const linux = path.join(cache, dir, 'chrome-linux64/chrome');
      for (const p of [app, linux]) if (existsSync(p)) return { executablePath: p, source: `chrome-for-testing ${dir}` };
    }
  }
  return { channel: 'chrome', source: 'system chrome' };
}

export interface Launched { browser: Browser; choice: BrowserChoice; version: string; software: boolean }

export async function launchBrowser({ software = false } = {}): Promise<Launched> {
  const choice = chooseBrowser();
  // Defence in depth behind the per-context network block: no DNS except 127.0.0.1, no QUIC,
  // and WebRTC limited to proxied UDP (there is no proxy, so none).
  const lockdown = ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', '--disable-quic', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'];
  const args = [...lockdown, ...(software ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])];
  const browser = await chromium.launch({ headless: true, executablePath: choice.executablePath, channel: choice.channel, args });
  return { browser, choice, version: browser.version(), software };
}

/** A renderer string is software if it names a software rasteriser. Playwright enables the
 * SwiftShader fallback on every launch, so a lost GPU would otherwise pass silently. */
export const isSoftwareRenderer = (s: string): boolean => /swiftshader|llvmpipe|softpipe|software|warp/i.test(s);
