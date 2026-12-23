// Ports the 20 primitive calibration scenes to the geometry vocabulary: test/acceptance/fidelity/primitive/*.js -> test/acceptance/fidelity/ported/*.js.
//   node scripts/port-primitive.ts              write the ported scenes
//   node scripts/port-primitive.ts --check      fail if ported/ is not what this script writes
//   node scripts/port-primitive.ts --evidence   run both sets and write .artifacts/p7-1-<stamp>/:
//                                               overview and wire sheets before and after, and compare.json
// The port is by rule, not by hand and not by a model: every shapes.* call becomes the geo helper
// that gives the same box, so a scene's layout, relations and shots are untouched and only the
// surface changes (bevelled edges, rounded rims, round outlines, UVs).
//   shapes.box(w, h, d)          geo.box(w, h, d)                 edges bevelled inwards: the same size
//   shapes.cylinder(r, h)        geo.cylinder(r, h)               rims rounded inwards, segments by the size on screen
//   shapes.frustum(rt, rb, h)    geo.lathe of the closed section  [[0, 0], [rb, 0], [rt, h], [0, h]]
//   shapes.lathe(profile)        geo.lathe(profile)
//   shapes.sphere(r)             geo.lathe of a half circle       (exactly 2r across; an SDF sphere is only within a cell of it)
//   shapes.torus(R, t)           geo.lathe of a circle, turned to lie in the XY plane as three's torus does
// A scene that uses a shape with no rule here stops the script: add the rule, do not edit the output.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/host/server.ts';

const dir = path.join(ROOT, 'test/acceptance/fidelity'), from = path.join(dir, 'primitive'), to = path.join(dir, 'ported');

/** The text of a call's arguments, split at top-level commas; `at` is the index just after the opening bracket. */
function callArgs(code: string, at: number): { args: string[]; end: number } {
  const args: string[] = []; let depth = 0, start = at;
  for (let i = at; i < code.length; i++) {
    const c = code[i];
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') { if (depth === 0) { args.push(code.slice(start, i).trim()); return { args, end: i + 1 }; } depth--; }
    else if (c === ',' && depth === 0) { args.push(code.slice(start, i).trim()); start = i + 1; }
    else if (c === "'" || c === '"' || c === '`') { const close = code.indexOf(c, i + 1); if (close < 0) break; i = close; }
  }
  throw new Error('a shapes call is not closed');
}

const HELPERS: Record<string, string> = {
  portedBall: `const portedBall = r => geo.lathe(Array.from({ length: 33 }, (_, i) => [r * Math.sin(Math.PI * i / 32), -r * Math.cos(Math.PI * i / 32)]));`,
  portedRing: `const portedRing = (R, t) => geo.lathe(Array.from({ length: 25 }, (_, i) => [R + t * Math.cos(Math.PI * i / 12), t * Math.sin(Math.PI * i / 12)])).rotateX(Math.PI / 2);`,
};
const RULES: Record<string, (a: string[], need: (helper: string) => void) => string> = {
  box: a => (a.length === 3 ? `geo.box(${a.join(', ')})` : fail(`shapes.box with ${a.length} arguments`)),
  cylinder: a => (a.length === 2 ? `geo.cylinder(${a.join(', ')})` : fail(`shapes.cylinder with ${a.length} arguments (a segment count has no rule)`)),
  frustum: a => (a.length === 3 ? `geo.lathe([[0, 0], [${a[1]}, 0], [${a[0]}, ${a[2]}], [0, ${a[2]}]], { smooth: false })` : fail(`shapes.frustum with ${a.length} arguments`)),
  lathe: a => (a.length === 1 ? `geo.lathe(${a[0]})` : fail(`shapes.lathe with ${a.length} arguments`)),
  sphere: (a, need) => (a.length === 1 ? (need('portedBall'), `portedBall(${a[0]})`) : fail(`shapes.sphere with ${a.length} arguments`)),
  torus: (a, need) => (a.length === 2 ? (need('portedRing'), `portedRing(${a.join(', ')})`) : fail(`shapes.torus with ${a.length} arguments`)),
};
function fail(msg: string): never { throw new Error(`port-primitive: ${msg}; add a rule to scripts/port-primitive.ts`); }

export function port(code: string, name: string): string {
  const helpers = new Set<string>(); let out = '', i = 0;
  for (const h of Object.keys(HELPERS)) if (new RegExp(`\\b${h}\\b`).test(code)) fail(`${name} already uses the name ${h}`);
  for (;;) {
    const m = /\bshapes\.([a-z]+)\(/g; m.lastIndex = i; const hit = m.exec(code);
    if (!hit) { out += code.slice(i); break; }
    const rule = RULES[hit[1]] ?? fail(`${name} uses shapes.${hit[1]}, which has no rule`);
    const { args, end } = callArgs(code, hit.index + hit[0].length);
    // An argument may itself hold a shapes call (none does today): port it too.
    out += code.slice(i, hit.index) + rule(args.map(a => (a.includes('shapes.') ? port(a, name) : a)), h => helpers.add(h));
    i = end;
  }
  // geo joins the names taken from arm.sdk; shapes leaves them, since nothing uses it any more.
  const taken = /const \{([^}]*)\} = arm\.sdk;/.exec(out) ?? fail(`${name} does not take its helpers with const { ... } = arm.sdk;`);
  const names = taken[1].split(',').map(s => s.trim()).filter(s => s && s !== 'shapes');
  const added = [...helpers].sort().map(h => `\n  ${HELPERS[h]}`).join('');
  out = out.replace(taken[0], `const { ${[...names, 'geo'].join(', ')} } = arm.sdk;${added}`);
  if (/\bshapes\b/.test(out)) fail(`${name} still names shapes after the port`);
  return out.replace(/^(\/\/ expect: [^\n]*\n)/, `$1// Ported from primitive/${name} by scripts/port-primitive.ts; do not edit.\n`);
}

const files = readdirSync(from).filter(f => f.endsWith('.js')).sort(), ported = new Map(files.map(f => [f, port(readFileSync(path.join(from, f), 'utf8'), f)]));
const mode = process.argv[2];
if (mode === '--check') {
  const have = existsSync(to) ? readdirSync(to).filter(f => f.endsWith('.js')).sort() : [];
  const stale = files.filter(f => !have.includes(f) || readFileSync(path.join(to, f), 'utf8') !== ported.get(f)), extra = have.filter(f => !files.includes(f));
  if (stale.length || extra.length) { console.error(`ported/ is not what scripts/port-primitive.ts writes: ${[...stale, ...extra.map(f => `${f} (no source)`)].join(', ')}. Run node scripts/port-primitive.ts`); process.exit(1); }
  console.log(`ported/ matches: ${files.length} scenes`);
} else if (mode === '--evidence') {
  const { Harness } = await import('../src/host/harness.ts');
  // Stamped in the owner's time zone, as the other evidence folders are.
  const wat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(new Date()), g = (t: string) => wat.find(p => p.type === t)!.value;
  const stamp = `${g('year')}${g('month')}${g('day')}-${g('hour')}${g('minute')}${g('second')}`, out = path.join(ROOT, '.artifacts', `p7-1-${stamp}`), work = path.join(ROOT, '.armature', `p7-1-run-${stamp}`);
  mkdirSync(out, { recursive: true });
  const h = await Harness.start({ workDir: work }), rows: Record<string, unknown>[] = [];
  try {
    for (const f of files) {
      const id = f.replace(/\.js$/, ''), row: Record<string, unknown> = { scene: id };
      for (const [label, code] of [['before', readFileSync(path.join(from, f), 'utf8')], ['after', ported.get(f)!]] as const) {
        const s = h.session(`${label}-${id}`.slice(0, 40)), r = await s.run(code, { seed: 1 });
        row[label] = { failing: r.gates.filter(g => !g.ok).map(g => g.gate), objects: r.facts?.objects.length ?? 0, triangles: (r.facts?.objects ?? []).reduce((n, o) => n + o.tris, 0), sizes: Object.fromEntries((r.facts?.objects ?? []).map(o => [o.id, o.size.map(v => +v.toFixed(5))])) };
        if (r.facts) for (const kind of ['overview', 'wire'] as const) { const sheet = await s.sheetOf(r.revision, kind); writeFileSync(path.join(out, `${id}-${label}-${kind}.png`), Buffer.from(sheet.png.split(',')[1], 'base64')); }
        await s.close();
      }
      const b = row.before as { failing: string[]; sizes: Record<string, number[]> }, a = row.after as { failing: string[]; sizes: Record<string, number[]> };
      row.newlyFailing = a.failing.filter(g => !b.failing.includes(g));
      row.sizeDiffers = Object.keys(b.sizes).filter(k => !a.sizes[k] || a.sizes[k].some((v, i) => Math.abs(v - b.sizes[k][i]) > 1e-4));
      rows.push(row); console.log(`${id.padEnd(22)} before: ${b.failing.join(', ') || 'all pass'} · after: ${a.failing.join(', ') || 'all pass'}${(row.sizeDiffers as string[]).length ? ` · size differs: ${(row.sizeDiffers as string[]).join(', ')}` : ''}`);
    }
  } finally { await h.stop(); rmSync(work, { recursive: true, force: true }); }
  const bad = rows.filter(r => (r.newlyFailing as string[]).length || (r.sizeDiffers as string[]).length);
  writeFileSync(path.join(out, 'compare.json'), JSON.stringify({ environment: h.environment, scenes: rows, pass: !bad.length }, null, 1));
  console.log(`${rows.length} scenes · ${bad.length ? `FAIL (${bad.map(r => r.scene).join(', ')})` : 'PASS'}\nevidence: ${out}`);
  process.exit(bad.length ? 1 : 0);
} else if (mode === undefined) {
  rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true });
  for (const [f, code] of ported) writeFileSync(path.join(to, f), code);
  console.log(`wrote ${files.length} scenes to ${path.relative(ROOT, to)}`);
} else { console.error('use: node scripts/port-primitive.ts [--check | --evidence]'); process.exit(2); }
