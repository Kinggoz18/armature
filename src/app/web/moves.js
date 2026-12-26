// The movements that were read out of films: a page of them, one by itself with the body it is tried on, reading a new one, and the small picker of the message box. What a movement is comes from the server; no model is asked for
// anything here but for reading a film, and that says before what it costs.
import { calm, figureView, footfalls } from '/web/figure.js';
import { isFilm, trimmer } from '/web/trim.js';

const figures = new Map(), key = m => m.name + '|' + m.at;
/** The lines of a movement, asked for once. */
function figureOf(api, m) { const k = key(m); if (!figures.has(k)) { if (figures.size > 80) figures.delete(figures.keys().next().value); const p = api('GET', '/api/movements/' + m.name + '/figure'); p.catch(() => figures.delete(k)); figures.set(k, p); } return figures.get(k); }
const long = m => (m.loops ? 'One round takes ' + (m.seconds < 1 ? m.seconds.toFixed(2) : m.seconds.toFixed(1)) + ' s' : 'Done once, ' + m.seconds.toFixed(1) + ' s');
const about = d => (d === null || d === undefined ? '' : 'about $' + (0.6 * d).toFixed(2) + ' to $' + (1.5 * d).toFixed(2));

/** A movement in a small box: at rest several moments of it over one another, and moving while the pointer or the keyboard is on what holds it. */
export function smallFigure({ api, h }, m, holder) {
  const box = h('div', { class: 'figure' }); figureOf(api, m).then(f => { const v = figureView({ figure: f, still: true, label: m.what }); box.replaceWith(v.el); const go = yes => () => { if (!calm()) v.play(yes); }; for (const e of ['pointerenter', 'focusin']) holder.addEventListener(e, go(true)); for (const e of ['pointerleave', 'focusout']) holder.addEventListener(e, go(false)); }, () => { box.classList.add('none'); }); return box;
}

/** What the picker beside a message offers: the movements that are kept, and a film to take a new one from. */
export async function moveMenu(ctx, anchor, { chosen, pick, film }) {
  const { api, h, icon, openMenu, closeMenu, go } = ctx; let data; try { data = await api('GET', '/api/movements'); } catch { data = { movements: [] }; }
  openMenu(anchor, menu => {
    menu.classList.add('moves-menu'); menu.append(h('h4', { text: 'Something in the scene moves like' }), h('button', { class: 'item', onclick: () => { closeMenu(); film(); } }, icon('film'), h('span', { class: 't', text: 'Somebody in a film' }), h('small', { text: 'choose one' })));
    if (data.movements.length) menu.append(h('div', { class: 'sep' }), h('div', { class: 'some' }, data.movements.slice(0, 12).map(m => { const b = h('button', { class: 'item', role: 'menuitemradio', 'aria-checked': String(m.name === chosen), title: m.what, onclick: () => { closeMenu(); pick(m); } }); b.append(h('span', { class: 'mini' }, smallFigure(ctx, m, b)), h('span', { class: 't' }, h('b', { text: m.name }), h('small', { text: m.what }))); return b; })));
    menu.append(h('div', { class: 'sep' }), h('button', { class: 'item', onclick: () => { closeMenu(); go('moves'); } }, icon('goes'), h('span', { class: 't', text: data.movements.length ? 'All movements' : 'What is this?' })));
  });
}

/** The page. `name`: the movement that is open, or none. Gives what stops it. */
export function movesPage(main, ctx, name) {
  const { api, h, put, icon, shot, blobUrl, ago, clock, openMenu, closeMenu, confirmMenu, go, use, secret } = ctx; let gone = false, timer = 0, data = null, view = null, trim = null, chosen = null, film = null, note = null; const col = h('div', { class: 'col' });
  put(main, h('div', { class: 'page wide moves' }, col)); const stop = () => { gone = true; clearTimeout(timer); if (trim) trim.drop(); if (view) view.play(false); }, fail = e => { put(col, h('h2', { text: 'Movements' }), h('p', { class: 'err', text: String(e.message || e) })); };
  (async () => { try { data = await api('GET', '/api/movements'); } catch (e) { if (!gone) fail(e); return; } if (gone) return; const m = name && data.movements.find(x => x.name === name); if (m) one(m); else list(name ? 'That movement is no longer there.' : ''); })();

  // ---------- all of them ----------
  function list(say) {
    const reader = h('div', { class: 'group reader' }), n = data.movements.length;
    put(col, h('h2', { text: 'Movements' }), h('p', { class: 'lead', text: 'Armature reads how somebody moves out of a film, once. After that any model can give that movement to what it builds: a person, an animal, or a robot of its own parts.' }), say ? h('p', { class: 'err small', role: 'alert', text: say }) : null, reader,
      n ? h('h3', { text: n === 1 ? 'One movement' : n + ' movements' }) : null, n ? h('div', { class: 'moves-grid' }, data.movements.map(card)) : null);
    if (data.reading) reading(reader, data.reading.id, null); else offer(reader);
  }
  function card(m) {
    const b = h('button', { class: 'move', onclick: () => go('moves', m.name) }); b.append(h('span', { class: 'screen' }, smallFigure(ctx, m, b)), h('b', { text: m.name }), h('span', { class: 'what', text: m.what }), h('span', { class: 'faint', text: long(m) })); return b;
  }

  // ---------- reading a new one ----------
  const chooser = h('input', { type: 'file', accept: 'video/*,.mov,.mkv,image/gif', hidden: true, 'aria-hidden': 'true', tabindex: '-1', onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) take(f); } });
  let home = null; function take(f) { if (!home) return; if (!isFilm(f)) { offer(home, 'That is no film. Films are MP4, MOV, WebM or GIF.'); return; } film = f; picked(home); }
  function offer(box, bad) {
    home = box; film = null; if (trim) { trim.drop(); trim = null; } const drop = h('div', { class: 'dropzone' }, icon('film'), h('div', {}, h('b', { text: 'Read a movement out of a film' }), h('p', { text: 'Drop one here, or choose it. People may do anything. Animals on four legs should be seen from the side, and going somewhere. A few seconds are enough, with the whole body in view.' }), bad ? h('p', { class: 'err', role: 'alert', text: bad }) : null), h('button', { class: 'btn go', onclick: () => chooser.click() }, 'Choose a film'), chooser);
    for (const e of ['dragover', 'dragenter']) drop.addEventListener(e, ev => { if (![...ev.dataTransfer.types].includes('Files')) return; ev.preventDefault(); ev.stopPropagation(); ev.dataTransfer.dropEffect = 'copy'; drop.classList.add('over'); }); drop.addEventListener('dragleave', e => { if (!drop.contains(e.relatedTarget)) drop.classList.remove('over'); }); drop.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); drop.classList.remove('over'); const f = [...e.dataTransfer.files][0]; if (f) take(f); }); put(box, drop);
  }
  function picked(box, bad) {
    home = box; if (trim) trim.drop(); const who = h('input', { class: 'field', placeholder: 'Only needed where there are several', 'aria-label': 'Which body is meant' }), called = h('input', { class: 'field', maxlength: '32', placeholder: film.name.replace(/\.[a-z0-9]+$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'clip', 'aria-label': 'Name of the movement' });
    trim = trimmer({ file: film, h, put, icon }); chosen = data.readers.find(r => chosen && r.spec === chosen.spec) || data.readers[0] || null; const model = h('button', { class: 'btn', 'aria-haspopup': 'menu' }), cost = h('span', { class: 'small faint' }), start = h('button', { class: 'btn go', text: 'Read the movement', disabled: !chosen, onclick: () => send(box, who.value.trim(), called.value.trim()) }), draw = () => { put(model, chosen ? chosen.id : 'No model', icon('down')); cost.textContent = chosen ? [about(chosen.dollars), chosen.ready ? '' : 'its eye is tried first, on four pictures'].filter(Boolean).join('; ') : ''; };
    model.addEventListener('click', () => openMenu(model, menu => { menu.append(h('h4', { text: 'Who reads it' }), data.readers.map(r => h('button', { class: 'item', role: 'menuitemradio', 'aria-checked': String(r === chosen), onclick: () => { chosen = r; closeMenu(); draw(); } }, h('span', { class: 'tick' }, r === chosen ? icon('check') : null), h('span', { class: 't', text: r.id }), h('small', { text: about(r.dollars) }))), h('p', { class: 'small know' }, h('span', { text: 'Only models that can point at a joint are listed. Whoever builds the scene afterwards can be any model.' }))); }));
    draw(); put(box, h('div', { class: 'reading' }, h('div', { class: 'head' }, h('b', { text: film.name }), h('button', { class: 'btn quiet small', text: 'Another film', onclick: () => offer(box) })), trim.el,
      h('div', { class: 'form' }, h('label', { text: 'Which body' }), who, h('label', { text: 'Name' }), called, h('label', { text: 'Read by' }), data.readers.length ? h('div', { class: 'line' }, model, cost) : h('div', { class: 'line' }, h('span', { class: 'small warn', text: 'No model that is connected can point at joints closely enough. Sonnet 5.6 and Opus 5.6 can.' }), h('button', { class: 'btn small', text: 'Connect a model', onclick: () => go('models') }))),
      bad ? h('p', { class: 'err small', role: 'alert', text: bad }) : null, h('div', { class: 'acts' }, start, h('span', { class: 'small faint', text: 'The film stays on this computer. Small pictures from the part you chose go to that model.' }))));
  }
  async function send(box, who, called) {
    let part; try { part = trim.value(); } catch (e) { picked(box, String(e.message || e)); return; } const keep = film; put(box, h('div', { class: 'reading' }, h('p', { class: 'muted', text: 'Taking the film in' })));
    try { const r = await fetch('/api/clip', { method: 'POST', headers: { 'x-armature-secret': secret, 'x-armature-name': encodeURIComponent(keep.name) }, body: keep }), got = await r.json().catch(() => ({})); if (!r.ok) throw new Error(got.error || 'The film could not be taken in.'); const j = await api('POST', '/api/movements', { clip: { clip: got.clip, name: keep.name, ...part, ...(who ? { who } : {}) }, model: chosen.spec, name: called }); if (gone) return; reading(box, j.id, keep); } catch (e) { if (gone) return; film = keep; picked(box, String(e.message || e)); }
  }
  /** What is being done, step by step, as it is done. */
  function reading(box, id, keep) {
    if (trim) { trim.drop(); trim = null; } const STEPS = ['See how well the model points', 'Look at the whole film', 'Choose the moments', 'Mark the joints', 'Put the movement together'], rows = STEPS.map(t => h('li', {}, h('span', { class: 'mark' }), h('span', { class: 't', text: t }), h('span', { class: 'n' }))), bar = h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Joints marked', 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i', {})), meter = h('span', { class: 'small faint' }), halt = h('button', { class: 'btn', onclick: async () => { halt.disabled = true; try { await api('POST', '/api/reading/' + id + '/stop', {}); } catch { /* over already */ } } }, icon('stop'), 'Stop'), name0 = h('b', {});
    put(box, h('div', { class: 'reading' }, h('div', { class: 'head' }, name0, halt), h('ol', { class: 'steps' }, rows), bar, h('div', { class: 'acts' }, meter)));
    const tick = async () => {
      let j; try { j = await api('GET', '/api/reading/' + id); } catch (e) { if (!gone) { film = keep; if (keep) picked(box, String(e.message || e)); else offer(box, String(e.message || e)); } return; } if (gone) return;
      name0.textContent = 'Reading ' + j.clip; const share = j.of ? j.done / j.of : 0; rows.forEach((r, i) => { r.className = i < j.step ? 'done' : i === j.step ? 'on' : ''; put(r.firstChild, i < j.step ? icon('check') : null); r.lastChild.textContent = i === 3 && j.of ? j.done + ' of ' + j.of + ' moments' : ''; }); bar.firstChild.style.width = 100 * (j.step < 3 ? 0.05 * j.step : j.step === 3 ? 0.12 + 0.8 * share : 0.96) + '%'; bar.setAttribute('aria-valuenow', String(Math.round(100 * share))); meter.textContent = clock(j.seconds) + (j.tokens ? ', ' + Math.round(j.tokens / 1000) + 'k tokens' : '');
      if (j.state === 'done') { note = j; go('moves', j.name); return; } if (j.state === 'failed') { data = await api('GET', '/api/movements').catch(() => data); const why = j.error === 'Stopped.' ? '' : j.error[0].toUpperCase() + j.error.slice(1) + '.'; film = keep; if (gone) return; if (keep) picked(box, why); else offer(box, why); return; } timer = setTimeout(tick, 700);
    }; tick();
  }

  // ---------- one of them ----------
  function one(m) {
    void note; const fits = data.bodies.filter(b => b.for === m.body), stage = h('div', { class: 'stage' }), hint = h('div', { class: 'hint', text: 'Drag to turn it' }), seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Shown as' }), under = h('div', { class: 'under' }); let worn = '', turn = 0, pace = 1, body = null;
    const title = h('h2', { text: m.name }), more = h('button', { class: 'btn quiet icon', 'aria-label': 'Options', 'aria-haspopup': 'menu', onclick: () => openMenu(more, menu => menu.append(h('button', { class: 'item', onclick: () => { closeMenu(); rename(); } }, icon('pencil'), h('span', { class: 't', text: 'Rename' })), h('div', { class: 'sep' }), h('button', { class: 'item danger', onclick: () => { closeMenu(); confirmMenu(more, 'Delete "' + m.name + '"? Scenes that use it keep their own copy. To have it again the film has to be read again.', 'Delete', async () => { try { await api('DELETE', '/api/movements/' + m.name); go('moves'); } catch (e) { say(String(e.message || e)); } }); } }, icon('trash'), h('span', { class: 't', text: 'Delete' })))) }, icon('dots'));
    const msg = h('p', { class: 'small err', 'aria-live': 'polite' }), say = t => { msg.textContent = t; };
    function rename() { const box = h('input', { class: 'field', value: m.name, maxlength: '32', 'aria-label': 'Name of the movement' }); let done = false; const end = async save => { if (done) return; done = true; const v = box.value.trim(); if (save && v && v !== m.name) { try { const r = await api('POST', '/api/movements/' + m.name + '/rename', { name: v }); go('moves', r.name); return; } catch (e) { say(String(e.message || e)); } } box.replaceWith(title); }; box.addEventListener('keydown', e => { if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); }); box.addEventListener('blur', () => end(true)); title.replaceWith(box); box.focus(); box.select(); }
    title.addEventListener('dblclick', rename);
    const show = () => put(seg, [['', 'Lines'], ...fits.map(b => [b.id, b.name])].map(([id, n]) => h('button', { class: worn === id ? 'on' : '', 'aria-pressed': String(worn === id), text: n, onclick: () => wear(id) })));
    /** Puts it on one of the bodies: the lines go on until that has been drawn. */
    async function wear(id) {
      if (worn === id) return; worn = id; const mine = ++turn; show(); say(''); if (body) { body.remove(); body = null; } if (!id) { hint.textContent = 'Drag to turn it'; view.el.hidden = false; under.hidden = false; view.play(!calm()); return; }
      view.el.hidden = false; under.hidden = false; hint.textContent = 'Making the ' + fits.find(b => b.id === id).name.toLowerCase() + '. The first time takes some seconds'; let r; try { r = await api('POST', '/api/movements/' + m.name + '/try', { body: id }); } catch (e) { if (mine === turn && !gone) { worn = ''; show(); hint.textContent = 'Drag to turn it'; say(String(e.message || e)); } return; } if (mine !== turn || gone) return;
      const f = h('iframe', { class: 'coming', title: 'The movement on a body', sandbox: 'allow-scripts allow-pointer-lock', src: '/live/' + r.token + '#explore' }), settle = ok => { removeEventListener('message', heard); if (mine !== turn || gone) return; if (!ok) { f.remove(); worn = ''; show(); say('The body could not be shown.'); return; } f.classList.remove('coming'); view.play(false); view.el.hidden = true; under.hidden = true; hint.textContent = 'Drag to look around, scroll to zoom'; }, heard = e => { if (e.source !== f.contentWindow) return; if (e.data === 'armature:ready') settle(true); if (e.data === 'armature:failed') settle(false); }; body = f; addEventListener('message', heard); stage.insertBefore(f, hint);
    }
    const line = m.body === 'two' ? "human('ada', { ..., move: { like: '" + m.name + "' } })" : "body('rex', { ..., move: { like: '" + m.name + "' } })", copy = h('button', { class: 'btn quiet small', text: 'Copy', onclick: async () => { try { await navigator.clipboard.writeText(line); copy.textContent = 'Copied'; } catch { copy.textContent = 'Select it to copy'; } setTimeout(() => { copy.textContent = 'Copy'; }, 1600); } });
    put(col, h('button', { class: 'btn quiet small back', onclick: () => go('moves') }, icon('down', 'left'), 'Movements'), h('div', { class: 'titled' }, title, more), h('p', { class: 'lead', text: m.what + '. ' + long(m) + '.' }), msg, h('div', { class: 'viewer' }, h('div', { class: 'viewbar' }, seg), stage, under), h('div', { class: 'acts' }, h('button', { class: 'btn go', onclick: () => use(m) }, 'Use it in a new scene'), h('span', { class: 'small faint', text: 'Any connected model can build with it, the small ones too.' })),
      h('h3', { text: 'How it was read' }), h('p', { class: 'muted readby', text: (m.by || 'A model') + ' marked the joints in ' + m.moments + ' moments of the film. Half of its marks lie within ' + m.off.toFixed(1) + ' hundredths of the height of this movement' + (m.off > 4.5 ? ', which is a good deal: compare the pictures before you trust it.' : '.') }), m.strip ? h('div', { class: 'strip' }, shot({ load: () => blobUrl('/api/movements/' + m.name + '/strip'), alt: 'Moments of the film with the bones that were read laid over them', wait: 'Loading the moments' })) : h('p', { class: 'faint small', text: 'The pictures of how it was read were not kept.' }),
      h('h3', { text: 'In a program' }), h('div', { class: 'group pad codeline' }, h('code', { text: line }), copy)); put(stage, hint); show();
    figureOf(api, m).then(f => {
      if (gone) return; const falls = footfalls({ figure: f, h, onAt: u => { view.at(u); icons(); } }), play = h('button', { class: 'btn quiet icon' }), icons = () => { put(play, icon(view.playing() ? 'pause' : 'play')); play.setAttribute('aria-label', view.playing() ? 'Pause' : 'Play'); play.title = view.playing() ? 'Pause' : 'Play'; }, slow = h('div', { class: 'seg', role: 'group', 'aria-label': 'Speed' }), speeds = () => put(slow, [[0.1, '1/10'], [0.25, '1/4'], [1, 'Real speed']].map(([v, n]) => h('button', { class: pace === v ? 'on' : '', 'aria-pressed': String(pace === v), text: n, onclick: () => { pace = v; speeds(); } })));
      pace = f.seconds < 0.6 ? 0.25 : 1; view = figureView({ figure: f, turn: true, label: m.what, speed: () => pace, moment: u => falls.show(u) }); play.addEventListener('click', () => { view.play(!view.playing()); icons(); }); speeds(); put(under, h('div', { class: 'transport' }, play, slow, h('span', { class: 'grow' }), h('span', { class: 'key' }, h('i', { class: 'left' }), 'left', h('i', { class: 'right' }), 'right')), falls.el, h('p', { class: 'small faint', text: f.stands.some(s => s.spans.length) ? 'A bar is a foot on the ground. Drag along them to look at one moment.' : 'Drag along the bar to look at one moment.' })); stage.insertBefore(view.el, hint); view.play(!calm()); if (calm()) view.at(0.2); icons();
    }, e => say(String(e.message || e)));
  }
  return stop;
}
