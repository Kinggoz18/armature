// Every picture in the window goes through here. While it comes, something calm stands in its place; when it cannot be shown, a sign says so, says why, and offers to try again. An <img> on the
// page without a picture yet is drawn by the browser as a broken one, so waiting looked like an error.
const NS = 'http://www.w3.org/2000/svg';
const svg = (box, cls, ...paths) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', box); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); for (const [d, c] of paths) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); if (c) p.setAttribute('class', c); s.append(p); } return s; };
/** A cube of wire whose edges are drawn one after another, which is what is happening. */
const drawing = () => svg('0 0 48 48', 'shot-cube', ['M24 6 40 15 40 33 24 42 8 33 8 15Z', 'a'], ['M8 15 24 24 40 15', 'b'], ['M24 24 24 42', 'c']);
/** A picture frame with a line through it. */
const nothing = () => svg('0 0 48 48', 'shot-none', ['M9 11H39V37H9Z'], ['M9 31 18 22 25 29 30 24 39 33'], ['M32.5 17.5a1.9 1.9 0 1 0 .01 0'], ['M6 42 42 6', 'cut']);

/** What went wrong, in words for whoever looks at it, and whether asking again can help. */
export function whyNot(e) {
  const said = String((e && e.message) || e || ''), status = e && e.status;
  if (e instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(said)) return { text: 'Armature is not answering. Is it still running?', again: true };
  if (status === 404 || /no such (picture|revision|view)|ENOENT/i.test(said)) return { text: 'This picture is no longer there.', again: false };
  if (/timed out/i.test(said)) return { text: 'Drawing it took too long.', again: true };
  return { text: 'It could not be drawn.', again: true, more: said.slice(0, 200) };
}

/**
 * A picture in its place. `load` gives the address of it and is called again on "Try again"; `wait` says what is being done meanwhile.
 * small: a thumbnail, which has room for a sign and none for words: they are in its title, and a click tries again.
 */
export function shot({ load, alt, wait = 'Loading the picture', cls = '', small = false, shown = null }) {
  const box = document.createElement('div'); box.className = 'shot ' + (small ? 'small ' : '') + cls; let turn = 0;
  const show = (state, ...kids) => { box.dataset.state = state; box.setAttribute('aria-busy', String(state === 'waiting')); box.replaceChildren(...kids); };
  const say = (text, role) => { const p = document.createElement('p'); p.textContent = text; if (role) p.setAttribute('role', role); return p; };
  const missing = e => {
    const w = whyNot(e); box.title = small ? w.text + (w.again ? ' Click to try again.' : '') : '';
    if (small) { const b = document.createElement(w.again ? 'button' : 'span'); b.setAttribute('aria-label', alt + ': ' + w.text + (w.again ? ' Try again' : '')); if (w.again) { b.type = 'button'; b.addEventListener('click', ask); } else b.setAttribute('role', 'img'); b.append(nothing()); show('missing', b); return; }
    const kids = [nothing(), say(w.text, 'status')]; if (w.more) { const m = say(w.more); m.className = 'more'; kids.push(m); }
    if (w.again) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small'; b.textContent = 'Try again'; b.addEventListener('click', ask); kids.push(b); }
    show('missing', ...kids);
  };
  function ask() {
    const mine = ++turn; box.title = ''; const words = small ? null : say(wait), late = words && setTimeout(() => { if (mine === turn && box.dataset.state === 'waiting') words.textContent = wait + '. A large scene takes a little longer.'; }, 7000);
    show('waiting', drawing(), ...(words ? [words] : [])); if (small) box.setAttribute('aria-label', alt);
    Promise.resolve().then(load).then(url => {
      if (mine !== turn) return; const img = document.createElement('img'); img.alt = alt;
      img.onload = () => { if (mine !== turn) return; clearTimeout(late); box.removeAttribute('aria-label'); show('shown', img); if (shown) shown(img); };
      img.onerror = () => { if (mine !== turn) return; clearTimeout(late); missing(new Error('the file is not a picture')); }; img.src = url;
    }, e => { if (mine !== turn) return; clearTimeout(late); missing(e); });
  }
  ask(); return box;
}
