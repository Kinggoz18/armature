// What has wheels, a hull or wings, on its way, and what turns on a machine. A program says "drive along these points" or "the disc turns
// 33 times a minute"; how far a wheel has rolled, how the front ones steer into a bend, how an aircraft leans into it, how a boat lies over
// and comes back are worked out here. Everything is a function of the time alone, so any moment can be looked at by itself, and what goes
// round for ever comes back to where it began: a wheel has made whole turns by then.
import * as THREE from 'three';
import { mended } from './mend.ts';
import { crankAt, type Crank } from './things/moving.ts';
import { askedWay, kindOf, newAt, TAU, wayOf, wrap, type MoveSpec, type Way } from './wings/going.ts';

const rad = THREE.MathUtils.degToRad, clamp = THREE.MathUtils.clamp, Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
/** What is known of the thing that is to go: its measures, where it stands and which way it looks, what on it turns. */
export interface Craft { long: number; wide: number; tall: number; /** Where it was put, as a frame at its foot looking along its own z. */ rest: THREE.Matrix4; moves: Record<string, THREE.Group>; /** What it was called, for how fast such a one goes. */ word: string; rails?: boolean; /** How high the waves are, 0 to 1. */ waves?: number; /** Whether somebody sits on it whose feet are on the pedals. */ ridden?: () => boolean }
export interface Goes { kind: string; seconds: number; loop: boolean; way: Way | null; /** Where it bears on the ground, ahead of its middle and behind it; null for what floats or flies. */ feet: [number, number] | null; /** How far its wheels stand from its middle to either side; 0 with one behind the other. */ half?: number; /** Where the whole is, but for how high the ground is there. */ root(t: number, p: THREE.Vector3, q: THREE.Quaternion): void; /** Turns what turns on it. */ parts(t: number): void }
type Spec = string | true | (MoveSpec & { bank?: number });

/** The way it is to go: the one asked for, or straight on from where it stands for as long as somebody looks. */
function onward(o: MoveSpec, c: Craft, speed: number, even: number): Way {
  const at = new THREE.Vector3().setFromMatrixPosition(c.rest), ahead = new THREE.Vector3(0, 0, 1).transformDirection(c.rest), facing = Math.atan2(ahead.x, ahead.z), way = askedWay(o, at, facing, at.y, c.long, even); if (way) return way;
  const far = speed * clamp(typeof o.seconds === 'number' ? o.seconds : 7, 2, 30); return wayOf([at, at.clone().add(new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing)).multiplyScalar(far))], false, even);
}
const share = (w: Way, t: number, seconds: number): number => (w.closed ? wrap(t / seconds) : clamp(t / seconds, 0, 1));
/** So many whole turns in a round that is gone for ever, the nearest number to what it would be; otherwise as many as it is. */
const turnsIn = (turns: number, closed: boolean): number => (closed ? Math.round(turns) : turns);

export function vehicleGoes(where: string, spec: Spec, c: Craft): Goes {
  const o: MoveSpec = spec === true ? {} : typeof spec === 'string' ? { kind: spec } : spec; kindOf(where, { ...o, kind: o.kind ?? 'drive' }, ['drive'], Object.fromEntries(['go', 'goes', 'roll', 'ride', 'run', 'race', 'travel', 'move', 'pass', 'driving', 'cycle', 'forward', 'cruise', 'turn'].map(k => [k, 'drive' as const])), 'drive');
  const slow = /tractor|digger|excavator|bulldozer|roller|cart|carriage|milk float|pram|trolley|barrow|steam/.test(c.word), pedalled = /bicycle|\bbike|tricycle|cycle|scooter|unicycle/.test(c.word) && !/motor/.test(c.word), speed = typeof o.speed === 'number' && o.speed > 0 ? Math.min(60, o.speed) : slow ? 3.2 : pedalled ? 4.5 : c.rails ? 11 : 10;
  const way = onward(o, c, speed, Math.max(1.2, 0.8 * c.long)), seconds = way.length / speed, here = newAt(), inv = c.rest.clone().invert(), foot = new THREE.Vector3().setFromMatrixPosition(c.rest).y;
  // The wheels: how thick each is and where along the thing it stands; those of the first axle steer, unless they run on rails or sit in a fork.
  const wheels = Object.entries(c.moves).filter(([k]) => /^wheel/.test(k)).map(([k, g]) => { const w = g.getWorldPosition(new THREE.Vector3()), p = w.clone().applyMatrix4(inv); return { g, x: Math.abs(p.x), z: p.z, r: Math.max(0.02, w.y - foot), pair: /-(left|right)$/.test(k), rest: g.quaternion.clone() }; }), zs = wheels.map(w => w.z), front = Math.max(...zs), back = Math.min(...zs), base = wheels.length ? front - back : 0, cranks = c.moves.cranks, cranked = cranks?.quaternion.clone(), S = new THREE.Quaternion(), R = new THREE.Quaternion();
  const steers = (w: { z: number; pair: boolean }) => !c.rails && w.pair && base > 0.5 && w.z > front - 0.12 * base, feet: [number, number] = wheels.length > 1 && base > 0.2 ? [front, back] : [0.3 * c.long, -0.3 * c.long];
  // The rods of an engine go round on the pins of its wheels, and what slides in its cylinders goes to and fro with them.
  const turned = new THREE.Quaternion().setFromRotationMatrix(c.rest), V = new THREE.Vector3(), rods = Object.values(c.moves).filter(g => g.userData.armatureCrank).map(g => { const k = g.userData.armatureCrank as Crank; return { g, k, r: wheels.reduce((a, w) => (Math.abs(w.r - k.of) < Math.abs(a - k.of) ? w.r : a), Infinity), p: g.position.clone(), q: g.quaternion.clone() }; });
  return { kind: 'drive', seconds, loop: way.closed, way, feet, half: wheels.length ? Math.max(...wheels.map(w => w.x)) : 0, root(t, p, q) { way.at(share(way, t, seconds), here); p.copy(here.p); q.setFromAxisAngle(Y, here.yaw); },
    parts(t) {
      const u = share(way, t, seconds); way.at(u, here); const bend = Math.atan(base * here.turn);
      for (const w of wheels) { w.g.quaternion.copy(w.rest).multiply(R.setFromAxisAngle(X, TAU * turnsIn(way.length / (TAU * w.r), way.closed) * u)); if (steers(w)) w.g.quaternion.premultiply(S.setFromAxisAngle(Y, clamp(bend, -0.62, 0.62))); }
      for (const d of rods) { const at = crankAt(d.k, TAU * turnsIn(way.length / (TAU * (Number.isFinite(d.r) ? d.r : d.k.of)), way.closed) * u); d.g.position.copy(d.p).add(V.set(0, at.y, at.z).applyQuaternion(turned)); d.g.quaternion.copy(d.q).multiply(R.setFromAxisAngle(X, at.turn)); }
      // Pedals that turn under feet that rest on them would be worse than ones that stand still.
      if (cranks && cranked && !c.ridden?.()) cranks.quaternion.copy(cranked).multiply(R.setFromAxisAngle(X, TAU * turnsIn(way.length / (TAU * (wheels[0]?.r ?? 0.3)) / 2.6, way.closed) * u));
    } };
}

export function boatGoes(where: string, spec: Spec, c: Craft): Goes {
  const o: MoveSpec = spec === true ? {} : typeof spec === 'string' ? { kind: spec } : spec, going = Array.isArray(o.along) || typeof o.circle === 'number', kind = kindOf(where, { ...o, kind: o.kind ?? (going ? 'sail' : 'rock') }, ['rock', 'sail'], { ...Object.fromEntries(['idle', 'bob', 'sway', 'float', 'drift', 'anchor', 'moored', 'still', 'lie', 'swing'].map(k => [k, 'rock' as const])), ...Object.fromEntries(['go', 'goes', 'row', 'steam', 'motor', 'cruise', 'move', 'race', 'pass', 'travel', 'paddle', 'sailing', 'forward'].map(k => [k, 'sail' as const])) }, going ? 'sail' : 'rock');
  // A small boat is thrown about, a ship hardly stirs; how long it takes to lie over and come back goes with how wide it is.
  const swell = 0.35 + 1.5 * clamp(c.waves ?? 0.25, 0, 1), roll = clamp(2.6 * swell * Math.sqrt(2.2 / c.wide), 0.15, 9), pitch = clamp(1.5 * swell * Math.sqrt(6 / c.long), 0.08, 5), rise = 0.045 * swell * Math.min(1.4, Math.sqrt(9 / c.long)), speed = typeof o.speed === 'number' && o.speed > 0 ? Math.min(25, o.speed) : 0.34 * Math.sqrt(9.81 * c.long), path = kind === 'sail' ? onward({ ...o, seconds: o.seconds ?? 9 }, c, speed, 1.2 * c.long) : null, seconds = path ? path.length / speed : typeof o.seconds === 'number' && o.seconds > 2 ? Math.min(60, o.seconds) : 14, sway = Math.max(2, Math.round(seconds / clamp(1.5 + 0.75 * c.wide, 1.8, 11))), nod = Math.max(1, Math.round(seconds / clamp(1.3 + 0.28 * c.long, 1.6, 9))), closed = !path || path.closed, here = newAt(), rest = new THREE.Vector3(), turn = new THREE.Quaternion(), scale = new THREE.Vector3(), L = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'); c.rest.decompose(rest, turn, scale);
  const props = Object.entries(c.moves).filter(([k]) => /propeller|paddle-?wheel|screw/.test(k)).map(([k, g]) => ({ g, rest: g.quaternion.clone(), /* a wheel of boards goes round slowly, and forwards at its top */ by: /paddle/.test(k) ? 0.45 : 2.5 }));
  return { kind, seconds, loop: closed, way: path, feet: null, root(t, p, q) {
    const u = path ? share(path, t, seconds) : wrap(t / seconds), a = Math.sin(TAU * sway * u) * 0.78 + 0.22 * Math.sin(TAU * (sway + 1) * u + 1.1), b = Math.sin(TAU * nod * u + 0.6) * 0.75 + 0.25 * Math.sin(TAU * (nod + 1) * u + 2.2), h = Math.sin(TAU * nod * u - 0.5); let lean = 0;
    // As it was said when the time is 0: what it does then is taken off again.
    const a0 = 0.22 * Math.sin(1.1), b0 = Math.sin(0.6) * 0.75 + 0.25 * Math.sin(2.2), h0 = Math.sin(-0.5);
    if (path) { path.at(u, here); p.copy(here.p); q.setFromAxisAngle(Y, here.yaw); lean = clamp((speed * speed * here.turn) / 9.81, -0.2, 0.2) * 0.5; } else { p.copy(rest); q.copy(turn); }
    p.y += rise * (h - h0); q.multiply(L.setFromEuler(E.set(rad(pitch * (b - b0)) - (path ? rad(0.8) : 0), 0, rad(roll * (a - a0)) + lean)));
  }, parts(t) { for (const { g, rest: r, by } of props) g.quaternion.copy(r).multiply(L.setFromAxisAngle(new THREE.Vector3(0, 0, 1), TAU * Math.max(1, Math.round(by * seconds)) * (t / seconds))); } };
}

export function aircraftGoes(where: string, spec: Spec, c: Craft & { flying: boolean }): Goes {
  const o = (spec === true ? {} : typeof spec === 'string' ? { kind: spec } : spec) as MoveSpec & { bank?: number }, light = /balloon/.test(c.word), airship = /airship|zeppelin|blimp|dirigible/.test(c.word), hovers = /helicopter|drone|autogyro/.test(c.word), kind = kindOf(where, { ...o, kind: o.kind ?? (c.flying ? 'fly' : 'run') }, ['fly', 'hover', 'run'], { glide: 'fly', soar: 'fly', go: 'fly', drift: 'fly', float: 'fly', pass: 'fly', cruise: 'fly', loop: 'fly', circle: 'fly', flying: 'fly', idle: c.flying ? 'hover' : 'run', spin: 'run', start: 'run', taxi: 'run', hovering: 'hover' }, c.flying ? 'fly' : 'run');
  const speed = typeof o.speed === 'number' && o.speed > 0 ? Math.min(90, o.speed) : light ? 1.8 : airship ? 9 : hovers ? 14 : clamp(6.2 * Math.sqrt(c.long), 12, 60), way = kind === 'fly' ? onward(o, c, speed, 2.2 * c.long) : null, straight = way && !Array.isArray(o.along) && typeof o.circle !== 'number', seconds = way ? way.length / speed : typeof o.seconds === 'number' && o.seconds > 1 ? Math.min(60, o.seconds) : 10, here = newAt(), rest = new THREE.Vector3(), turn = new THREE.Quaternion(), scale = new THREE.Vector3(), L = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'); c.rest.decompose(rest, turn, scale);
  // How it was said to lie in the air, but for which way it looks: it keeps that while it flies straight on.
  const ahead = new THREE.Vector3(0, 0, 1).transformDirection(c.rest), lies = new THREE.Quaternion().setFromAxisAngle(Y, -Math.atan2(ahead.x, ahead.z)).multiply(turn), Z = new THREE.Vector3(0, 0, 1), spins = Object.entries(c.moves).filter(([k]) => /propeller|rotor|blades|fan/.test(k)).map(([k, g]) => ({ g, rest: g.quaternion.clone(), axis: /tail/.test(k) ? X : /rotor/.test(k) ? Y : Z, by: Math.max(1, Math.round((/rotor/.test(k) && !/tail/.test(k) ? 3.1 : 5.3) * seconds)) }));
  return { kind, seconds, loop: !way || way.closed, way, feet: null, root(t, p, q) {
    const u = way ? share(way, t, seconds) : wrap(t / seconds), sway = Math.sin(TAU * 2 * u), nod = Math.sin(TAU * 3 * u);
    if (!way) { p.copy(rest); q.copy(turn); if (kind === 'hover') { p.y += 0.012 * c.long * nod; q.multiply(L.setFromEuler(E.set(rad(0.7 * nod), 0, rad(1.1 * sway)))); } return; }
    way.at(u, here); p.copy(here.p); q.setFromAxisAngle(Y, here.yaw); if (straight) { q.multiply(lies); return; }
    // It leans into a bend as steeply as its speed asks for, and points where it climbs; a balloon hangs straight.
    if (!light) q.multiply(L.setFromEuler(E.set(-here.climb * (hovers ? 0.3 : 0.9) + (hovers ? 0.09 : 0), 0, -clamp(Math.atan((speed * speed * here.turn) / 9.81) * (airship ? 0.25 : 1), -0.96, 0.96))));
  }, parts(t) { for (const s of spins) s.g.quaternion.copy(s.rest).multiply(L.setFromAxisAngle(s.axis, TAU * s.by * (t / seconds))); } };
}

/** About what something round and flat turns, where nobody says: straight through it, the way it is thinnest. Towards the viewer for anything else. */
function thinnest(g: THREE.Group, rest: THREE.Matrix4): THREE.Vector3 {
  const box = new THREE.Box3(), one = new THREE.Box3(), M = new THREE.Matrix4(), inv = rest.clone().invert(); g.updateWorldMatrix(true, true); g.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(one.copy(m.geometry.boundingBox!).applyMatrix4(M.multiplyMatrices(inv, m.matrixWorld))); });
  if (box.isEmpty()) return new THREE.Vector3(0, 0, 1); const s = box.getSize(new THREE.Vector3()).toArray(), i = s.indexOf(Math.min(...s)), [a, b] = s.filter((_, k) => k !== i); return s[i] < 0.6 * Math.min(a, b) && Math.min(a, b) > 0.8 * Math.max(a, b) ? new THREE.Vector3(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0) : new THREE.Vector3(0, 0, 1);
}
/** What a part of a machine does: turns round so many times a minute; or to and fro, turned by so many degrees or shifted by so many metres, and back in so many seconds. */
export type Turning = number | { rpm?: number; swing?: number; open?: number; by?: [number, number, number]; every?: number };
/** Sets going the parts that are named. `axes`: about what each turns, in the thing's own frame; towards the viewer where nobody says. */
export function partsGo(where: string, asked: Record<string, unknown>, moves: Record<string, THREE.Group>, axes: ReadonlyMap<string, THREE.Vector3> | undefined, rest: THREE.Matrix4): { seconds: number; objects: THREE.Object3D[]; at(t: number): void } | null {
  // The hands of a clock go together: the long one as it is said, the short one a twelfth of it, the thin one sixty times as fast.
  { const v = asked.hands ?? asked.hand, long = Object.keys(moves).find(k => /minute/.test(k)); if (typeof v === 'number' && long) { const { hands: _a, hand: _b, ...rest0 } = asked; void _a; void _b; asked = { ...Object.fromEntries(Object.keys(moves).filter(k => /hour|minute|second/.test(k)).map(k => [k, /hour/.test(k) ? v / 12 : /minute/.test(k) ? v : Math.min(60, v * 60)])), ...rest0 }; } }
  const list: { g: THREE.Group; q: THREE.Quaternion; p: THREE.Vector3; axis: THREE.Vector3; o: { rpm?: number; swing?: number; open?: number; by?: THREE.Vector3; every: number } }[] = [], turn = new THREE.Quaternion().setFromRotationMatrix(rest), names = Object.keys(moves);
  for (const [name, a] of Object.entries(asked)) {
    // A name without its number means all that are so numbered: "wheel" is every wheel.
    const same = names.filter(n => n === name), numbered = same.length ? same : names.filter(n => n.replace(/[-_ ]?\d+$/, '') === name), keys = numbered.length ? numbered : names.filter(n => n.includes(name) || name.includes(n)).slice(0, 1); if (!keys.length) { mended(`${where} move: no part "${name.slice(0, 30)}" of it turns by itself (${names.length ? `there are ${names.slice(0, 12).join(', ')}` : 'none does'})`); continue; }
    const s = (typeof a === 'number' ? { rpm: a } : a === true ? { rpm: 20 } : a && typeof a === 'object' ? a : {}) as { rpm?: number; turns?: number; swing?: number; open?: number; by?: unknown; every?: number }, n = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined), by = Array.isArray(s.by) && s.by.length === 3 && s.by.every(v => Number.isFinite(v)) ? new THREE.Vector3(...(s.by as [number, number, number])).applyQuaternion(turn) : undefined;
    const o = { rpm: n(s.rpm) ?? n(s.turns), swing: n(s.swing), open: n(s.open), by, every: clamp(n(s.every) ?? 2, 0.2, 60) }; if (o.rpm === undefined && o.swing === undefined && o.open === undefined && !by) { mended(`${where} move ${name.slice(0, 30)}: say how: a number is turns a minute; { swing: degrees, every: seconds }, { open: degrees, every } or { by: [x, y, z], every } go to and fro`); continue; }
    // In the frame of what the part hangs in: how it lies there, and about what it turns.
    for (const key of keys) { const g = moves[key]; list.push({ g, q: g.quaternion.clone(), p: g.position.clone(), axis: (axes?.get(key) ?? thinnest(g, rest)).clone().applyQuaternion(turn).normalize(), o }); }
  }
  if (!list.length) return null;
  // One round in which every part comes back to where it began: whole turns, whole swings.
  const longest = Math.max(...list.map(({ o }) => (o.rpm !== undefined ? 60 / Math.max(0.05, Math.abs(o.rpm)) : o.every))), seconds = clamp(Math.ceil(12 / longest) * longest, 4, 600), Q = new THREE.Quaternion();
  return { seconds, objects: list.map(l => l.g), at(t) { const u = t / seconds; for (const l of list) { const times = Math.max(1, Math.round(seconds / l.o.every)), to = (1 - Math.cos(TAU * times * u)) / 2; let a = 0; if (l.o.rpm !== undefined) a = -TAU * (Math.round((l.o.rpm * seconds) / 60) || Math.sign(l.o.rpm)) * u; else if (l.o.swing !== undefined) a = rad(l.o.swing) * Math.sin(TAU * times * u); else if (l.o.open !== undefined) a = rad(l.o.open) * to; l.g.quaternion.copy(l.q).premultiply(Q.setFromAxisAngle(l.axis, a)); if (l.o.by) l.g.position.copy(l.p).addScaledVector(l.o.by, to); } } };
}
