// Fetching a source page. A link comes
// from a model, so it must never reach this machine or a private network, and its body must never
// be read past the size limit. The address is checked when the socket connects (so a name cannot
// answer public for the check and private for the fetch), redirects are not followed, and the body
// is read as a stream that stops at the limit.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import zlib from 'node:zlib';

/** Every range that is not a public unicast address. */
const blocked = new net.BlockList();
for (const [a, p] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]] as [string, number][]) blocked.addSubnet(a, p, 'ipv4');
for (const [a, p] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8]] as [string, number][]) blocked.addSubnet(a, p, 'ipv6');

/** The eight groups of an IPv6 address, or null. Accepts a dotted IPv4 tail and a zone id. */
function groups(ip: string): number[] | null {
  let s = ip.split('%')[0];
  const dotted = /^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(s);
  if (dotted) { const [a, b, c, d] = dotted.slice(2).map(Number); if ([a, b, c, d].some(x => x > 255)) return null; s = `${dotted[1]}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`; }
  const halves = s.split('::'); if (halves.length > 2) return null;
  const part = (t: string) => (t ? t.split(':').map(x => (/^[0-9a-f]{1,4}$/i.test(x) ? parseInt(x, 16) : NaN)) : []);
  const head = part(halves[0]), tail = halves.length === 2 ? part(halves[1]) : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  const all = [...head, ...Array(Math.max(0, fill)).fill(0), ...tail];
  return all.length === 8 && all.every(x => Number.isInteger(x)) ? all : null;
}

/** True for loopback, private, link-local, multicast, reserved and other non-public addresses, in
 * any spelling: an IPv4 address carried inside an IPv6 one (mapped, compatible) is judged as IPv4. */
export function privateAddress(ip: string): boolean {
  const kind = net.isIP(ip.split('%')[0]);
  if (kind === 4) return blocked.check(ip, 'ipv4');
  if (kind !== 6) return true; // not an address at all: refuse
  const g = groups(ip); if (!g) return true;
  const v4 = `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  // ::ffff:a.b.c.d (mapped), ::ffff:0:a.b.c.d (translated) and ::a.b.c.d (compatible).
  if (g.slice(0, 5).every(x => x === 0) && (g[5] === 0xffff || g[5] === 0)) return g[5] === 0 && g[6] === 0 && g[7] <= 1 ? true : blocked.check(v4, 'ipv4');
  if (g.slice(0, 4).every(x => x === 0) && g[4] === 0xffff && g[5] === 0) return blocked.check(v4, 'ipv4');
  return blocked.check(g.map(x => x.toString(16)).join(':'), 'ipv6');
}

/** The part of a host name that is one site: example.co.uk for a.b.example.co.uk. Without the
 * public suffix list this is a rule of thumb: two labels, or three when the second-level label is
 * a generic one under a country code. Language editions and mirrors of one site share it. */
export function siteOf(host: string): string {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (net.isIP(h.replace(/^\[|\]$/g, '')) || !h.includes('.')) return h;
  const labels = h.split('.'), n = labels.length;
  const generic = ['co', 'com', 'org', 'net', 'ac', 'gov', 'edu', 'or', 'ne', 'go', 'gob', 'mil', 'nom', 'sch'];
  const take = n >= 3 && labels[n - 1].length === 2 && generic.includes(labels[n - 2]) ? 3 : 2;
  return labels.slice(-take).join('.');
}

export interface Fetched { type: string; body: string; bytes: number; truncated: boolean }
export interface GetOptions { timeoutMs: number; maxBytes: number; allowPrivate?: boolean }
const refuse = 'links to this machine or a private network are not fetched';

/** A plain GET of one page: no cookies, no scripts, no redirects, a generic user agent. */
export function getPage(link: string, opts: GetOptions): Promise<Fetched> {
  return new Promise((resolve, reject) => {
    const url = new URL(link);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return reject(new Error('only http and https links'));
    if (url.username || url.password) return reject(new Error('links with credentials are not fetched'));
    const name = url.hostname.replace(/^\[|\]$/g, '');
    // A literal address never goes through a lookup, so it is checked here.
    if (!opts.allowPrivate && (name.toLowerCase() === 'localhost' || name.toLowerCase().endsWith('.localhost') || (net.isIP(name) !== 0 && privateAddress(name)))) return reject(new Error(refuse));
    let done = false, req: http.ClientRequest | null = null;
    const finish = (err: Error | null, value?: Fetched) => { if (done) return; done = true; clearTimeout(timer); req?.destroy(); if (err) reject(err); else resolve(value!); };
    const timer = setTimeout(() => finish(Object.assign(new Error(`timed out after ${opts.timeoutMs / 1000} s`), { name: 'AbortError' })), opts.timeoutMs);
    // Checked at connect time: the address the socket is about to use, every one the name resolves to.
    const lookup: net.LookupFunction = (host, options, cb) => {
      dns.lookup(host, { ...(options as dns.LookupOptions), all: true }, (err, found) => {
        if (err) return cb(err, '', 4);
        const list = found as dns.LookupAddress[];
        if (!opts.allowPrivate && (!list.length || list.some(a => privateAddress(a.address)))) return cb(Object.assign(new Error(refuse), { code: 'EPRIVATE' }), '', 4);
        if ((options as dns.LookupOptions).all) (cb as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
        else cb(null, list[0].address, list[0].family);
      });
    };
    const lib = url.protocol === 'https:' ? https : http;
    try {
      req = lib.request(url, { method: 'GET', lookup, agent: false, headers: { 'user-agent': 'Mozilla/5.0 (compatible; research-reader)', accept: 'text/html,text/plain', 'accept-encoding': 'gzip, identity' } }, res => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) return finish(new Error(`redirected (HTTP ${status}); give the final link`));
        if (status < 200 || status >= 300) return finish(new Error(`HTTP ${status}`));
        // Only a well-formed media type is ever repeated to the builder.
        const type = String(res.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
        if (!/^(text\/(html|plain)|application\/xhtml\+xml)$/.test(type)) return finish(new Error(/^[a-z]+\/[a-z0-9.+-]{1,40}$/.test(type) ? `not a text page (${type})` : 'not a text page'));
        const coding = String(res.headers['content-encoding'] ?? 'identity').trim().toLowerCase();
        let stream: NodeJS.ReadableStream = res;
        if (coding === 'gzip' || coding === 'x-gzip') stream = res.pipe(zlib.createGunzip());
        else if (coding === 'deflate') stream = res.pipe(zlib.createInflate());
        else if (coding === 'br') stream = res.pipe(zlib.createBrotliDecompress());
        else if (coding !== 'identity' && coding !== '') return finish(new Error('the page uses an encoding this reader does not handle'));
        const chunks: Buffer[] = []; let size = 0;
        const end = (truncated: boolean) => finish(null, { type, body: new TextDecoder('utf-8').decode(Buffer.concat(chunks)), bytes: size, truncated });
        // The limit counts decoded bytes as they arrive, so a small compressed body cannot expand in memory.
        stream.on('data', (c: Buffer) => { const room = opts.maxBytes - size; if (c.length >= room) { chunks.push(c.subarray(0, room)); size += room; end(true); } else { chunks.push(c); size += c.length; } });
        stream.on('end', () => end(false));
        stream.on('error', () => finish(new Error('the page could not be decoded')));
      });
      req.on('error', e => finish((e as NodeJS.ErrnoException).code === 'EPRIVATE' ? new Error(refuse) : new Error(`could not be fetched (${String((e as NodeJS.ErrnoException).code ?? 'network error').slice(0, 40)})`)));
      req.end();
    } catch { finish(new Error('could not be fetched')); }
  });
}
