// What a description of somebody means where they are. It is read whole before anything is made of it: the name says who they are when nothing else
// does; two facts that cannot both be so are made to agree by the likelier one; a word for a thing in the hand becomes that thing; whoever looks
// at something is turned so that they can; whoever sits has something under them. What is changed is said, so that the next version can be told better.
import * as THREE from 'three';
import { usualHeight } from './bones.ts';
import type { HumanSpec } from './human.ts';
import { sitting, towards, type Ground } from './place.ts';
import { asked } from './words.ts';
import type { V3 } from './field.ts';

export interface Found { o: THREE.Object3D; /** Where the part that was named is. */ at: V3 | null }
export interface Round {
  ground: Ground; /** What a name or a few words stand for in the scene. */ find(words: string): Found | null; /** Where the face of somebody is who is there, or is still to come. */ face(name: string): V3 | null;
  /** A plain stool for who has nothing to sit on. */ stool(at: V3, facing: number, high: number): THREE.Object3D | null; /** One small everyday thing by its word: a cup, a loaf, a book. */ small(word: string, more: Record<string, unknown>): THREE.Object3D | null; /** A thing from its parts. */ thing(spec: Record<string, unknown>): THREE.Object3D | null;
  say(text: string): void;
}
export interface Meaning { spec: HumanSpec; /** What bears them, which their body may touch. */ on: THREE.Object3D[] }

const HER = /\b(girls?|\w*woman|\w*women|lady|mother|mum|mom|mama|grand(ma|mother|daughter)|granny|nana|aunt(ie)?|sister|daughter|niece|wife|widow|bride|queen|princess|nun|witch|maid|waitress|actress|ballerina|hostess|stewardess|midwife|seamstress|schoolgirl|her|she)\b/, HIM = /\b(boys?|\w*man|\w*men|gentleman|father|dad|papa|grand(pa|father|son)|uncle|brother|son|nephew|husband|widower|groom|king|prince|monk|wizard|waiter|schoolboy|his|he|him)\b/;
const AGES: [RegExp, number][] = [[/\b(baby|infant|newborn)\b/, 1], [/\btoddler\b/, 2.5], [/\b(teen(ager)?|adolescent|youth)\b/, 16], [/\b(old|elderly|aged|grand(ma|mother|pa|father)|granny|nana|pensioner|widow(er)?)\b/, 74], [/\b(boys?|girls?|child(ren)?|kids?|grand(son|daughter)|pupil|school(boy|girl|child))\b/, 8], [/\b(student|apprentice|bride|groom|young)\b/, 24], [/\bmiddle aged\b/, 50]];
const plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype, solid = (x: unknown): x is THREE.Object3D => !!(x as THREE.Object3D | null)?.isObject3D, shapeIt = (x: unknown): boolean => solid(x) || !!(x as THREE.BufferGeometry | null)?.isBufferGeometry;
const point = (x: unknown): V3 | null => { const q = Array.isArray(x) ? (x.length === 2 ? [x[0], 0, x[1]] : x) : x && typeof x === 'object' && 'x' in x ? [(x as THREE.Vector3).x, (x as THREE.Vector3).y ?? 0, (x as THREE.Vector3).z ?? 0] : null; return q && q.length >= 3 && q.slice(0, 3).every(v => typeof v === 'number' && Number.isFinite(v)) ? q.slice(0, 3) as V3 : null; }, wrap = (a: number): number => ((((a + 180) % 360) + 360) % 360) - 180, boxOf = (o: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(o);

/** Who they are, when only the name or the clothes say it; and what cannot be true of one person at once. */
export function whoIs(id: string, g: Record<string, unknown>, say: (t: string) => void): void {
  const name = ` ${id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^A-Za-z]+/g, ' ').toLowerCase()} `, wears = (Array.isArray(g.wear) ? g.wear : [g.wear]).map(w => String((w as { kind?: unknown } | null)?.kind ?? w ?? '').toLowerCase()).join(' ');
  if (g.sex === undefined && typeof g.gender === 'string') g.sex = g.gender; if (g.sex === undefined) { const s = HER.test(name) ? 'female' : HIM.test(name) ? 'male' : /\b(dress|skirt|blouse|gown|heels|bra|sundress|nightdress|sari|petticoat)\b/.test(wears) ? 'female' : null; if (s) g.sex = s; }
  if (g.age === undefined) { const a = AGES.find(q => q[0].test(name)) ?? AGES.find(q => q[0].test(` ${String(g.sex ?? '').toLowerCase()} `)); if (a) g.age = a[1]; } else if (typeof g.age === 'string' && !/^\s*\d/.test(g.age)) { const a = AGES.find(q => q[0].test(` ${String(g.age).toLowerCase()} `)); if (a) g.age = a[1]; }
  const n = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && /^\s*[\d.]+/.test(x) ? parseFloat(x) : null), age = n(g.age), woman = /^\s*(w|f|girl|lady)/i.test(String(g.sex ?? '')) ? 1 : 0; let H = n(g.height); if (H !== null && H > 40 && H < 260) H /= 100;
  // A child is as tall as children of that age are; somebody of a hand's height is a figurine, and stays one.
  if (age !== null && age < 17 && H !== null && H > 0.45 && H < 2.4) { const usual = usualHeight(age, woman); if (H > usual * 1.2 || H < usual * 0.8) { say(`somebody of ${age} is about ${usual.toFixed(2)} m tall and not ${H}; ${usual.toFixed(2)} is used`); g.height = H = +usual.toFixed(2); } }
  const kilos = n(g.weight); if (kilos !== null && (H ?? 0) > 0.45) { const q = kilos / H! ** 2, [lo, hi, mid] = age !== null && age < 13 ? [12, 30, 16.2] : [14.5, 52, 22.5]; if (q < lo || q > hi) { const w = Math.round(mid * H! ** 2); say(`somebody ${H} m tall does not weigh ${kilos} kg; ${w} is used`); g.weight = w; } }
}

/** A hand's thing, whatever was given for it: the thing itself, its name, a few words for it, or what it is made of. Nothing where there is none. */
function heldThing(v: unknown, side: string, r: Round): Record<string, unknown> | null {
  if (v === undefined || v === null || v === false) return null; if (shapeIt(v)) return { part: v }; const o = plain(v) ? v : typeof v === 'string' ? { part: v } : null; if (!o) return null; const t = o.part ?? o.thing ?? o.object ?? o.what ?? o.kind ?? o.id; if (shapeIt(t)) return o; if (typeof t !== 'string') { if (Array.isArray(o.parts)) { const made = r.thing(o); return made ? { part: made } : null; } return null; }
  if (/^(nothing|none|empty|free|relaxed|open|fist)$/i.test(t.trim())) return null; const f = r.find(t); if (f && !f.o.userData.armatureHeldBy) return { ...o, part: f.o };
  const { part: _p, thing: _t, object: _o, what: _w, kind: _k, id: _i, points, point: pt, way, flip, to, at, across, along, ...rest } = o; void _p; void _t; void _o; void _w; void _k; void _i; const use = Object.fromEntries(Object.entries({ points, point: pt, way, flip, to, at, across, along }).filter(e => e[1] !== undefined)), sized = Array.isArray(rest.size) || rest.width !== undefined || rest.height !== undefined || rest.path !== undefined, made = (sized ? r.thing({ parts: [{ part: t, ...rest }] }) : null) ?? r.small(t, rest);
  if (made) { r.say(`hold.${side}: nothing is called "${t.slice(0, 24)}", so ${sized ? 'one is made from what is said of it' : 'a plain one is made'}; thing('${t.slice(0, 24).replace(/\s+/g, '-')}', { parts }) before it makes yours`); return { ...use, part: made }; } r.say(`hold.${side}: nothing is called "${t.slice(0, 24)}" and nobody here knows one, so nothing is held; make it with thing() before it`); return null;
}

/** The whole description, put right by where it stands. */
export function sense(id: string, given: HumanSpec, r: Round): Meaning {
  const g = { ...given } as Record<string, any>, on: THREE.Object3D[] = [], w = `human "${id}"`, say = (t: string) => r.say(`${w} ${t}`), told: Round = { ...r, say };   // eslint-disable-line @typescript-eslint/no-explicit-any
  whoIs(id, g, say); const sits = /^(sit|seat)/i.test(String((g.pose as { name?: string } | null)?.name ?? g.pose ?? '')), doing = plain(g.doing) ? { ...g.doing } as Record<string, unknown> : g.doing;
  let at = point(g.at); const from = (): V3 => { const a = at ?? [0, 0, 0]; return [a[0], a[1] + (sits ? 1.15 : 1.5), a[2]]; }, bearing = (p: V3): number => (Math.atan2(p[0] - (at?.[0] ?? 0), p[2] - (at?.[2] ?? 0)) * 180) / Math.PI;
  // ----- which way they face: a number, a word, or something to face
  if (g.facing !== undefined && typeof g.facing !== 'number') { const f = g.facing, t = String(f).trim().toLowerCase(), p = point(f) ?? (solid(f) ? boxOf(f).getCenter(new THREE.Vector3()).toArray() as V3 : typeof f === 'string' ? r.face(t) ?? ((q: Found | null) => (q ? q.at ?? boxOf(q.o).getCenter(new THREE.Vector3()).toArray() as V3 : null))(r.find(t)) : null), n = parseFloat(t); g.facing = Number.isFinite(n) ? n : /viewer|camera|front|forward|toward|us\b/.test(t) ? 0 : /away|back|behind/.test(t) ? 180 : /right/.test(t) ? 80 : /left/.test(t) ? -80 : p ? bearing(p) : undefined; }
  // ----- where they look: the viewer, a point, a thing, somebody's face, or a way
  let mind: V3 | null = null; const look = g.look ?? asked(g.head).look; if (look !== undefined) {
    const t = typeof look === 'string' ? look.trim().toLowerCase().replace(/^(at|to|towards?|into|over|the)\s+/g, '').replace(/^the\s+/, '') : '', face = t ? r.face(t) : null, thing = solid(look) ? { o: look, at: null } : t && !face ? r.find(t) : null, p = point(look) ?? face ?? (thing ? thing.at ?? boxOf(thing.o).getCenter(new THREE.Vector3()).toArray() as V3 : null), hd = { ...asked(g.head) } as Record<string, number | undefined>;
    if (p) { g.look = mind = p; } else if (t) {
      const turnTo = (turn: number | undefined, nod: number | undefined) => { delete g.look; if (turn !== undefined && hd.turn === undefined) hd.turn = turn; if (nod !== undefined && !(typeof hd.nod === 'number' && Math.sign(hd.nod) === Math.sign(nod) && Math.abs(hd.nod) > 6)) hd.nod = nod; g.head = hd; };
      if (/viewer|camera|\bus\b|\byou\b|audience|crowd|spectator/.test(t)) { g.look = 'viewer'; } else if (/shut|closed|asleep/.test(t)) { turnTo(undefined, undefined); g.face = { ...asked(g.face), eyes: { ...(typeof asked(g.face).eyes === 'object' ? asked(asked(g.face).eyes) : asked(g.face).eyes ? { color: asked(g.face).eyes } : {}), open: 0 } }; }
      else if (/^(back|backwards?|up and back|head back|thrown back)$/.test(t)) turnTo(undefined, -16); else if (/up|sky|ceiling|star|moon|cloud|bird|heaven/.test(t)) turnTo(undefined, -20); else if (/down|floor|ground|feet|lap|hands?|work|book|page|phone|water/.test(t)) turnTo(undefined, 24); else if (/left/.test(t)) turnTo(38, 0); else if (/right/.test(t)) turnTo(-38, 0); else if (/away|aside|side|distance|horizon|sea|window|street|far|off/.test(t)) turnTo(Math.abs(wrap(Number(g.facing) || 0)) > 12 ? -Math.sign(wrap(Number(g.facing) || 0)) * 14 : 24, -3); else if (/forward|ahead|straight|front/.test(t)) turnTo(undefined, undefined); else { turnTo(undefined, undefined); say(`look is a point [x, y, z], the name of a thing or a person, 'viewer', 'up', 'down', 'left', 'right' or 'away'; there is no "${t.slice(0, 30)}"`); }
    } else delete g.look;
  }
  // ----- what is in their hands
  if (g.hold !== undefined && g.hold !== null) {
    const h = plain(g.hold) && ('right' in g.hold || 'left' in g.hold || 'both' in g.hold) ? { ...g.hold } as Record<string, unknown> : { [plain(g.hold) && g.hold.hand === 'left' ? 'left' : 'right']: g.hold } as Record<string, unknown>, out: Record<string, unknown> = {}; const had: unknown[] = [];
    for (const side of ['both', 'right', 'left']) if (h[side] !== undefined) { const same = had.length && typeof h[side] === 'string' ? r.find(h[side] as string) : null; if (same && had.includes(same.o)) { const first = Object.keys(out)[0]; out.both = { ...(out[first] as object) }; if (first !== 'both') delete out[first]; continue; } const q = heldThing(h[side], side, told); if (!q) continue; if (had.includes(q.part)) { const first = Object.keys(out)[0]; out.both = { ...(out[first] as object), ...q }; if (first !== 'both') delete out[first]; continue; } had.push(q.part); out[side] = q; }
    // How large it is says how it is had: a box in both arms before the body, a cart by its handle and pushed, whatever was said of one hand.
    for (const side of Object.keys(out)) { const q = out[side] as Record<string, unknown>, t = q.part; if (!solid(t)) continue; const s = boxOf(t).getSize(new THREE.Vector3()), l = [s.x, s.y, s.z].sort((a, b) => b - a), foot = boxOf(t).min.y, handle = ((): boolean => { let y = false; t.traverse(o => { if (/handle|strap|grip|bail|loop/i.test(o.name)) y = true; }); return y; })();
      if (l[1] > 0.42 && l[2] > 0.3 && foot < 0.2 && !doing) { delete out[side]; g.doing = { what: 'push', with: t }; say(`hold: ${t.name || 'that'} is too large to be held; it is pushed (doing: { what: 'push', with: it })`); break; }
      if (side !== 'both' && !handle && l[1] > 0.17 && l[2] > 0.05 && l[0] < 1 && q.to === undefined && q.points === undefined && Object.keys(out).length === 1) { out.both = q; delete out[side]; } }
    if (Object.keys(out).length) g.hold = out; else delete g.hold;
  }
  // ----- a hand on somebody or something: "bride shoulder", "armrest", "the rail"
  const limbs = asked(g.arms); if (Object.keys(limbs).length) { const arms: Record<string, unknown> = { ...limbs }; for (const side of ['right', 'left', 'both']) { const a = arms[side], t = plain(a) && typeof a.to === 'string' ? a.to.trim() : ''; if (!t || OWN.test(t)) continue; const f = r.find(t), first = t.split(/[\s'’]+/)[0], who = f?.o ?? (first ? r.find(first)?.o ?? null : null), part = t.split(/[\s'’]+/).slice(1).filter(x => x !== 's').join(' '); if (!who) continue; const places = (who as { places?: Record<string, number[]> }).places ?? {}, me = from(), near = Object.entries(places).filter(([k]) => part && part.split(' ').some(x => x.length > 2 && k.includes(x))).map(e => e[1] as V3).sort((p, q) => Math.hypot(p[0] - me[0], p[2] - me[2]) - Math.hypot(q[0] - me[0], q[2] - me[2]))[0], p = f?.at ?? near ?? null, b = boxOf(who), hit = p ?? [Math.max(b.min.x, Math.min(b.max.x, me[0])), Math.max(b.min.y, Math.min(b.max.y, me[1] - 0.45)), Math.max(b.min.z, Math.min(b.max.z, me[2]))] as V3; if (Math.hypot(hit[0] - me[0], hit[2] - me[2]) < 1.1) arms[side] = { ...(a as object), to: [hit[0], hit[1] + 0.03, hit[2]] }; } g.arms = arms; }
  if (doing && !sits) return { spec: g as HumanSpec, on }; if (doing && !mind) mind = point((doing as { at?: unknown }).at) ?? (solid((doing as { at?: unknown }).at) ? boxOf((doing as { at: THREE.Object3D }).at).getCenter(new THREE.Vector3()).toArray() as V3 : null);
  // ----- what bears them, and which way that lets them be
  if (sits) {
    const words = `${String((g.pose as { name?: string } | null)?.name ?? g.pose ?? '')} ${typeof g.on === 'string' ? g.on : ''} ${typeof g.seat === 'string' ? g.seat : ''} ${typeof g.legs === 'string' ? g.legs : ''}`.toLowerCase(); if (/ground|floor|grass|sand|carpet|rug/.test(words) && !solid(g.seat)) g.seat = 0;
    const c = g.seat, chair = solid(c) ? c : typeof c === 'string' ? r.find(c)?.o ?? null : null, n = typeof c === 'number' && Number.isFinite(c) ? c : null, age = Number(g.age) || 34, usual = usualHeight(age, /^(w|f|girl|lady)/i.test(String(g.sex ?? '')) ? 1 : 0), tall = Number(g.height) > 0.45 && Number(g.height) < 2.6 ? Number(g.height) : usual; if (Number(g.height) > 0 && Number(g.height) < 0.45) return { spec: g as HumanSpec, on };
    const s = sitting({ seat: chair, at: Array.isArray(g.at) || at ? at : null, facing: typeof g.facing === 'number' ? g.facing : undefined, height: n, tall, child: age < 13, mind, chair: !/ground|floor|grass|cross|lotus|kneel/.test(words) && (age > 58 || /chair|stool|seat|bench|desk|table/.test(words)), ...(/step|stair|wall|kerb|curb|rock|stone|log|ledge|sill|pier|jetty|dock|edge/.test(words) ? { ledge: 4 } : {}) }, { ...r.ground, say }); at = s.at; g.at = s.at; g.facing = s.facing; on.push(...s.names); if (s.height < 0.04) { delete g.seat; g.seat = 0; } else { g.seat = s.height; if (s.front !== null) g.seatFront = s.front; }
    if (s.stool !== null) { const made = r.stool(s.at, s.facing, s.stool); if (made) on.push(made); }
    return { spec: g as HumanSpec, on };
  }
  // ----- turned to what they look at. Where that is behind somebody who faces the viewer, they are on the wrong side of it.
  if (at && mind) { const off = Math.abs(wrap(bearing(mind) - (typeof g.facing === 'number' ? g.facing : bearing(mind)))), far = Math.hypot(mind[0] - at[0], mind[2] - at[2]);
    if (off > 105 && Math.abs(wrap(g.facing)) < 62 && far > 0.25 && far < 2.6 && mind[1] < 1.5) { const z = 2 * mind[2] - at[2], x = 2 * mind[0] - at[0]; say(`stood with their back to what they look at; they stand on its other side, at [${x.toFixed(2)}, ${z.toFixed(2)}] (nearer to the viewer is +z)`); g.at = at = [x, at[1], z]; }
    else g.facing = towards(at, typeof g.facing === 'number' ? g.facing : undefined, mind, say) ?? g.facing; }
  if (g.look === 'viewer' && typeof g.facing === 'number' && Math.abs(wrap(g.facing)) > 78 && !g.move) { const f = Math.sign(wrap(g.facing)) * 42; say(`facing: ${Math.round(g.facing)} turns their back to the viewer they look at; ${f} is used`); g.facing = f; }
  return { spec: g as HumanSpec, on };
}
const OWN = /^(hips?|waist|thighs?|knees?|laps?|chest|belly|stomach|chin|cheeks?|mouth|lips?|brow|forehead|heads?|ears?|necks?|shoulders?|elbows?|backs?|pockets?|together|clasped|folded|crossed|pray(er|ing)?|sides?|down|face|hair|nose|heart|hand|hat|side)$/i;
