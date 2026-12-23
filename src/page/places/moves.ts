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

// ---------- smoke ----------
/** Smoke is seen by its middle and lost at its edges, and is lit by whatever lights the scene. */
const smokeSkin = (): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, vertexColors: true, transparent: true, depthWrite: false }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float edge = abs( dot( normalize( normal ), normalize( vViewPosition ) ) ); diffuseColor.a *= smoothstep( 0.06, 0.95, edge ); outgoingLight = mix( outgoingLight, vec3( dot( outgoingLight, vec3( 0.333 ) ) ), 0.35 );\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'places-smoke'; m.userData.placeSmoke = true; return m; };
/** Smoke from one or more mouths: puffs that rise, swell, lean with the wind and thin out. Its places and how thick it is at a time, all from the time alone. */
export function smoke(mouths: { at: V3; wide: number }[], o: { rnd: () => number; high: number; wind: [number, number]; dark: number; thick: number }): { mesh: THREE.Mesh; at(t: number): void } {
  const N = 26, ball = new THREE.IcosahedronGeometry(1, 2), B = ball.getAttribute('position'), M = B.count, all = mouths.length * N, p = new Float32Array(all * M * 3), n = new Float32Array(all * M * 3), c = new Float32Array(all * M * 4), g = new THREE.BufferGeometry(), v = new THREE.Vector3(), puffs = mouths.flatMap(m => Array.from({ length: N }, (_, i) => ({ m, k: i / N, dx: (o.rnd() - 0.5) * 2, dz: (o.rnd() - 0.5) * 2, r: 0.75 + 0.5 * o.rnd(), a: o.rnd() * TAU, tone: 0.9 + 0.2 * o.rnd(), lump: Array.from({ length: 3 }, () => new THREE.Vector3(o.rnd() - 0.5, o.rnd() - 0.5, o.rnd() - 0.5).normalize()) })));
  const base = new Float32Array(all * M * 3); puffs.forEach((q, i) => { for (let k = 0; k < M; k++) { v.fromBufferAttribute(B, k).normalize(); const r = 1 + 0.2 * Math.sin(3 * v.dot(q.lump[0]) + q.a) + 0.14 * Math.sin(6 * v.dot(q.lump[1]) + q.a * 2) + 0.08 * Math.sin(10 * v.dot(q.lump[2])); base.set([v.x * r, v.y * r * 0.86, v.z * r], (i * M + k) * 3); n.set([v.x, v.y, v.z], (i * M + k) * 3); } });
  const tint = new THREE.Color(0xeceae6).lerp(new THREE.Color(0x3c3a39), Math.max(0, Math.min(1, o.dark))); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 4)); const idx: number[] = []; for (let i = 0; i < all; i++) for (let k = 0; k < M; k++) idx.push(i * M + k); g.setIndex(idx);
  const at = (t: number): void => { puffs.forEach((q, i) => {
    const age = (((q.k + t / ROUND) % 1) + 1) % 1, y = o.high * age ** 0.82, lean = age ** 1.35, r = (q.m.wide * 0.55 + o.high * 0.17 * age ** 0.9) * q.r, turn = q.a + age * 2.2, cs = Math.cos(turn), sn = Math.sin(turn), X = q.m.at[0] + o.wind[0] * o.high * lean + q.dx * o.high * 0.085 * age + Math.sin(age * 5 + q.a) * o.high * 0.03 * age, Y = q.m.at[1] + y, Z = q.m.at[2] + o.wind[1] * o.high * lean + q.dz * o.high * 0.085 * age, a = o.thick * smooth(age / 0.04) * (1 - age) ** 1.25;
    for (let k = 0; k < M; k++) { const e = (i * M + k) * 3, x = base[e], z = base[e + 2]; p[e] = X + (x * cs + z * sn) * r; p[e + 1] = Y + base[e + 1] * r; p[e + 2] = Z + (z * cs - x * sn) * r; const h = (i * M + k) * 4; c[h] = tint.r * q.tone; c[h + 1] = tint.g * q.tone; c[h + 2] = tint.b * q.tone; c[h + 3] = a; }
  }); (g.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true; (g.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true; g.boundingBox = null; g.boundingSphere = null; };
  at(0); g.computeBoundingSphere(); g.boundingSphere!.radius *= 1.4; const mesh = new THREE.Mesh(g, smokeSkin()); return { mesh, at };
}
