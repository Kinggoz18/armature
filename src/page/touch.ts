// What touches what. The happening of a picture is made of contacts: the bow on the strings, the foot on the ball, the spoon at the mouth. A program says
// them in words, "cook right hand > ladle", "ladle > pot inside", and whoever made the words need not know a number: the kit makes each of them so, by the
// members that everybody and everything here is told by, and measures in the end how far apart the two still are. No verb is known here, and no subject.
import * as THREE from 'three';
import { COUNTRY, GROWN, LIVES } from './marks.ts';
import { steady } from './things/lies.ts';

export interface End { words: string; /** What of the words was the name, where it was not quite that of anything. */ loose?: string; o: THREE.Object3D | null; /** The place on it, in plain words; nothing for all of it. */ place: string; /** The ground, the water, the air. */ ground: boolean }
export interface Contact { said: string; a: End; b: End; /** They do not touch: one is close to the other and turned to it. */ near: boolean }
/** How the scene knows a name: as it was given, and as somebody means it who has it nearly right. */
export interface Names { exact(name: string): THREE.Object3D | null; close(name: string): THREE.Object3D | null }

const GROUND = /^(?:ground|floor|floorboards|tiles|land|earth|soil|dirt|turf|moss|gravel|cobbles|snow|sand|grass|lawn|meadow|field|garden|beach|desert|hill|hillside|slope|bank|shore|pavement|road|street|path|track|yard|ice|mud|puddle|water|sea|river|lake|pond|stream|air|sky|ether)$/;
const PLACE = /^(?:(?:both|right|left|upper|lower|front|hind|back|far|near|top|bottom|two)\s+)*(?:hands?|palms?|fingers?|fingertips?|thumbs?|fists?|wrists?|arms?|elbows?|mouth|teeth|lips?|tongue|jaws?|nose|snout|muzzle|eyes?|ears?|chin|cheeks?|forehead|brow|hair|head|face|moustache|beard|neck|throat|shoulders?|chest|breast|back|belly|stomach|waist|side|lap|hips?|legs?|knees?|foot|feet|toes?|heels?|seat|bottom|paws?|forepaws?|hooves|claws?|talons|horns?|antlers|tail|bill|beak|wings?|trunk|top|front|left|right|middle|centre|center|rim|handle|tip|edge|end|inside|surface|underside|base)$/;
export const HAND = /\b(?:hands?|palms?|fingers?|fingertips?|thumbs?|fists?|arms?)\b/, MOUTH = /\b(?:mouth|teeth|lips?|tongue|jaws?|bill|beak|snout|muzzle)\b/;

/** The two sides of every contact, as they were written: in a list, or in one line with bars between them. */
export function pairsIn(said: unknown): { a: string; b: string; near: boolean; said: string }[] {
  const lines: string[] = []; for (const x of [said].flat() as unknown[]) if (typeof x === 'string') lines.push(...x.split(/[|;\n]+/)); else if (Array.isArray(x) && x.length === 2 && x.every(q => typeof q === 'string')) lines.push(`${x[0]} > ${x[1]}`);
  if (Array.isArray(said) && said.some(x => Array.isArray(x))) for (const x of said as unknown[]) if (Array.isArray(x) && x.length === 2 && x.every(q => typeof q === 'string')) lines.push(`${x[0]} > ${x[1]}`);
  const out: { a: string; b: string; near: boolean; said: string }[] = [];
  for (const line of lines) {
    const m = /^\s*[-*\d.)]*\s*(.+?)\s*(?:->|=>|→|>|\btouch(?:es|ing)?\b)\s*(.+?)\s*$/.exec(line); if (!m) continue; const a = m[1].trim(), near = /\s*\(?\bnear\)?(?:\s*\([^)]*\))?$/i.test(m[2]) || /\b(?:eyes?|gaze)$/i.test(a) /* eyes are on something without touching it */, b = m[2].replace(/\s*\(?\bnear\)?(?:\s*\([^)]*\))?$/i, '').trim();
    if (a && b && !out.some(q => q.a === a && q.b === b)) out.push({ a, b, near, said: `${a} > ${b}${near ? ' near' : ''}` });
  } return out.slice(0, 12);
}
/** Whom or what one side of it means, and which place on it: the longest name that is known goes first, and the rest is the place. */
export function endOf(words: string, names: Names): End {
  const t = words.toLowerCase().replace(/['\u2019]s\b/g, '').replace(/[._,:"'()]+/g, ' ').replace(/^\s*(?:the|a|an)\s+/, '').replace(/\s+/g, ' ').trim(), w = t.split(' ');
  for (let n = w.length; n > 0; n--) { const o = names.exact(w.slice(0, n).join(' ')); if (o) return { words, o, place: w.slice(n).join(' '), ground: COUNTRY.has(o) }; }
  if (GROUND.test(t) || GROUND.test(w.at(-1)!) && w.length < 3) return { words, o: null, place: '', ground: true };
  for (let n = w.length; n > 0; n--) { const name = w.slice(0, n).join(' '), rest = w.slice(n).join(' '); if (PLACE.test(name) || (rest && !PLACE.test(rest) && n < w.length && n > 1)) continue; const o = names.close(name); if (o) return { words, loose: name, o, place: rest, ground: false }; }
  // A part alone, "handle": that of the thing which has one.
  if (/^(?:handle|tip|rim|edge|top|end|surface)$/.test(t)) { const o = names.close(t); if (o) return { words, o, place: t, ground: false }; }
  // A place alone, "hip" or "lap", is one of whoever the other side belongs to.
  return { words, o: null, place: PLACE.test(t) ? t : w.slice(1).join(' '), ground: false };
}
/** "woman left hand > hip": the hip is hers. */
export const ownPlace = (e: End): boolean => !e.o && !e.ground && !!e.place && PLACE.test(e.words.toLowerCase().replace(/[^a-z\s]+/g, ' ').replace(/^\s*(?:the|her|his|its|their|own|a)\s+/, '').trim()) && !/^(?:top|front|left|right|middle|cent(?:re|er)|rim|handle|tip|edge|end|inside|surface|underside|base|bottom)$/.test(e.place);

/** Words for one and the same place: the program says grip, and the part was called a handle. */
const ALIKE: string[][] = [['handle', 'grip', 'haft', 'shaft', 'helve', 'hilt', 'handgrip', 'stem', 'stick'], ['handlebars', 'handlebar', 'bars', 'grips'], ['lid', 'cover', 'cap', 'stopper', 'cork'], ['blade', 'cutter', 'scoop', 'head', 'club-head'], ['spout', 'nozzle', 'lip', 'beak'], ['rim', 'brim', 'edge', 'lip', 'mouth'], ['tip', 'point', 'nib', 'teat', 'nipple', 'end'], ['lock', 'keyhole', 'latch', 'padlock'], ['lever', 'crank', 'handle', 'pedal'], ['seat', 'saddle', 'cushion', 'bench'], ['keys', 'key', 'keyboard', 'manual', 'keypad'], ['strings', 'string'], ['headlights', 'headlight', 'headlamps', 'headlamp', 'lamps', 'lamp', 'lights', 'light'], ['bonnet', 'hood'], ['boot', 'trunk'], ['windscreen', 'windshield', 'window'], ['bow', 'prow'], ['side', 'gunwale', 'rail', 'flank'], ['mouthpiece', 'embouchure', 'reed'], ['surface', 'top', 'lid']];
const v3 = (p: number[]): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);
const placesOf = (o: THREE.Object3D): Record<string, number[]> => (o as { places?: Record<string, number[]> }).places ?? {};
export const boxOf = (o: THREE.Object3D): THREE.Box3 => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };
/** The point of somebody or something that a place names, the nearer of two to where it is wanted from; null where the place is not known there. */
export function pointOn(o: THREE.Object3D, place: string, from?: THREE.Vector3): THREE.Vector3 | null {
  const P = placesOf(o), t = place.toLowerCase().trim(), has = (...k: string[]): THREE.Vector3 | null => { const l = k.map(q => P[q]).filter(q => Array.isArray(q) && q.length > 2).map(v3); return l.length ? (from ? l.sort((a, b) => a.distanceTo(from) - b.distanceTo(from))[0] : l[0]) : null; };
  const two = (n: string): THREE.Vector3 | null => (/\bleft\b/.test(t) ? has(`${n}-left`, `left-${n}`) : /\bright\b/.test(t) ? has(`${n}-right`, `right-${n}`) : has(`${n}-right`, `right-${n}`, `${n}-left`, `left-${n}`)), mix = (a: THREE.Vector3 | null, b: THREE.Vector3 | null, k: number): THREE.Vector3 | null => (a && b ? a.clone().lerp(b, k) : a ?? b);
  if (t && LIVES.has(o)) {
    if (MOUTH.test(t)) return has('mouth', 'bill-tip', 'nose'); if (/\bnose\b/.test(t)) return has('nose', 'bill-tip', 'mouth'); if (/\beyes?\b/.test(t)) return has('eyes', 'eye', 'head'); if (/\bears?\b/.test(t)) return two('ear') ?? has('head'); if (/\bchin\b|\bbeard\b/.test(t)) return has('chin', 'mouth'); if (/\bmoustache\b/.test(t)) return mix(has('mouth'), has('nose'), 0.5);
    if (/\bcheeks?\b|\bface\b/.test(t)) return mix(has('nose', 'eyes'), two('ear'), 0.42); if (/\bforehead\b|\bbrow\b/.test(t)) return mix(has('eyes', 'head'), has('head-top'), 0.4); if (/\bhair\b|\bhead\b|\bhorns?\b|\bantlers\b/.test(t)) return has('head-top', 'crown', 'head'); if (/\bneck\b|\bthroat\b/.test(t)) return has('neck', 'withers'); if (/\bshoulders?\b/.test(t)) return two('shoulder') ?? has('withers');
    if (/\bchest\b|\bbreast\b/.test(t)) return has('chest', 'breast', 'belly'); if (/\bback\b/.test(t)) return has('back', 'withers', 'rump'); if (/\bbelly\b|\bstomach\b|\bwaist\b|\bside\b/.test(t)) return has('waist', 'belly', 'chest'); if (/\blap\b/.test(t)) return has('lap', 'hips'); if (/\bseat\b|\bbottom\b|\bhips?\b/.test(t)) return has('seat', 'hips', 'rump');
    if (/\belbows?\b/.test(t)) return two('elbow'); if (/\bwrists?\b/.test(t)) return two('wrist'); if (HAND.test(t)) return two('palm') ?? two('hand'); if (/\bknees?\b/.test(t)) return two('knee'); if (/\b(?:foot|feet|toes?|heels?|legs?|paws?|forepaws?|hooves|claws?|talons)\b/.test(t)) return two('foot') ?? has('front-foot-right', 'front-foot-left', 'feet', 'foot'); if (/\btail\b/.test(t)) return has('tail', 'tail-tip', 'rump'); if (/\bwings?\b/.test(t)) return two('wing') ?? has('back');
  }
  // "left" and "front" alone say a side of it, and never the left wheel or the front door; of two doors the nearer is meant.
  if (t) { const words = t.split(/[\s-]+/).filter(Boolean), own = words.filter(q => !/^(?:left|right|front|back|rear|top|bottom|upper|lower|both|the|of|its|side|end)$/.test(q)), pair = from ? [`${words.join('-')}-left`, `${words.join('-')}-right`].filter(k => P[k]) : [], key = pair.length > 1 ? pair.sort((a, b) => v3(P[a]).distanceTo(from!) - v3(P[b]).distanceTo(from!))[0] : Object.keys(P).find(k => k === t || k === words.join('-')); if (key) return v3(P[key]);
    const near = Object.keys(P).map(k => { const q = k.split('-'); return { k, n: own.some(w => q.includes(w) || q.includes(w.replace(/s$/, ''))) ? words.filter(w => q.includes(w) || q.includes(w.replace(/s$/, ''))).length : 0 }; }).filter(q => q.n), most = Math.max(...near.map(q => q.n)), best = near.length ? near.filter(q => q.n === most).map(q => q.k) : own.flatMap(w => ALIKE.filter(l => l.includes(w)).flatMap(l => l.filter(x => P[x] || P[`${x}-left`])).slice(0, 1)).flatMap(k => (P[k] ? [k] : [`${k}-left`, `${k}-right`].filter(x => P[x]))); if (best.length) return v3(P[from ? best.sort((a, b) => v3(P[a]).distanceTo(from) - v3(P[b]).distanceTo(from))[0] : best[0]]); }
  const b = boxOf(o); if (b.isEmpty()) return null; const c = b.getCenter(new THREE.Vector3()), f = THREE.MathUtils.degToRad(Number(o.userData.armatureFacing) || 0), s = b.getSize(new THREE.Vector3()), half = (x: number, z: number): THREE.Vector3 => { const d = new THREE.Vector3(x * Math.cos(f) + z * Math.sin(f), 0, z * Math.cos(f) - x * Math.sin(f)); return new THREE.Vector3(c.x + d.x * s.x / 2, c.y, c.z + d.z * s.z / 2); };
  if (/\btop\b|\brim\b|\bsurface\b/.test(t)) return new THREE.Vector3(c.x, b.max.y, c.z); if (/\bbottom\b|\bbase\b|\bunderside\b/.test(t)) return new THREE.Vector3(c.x, b.min.y, c.z); if (/\binside\b/.test(t)) return new THREE.Vector3(c.x, b.min.y + 0.35 * s.y, c.z); if (/\bfront\b/.test(t)) return half(0, 1); if (/\bback\b/.test(t)) return half(0, -1); if (/\bleft\b/.test(t)) return half(1, 0); if (/\bright\b/.test(t)) return half(-1, 0); if (/\bmiddle\b|\bcent(?:re|er)\b/.test(t)) return c;
  return null;
}
/** The corners of what is meant, thinned out: of a hand its own skin, of a thing or a part of it all of it. */
function corners(e: End, most = 160): THREE.Vector3[] {
  const o = e.o!; o.updateMatrixWorld(true); const l: THREE.Mesh[] = [], side = /\bleft\b/.test(e.place) ? 'left' : /\bright\b/.test(e.place) ? 'right' : null; o.traverse(q => { const m = q as THREE.Mesh; if (m.isMesh && m.geometry.getAttribute('position') && !m.userData.armatureAir) l.push(m); });
  let of = l; if (LIVES.has(o) && e.place) { if (HAND.test(e.place)) of = l.filter(m => /-hand-(?:right|left)$/.test(m.name) && (!side || m.name.endsWith(side))); else if (/\b(?:foot|feet|toes?|heels?)\b/.test(e.place)) of = l.filter(m => /-(?:foot|shoe)-(?:right|left)/.test(m.name) && (!side || m.name.includes(side))); else of = []; } else if (e.place) { const w = e.place.replace(/\s+/g, '-'), own = l.filter(m => m.name.slice(o.name.length + 1).startsWith(w)); if (own.length) of = own; }
  if (!of.length) return []; const n = of.reduce((q, m) => q + m.geometry.getAttribute('position').count, 0), step = Math.max(1, Math.floor(n / most)), out: THREE.Vector3[] = []; let k = 0; for (const m of of) { const P = m.geometry.getAttribute('position'); for (let i = 0; i < P.count; i++, k++) if (k % step === 0) out.push(new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld)); } return out;
}
const ROUND: [RegExp, number][] = [[HAND, 0.07], [MOUTH, 0.045], [/\bnose\b/, 0.045], [/\b(?:eyes?|ears?|chin|cheeks?|forehead|brow|moustache|beard|face)\b/, 0.07], [/\b(?:hair|head)\b/, 0.12], [/\b(?:neck|throat|shoulders?|knees?)\b/, 0.11], [/\b(?:chest|breast|back|belly|stomach|waist|side|lap|seat|bottom|hips?)\b/, 0.19]];
/** How far the two sides of a contact are apart, in metres; null where that cannot be told: the ground, or what is not there. */
export function apart(c: Contact): number | null {
  if (!c.a.o || !c.b.o || c.a.o === c.b.o && !c.a.place) return null; const tall = (o: THREE.Object3D): number => (LIVES.has(o) ? (Number(o.userData.armatureTall) || boxOf(o).getSize(new THREE.Vector3()).length()) / 1.7 : 1), set = (e: End): { pts: THREE.Vector3[]; r: number } => { const l = corners(e); if (l.length) return { pts: l, r: 0 }; const p = pointOn(e.o!, e.place); return { pts: p ? [p] : corners({ ...e, place: '' }), r: p && LIVES.has(e.o!) ? (ROUND.find(([re]) => re.test(e.place))?.[1] ?? 0.1) * tall(e.o!) : 0 }; };
  const A = set(c.a), B = set(c.b); if (!A.pts.length || !B.pts.length) return null; const [p, q] = A.pts.length <= B.pts.length ? [A, c.b] : [B, c.a], other = p === A ? B : A;
  if (other.r > 0 || !q.o) { let d = Infinity; for (const x of p.pts) for (const y of other.pts) d = Math.min(d, x.distanceTo(y)); return Math.max(0, d - p.r - other.r); }
  // To the faces of the larger one, and not to its corners alone: a wall has few of those.
  const t = new THREE.Triangle(), at = new THREE.Vector3(), only = q.place && !LIVES.has(q.o) ? q.place.replace(/\s+/g, '-') : ''; let d = Infinity, meshes: THREE.Mesh[] = []; q.o.traverse(m => { if ((m as THREE.Mesh).isMesh && !m.userData.armatureAir) meshes.push(m as THREE.Mesh); }); if (LIVES.has(q.o) && HAND.test(q.place)) meshes = meshes.filter(m => /-hand-/.test(m.name)); else if (only) { const own = meshes.filter(m => m.name.slice(q.o!.name.length + 1).startsWith(only)); if (own.length) meshes = own; }
  const n = meshes.reduce((s, m) => s + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3, 0), pts = n > 20000 ? p.pts.filter((_, i) => i % 3 === 0) : p.pts, skip = Math.max(1, Math.floor((n * pts.length) / 3e6));
  for (const m of meshes) { const P = m.geometry.getAttribute('position'), I = m.geometry.index, k = (I ? I.count : P.count) / 3, near = new THREE.Box3().setFromObject(m); if (pts.every(x => near.distanceToPoint(x) > d)) continue; for (let i = 0; i < k; i += skip) { const g = (j: number): number => (I ? I.getX(3 * i + j) : 3 * i + j); t.a.fromBufferAttribute(P, g(0)).applyMatrix4(m.matrixWorld); t.b.fromBufferAttribute(P, g(1)).applyMatrix4(m.matrixWorld); t.c.fromBufferAttribute(P, g(2)).applyMatrix4(m.matrixWorld); for (const x of pts) { t.closestPointToPoint(x, at); const e = at.distanceToSquared(x); if (e < d * d) d = Math.sqrt(e); } } }
  return Number.isFinite(d) ? Math.max(0, d - p.r) : null;
}
const downward = (T: THREE.Object3D, x: number, z: number, from: number, way: 1 | -1): number | undefined => new THREE.Raycaster(new THREE.Vector3(x, from, z), new THREE.Vector3(0, way, 0)).intersectObject(T, true).find(h => (h.object as THREE.Mesh).isMesh && !h.object.userData.armatureAir)?.point.y;
/** Whether whoever has their feet at a place stands in the body of a thing: it goes up over their knees there, and comes down to their feet. */
export function amidst(T: THREE.Object3D, x: number, z: number, foot: number, tall: number): boolean {
  const b = boxOf(T); if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z || b.max.y < foot + 0.3 * tall) return false; const up = downward(T, x, z, b.max.y + 1, -1), low = downward(T, x, z, b.min.y - 1, 1); return up !== undefined && up > foot + 0.3 * tall && (low === undefined || low < foot + 0.3 * tall);
}
/** Where they stand clear of it: before the side that is seen if that is as near, and near what they reach for. */
export function wayOut(T: THREE.Object3D, x: number, z: number, side: number, aim: THREE.Vector3 | null, clear: number): [number, number] {
  const b = boxOf(T), c = b.getCenter(new THREE.Vector3()), f = THREE.MathUtils.degToRad(Number(T.userData.armatureFacing) || 0), v = THREE.MathUtils.degToRad(side), to = aim ? new THREE.Vector2(aim.x - c.x, aim.z - c.z) : null; let best: [number, number] = [x, z], least = Infinity; if (to && to.length() > 0.05) to.normalize();
  for (const a of [0, 90, 180, 270]) { const r = f + THREE.MathUtils.degToRad(a), dx = Math.sin(r), dz = Math.cos(r), out = (d: number, lo: number, hi: number, p: number): number => (d > 1e-6 ? (hi - p) / d : d < -1e-6 ? (lo - p) / d : Infinity), t = Math.min(out(dx, b.min.x, b.max.x, x), out(dz, b.min.z, b.max.z, z)) + clear, cost = t + 0.9 * Math.max(0, -(dx * Math.sin(v) + dz * Math.cos(v))) + (to && to.length() > 0.05 ? 0.5 * (1 - (dx * to.x + dz * to.y)) : 0); if (cost < least) { least = cost; best = [x + dx * t, z + dz * t]; } }
  return best;
}
/** How far apart may still be called touching: a finger's breadth, more for what is large. */
export const touching = (c: Contact, d: number): boolean => { if (c.near) return d < 2.5; const s = Math.min(...[c.a.o, c.b.o].filter((o): o is THREE.Object3D => !!o).map(o => boxOf(o).getSize(new THREE.Vector3()).length())); return d < 0.03 + 0.012 * Math.min(4, s); };

/** What the hands, the mouth and the body of somebody are to do for their contacts to be so, in the members a person is told by. */
export interface Asks {
  /** Members of the call that makes them, over those it was given. */ is: Record<string, unknown>;
  /** For the kit's own ways of putting one thing on, in or against another. */ meant: { a: string; how: 'on' | 'in' | 'against' | 'holds' | 'mouths' | 'faces' | 'beside'; b: string; said: string }[];
}
/** Deeds done to a thing where it stands, by what they say and not by what the thing is. */
export const WORKED = /\b(?:pick(?:s|ing)?(?!\s+up)|pluck\w*|gather\w*|harvest\w*|pull\w*|tug\w*|uproot\w*|dig\w*|plant(?:s|ing)|weed(?:s|ing)|press(?:es|ing)|push\w*|ring(?:s|ing)|light(?:s|ing)|strok\w*|pat(?:s|ting)|pet(?:s|ting)|touch\w*|pok\w*|tap(?:s|ping)|knock\w*|scrub\w*|wash\w*|polish\w*|wip(?:es|ing)|knead\w*|carv\w*|repair\w*|mend(?:s|ing)|fix(?:es|ing)|open(?:s|ing)|clos(?:es|ing)|lock\w*|unlock\w*|wind(?:s|ing)|pump(?:s|ing)|squeez\w*|crush\w*|uncover\w*|brush\w*)\b/i;
interface Mine { c: Contact; at: End; other: End }
export const sideOf = (place: string): 'right' | 'left' | 'both' | null => (!HAND.test(place) ? null : /\bleft\b/.test(place) ? 'left' : /\bright\b/.test(place) ? 'right' : /\bboth\b|hands\b|arms\b|palms\b/.test(place) ? 'both' : 'right');
export const mineOf = (who: THREE.Object3D, all: Contact[]): Mine[] => all.flatMap(c => [...(c.a.o === who ? [{ c, at: c.a, other: c.b }] : []), ...(c.b.o === who && c.a.o !== who ? [{ c, at: c.b, other: c.a }] : [])]);
/** Its length, breadth and thickness, however it is turned. */
export function measures(o: THREE.Object3D): number[] {
  o.updateMatrixWorld(true); const back = o.matrixWorld.clone().invert(), k = o.getWorldScale(new THREE.Vector3()), all = new THREE.Box3(), b = new THREE.Box3(); o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh || m.userData.armatureAir) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); all.union(b.copy(m.geometry.boundingBox!).applyMatrix4(back.clone().multiply(m.matrixWorld))); });
  return all.isEmpty() ? [0, 0, 0] : all.getSize(new THREE.Vector3()).multiply(k).toArray().map(Math.abs).sort((x, y) => y - x);
}
/** Whether two hands, or one, can have it: a pole is long and a chest is broad, and what is built or grown stays where it is. */
export function heldBy(o: THREE.Object3D, tall: number, both: boolean, /** Whether it is said to be carried. */ carried = false): boolean {
  if (COUNTRY.has(o) || GROWN.has(o) || LIVES.has(o) || o.userData.armatureShell || o.userData.armatureDraped || ['building', 'room', 'vehicle', 'boat', 'aircraft', 'fence', 'street', 'table', 'seat', 'bed', 'shelf', 'basin'].includes(String(o.userData.armatureKind ?? ''))) return false; const s = measures(o), k = tall / 1.7; if (!carried && s[0] > 0.7 * k) { /* what stands on a foot of its own, a pump, a post, a machine, is not picked up; a spade falls over */ const q = steady(o); if (q && q.size.y > 0.6 * s[0] && q.lean > 6.5) return false; }
  return s[0] < 0.62 * k || (/* a spade is as broad for a child */ s[1] < Math.max(0.24 * k, Math.min(0.3, 0.2 * s[0])) && s[0] < 3.4 * k) || (both && s[0] < 1.25 * k && s[1] < 0.95 * k) || (s[2] < 0.05 * k && s[1] < 0.75 * k && s[0] < 1.3 * k);
}
export function personAsks(who: THREE.Object3D, all: Contact[], had: Record<string, unknown>, /** What the sentences say that they do. */ deed: string, /** Whether a word is one for work that is done on the ground. */ groundwork: (deed: string) => boolean): Asks {
  const is: Record<string, unknown> = {}, meant: Asks['meant'] = [], mine = mineOf(who, all), P = placesOf(who), tall = Number(who.userData.armatureTall) || 1.7, me = pointOn(who, 'chest') ?? boxOf(who).getCenter(new THREE.Vector3()), hold: Record<string, unknown> = {}, arms: Record<string, unknown> = {}, plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
  const own = plain(had.doing) ? had.doing as Record<string, unknown> : typeof had.doing === 'string' ? { what: had.doing } : null, what = String(own?.what ?? '') || deed, taken = new Set<string>(); let doing: Record<string, unknown> | null = null;
  // ----- what the hands have hold of, each thing once
  const has = new Map<THREE.Object3D, { side: 'right' | 'left' | 'both'; place: string }>(); for (const m of mine) { const side = sideOf(m.at.place); if (!side || m.c.near || !m.other.o || m.other.o === who) continue; const q = has.get(m.other.o); has.set(m.other.o, { side: q && q.side !== side ? 'both' : side, place: m.other.place || q?.place || '' }); }
  const put = (side: 'right' | 'left' | 'both', v: unknown): void => { if (side === 'both') { if (taken.size) return; hold.both = v; taken.add('right').add('left'); return; } const s = taken.has(side) ? (side === 'right' ? 'left' : 'right') : side; if (taken.has(s)) return; hold[s] = v; taken.add(s); };
  for (const [T, h] of [...has].sort((a, b) => Number(all.some(c => c.b.o === b[0] && c.a.o !== who || c.a.o === b[0] && c.b.o !== who)) - Number(all.some(c => c.b.o === a[0] && c.a.o !== who || c.a.o === a[0] && c.b.o !== who)))) {
    if (LIVES.has(T)) {
      if (sideOf(h.place) && !doing) { doing = { what: /\bshak/i.test(what) ? 'shakes hands' : 'holds the hand of', with: T }; taken.add('right'); continue; } if (h.side === 'both' && !doing && !h.place) { doing = { what: /\b(?:hug|cuddl|embrac|carr|cradl|lift|danc|push|pull|wrestl|help|hold)/i.test(what) ? what : 'hugs', with: T }; taken.add('right').add('left'); continue; }
      const p = pointOn(T, h.place || 'shoulder', me); if (p) for (const s of h.side === 'both' ? ['right', 'left'] : [h.side]) if (!taken.has(s)) { arms[s] = { to: p.toArray().map(x => +x.toFixed(3)), hand: 'flat' }; taken.add(s); } continue;
    }
    // At a fire and into a beam of light hands are held out, and what is far up is pointed at.
    if (T.userData.armatureAir || /\b(?:fire|bonfire|flames?|campfire|stove|heater|radiator|embers|light|beam|sun|smoke|steam)\b/.test(T.name.replace(/[-_]+/g, ' ')) && !heldBy(T, tall, false)) { const c = boxOf(T).getCenter(new THREE.Vector3()), turn = Math.atan2(c.x - me.x, c.z - me.z), d = Math.hypot(c.x - me.x, c.z - me.z), out = Math.min(0.42 * tall, Math.max(0.24 * tall, d - 0.3)); is.facing = Math.round(THREE.MathUtils.radToDeg(turn)); for (const s of h.side === 'both' ? ['right', 'left'] as const : [h.side]) if (!taken.has(s)) { const w = (s === 'left' ? 1 : -1) * 0.1 * tall; arms[s] = { to: [me.x + Math.sin(turn) * out + Math.cos(turn) * w, me.y - 0.02 * tall, me.z + Math.cos(turn) * out - Math.sin(turn) * w].map(x => +x.toFixed(3)), hand: 'open', palm: 'forward' }; taken.add(s); } continue; }
    { const b = boxOf(T), far = b.distanceToPoint(me); if (far > 2.2 * tall && !doing && (b.min.y > 1.4 * tall || /\b(?:point|wav|call|beckon|throw|shoot|aim)/i.test(what))) { doing = { what: /\b(?:wav|call|beckon|throw|shoot|aim)/i.test(what) ? what : 'points at', at: T, ...(h.side === 'left' ? { hand: 'left' } : {}) }; taken.add('right'); continue; } }
    const body = mine.find(m => m.other.o === T && !sideOf(m.at.place) && m.at.place && !m.c.near), rest = all.find(c => !c.near && /* how its own parts join is not what it is used on */ c.a.o !== c.b.o && ((c.a.o === T && c.b.o !== who) || (c.b.o === T && c.a.o !== who)) && !(c.a.o && c.b.o && sideOf(c.a.o === T ? c.b.place : c.a.place))), to = rest ? (rest.a.o === T ? rest.b : rest.a) : null, can = heldBy(T, tall, h.side === 'both', /\b(?:carr|lift|hold|hoist|haul|bring|mov|rais|heav|bear|lug|swing|wield|brandish)/i.test(what));
    if (body && /\b(?:back|head|shoulders?|chin|forehead|lap|knees?)\b/.test(body.at.place) && !/comb|brush|hat|cap|crown|phone/.test(T.name) && boxOf(T).getSize(new THREE.Vector3()).length() > 0.3 * tall) { meant.push({ a: T.name, how: 'on', b: `${who.name}'s ${/back|shoulders/.test(body.at.place) ? 'back' : body.at.place.replace(/^(?:right|left|both)\s+/, '')}`, said: body.c.said }); continue; }
    if (body && can && /mouth|teeth|lips?|tongue|nose|ear|eye|cheek|chin|beard|moustache|forehead|brow|hair|head|face/.test(body.at.place)) { put(h.side, { part: T, to: body.at.place.replace(/^(?:right|left|both)\s+/, '') }); continue; }
    if (to && (to.o || (to.ground && groundwork(what))) && !doing && (!to.o || !T.userData.armatureOn || can)) {
      const at = to.o ? (to.place || LIVES.has(to.o) ? pointOn(to.o, to.place || 'chest', me)?.toArray() ?? to.o : to.o) : (() => { const f = THREE.MathUtils.degToRad(Number(who.userData.armatureFacing) || 0), b = boxOf(who); return [me.x + 0.42 * tall * Math.sin(f), b.min.y + 0.01, me.z + 0.42 * tall * Math.cos(f)]; })();
      doing = { ...(own ?? {}), what: what || 'use', with: T, at }; if (h.side === 'left') doing.hand = 'left'; taken.add('right'); if (h.side === 'both') taken.add('left'); continue;
    }
    // The other hand on what a tool is used on lies there and steadies it: the loaf that is cut is not lifted off its board.
    if (doing && (doing.at === T || (to && to.o === doing.with && doing.with !== T))) { for (const s of h.side === 'both' ? ['right', 'left'] : [taken.has(h.side) && !taken.has('left') ? 'left' : h.side]) if (!taken.has(s)) { const p = pointOn(T, h.place, me) ?? boxOf(T).clampPoint(me, new THREE.Vector3()); arms[s] = { to: p.toArray().map(x => +x.toFixed(3)), hand: 'flat' }; taken.add(s); } continue; }
    // What stands in its place and is worked on there is reached for: a flower that is being picked, a parsnip that is being pulled out, a bell that is being rung.
    if (can && !doing && !T.userData.armatureAir && !T.userData.armatureHeldBy && WORKED.test(what)) { doing = { ...(own ?? {}), what, at: h.place ? pointOn(T, h.place, me)?.toArray() ?? T : T }; delete doing.with; taken.add('right'); if (h.side === 'both') taken.add('left'); continue; }
    if (can) { put(h.side, T); continue; }
    // What is too large to be had in the hand is touched where it was said, or pushed, pulled, opened as the sentence has it.
    if (!doing) { doing = { ...(own ?? {}), what: what || 'touch', at: h.place ? pointOn(T, h.place, me)?.toArray() ?? T : T }; delete doing.with; taken.add('right'); if (h.side === 'both') taken.add('left'); } else for (const s of h.side === 'both' ? ['right', 'left'] : [h.side]) if (!taken.has(s)) { const p = pointOn(T, h.place, me) ?? boxOf(T).clampPoint(me, new THREE.Vector3()); arms[s] = { to: p.toArray().map(x => +x.toFixed(3)), hand: 'flat' }; taken.add(s); }
  }
  // ----- a hand on oneself: on the hip, at the chin, in the lap
  for (const m of mine) if (m.other.o === who && m.other.place && !m.c.near) { const s = sideOf(m.at.place), p = m.other.place.replace(/^(?:right|left|both|own|her|his|their)\s+/, ''); if (!s || sideOf(p) || taken.has(s)) continue; for (const q of s === 'both' ? ['right', 'left'] : [s]) if (!taken.has(q)) { arms[q] = { to: /mouth|lips/.test(p) ? 'mouth' : /eye/.test(p) ? 'eyes' : /ear\b|cheek|face/.test(p) ? 'cheek' : /head|hair|forehead|brow/.test(p) ? 'head' : /heart|breast/.test(p) ? 'chest' : p.replace(/s$/, '') }; taken.add(q); } }
  // ----- the mouth, with nothing said of a hand: what is small is brought there
  for (const m of mine) if (MOUTH.test(m.at.place) && !m.c.near && m.other.o && !has.has(m.other.o)) { const T = m.other.o; if (LIVES.has(T)) { doing ??= { what: /kiss|whisper|bit/i.test(what) ? what : 'kisses', with: T }; } else if (heldBy(T, tall, false)) put('right', { part: T, to: 'mouth' }); }
  // ----- the body: what it sits, stands, kneels or lies on, and what a foot is at
  const pose = String((had.pose as { name?: string } | null)?.name ?? had.pose ?? '').toLowerCase(), on = (e: End): THREE.Object3D | null => (e.ground ? null : e.o);
  for (const m of mine) {
    const w = m.at.place, T = on(m.other); if (m.c.near) { if (/\beyes?\b|\bface\b/.test(w) && m.other.o && had.look === undefined) is.look = m.other.o; continue; } if (!w || (!T && !m.other.ground)) continue;
    if (/\b(?:seat|bottom)\b/.test(w)) { if (T && !/sit|seat|rid|astride/.test(pose)) is.pose = 'sit'; if (T && had.seat === undefined && !LIVES.has(T)) is.on = T; else if (T && LIVES.has(T)) is.on = T; }
    else if (/\bknees?\b/.test(w) && !/kneel|knee/.test(pose)) is.pose = /\b(?:right|left|one)\b/.test(w) && !mine.some(q => q !== m && /\bknees?\b/.test(q.at.place)) ? 'one knee' : 'kneel';
    else if (/^(?:back|belly|stomach|side|chest)$/.test(w) && (m.other.ground || (T && !LIVES.has(T))) && !/\bl(?:ie|ying)|sleep|reclin/.test(pose)) { const s = T ? boxOf(T).getSize(new THREE.Vector3()) : null; if (s && s.y > 0.8 * tall && s.y > 0.6 * Math.max(s.x, s.z)) meant.push({ a: who.name, how: 'against', b: T!.name, said: m.c.said }); else { is.pose = /belly|stomach|chest/.test(w) ? 'lying on the belly' : w === 'side' ? 'lying on the side' : 'lying on the back'; if (T) is.on = T; } }
    else if (/\b(?:foot|feet|toes?|heels?)\b/.test(w) && T && !LIVES.has(T)) { if (/kick|stamp|trap|dribbl|shoot/i.test(what) && !/\bfeet\b/.test(w)) { if (!doing) doing = { what: /kick/i.test(what) ? what : 'kicks', at: T }; } else if (/\bfeet\b/.test(w) && !/kneel|sit|lie|lying/.test(pose)) meant.push({ a: who.name, how: 'on', b: T.name, said: m.c.said }); }
    else if (/\b(?:shoulder|forehead|head)\b/.test(w) && T && !has.has(T) && !LIVES.has(T)) { const s = boxOf(T).getSize(new THREE.Vector3()); if (s.y > 0.7 * tall) meant.push({ a: who.name, how: 'against', b: T.name, said: m.c.said }); else meant.push({ a: T.name, how: 'on', b: `${who.name}'s ${w}`, said: m.c.said }); }
    else if (/\bchest\b/.test(w) && T && LIVES.has(T) && !doing && !taken.size) doing = { what: 'hugs', with: T };
  }
  if (Object.keys(hold).length) is.hold = hold; if (doing) is.doing = doing; if (Object.keys(arms).length) is.arms = arms; void P; return { is, meant };
}
