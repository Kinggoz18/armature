// The history of a scene drawn as a commit graph, newest first: one row per revision, a lane per
// line of work. A revision made after going back to an earlier one starts a new lane from it, as a
// branch does. Rows say whether the revision passes, fails or never ran, and which one is current.

/** Give each revision a lane. `revs` ascend by number; each has { n, parent }. A revision continues
 * its parent's lane when the parent is that lane's newest revision; otherwise it branches. */
export function lanes(revs) {
  const tip = [], lane = new Map(), known = new Set(revs.map(r => r.n));
  for (const r of revs) {
    const p = known.has(r.parent) ? r.parent : null;
    let at = p === null ? (tip.length ? -1 : 0) : tip.indexOf(p);
    // No parent on record (an old revision): it follows the revision before it.
    if (p === null && tip.length) at = lane.get(revs[revs.indexOf(r) - 1].n);
    if (at < 0) { at = tip.length; }
    tip[at] = r.n; lane.set(r.n, at);
  }
  return { lane, count: Math.max(1, tip.length) };
}

const NS = 'http://www.w3.org/2000/svg', ROW = 30, GAP = 16, PAD = 14;
const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };

/** Draw the graph. `o`: { revs: [{ n, parent, failing, ran, at }], current, shown, pick(n), h, ago }. */
export function historyTree(o) {
  const { h } = o, revs = o.revs, { lane, count } = lanes(revs), rows = [...revs].reverse();
  const y = n => rows.findIndex(r => r.n === n) * ROW + ROW / 2, x = n => PAD + lane.get(n) * GAP, width = PAD * 2 + (count - 1) * GAP;
  const svg = el('svg', { class: 'graph', width, height: rows.length * ROW, viewBox: `0 0 ${width} ${rows.length * ROW}`, 'aria-hidden': 'true' });
  const known = new Set(revs.map(r => r.n));
  // Lines first, so the dots sit on top of them.
  revs.forEach((r, i) => {
    const p = known.has(r.parent) ? r.parent : i ? revs[i - 1].n : null; if (p === null) return;
    const x1 = x(p), y1 = y(p), x2 = x(r.n), y2 = y(r.n);
    // Straight up the lane, or a curve out of the parent's lane where a branch starts.
    svg.append(el('path', { class: 'line lane' + (lane.get(r.n) % 6), d: x1 === x2 ? `M${x1} ${y1}L${x2} ${y2}` : `M${x1} ${y1}C${x1} ${y1 - ROW * 0.7} ${x2} ${y1 - ROW * 0.3} ${x2} ${y1 - ROW}L${x2} ${y2}` }));
  });
  for (const r of revs) svg.append(el('circle', { class: 'dot ' + (r.ran === false ? 'dead' : r.failing ? 'bad' : r.measured === false ? 'plain' : 'ok') + (r.n === o.current ? ' cur' : ''), cx: x(r.n), cy: y(r.n), r: r.n === o.current ? 5.5 : 4.5 }));
  const list = h('div', { class: 'rows', role: 'listbox', 'aria-label': 'Revisions, newest first' }, rows.map(r => {
    const state = r.ran === false ? 'did not run' : r.failing ? r.failing + (r.failing === 1 ? ' check fails' : ' checks fail') : r.measured === false ? 'runs, not measured' : 'every check passes';
    const branched = known.has(r.parent) && lane.get(r.parent) !== lane.get(r.n);
    return h('button', { class: 'row' + (r.n === o.shown ? ' on' : '') + (r.ran === false ? ' dead' : ''), role: 'option', 'aria-selected': String(r.n === o.shown), title: 'Revision ' + r.n + ': ' + state + (branched ? ', made after going back to revision ' + r.parent : ''), onclick: () => o.pick(r.n) },
      h('b', { text: 'Revision ' + r.n }), h('span', { class: 'state ' + (r.ran === false ? 'dead' : r.failing ? 'bad' : r.measured === false ? 'plain' : 'ok'), text: state }),
      branched ? h('span', { class: 'tag', text: 'from ' + r.parent }) : null, r.n === o.current ? h('span', { class: 'tag cur', text: 'current' }) : null,
      h('span', { class: 'grow' }), h('span', { class: 'when', text: o.ago(r.at) }));
  }));
  return h('div', { class: 'tree', style: `--graph-w:${width}px` }, svg, list);
}
