// Armature's window. Plain modules, no framework: one state object, small draw functions, and
// polling of the local server. Text from a model or a run is always placed as text, never as markup.
import { evalPage } from '/web/eval.js';
import { historyTree } from '/web/tree.js';
import { shot } from '/web/shot.js';
import { moveMenu, movesPage, smallFigure } from '/web/moves.js';
import { isFilm, trimmer } from '/web/trim.js';
import { TAR_END, tarHeader, tarPad } from '/web/tar.js';

const K = new URLSearchParams(location.search).get('k') || '';
async function api(method, path, body) {
  const r = await fetch(path, { method, headers: Object.assign({ 'x-armature-secret': K }, body ? { 'content-type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'The request failed (HTTP ' + r.status + ').');
  return j;
}
const kept = [];   // addresses of pictures that were fetched: the oldest are let go, or a long session keeps every picture it ever showed
async function blobUrl(path) { const r = await fetch(path, { headers: { 'x-armature-secret': K } }); if (!r.ok) throw Object.assign(new Error((await r.json().catch(() => ({}))).error || 'not available'), { status: r.status }); const u = URL.createObjectURL(await r.blob()); kept.push(u); if (kept.length > 60) URL.revokeObjectURL(kept.shift()); return u; }

const real = k => k !== null && k !== undefined && k !== false;
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (!real(v)) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v; else if (k === 'checked' || k === 'disabled' || k === 'hidden') e[k] = !!v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(3).filter(real));
  return e;
}
const put = (parent, ...kids) => { parent.replaceChildren(...kids.flat(3).filter(real)); return parent; };
const ICONS = {
  plus: 'M8 3v10M3 8h10', up: 'M8 13V3M4 7l4-4 4 4', stop: 'M4.5 4.5h7v7h-7z', down: 'M4 6l4 4 4-4', check: 'M3.5 8.5l3 3 6-7', x: 'M4 4l8 8M12 4l-8 8',
  cube: 'M8 2l5 3v6l-5 3-5-3V5zM3 5l5 3 5-3M8 8v6', plug: 'M6 2v3M10 2v3M4.5 5h7v2.5a3.5 3.5 0 01-7 0zM8 11v3', flask: 'M6.5 2h3M7 2v4l-3.5 6a1 1 0 00.9 1.5h7.2a1 1 0 00.9-1.5L9 6V2',
  gear: 'M8 5.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4',
  trash: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5', refresh: 'M13 8a5 5 0 11-1.6-3.7M13 2.5v2.5h-2.5', eye: 'M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM8 6.2a1.8 1.8 0 100 3.6 1.8 1.8 0 000-3.6z',
  book: 'M3 3h4.5a1.5 1.5 0 011.5 1.5V13a1.5 1.5 0 00-1.5-1.5H3zM13 3H9.5A1.5 1.5 0 008 4.5V13a1.5 1.5 0 011.5-1.5H13z', ruler: 'M2.5 10.5l8-8 3 3-8 8zM5 8l1.2 1.2M7 6l1.2 1.2M9 4l1.2 1.2', spark: 'M8 2v4M8 10v4M2 8h4M10 8h4', dots: 'M4 8h.01M8 8h.01M12 8h.01', pencil: 'M3 13l.6-2.8 7-7 2.2 2.2-7 7zM9.6 4.2l2.2 2.2',
  film: 'M2.5 3.5h11v9h-11zM5 3.5v9M11 3.5v9M2.5 6.5H5M2.5 9.5H5M11 6.5h2.5M11 9.5h2.5', inbox: 'M8 2.5v7M5 6.5l3 3 3-3M2.5 10v3.5h11V10', panel: 'M2.5 3.5h11v9h-11zM6 3.5v9', expand: 'M3 6V3h3M13 6V3h-3M3 10v3h3M13 10v3h-3', clip: 'M11.5 7.5l-4.6 4.6a2.5 2.5 0 01-3.5-3.5l5.3-5.3a1.7 1.7 0 012.4 2.4L6 10.8a.8.8 0 01-1.2-1.2l4.3-4.3', archive: 'M2.5 3.5h11v3h-11zM3.5 6.5v6h9v-6M6.5 9h3', undo: 'M5.5 3.5L3 6l2.5 2.5M3 6h6.5a3.5 3.5 0 010 7H7',
  sliders: 'M2.5 5h6M11.5 5h2M2.5 11h2M7.5 11h6M10 3.4v3.2M6 9.4v3.2',
  goes: 'M10 1.9a1.35 1.35 0 100 2.7 1.35 1.35 0 000-2.7zM3.4 7.4l2.7-1.9 2.6.6 1.5 2 2.6.3M8.7 6.1L7 9.4l2.6 1.8-.5 3.4M7 9.4l-1.3 2.2-3.2.3', play: 'M5 3.5v9l7.5-4.5z', pause: 'M5.5 3.5v9M10.5 3.5v9',
};
function icon(name, cls) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', 'i' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[name] || ''); s.append(p); return s; }
function mark() { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('class', 'mark'); s.setAttribute('aria-hidden', 'true'); for (const d of ['M10 2.5v5M10 7.5l-5 4M10 7.5l5 4M5 11.5v5M15 11.5v5', 'M10 1.6a.9.9 0 100 1.8.9.9 0 000-1.8zM10 6.6a.9.9 0 100 1.8.9.9 0 000-1.8zM5 10.6a.9.9 0 100 1.8.9.9 0 000-1.8zM15 10.6a.9.9 0 100 1.8.9.9 0 000-1.8z']) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); } return s; }

const TIERS = { auto: ['Automatic', 'from what the model can do'], T2: ['Code, with pictures', 'it writes three.js and looks at renders'], T1: ['Code, text only', 'it writes three.js and reads measurements'], T0: ['Describe as data', 'for small models: a description, not code'] };
const CAN = { T3: 'Code, with pictures', T2: 'Code, with pictures', T1: 'Code, text only', T0: 'Describes as data' };
const TOOL = { arm_docs: ['book', 'Read the reference'], arm_sense: ['ruler', 'Measured the scene'], arm_look: ['eye', 'Looked at the scene'], arm_solve: ['spark', 'Asked the solver'], arm_check: ['check', 'Checked the scene'], arm_state: ['cube', 'Checked where the scene stands'], arm_judge: ['eye', 'Put the critic\'s questions'], arm_research: ['book', 'Researched the facts'], arm_brief: ['pencil', 'Updated the brief'], arm_run: ['cube', 'Ran the scene'] };
const DOING = { run: 'running the scene', sense: 'measuring it', look: 'looking at it', docs: 'reading the reference', solve: 'solving the layout', check: 'checking it', state: 'checking where it stands', judge: 'asking the critic', research: 'researching the facts', brief: 'setting the brief' };
const GATES = { runs: 'Runs without errors', finite: 'Sizes and positions are valid', frame: 'The subject fills the frame', 'no-overlap': 'Nothing passes through anything else', 'depth-conflict': 'No flickering surfaces', supported: 'Everything rests on something', connected: 'Assemblies hold together', 'in-bounds': 'Nothing leaves the stage', relations: 'Declared relations hold', motion: 'Motion is clean', claims: 'It shows what it claims', facts: 'Researched facts are used', hygiene: 'Uses the current three.js API', budget: 'Within the device budget' };
/** One of each kind of thing that can be asked for: what the button says, its sign, and the request. */
const STARTERS = [['An object', 'cube', 'A desk lamp with a jointed arm and a conical shade, standing on a desk. Real sizes.'], ['A place', 'expand', 'A market stall at dusk with crates of oranges under a striped awning, string lights above, and a cat asleep on a sack.'], ['Something that moves', 'spark', 'A robot arm that picks up a cube from a table and sets it down on a pad, over 8 seconds.'], ['A part to print', 'ruler', 'A wall hook to 3D print: a plate 40 mm wide, 60 mm high and 4 mm thick with two 4.5 mm screw holes 40 mm apart, and a hook that stands out 30 mm.']];
const WAYS = { auto: ['Automatic', ''], free: ['The model itself', 'it makes every form, with Armature\'s tools'], kit: ['Armature\'s kit', 'the model describes, the kit builds'] };
const money = d => (d === null || d === undefined ? '' : '$' + (d < 10 ? d.toFixed(2) : d.toFixed(0)));
const thousands = n => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1000 ? Math.round(n / 1000) + 'k' : String(n || 0));
const clock = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const ago = iso => { const s = (Date.now() - new Date(iso).getTime()) / 1000; return !iso || !Number.isFinite(s) ? '' : s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : Math.floor(s / 86400) + ' d'; };
const store = { get(k) { try { return localStorage.getItem('armature.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('armature.' + k, v); } catch { /* private mode */ } } };

const S = { app: null, page: 'new', id: null, scene: null, seq: 0, pick: { model: null, tier: 'auto', way: store.get('way') === 'free' || store.get('way') === 'kit' ? store.get('way') : 'auto' }, insp: { tab: 'history', rev: null, sheet: 'overview' }, answers: new Map(), modelsSig: '', openConn: new Set(), allModels: new Set(), showArchived: store.get('archived') === 'shown', renaming: false, sideMenu: false, sideNote: null };
const root = document.getElementById('app');
const side = h('nav', { class: 'side', 'aria-label': 'Scenes' }), main = h('main', { class: 'main' }), insp = h('aside', { class: 'insp', 'aria-label': 'The scene' });
const reveal = h('button', { class: 'btn quiet icon reveal', style: 'position:fixed', 'aria-label': 'Show the sidebar', title: 'Show the sidebar', onclick: () => setSide(true) }, icon('panel'));
root.append(side, main, reveal);
let sceneTimer = 0, closeMenu = null, pageStop = null;

// ---------- sidebar and widths ----------
const narrow = matchMedia('(max-width: 860px)');
function setSide(show, remember = true) { root.classList.toggle('no-side', !show); if (remember) store.set('side', show ? 'shown' : 'hidden'); }
setSide(store.get('side') ? store.get('side') === 'shown' : !narrow.matches, false);
narrow.addEventListener('change', () => { if (!store.get('side')) setSide(!narrow.matches, false); });
if (Number(store.get('talk')) > 0) root.style.setProperty('--talk-w', Number(store.get('talk')) + 'px');
// The sidebar's width is the user's: drag its edge, use the arrow keys on it, or double-click to reset.
const setSideW = w => { if (!w) { root.style.removeProperty('--side-w'); store.set('sidew', ''); return; } const v = Math.round(Math.max(180, Math.min(w, 460, innerWidth * 0.4))); root.style.setProperty('--side-w', v + 'px'); store.set('sidew', String(v)); };
if (Number(store.get('sidew')) > 0) setSideW(Number(store.get('sidew')));
const sideSplit = h('div', { class: 'split side-split', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Resize the sidebar', tabindex: '0', title: 'Drag to resize; double-click to reset' });
sideSplit.addEventListener('pointerdown', e => { e.preventDefault(); sideSplit.setPointerCapture(e.pointerId); root.classList.add('dragging'); const move = ev => setSideW(ev.clientX), up = () => { root.classList.remove('dragging'); sideSplit.removeEventListener('pointermove', move); sideSplit.removeEventListener('pointerup', up); sideSplit.removeEventListener('pointercancel', up); }; sideSplit.addEventListener('pointermove', move); sideSplit.addEventListener('pointerup', up); sideSplit.addEventListener('pointercancel', up); });
sideSplit.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setSideW(side.getBoundingClientRect().width + (e.key === 'ArrowLeft' ? -16 : 16)); } });
sideSplit.addEventListener('dblclick', () => setSideW(0));

// ---------- models ----------
const allModels = () => (S.app ? S.app.connections.filter(c => c.status === 'connected').flatMap(c => c.models.map(m => Object.assign({ connection: c.name }, m))) : []);
const modelOf = spec => allModels().find(m => m.spec === spec) || null;
function ensurePick() { if (S.pick.model && modelOf(S.pick.model)) return; const last = S.app && S.app.settings.lastModel; S.pick.model = last && modelOf(last) ? last : (allModels()[0] || {}).spec || null; if (S.app && TIERS[S.app.settings.lastTier] && S.pick.tier === 'auto') S.pick.tier = S.app.settings.lastTier; }
function openMenu(anchor, build) {
  if (closeMenu) closeMenu();
  const menu = h('div', { class: 'menu', role: 'menu' }); build(menu); document.body.append(menu);
  const place = () => { const r = anchor.getBoundingClientRect(), mh = menu.offsetHeight, mw = menu.offsetWidth; menu.style.left = Math.max(8, Math.min(r.left, innerWidth - mw - 8)) + 'px'; menu.style.top = (r.top - mh - 6 > 8 ? r.top - mh - 6 : Math.max(8, Math.min(r.bottom + 6, innerHeight - mh - 8))) + 'px'; };
  place();
  const away = e => { if (!menu.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) closeMenu(); }, esc = e => { if (e.key === 'Escape') { closeMenu(); anchor.focus(); } };
  closeMenu = () => { menu.remove(); document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); closeMenu = null; };
  setTimeout(() => { document.addEventListener('mousedown', away); document.addEventListener('keydown', esc); const first = menu.querySelector('input, button'); if (first) first.focus(); }, 0);
  return place;
}
/** A small question beside the control that asked it, in place of a system dialog. */
function confirmMenu(anchor, text, yes, work) { openMenu(anchor, menu => { menu.append(h('p', { style: 'margin:8px 8px 10px;max-width:300px', text }), h('div', { style: 'display:flex;gap:8px;justify-content:flex-end;padding:0 4px 4px' }, h('button', { class: 'btn', text: 'Cancel', onclick: () => closeMenu() }), h('button', { class: 'btn go', text: yes, onclick: () => { closeMenu(); work(); } }))); }); }
function pickerMenu(anchor, done) {
  let place = () => undefined;
  place = openMenu(anchor, menu => {
    const conns = S.app.connections.filter(c => c.status === 'connected' && c.models.length), total = conns.reduce((n, c) => n + c.models.length, 0), list = h('div', {});
    const fill = q => { put(list, conns.map(c => { const ms = c.models.filter(m => !q || m.id.toLowerCase().includes(q)).slice(0, q ? 60 : 12); return !ms.length ? null : [h('h4', {}, h('span', { text: c.name }), h('span', { text: c.local ? 'on this Mac' : 'paid API' })), ms.map(m => h('button', { class: 'item' + (m.spec === S.pick.model ? ' on' : ''), role: 'menuitemradio', 'aria-checked': String(m.spec === S.pick.model), onclick: () => { S.pick.model = m.spec; closeMenu(); done(); } }, h('span', { class: 't', text: m.id }), h('small', { text: m.price ? '$' + m.price.in + ' in, $' + m.price.out + ' out' : m.local ? 'free' : '' }))), !q && c.models.length > 12 ? h('p', { class: 'faint small', style: 'margin:2px 8px 6px', text: (c.models.length - 12) + ' more: type to find one' }) : null]; })); if (!list.firstChild) list.append(h('p', { class: 'faint', style: 'margin:8px', text: conns.length ? 'No model matches.' : 'No model is connected yet.' })); place(); };
    if (total > 10) menu.append(h('input', { class: 'field', style: 'width:calc(100% - 8px);margin:4px', placeholder: 'Find a model', 'aria-label': 'Find a model', oninput: e => fill(e.target.value.trim().toLowerCase()) }));
    menu.append(list); fill('');
    menu.append(h('div', { class: 'sep' }), h('button', { class: 'item', onclick: () => { closeMenu(); go('models'); } }, icon('plug'), h('span', { class: 't', text: 'Connect models' })));
  });
}
/** The mode a model would be used in: the one chosen, or what the model was measured (or is assumed) to manage. */
const RANK = { T0: 0, T1: 1, T2: 2, T3: 2 };
const modeOf = m => (S.pick.tier === 'auto' ? (m && TIERS[m.tier === 'T3' ? 'T2' : m.tier] ? (m.tier === 'T3' ? 'T2' : m.tier) : 'T2') : S.pick.tier);
const seesPictures = m => modeOf(m) === 'T2';
/** How Armature works with the chosen model, and what is known about what that model can do. */
function modeMenu(anchor, done) {
  openMenu(anchor, menu => {
    const m = modelOf(S.pick.model);
    menu.append(h('h4', { text: 'How Armature works with ' + (m ? m.id : 'the model') }));
    for (const [id, [name, note]] of Object.entries(TIERS)) {
      const beyond = m && m.probed && id !== 'auto' && RANK[id] > RANK[m.tier];
      menu.append(h('button', { class: 'item', role: 'menuitemradio', 'aria-checked': String(S.pick.tier === id), onclick: () => { S.pick.tier = id; closeMenu(); done(); } }, h('span', { class: 'tick' }, S.pick.tier === id ? icon('check') : null), h('span', { class: 't', text: name }), h('small', { class: beyond ? 'warn' : '', text: beyond ? 'more than the probe found it can do' : id === 'auto' && m ? 'now: ' + TIERS[modeOf({ tier: m.tier })][0].toLowerCase() : note })));
    }
    // Who makes the forms: strong models do better on their own, small ones with the kit; anybody can be asked for the other.
    if (modeOf(m) !== 'T0') { menu.append(h('div', { class: 'sep' }), h('h4', { text: 'Who does the modelling' })); for (const [id, [name, noted]] of Object.entries(WAYS)) menu.append(h('button', { class: 'item', role: 'menuitemradio', 'aria-checked': String(S.pick.way === id), onclick: () => { S.pick.way = id; store.set('way', id); closeMenu(); done(); } }, h('span', { class: 'tick' }, S.pick.way === id ? icon('check') : null), h('span', { class: 't', text: name }), h('small', { text: id === 'auto' && m ? 'now: ' + (m.free ? 'the model itself' : 'the kit') : noted }))); }
    menu.append(h('div', { class: 'sep' }));
    if (!m) menu.append(h('p', { class: 'faint small know', text: 'Choose a model first.' }));
    else if (m.probed) menu.append(h('p', { class: 'small know' }, h('b', { text: 'Measured by a probe: ' + CAN[m.tier].toLowerCase() }), (m.measured || []).map(t => h('span', { text: t }))));
    else menu.append(h('p', { class: 'small know' }, h('b', { text: 'Not measured yet' }), h('span', { text: 'Armature assumes ' + (m.local ? 'a local model writes code from text' : 'a hosted model writes code and reads pictures') + '. A probe (about 35 short calls) measures tool calls, pictures and memory, and Automatic then follows it.' })));
    menu.append(h('button', { class: 'item', onclick: () => { closeMenu(); go('models'); } }, icon('ruler'), h('span', { class: 't', text: m && m.probed ? 'Probe again in Models' : 'Probe it in Models' })));
  });
}

// ---------- navigation ----------
function go(page, id) {
  if (closeMenu) closeMenu(); if (pageStop) { pageStop(); pageStop = null; }
  S.page = page; S.id = id || null; S.scene = null; S.seq = 0; S.insp.rev = null; S.modelsSig = '';
  clearTimeout(sceneTimer); document.title = 'Armature'; drawSide(); drawMain();
  if (page === 'scene') tickScene();
}
/** Rename, archive or remove a scene, from its row in the sidebar (the button on the row, or a right-click). */
function sceneMenu(anchor, s, row) {
  S.sideMenu = true;
  const act = async work => { try { await work(); } catch (e) { if (sc && S.id === s.id) sc.composer.say(String(e.message || e), true); else alertSide(String(e.message || e)); } await tickApp(); };
  openMenu(anchor, menu => menu.append(
    h('button', { class: 'item', onclick: () => { closeMenu(); renameRow(s, row); } }, icon('pencil'), h('span', { class: 't', text: 'Rename' })),
    h('button', { class: 'item', onclick: () => { closeMenu(); act(async () => { await api('POST', '/api/scenes/' + s.id + '/archive', { archived: !s.archived }); if (!s.archived && S.page === 'scene' && S.id === s.id) go('new'); }); } }, icon(s.archived ? 'undo' : 'archive'), h('span', { class: 't', text: s.archived ? 'Bring back' : 'Archive' })),
    h('div', { class: 'sep' }),
    h('button', { class: 'item danger', onclick: () => { closeMenu(); confirmMenu(row, 'Delete "' + s.title + '" for good? Its revisions, pictures and exports are removed and cannot be brought back. Archive it instead to keep it out of the way.', 'Delete for good', () => act(async () => { await api('DELETE', '/api/scenes/' + s.id); if (S.page === 'scene' && S.id === s.id) go('new'); })); } }, icon('trash'), h('span', { class: 't', text: 'Delete' }))));
}
/** A line above the scenes: what is going on, or what went wrong. It is kept through the redraws of the list; one that says what went wrong goes by itself. */
let sideNoteTimer = 0;
function tellSide(text, bad) { clearTimeout(sideNoteTimer); S.sideNote = text ? { text, bad: !!bad } : null; if (bad) sideNoteTimer = setTimeout(() => { S.sideNote = null; drawSide(); }, 12000); drawSide(); }
function alertSide(text) { tellSide(text, true); }

// ---------- scenes from outside ----------
/** Send scenes in, one after another: an Armature file as it is, a folder's files as one tar. The last one that came in is opened. */
async function bringIn(scenes) {
  let last = null, failed = '';
  for (const s of scenes) {
    tellSide('Bringing in ' + s.name);
    try { const r = await fetch('/api/import', { method: 'POST', headers: { 'x-armature-secret': K, 'x-armature-name': encodeURIComponent(s.name) }, body: s.body }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'the request failed (HTTP ' + r.status + ')'); last = j.id; }
    catch (e) { failed = s.name + ' could not be brought in: ' + String(e.message || e) + '.'; }
  }
  tellSide(failed, !!failed); if (!last) return;   // what went wrong is told at once, not after the list has been fetched again
  await tickApp(); go('scene', last);
}
const placeIn = f => f.at || f.webkitRelativePath || f.name;
/** The scenes in a folder: the folder itself, or any below it that holds revisions. */
function scenesIn(files) {
  const tops = [...new Set(files.map(f => /^(.*?\/|)revisions\/\d{4}\/program\.js$/.exec(placeIn(f))).filter(Boolean).map(m => m[1]))];
  return tops.map(top => {
    const parts = [];
    for (const f of files) { const n = placeIn(f).startsWith(top) ? placeIn(f).slice(top.length) : ''; if (n.length < 100 && /^(?:[^/]+\.json|references\/[^/]+|movements\/[^/]+|revisions\/\d{4}\/[^/]+|runs\/[^/]+\/[^/]+)$/.test(n)) parts.push(tarHeader(n, f.size, f.lastModified / 1000), f, tarPad(f.size)); }
    return { name: top.split('/').filter(Boolean).at(-1) || 'a folder', body: new Blob([...parts, TAR_END]) };
  });
}
function takeFiles(files) {
  const packed = files.filter(f => !placeIn(f).includes('/')).map(f => ({ name: f.name, body: f })), folders = scenesIn(files.filter(f => placeIn(f).includes('/')));
  if (packed.length + folders.length) bringIn([...packed, ...folders]); else tellSide('There is no Armature scene in that folder. A scene\'s folder holds one named "revisions".', true);
}
const chooser = more => { const i = h('input', { type: 'file', hidden: true, 'aria-hidden': 'true', tabindex: '-1', ...more, onchange: e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) takeFiles(fs); } }); document.body.append(i); return i; };
const chooseFile = chooser({ multiple: true, accept: '.armature,.tar,.gz,.tgz' }), chooseFolder = chooser({ webkitdirectory: true });
function importMenu(anchor) {
  openMenu(anchor, menu => menu.append(
    h('button', { class: 'item', onclick: () => { closeMenu(); chooseFile.click(); } }, icon('cube'), h('span', { class: 't', text: 'Armature file' }), h('small', { text: '.armature' })),
    h('button', { class: 'item', onclick: () => { closeMenu(); chooseFolder.click(); } }, icon('archive'), h('span', { class: 't', text: 'Scene folder' }), h('small', { text: 'one scene or several' })),
    h('p', { class: 'small know', text: 'A scene comes in with its versions, checks, code and conversation, as a scene of its own. You can also drop it on this window. To make a file from one of yours, open the scene and choose Export.' })));
}
// A file dropped beside the message box is a scene, and an Armature file is one wherever it is dropped. Without this the window would open the file in its own place.
const carries = e => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files'), onBox = e => e.target instanceof Element && !!e.target.closest('.composer .box');
/** The files below a dropped folder, each with its place in it. */
async function filesBelow(entry, at) {
  if (entry.isFile) return [await new Promise((ok, no) => entry.file(f => { f.at = at + entry.name; ok(f); }, no))];
  const reader = entry.createReader(), all = []; for (;;) { const some = await new Promise((ok, no) => reader.readEntries(ok, no)); if (!some.length) break; all.push(...some); }
  return (await Promise.all(all.map(x => filesBelow(x, at + entry.name + '/')))).flat();
}
document.addEventListener('dragover', e => { if (!carries(e)) return; const box = onBox(e); root.classList.toggle('drop-in', !box); if (!box) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) root.classList.remove('drop-in'); });
document.addEventListener('drop', e => {
  root.classList.remove('drop-in'); if (!carries(e)) return;
  const files = [...e.dataTransfer.files], packed = files.filter(f => /\.armature$/i.test(f.name)); if (onBox(e) && !packed.length) return;
  e.preventDefault(); e.stopPropagation(); for (const b of document.querySelectorAll('.box.drop')) b.classList.remove('drop');
  const folders = [...e.dataTransfer.items].map(i => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null)).filter(x => x && x.isDirectory);
  if (!packed.length && !folders.length) { tellSide('That is no scene. Drop an Armature file or a scene\'s folder here, and pictures on the message box.', true); return; }
  Promise.all(folders.map(f => filesBelow(f, ''))).then(below => takeFiles([...packed, ...below.flat()]), () => tellSide('The folder could not be read.', true));
}, true);
function renameRow(s, row) {
  const t = row.querySelector('.t'), box = h('input', { class: 'field', value: s.title, maxlength: '60', 'aria-label': 'Scene name' }); let done = false; S.renaming = true;
  const end = async save => { if (done) return; done = true; S.renaming = false; const v = box.value.trim(); if (save && v && v !== s.title) { try { await api('POST', '/api/scenes/' + s.id + '/rename', { title: v }); } catch (e) { alertSide(String(e.message || e)); } } await tickApp(); drawSide(); };
  box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); }); box.addEventListener('blur', () => end(true)); box.addEventListener('click', e => e.stopPropagation());
  t.replaceWith(box); box.focus(); box.select();
}
function sceneRow(s) {
  const more = h('button', { class: 'more', 'aria-label': 'Options for ' + s.title, 'aria-haspopup': 'menu', title: 'Rename, archive or delete', onclick: e => { e.stopPropagation(); sceneMenu(more, s, row); } }, icon('dots'));
  const row = h('div', { class: 'row-item' + (S.page === 'scene' && S.id === s.id ? ' on' : '') + (s.archived ? ' away' : ''), oncontextmenu: e => { e.preventDefault(); sceneMenu(row, s, row); } },
    h('button', { class: 'item', title: s.title, onclick: () => go('scene', s.id) }, h('span', { class: 'dot ' + s.state, role: 'img', 'aria-label': s.state }), h('span', { class: 't', text: s.title }), h('span', { class: 'when', text: ago(s.updated) })), more);
  return row;
}
function drawSide() {
  // A redraw would pull the row out from under an open menu or a name being typed.
  if (S.renaming) return;
  if (S.sideMenu) { if (document.querySelector('.menu')) return; S.sideMenu = false; }
  const bring = h('button', { class: 'btn quiet small', 'aria-haspopup': 'menu', title: 'Bring in a scene from an Armature file or a folder', onclick: () => { importMenu(bring); S.sideMenu = true; } }, icon('inbox'), 'Import');
  const scenes = S.app ? S.app.scenes : [], shown = scenes.filter(s => !s.archived), away = scenes.filter(s => s.archived);
  put(side,
    h('div', { class: 'brand' }, mark(), 'Armature', h('span', { class: 'grow' }), h('button', { class: 'btn quiet icon', 'aria-label': 'Hide the sidebar', title: 'Hide the sidebar', onclick: () => setSide(false) }, icon('panel'))),
    h('button', { class: 'btn new', onclick: () => go('new') }, icon('plus'), 'New scene'),
    h('div', { class: 'head' }, h('h3', { text: 'Scenes' }), bring),
    S.sideNote ? h('p', { class: 'small told ' + (S.sideNote.bad ? 'err' : 'muted'), role: S.sideNote.bad ? 'alert' : 'status', text: S.sideNote.text }) : null,
    h('div', { class: 'scenes' }, shown.length ? shown.map(sceneRow) : h('p', { class: 'faint small', style: 'margin:6px 8px', text: 'Scenes you build appear here.' }),
      away.length ? [h('button', { class: 'fold', 'aria-expanded': String(S.showArchived), onclick: () => { S.showArchived = !S.showArchived; store.set('archived', S.showArchived ? 'shown' : ''); drawSide(); } }, icon('archive'), h('span', { class: 't', text: 'Archived' }), h('span', { class: 'when', text: String(away.length) }), icon('down', S.showArchived ? 'open' : '')), S.showArchived ? away.map(sceneRow) : null] : null),
    h('div', { class: 'nav' }, [['moves', 'goes', 'Movements'], ['models', 'plug', 'Models'], ['eval', 'flask', 'Evaluation'], ['settings', 'gear', 'Settings']].map(([p, i, name]) => h('button', { class: 'item' + (S.page === p ? ' on' : ''), onclick: () => go(p) }, icon(i), h('span', { class: 't', text: name })))),
    sideSplit,
  );
}
function drawMain() {
  root.classList.toggle('with-inspector', S.page === 'scene');
  if (S.page === 'scene') { if (!insp.isConnected) root.insertBefore(insp, reveal); } else insp.remove();
  if (S.page === 'new') drawNew(); else if (S.page === 'scene') drawScene(); else if (S.page === 'models') drawModels(); else if (S.page === 'settings') drawSettings(); else if (S.page === 'moves') pageStop = movesPage(main, Object.assign({ ago, clock, use: m => { go('new'); if (startComposer) startComposer.move(m); } }, HELP), S.id);
  else pageStop = evalPage(main, { api, h, put, icon, money, thousands, clock, confirmMenu, models: allModels, go });
}

/** What the modules of the window are given to work with. */
const HELP = { api, h, put, icon, shot, blobUrl, openMenu, confirmMenu, closeMenu: () => { if (closeMenu) closeMenu(); }, go: (page, id) => go(page, id), secret: K };

// ---------- composer ----------
function composer(placeholder, send, opts) {
  const ta = h('textarea', { rows: '1', placeholder, 'aria-label': placeholder }), note = h('div', { class: 'note', 'aria-live': 'polite' });
  const label = h('span', {}), mode = h('span', {}), pick = h('button', { class: 'picker', 'aria-haspopup': 'menu', title: 'Choose the model', onclick: () => pickerMenu(pick, sync) }, label, icon('down'));
  const modeBtn = h('button', { class: 'picker mode', 'aria-haspopup': 'menu', title: 'How Armature works with this model, and what the model can do', onclick: () => modeMenu(modeBtn, sync) }, icon('sliders', 'short'), mode, icon('down'));
  // Deep build: off for every new message, so that nobody pays twice for having asked for it once.
  let deep = false; const deepBtn = h('button', { class: 'switch', role: 'switch', 'aria-checked': 'false', onclick: () => { deep = !deep; sync(); } }, h('span', { class: 'knob', 'aria-hidden': 'true' }), h('span', {}, 'Deep', h('span', { class: 'more', text: ' build' }))), deepNote = h('p', { class: 'small deep', hidden: true });
  // Reference pictures: attach them, paste them, or drop them on the box. Each becomes a PNG no larger than the model needs.
  const pics = [], MAX_PICS = 4, tray = h('div', { class: 'pics', hidden: true }), blind = h('p', { class: 'small warn', hidden: true, text: 'This mode cannot see pictures. Choose "Code, with pictures" beside the model to use them.' });
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,video/*,.mov,.mkv,.glb,.fbx,.obj,.stl,.ply', multiple: true, hidden: true, 'aria-hidden': 'true', tabindex: '-1', onchange: e => { addPics(e.target.files); e.target.value = ''; } });
  const clip = h('button', { class: 'btn quiet icon', 'aria-label': 'Attach pictures, a film or a 3D model', title: 'Attach reference pictures, a film whose movement something in the scene is to have, or a 3D model to be used in it (GLB, FBX, OBJ, STL, PLY). You can also drop them here.', onclick: () => file.click() }, icon('clip'));
  // Something in the scene is to move as somebody in a film does, or like a movement that was read before. The film goes to Armature on this computer; only the moments that are read go to the model.
  let film = null, moved = null; const like = h('button', { class: 'btn quiet icon', 'aria-label': 'Take over a movement', title: 'Something in the scene moves like somebody in a film', 'aria-haspopup': 'menu', onclick: () => moveMenu(HELP, like, { chosen: moved && moved.name, pick: m => take(m), film: () => onlyFilm.click() }) }, icon('goes')), onlyFilm = h('input', { type: 'file', accept: 'video/*,.mov,.mkv,image/gif', hidden: true, 'aria-hidden': 'true', tabindex: '-1', onchange: e => { addPics(e.target.files); e.target.value = ''; } });
  function take(m) { if (film) { film.trim.drop(); film = null; } moved = m; drawFilm(); ta.focus(); }
  const filmBox = h('div', { class: 'film', hidden: true });
  function dropFilm() { if (film) film.trim.drop(); film = moved = null; drawFilm(); }
  function drawFilm() {
    filmBox.hidden = !film && !moved; const off = (what, title) => h('button', { class: 'btn quiet icon small', 'aria-label': title, title, onclick: () => { dropFilm(); ta.focus(); } }, icon('x'));
    if (moved) { const m = moved, box = h('div', { class: 'screen' }); box.append(smallFigure(HELP, m, filmBox)); filmBox.className = 'film kept'; put(filmBox, box, h('div', { class: 'head' }, h('b', { text: 'Moves like ' + m.name }), off(m, 'Leave the movement out')), h('p', { class: 'small', text: m.what + '. Say below who is to move so.' })); sync(); return; }
    filmBox.className = 'film'; if (!film) { put(filmBox); sync(); return; }
    const who = h('input', { type: 'text', placeholder: 'only where there are several', 'aria-label': 'Which body is meant', oninput: () => { film.who = who.value; } });
    put(filmBox, film.trim.el, h('div', { class: 'head' }, h('b', { text: 'Moves like somebody in ' + film.file.name }), off(film, 'Remove the film')), h('label', { class: 'who small' }, 'Which body ', who), h('p', { class: 'small faint', text: 'A person, or an animal on four legs seen from the side. Say below who is to move so.' })); sync();
  }
  /** Sends the clip over before the message that needs it. */
  async function sendFilm() {
    if (!film) return undefined; const part = film.trim.value();
    if (!film.id) { say('Taking the film in'); const r = await fetch('/api/clip', { method: 'POST', headers: { 'x-armature-secret': K, 'x-armature-name': encodeURIComponent(film.file.name) }, body: film.file }), got = await r.json().catch(() => ({})); if (!r.ok) throw new Error(got.error || 'the clip could not be taken in'); film.id = got.clip; say(''); }
    return { clip: film.id, name: film.file.name, ...part, who: film.who };
  }
  // 3D models that are to be used in the scene: each is read at once, so that whatever is wrong with one is said before the message goes.
  const models = [], modelBox = h('div', { class: 'models', hidden: true }), isModel = f => /\.(glb|gltf|fbx|obj|stl|ply|blend)$/i.test(f.name || '');
  function drawModels() { modelBox.hidden = !models.length; put(modelBox, models.map((m, i) => h('div', { class: 'model small' }, icon('cube'), h('b', { text: m.name }), h('span', { class: 'faint', text: m.what || 'Reading it' }), h('button', { class: 'btn quiet icon small', 'aria-label': 'Leave ' + m.name + ' out', title: 'Leave it out', onclick: () => { models.splice(i, 1); drawModels(); ta.focus(); } }, icon('x'))))); sync(); }
  async function addModel(f) { const m = { name: f.name, what: '' }; models.push(m); drawModels(); try { const r = await fetch('/api/asset', { method: 'POST', headers: { 'x-armature-secret': K, 'x-armature-name': encodeURIComponent(f.name) }, body: f }), got = await r.json().catch(() => ({})); if (!r.ok) throw new Error(got.error || 'the model could not be read'); m.name = got.name; m.what = got.what; m.ready = true; } catch (e) { const i = models.indexOf(m); if (i >= 0) models.splice(i, 1); say(String(e.message || e), true); } drawModels(); }
  async function toPng(f) {
    const bmp = await createImageBitmap(f);
    for (let side = 1568; side >= 256; side = Math.round(side * 0.7)) {
      const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/png'); if (url.length < 5_000_000) return url;
    }
    throw new Error('too large');
  }
  async function addPics(files) {
    const given = [...(files || [])], shapes = given.filter(isModel), all = given.filter(f => !isModel(f)); if (shapes.length) { say(''); for (const f of shapes) addModel(f); if (!all.length) return; } const moving = all.find(isFilm); if (moving) { if (film) film.trim.drop(); moved = null; film = { file: moving, trim: trimmer({ file: moving, h, put, icon }) }; drawFilm(); }
    const list = all.filter(f => !isFilm(f) && /^image\/(png|jpeg|webp)$/.test(f.type)); if (!list.length) { say(moving ? '' : 'Pictures (PNG, JPEG, WebP) and films (MP4, MOV, WebM, GIF) can be attached.', !moving); return; }
    say('');
    for (const f of list) {
      if (pics.length >= MAX_PICS) { say('A message takes at most ' + MAX_PICS + ' pictures.', true); break; }
      try { pics.push({ url: await toPng(f), name: f.name || 'pasted picture' }); } catch { say('"' + (f.name || 'That picture') + '" could not be read.', true); }
    }
    drawPics();
  }
  function drawPics() {
    tray.hidden = !pics.length;
    put(tray, pics.map((p, i) => h('span', { class: 'pic' }, shot({ load: () => p.url, alt: 'Reference picture ' + (i + 1) + ': ' + p.name, small: true }), h('button', { 'aria-label': 'Remove picture ' + (i + 1), title: 'Remove', onclick: () => { pics.splice(i, 1); drawPics(); ta.focus(); } }, icon('x')))));
    sync();
  }
  const btn = h('button', { class: 'send', 'aria-label': 'Send', title: 'Send', onclick: submit }, icon('up')), stop = h('button', { class: 'btn', hidden: true, onclick: () => opts && opts.stop && opts.stop() }, icon('stop'), 'Stop');
  const doing = h('span', { class: 'doing' }), meter = h('span', { class: 'meter' }), status = h('div', { class: 'status', hidden: true, role: 'status' }, h('span', { class: 'dot running' }), doing, meter);
  const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(200, ta.scrollHeight) + 'px'; };
  let busy = false;
  function sync() { ensurePick(); const m = modelOf(S.pick.model); label.textContent = m ? m.id : 'Choose a model'; pick.title = m ? m.id + ', ' + (m.local ? 'on this Mac' : 'through ' + m.connection) : 'Choose the model'; modeBtn.hidden = !m; mode.textContent = m ? (S.pick.tier === 'auto' ? 'Automatic: ' + TIERS[modeOf(m)][0].toLowerCase() : TIERS[S.pick.tier][0]) + (S.pick.way === 'auto' || modeOf(m) === 'T0' ? '' : S.pick.way === 'free' ? ', its own forms' : ', from the kit') : ''; blind.hidden = !pics.length || !m || seesPictures(m);
    const can = !!m && seesPictures(m), d = (S.app && S.app.deep) || { cost: '', low: '' }; if (!can) deep = false; deepBtn.hidden = !m; deepBtn.disabled = !can; deepBtn.setAttribute('aria-checked', String(deep));
    deepBtn.title = can ? 'Five first versions in place of three with the best one built on, and more than twice the rounds of bettering it: ' + d.cost + ' of an ordinary build' : 'A deep build needs a model that can see pictures';
    deepNote.hidden = !deep; put(deepNote, 'A deep build takes ' + d.cost + ' of an ordinary one. ', d.low ? h('span', { class: 'warn', text: d.low + ' The limit is in Settings.' }) : null); btn.disabled = !ta.value.trim() || busy || models.some(m => !m.ready); }
  async function submit() {
    const text = ta.value.trim(); if (!text || busy || models.some(m => !m.ready)) return;
    if (!S.pick.model) { say('Connect a model first: open Models, then add a key or start a local runtime.', true); return; }
    busy = true; sync(); say('');
    try { await send({ text, images: pics.map(p => p.url), deep, clip: await sendFilm(), movement: moved ? moved.name : undefined, assets: models.map(m => m.name), way: S.pick.way, model: S.pick.model, tier: S.pick.tier }); deep = false; ta.value = ''; pics.length = 0; models.length = 0; dropFilm(); drawPics(); drawModels(); grow(); } catch (e) { say(String(e.message || e), true); }
    busy = false; sync();
  }
  const say = (t, bad) => { note.textContent = t; note.className = 'note' + (bad ? ' err' : ''); };
  ta.addEventListener('input', () => { grow(); sync(); });
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } });
  // Paste (Cmd+V) takes pictures from the clipboard; text pastes as usual.
  ta.addEventListener('paste', e => { const fs = [...((e.clipboardData && e.clipboardData.files) || [])].filter(f => f.type.startsWith('image/') || isFilm(f) || isModel(f)); if (fs.length) { e.preventDefault(); addPics(fs); } });
  const box = h('div', { class: 'box' }, tray, filmBox, modelBox, ta, h('div', { class: 'row' }, clip, like, pick, modeBtn, deepBtn, h('span', { class: 'grow' }), stop, btn), file, onlyFilm);
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  box.addEventListener('dragover', e => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; box.classList.add('drop'); } });
  box.addEventListener('dragleave', e => { if (!box.contains(e.relatedTarget)) box.classList.remove('drop'); });
  box.addEventListener('drop', e => { if (hasFiles(e)) { e.preventDefault(); box.classList.remove('drop'); addPics(e.dataTransfer.files); } });
  const out = { el: h('div', { class: 'composer' }, status, box, deepNote, blind, note), sync, say, move: take, films: () => onlyFilm.click(), focus: () => ta.focus(), set: v => { ta.value = v; grow(); sync(); ta.focus(); },
    /** Show what a run is doing, or nothing when the scene is idle. */
    running(r) { status.hidden = !r; stop.hidden = !r; btn.hidden = !!r; ta.disabled = !!r; clip.disabled = like.disabled = !!r; if (r) deepBtn.disabled = true; ta.placeholder = r ? 'Working on it. Stop to change course.' : placeholder; if (!r) return; stop.disabled = !!r.stopping;
      const calls = /^calling (.+)$/.exec(r.doing), what = r.stopping ? 'Stopping after this step' : r.waiting ? 'Waiting for your answer' : calls ? calls[1].split(', ').map(c => DOING[c] || c).join(', ') : r.doing;
      doing.textContent = r.stopping || r.waiting ? what : 'Turn ' + Math.max(1, r.turn) + ': ' + what; meter.textContent = [clock(r.seconds), thousands(r.tokens) + ' tokens', money(r.dollars)].filter(Boolean).join('   '); } };
  sync(); return out;
}

// ---------- start screen ----------
let startComposer = null;
function drawNew() {
  startComposer = composer('Describe the scene to build', async ({ text, ...more }) => { const r = await api('POST', '/api/scenes', { brief: text, ...more }); await tickApp(); go('scene', r.id); });
  const none = S.app && !allModels().length;
  put(main, h('div', { class: 'start' },
    h('h2', { text: 'What should we build?' }),
    h('p', { text: none ? 'Connect a model to begin: a hosted API with your own key, or a runtime on this Mac.' : 'Describe an object, a scene or a motion. Armature has the model build it in three.js, measures the result, and keeps going until every check passes.' }),
    none ? h('button', { class: 'btn go', onclick: () => go('models') }, icon('plug'), 'Connect a model') : startComposer.el,
    none ? null : h('div', { class: 'starters' }, STARTERS.map(([name, sign, text]) => h('button', { title: text, onclick: () => startComposer.set(text) }, icon(sign), name)), h('button', { title: 'Choose a film, and say who is to move like somebody in it', onclick: () => startComposer.films() }, icon('goes'), 'Moves like in a film')),
  ));
  if (!none) startComposer.focus();
}

// ---------- scene ----------
let sc = null;
const ins = (() => {
  const revlist = h('div', { class: 'revlist' }), act = h('span', { style: 'display:flex;gap:6px;flex:none' }), stage = h('div', { class: 'stage' }), tabs = h('div', { class: 'tabs', role: 'tablist' }), pane = h('div', { class: 'pane', role: 'tabpanel' });
  const split = h('div', { class: 'split', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Resize the conversation', tabindex: '0', title: 'Drag to resize' });
  const setW = w => { const v = Math.round(Math.max(330, Math.min(w, innerWidth * 0.58))); root.style.setProperty('--talk-w', v + 'px'); store.set('talk', String(v)); };
  split.addEventListener('pointerdown', e => { e.preventDefault(); split.setPointerCapture(e.pointerId); root.classList.add('dragging'); const move = ev => setW(ev.clientX - main.getBoundingClientRect().left), up = () => { root.classList.remove('dragging'); split.removeEventListener('pointermove', move); split.removeEventListener('pointerup', up); split.removeEventListener('pointercancel', up); }; split.addEventListener('pointermove', move); split.addEventListener('pointerup', up); split.addEventListener('pointercancel', up); });
  split.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setW(main.getBoundingClientRect().width + (e.key === 'ArrowLeft' ? -24 : 24)); } });
  // The scene and a button over its corner go full screen together, so the way out is on screen too (Esc also leaves).
  const full = h('button', { class: 'fullbtn', 'aria-label': 'Full screen', title: 'Full screen', onclick: () => { if (document.fullscreenElement) document.exitFullscreen(); else if (wrap.requestFullscreen) wrap.requestFullscreen().catch(() => undefined); } }, icon('expand'));
  const wrap = h('div', { class: 'stagewrap' }, stage, full);
  wrap.addEventListener('fullscreenchange', () => { const on = document.fullscreenElement === wrap; full.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen'); full.title = on ? 'Leave full screen (Esc)' : 'Full screen'; });
  insp.append(split, h('div', { class: 'bar' }, revlist, h('span', { class: 'grow' }), act), wrap, h('div', { class: 'detail' }, tabs, pane));
  return { revlist, act, stage, tabs, pane };
})();
function drawScene() {
  const title = h('h1', { text: '', title: 'Rename', style: 'cursor:text', onclick: rename }), chip = h('span', { class: 'chip' });
  const more = h('button', { class: 'btn quiet icon', 'aria-label': 'Scene options', 'aria-haspopup': 'menu', onclick: () => openMenu(more, menu => {
    menu.append(h('button', { class: 'item', onclick: () => { closeMenu(); rename(); } }, icon('pencil'), h('span', { class: 't', text: 'Rename' })),
      h('button', { class: 'item', onclick: async () => { closeMenu(); try { await api('POST', '/api/scenes/' + S.id + '/archive', { archived: true }); await tickApp(); go('new'); } catch (e) { sc.composer.say(String(e.message || e), true); } } }, icon('archive'), h('span', { class: 't', text: 'Archive' })),
      h('button', { class: 'item', onclick: () => { closeMenu(); confirmMenu(more, 'Delete this scene for good? Its revisions, pictures and exports are removed and cannot be brought back.', 'Delete for good', async () => { try { await api('DELETE', '/api/scenes/' + S.id); await tickApp(); go('new'); } catch (e) { sc.composer.say(String(e.message || e), true); } }); } }, icon('trash'), h('span', { class: 't', text: 'Delete' })));
  }) }, icon('dots'));
  function rename() {
    if (!S.scene || title.hidden) return;
    const box = h('input', { class: 'field grow', value: S.scene.title, maxlength: '60', 'aria-label': 'Scene name' }); let done = false;
    const end = async save => { if (done) return; done = true; const t = box.value.trim(); box.remove(); title.hidden = false; if (save && t && t !== S.scene.title) { title.textContent = t; try { await api('POST', '/api/scenes/' + S.id + '/rename', { title: t }); await tickApp(); } catch (e) { sc.composer.say(String(e.message || e), true); } } };
    box.addEventListener('keydown', e => { if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); }); box.addEventListener('blur', () => end(true));
    title.hidden = true; title.after(box); box.focus(); box.select();
  }
  const col = h('div', { class: 'col' }), talk = h('div', { class: 'talk', role: 'log', 'aria-live': 'polite' }, col);
  const comp = composer('Describe a change', async more => { await api('POST', '/api/scenes/' + S.id + '/message', more); tickScene(); }, { stop: async () => { try { await api('POST', '/api/scenes/' + S.id + '/stop', {}); } catch (e) { comp.say(String(e.message || e), true); } tickScene(); } });
  sc = { title, chip, talk, col, composer: comp, shown: null, detail: null, detailFor: null, paneFor: null, openQ: null, cards: new Map() };
  put(main, h('div', { class: 'top' }, title, chip, h('span', { class: 'grow' }), more), talk, comp.el);
  put(ins.revlist); put(ins.act); put(ins.stage); put(ins.tabs); put(ins.pane);
}
async function tickScene() {
  clearTimeout(sceneTimer); if (S.page !== 'scene') return;
  const id = S.id, mine = sc;
  try {
    const s = await api('GET', '/api/scenes/' + id + '?since=' + S.seq); if (S.page !== 'scene' || S.id !== id || sc !== mine) return;
    // Two calls can be under way at once, both asked from the same message on: what the first one brought is not drawn again.
    s.items = s.items.filter(i => i.n > S.seq);
    const first = !S.scene; S.scene = s; S.seq = Math.max(S.seq, s.seq);
    if (first && s.model && modelOf(s.model)) { S.pick.model = s.model; if (TIERS[s.tier]) S.pick.tier = s.tier; sc.composer.sync(); }
    if (!sc.title.hidden) sc.title.textContent = s.title; document.title = s.title + ' - Armature';
    const r = s.running;
    sc.chip.className = 'chip ' + (r ? 'run' : s.state === 'passing' ? 'ok' : s.state === 'failing' ? 'bad' : '');
    sc.chip.textContent = r ? (r.waiting ? 'Needs your answer' : 'Working') : s.state === 'passing' ? 'Every check passes' : s.state === 'unmeasured' ? 'Runs, not measured' : s.state === 'failing' ? s.failing + (s.failing === 1 ? ' check fails' : ' checks fail') : 'Nothing built yet';
    sc.composer.running(r);
    // A question that was open and is no longer waiting (answered elsewhere, or the run was stopped) closes.
    if (sc.openQ && (!r || r.waiting !== sc.openQ.item.id)) { sc.openQ.node.replaceWith(drawQuestion(Object.assign({}, sc.openQ.item, { answers: sc.openQ.sent || {} }), true)); sc.openQ = null; }
    const atEnd = sc.talk.scrollHeight - sc.talk.scrollTop - sc.talk.clientHeight < 80; let asked = null;
    for (const it of s.items) { const node = drawItem(it); if (node) { sc.col.append(node); if (sc.openQ && sc.openQ.node === node) asked = node; } }
    if (asked) sc.talk.scrollTop = Math.max(0, asked.getBoundingClientRect().top - sc.talk.getBoundingClientRect().top + sc.talk.scrollTop - 12); else if (s.items.length && (atEnd || first)) sc.talk.scrollTop = sc.talk.scrollHeight;
    if (s.items.some(i => i.kind === 'run' || i.kind === 'end') || first) { drawSideSoon(); }
    drawInspector();
  } catch (e) { if (sc === mine && sc) sc.composer.say(String(e.message || e), true); }
  clearTimeout(sceneTimer); sceneTimer = setTimeout(tickScene, S.scene && S.scene.running ? 700 : 2500);
}
let sideSoon = 0; function drawSideSoon() { clearTimeout(sideSoon); sideSoon = setTimeout(tickApp, 150); }
function showRevision(n) { S.insp.rev = S.scene && n === S.scene.current ? null : n; drawInspector(); }
/** What a model writes, as it means it: its labels, lists and emphasis are read out of the text and put together here, piece by piece, as text. Nothing it writes is ever taken for markup. */
function written(text) {
  const inline = s => s.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/).filter(Boolean).map(p => (/^\*\*[^*]+\*\*$/.test(p) ? h('b', { text: p.slice(2, -2) }) : /^`[^`]+`$/.test(p) ? h('code', { text: p.slice(1, -1) }) : p)), calmly = w => (w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w), out = []; let list = null, para = null;
  for (const line of text.split('\n')) {
    const t = line.trim(), point = /^(?:[-*\u2022]|(\d+)[.)])\s+(.+)$/.exec(t), label = /^(?:#+\s*)?(?:\*\*)?([A-Z][A-Za-z ,&-]{1,32}):?(?:\*\*)?:?\s*(.*)$/.exec(t), names = label && (/^\*\*[^*]+\*\*/.test(t) || /^#/.test(t) || (label[1] === label[1].toUpperCase() && /^[A-Z ,&-]+:/.test(t)));
    if (!t || /^[-_*]{3,}$/.test(t)) { list = para = null; continue; } if (point && !names) { const kind = point[1] ? 'ol' : 'ul'; if (!list || list.tagName !== kind.toUpperCase()) out.push(list = h(kind, {})); list.append(h('li', {}, inline(point[2]))); para = null; continue; }
    list = null; if (names) { out.push(para = h('p', {}, h('b', { class: 'label', text: calmly(label[1].trim()) }), label[2] ? inline(label[2].replace(/^\*\*\s*/, '')) : null)); continue; } if (para) para.append(' ', ...inline(t)); else out.push(para = h('p', {}, inline(t)));
  } return out;
}
function drawItem(it) {
  if (it.kind === 'user') {
    const id = S.id, shots = (it.images || []).map((name, i) => shot({ load: () => blobUrl('/api/scenes/' + id + '/reference?name=' + encodeURIComponent(name)), alt: 'Reference picture ' + (i + 1), small: true }));
    return h('div', { class: 'msg user' }, h('div', {}, shots.length ? h('span', { class: 'shots' }, shots) : null, it.clip ? h('span', { class: 'withclip' }, icon('film'), it.clip) : null, it.moves ? h('span', { class: 'withclip' }, icon('goes'), 'Moves like ' + it.moves) : null, (it.assets || []).map(n => h('span', { class: 'withclip' }, icon('cube'), n)), h('span', { text: it.text })));
  }
  if (it.kind === 'movement') {
    const id = S.id; return h('div', { class: 'card movement' }, h('div', { class: 'head' }, h('b', { text: 'The movement in your clip' }), h('span', { class: 'chip ok', text: it.moments + ' moments read' })), h('p', { class: 'small', text: it.what[0].toUpperCase() + it.what.slice(1) + '.' }),
      shot({ load: () => blobUrl('/api/scenes/' + id + '/movement?name=' + encodeURIComponent(it.name)), alt: 'Moments of the clip with the bones that were read over them', wait: 'Loading the moments' }),
      it.told && it.told.length ? h('ul', { class: 'fails' }, it.told.map(t => h('li', { text: t[0].toUpperCase() + t.slice(1) + '.' }))) : null, h('p', { class: 'small' }, 'Read by ' + it.by + ' and kept as "' + it.name + '", for every scene and any model. ', h('button', { class: 'link', text: 'Look at it', onclick: () => go('moves', it.name) })));
  }
  if (it.kind === 'model') return h('div', { class: 'msg model' }, written(it.text));
  if (it.kind === 'tool') {
    const t = TOOL[it.name] || ['cube', it.name];
    if (!it.isError) return h('div', { class: 'msg tool', title: it.note }, icon(t[0]), h('span', { text: t[1] }));
    // A call the harness sent back is part of the work, not a breakage: the model reads the reason and tries again.
    // It is shown quietly, with the reason a click away; a run that cannot get past one ends with its own message.
    return h('details', { class: 'msg tool retry' }, h('summary', {}, icon('refresh'), h('span', { text: t[1] + ': sent back for a correction' })), h('p', { text: it.note }));
  }
  if (it.kind === 'run') {
    const card = h('button', { class: 'card', title: 'Show this revision', onclick: () => showRevision(it.revision) },
      h('div', { class: 'head' }, h('b', { text: 'Revision ' + it.revision }), h('span', { class: 'chip ' + (it.fail ? 'bad' : it.measured === false ? '' : 'ok'), text: it.ran === false ? 'Did not run' : it.measured === false ? 'Runs, not measured' : it.fail ? it.pass + ' of ' + (it.pass + it.fail) + ' checks pass' : 'All ' + it.pass + ' checks pass' })),
      it.failing.length ? h('ul', { class: 'fails' }, it.failing.map(f => h('li', {}, h('b', { text: GATES[f.gate] || f.gate }), h('br', {}), f.message))) : null);
    sc.cards.set(it.revision, card); return card;
  }
  if (it.kind === 'seen') {
    const marks = Object.entries(it.marks || {}), mean = marks.length ? marks.reduce((a, [, v]) => a + v, 0) / marks.length : null, line = 'Judged by an eye that has not seen the program' + (mean === null ? '' : ': ' + mean.toFixed(1) + ' of 10');
    return h('details', { class: 'msg tool retry' }, h('summary', {}, icon('eye'), h('span', { text: line })), marks.length ? h('p', { text: marks.map(([k, v]) => k + ' ' + v).join(', ') + '.' }) : null, it.faults && it.faults.length ? h('ol', { class: 'faults' }, it.faults.map(f => h('li', { text: f }))) : null);
  }
  if (it.kind === 'note') return h('div', { class: 'msg tool' }, icon('spark'), h('span', { text: it.text }));
  if (it.kind === 'question') return drawQuestion(it);
  if (it.kind === 'end') {
    const cost = [it.turns + (it.turns === 1 ? ' turn' : ' turns'), thousands(it.tokens) + ' tokens', money(it.dollars), it.minutes >= 1 ? Math.round(it.minutes) + ' min' : ''].filter(Boolean).join(', ');
    const say = it.stop === 'complete' && it.empty ? 'It did not work: the picture is empty, and nothing you asked for can be seen in it. Ask again, or try another model.' : it.stop === 'complete' && it.measured === false ? 'Done. The scene runs. Measuring it would have taken too long, so nothing was checked.' : it.stop === 'complete' && it.passes ? 'Done: every check passes.' : it.stop === 'stuck' ? 'Stopped early to save tokens: the model kept repeating a call that failed (' + (it.error || 'the same error each time') + '). A more capable model, or a simpler mode beside the model, may get further.' + (it.passes ? ' Every check passes.' : '') : it.stop === 'stopped' ? 'Stopped.' : it.stop === 'error' ? 'It stopped on an error: ' + (it.error || 'unknown') + '.' : it.stop === 'refused' ? 'The model declined.' : ({ turns: 'It ran out of turns', time: 'It ran out of time', tokens: 'It ran out of tokens', 'gave-up': 'The model stopped early',  complete: 'It finished' }[it.stop] || 'It ended') + (it.passes ? '; every check passes.' : ' with checks still failing. The best revision is kept.');
    return h('div', { class: 'end' + (it.stop === 'error' || it.empty ? ' err' : it.passes ? ' ok' : '') }, icon(it.passes ? 'check' : it.stop === 'error' || it.empty ? 'x' : 'stop'), h('span', { text: say + ' ' + cost + '.' }));
  }
  return null;
}
const ASKS = /\s*\((say which|list them)\)\s*$/i;
function drawQuestion(it, closed) {
  const open = !closed && !it.answers && S.scene && S.scene.running && S.scene.running.waiting === it.id;
  const card = h('div', { class: 'card' });
  if (!open) { const given = it.answers || {}; card.append(h('div', { class: 'head' }, h('b', { text: Object.keys(given).length ? 'Your answers' : 'Questions, left at their defaults' })), h('ul', { class: 'fails answers' }, it.questions.map(q => h('li', {}, q.text + ' ', h('span', { text: given[q.id] || q.default }))))); return card; }
  const chosen = S.answers.get(it.id) || {}; S.answers.set(it.id, chosen);
  card.append(h('div', { class: 'head' }, h('b', { text: it.questions.length === 1 ? 'One question before building' : 'A few questions before building' })));
  for (const q of it.questions) {
    if (chosen[q.id] === undefined) chosen[q.id] = q.default;
    const free = h('input', { class: 'field', hidden: true, 'aria-label': q.text, oninput: () => { chosen[q.id] = free.value.trim(); } });
    const pick = (b, o) => { for (const x of opts.children) x.classList.toggle('on', x === b); const own = o === null || ASKS.test(o); free.hidden = !own; if (own) { free.placeholder = o === null ? 'Say it your own way' : o.replace(ASKS, '') + ': which?'; chosen[q.id] = free.value.trim(); free.focus(); } else chosen[q.id] = o; };
    const opts = h('div', { class: 'opts' }, q.options.map(o => h('button', { class: 'opt' + (o === chosen[q.id] ? ' on' : ''), text: o.replace(ASKS, ''), onclick: e => pick(e.currentTarget, o) })), h('button', { class: 'opt', text: 'Something else', onclick: e => pick(e.currentTarget, null) }));
    card.append(h('div', { class: 'q' }, h('p', { text: q.text }), h('p', { class: 'why', text: q.why }), opts, free));
  }
  const sendIt = async answers => { try { sc.openQ.sent = answers; await api('POST', '/api/scenes/' + S.id + '/answer', { question: it.id, answers }); tickScene(); } catch (e) { sc.composer.say(String(e.message || e), true); } };
  card.append(h('div', { class: 'acts' }, h('button', { class: 'btn go', text: 'Send answers', onclick: () => sendIt(Object.fromEntries(Object.entries(chosen).filter(([, v]) => v))) }), h('button', { class: 'btn quiet', text: 'Use the defaults', onclick: () => sendIt({}) })));
  sc.openQ = { item: it, node: card, sent: null };
  return card;
}

// ---------- the scene panel ----------
function drawInspector() {
  const s = S.scene, id = S.id; if (!s || !sc) return;
  const rev = S.insp.rev && s.revisionList.some(r => r.n === S.insp.rev) ? S.insp.rev : s.current, following = rev === s.current;
  // The bar steps through the history one revision at a time; the History tab draws all of it as a graph.
  const at = s.revisionList.findIndex(r => r.n === rev), here = s.revisionList[at], step = d => { const to = s.revisionList[at + d]; if (to) showRevision(to.n); };
  put(ins.revlist, !s.revisionList.length ? h('span', { class: 'faint', text: 'No revision yet' }) : [
    h('button', { class: 'btn quiet icon', 'aria-label': 'The revision before', title: 'The revision before', disabled: at <= 0, onclick: () => step(-1) }, icon('down', 'left')),
    h('button', { class: 'revnow', title: 'Open the history', onclick: () => { S.insp.tab = 'history'; sc.paneFor = null; drawInspector(); } }, h('span', { class: 'dot ' + (here && here.ran === false ? 'dead' : here && here.failing ? 'bad' : here && here.measured === false ? 'plain' : 'ok') }), h('b', { text: 'Revision ' + rev }), h('span', { class: 'faint', text: 'of ' + s.revisionList.length + (rev === s.current ? ', current' : '') })),
    h('button', { class: 'btn quiet icon', 'aria-label': 'The revision after', title: 'The revision after', disabled: at < 0 || at >= s.revisionList.length - 1, onclick: () => step(1) }, icon('down', 'right'))]);
  for (const [n, card] of sc.cards) card.classList.toggle('on', n === rev && s.revisionList.length > 1);
  put(ins.act, !following && !s.running ? h('button', { class: 'btn small', title: 'Make this revision the current one', onclick: async e => { e.currentTarget.disabled = true; try { await api('POST', '/api/scenes/' + id + '/revert', { revision: rev }); S.insp.rev = null; tickScene(); } catch (err) { sc.composer.say(String(err.message || err), true); } } }, icon('undo'), 'Restore revision ' + rev) : null);
  put(ins.tabs, [['history', 'History'], ...(sc.detail && sc.detail.sizes ? [['sizes', 'Sizes']] : []), ['gates', 'Checks'], ['views', 'Views'], ['digest', 'Measurements'], ['code', 'Code'], ['export', 'Export']].map(([t, name]) => h('button', { class: S.insp.tab === t ? 'on' : '', role: 'tab', 'aria-selected': String(S.insp.tab === t), text: name, onclick: () => { S.insp.tab = t; sc.paneFor = null; drawInspector(); } })));
  if (!rev) { if (sc.shown !== 'none:' + !!s.running) { sc.shown = 'none:' + !!s.running; put(ins.stage, h('div', { class: 'empty', text: s.running ? 'The scene will appear here as soon as the model runs it.' : 'Nothing has been built yet.' })); } put(ins.pane); return; }

  // A revision whose program did not run has no scene: the stage says so and says why, in place of a picture that cannot load.
  const entry = s.revisionList.find(r => r.n === rev), lastRan = s.revisionList.filter(r => r.ran !== false).at(-1);
  if (entry && entry.ran === false) {
    if (sc.shown !== 'dead:' + rev) {
      sc.shown = 'dead:' + rev;
      put(ins.stage, h('div', { class: 'empty dead' }, h('b', { text: 'Revision ' + rev + ' did not run' }), h('p', { text: entry.error || 'The program stopped on an error.' }),
        lastRan ? h('button', { class: 'btn small', text: 'Show revision ' + lastRan.n + ', the last one that ran', onclick: () => showRevision(lastRan.n) }) : h('p', { class: 'faint', text: s.running ? 'The model is working on it. Nothing has run yet.' : 'No revision has run yet, so there is no scene to show.' })));
    }
  }
  // The stage: the scene itself, running, for the current revision; a sheet of views for an earlier one.
  const want = entry && entry.ran === false ? sc.shown : (following ? 'live:' : 'sheet:') + rev;
  if (sc.shown !== want) {
    sc.shown = want;
    const hint = h('div', { class: 'hint', text: 'Revision ' + rev + ', an earlier one' }), views = () => shot({ load: () => blobUrl('/api/scenes/' + id + '/view?n=' + rev + '&kind=overview'), alt: 'Views of revision ' + rev, wait: 'Drawing the views of revision ' + rev });
    put(ins.stage, views(), hint);
    if (following) {
      hint.textContent = 'Preparing the live scene';
      api('POST', '/api/scenes/' + id + '/live', {}).then(r => { if (!sc || sc.shown !== want) return; liveScene(r.token, want, hint); }, () => { if (sc && sc.shown === want) hint.textContent = 'Showing views: the live scene could not start.'; });
    }
  }
  if (sc.detailFor !== rev) { sc.detailFor = rev; sc.detail = null; sc.paneFor = null; api('GET', '/api/scenes/' + id + '/revision?n=' + rev).then(d => { if (sc && sc.detailFor === rev) { sc.detail = d; sc.paneFor = null; if (!d.sizes && S.insp.tab === 'sizes') S.insp.tab = 'gates'; drawInspector(); } }, () => undefined); }
  drawPane(rev);
}
/** The running scene over its picture: the picture stays until the scene has drawn itself, so that nobody looks at an empty stage. */
function liveScene(token, want, hint) {
  const frame = h('iframe', { class: 'coming', title: 'The scene, running', sandbox: 'allow-scripts allow-pointer-lock', src: '/live/' + token + '#explore' }); let done = false;
  const settle = ok => { if (done) return; done = true; removeEventListener('message', heard); if (!sc || sc.shown !== want) return; if (ok) { frame.classList.remove('coming'); for (const e of [...ins.stage.children]) if (e !== frame && e !== hint) e.remove(); hint.textContent = 'Drag to look around, scroll to zoom, right-drag to move'; } else { frame.remove(); hint.textContent = 'Showing views: the live scene could not start.'; } };
  // The page of a scene says when it stands. One that was exported by an earlier Armature says nothing: it is shown a moment after it has loaded.
  const heard = e => { if (e.source !== frame.contentWindow) return; if (e.data === 'armature:ready') settle(true); if (e.data === 'armature:failed') settle(false); };
  addEventListener('message', heard); frame.addEventListener('load', () => setTimeout(() => settle(true), 4000)); ins.stage.insertBefore(frame, hint);
}
function drawPane(rev) {
  const key = S.insp.tab + ':' + rev + ':' + (sc.detail ? 1 : 0) + ':' + S.insp.sheet + (S.insp.tab === 'history' ? ':' + S.scene.current + ':' + S.scene.revisionList.map(r => r.n + (r.ran === false ? 'd' : r.failing ? 'b' : 'o')).join('') : ''); if (sc.paneFor === key) return; sc.paneFor = key;
  const d = sc.detail, id = S.id, pane = ins.pane;
  if (S.insp.tab === 'history') { put(pane, historyTree({ revs: S.scene.revisionList, current: S.scene.current, shown: rev, pick: showRevision, h, ago })); const on = pane.querySelector('.row.on'); if (on) on.scrollIntoView({ block: 'nearest' }); return; }
  if (S.insp.tab === 'views') {
    const seg = h('div', { class: 'seg' }, [['overview', 'Overview'], ['form', 'Form'], ['marks', 'Marks'], ['ortho', 'Top, front, side'], ['wire', 'Wireframe']].map(([k, name]) => h('button', { class: S.insp.sheet === k ? 'on' : '', text: name, onclick: () => { S.insp.sheet = k; sc.paneFor = null; drawPane(rev); } })));
    const here = S.scene.revisionList.find(r => r.n === rev), none = text => put(pane, h('div', { class: 'stack' }, seg, h('p', { class: 'nothing', text })));
    // Views are pictures of the built scene from fixed angles. A revision whose program did not run has none.
    if (here && here.ran === false) { none('Revision ' + rev + ' did not run, so there is nothing to picture. Views are sheets of the built scene from fixed angles: an overview, its form in plain clay, numbered parts, top, front and side, and its wireframe.'); return; }
    const sheet = S.insp.sheet; put(pane, h('div', { class: 'stack' }, seg, shot({ load: () => blobUrl('/api/scenes/' + id + '/view?n=' + rev + '&kind=' + sheet), alt: 'Views of revision ' + rev, wait: 'Drawing the views', cls: 'sheet ' + sheet }))); return;
  }
  if (S.insp.tab === 'export') {
    const msg = h('p', { class: 'muted small', style: 'margin:0', 'aria-live': 'polite', text: 'The current revision as files that run without Armature, or the whole scene as one file to keep, send, or open in another Armature.' });
    const size = h('input', { type: 'number', min: '1', max: '5000', step: '1', placeholder: 'as it is', 'aria-label': 'Longest side in millimetres', class: 'mm' });
    const one = (format, name, about, file, as) => h('button', { onclick: async e => { const b = e.currentTarget; b.disabled = true; msg.textContent = 'Exporting ' + file; msg.className = 'muted small'; try { const r = await api('POST', '/api/scenes/' + id + '/export', format === 'stl' || format === '3mf' ? { formats: [format], ...(Number(size.value) > 0 ? { longest: Number(size.value) } : {}) } : { formats: [format] }); const u = await blobUrl('/api/scenes/' + id + '/file?name=' + file); const a = h('a', { href: u, download: as || file }); document.body.append(a); a.click(); a.remove(); msg.textContent = 'Saved ' + (as || file) + '. A copy is in ' + r.dir + '.' + (r.notes.length ? ' ' + r.notes.join('. ') + '.' : ''); } catch (err) { msg.textContent = String(err.message || err); msg.className = 'err small'; } b.disabled = false; } }, h('b', { text: name }), h('span', { text: about }));
    put(pane, h('div', { class: 'stack' }, h('div', { class: 'exports' }, one('html', 'Web page', 'One HTML file, opens anywhere', 'scene.html'), one('module', 'JavaScript module', 'To mount in your own page', 'scene.mjs'), one('glb', '3D model', 'GLB, for other 3D tools', 'scene.glb'), one('armature', 'Armature file', 'The whole scene with its history', 'scene.armature', (S.scene.title.replace(/[^\w -]+/g, '').trim() || 'scene') + '.armature')),
      h('h4', { text: 'To print or mill' }), h('div', { class: 'exports' }, one('stl', 'STL', 'One closed body, for any slicer', 'scene.stl'), one('3mf', '3MF', 'The same, with parts, colours and units', 'scene.3mf')), h('label', { class: 'faint small' }, 'Longest side in mm ', size, ' Parts that were described in millimetres keep their own size.'), msg)); return;
  }
  if (!d) { put(pane, h('p', { class: 'faint', text: 'Loading' })); return; }
  // A part that is to be made: what was asked for beside what it measures.
  if (S.insp.tab === 'sizes' && d.sizes) {
    const parts = [...new Set(d.sizes.rows.map(r => r.part))], wrong = d.sizes.rows.filter(r => !r.ok).length;
    put(pane, h('div', { class: 'stack' }, h('p', { class: 'small ' + (wrong ? 'err' : 'muted'), style: 'margin:0', text: wrong ? wrong + (wrong === 1 ? ' size is' : ' sizes are') + ' not what was asked for.' : 'Every size that was asked for is there, measured on the finished part.' }), parts.map(part => [parts.length > 1 ? h('h4', { text: part }) : null,
      h('table', { class: 'sizes' }, h('thead', {}, h('tr', {}, ['', 'Asked for', 'Measured'].map(t => h('th', { scope: 'col', text: t })))), h('tbody', {}, d.sizes.rows.filter(r => r.part === part).map(r => h('tr', { class: r.ok ? 'ok' : 'bad' }, h('th', { scope: 'row' }, icon(r.ok ? 'check' : 'x'), h('span', {}, r.what, r.where ? h('small', { text: r.where }) : null)), h('td', { text: r.asked }), h('td', { text: r.measured }))))),
      d.sizes.told.filter(t => t.part === part).map(t => h('p', { class: 'small faint', style: 'margin:0', text: t.text + '.' }))]))); return;
  }
  if (S.insp.tab === 'gates') { put(pane, [...d.gates.filter(g => !g.ok), ...d.gates.filter(g => g.ok)].map(g => h('div', { class: 'gate ' + (g.ok ? 'ok' : 'bad') }, icon(g.ok ? 'check' : 'x'), h('span', { class: 'name', text: GATES[g.gate] || g.gate }), h('span', { class: 'id', text: g.gate }), g.message ? h('span', { class: 'why', text: g.message }) : null))); return; }
  put(pane, h('pre', { class: 'code', text: (S.insp.tab === 'code' ? d.program : d.digest) || 'Nothing was recorded for this revision.' }));
}

// ---------- models ----------
function drawModels() {
  if (!S.app) return;
  const sig = JSON.stringify([S.app.connections, S.app.probes, [...S.openConn], [...S.allModels]]);
  const typing = main.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.value;
  if (sig === S.modelsSig || (typing && S.modelsSig)) return; S.modelsSig = sig;
  const conns = S.app.connections, msg = h('p', { class: 'small say', 'aria-live': 'polite' });
  const say = (t, bad) => { msg.textContent = t; msg.className = 'small say ' + (bad ? 'err' : 'muted'); };
  const act = async (work, okText) => { try { await work(); if (okText) say(okText); } catch (e) { say(String(e.message || e), true); } S.modelsSig = ''; await tickApp(); };
  const row = c => {
    const needs = !c.local && (c.key === 'none' || c.status === 'error') && c.status !== 'connected', open = S.openConn.has(c.id) || c.status === 'error';
    const chip = c.status === 'connected' ? h('span', { class: 'chip ok', text: c.local ? 'Running' : 'Connected' }) : c.status === 'error' ? h('span', { class: 'chip bad', text: 'Not working' }) : c.status === 'unknown' ? h('span', { class: 'chip', text: 'Checking' }) : null;
    const about = c.status === 'connected' ? c.detail : c.status === 'offline' ? 'Not running. Start it, then check again.' : c.status === 'needs-key' ? '' : '';
    const body = h('div', { class: 'body' });
    if (needs && open) {
      const key = h('input', { class: 'field', type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'Paste the API key', 'aria-label': c.name + ' API key' }), keep = h('input', { type: 'checkbox', checked: !!S.app.keychain });
      const save = () => { const v = key.value; key.value = ''; if (!v.trim()) return; return act(async () => { const r = await api('POST', '/api/connections/' + c.id + '/key', { key: v, remember: keep.checked }); S.openConn.delete(c.id); if (r.note) say(r.note, true); }); };
      key.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
      if (c.status === 'error') body.append(h('p', { class: 'err small', style: 'margin:0 0 8px', text: c.detail }));
      body.append(h('div', { class: 'line' }, key, h('button', { class: 'btn go', text: 'Save key', onclick: save })), h('div', { class: 'line', style: 'margin-top:8px' }, S.app.keychain ? h('label', { class: 'check' }, keep, 'Remember it in the macOS Keychain') : h('span', { class: 'faint small', text: 'Kept in memory until you quit Armature.' }), h('span', { class: 'grow' }), c.keysUrl ? h('a', { class: 'small', href: c.keysUrl, target: '_blank', rel: 'noreferrer noopener', text: 'Get a key from ' + c.name }) : null));
      setTimeout(() => { if (S.openConn.has(c.id) && key.isConnected && !main.contains(document.activeElement)) key.focus(); }, 0);
    }
    if (c.status === 'connected' && c.models.length) {
      const all = S.allModels.has(c.id), shown = c.models.slice(0, all ? 400 : 5);
      body.append(h('ul', { class: 'models' }, shown.map(m => { const p = (S.app.probes || []).find(x => x.spec === m.spec), going = p && !p.done;
        const probe = h('button', { class: 'btn quiet small', disabled: going, text: going ? 'Probing' : m.probed ? 'Probe again' : 'Probe', title: 'About 35 short calls that measure what the model can do' + (c.local ? '' : ', billed to your account'), onclick: () => { const start = () => act(() => api('POST', '/api/probe', { model: m.spec }), 'Probing ' + m.id + '. It takes a minute or two.'); if (c.local) start(); else confirmMenu(probe, 'Probing makes about 35 short calls to ' + m.id + ', billed to your ' + c.name + ' account.', 'Probe it', start); } });
        return h('li', {}, h('span', { class: 'm', title: m.id, text: m.id }), m.price ? h('span', { class: 'faint small', title: 'Dollars for a million tokens', text: '$' + m.price.in + ' in, $' + m.price.out + ' out' }) : null, h('span', { class: 'small ' + (m.probed ? 'muted' : 'faint'), title: m.probed ? 'Measured by a probe' : 'Assumed until you probe it', text: CAN[m.tier] + (m.probed ? '' : ', assumed') }), probe); }),
        c.models.length > shown.length ? h('li', {}, h('button', { class: 'btn quiet small', text: 'Show all ' + c.models.length, onclick: () => { S.allModels.add(c.id); S.modelsSig = ''; drawModels(); } })) : null));
      if (!c.local) body.append(h('div', { class: 'line', style: 'margin-top:10px' }, h('span', { class: 'faint small', text: c.key === 'keychain' ? 'The key is kept in the macOS Keychain.' : c.key === 'environment' ? 'The key comes from the environment this was started in.' : c.key === 'session' ? 'The key is kept in memory until you quit Armature.' : 'Signed in on this Mac; no key is needed here.' }), h('span', { class: 'grow' }), c.key === 'session' || c.key === 'keychain' ? h('button', { class: 'btn quiet small danger', text: 'Forget the key', onclick: () => act(() => api('DELETE', '/api/connections/' + c.id + '/key'), 'The key is forgotten.') }) : null));
    }
    return h('section', { class: 'conn' }, h('header', {}, h('b', { text: c.name }), chip, h('span', { class: 'muted small grow', style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap', text: about }),
      needs && c.status !== 'error' ? h('button', { class: 'btn small', text: open ? 'Cancel' : 'Add a key', onclick: () => { if (open) S.openConn.delete(c.id); else S.openConn.add(c.id); S.modelsSig = ''; drawModels(); } }) : null,
      h('button', { class: 'btn quiet icon', 'aria-label': 'Check ' + c.name + ' again', title: 'Check again', onclick: () => act(() => api('POST', '/api/connections/' + c.id + '/check', {})) }, icon('refresh')),
      c.custom ? h('button', { class: 'btn quiet icon', 'aria-label': 'Remove ' + c.name, title: 'Remove', onclick: e => confirmMenu(e.currentTarget, 'Remove ' + c.name + ' from Armature?', 'Remove', () => act(() => api('DELETE', '/api/connections/' + c.id))) }, icon('trash')) : null), body.childNodes.length ? body : null);
  };
  const name = h('input', { class: 'field', placeholder: 'Name', 'aria-label': 'Connection name', style: 'flex:0 1 180px' }), addr = h('input', { class: 'field', placeholder: 'https://host/v1', 'aria-label': 'Address' });
  const add = () => act(async () => { await api('POST', '/api/connections', { name: name.value, baseUrl: addr.value }); name.value = ''; addr.value = ''; }, 'Added.');
  addr.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
  const probing = (S.app.probes || []).find(p => !p.done), probed = (S.app.probes || []).filter(p => p.done).at(-1), short = spec => spec.replace(/^(anthropic|openai):/, '').split('@')[0];
  const local = conns.filter(c => c.local), hosted = conns.filter(c => !c.local);
  put(main, h('div', { class: 'page' }, h('div', { class: 'col' },
    h('h2', { text: 'Models' }), h('p', { class: 'lead', text: 'Armature works with any model it can reach: hosted APIs with your own key, and runtimes on this Mac. Hosted calls are billed to your account by the provider. Local ones cost nothing.' }), msg,
    probing ? h('p', { class: 'muted small', text: 'Probing ' + short(probing.spec) + ': ' + probing.line }) : probed ? h('p', { class: (probed.error ? 'err' : 'muted') + ' small', text: probed.error ? 'The probe of ' + short(probed.spec) + ' failed: ' + probed.error : 'Probed ' + short(probed.spec) + ': ' + probed.line }) : null,
    h('h3', { text: 'On this Mac' }), h('div', { class: 'group' }, local.map(row)),
    h('h3', { text: 'Hosted APIs' }), h('div', { class: 'group' }, hosted.map(row)),
    h('h3', { text: 'Another address' }),
    h('div', { class: 'group pad' }, h('p', { class: 'muted', style: 'margin:0 0 10px', text: 'Any server that speaks the OpenAI chat format: a broker, a company gateway, or a runtime on another port or machine.' }), h('div', { class: 'line' }, name, addr, h('button', { class: 'btn', text: 'Add', onclick: add }))),
  )));
}

// ---------- settings ----------
function drawSettings() {
  const b = S.app ? S.app.settings.budget : { maxTurns: 100, maxMinutes: 60, maxTokens: 2000000 }, msg = h('span', { class: 'small muted', 'aria-live': 'polite' });
  const num = (v, label) => h('input', { class: 'field', type: 'number', min: '1', value: String(v), 'aria-label': label }), turns = num(b.maxTurns, 'Turns'), minutes = num(b.maxMinutes, 'Minutes'), tokens = num(b.maxTokens, 'Tokens');
  put(main, h('div', { class: 'page' }, h('div', { class: 'col' },
    h('h2', { text: 'Settings' }), h('p', { class: 'lead', text: 'Limits for one run of a model on a scene. A run stops at whichever comes first and keeps its best revision.' }),
    h('h3', { text: 'Limits' }),
    h('div', { class: 'group pad' }, h('div', { class: 'form' }, h('label', { text: 'Turns' }), turns, h('label', { text: 'Minutes' }), minutes, h('label', { text: 'Tokens' }), tokens),
      h('div', { class: 'acts' }, h('button', { class: 'btn go', text: 'Save limits', onclick: async () => { try { await api('POST', '/api/settings', { budget: { maxTurns: Number(turns.value), maxMinutes: Number(minutes.value), maxTokens: Number(tokens.value) } }); msg.textContent = 'Saved.'; await tickApp(); } catch (e) { msg.textContent = String(e.message || e); } } }), msg)),
    h('h3', { text: 'Browser for measuring' }), h('div', { class: 'group pad' }, h('p', { class: 'muted', style: 'margin:0', text: S.app.browser && S.app.browser.pinned ? 'Scenes are measured in the pinned Chromium build, so the same scene measures the same on every run.' : 'Scenes are measured in ' + ((S.app.browser && S.app.browser.source) || 'another browser') + ', not the pinned Chromium build. Checks still run; measures of the look are reported but not relied on. To pin it, run: node scripts/browser.ts install' })),
    S.app.trash && S.app.trash.scenes ? [h('h3', { text: 'Trash from earlier versions' }), h('div', { class: 'group pad' }, h('p', { class: 'muted', style: 'margin:0 0 10px', text: 'Deleting a scene used to move it to the .armature/trash folder. ' + S.app.trash.scenes + (S.app.trash.scenes === 1 ? ' scene is' : ' scenes are') + ' still there. Deleting now removes a scene for good.' }), h('button', { class: 'btn danger', text: 'Empty the trash', onclick: e => confirmMenu(e.currentTarget, 'Remove ' + S.app.trash.scenes + (S.app.trash.scenes === 1 ? ' scene' : ' scenes') + ' in the trash for good? This cannot be undone.', 'Empty the trash', async () => { try { await api('POST', '/api/trash/empty', {}); await tickApp(); drawSettings(); } catch (err) { msg.textContent = String(err.message || err); } }) }))] : null,
    h('h3', { text: 'Where things are kept' }), h('div', { class: 'group pad' }, h('p', { class: 'muted', style: 'margin:0', text: 'Scenes live in the .armature folder of the project, one folder each. Scenes made with the armature command or through an MCP client appear in this window too: all three work on the same folders. A key you type is kept in memory, or in the macOS Keychain if you ask; it is never written to a file.' })),
  )));
}

// ---------- app loop ----------
async function tickApp() {
  try { S.app = await api('GET', '/api/app'); ensurePick(); drawSide(); if (S.page === 'models') drawModels(); if (S.page === 'new' && startComposer) startComposer.sync(); if (sc && S.page === 'scene') sc.composer.sync(); }
  catch (e) { if (!S.app) put(main, h('div', { class: 'start' }, h('h2', { text: 'Armature is not answering' }), h('p', { text: String(e.message || e) }))); }
}
document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); setSide(root.classList.contains('no-side')); } });
addEventListener('pagehide', () => { fetch('/api/bye', { method: 'POST', keepalive: true, headers: { 'x-armature-secret': K } }).catch(() => undefined); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tickApp(); if (S.page === 'scene') tickScene(); } });
(async () => { await tickApp(); let was = allModels().length; drawMain(); setInterval(async () => { if (document.hidden) return; await tickApp(); const now = allModels().length; if (S.page === 'new' && !was !== !now) drawNew(); was = now; }, 4000); })();
