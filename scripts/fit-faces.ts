// Builds src/page/people/faces.json: node scripts/fit-faces.ts <folder>
// The folder holds base.obj and the *.target.gz files of MakeHuman's body, as they come with Anny (github.com/naver/anny, data under CC0).
// That body is 13,000 points and every shape of it a file of how far each of them moves. What is taken from it here is not the mesh but how
// people differ: at some hundred places of our own head (src/page/people/head.ts), how far they lie elsewhere on this person than on the
// average one. Two kinds of it are kept: what comes with where a person's forebears lived, for each sex and three ages; and, of some ninety
// pairs of changes to single features, drawn at random as people are, the few directions in which a nose or a mouth varies most.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { ROOT } from '../src/host/server.ts';

type V = [number, number, number];
const from = process.argv[2]; if (!from) { console.error('node scripts/fit-faces.ts <folder with base.obj and the *.target.gz files>'); process.exit(2); }
const P: V[] = [], skin = new Set<number>(), eyeball: number[] = []; { let g = ''; for (const l of readFileSync(path.join(from, 'base.obj'), 'utf8').split('\n')) { if (l.startsWith('v ')) P.push(l.split(/\s+/).slice(1, 4).map(Number) as V); else if (l.startsWith('g ')) g = l.slice(2).trim(); else if (l.startsWith('f ') && (g === 'body' || g === 'helper-l-eye')) for (const f of l.trim().split(/\s+/).slice(1)) { const i = Number(f.split('/')[0]) - 1; if (g === 'body') skin.add(i); else if (!eyeball.includes(i)) eyeball.push(i); } } }
// Into millimetres of our head: the pupils at nought, 232 from crown to chin. Then the few landmarks that still lie apart are brought together.
const K = 95.3, EYE: V = [0.308, 7.284, 1.245], rough = (p: V): V => [p[0] * K, (p[1] - EYE[1]) * K, (p[2] - EYE[2]) * K + 70.2];
const MEET: [V, V][] = [[[0, 115, 10], [0, 115, -8]], [[29.4, 0, 70.2], [31.5, 0, 70.2]], [[25.4, -61.8, 88], [25.5, -66, 82.5]], [[13, -36.8, 102.2], [13, -39, 100]], [[0, -35.7, 111.7], [0, -37.5, 118.6]], [[0, -65, 98.3], [0, -66.5, 97]], [[0, -96.5, 92.9], [0, -103, 90.5]], [[0, -107, 75], [0, -116.5, 77]], [[32.1, 20.7, 87.2], [31, 21, 89]], [[0, 26.3, 97.7], [0, 25, 95]], [[0, 3.7, 95], [0, 5, 91]], [[51.5, -58.6, 5.9], [51, -64, 5]], [[69.8, 15.6, 6.5], [76, 22, -5]], [[62.2, -43.9, 8.3], [69, -38, 3]], [[70.9, 30, 0], [73, 42, -3]], [[0, 30, -86], [0, 42, -100]], [[5, -69.5, 99.6], [5, -72, 97]], [[10.4, -56.8, 101.4], [10, -60, 98]]];
const far = (a: V, b: V) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
function solve(A: number[][], B: number[][]): number[][] { const n = A.length, m = B[0].length, M = A.map((r, i) => [...r, ...B[i]]); for (let i = 0; i < n; i++) { let b = i; for (let j = i; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[b][i])) b = j; [M[i], M[b]] = [M[b], M[i]]; for (let j = 0; j < n; j++) if (j !== i) { const f = M[j][i] / M[i][i]; if (f) for (let q = i; q < n + m; q++) M[j][q] -= f * M[i][q]; } } return M.map((r, i) => r.slice(n).map(v => v / r[i])); }
const pairs = MEET.flatMap(([a, b]) => (a[0] ? [[a, b], [[-a[0], a[1], a[2]], [-b[0], b[1], b[2]]]] : [[a, b]]) as [V, V][]), lay = solve(pairs.map(([a], i) => pairs.map(([b], j) => far(a, b) + (i === j ? 2 : 0))), pairs.map(([a, b]) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]]));
const ours = P.map(p => { const q = rough(p), o: V = [...q]; if (q[1] > -200) pairs.forEach(([a], i) => { const r = far(q, a); for (let c = 0; c < 3; c++) o[c] += lay[i][c] * r; }); return o; });
const ids = [...skin].filter(i => ours[i][1] > -135);
// Only what is seen of it: the lining of the mouth, the nose and the sockets lies behind something else from the middle of the head.
const C: V = [0, -8, 4], cell = (p: V): string => { const d = [p[0] - C[0], p[1] - C[1], p[2] - C[2]], r = Math.hypot(...d); return `${Math.round(Math.atan2(d[0], d[2]) * 14)},${Math.round(Math.acos(d[1] / r) * 14)}`; }, most = new Map<string, number>(); for (const i of ids) { const k = cell(ours[i]); most.set(k, Math.max(most.get(k) ?? 0, far(ours[i], C))); }
const seen = ids.filter(i => far(ours[i], C) > most.get(cell(ours[i]))! - (Math.abs(ours[i][0]) > 60 ? 40 : 7));
// The places: close together where a face is known by little, far apart on the skull. None on the lids, which are cut round the ball of the eye: an eye goes along whole.
const gap = (p: V): number => { const front = p[2] > 40; return !front ? (Math.abs(p[0]) > 60 && p[1] < 30 && p[1] > -50 ? 17 : 30) : p[1] > 45 ? 24 : p[1] < -44 && p[1] > -86 && Math.abs(p[0]) < 32 ? 8.5 : Math.abs(p[0]) < 20 && p[1] < 12 && p[1] > -48 ? 8.5 : 14; };
const spots: V[] = [[31.5, 0, 70.2]], start: V[] = [[0, -37.5, 118], [0, -66.5, 97], [25.5, -66, 82.5], [0, -104, 90], [0, 115, -8]], half = seen.filter(i => ours[i][0] > -0.5 && ours[i][1] > -122);
const nearest = (p: V): V => { let b = half[0]; for (const i of half) if (far(ours[i], p) < far(ours[b], p)) b = i; const q = [...ours[b]] as V; if (q[0] < 1.5) q[0] = 0; return q; }; for (const s of start) spots.push(nearest(s));
for (;;) { let best = 0, at: V | null = null; for (const i of half) { const p = ours[i]; if (far(p, spots[0]) < 24 && p[2] > 55) continue; const q: V = [p[0] < 3 ? 0 : p[0], p[1], p[2]]; let d = Infinity; for (const s of spots) d = Math.min(d, far(q, s)); const s = d / gap(q); if (s > best) { best = s; at = q; } } if (!at || best < 1) break; spots.push(at); }
const near = spots.map((s, n) => { if (!n) return eyeball.map(i => [i, 1 / eyeball.length] as [number, number]); const w = 0.45 * gap(s), l = seen.map(i => [i, Math.exp(-((far(ours[i], s) / w) ** 2))] as [number, number]).filter(q => q[1] > 0.02), all = l.reduce((a, q) => a + q[1], 0); return l.map(([i, q]) => [i, q / all] as [number, number]); });

/** How far each place moves in one shape, and the two corners of the eye after them; on the left side as on the right. */
const files = new Map(readdirSync(from).filter(f => f.endsWith('.target.gz')).map(f => [f.slice(0, -10), path.join(from, f)])), N = spots.length;
function moved(names: string[]): number[] {
  const D = new Map<number, V>(); for (const n of names) for (const l of gunzipSync(readFileSync(files.get(n)!)).toString().split('\n')) { if (!l.trim() || l[0] === '#') continue; const [i, x, y, z] = l.trim().split(/\s+/).map(Number), o = D.get(i) ?? [0, 0, 0]; D.set(i, [o[0] + x * K, o[1] + y * K, o[2] + z * K]); }
  const at = (l: [number, number][]): V => { const o: V = [0, 0, 0]; for (const [i, w] of l) { const d = D.get(i); if (d) for (let c = 0; c < 3; c++) o[c] += w * d[c]; } return o; }; return [...near.map(at), D.get(6805) ?? [0, 0, 0], D.get(6847) ?? [0, 0, 0]].flatMap((d, n) => (n < N && spots[n][0] === 0 ? [0, d[1], d[2]] : d));
}
/** Without what is only a larger or a higher head, or one held otherwise: the body has those to itself. */
function still(d: number[]): number[] {
  const rows: number[][] = [], rhs: number[][] = []; spots.forEach((p, n) => { rows.push([p[0], 0, 0, 0], [p[1], 1, 0, -p[2]], [p[2], 0, 1, p[1]]); for (let c = 0; c < 3; c++) rhs.push([d[3 * n + c]]); });
  const A = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => rows.reduce((a, r) => a + r[i] * r[j], 0))), b = [0, 1, 2, 3].map(i => [rows.reduce((a, r, k) => a + r[i] * rhs[k][0], 0)]), [[s], [ty], [tz], [a]] = solve(A, b), out = [...d];
  [...spots, ours[6805], ours[6847]].forEach((p, n) => { out[3 * n] -= s * p[0]; out[3 * n + 1] -= s * p[1] + ty - a * p[2]; out[3 * n + 2] -= s * p[2] + tz + a * p[1]; }); return out;
}
const LANDS = ['african', 'asian', 'caucasian'], AGES = ['child', 'young', 'old'], lands: number[][] = []; for (const s of ['male', 'female']) for (const a of AGES) { const l = LANDS.map(r => moved([`${r}-${s}-${a}`])), mean = l[0].map((_, i) => (l[0][i] + l[1][i] + l[2][i]) / 3); for (const r of l) lands.push(still(r.map((v, i) => v - mean[i]))); }

// Single features, each drawn by itself, and the directions most of that goes in.
const GROUPS: [string, RegExp, number][] = [['head', /^head-(angle|back|diamond|invertedtriangular|oval|rectangular|round|scale|square|triangular)|^forehead/, 6], ['brow', /^eyebrows/, 3], ['cheeks', /^l-cheek/, 4], ['nose', /^nose/, 8], ['mouth', /^mouth/, 7], ['chin', /^chin/, 5], ['ears', /^l-ear/, 4], ['eyes', /^l-eye-trans/, 2]];
let x = 20270101; const rnd = (): number => { x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x9e3779b9) | 0; const t = Math.imul(x ^ (x >>> 13), 3266489917); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
const modes: { of: string; d: number[] }[] = []; for (const [of, re, many] of GROUPS) {
  const by = new Map<string, number[][]>(); for (const n of [...files.keys()].filter(f => re.test(f)).sort()) { const k = n.replace(/-(incr|decr|up|down|in|out|forward|backward|compress|uncompress|convex|concave|pointed|round|square|triangle|triangular|oval|rectangular|diamond|invertedtriangular)$/, ''); by.set(k, [...(by.get(k) ?? []), still(moved(n.startsWith('l-') ? [n, n.replace(/^l-/, 'r-')] : [n]))]); }
  const draws = Array.from({ length: 600 }, () => { const o = new Array<number>(3 * N + 6).fill(0); for (const ends of by.values()) { if (rnd() < 0.5) continue; const e = ends[Math.floor(rnd() * ends.length)], w = 0.1 + 0.4 * rnd(); for (let i = 0; i < o.length; i++) o[i] += w * e[i]; } return o; }), L = 3 * N + 6, mean = draws[0].map((_, i) => draws.reduce((a, d) => a + d[i], 0) / draws.length); for (const d of draws) for (let i = 0; i < L; i++) d[i] -= mean[i];
  let all = 0; for (const d of draws) for (const v of d) all += v * v; let kept = 0; for (let m = 0; m < many; m++) { let v = draws[m].slice(); for (let it = 0; it < 60; it++) { const o = new Array<number>(L).fill(0); for (const d of draws) { let s = 0; for (let i = 0; i < L; i++) s += d[i] * v[i]; for (let i = 0; i < L; i++) o[i] += s * d[i]; } const r = Math.hypot(...o) || 1; v = o.map(q => q / r); } let e = 0; for (const d of draws) { let s = 0; for (let i = 0; i < L; i++) s += d[i] * v[i]; e += s * s; for (let i = 0; i < L; i++) d[i] -= s * v[i]; } kept += e; const sd = Math.sqrt(e / draws.length); modes.push({ of, d: v.map(q => q * sd) }); }
  console.log(`${of}: ${by.size} changes, ${many} directions hold ${Math.round((100 * kept) / all)}%`);
}
// Each row in bytes, by its own largest.
const pack = (d: number[]): [number, string] => { const top = Math.max(1e-6, ...d.map(Math.abs)); return [+(top / 127).toFixed(5), Buffer.from(Int8Array.from(d, v => Math.round((v / top) * 127)).buffer).toString('base64')]; };
const out = { spots: spots.map(s => s.map(v => Math.round(v * 10) / 10)), lands: lands.map(pack), modes: modes.map(m => [m.of, ...pack(m.d)]) };
const text = `${JSON.stringify(out)}\n`, file = path.join(ROOT, 'src/page/people/faces.json'); writeFileSync(file, text); console.log(`${N} places, ${modes.length} directions, ${text.length} bytes; largest move by land ${Math.max(...lands.flat().map(Math.abs)).toFixed(1)} mm`);
