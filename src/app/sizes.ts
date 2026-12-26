// What was asked of a part that is to be made, and what it measures: the claims of a run (page/making) put side by side for the window.
export interface Size { part: string; what: string; /** Where on the part, in millimetres. */ where: string; asked: string; measured: string; ok: boolean }
export interface Sizes { rows: Size[]; /** What else is told of each part: its volume, its thinnest wall, how it stands on a printer's plate, and what a printer would find hard. */ told: { part: string; text: string }[] }
const WORDS: Record<string, string> = { size: 'Overall size', pieces: 'Pieces', hole: 'Hole', gap: 'Gap', wall: 'Wall', fits: 'Fit' };
const nice = (s: string): string => s.replace(/(\d|any) x (?=\d|any)/g, '$1 × ').replace(/\bmm3\b/g, 'mm³').replace(/\bcm3\b/g, 'cm³').replace(/\bmm2\b/g, 'mm²'), big = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function sizesOf(claims: unknown, notes: unknown): Sizes | null {
  const rows: Size[] = []; for (const c of Array.isArray(claims) ? claims : []) {
    const text = String((c as { text?: unknown })?.text ?? ''), detail = String((c as { detail?: unknown })?.detail ?? ''), ok = (c as { ok?: unknown })?.ok === true, plain = /^(size|pieces|hole|gap|wall)\(([^:()]+): (.+)\)$/.exec(text), fits = /^fits\((.+?) in (.+?), ([\d.]+ mm) of play\)$/.exec(text);
    if (fits) { rows.push({ part: fits[1], what: `Fit in ${fits[2]}`, where: '', asked: `${fits[3]} of play`, measured: nice(detail), ok }); continue; } if (!plain) continue;
    const [, kind, part, rest] = plain, at = /^(.+?) at \[([^\]]*)\](?:, along ([xyz]))?$/.exec(rest), asked = at ? at[1] : rest;
    rows.push({ part, what: WORDS[kind], where: at ? `at ${at[2]}${at[3] ? `, along ${at[3]}` : ''}` : '', asked: big(nice(asked)), measured: big(nice(detail.replace(/^it (?:measures|is) /, ''))), ok });
  }
  if (!rows.length) return null; const parts = new Set(rows.map(r => r.part)), told: Sizes['told'] = []; for (const n of Array.isArray(notes) ? notes : []) { const m = /^([^:]+): (.+)$/s.exec(String(n)); if (m && parts.has(m[1]) && !/^\S+ is made of, in mm/.test(String(n))) told.push({ part: m[1], text: big(nice(m[2])) }); }
  return { rows, told };
}
