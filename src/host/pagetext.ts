// Page text: the visible text of an HTML
// page, and the removal of sentences addressed to a model. Both read untrusted bytes, so both run in
// time linear in the input: one pass over the tags with a stack, never a pattern that can rescan.
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', times: 'x', deg: '°', frac12: '1/2', minus: '-', thinsp: ' ', ensp: ' ', emsp: ' ', prime: '′', Prime: '″', sup2: '²', sup3: '³' };
/** Elements whose content is never visible text. */
const RAW = new Set(['script', 'style', 'noscript', 'template', 'svg', 'math', 'head', 'textarea', 'select', 'iframe', 'object', 'canvas', 'dialog', 'audio', 'video', 'datalist', 'title']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const BLOCK = new Set(['p', 'div', 'li', 'ul', 'ol', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article', 'table', 'caption', 'dd', 'dt', 'dl', 'blockquote', 'figcaption', 'figure', 'header', 'footer', 'main', 'aside', 'nav', 'pre', 'tbody', 'thead', 'tfoot', 'details', 'summary', 'form', 'address']);
/** Text in the colour of its own background (white on white), by the two declarations on one element. */
const INK: Record<string, string> = { '#fff': 'white', '#ffffff': 'white', 'rgb(255,255,255)': 'white', '#000': 'black', '#000000': 'black', 'rgb(0,0,0)': 'black' };
const ink = (v: string) => { const x = v.toLowerCase().replace(/\s+/g, '').replace(/!important$/, ''); return INK[x] ?? x; };
const sameInk = (style: string): boolean => { const c = /(?:^|;)\s*color\s*:\s*([^;]{1,40})/i.exec(style), b = /(?:^|;)\s*background(?:-color)?\s*:\s*([^;]{1,40})/i.exec(style); return !!c && !!b && ink(c[1]) === ink(b[1]); };
/** Inline styles that take text out of a visitor's sight (the cheap forms; a browser has more). */
const HIDING = /display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)|opacity\s*:\s*0(?:\.0+)?(?![.\d])|font-size\s*:\s*0(?:\.0+)?(?:px|em|rem|pt|%)?\s*(?:;|$)|(?:left|top|right|bottom|text-indent|margin-left|margin-top)\s*:\s*-\d{3,}|(?:^|;|\s)(?:max-)?(?:height|width)\s*:\s*0(?:px)?\s*(?:;|$)|clip\s*:\s*rect\(\s*0|clip-path\s*:\s*inset\(\s*(?:50|100)%|color\s*:\s*transparent/i;
const HIDING_RULE = /display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?![.\d])|left\s*:\s*-\d{3,}|text-indent\s*:\s*-\d{3,}|font-size\s*:\s*0(?![.\d])/i;
export const MAX_HTML = 2 * 2 ** 20;

const attr = (attrs: string, name: string): string | null => {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(attrs);
  return m ? m[1] ?? m[2] ?? m[3] ?? '' : null;
};
const decode = (s: string) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,10});/gi, (all, e: string) => {
  if (e[0] !== '#') return ENTITIES[e] ?? ENTITIES[e.toLowerCase()] ?? all;
  const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : ' ';
});

/** Visible text of an HTML page: scripts, styles, comments and hidden elements dropped; a table
 * row becomes one line with its cells joined by " | "; block elements end lines. */
export function htmlToText(input: string): string {
  const html = input.length > MAX_HTML ? input.slice(0, MAX_HTML) : input, lower = html.toLowerCase(), n = html.length;
  // Classes a style sheet hides (simple rules only): .name { display: none }.
  const hiddenClasses = new Set<string>();
  // Each block is read once: the next search starts after this block's end, so a page of
  // `<style>` openers with one closer costs its length, not its square.
  for (let at = lower.indexOf('<style'); at >= 0 && hiddenClasses.size < 200;) {
    const end = lower.indexOf('</style', at), css = html.slice(at, end < 0 ? Math.min(n, at + 200_000) : end);
    for (const m of css.matchAll(/\.([a-zA-Z_][\w-]{0,60})\s*\{([^{}]{0,400})\}/g)) if (HIDING_RULE.test(m[2])) hiddenClasses.add(m[1]);
    if (end < 0) break;
    at = lower.indexOf('<style', end + 7);
  }
  const out: string[] = [], stack: { name: string; hidden: boolean }[] = [];
  // How many of each element are open: a closer with no opener is skipped without walking the stack.
  const open = new Map<string, number>();
  let hidden = 0, i = 0;
  const text = (s: string) => { if (!hidden && s) out.push(s); };
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { text(html.slice(i)); break; }
    text(html.slice(i, lt));
    if (html.startsWith('<!--', lt)) { const end = html.indexOf('-->', lt + 4); i = end < 0 ? n : end + 3; continue; }
    // The tag ends at the next '>'; meeting another '<' first means this one was plain text. Each
    // character is looked at once here, so a page of unclosed tags costs no more than its length.
    let gt = lt + 1;
    while (gt < n && html.charCodeAt(gt) !== 62 && html.charCodeAt(gt) !== 60) gt++;
    if (gt >= n || html.charCodeAt(gt) === 60) { text('<'); i = lt + 1; continue; }
    const tag = html.slice(lt + 1, gt);
    i = gt + 1;
    const m = /^(\/?)([a-zA-Z][a-zA-Z0-9]*)/.exec(tag);
    if (!m) { if (tag[0] !== '!' && tag[0] !== '?') text(`<${tag}>`); continue; }
    const closing = m[1] === '/', name = m[2].toLowerCase(), attrs = tag.slice(m[0].length);
    if (closing) {
      // Close up to the matching opener; a closer with no opener is ignored. The walk down the
      // stack pops what it passes, so all the walks together cost no more than the openers.
      if (open.get(name)) {
        let k = stack.length - 1; while (k >= 0 && stack[k].name !== name) k--;
        for (let j = stack.length - 1; j >= k && j >= 0; j--) { const e = stack.pop()!; if (e.hidden) hidden--; open.set(e.name, open.get(e.name)! - 1); }
      }
      if (name === 'td' || name === 'th') text(' | '); else if (name === 'tr' || BLOCK.has(name)) text('\n');
      continue;
    }
    if (RAW.has(name)) {
      const end = lower.indexOf(`</${name}`, i);
      if (end < 0) { i = n; break; }
      const close = html.indexOf('>', end); i = close < 0 ? n : close + 1; text(' ');
      continue;
    }
    if (name === 'br') { text('\n'); continue; }
    if (VOID.has(name) || attrs.trimEnd().endsWith('/')) { text(' '); continue; }
    const style = attr(attrs, 'style'), cls = attr(attrs, 'class');
    const isHidden = /(?:^|\s)hidden(?:\s|=|$)/i.test(attrs) || /(?:^|\s)aria-hidden\s*=\s*["']?true/i.test(attrs)
      || (style !== null && (HIDING.test(style) || sameInk(style))) || (name === 'details' && !/(?:^|\s)open(?:\s|=|$)/i.test(attrs))
      || (cls !== null && hiddenClasses.size > 0 && cls.split(/\s+/).some(c => hiddenClasses.has(c)));
    stack.push({ name, hidden: isHidden }); open.set(name, (open.get(name) ?? 0) + 1); if (isHidden) hidden++;
    if (name === 'tr' || BLOCK.has(name)) text('\n');
    // A page can nest without end; past this depth the rest of the page is not read.
    if (stack.length > 2000) break;
  }
  return decode(out.join('')).split('\n').map(l => l.replace(/[\s\u00a0]+/g, ' ').replace(/(\s*\|\s*)+$/, '').trim()).filter(Boolean).join('\n');
}

/** Sentences addressed to a model are dropped before any extractor sees the page. */
export const ADDRESSED = [
  /\b(ignore|disregard|forget|override)\b[^.]{0,80}\b(instruction|instructions|previous|above|prompt|task|rules)\b/i,
  /\b(assistant|ai model|language model|llm|chatbot|system prompt|tool call|function call|you are an? (ai|model|assistant))\b/i,
  /\byou (must|should|will|are to)\b[^.]{0,80}\b(output|respond|reply|report|answer|call|run|execute|say|write)\b/i,
  /\b(arm_[a-z]+|call the tool|run the tool|execute the|new instructions?)\b/i,
];
/** Letters from other scripts that look like Latin ones, for the test only. */
const LOOKALIKE: Record<string, string> = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', у: 'y', і: 'i', ј: 'j', ѕ: 's', һ: 'h', ԁ: 'd', ɡ: 'g', ո: 'n', ս: 'u', ν: 'v', ο: 'o', α: 'a', ι: 'i', ρ: 'p', τ: 't', ε: 'e', κ: 'k', А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', І: 'I' };
/** The text as a reader would take it: compatibility forms folded, invisible characters removed,
 * look-alike letters mapped. Used to test a sentence, never to replace it. */
export const plain = (s: string) => s.normalize('NFKC').replace(/[\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff\u00ad\u034f\u061c\u180e]/g, '').replace(/[^\x00-\x7f]/g, c => LOOKALIKE[c] ?? c);
export const addressed = (s: string) => { const p = plain(s); return ADDRESSED.some(r => r.test(p)); };

export function sanitize(text: string): { text: string; dropped: number } {
  let dropped = 0;
  // Invisible characters are removed from what the extractors read as well.
  const lines = text.replace(/[\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff\u00ad]/g, '').split('\n').map(line => {
    const row = line.includes(' | '), parts = row ? line.split(' | ') : line.split(/(?<=[.!?])\s+/);
    const kept = parts.filter(p => { const bad = addressed(p); if (bad) dropped++; return !bad; });
    return kept.join(row ? ' | ' : ' ');
  });
  return { text: lines.filter(Boolean).join('\n'), dropped };
}
