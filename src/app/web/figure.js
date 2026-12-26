// A movement as lines on the dark stage. At rest it is a chronophotograph, as people took them before there was film: several moments of it over one another. It moves when somebody looks at it. The lines come from the
// server ready made (host/figure.ts): for each moment every point, to the body's left, up and ahead, in heights.
const INK = { middle: [232, 234, 237], right: [255, 138, 115], left: [143, 180, 255] }, STAGE = [15, 16, 18], TAU = Math.PI * 2;
const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k)), css = c => 'rgb(' + c.join(',') + ')';
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Where a point is seen from so many degrees round the body: 0 from the front, 90 from its left; and from a little above. */
const seen = (yaw, tilt = 0.1) => { const a = (yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), ct = Math.cos(tilt), st = Math.sin(tilt); return (x, y, z) => { const near = x * s + z * c; return [x * c - z * s, y * ct - near * st, near]; }; };
const between = (f, u) => { const n = f.frames.length, x = f.loops ? (((u % 1) + 1) % 1) * n : Math.max(0, Math.min(1, u)) * (n - 1), i = Math.floor(x), k = x - i, a = f.frames[f.loops ? i % n : Math.min(n - 1, i)], b = f.frames[f.loops ? (i + 1) % n : Math.min(n - 1, i + 1)]; return k < 1e-3 ? a : a.map((v, j) => v + (b[j] - v) * k); };

/** What of a movement has to fit into the picture, seen from there. */
function room(f, yaw, spread) {
  const at = seen(yaw), b = [Infinity, Infinity, -Infinity, -Infinity]; f.frames.forEach((p, i) => { const by = spread(i / f.frames.length); for (let k = 0; k < p.length; k += 3) { const [x, y] = at(p[k], p[k + 1], p[k + 2]); b[0] = Math.min(b[0], x + by); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + by); b[3] = Math.max(b[3], y); } }); return [b[0] - 0.1, Math.min(b[1], -0.02) - 0.04, b[2] + 0.1, b[3] + 0.1];
}
/** One moment of it. `faint`: 0 in full, 1 not to be seen. */
function lines(g, f, p, yaw, px, x0, y0, faint, thick) {
  const at = seen(yaw), P = []; for (let k = 0; k < p.length; k += 3) { const [x, y, near] = at(p[k], p[k + 1], p[k + 2]); P.push([x0 + x * px, y0 - y * px, near]); }
  const parts = f.lines.map(l => ({ l, near: l.points.reduce((a, i) => a + P[i][2], 0) / l.points.length })).sort((a, b) => a.near - b.near), far = parts[0].near, deep = Math.max(1e-6, parts[parts.length - 1].near - far);
  g.lineCap = g.lineJoin = 'round'; for (const { l, near } of parts) {
    const back = 0.42 * (1 - (near - far) / deep), c = css(mix(INK[l.side], STAGE, Math.min(0.94, faint + (1 - faint) * back)));
    // What is nearer lies over what is behind it, and is kept clear of it by a line of the stage's own dark.
    for (const [w, ink] of faint > 0.3 ? [[thick, c]] : [[thick * 2.2, css(STAGE)], [thick, c]]) { g.strokeStyle = ink; g.lineWidth = w; g.beginPath(); l.points.forEach((i, k) => (k ? g.lineTo(P[i][0], P[i][1]) : g.moveTo(P[i][0], P[i][1]))); g.stroke(); }
    if (l.points.includes(f.head.point)) { const h = P[f.head.point]; g.beginPath(); g.arc(h[0], h[1], f.head.radius * px, 0, TAU); g.fillStyle = css(STAGE); g.fill(); g.strokeStyle = c; g.lineWidth = thick; g.stroke(); }
  }
}
/** The ground: a line, and marks on it that go by under who goes somewhere. */
function ground(g, f, yaw, px, x0, y0, w, on) {
  g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y0 + 0.5); g.lineTo(w, y0 + 0.5); g.stroke(); const way = -Math.sin((yaw * Math.PI) / 180) * f.travel * px; if (Math.abs(way) < 4) return;
  const gap = Math.abs(way) / Math.max(1, Math.round(Math.abs(way) / 44)), off = (((-on * way + x0) % gap) + gap) % gap; g.strokeStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); for (let x = off; x < w; x += gap) { g.moveTo(x, y0 + 1); g.lineTo(x, y0 + 6); } g.stroke();
}

/**
 * A figure in a box of its own. `still`: at rest it shows its chronophotograph, and moves while `play` is on. `turn`: it can be turned with the pointer or the arrow keys.
 * Gives { el, set, play, at, moment }: `at(u)` holds it at a moment, `moment` is called with where it is.
 */
export function figureView({ figure, still = false, turn = false, label = '', speed = () => 1, moment = null }) {
  const canvas = document.createElement('canvas'), el = document.createElement('div'); el.className = 'figure' + (turn ? ' turns' : ''); el.append(canvas); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', label);
  const own = figure.body === 'four' ? (figure.from < 0 ? -90 : 90) : Math.abs(figure.from) > 100 ? 35 : figure.from; let f = figure, yaw = own, on = false, held = null, u = 0, last = 0, raf = 0, w = 0, h = 0, wait = 0; const g = canvas.getContext('2d');
  const size = () => { const r = el.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1); w = r.width; h = r.height; canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k)); g.setTransform(k, 0, 0, k, 0, 0); };
  function draw() {
    if (!w || !h) return; g.clearRect(0, 0, w, h); const pad = Math.min(26, 0.08 * h) + 6;
    if (still && !on && held === null) {
      // Eight moments of one round, each a little further on: as far as it went, or as much as keeps them apart.
      const N = f.body === 'four' ? 7 : 8, side = -Math.sin((yaw * Math.PI) / 180), way = Math.abs(side * f.travel) > 0.5 ? side * f.travel * (f.body === 'four' ? Math.min(1, 3.2 / Math.abs(side * f.travel)) : 1.4) : f.body === 'four' ? 2.4 * Math.sign(side || 1) : 2.6, spread = q => way * (q - 0.5), b = room(f, yaw, spread), px = Math.min((w - 2 * pad) / (b[2] - b[0]), (h - 2 * pad) / (b[3] - b[1])), x0 = w / 2 - ((b[0] + b[2]) / 2) * px, y0 = h - pad + b[1] * px;
      ground(g, { ...f, travel: 0 }, yaw, px, x0, y0, w, 0); for (let i = 0; i < N; i++) { const q = i / (N - 1); lines(g, f, between(f, f.loops ? q * 0.999 : q), yaw, px, x0 + spread(q) * px, y0, i === N - 1 ? 0 : 0.86 - 0.5 * q, Math.min(1, h / 100) * (i === N - 1 ? 2.4 : 1.5)); } return;
    }
    const at = held ?? u, b = room(f, yaw, () => 0), px = Math.min((w - 2 * pad) / Math.max(b[2] - b[0], 1.2), (h - 2 * pad) / (b[3] - b[1])), x0 = w / 2 - ((b[0] + b[2]) / 2) * px, y0 = h - pad + b[1] * px; ground(g, f, yaw, px, x0, y0, w, f.loops ? at : 0); lines(g, f, between(f, at), yaw, px, x0, y0, 0, Math.max(Math.min(2.4, h / 42), Math.min(5, px / 62))); if (moment) moment(((at % 1) + 1) % 1);
  }
  function tick(t) {
    raf = 0; if (!on || !el.isConnected) return; const dt = Math.min(0.1, (t - (last || t)) / 1000) * speed(); last = t;
    // What is done once stands still for a moment before it is done again.
    if (f.loops) u += dt / f.seconds; else if (wait > 0) { wait -= dt; if (wait <= 0) u = 0; } else { u += dt / f.seconds; if (u >= 1) { u = 1; wait = 0.7; } } draw(); raf = requestAnimationFrame(tick);
  }
  const watch = new ResizeObserver(() => { if (!el.isConnected) { watch.disconnect(); return; } size(); draw(); }); watch.observe(el);
  const out = {
    el, play(yes) { on = yes; if (yes) { held = null; last = 0; if (!raf) raf = requestAnimationFrame(tick); } else draw(); }, playing: () => on,
    /** Holds it at a moment, or lets it go again. */ at(v) { held = v; if (v !== null) { u = v; on = false; } draw(); }, now: () => held ?? u, set(next) { f = next; draw(); }, home() { yaw = own; draw(); },
  };
  if (turn) {
    el.tabIndex = 0; el.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); el.focus(); el.setPointerCapture(e.pointerId); let x = e.clientX; const move = ev => { yaw -= (ev.clientX - x) * 0.6; x = ev.clientX; draw(); }, up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); }; el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); });
    el.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); yaw += e.key === 'ArrowLeft' ? 10 : -10; draw(); } else if (e.key === 'Home') { e.preventDefault(); out.home(); } }); el.addEventListener('dblclick', () => out.home());
  }
  return out;
}

/** The time of one round as the feet tell it: a bar for each foot while it is on the ground, and a hand that can be dragged along. */
export function footfalls({ figure: f, h, onAt }) {
  const rows = f.stands.filter(s => s.spans.length), hand = h('div', { class: 'hand', 'aria-hidden': 'true' }), bars = s => s.spans.flatMap(([a, b]) => (b > 1 && f.loops ? [[a, 1], [0, b - 1]] : [[a, Math.min(1, b)]])).filter(([a, b]) => b > a);
  const track = h('div', { class: 'track', role: 'slider', tabindex: '0', 'aria-label': 'Moment', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', title: 'Drag to look at one moment' }, rows.length ? rows.map(s => h('div', { class: 'foot' }, bars(s).map(([a, b]) => h('i', { class: /^Left/.test(s.foot) ? 'left' : 'right', style: 'left:' + 100 * a + '%;width:' + 100 * (b - a) + '%' })))) : h('div', { class: 'foot' }), hand);
  const el = h('div', { class: 'falls' }, h('div', { class: 'names', 'aria-hidden': 'true' }, rows.map(s => h('span', { text: s.foot }))), track); let at = 0;
  const show = u => { at = u; hand.style.left = 100 * u + '%'; const n = String(Math.round(100 * u)); if (track.getAttribute('aria-valuenow') !== n) { track.setAttribute('aria-valuenow', n); track.setAttribute('aria-valuetext', (u * f.seconds).toFixed(2) + ' s of ' + f.seconds.toFixed(2) + ' s'); } }, pick = u => { const v = Math.max(0, Math.min(0.999, u)); show(v); onAt(v); };
  track.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); track.focus(); track.setPointerCapture(e.pointerId); const r = track.getBoundingClientRect(), go = ev => pick((ev.clientX - r.left) / r.width), up = () => { track.removeEventListener('pointermove', go); track.removeEventListener('pointerup', up); track.removeEventListener('pointercancel', up); }; go(e); track.addEventListener('pointermove', go); track.addEventListener('pointerup', up); track.addEventListener('pointercancel', up); });
  track.addEventListener('keydown', e => { const d = { ArrowLeft: -1 / 48, ArrowRight: 1 / 48, PageDown: -1 / 8, PageUp: 1 / 8 }[e.key]; if (d) { e.preventDefault(); pick(f.loops ? (at + d + 1) % 1 : at + d); } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); pick(e.key === 'Home' ? 0 : 0.999); } });
  return { el, show };
}
