// Limbs read off a picture, measured on it. A model that sees says where a knee is within a few hundredths of the
// picture, and how thick the leg is there wrongly by half. Where the subject stands out from its background both can be measured: from
// the point, straight across the limb, to its two edges. Pure: no environment imports.
export interface LimbPoint { name: string; at: [number, number]; thick: number; /** Its two edges, where those were read instead of a middle and a width. */ ends?: [[number, number], [number, number]] }
export interface Limb { name: string; points: LimbPoint[] }
/** The points of a limb one after the other along it, whatever order they were listed in: the shortest way through them all. */
function inOrder(p: LimbPoint[], aspect: number): LimbPoint[] {
  const d = (a: LimbPoint, b: LimbPoint) => Math.hypot((a.at[0] - b.at[0]) * aspect, a.at[1] - b.at[1]), long = (q: LimbPoint[]) => q.slice(1).reduce((n, x, i) => n + d(q[i], x), 0); let best = p, least = long(p) - 1e-6;
  for (const first of p) { const left = p.filter(x => x !== first), path = [first]; while (left.length) { const at = path.at(-1)!, i = left.reduce((m, x, k) => (d(at, x) < d(at, left[m]) ? k : m), 0); path.push(left.splice(i, 1)[0]); } for (let n = 0; n < 3; n++) for (let i = 0; i < path.length - 1; i++) for (let j = i + 1; j < path.length; j++) { const q = [...path.slice(0, i), ...path.slice(i, j + 1).reverse(), ...path.slice(j + 1)]; if (long(q) < long(path) - 1e-9) path.splice(0, path.length, ...q); } if (long(path) < least) { least = long(path); best = path; } }
  return best;
}
/** Each limb with its joints moved to the middle of what is there and as thick as it is, and a point between every two of them. `mask` is 1 where the subject is. */
export function measureLimbs(limbs: Limb[], mask: ArrayLike<number | boolean>, W: number, H: number): Limb[] {
  const on = (x: number, y: number) => { const i = Math.round(x), j = Math.round(y); return i >= 0 && j >= 0 && i < W && j < H && !!mask[j * W + i]; };
  const fix = (p: LimbPoint, tx: number, ty: number, reach: number): LimbPoint => {
    if (p.ends) { const [a, b] = p.ends; return { ...p, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], thick: Math.hypot(a[0] - b[0], ((a[1] - b[1]) * H) / W) }; }
    let x = p.at[0] * W, y = p.at[1] * H; const r = Math.max(2, (p.thick * W) / 2); if (x < 0 || y < 0 || x > W - 1 || y > H - 1) return p;
    // A point just beside the subject belongs on it.
    if (!on(x, y)) { let best = Infinity, bx = x, by = y; const far = 0.05 * W; for (let a = 0; a < 32; a++) for (let d = 1; d <= far; d++) { const u = x + d * Math.cos((a / 32) * 6.2832), v = y + d * Math.sin((a / 32) * 6.2832); if (on(u, v)) { if (d < best) { best = d; bx = u; by = v; } break; } } if (!Number.isFinite(best)) return p; x = bx; y = by; }
    const l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l, most = Math.max(r * reach, 6), out = (s: number) => { for (let d = 1; d <= most; d++) if (!on(x + s * nx * d, y + s * ny * d)) return d - 0.5; return null; }, a = out(1), b = out(-1);
    // Both edges in reach: the middle and the width are what they are. One edge: the limb lies against the body on the other side, and keeps the width it was read with.
    if (a !== null && b !== null && a + b >= r * 0.7 && (reach > 3 || a + b <= r * 3)) { const s = (a - b) / 2; return { ...p, at: [(x + nx * s) / W, (y + ny * s) / H], thick: (a + b) / W }; }
    if ((a === null) !== (b === null)) { const s = a !== null ? a - r : r - b!; return { ...p, at: [(x + nx * s) / W, (y + ny * s) / H] }; }
    return { ...p, at: [x / W, y / H] };
  };
  return limbs.map(l => {
    // A person's are pairs across the body, not one line down it, and are read well: they stay as they are.
    if (l.points.some(p => /^(crown|chin|(sh|el|wr|hip|kn|an)[lr])$/i.test(p.name))) return l;
    // The trunk is what is most often read too thin.
    const wide = /spine|trunk|back|body|torso/i.test(l.name) ? 4.5 : 2.3, q = inOrder(l.points, W / H), all: LimbPoint[] = q.flatMap((p, i) => (i && !p.ends ? [{ name: '+', at: [(p.at[0] + q[i - 1].at[0]) / 2, (p.at[1] + q[i - 1].at[1]) / 2] as [number, number], thick: (p.thick + q[i - 1].thick) / 2 }, p] : [p]));
    return { name: l.name, points: all.map((p, i) => { const a = all[Math.max(0, i - 1)], b = all[Math.min(all.length - 1, i + 1)]; return fix(p, (b.at[0] - a.at[0]) * W, (b.at[1] - a.at[1]) * H, wide); }) };
  });
}
/** Which pixels are the subject, for measuring limbs on it: what cannot be reached from the picture's border through the border's own few tones. Looser than
 * subjectMask (a floor and a wall, a lettered poster will do), so it is believed only where the joints that were read lie on it. Null when they do not. */
export function looseMask(rgba: ArrayLike<number>, w: number, h: number, limbs: Limb[]): Uint8Array | null {
  const out = outsideIn(rgba, w, h), pts = limbs.flatMap(l => l.points).filter(p => p.at.every(v => v > 0.01 && v < 0.99)); if (pts.length < 4) return null;
  const near = (p: LimbPoint) => { const r = Math.round(0.02 * w), x = Math.round(p.at[0] * w), y = Math.round(p.at[1] * h); for (let a = -r; a <= r; a += 2) for (let b = -r; b <= r; b += 2) { const i = (y + b) * w + x + a; if (x + a >= 0 && x + a < w && y + b >= 0 && y + b < h && out[i]) return true; } return false; };
  const share = out.reduce((n, v) => n + v, 0) / out.length; return pts.filter(near).length >= pts.length * 0.8 && share > 0.03 && share < 0.75 ? out : null;
}
/** 1 where the picture cannot be reached from its border through the border's own tones and without crossing an edge. */
export function outsideIn(rgba: ArrayLike<number>, w: number, h: number): Uint8Array {
  const edge: number[] = []; for (let x = 0; x < w; x++) edge.push(x); for (let y = 1; y < h * 0.55; y++) edge.push(y * w, y * w + w - 1);
  const lum = (i: number) => rgba[4 * i] + rgba[4 * i + 1] + rgba[4 * i + 2], order = [...edge].sort((a, b) => lum(a) - lum(b)), K = 4;
  const tones = Array.from({ length: K }, (_, k) => { const i = order[Math.floor(((k + 0.5) / K) * order.length)]; return [0, 1, 2].map(c => rgba[4 * i + c]); }), gap = (i: number) => Math.min(...tones.map(t => Math.hypot(rgba[4 * i] - t[0], rgba[4 * i + 1] - t[1], rgba[4 * i + 2] - t[2])));
  for (let n = 0; n < 6; n++) { const sum = tones.map(() => [0, 0, 0, 0]); for (const i of edge) { let best = 0, d = Infinity; tones.forEach((t, k) => { const e = Math.hypot(rgba[4 * i] - t[0], rgba[4 * i + 1] - t[1], rgba[4 * i + 2] - t[2]); if (e < d) { d = e; best = k; } }); for (let c = 0; c < 3; c++) sum[best][c] += rgba[4 * i + c]; sum[best][3]++; } sum.forEach((s, k) => { if (s[3]) tones[k] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; }); }
  const far = edge.map(gap).sort((a, b) => a - b), at = Math.max(11, Math.min(46, far[Math.floor(far.length * 0.95)] * 1.4)), out = new Uint8Array(w * h).fill(1), stack = edge.filter(i => gap(i) <= at); for (const i of stack) out[i] = 0;
  // It does not cross an edge either: a white horse is as grey as its wall on the side away from the light.
  const soft = new Float32Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { let t = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) t += lum((y + a) * w + x + b); soft[y * w + x] = t / 27; }
  const steep = (i: number) => { const x = i % w, y = (i / w) | 0; return x > 2 && y > 2 && x < w - 3 && y < h - 3 && Math.hypot(soft[i + 2] - soft[i - 2], soft[i + 2 * w] - soft[i - 2 * w]) > 7; };
  while (stack.length) { const i = stack.pop()!, x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && out[j] && gap(j) <= at && !steep(j)) { out[j] = 0; stack.push(j); } }
  // The edge itself was left to the subject on both sides; two pixels come off, and small islands of background inside it are closed.
  for (let n = 0; n < 2; n++) { const was = out.slice(); for (let i = w; i < out.length - w; i++) if (was[i] && (!was[i - 1] || !was[i + 1] || !was[i - w] || !was[i + w])) out[i] = 0; }
  return out;
}
/** What a study read of the view, besides the parts: how far down eye level is, how many metres high the picture is at the subject, where the subject meets the ground, and which way a face looks. */
export interface View { horizon?: number; high?: number; foot?: number; face?: [number, number, number] }
export function readView(text: string): View {
  const out: View = {}, n = (re: RegExp, s: string, lo: number, hi: number) => { const m = re.exec(s), v = m ? Number(m[1]) : NaN; return v >= lo && v <= hi ? v : undefined; };
  for (const l of text.split('\n')) {
    if (/^[\s>*-]*view\s*\|/i.test(l)) { out.horizon = n(/horizon\D*?(-?\d*\.?\d+)/i, l, -1.5, 2); out.high = n(/high\D*?(\d*\.?\d+)/i, l, 0.01, 500); out.foot = n(/foot\D*?(\d*\.?\d+)/i, l, 0, 3); }
    if (/^[\s>*-]*face\s*\|/i.test(l)) { const turn = n(/turned\D*(\d+)/i, l, 0, 180) ?? 0, nod = n(/(?:down|up)\D*(\d+)/i, l, 0, 80) ?? 0, tilt = n(/tilt\w*\D*(\d+)/i, l, 0, 60) ?? 0; out.face = [/up\D*\d/i.test(l) && !/down\D*\d/i.test(l) ? -nod : nod, /turned[^|]*left/i.test(l) ? -turn : turn, /tilt[^|]*left/i.test(l) ? tilt : -tilt]; }
  }
  return out;
}
/** A picture that ends at the chest: the hips are read at the hem of a jacket, or at its lower edge, and make the trunk no longer than the head, which nobody's is.
 * The head then says where they are, below the picture, and the legs go down with them. Where a knee or a foot is seen the hips were seen too. */
export function hipsBelow(limbs: Limb[], aspect: number): Limb[] {
  const p = (n: string) => limbs.flatMap(l => l.points).find(q => q.name.toLowerCase() === n.toLowerCase()), crown = p('crown'), chin = p('chin'), sh = [p('shL'), p('shR')], hip = [p('hipL'), p('hipR')]; if (!crown || !chin || sh.some(x => !x) || hip.some(x => !x) || ['knL', 'knR', 'anL', 'anR'].some(n => (p(n)?.at[1] ?? 2) < 0.99)) return limbs;
  const head = Math.hypot((chin.at[0] - crown.at[0]) * aspect, chin.at[1] - crown.at[1]), mid = (k: 0 | 1, l: (LimbPoint | undefined)[]) => (l[0]!.at[k] + l[1]!.at[k]) / 2, trunk = Math.hypot((mid(0, sh) - mid(0, hip)) * aspect, mid(1, sh) - mid(1, hip));
  if (head < 0.02 || mid(1, hip) < 0.75 || trunk > 1.6 * head) return limbs; const down = mid(1, sh) + 2.15 * head - mid(1, hip);
  return limbs.map(l => ({ ...l, points: l.points.map(q => (/^(hip|kn|an)[lr]$/i.test(q.name) ? { ...q, at: [q.at[0], q.at[1] + down] as [number, number] } : q)) }));
}
const PERSON = ['shL', 'elL', 'wrL', 'shR', 'elR', 'wrR', 'hipL', 'hipR', 'knL', 'anL', 'knR', 'anR'];
/** The lines of a first program that hold what was measured on the picture, in the names the worked examples use: nothing a model need read off, turn into metres or type wrong. Empty where there are no limbs. */
export function measuredSetup(given: Limb[], view: View, aspect: number): string[] {
  if (!given.length) return []; const limbs = hipsBelow(given, aspect), T = Math.tan((12.5 * Math.PI) / 180) * 2, r = (v: number, d = 3) => String(+v.toFixed(d)), points = new Map<string, LimbPoint>(); for (const l of limbs) for (const p of l.points) if (p.name !== '+') points.set(p.name.toLowerCase(), p);
  const at = (n: string) => points.get(n.toLowerCase());
  const shL = at('shL'), shR = at('shR'), hipL = at('hipL'), hipR = at('hipR');
  if (shL && shR && hipL && hipR) {
    // A person: the head's height gives the scale, the joints the pose, the edges of what is worn its breadth.
    const crown = at('crown'), chin = at('chin'), H = 1.76, head = crown && chin ? Math.hypot((chin.at[0] - crown.at[0]) * aspect, chin.at[1] - crown.at[1]) : 0, mid = (a: LimbPoint, b: LimbPoint) => [(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2], up = mid(shL, shR), low = mid(hipL, hipR), trunk = Math.hypot((up[0] - low[0]) * aspect, up[1] - low[1]);
    // Head and trunk each say how many metres high the picture is; a bent neck shortens the one, hips out of the picture are a guess.
    const byHead = head > 0.01 ? (0.132 * H) / head : 0, byTrunk = trunk > 0.02 ? (0.297 * H) / trunk : 0, high = byHead && byTrunk && low[1] < 0.98 ? Math.sqrt(byHead * byTrunk) : byHead || byTrunk || view.high || 2, back = high / T;
    const feet = [at('anL'), at('anR')].filter(p => p && p.at[1] < 1), foot = feet.length ? Math.max(...feet.map(p => p!.at[1])) + (0.045 * H) / high : 2, horizon = Math.max(-0.2, Math.min(1.2, foot - 0.06, view.horizon ?? (crown && chin ? (crown.at[1] + chin.at[1]) / 2 : 0.4))), pitch = Math.atan((1 - 2 * horizon) * (T / 2)), rise = (v: number) => { const s = (1 - 2 * v) * (T / 2); return (back * (Math.cos(pitch) * s - Math.sin(pitch))) / (Math.cos(pitch) + Math.sin(pitch) * s); };
    const where = feet.length ? `foot: ${r(foot)}` : `eye: ${r(Math.max(0.2, 0.5 * H - rise(low[1])), 2)}`, J = PERSON.filter(n => at(n)).map(n => `${n}: pic.on(${at(n)!.at.map(v => r(v)).join(', ')}, 0)`);
    const worn = limbs.find(l => /worn|cloth|coat|jacket|outline/i.test(l.name) && l.points.some(p => p.ends)), rows = worn?.points.filter(p => p.ends).map(p => ({ v: p.at[1], half: (Math.abs(p.ends![0][0] - p.ends![1][0]) * aspect * high) / 2 / H })).sort((a, b) => a.v - b.v) ?? [];
    const broad = (y: number) => { const v = low[1] + ((up[1] - low[1]) * (y - 0.5)) / 0.297, i = rows.findIndex(q => q.v >= v), a = rows[Math.max(0, i < 0 ? rows.length - 1 : i - 1)], b = rows[i < 0 ? rows.length - 1 : i], t = b.v > a.v ? (v - a.v) / (b.v - a.v) : 0; return Math.max(0.104, Math.min(0.2, a.half + (b.half - a.half) * Math.max(0, Math.min(1, t)))); };
    return ['  // MEASURED ON THE PICTURE by the harness; keep these lines as they are and give the names to the worked example in place of its own', `  const pic = picture('hero', { horizon: ${r(horizon, 2)}, ${where}, fov: 25, distance: ${r(back, 2)} });`, `  const J = { ${J.join(', ')} };   // the last number is metres towards you: set it for each limb you see before (+) or behind (-) the trunk; the rest is right`,
      ...(rows.length > 1 ? [`  const worn = [${[0.512, 0.6, 0.7, 0.775].map(broad).map(b => `[${r(b)}, ${r(b * 0.8)}]`).join(', ')}, [.062, .050]];   // the trunk as it is clothed: r of the garment's trunk path at B(0, .512), .60, .70, .775, .822 is S(worn)`] : []),
      ...(view.face ? [`  const looks = [${view.face.join(', ')}];   // the head: nod, turn, tilt in degrees, for the worked example's turn`] : [])];
  }
  const name = (l: string) => l.toLowerCase().replace(/\b(legs?|and head|the)\b/g, ' ').trim().replace(/[^a-z]+([a-z])/g, (_, c: string) => c.toUpperCase()).replace(/[^A-Za-z]/g, '') || 'limb', seen = new Set<string>(), lists = limbs.map(l => { let n = name(l.name); while (seen.has(n)) n += 'B'; seen.add(n); return { n, l }; });
  const lowest = Math.max(...limbs.flatMap(l => l.points.map(p => p.at[1] + (l.name.match(/leg|foot|limb/i) ? p.thick * aspect * 0.4 : 0)))), foot = view.foot ?? Math.min(1.2, lowest), horizon = Math.min(view.horizon ?? 0.3, foot - 0.06), legs = lists.filter(x => !/trunk|spine|body|tail|mane|hair/i.test(x.l.name)), top = limbs.find(l => /trunk|spine|body/i.test(l.name))?.points.filter(p => p.ends && /wither|neck|crest|poll|brow|chest/i.test(p.name)).map(p => (p.ends![0][1] <= p.ends![1][1] ? p.ends![0] : p.ends![1])) ?? [], main = lists.find(x => /trunk|spine|body/i.test(x.l.name));
  return ['  // MEASURED ON THE PICTURE by the harness; keep these lines as they are', `  const pic = picture('hero', { horizon: ${r(horizon, 2)}, foot: ${r(foot)}, fov: 25, distance: ${r((view.high ?? 2) / T, 2)} });${view.high ? '' : '   // SET distance: the metres the whole picture is high at the subject, divided by .443; it is given here for 2 m'}\n  //   // foot: what stands there stands at y = 0, so nothing is lifted or lowered afterwards`,
    `  const J = {   // [across, down, how thick], down the middle of each`, ...lists.map(({ n, l }) => `    ${n}: [${l.points.map(p => `[${r(p.at[0])}, ${r(p.at[1])}, ${r(p.thick)}]`).join(', ')}],`), '  };',
    ...(top.length > 2 ? [`  const crest = [${top.map(p => `[${r(p[0])}, ${r(p[1])}]`).join(', ')}];   // the top of the neck: a mane is rooted along it`] : []),
    '  const run = (pts, z, o = {}) => ({ ...pic.trace(pts, { z, deep: o.deep ?? .85 }), blend: .05, ...o.mass });',
    `  // N = half the breadth between the near and the far legs, in metres. The body's form begins with what was measured: ${main ? `run(J.${main.n}, 0, { deep: .8 }), ` : ''}${legs.map(({ n, l }) => `...[run(J.${n}, ${/far/i.test(l.name) ? '-N' : /near/i.test(l.name) ? 'N' : '0'}, { mass: { blend: .035 } })]`).join(', ')}`,
    '  // and over that come the muscles, the bones that show, the head and the feet, each a mass of its own read off the picture as the worked example has them'];
}
