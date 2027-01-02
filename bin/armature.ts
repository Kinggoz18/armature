#!/usr/bin/env node
// The Armature command line: the app, the MCP server, the HTTP facade, tool schemas, the model
// probe, the built-in driver, exports and the evaluation. `armature help` lists them.
import { parseArgs } from 'node:util';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/host/server.ts';

import { assetLine } from '../src/shared/asset.ts';
import { deepCost, tooSmall } from '../src/shared/deep.ts';
import { wholePng } from '../src/host/png.ts';

const HELP = `armature <command>
  app [--port N] [--no-window]         the Armature app: build scenes with any model, in its own window
  mcp                                  the MCP server over stdio (what an MCP client starts)
  serve [--port N]                     the same tools over HTTP on this machine; prints the address and a token
  schemas --shape anthropic|openai|gemini|json     tool definitions for a hand-rolled API loop
  doctor --model <model>               probe a model (tool calls, schema, vision, context) and write its tier profile
  run --model <model> --brief <text or @file>      build one brief with the built-in driver
      [--reference <picture.png>] [--tier T0|T1|T2|T3] [--critic <model>] [--max-turns N] [--max-minutes N] [--max-tokens N]
      [--deep]  a stronger build, off unless asked for: five first versions with the best built on, more than twice the rounds (${deepCost()})
      [--way free|guided]  free: the model writes its own three.js and is given its picture and what was measured; guided: it describes
      the scene in the kit's calls. By itself strong models go the free way and all others the guided one
      [--clip <film>]  something in the scene is to move as the body in this clip does; [--reader <model>] reads it, where the model
      that builds cannot point at joints closely enough; [--from s] [--to s] [--who <words>] as below
      [--asset <file>]  a model or a picture that is to be used in the scene; several with commas between them
      [--seed N] [--export] [--session id]
  run --model <model> --session <id> --change <text or @file>     change a scene that stands: only what you say, the rest is kept
  movement <film> --model <model>      read how the body in a clip moves, and keep it for every scene: move: { like: '<name>' }
      A film (mp4, mov, webm, gif) or a folder of pictures (--fps N), of a person, or of an animal on four legs from the side. The
      moments that are read go to the model and nowhere else. Use clips you may use; only the movement is taken over, not the looks
      [--from s] [--to s]  the part that is meant  [--who <words>] which body  [--name <name>]  [--moments N] (24)
      [--session <id>]  keep it with this scene only
  movement                             the movements that are kept
  asset <file> [--name <name>]         bring in a 3D model (glb, gltf, fbx, obj, stl, ply) or a picture (png, jpg) for every scene, or for
      one with --session <id>; a model is told of those that came with its scene and those its request names, and can place, paint, cut,
      reshape, rig and move them  [--licence <words>] [--author <name>] [--source <address>]
  asset                                what was brought in
  export --session <id> [--allow-failing]          write scene.html, scene.mjs and scene.glb for a session
      [--format html,module,glb,stl,3mf]  only these; stl and 3mf are files to print or mill it from, in millimetres
      [--of <part>] [--longest <mm>]  which part of the scene, and how long its longest side is to be where the scene does not say
  export --session <id> --whole <file.armature>    write the whole scene, with its history, as one Armature file
  import <file or folder> [--title <title>]        bring in an Armature file, or a scene's folder; it appears in the app
  eval <step> --config <file>          the evaluation pilot: plan, run, project, vote, machine, report (armature eval help)

A model is anthropic:<model>, or openai:<model>@<base-url> for any OpenAI-compatible endpoint
(Ollama: openai:<model>@http://127.0.0.1:11434/v1). A model that is not on this machine is a paid call:
add --allow-hosted. --key-env NAME names the environment variable that holds its key.`;

const stamp = () => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(new Date()); const g = (t: string) => p.find(x => x.type === t)!.value; return `${g('year')}${g('month')}${g('day')}-${g('hour')}${g('minute')}${g('second')}`; };
const safe = (s: string) => s.replace(/[^a-z0-9.]+/gi, '-').replace(/^-|-$/g, '').slice(0, 80);
const profileFile = (model: string) => path.join(ROOT, '.armature', 'profiles', `${safe(model)}.json`);
const fail = (msg: string): never => { process.stderr.write(`armature: ${msg}\n`); process.exit(2); };

const [command, ...rest] = process.argv.slice(2);
const { values: v, positionals } = parseArgs({ args: rest, allowPositionals: true, options: {
  port: { type: 'string' }, shape: { type: 'string' }, format: { type: 'string' }, of: { type: 'string' }, longest: { type: 'string' }, model: { type: 'string' }, brief: { type: 'string' }, change: { type: 'string' }, tier: { type: 'string' }, critic: { type: 'string' },
  'key-env': { type: 'string' }, 'critic-key-env': { type: 'string' }, 'allow-hosted': { type: 'boolean' }, deep: { type: 'boolean' }, way: { type: 'string' }, reference: { type: 'string' }, 'max-turns': { type: 'string' }, 'max-minutes': { type: 'string' }, 'max-tokens': { type: 'string' },
  seed: { type: 'string' }, export: { type: 'boolean' }, session: { type: 'string' }, 'allow-failing': { type: 'boolean' }, out: { type: 'string' }, 'context-tokens': { type: 'string' },
  asset: { type: 'string' }, licence: { type: 'string' }, author: { type: 'string' }, source: { type: 'string' }, clip: { type: 'string' }, reader: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' }, who: { type: 'string' }, name: { type: 'string' }, moments: { type: 'string' }, fps: { type: 'string' },
  whole: { type: 'string' }, title: { type: 'string' }, config: { type: 'string' }, 'no-window': { type: 'boolean' }, limit: { type: 'string' }, briefs: { type: 'string' }, roles: { type: 'string' }, conditions: { type: 'string' },
} });
const seconds = (name: string): number | undefined => { const x = (v as Record<string, unknown>)[name]; if (x === undefined) return undefined; const n = Number(x); return Number.isFinite(n) && n >= 0 ? n : fail(`--${name} is a time in seconds`); };
/** The movement in a clip, read by a model; what goes on is said as it goes. */
async function reading(host: import('../src/host/tools.ts').Host, file: string, model: string): Promise<{ movement: import('../src/shared/clip/movement.ts').Movement; strip: string }> {
  const { makeClient, parseModel } = await import('../src/host/models.ts'), { readMovement } = await import('../src/host/movement.ts'), h = await host.harness(); let last = '';
  const r = await readMovement({ client: makeClient(parseModel(model, v['key-env']), { allowHosted: v['allow-hosted'] }), browser: await h.plainBrowser(), file, eyes: h.eyes(), from: seconds('from'), to: seconds('to'), who: v.who, name: v.name, moments: number('moments'), fps: number('fps'), log: e => { if (e.event === 'part') { const line = e.text ? String(e.text) : `${e.round} of ${e.of} moments marked`; if (line !== last) console.log(`  ${last = line}`); } } });
  for (const t of r.told) console.log(`  note: ${t}`); console.log(`  read in ${r.seconds.toFixed(0)} s, ${r.usage.turns} requests, ${r.usage.input} tokens in, ${r.usage.output} out`); return r;
}
const number = (name: string) => { const x = (v as Record<string, unknown>)[name]; if (x === undefined) return undefined; const n = Number(x); return Number.isFinite(n) && n > 0 ? n : fail(`--${name} must be a positive number`); };

try {
  if (command === 'mcp') { (await import('../src/host/mcp.ts')).serve(); }
  else if (command === 'serve') {
    const { createHost } = await import('../src/host/tools.ts'), { startFacade } = await import('../src/host/http.ts');
    const host = createHost(), f = await startFacade(host, { port: number('port') });
    console.log(`armature tools at ${f.url}\ntoken: ${f.token}\nGET /tools?shape=anthropic|openai|gemini · POST /tools/<name> · send Authorization: Bearer <token>`);
    const stop = async () => { await f.close(); await host.stop(); process.exit(0); };
    process.on('SIGINT', stop); process.on('SIGTERM', stop);
  } else if (command === 'schemas') {
    const { createHost, createTools, toolSchemas } = await import('../src/host/tools.ts');
    const shape = v.shape ?? 'json'; if (!['anthropic', 'openai', 'gemini', 'json'].includes(shape)) fail('--shape is anthropic, openai, gemini or json');
    console.log(JSON.stringify(toolSchemas(createTools(createHost()), shape as 'json'), null, 2));
  } else if (command === 'doctor') {
    const { makeClient, parseModel, modelLabel } = await import('../src/host/models.ts'), { doctor, profileText } = await import('../src/host/doctor.ts');
    const spec = parseModel(v.model ?? fail('--model is required'), v['key-env']), client = makeClient(spec, { allowHosted: v['allow-hosted'] });
    const { chooseBrowser } = await import('../src/host/browser.ts'), browser = chooseBrowser();
    console.log(`browser: ${browser.source}${browser.source === 'playwright' ? ' (pinned)' : ' (not pinned: look measures are reported, not gated; node scripts/browser.ts install)'}`);
    console.log(`probing ${modelLabel(spec)} (about 35 short calls)`);
    const profile = await doctor(client, { log: line => console.log(` ${line}`) });
    const out = path.join(ROOT, '.artifacts', `doctor-${stamp()}`); mkdirSync(out, { recursive: true }); mkdirSync(path.dirname(profileFile(profile.model)), { recursive: true });
    writeFileSync(path.join(out, 'profile.json'), JSON.stringify(profile, null, 2)); writeFileSync(profileFile(profile.model), JSON.stringify(profile, null, 2));
    console.log(`\n${profileText(profile)}\nprofile: ${profileFile(profile.model)}\nevidence: ${out}`);
  } else if (command === 'run') {
    const { makeClient, parseModel, modelLabel } = await import('../src/host/models.ts'), { createHost } = await import('../src/host/tools.ts'), { drive } = await import('../src/host/driver.ts');
    const spec = parseModel(v.model ?? fail('--model is required'), v['key-env']);
    const words = (t: string) => (t.startsWith('@') ? readFileSync(t.slice(1), 'utf8').trim() : t.trim()), change = v.change === undefined ? undefined : words(v.change) || fail('--change says what is to be different, in words or as @file');
    // A change starts from a scene that is there: its first request is kept beside it, and the app may have gone back to an earlier revision of it.
    const sceneDir = path.join(process.env.ARMATURE_WORKDIR ?? path.join(ROOT, '.armature'), 'sessions', v.session ?? ''), kept = (file: string) => (v.session && existsSync(path.join(sceneDir, file)) ? JSON.parse(readFileSync(path.join(sceneDir, file), 'utf8')) as Record<string, unknown> : null);
    if (change && (!v.session || !/^[a-z0-9-]{1,40}$/.test(v.session) || !existsSync(path.join(sceneDir, 'revisions')))) fail('--change needs --session with the id of a scene that is there');
    const brief = v.brief !== undefined ? words(v.brief) : (change && String(kept('app.json')?.brief ?? kept('brief.json')?.request ?? '')) || fail('--brief is required: the request in words, or @file');
    const saved = existsSync(profileFile(modelLabel(spec))) ? JSON.parse(readFileSync(profileFile(modelLabel(spec)), 'utf8')) as { tier: string; context?: { tokens: number | null } } : null;
    const tier = v.tier ?? saved?.tier ?? fail(`no tier for ${modelLabel(spec)}: run "armature doctor --model ..." first, or pass --tier T0|T1|T2|T3`);
    if (!['T0', 'T1', 'T2', 'T3'].includes(tier)) fail('--tier is T0, T1, T2 or T3');
    const client = makeClient(spec, { allowHosted: v['allow-hosted'] });
    const critic = v.critic ? makeClient(parseModel(v.critic, v['critic-key-env']), { allowHosted: v['allow-hosted'] }) : null;
    if (tier === 'T3' && !critic && !process.env.ARMATURE_CRITIC) fail('tier T3 needs a critic model: --critic <model>');
    const out = v.out ?? path.join(ROOT, '.artifacts', `run-${stamp()}`), host = createHost({ critic: critic ?? undefined });
    const images: string[] = [], session = v.session ?? `run-${stamp()}`;
    if (v.reference) {
      const png = existsSync(v.reference) ? readFileSync(v.reference) : fail(`--reference: there is no file ${v.reference}`); if (!wholePng(png)) fail('--reference must be a whole PNG picture of at most 4 MB');
      const s = (await host.harness()).session(session); mkdirSync(s.referencesDir(), { recursive: true }); writeFileSync(path.join(s.referencesDir(), `${s.references().length + 1}.png`), png); images.push(png.toString('base64'));
    }
    const clipped = v.clip ? await reading(host, path.resolve(v.clip), v.reader ?? v.model!).catch(async e => { await host.stop(); throw e; }) : null; if (clipped) (await host.harness()).session(session).saveMovement(clipped.movement, clipped.strip);
    for (const f of (v.asset ?? '').split(',').map(x => x.trim()).filter(Boolean)) { const { info } = await (await host.harness()).session(session).bringIn(path.resolve(f), { licence: v.licence, author: v.author, source: v.source }).catch(async e => { await host.stop(); throw e; }); console.log(`brought in ${assetLine(info, false)}`); }
    if (v.deep) { const low = tooSmall(number('max-tokens') ?? 2_000_000, number('max-turns') ?? 100); console.log(`deep build: ${deepCost()} of an ordinary one${low ? `\n${low} --max-tokens and --max-turns set the limits.` : ''}`); }
    console.log(`${modelLabel(spec)} at tier ${tier}${v.tier ? '' : ' (from its doctor profile)'} · evidence: ${out}`);
    // A local model's context is small: keep the conversation inside what the doctor measured.
    const contextTokens = number('context-tokens') ?? (spec.api === 'openai' ? Math.max(4000, Math.round((saved?.context?.tokens ?? 14000) * 0.8)) : undefined);
    try {
      const at = change ? kept('app.json')?.current : undefined; if (typeof at === 'number') { const s = (await host.harness()).session(session); if (s.standing() !== at) await s.revert(at); }
      const r = await drive({ host, client, brief, change, tier: tier as 'T0', session, images, ...(clipped ? { movement: clipped.movement } : {}), seed: number('seed'), export: v.export, deep: v.deep, ...(v.way ? { flow: v.way === 'free' ? 'free' as const : v.way === 'guided' ? 'described' as const : fail('--way is free or guided') } : {}), finishLook: true, seedRequest: true, artifacts: out, contextTokens, budget: { maxTurns: number('max-turns') ?? (v.deep ? 100 : undefined), maxMinutes: number('max-minutes'), maxTokens: number('max-tokens') }, onEvent: line => console.log(line) });
      console.log(`\n${r.passes ? 'COMPLETE: every gate passes' : `NOT COMPLETE (${r.stop}${r.error ? `: ${r.error}` : ''}): ${r.revision ? `${r.empty ? 'the picture is empty, nothing that was asked for can be seen in it; ' : ''}best revision ${r.revision} fails ${r.failing.join(', ')}` : 'nothing ran'}`}\nsession ${r.session} · revision ${r.revision ?? '-'} of ${r.revisions} · ${r.usage.turns} turns · ${r.usage.toolCalls} tool calls (${r.usage.malformedCalls} malformed) · ${r.usage.looks} looks · ${r.usage.input} tokens in, ${r.usage.output} out · ${r.usage.minutes.toFixed(1)} min${r.exportDir ? `\nexport: ${r.exportDir}` : ''}`);
      const app = change ? kept('app.json') : null; if (app && r.revision) writeFileSync(path.join(sceneDir, 'app.json'), JSON.stringify({ ...app, current: r.revision, updated: new Date().toISOString() }));
      process.exitCode = r.passes ? 0 : 1;
    } finally { await host.stop(); }
  } else if (command === 'movement') {
    const { readMovements, keepMovement } = await import('../src/host/harness.ts'), { toldOf } = await import('../src/shared/clip/told.ts'), work = path.resolve(process.env.ARMATURE_WORKDIR ?? path.join(ROOT, '.armature')), dir = v.session ? path.join(work, 'sessions', v.session, 'movements') : path.join(work, 'movements'); if (v.session && !/^[a-z0-9-]{1,40}$/.test(v.session)) fail('--session is the id of a scene');
    if (!positionals.length) { const all = Object.values(readMovements(dir)); console.log(all.length ? all.map(toldOf).join('\n') : 'none are kept yet: armature movement <film> --model <model>'); }
    else {
      if (positionals.length !== 1) fail('name one film, or the folder of its pictures'); const { createHost } = await import('../src/host/tools.ts'), host = createHost();
      try { const r = await reading(host, path.resolve(positionals[0]), v.model ?? fail('--model is required')), f = keepMovement(dir, r.movement, r.strip); console.log(`\n${toldOf(r.movement)}\nkept as ${f}\nhow it was read: ${f.replace(/json$/, 'png')}\nuse it in any program: move: { like: '${r.movement.name}' }`); } finally { await host.stop(); }
    }
  } else if (command === 'asset') {
    const { readAssets, takeIn } = await import('../src/host/assets.ts'), work = path.resolve(process.env.ARMATURE_WORKDIR ?? path.join(ROOT, '.armature')); if (v.session && !/^[a-z0-9-]{1,40}$/.test(v.session)) fail('--session is a scene\'s id'); const dir = v.session ? path.join(work, 'sessions', v.session, 'assets') : path.join(work, 'assets');
    if (!positionals.length) { const l = Object.values(readAssets(dir)); console.log(l.length ? l.map(a => assetLine(a)).join('\n') : 'nothing was brought in yet: armature asset <file>'); }
    else { const { createHost } = await import('../src/host/tools.ts'), host = createHost({ workDir: work }); try { for (const f of positionals) { const { info } = await takeIn(await host.harness(), path.resolve(f), dir, { name: positionals.length === 1 ? v.name : undefined, licence: v.licence, author: v.author, source: v.source }); console.log(`${assetLine(info)}${info.notes.length ? `\n  note: ${info.notes.join('. ')}` : ''}${info.licence ? '' : '\n  no licence was given (--licence): it is said so in every export'}\n  kept in ${dir}`); } } finally { await host.stop(); } }
  } else if (command === 'import') {
    const { entriesAt, importScene } = await import('../src/app/pack.ts'), { titleOf } = await import('../src/app/studio.ts');
    if (positionals.length !== 1) fail('name one Armature file, or the folder of one scene'); const at = path.resolve(positionals[0]); if (!existsSync(at)) fail(`there is no ${at}`);
    const r = await importScene({ workDir: path.join(ROOT, '.armature'), entries: entriesAt(at), name: path.basename(at), title: v.title, titleOf });
    console.log(`"${r.title}" is in, with ${r.revisions} revision${r.revisions === 1 ? '' : 's'}${r.left ? ` (${r.left} could not be read)` : ''}: scene ${r.id}. Open it with: armature app`);
  } else if (command === 'export' && v.whole !== undefined) {
    const { packScene } = await import('../src/app/pack.ts'), { titleOf } = await import('../src/app/studio.ts'), id = v.session ?? fail('--session is required'); if (!/^[a-z0-9-]{1,40}$/.test(id)) fail('--session is a scene\'s id');
    const dir = path.join(ROOT, '.armature', 'sessions', id), app = path.join(dir, 'app.json'); if (!existsSync(path.join(dir, 'revisions'))) fail(`there is no scene ${id}`);
    const r = await packScene({ dir, meta: existsSync(app) ? JSON.parse(readFileSync(app, 'utf8')) : null, file: path.resolve(v.whole), titleOf }); console.log(`${path.resolve(v.whole)}  ${(r.bytes / 1024).toFixed(0)} kB`);
  } else if (command === 'export') {
    const { createHost, createTools, callTool } = await import('../src/host/tools.ts');
    const host = createHost();
    try { const r = await callTool(createTools(host), 'arm_state', { action: 'export', session: v.session ?? fail('--session is required'), allowFailing: v['allow-failing'], ...(v.format ? { formats: v.format.split(',').map(f => f.trim()).filter(Boolean) } : {}), ...(v.of ? { of: v.of } : {}), ...(v.longest ? { longest: Number(v.longest) } : {}) }); console.log(r.content.map(c => (c.type === 'text' ? c.text : '')).join('\n')); process.exitCode = r.isError ? 1 : 0; }
    finally { await host.stop(); }
  } else if (command === 'app') {
    const { startApp } = await import('../src/app/server.ts'), { openWindow } = await import('../src/app/window.ts');
    let asked = false, win: ReturnType<typeof openWindow> = null;
    const quit = () => { if (asked) process.exit(130); asked = true; if (app.busy()) console.log('stopping the scene that is being built, after its current step'); app.close().then(() => { win?.kill(); process.exit(0); }, () => process.exit(1)); };
    // Closing the window quits, unless a scene is still being built: that work is not thrown away.
    const closed = () => { if (asked) return; if (app.busy()) console.log(`The window is closed, and a scene is still being built. Open it again at\n${app.url}\nCtrl-C stops it.`); else quit(); };
    const app = await startApp({ port: number('port'), stamp, onWindowClosed: v['no-window'] ? undefined : closed });
    win = v['no-window'] ? null : openWindow(app.door(), path.join(ROOT, '.armature', 'app', 'window'));
    win?.on('exit', closed);
    console.log(win ? `Armature is open in its own window. Close it, or press Ctrl-C here, to quit.\nIf the window is lost, open ${app.url}` : `Armature is running. Open\n${app.url}\nThe address carries a secret and works only on this machine. Ctrl-C quits.`);
    process.on('SIGINT', quit); process.on('SIGTERM', quit);
  } else if (command === 'eval') {
    number('limit'); number('port');
    process.exitCode = await (await import('../src/eval/cli.ts')).evalCommand(positionals[0], v, stamp);
  } else { console.log(HELP); process.exitCode = command && command !== 'help' && command !== '--help' ? 2 : 0; }
} catch (e) { fail(String((e as Error).message ?? e)); }
