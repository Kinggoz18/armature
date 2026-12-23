// What moves in a place by itself: sails and wheels that turn, doors, gates and shutters that swing, a bridge that is let down, cloth in the
// wind, fire, smoke, the hands of a clock. Each is a function of the time alone, and is where it was made when the time is nought: the still picture
// is one moment of the film. All of it comes round in twelve seconds, or in a whole part of that, so that the film has no seam.
import * as THREE from 'three';
import type { Go, V3 } from './bench.ts';

export const ROUND = 12;
const TAU = 2 * Math.PI, wave = (t: number, times: number, phase = 0): number => Math.sin((TAU * times * t) / ROUND + phase) - Math.sin(phase), smooth = (x: number): number => { const q = Math.max(0, Math.min(1, x)); return q * q * (3 - 2 * q); };
/** Whether something is to move, and how fast: true, or 2 for twice as fast; 0 when it is to stand still. */
export const pace = (x: unknown): number => (x === undefined || x === null || x === false || x === 'none' || x === 0 ? 0 : typeof x === 'number' && Number.isFinite(x) ? Math.max(0.1, Math.min(8, Math.abs(x))) : /slow|gentl|soft|calm/i.test(String(x)) ? 0.5 : /fast|quick|storm|wild|hard/i.test(String(x)) ? 2 : 1);

/** The hands of a clock: on and on, one turn in so many seconds, the way hands go. */
export const hand = (seconds: number): Go => ({ about: [0, 0, 1], turn: t => (-360 * t) / seconds, seconds: ROUND, on: true });
/** Round and round about a line, so many whole turns in a round. */
export const spin = (about: V3, turns: number, seconds = ROUND): Go => ({ about, turn: t => (360 * turns * t) / seconds, seconds });
/** From where it is to where it can go and back, with a rest at each end: a door from ajar to shut, a bridge from down to up. */
export const there = (t: number, speed = 1): number => { const u = (t % ROUND + ROUND) % ROUND, take = Math.min(4, 3 / speed); return smooth((u - 1) / take) - smooth((u - 6.6) / take); };
export const swing = (about: V3, by: number, speed = 1): Go => ({ about, turn: t => by * there(t, speed), seconds: ROUND });
/** To and fro about a line, as the wind has it. */
export const nod = (about: V3, by: number, phase = 0): Go => ({ about, turn: t => by * (0.6 * wave(t, 2, phase) + 0.3 * wave(t, 5, phase * 2)), seconds: ROUND });
/** Cloth hung by its upper edge at the height `top`, `long` from there to its hem: what is lower goes further, one fold after the other. `out` is the way the wind takes it. */
export const hangs = (top: number | ((p: THREE.Vector3) => number), long: number, out: V3, much: number, phase = 0): Go => { const o = new THREE.Vector3(...out); return { shift: (p, t, to) => { const s = Math.max(0, Math.min(1.2, ((typeof top === 'number' ? top : top(p)) - p.y) / Math.max(0.05, long))), a = p.x * 2.1 + p.z * 1.7 + phase, k = much * s ** 1.5 * (0.62 * wave(t, 3, a * 0.6 + p.y * 0.9) + 0.3 * wave(t, 5, a * 1.6 - p.y * 1.4) + 0.12 * wave(t, 11, a * 3)); to.copy(o).multiplyScalar(k); to.y += Math.abs(k) * 0.12 * s; }, seconds: ROUND }; };
/** Cloth held by one side, at x = `at`, and flying from there for `long`. */
export const flies = (at: number, long: number, much: number, phase = 0): Go => ({ shift: (p, t, to) => { const s = Math.max(0, Math.min(1, (p.x - at) / long)), k = much * s ** 0.8, a = -6.5 * s + phase + p.y * 0.8; to.set(-0.1 * k * Math.abs(wave(t, 9, a)), 0.35 * k * wave(t, 4, a * 0.4), k * wave(t, 9, a)); }, seconds: ROUND });
/** Tongues of fire over y = 0, so high: they lick up, lean, and sink. */
export const burns = (high: number, phase = 0): Go => ({ shift: (p, t, to) => { const v = Math.max(0, p.y / high), a = p.x * 9 / Math.max(0.12, high) + phase, up = 0.15 * wave(t, 17, a * 0.5) + 0.09 * wave(t, 31, a); to.set(high * 0.12 * v ** 1.4 * (wave(t, 13, a * 0.3 - v * 3) + 0.6 * wave(t, 29, a - v * 5)), p.y * up * v ** 0.4, high * 0.03 * v * wave(t, 19, a)); }, seconds: ROUND });
/** How bright a fire is at a time, 1 at the start. */
export const flicker = (t: number, phase = 0): number => 1 + 0.07 * wave(t, 17, phase) + 0.05 * wave(t, 31, phase * 2) + 0.04 * wave(t, 7, phase * 3);
