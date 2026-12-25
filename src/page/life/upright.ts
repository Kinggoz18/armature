// What stands upright on two legs, with arms and hands, and is no person: something out of a tale with the head of a beast, a bear in a story, a visitor from elsewhere, a figure of stone. Its height is that of
// the top of its head and its body the trunk alone, so whoever gives a height far above the length of the body has said that it stands. Its arms go where they are told in the words that people's
// arms are told in. No kind is known here: a slim one and a heap of muscle differ in their weight, and what is on the neck, the skin and the feet is said as for any animal.
import * as THREE from 'three';
import type { Mass } from '../geo/form.ts';
import { asPoint } from '../mend.ts';
import type { Bones, Build, Leg, V3 } from './bones.ts';
import type { Measures } from './facts.ts';

type Bag = Record<string, unknown>; type Side = 'left' | 'right';
const bag = (x: unknown): Bag => (x && typeof x === 'object' && !Array.isArray(x) && !(x as { isObject3D?: boolean }).isObject3D ? x as Bag : {}), no = (x: unknown): boolean => x === false || x === 0 || (typeof x === 'string' && /^(none|no|without)$/i.test(x)), num = (x: unknown): number => { const n = Number.parseFloat(String(x)); return Number.isFinite(n) && n > 0 ? n : NaN; }, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), lerp = (a: number, b: number, t: number) => a + (b - a) * t, smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); }, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), v3 = (p: THREE.Vector3): V3 => [p.x, p.y, p.z];

const STANCES = ['stand', 'walk', 'run', 'crouch', 'sit', 'kneel', 'leap'] as const; export type Stance = (typeof STANCES)[number];
const poseText = (g: Bag): string => String((typeof g.pose === 'object' ? bag(g.pose).name : g.pose) ?? '').toLowerCase().replace(/[\s_]+/g, '-'), stanceOf = (s: string): Stance => (/kneel|one-knee/.test(s) ? 'kneel' : /sit|perch|seat/.test(s) ? 'sit' : /crouch|squat|stalk|sneak|peek|hunch|creep/.test(s) ? 'crouch' : /leap|jump|hop|dance/.test(s) ? 'leap' : /run|gallop|sprint|charg|chas/.test(s) ? 'run' : /walk|march|strid|trot|step/.test(s) ? 'walk' : 'stand');
/** Where an arm goes: a word, how much it is bent, or a place in the scene. */
export interface Arm { word: string; bend?: number; to?: V3; hand?: string }
export interface Upright { /** To the top of its head, in metres. */ tall: number; /** How broad it is beside a slim one. */ stout: number; /** Its hips over its soles with its legs straight. */ leg: number; /** On its whole soles, as a bear or a man, and not up on its toes. */ sole: boolean; head: number; arm: number; arms: Record<Side, Arm>; stance: Stance; claws: boolean; /** How far under what it sits on the ground is. */ drop: number; /** From a place in the scene to where that is as it is built. */ place?: (p: THREE.Vector3) => THREE.Vector3; /** Which hand holds what it holds, when one is enough. */ one: Side | null }

/** Arms as two of them are told, and not the eight of an octopus. */
export const armed = (x: unknown): boolean => x === true || (typeof x === 'string' && !no(x)) || (Object.keys(bag(x)).length > 0 && (['left', 'right', 'both', 'reach', 'to', 'hands', 'hand', 'bend'].some(k => k in bag(x)) || Number(bag(x).count) === 2));
/** Whether it stands so: told so by its arms or in a word, or by its numbers. */
export function standsUp(g: Bag): boolean {
  const l = bag(g.legs), feet = String(l.feet ?? ''), t = bag(g.torso ?? g.trunk), tail = bag(g.tail), r = bag(g.real); if (no(g.legs) || /flip|fin|paddl/i.test(feet) || Number(l.pairs) > 2 || g.shell !== undefined || /shell/.test(JSON.stringify(g.armour ?? ''))) return false;
  if (/^(upright|man|human(oid)?|person|figure|biped|two-?legged)$/i.test(String(t.shape ?? ''))) return true; if (armed(g.arms)) return true;
  // A trunk that is tilted, or small arms before a thick tail, is something else: a kangaroo, a dinosaur on its hind legs.
  if (Number(t.pitch) > 24 || (/thick/.test(String(tail.shape ?? (typeof g.tail === 'string' ? g.tail : ''))) && Number(l.fore) < 0.9)) return false; const H = num(r.height ?? g.height), L = num(r.body ?? r.length), kg = num(r.weight), hoof = /hoo|clov|pad/i.test(feet); if (!(H > 0 && L > 0)) return Number(l.pairs) === 1 && !/thick/.test(String(tail.shape ?? ''));
  // A long neck makes an animal high too, and hooves go with long legs: those take more than a height.
  if (num(r.neck) > 0.25 * L || (hoof && /leaf|long/.test(String(bag(g.ears).shape ?? '')) && g.mane !== undefined)) return false; return H / L > (hoof ? 1.6 : 1.2) && !(kg > 115 * H * H) && !(H > 3.4 && hoof);
}
const ARM_WORDS: [RegExp, string][] = [[/wav|greet|hello/, 'wave'], [/menac|claw|scar|attack|grab|threat|strangl/, 'menace'], [/hip|akimbo/, 'hip'], [/pray|together|clasp/, 'together'], [/fold|cross/, 'fold'], [/chest|heart|breast/, 'chest'], [/belly|stomach|tummy/, 'belly'], [/chin|think/, 'chin'], [/mouth|eat|lips/, 'mouth'], [/eye|face|cover/, 'eyes'], [/head|hair|crown/, 'head'], [/ear/, 'ears'], [/knee|thigh|lap|leg/, 'knee'], [/behind|back/, 'behind'], [/across/, 'across'], [/up|rais|high|cheer|sky|over/, 'up'], [/out|side|spread|wide/, 'out'], [/forw|front|ahead|reach|point|offer|give/, 'forward'], [/down|rest|hang|relax|loose|straight/, 'down']];
/** The place or the gesture that a word for an arm means. */
export const wordOf = (s: string): string => ARM_WORDS.find(([r]) => r.test(s.toLowerCase()))?.[1] ?? 'down';
function armsSaid(g: Bag, stance: Stance, act: string | null): Record<Side, Arm> {
  const a = bag(g.arms), usual: Arm = { word: act === 'roar' ? 'menace' : stance === 'sit' ? 'knee' : stance === 'crouch' ? 'ready' : 'down' }, one = (x: unknown): Arm => { if (x === undefined || x === null || x === true) return usual; if (typeof x === 'string') return { word: wordOf(x) }; const p = asPoint(x); if (p && !bag(x).reach && bag(x).to === undefined) return { word: 'to', to: [p[0], p[1], p[2] ?? 0] }; const o = bag(x), to = o.to, q = to === undefined ? null : (to as THREE.Object3D)?.isObject3D ? new THREE.Box3().setFromObject(to as THREE.Object3D).getCenter(V(0, 0, 0)).toArray() as V3 : asPoint(to), bend = typeof o.bend === 'number' ? clamp(o.bend, 0, 150) : undefined, hand = typeof o.hand === 'string' ? o.hand : undefined; return { ...(q ? { word: 'to', to: [q[0], q[1], q[2] ?? 0] as V3 } : { word: typeof to === 'string' ? wordOf(to) : typeof o.reach === 'string' ? wordOf(o.reach) : usual.word }), ...(bend === undefined ? {} : { bend }), ...(hand ? { hand } : {}) }; };
  const whole = typeof g.arms === 'string' ? g.arms : ['reach', 'to', 'bend'].some(k => k in a) ? a : a.both; return { left: one(a.left ?? whole), right: one(a.right ?? whole) };
}

/** Its proportions from its height and its weight: a slim one has long legs, a heavy one short ones, a deep chest and no neck. */
export function uprightFacts(g: Bag, act: string | null): Measures & { man: Upright } {
  const r = bag(g.real), t = bag(g.torso ?? g.trunk), l = bag(g.legs), hd = bag(g.head), a = bag(g.arms), T = clamp(num(r.height ?? g.height) || 1.7 * (num(r.body) ? num(r.body) / 0.75 : 1), 0.03, 30), kg = num(r.weight) || 27 * T * T * (1 + 0.4 * smooth(1, 0.3, T)), k = clamp(kg / (T * T) * (T < 1 ? T ** -0.35 : 1), 11, 140), f = clamp(Math.sqrt(k / 26), 0.7, 2.1), m = typeof hd.muzzle === 'number' ? clamp(hd.muzzle, 0, 0.85) : 0.4, told = num(r.head) || (typeof hd.length === 'number' && hd.length > 0 ? hd.length * (hd.length < 0.7 ? T : 1) : NaN);
  const long = clamp(told || 0.0746 * kg ** 0.317 * 1.12, 0.1 * T, 0.5 * T), high = long * clamp(1.1 * (1 - m), 0.42, 0.86), neck = num(r.neck) || (typeof bag(g.neck).length === 'number' ? (bag(g.neck).length as number) * T : 0.058 * T * (1 - 0.72 * smooth(30, 66, k))), shoulders = T - high - neck, leg = Math.min(shoulders - 0.2 * T, (T - high) * lerp(0.585, 0.43, smooth(26, 85, k)) * clamp(typeof l.long === 'number' ? l.long : typeof l.length === 'number' && l.length > 0.3 && l.length < 2 ? l.length : 1, 0.5, 1.4)), H = 0.82 * T, feet = String(l.feet ?? ''), stance = stanceOf(poseText(g)), arm = clamp(num(r.arm ?? r.arms) ? num(r.arm ?? r.arms) / (0.415 * T) : typeof a.length === 'number' ? a.length * (a.length < 0.3 ? 2 : 1) : 1 + 0.12 * smooth(40, 80, k), 0.4, 2), D = Math.min(0.4 * T, 0.132 * T * f), W = Math.min(0.52 * T, 0.185 * T * f);
  return { height: H, kg, stout: 90, torso: { length: (shoulders - leg) / 0.715 / H, deep: D / H, wide: W / H, waist: typeof t.waist === 'number' ? clamp(t.waist, 0.5, 1.3) : lerp(0.9, 1.1, smooth(24, 62, k)) }, head: { length: long / H }, neck: { length: Math.max(0.03, neck / H), thick: clamp((0.092 * T * Math.sqrt(f)) / H, 0.05, 0.8), rise: 78 }, legs: { thick: (0.072 * T * f ** 0.7) / H }, ...(num(r.tail) ? { tail: num(r.tail) / H } : {}), sizes: { ...(num(r.ear) ? { ear: num(r.ear) } : {}), ...(num(r.horn) ? { horn: num(r.horn) } : {}), ...(num(r.hair) ? { hair: num(r.hair) } : {}) },
    man: { tall: T, stout: f, leg, sole: !/hoo|clov|paw|pad/i.test(feet), head: high, arm, arms: armsSaid(g, stance, act), stance, claws: /claw|talon/i.test(`${feet} ${String(a.hands ?? '')}`), drop: 0, one: null } };
}

/** The joint between two bones that lies towards `pole`. */
export function joint(root: THREE.Vector3, end: THREE.Vector3, a: number, b: number, pole: THREE.Vector3): THREE.Vector3 { const d = end.clone().sub(root), D = Math.max(1e-6, d.length()), most = 0.995 * (a + b), k = D > most ? D / most : 1, p = a * k, q = b * k, n = d.divideScalar(D), x = clamp((p * p - q * q + D * D) / (2 * D), -p, p), y = Math.sqrt(Math.max(0, p * p - x * x)), out = pole.clone().addScaledVector(n, -pole.dot(n)); if (out.lengthSq() < 1e-8) out.set(0, 0, 1); return root.clone().addScaledVector(n, x).addScaledVector(out.normalize(), y); }
/** What a hand is like: which way its fingers go, which way its palm looks, how far it is open. */
export interface Hand { way: THREE.Vector3; palm: THREE.Vector3; open: number; fist: boolean }
export interface Foot { yaw: number; /** Radians its heel is up, about the ball; below nothing its toes are, about the heel. */ heel: number }

/** The bones of it. `grasp`: half the width of what both its hands hold. */
export function uprightBones(b: Build, grasp: number | null = null, bow = 0): Bones {
  const M = b.man!, T = M.tall, H = b.height, L = b.trunk.length * H, D = b.trunk.deep * H, W = b.trunk.wide * H, f = M.stout, st = M.stance, P0 = { z: -0.33 * L, y: H - 0.36 * D }, S0 = { z: 0.385 * L, y: H - 0.55 * D }, ha = 0.043 * T, thigh = 0.5 * (M.leg - ha), shin = thigh, wide = Math.max(0.056 * T, 0.27 * W), sits = st === 'sit', lean = THREE.MathUtils.degToRad({ stand: 2, walk: 5, run: 15, crouch: 40, sit: 3, kneel: 5, leap: 9 }[st]);
  const hipY = { stand: 0.985, walk: 0.962, run: 0.93, crouch: 0.54, sit: 0, kneel: 0.56, leap: 1 }[st] * M.leg + (sits ? 0.065 * L + 0.21 * D : 0), hip = V(0, hipY, { stand: 0, walk: 0, run: 0.02, crouch: -0.085, sit: 0, kneel: 0, leap: 0 }[st] * T), ahead = V(0, Math.cos(lean), Math.sin(lean)), up = V(0, Math.sin(lean), -Math.cos(lean)), slump = (st === 'crouch' ? 0.05 : sits ? 0.018 : 0.006) * T;
  const trunk = (z: number, y: number, x = 0): THREE.Vector3 => { const q = clamp((z - P0.z) / (S0.z - P0.z), 0, 1); return hip.clone().addScaledVector(ahead, z - P0.z).addScaledVector(up, y - P0.y + slump * Math.sin(Math.PI * q)).setX(x); };
  // The neck goes up from between the shoulders, and forward with a trunk that leans.
  const top = trunk(S0.z, H - 0.5 * D), nl = b.neck.length * H, end = top.clone().add(V(0, (nl + 0.45 * M.head) * Math.cos(lean * 0.6), (nl + 0.45 * M.head) * Math.sin(lean * 0.6) + 0.012 * T)), neck = [trunk(0.2 * L, H - 0.45 * D), top.clone().add(V(0, 0, 0)), top.clone().lerp(end, 0.55), end], nw = end.clone().sub(top).normalize(), legs: Leg[] = [];
  // Arms.
  const A = 0.168 * T * M.arm, B = 0.15 * T * M.arm, C = 0.098 * T * Math.sqrt(M.arm), R = A + B, belly = (0.5 * W * Math.max(1, b.trunk.waist) + 0.035 * T * f), front = (z: number, y = 1): THREE.Vector3 => trunk(z, H - y * D);
  for (const s of [1, -1] as const) {
    const S = trunk(S0.z, S0.y, s * (0.5 * W + 0.01 * T)), said = M.arms[s > 0 ? 'left' : 'right'], by = (dir: THREE.Vector3, bend: number): THREE.Vector3 => S.clone().addScaledVector(dir.normalize(), R * Math.cos(THREE.MathUtils.degToRad(bend) / 2)), held = grasp !== null && (M.one === null || M.one === (s > 0 ? 'left' : 'right')); let wrist: THREE.Vector3, pole = V(s * 0.5, -0.4, -1), hand: Hand = { way: V(0, -1, 0.12), palm: V(-s, 0, 0.1), open: 0.25, fist: false }; const swing = st === 'walk' ? -s * 0.34 : st === 'run' ? -s * 0.6 : 0.07;
    const h = M.head, word = held ? (M.one ? 'offer' : 'hold') : said.word, bend = said.bend; switch (word) {
      case 'hold': wrist = front(0.08 * L, 1.02).add(V(s * (grasp! + 0.018 * T), 0, Math.max(0.05 * T, grasp! * 0.9 + 0.02 * T))); pole = V(s, -0.9, -0.2); hand = { way: V(-s * 0.35, 0.1, 1), palm: V(-s, 0, 0), open: 0.5, fist: false }; break;
      case 'offer': wrist = by(V(s * 0.02, -0.3, 1), 84); pole = V(s * 0.3, -1, -0.2); hand = { way: V(-s * 0.3, 0.55, 0.75), palm: V(-s * 0.8, 0.3, -0.1), open: 0.15, fist: true }; break;
      case 'forward': wrist = by(V(-s * 0.06, -0.06, 1), bend ?? 24); pole = V(s * 0.3, -1, 0); hand = { way: V(0, 0.05, 1), palm: V(-s * 0.5, -0.85, 0), open: 0.4, fist: false }; break;
      case 'up': wrist = by(V(s * 0.32, 0.94, 0.14), bend ?? 26); pole = V(s, -0.2, -0.3); hand = { way: V(s * 0.12, 1, 0.06), palm: V(0, 0, 1), open: 0.9, fist: false }; break;
      case 'wave': wrist = S.clone().add(V(s * 0.5 * R, 0.44 * R, 0.24 * R)); pole = V(s * 0.75, -1, 0); hand = { way: V(s * 0.24, 1, 0.08), palm: V(0, 0, 1), open: 1, fist: false }; break;
      case 'out': wrist = by(V(s, 0.02, 0.12), bend ?? 12); pole = V(0, -0.6, -0.8); hand = { way: V(1 * s, 0.05, 0.1), palm: V(0, -0.4, 1), open: 0.7, fist: false }; break;
      case 'across': wrist = by(V(-s * 0.55, -0.4, 0.75), bend ?? 90); pole = V(s, -0.6, 0.1); hand = { way: V(-s, 0.1, 0.25), palm: V(0, -0.2, -1), open: 0.2, fist: false }; break;
      case 'fold': wrist = front(0.17 * L + (s > 0 ? 0.03 : -0.012) * T, 1).add(V(-s * 0.02 * T, 0, 0.05 * T)); pole = V(s, -0.6, 0.35); hand = { way: V(-s, 0.06, 0.02), palm: V(0, 0, -1), open: 0.1, fist: false }; break;
      case 'hip': wrist = trunk(-0.18 * L, H - 0.5 * D, s * (belly - 0.012 * T)); pole = V(s, 0.1, -0.55); hand = { way: V(-s * 0.35, -0.45, 0.8), palm: V(-s, 0, 0), open: 0.1, fist: true }; break;
      case 'chest': wrist = front(0.24 * L, 1).add(V(s * 0.055 * T, 0, 0.022 * T)); pole = V(s, -0.7, 0); hand = { way: V(-s, 0.2, 0.05), palm: V(0, 0, -1), open: 0.3, fist: false }; break;
      case 'belly': wrist = front(-0.04 * L, 1.05).add(V(s * 0.07 * T, 0, 0.026 * T)); pole = V(s, -0.1, -0.5); hand = { way: V(-s, -0.1, 0.12), palm: V(0, 0, -1), open: 0.3, fist: false }; break;
      case 'together': wrist = front(0.16 * L, 1).add(V(s * 0.022 * T, 0, 0.075 * T)); pole = V(s, -0.8, 0); hand = { way: V(-s * 0.12, 0.9, 0.35), palm: V(-s, 0, 0), open: 0, fist: false }; break;
      case 'chin': case 'mouth': wrist = end.clone().add(V(s * 0.055 * T, -0.62 * h - 0.02 * T, 0.5 * h + 0.03 * T)); pole = V(s * 0.5, -1, 0.1); hand = { way: V(-s * 0.3, 1, -0.1), palm: V(-s * 0.4, 0, -1), open: 0.15, fist: word === 'chin' }; break;
      case 'eyes': wrist = end.clone().add(V(s * 0.3 * h, -0.36 * h, 0.95 * h)); pole = V(s, -0.9, 0.1); hand = { way: V(-s * 0.15, 1, -0.2), palm: V(0, 0, -1), open: 0.3, fist: false }; break;
      case 'ears': case 'head': wrist = end.clone().add(V(s * 0.72 * h, word === 'ears' ? 0 : 0.32 * h, 0.04 * h)); pole = V(s, 0.3, 0.1); hand = { way: V(-s * 0.4, 1, 0), palm: V(-s, 0, 0), open: 0.3, fist: false }; break;
      case 'behind': wrist = trunk(-0.2 * L, H + 0.02 * T, s * 0.055 * T); pole = V(s, 0, -0.5); hand = { way: V(-s, -0.5, 0), palm: V(0, 0, -1), open: 0.1, fist: false }; break;
      case 'menace': wrist = S.clone().add(V(s * 0.3 * R, 0.1 * R, 0.62 * R)); pole = V(s, -0.8, -0.3); hand = { way: V(-s * 0.1, 0.86, 0.5), palm: V(-s * 0.1, -0.4, 0.9), open: 1, fist: false }; break;
      case 'ready': wrist = by(V(s * 0.2, -0.72, 0.62), 62); pole = V(s, -0.1, -0.9); hand = { way: V(-s * 0.1, -0.5, 0.86), palm: V(-s * 0.7, -0.3, 0), open: 0.55, fist: false }; break;
      case 'knee': wrist = sits ? V(s * wide * 1.25, 0, 0) : by(V(s * 0.1, -1, 0.3), 24); pole = V(s, 0, -0.6); hand = { way: V(-s * 0.1, -0.35, 1), palm: V(0, -1, 0), open: 0.35, fist: false }; break;
      case 'to': { const to = M.place ? M.place(V(...said.to!)) : V(...said.to!), d = to.clone().sub(S), far = d.length(); d.normalize(); wrist = S.clone().addScaledVector(d, Math.min(0.985 * R, Math.max(0.2 * R, far - 0.85 * C))); pole = V(s * 0.6, -1, -0.2); hand = { way: d.clone(), palm: V(-s * 0.5, -0.8, 0.1).addScaledVector(d, 0), open: 0.3, fist: false }; break; }
      default: wrist = V(0, 0, 0).copy(S).add(V(s * Math.max(0.022 * T, belly - Math.abs(S.x) + 0.012 * T), -0.955 * R * Math.cos(swing), R * Math.sin(swing) + 0.03 * T)); if (st === 'run') { wrist = by(V(s * 0.12, -0.4, 0.8 * Math.sign(swing) + 0.15), 88); } pole = V(s * 0.45, 0, -1);
    }
    const legKnee = V(s * wide * 1.25, sits ? hipY + (M.drop > 0 ? 0.045 * T : 0.32 * M.leg) : 0, 0); if (word === 'knee' && sits) wrist = legKnee.add(V(0, 0.03 * T, M.drop > 0 ? 0.36 * M.leg : 0.18 * M.leg));
    // No arm goes through the trunk: a wrist that would be inside is brought out before it or beside it.
    if (/fist/.test(said.hand ?? '')) hand.fist = true; else if (/flat|open|spread/.test(said.hand ?? '')) { hand.open = /spread|open/.test(said.hand!) ? 1 : 0.1; hand.fist = false; } hand.way.normalize(); hand.palm.addScaledVector(hand.way, -hand.palm.dot(hand.way)).normalize(); const bendAt = joint(S, wrist, A, B, pole), tip = wrist.clone().addScaledVector(hand.way, C); legs.push({ side: s, fore: true, k: 0.8, free: true, dz: 0, root: S, bend: bendAt, ankle: wrist, ball: wrist.clone().addScaledVector(hand.way, 0.5 * C), foot: tip, hand });
  }
  // How high its ankle is with the ball or the heel of that foot on the ground.
  const rise = (heel: number): number => ha * Math.cos(heel) + (heel > 0 ? 0.62 * 0.115 * T * Math.sqrt(f) : 0.03 * T) * Math.sin(Math.abs(heel));
  // Legs. Up on its toes the heel is a joint of its own, off the ground behind.
  for (const s of [1, -1] as const) {
    const P = trunk(P0.z, P0.y, s * 0.92 * wide), lead = s > 0; let an: THREE.Vector3, pole = V(s * 0.16, 0, 1), heel = 0, yaw = s * THREE.MathUtils.degToRad(st === 'walk' || st === 'run' ? 4 : 11); switch (st) {
      case 'walk': heel = lead ? -0.2 : 0.74; an = V(s * wide * 0.8, rise(heel), (lead ? 0.15 : -0.17) * T); break;
      case 'run': an = lead ? V(s * wide * 0.7, 0.5 * M.leg, 0.13 * T) : V(s * wide * 0.7, 0.2 * M.leg, -0.3 * T); heel = lead ? 0.35 : 1.3; break;
      case 'crouch': an = V(s * (wide + 0.055 * T), ha, (lead ? 0.045 : -0.035) * T); pole = V(s * 0.75, 0.1, 1); yaw = s * 0.42; break;
      case 'sit': if (M.drop > 0) { an = V(s * wide * 1.1, Math.max(ha - M.drop, hipY - 0.98 * shin), 0.94 * thigh); pole = V(s * 0.1, 0.5, 1); } else { an = V(s * wide * 1.35, ha, 0.98 * M.leg * 0.72); pole = V(s * 0.4, 1, 0.2); } break;
      case 'kneel': if (!lead) { heel = 1.35; pole = V(0, -1, 0.7); } an = lead ? V(s * wide, ha, 0.82 * thigh) : V(s * wide * 0.9, rise(heel), -0.86 * shin); break;
      case 'leap': an = lead ? V(s * wide, 0.36 * M.leg, 0.1 * T) : V(s * wide, 0.22 * M.leg, -0.2 * T); heel = lead ? 0.5 : 1.1; break;
      default: an = V(s * wide * 1.02, ha, (lead ? 0.026 : -0.02) * T);
    }
    if (!M.sole) {
      // A hoof or a paw under the weight, the hock behind and above it.
      const ball = V(an.x, an.y - ha + 0.03 * T, an.z + 0.035 * T), hock = V(an.x, an.y - ha + 0.255 * M.leg, an.z - 0.075 * T - 0.05 * M.leg * Math.max(0, heel)), a = 0.43 * M.leg, c = 0.41 * M.leg; legs.push({ side: s, fore: false, k: 1, free: false, dz: 0, root: P, bend: joint(P, hock, a, c, V(s * 0.12, 0, 1)), ankle: hock, ball, foot: V(ball.x, an.y - ha, ball.z + 0.006 * T), tip: heel > 0.3 ? THREE.MathUtils.radToDeg(heel) * 0.6 : 0 }); continue;
    }
    const w = V(Math.sin(yaw), 0, Math.cos(yaw)), len = 0.115 * T * Math.sqrt(f); legs.push({ side: s, fore: false, k: 1, free: false, dz: 0, root: P, bend: joint(P, an, thigh, shin, pole), ankle: an, ball: an.clone().addScaledVector(w, 0.62 * len).setY(an.y - ha + 0.02 * T), foot: an.clone().addScaledVector(w, len).setY(an.y - ha), stands: { yaw, heel } });
  }
  void bow; return { build: b, pose: 'stand', haunch: false, legs, hip, pitch: Math.PI / 2 - lean, trunk, bent: () => ({ pitch: 0, yaw: 0 }), ahead, up, level: 0, neck, neckEnd: end, neckWay: nw, neckOver: V(0, nw.z, -nw.y).normalize(), neckSide: V(1, 0, 0) };
}

/** The frame of a foot on its whole sole: its places turned about the ball where the heel is up, about the heel where the toes are. */
function footFrame(l: Leg, T: number, f: number): (x: number, y: number, z: number) => THREE.Vector3 {
  const { yaw, heel } = l.stands!, ha = 0.043 * T, len = 0.115 * T * Math.sqrt(f), pin = heel > 0 ? 0.62 * len : -0.03 * T, c = Math.cos(heel), s = Math.sin(heel), o = V(0, ha * c + pin * s, ha * s - pin * c); /* the ankle stays where the leg has it */ return (x, y, z) => V(x, y * c - (z - pin) * s, y * s + (z - pin) * c).sub(o).applyAxisAngle(V(0, 1, 0), yaw).add(l.ankle);
}
/** The flesh on those bones. `paw` builds the foot of one that goes on its toes. */
export function uprightFlesh(b: Bones, H: number, D: number, W: number, end: number, paw: (l: Leg, t: number) => Mass[], given: { belly?: number; hump?: number }): Mass[] {
  const M = b.build.man!, T = M.tall, f = M.stout, L = b.build.trunk.length * H, wst = b.build.trunk.waist, fa = f ** 0.75, ft = f ** 0.75, up = v3(b.up), at = (z: number, y: number, x = 0) => v3(b.trunk(z, H - y * D, x)), turn: V3 = [-THREE.MathUtils.radToDeg(b.pitch), 0, 0], fat = clamp((given.belly ?? 0) + smooth(1.25, 1.9, f) * 0.6, 0, 1.5), wide = Math.abs(b.legs[2].root.x), list: Mass[] = [];
  list.push({ path: [at(-0.43 * L, 0.5), at(-0.29 * L, 0.47), at(-0.03 * L, 0.52), at(0.2 * L, 0.5), at(0.37 * L, 0.5), at(0.47 * L, 0.46)], r: [[0.3 * W + 0.02 * T, 0.33 * D], [Math.max(0.44 * W, wide + 0.036 * T * ft), 0.48 * D], [0.465 * W * wst, 0.46 * D * Math.sqrt(wst)], [0.5 * W, 0.51 * D], [0.47 * W, 0.42 * D], [0.22 * W, 0.27 * D]], up, blend: 0.1 * D });
  if (fat > 0.02) list.push({ at: at(-0.07 * L, 0.68 + 0.12 * fat), size: [0.44 * W * (1 + 0.12 * fat), 0.36 * D * (1 + 0.5 * fat), 0.27 * L], turn, blend: 0.16 * D }); if (given.hump) list.push({ at: at(0.33 * L, 0.02), size: [0.34 * W, 0.4 * D * given.hump + 0.1 * D, 0.2 * L], turn, blend: 0.16 * D });
  for (const s of [1, -1]) list.push({ at: at(0.235 * L, 0.9, s * 0.235 * W), size: [0.235 * W, 0.12 * D, 0.13 * L], turn, blend: 0.09 * D }, { at: at(-0.37 * L, 0.16, s * 0.6 * wide + s * 0.01 * T), size: [0.05 * T * ft, 0.2 * D, 0.15 * L], turn, blend: 0.1 * D }, { path: [v3(b.neck[2]), at(0.44 * L, 0.42, s * 0.24 * W), v3(b.legs[s > 0 ? 0 : 1].root)], r: [0.032 * T * Math.sqrt(f), 0.027 * T * fa, 0.026 * T * fa], blend: 0.05 * T });
  const nr = (b.build.neck.thick * H) / 2, [n0, n1, n2, n3] = b.neck; list.push({ path: [v3(n0), v3(n1), v3(n2), v3(n3)], r: [[0.26 * W, 0.3 * D], [Math.max(nr * 1.15, 0.2 * W), Math.max(nr * 1.1, 0.24 * D)], [(nr + end) * 0.5, (nr + end) * 0.5], [end * 0.86, end]], up: v3(b.neckOver), blend: 0.09 * D });
  for (const l of b.legs) {
    const { root: R, bend: E, ankle: A } = l, mix = (p: THREE.Vector3, q: THREE.Vector3, t: number) => v3(p.clone().lerp(q, t)); if (l.fore) {
      list.push({ at: v3(R.clone().add(V(l.side * 0.006 * T, -0.012 * T, 0))), size: [0.039 * T * fa, 0.05 * T * fa, 0.042 * T * fa], blend: 0.035 * T }, { path: [v3(R), mix(R, E, 0.42), v3(E)], r: [0.036 * T * fa, 0.035 * T * fa, 0.026 * T * fa], blend: 0.03 * T }, { path: [v3(E), mix(E, A, 0.3), v3(A)], r: [0.027 * T * fa, 0.031 * T * fa, 0.019 * T * fa], blend: 0.016 * T }, ...handMasses(l, T, f)); continue;
    }
    list.push({ path: [v3(R), mix(R, E, 0.4), v3(E)], r: [0.066 * T * ft, 0.056 * T * ft, 0.038 * T * ft], blend: 0.045 * T }, { path: [v3(E), mix(E, A, 0.3), mix(E, A, 0.75), v3(A)], r: [0.037 * T * ft, 0.044 * T * ft, 0.029 * T * ft, 0.024 * T * ft], blend: 0.018 * T });
    if (!l.stands) { list.push({ path: [v3(A), mix(A, l.ball, 0.5), v3(l.ball)], r: [0.026 * T * ft, 0.022 * T * ft, 0.026 * T * ft], blend: 0.014 * T }, ...paw(l, (b.build.legs.thick * H) / 2)); continue; }
    const p = footFrame(l, T, f), g = Math.sqrt(f), len = 0.115 * T * g, P = (x: number, y: number, z: number) => v3(p(x, y, z)), tr = 0.0125 * T * g; list.push({ path: [P(0, 0.027 * T, -0.022 * T * g), P(0, 0.03 * T, 0.25 * len), P(l.side * 0.004 * T, 0.0205 * T, 0.7 * len)], r: [[0.026 * T * g, 0.0262 * T], [0.026 * T * g, 0.029 * T], [0.036 * T * g, 0.0198 * T]], blend: 0.014 * T }, { path: [v3(A), P(0, 0.036 * T, 0.3 * len)], r: [0.025 * T * ft, 0.024 * T * g], blend: 0.016 * T });
    for (const [x, k] of [[-0.028, 1.14], [-0.009, 1.08], [0.009, 1], [0.0265, 0.86]]) list.push({ path: [P(-l.side * -x * T * g, 0.017 * T, 0.72 * len), P(-l.side * -x * 1.08 * T * g, 0.0135 * T, len * k)], r: [tr * (x < -0.02 ? 1.2 : 1), tr * (x < -0.02 ? 1.1 : 0.88)], blend: 0.005 * T });
  }
  return list;
}
/** Where each finger goes from the knuckles, the thumb first. */
function fingersOf(l: Leg, T: number, f: number): { path: THREE.Vector3[]; r: number }[] {
  const { way, palm, open, fist } = l.hand!, C = l.ankle.distanceTo(l.foot), a = new THREE.Vector3().crossVectors(palm, way).normalize(), thumb = a.clone().multiplyScalar(a.clone().dot(V(0, 0, 1)) + 0.2 * -l.side * a.x + 0.3 * a.y >= 0 ? 1 : -1), h = Math.sqrt(f), r = 0.0098 * T * h, K = l.ankle.clone().addScaledVector(way, 0.46 * C), out: { path: THREE.Vector3[]; r: number }[] = [], curl = fist ? 1 : 0.32 * (1 - open);
  { const p = l.ankle.clone().addScaledVector(way, 0.16 * C).addScaledVector(thumb, 0.016 * T * h), q = p.clone().addScaledVector(thumb, (0.012 + 0.014 * open) * T * h).addScaledVector(way, 0.24 * C), e = fist ? K.clone().addScaledVector(thumb, 0.006 * T * h).addScaledVector(palm, 0.03 * T * h) : q.clone().addScaledVector(thumb, 0.012 * open * T * h).addScaledVector(way, 0.2 * C).addScaledVector(palm, 0.006 * T); out.push({ path: [p, q, e], r: r * 1.12 }); }
  for (let i = 0; i < 4; i++) { const x = (1.5 - i) * 0.0178 * T * h, len = [0.54, 0.6, 0.56, 0.44][i] * C, fan = (1.5 - i) * 0.13 * open, d = way.clone().addScaledVector(thumb, fan).normalize(), p = K.clone().addScaledVector(thumb, x), q = p.clone().addScaledVector(d, 0.5 * len * (1 - 0.5 * (fist ? 1 : 0))).addScaledVector(palm, 0.42 * curl * len), e = fist ? q.clone().addScaledVector(palm, 0.3 * len).addScaledVector(way, -0.42 * len) : q.clone().addScaledVector(d, 0.5 * len).addScaledVector(palm, 0.75 * curl * len); out.push({ path: [p, q, e], r: r * (i === 3 ? 0.88 : 1) }); } return out;
}
export function handMasses(l: Leg, T: number, f: number): Mass[] {
  const { way, palm } = l.hand!, h = Math.sqrt(f), C = l.ankle.distanceTo(l.foot), K = l.ankle.clone().addScaledVector(way, 0.46 * C); return [{ path: [v3(l.ankle.clone().addScaledVector(way, -0.05 * C)), v3(l.ankle.clone().addScaledVector(way, 0.2 * C)), v3(K)], r: [[0.019 * T * h, 0.015 * T * h], [0.029 * T * h, 0.0155 * T * h], [0.034 * T * h, 0.0125 * T * h]], up: v3(palm), blend: 0.012 * T }, ...fingersOf(l, T, f).map((q): Mass => ({ path: q.path.map(v3), r: [q.r * 1.05, q.r, q.r * 0.86], blend: 0.0045 * T }))];
}
/** Claws or nails on its fingers and, where it goes on its soles, on its toes. */
export function uprightNails(b: Bones, claws: string | number, nails: boolean): { path: V3[]; r: number[]; color: number }[] {
  const M = b.build.man!, T = M.tall, f = M.stout, color = new THREE.Color(claws as string).getHex(), k = M.claws ? 1 : 0.4, out: { path: V3[]; r: number[]; color: number }[] = []; if (!nails && !M.claws) return out;
  for (const l of b.legs) { if (l.hand) for (const q of fingersOf(l, T, f)) { const e = q.path[2], d = e.clone().sub(q.path[1]).normalize(), p = l.hand.palm; out.push({ path: [v3(e.clone().addScaledVector(d, 0.1 * q.r)), v3(e.clone().addScaledVector(d, (0.75 + 0.9 * k) * q.r).addScaledVector(p, 0.1 * k * q.r)), v3(e.clone().addScaledVector(d, (0.9 + 2.3 * k) * q.r).addScaledVector(p, 0.8 * k * q.r))], r: [0.72 * q.r, 0.52 * q.r, 0.07 * q.r], color }); }
    if (l.stands) { const p = footFrame(l, T, f), g = Math.sqrt(f), len = 0.115 * T * g, r = 0.0125 * T * g; for (const [x, n] of [[-0.028, 1.14], [-0.009, 1.08], [0.009, 1], [0.0265, 0.86]]) { const X = l.side * x * 1.08 * T * g, z = len * n; out.push({ path: [v3(p(X, 0.019 * T, z + 0.45 * r)), v3(p(X, 0.0175 * T, z + (0.8 + 0.8 * k) * r)), v3(p(X, 0.0115 * T - 0.004 * T * k, z + (1 + 1.7 * k) * r))], r: [0.62 * r, 0.44 * r, 0.06 * r], color }); } } }
  return out;
}
