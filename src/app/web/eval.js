// The Evaluation section: the pilot that asks whether the harness helps. The same briefs are built
// by the same model with and without Armature's parts, then judged by measurement and by blind votes.
// This window never shows a picture of an output: the person here is the one who votes blind.
const ORDER = ['A', 'B', 'C', 'D', 'E', 'F'];
const ADDS = { A: 'the brief only', B: 'a run loop', C: 'the SDK', D: 'the sense and checks', E: 'the hands', F: 'the critic' };
const SEATS = { top: ['Reference', 'the strongest model you have'], mid: ['Mid-tier', 'the one most people would use'], local: ['On this Mac, with vision', 'reads the renders'], text: ['On this Mac, text only', 'reads measurements only'] };
const SAY = { idle: 'Not run', queued: 'Queued', running: 'Running', passing: 'Passes', failing: 'Fails', broken: 'Did not run', nothing: 'No output', error: 'Error', unjudged: 'Not judged' };
const plain = l => l.split(' · ').join(', ');
/** A model as a person names it: without the kind of API and the address it is served from. */
const short = m => String(m).replace(/^(anthropic|openai):/, '').split('@')[0];

export function evalPage(main, { api, h, put, icon, money, thousands, clock, models, go }) {
  let st = null, sel = null, folder = '', timer = 0, gone = false, seatSig = '', tickSig = '', capsSig = '';
  const active = () => st && (st.run.status === 'running' || st.run.status === 'stopping');
  const msg = h('p', { class: 'small say', 'aria-live': 'polite' }), say = (t, bad) => { msg.textContent = t; msg.className = 'small say ' + (bad ? 'err' : 'muted'); };
  const seats = h('div', { class: 'group' }), briefs = h('div', { class: 'ticks' }), conds = h('div', { class: 'ticks' }), planLine = h('p', { class: 'muted', style: 'margin:14px 0 0' });
  const paid = h('input', { type: 'checkbox', onchange: () => render() }), paidRow = h('label', { class: 'check', hidden: true }, paid, 'These calls are billed to my account');
  const start = h('button', { class: 'btn go', onclick: () => act(async () => { const r = await api('POST', '/api/eval/run', { briefs: [...sel.briefs], conditions: [...sel.conditions], roles: null, paid: paid.checked, folder }); folder = r.folder; paid.checked = false; }) });
  const stop = h('button', { class: 'btn', hidden: true, onclick: () => act(() => api('POST', '/api/eval/stop', {})) }, icon('stop'), 'Stop after this run');
  const into = h('select', { class: 'field', 'aria-label': 'Run folder', style: 'flex:0 1 240px', onchange: () => { folder = into.value; report.hidden = true; refresh(); } });
  const progress = h('span', { class: 'muted small', 'aria-live': 'polite' }), ladder = h('div', { class: 'ladder', role: 'table', 'aria-label': 'Runs by brief and condition' }), log = h('ul', { class: 'log' });
  const spent = h('p', { class: 'muted', style: 'margin:0' }), proj = h('ul', { class: 'log', style: 'margin-top:6px' }), report = h('pre', { class: 'report', hidden: true }), resultMsg = h('span', { class: 'small muted', 'aria-live': 'polite' });
  const reportBtn = h('button', { class: 'btn', text: 'Write the report', onclick: async () => { try { const r = await api('POST', '/api/eval/report', { folder }); report.textContent = r.text; report.hidden = false; resultMsg.textContent = 'Saved as ' + r.path; resultMsg.className = 'small muted'; } catch (e) { resultMsg.textContent = String(e.message || e); resultMsg.className = 'small err'; } } });
  const voteBtn = h('button', { class: 'btn', text: 'Vote blind', onclick: async () => { try { const r = await api('POST', '/api/eval/vote', { folder }); window.open(r.url, '_blank', 'noopener'); resultMsg.textContent = 'The voting page is open in another window: ' + r.pairs + (r.pairs === 1 ? ' pair.' : ' pairs.'); resultMsg.className = 'small muted'; } catch (e) { resultMsg.textContent = String(e.message || e); resultMsg.className = 'small err'; } } });
  const num = label => h('input', { class: 'field', type: 'number', min: '1', 'aria-label': label, style: 'width:110px;flex:none' }), turns = num('Turns'), minutes = num('Minutes'), tokens = num('Tokens');
  const saveCaps = h('button', { class: 'btn small', text: 'Save limits', onclick: () => act(() => api('POST', '/api/eval/options', { caps: { maxTurns: Number(turns.value), maxMinutes: Number(minutes.value), maxTokens: Number(tokens.value) } }), 'Saved.') });
  const hidden = h('input', { class: 'field', placeholder: '/a/path/outside/this/project/hidden.json', 'aria-label': 'Path of the hidden sheet' });
  const saveHidden = h('button', { class: 'btn small', text: 'Save', onclick: () => act(() => api('POST', '/api/eval/options', { hidden: hidden.value }), 'Saved.') });
  const note = h('p', { class: 'muted small', hidden: true, style: 'margin:0 0 10px' });

  put(main, h('div', { class: 'page wide' }, h('div', { class: 'col' },
    h('h2', { text: 'Evaluation' }),
    h('p', { class: 'lead', text: 'Does the harness help? The same briefs are built by the same model with and without Armature\'s parts, one part added at a time. Each result is measured, and you vote on pairs without knowing which is which.' }), msg,
    h('h3', { text: 'Models to compare' }), seats,
    h('h3', { text: 'What to run' }),
    note, h('div', { class: 'group pad' }, h('h4', { text: 'Briefs' }), briefs, h('h4', { text: 'Conditions, each adding one part' }), conds,
      h('h4', { text: 'Limits for each run' }), h('div', { class: 'line' }, turns, h('span', { class: 'muted', text: 'turns' }), minutes, h('span', { class: 'muted', text: 'minutes' }), tokens, h('span', { class: 'muted', text: 'tokens' }), saveCaps),
      planLine, h('div', { class: 'acts' }, start, stop, paidRow, h('span', { class: 'grow' }), h('span', { class: 'muted small', text: 'Write into' }), into)),
    h('h3', { text: 'Runs' }), h('div', { class: 'group pad' }, progress, ladder, log),
    h('h3', { text: 'Results' }),
    h('div', { class: 'group pad' }, spent, proj, h('div', { class: 'acts' }, voteBtn, reportBtn, resultMsg), h('p', { class: 'faint small', style: 'margin:10px 0 0', text: 'Vote before you read a report: the voting page hides which model and condition made each picture.' })),
    report,
    h('h3', { text: 'Hidden sheet' }),
    h('div', { class: 'group pad' }, h('p', { class: 'muted', style: 'margin:0 0 10px', text: 'Checks and facts the builder never sees, written by someone other than the builder and kept outside this project. Optional: without it, only the open checks are scored.' }), h('div', { class: 'line' }, hidden, saveHidden)),
  )));

  async function act(work, okText) { try { await work(); say(okText || ''); } catch (e) { say(String(e.message || e), true); } seatSig = ''; await refresh(); }
  function query() { const p = new URLSearchParams(); if (sel) { p.set('briefs', [...sel.briefs].join(',')); p.set('conditions', [...sel.conditions].join(',')); } if (folder) p.set('folder', folder); return p.toString(); }
  async function refresh() {
    clearTimeout(timer); if (gone) return;
    try {
      st = await api('GET', '/api/eval?' + query()); if (gone) return;
      if (!sel) { const pick = st.config.select || {}; sel = { briefs: new Set(pick.briefs || st.briefs.filter(b => !b.real).map(b => b.id)), conditions: new Set(pick.conditions || ORDER) }; st = await api('GET', '/api/eval?' + query()); if (gone) return; }
      render();
    } catch (e) { say(String(e.message || e), true); }
    timer = setTimeout(refresh, active() ? 1500 : 5000);
  }
  function ticks(box, items, set, label, title) { put(box, items.map(it => { const b = h('button', { class: 'opt' + (set.has(it.id) ? ' on' : ''), 'aria-pressed': String(set.has(it.id)), title: title ? title(it) : null, text: label(it), onclick: () => { if (active()) return; if (set.has(it.id)) set.delete(it.id); else set.add(it.id); b.classList.toggle('on'); b.setAttribute('aria-pressed', String(set.has(it.id))); refresh(); } }); return b; })); }
  function render() {
    const going = active(), all = models(), c = st.config;
    if (c.error) say('The evaluation\'s settings file has a mistake: ' + c.error + ' (' + c.path + ')', true);
    note.hidden = !c.note; note.textContent = c.note || '';
    // seats: rebuilt only when the choice of models or the seats change, so an open list is never replaced
    const sig = JSON.stringify([c.seats, all.map(m => m.spec), going]);
    if (sig !== seatSig && !seats.contains(document.activeElement)) {
      seatSig = sig;
      put(seats, c.seats.map(s => { const [name, about] = SEATS[s.role], known = s.model && all.some(m => m.spec === s.model);
        const pick = h('select', { class: 'field', 'aria-label': name, disabled: going, onchange: () => act(() => api('POST', '/api/eval/seat', { role: s.role, model: pick.value })) }, h('option', { value: '', text: 'Not used' }), s.model && !known ? h('option', { value: s.model, text: short(s.name) + ' (not connected)' }) : null,
          Object.entries(all.filter(m => (s.role === 'local' || s.role === 'text') ? m.local : true).reduce((g, m) => { (g[m.connection] = g[m.connection] || []).push(m); return g; }, {})).map(([conn, ms]) => h('optgroup', { label: conn }, ms.slice(0, 80).map(m => h('option', { value: m.spec, text: m.id })))));
        pick.value = s.model || '';
        return h('div', { class: 'rowline' }, h('div', { class: 'what' }, h('b', { text: name }), h('small', { text: about })), pick, s.model && !s.connected ? h('span', { class: 'chip bad', text: 'Not connected' }) : s.model && s.hosted ? h('span', { class: 'chip', text: s.priced ? 'Paid' : 'Paid, no price known' }) : s.model ? h('span', { class: 'chip', text: 'Free' }) : null); }),
        all.length ? null : h('div', { class: 'rowline' }, h('span', { class: 'muted grow', text: 'No model is connected yet.' }), h('button', { class: 'btn small', text: 'Connect models', onclick: () => go('models') })));
    }
    const ts = JSON.stringify([st.briefs, going]);
    if (ts !== tickSig) { tickSig = ts; ticks(briefs, st.briefs, sel.briefs, b => b.id + (b.real ? ' (real subject)' : ''), b => b.kind); ticks(conds, ORDER.map(id => ({ id })), sel.conditions, x => x.id + ': ' + ADDS[x.id]); }
    for (const b of [...briefs.children, ...conds.children]) b.disabled = going;
    const cs = JSON.stringify(c.caps); if (cs !== capsSig && c.caps && ![turns, minutes, tokens, hidden].includes(document.activeElement)) { capsSig = cs; turns.value = c.caps.maxTurns ?? ''; minutes.value = c.caps.maxMinutes ?? ''; tokens.value = c.caps.maxTokens ?? ''; hidden.value = c.hidden || ''; }
    for (const e of [turns, minutes, tokens, saveCaps, hidden, saveHidden, into]) e.disabled = going;
    const want = ['', ...st.folders]; if (JSON.stringify([...into.options].map(o => o.value)) !== JSON.stringify(want)) put(into, want.map(f => h('option', { value: f, text: f || 'A new run folder' }))); if (document.activeElement !== into) into.value = going ? (st.run.folder || '') : folder;

    const n = st.plan.total, hosted = st.plan.hosted.length > 0, runs = n === 1 ? '1 run' : n + ' runs';
    planLine.textContent = !c.seats.some(s => s.model) ? 'Put a model in at least one seat to begin.' : !n ? 'Nothing is selected: tick at least one brief and one condition.'
      : hosted ? runs + ', on ' + st.plan.hosted.map(short).join(' and ') + '. At most ' + (st.plan.ceiling === null ? 'an unknown amount (no price is known for it)' : money(st.plan.ceiling)) + ' if every run hits every limit; a typical run uses a small part of that.'
      : runs + ' on this Mac: they cost time only.';
    paidRow.hidden = !hosted || going; start.hidden = going; stop.hidden = !going;
    start.textContent = n ? 'Start ' + runs : 'Start'; start.disabled = !n || !!c.error || (hosted && !paid.checked);
    stop.disabled = st.run.status === 'stopping'; stop.lastChild.textContent = st.run.status === 'stopping' ? 'Stopping after this run' : 'Stop after this run';
    progress.textContent = st.run.status === 'failed' ? '' : going || st.run.status === 'done' ? st.run.done + ' of ' + st.run.total + ' done' + (st.run.folder ? ', in ' + st.run.folder : '') : st.run.folder ? 'Showing ' + st.run.folder : n ? 'Not started.' : '';
    if (st.run.status === 'failed') say('The run stopped: ' + st.run.error, true);

    // the ladder: one row for each brief and model, one column for each condition
    const rows = new Map(); for (const g of st.grid) { const k = g.brief + '|' + g.model; if (!rows.has(k)) rows.set(k, { brief: g.brief, model: g.model, cells: {} }); rows.get(k).cells[g.condition] = g; }
    const cols = ORDER.filter(x => st.grid.some(g => g.condition === x));
    ladder.style.gridTemplateColumns = 'minmax(120px, 1.4fr) repeat(' + Math.max(1, cols.length) + ', minmax(74px, 1fr))'; ladder.style.marginTop = rows.size ? '10px' : '0';
    put(ladder, rows.size ? [h('span', {}), cols.map(x => h('span', { class: 'hd', title: ADDS[x], text: x + ', ' + ADDS[x] }))] : null, [...rows.values()].map(r => [h('div', { class: 'lb' }, h('b', { text: r.brief }), h('small', { title: r.model, text: short(r.model) })), cols.map(x => { const g = r.cells[x]; if (!g) return h('div', { class: 'cell none' });
      const sub = g.state === 'running' ? clock(g.elapsed) + ', ' + g.last : g.state === 'failing' ? (g.fails || []).join(', ') : g.state === 'error' || g.state === 'broken' ? (g.detail || '') : '';
      const cost = g.turns !== undefined ? [money(g.dollars) || thousands(g.tokens) + ' tok', g.turns + ' turns'].join(', ') : '';
      return h('div', { class: 'cell ' + g.state, title: [SAY[g.state], sub, cost].filter(Boolean).join('. ') }, h('b', { text: SAY[g.state] || g.state }), h('small', { text: g.state === 'running' ? clock(g.elapsed) : cost })); })]));
    put(log, st.run.lines.slice().reverse().slice(0, 12).map(l => h('li', { text: plain(l) })));

    spent.textContent = !st.runs ? 'Nothing has run in this folder yet.' : st.runs + (st.runs === 1 ? ' run so far' : ' runs so far') + (st.spent ? ', ' + money(st.spent) + ' spent.' : '.') + (st.projection && st.projection.remaining ? ' ' + st.projection.remaining + ' of the whole pilot left' + (st.projection.dollars !== null ? ', about ' + money(st.projection.dollars) + ' at this rate.' : '.') : '');
    put(proj, st.projection ? st.projection.lines.slice(0, 8).map(l => h('li', { text: plain(l) })) : null);
    reportBtn.disabled = !st.runs; voteBtn.disabled = !st.pairs.total; voteBtn.textContent = st.pairs.total ? 'Vote blind (' + st.pairs.voted + ' of ' + st.pairs.total + ' done)' : 'Vote blind';
  }
  refresh();
  return () => { gone = true; clearTimeout(timer); };
}
