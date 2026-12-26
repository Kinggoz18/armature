// A movement tried on a body, without a model: a few bodies of the kit and a robot of loose parts, on a plain stage. The window shows it as soon as it has been drawn once.
import type { Movement } from '../shared/clip/movement.ts';

export interface Body { id: string; name: string; for: 'two' | 'four' }
export const BODIES: Body[] = [
  { id: 'person', name: 'Person', for: 'two' }, { id: 'child', name: 'Child', for: 'two' }, { id: 'robot', name: 'Robot', for: 'two' },
  { id: 'dog', name: 'Dog', for: 'four' }, { id: 'tiger', name: 'Tiger', for: 'four' }, { id: 'sheep', name: 'Sheep', for: 'four' }, { id: 'elephant', name: 'Elephant', for: 'four' },
];
const MADE: Record<string, string> = {
  person: `who = human('person', { height: 1.74, age: 32, wear: [{ kind: 't-shirt', color: '#e8e4da' }, { kind: 'trousers', color: '#3c4a5e' }, { kind: 'trainers', color: '#c8553d' }], hair: { style: 'short' }, move: MOVE }); tall = 1.74;`,
  child: `who = human('child', { height: 1.22, age: 7, wear: [{ kind: 'jumper', color: '#d9a441' }, { kind: 'trousers', color: '#4a5a48' }, { kind: 'trainers', color: '#f0eee8' }], hair: { style: 'short' }, move: MOVE }); tall = 1.22;`,
  dog: `who = body('dog', { real: { body: 0.95, height: 0.55, tail: 0.4, weight: 19, ear: 0.085, hair: 0.045 }, head: { muzzle: 0.48, snout: 0.62 }, ears: { shape: 'pointed', out: 48 }, tail: { shape: 'brush', thick: 0.12 }, color: '#2a2624', paint: { chest: '#f1ece2', throat: '#f1ece2', muzzle: '#f1ece2', blaze: '#f1ece2', belly: '#f1ece2', feet: '#f1ece2', 'tail-tip': '#f1ece2' }, move: MOVE }); tall = 0.55;`,
  tiger: `who = body('tiger', { real: { body: 1.85, height: 1, tail: 0.95, weight: 190, ear: 0.09, hair: 0.02 }, head: { muzzle: 0.35, snout: 1.05, stop: 0.4 }, ears: { shape: 'round', out: 42 }, eyes: { color: '#c8a040' }, tail: { shape: 'thin', thick: 0.08 }, color: '#cf8038', paint: { belly: '#f4ede0', cheeks: '#f4ede0', muzzle: '#f4ede0', chin: '#f4ede0' }, pattern: { kind: 'stripes', color: '#1e1917', scale: 0.11, amount: 0.42 }, move: MOVE }); tall = 1;`,
  sheep: `who = body('sheep', { real: { body: 1.2, height: 0.7, tail: 0.2, weight: 75, ear: 0.13, hair: 0.07 }, head: { muzzle: 0.55, snout: 0.8 }, legs: { feet: 'cloven' }, ears: { shape: 'leaf', out: 88 }, tail: { shape: 'thin' }, coat: 'wool', color: '#e6dfd0', paint: { face: '#221f1d', ears: '#221f1d', legs: '#221f1d' }, move: MOVE }); tall = 0.7;`,
  elephant: `who = body('elephant', { real: { body: 5.2, height: 3.1, tail: 1.2, weight: 5200, trunk: 2, tusk: 1.1, ear: 1.2 }, legs: { feet: 'pads' }, nose: { thick: 0.4 }, ears: { shape: 'fan', wide: 1 }, tusks: { color: '#e8dcc4' }, tail: { shape: 'tuft' }, coat: 'bare', color: '#847c74', move: MOVE }); tall = 3.1;`,
  robot: `
  const tin = (c) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.35, roughness: 0.42 }), red = tin('#c4452f'), cream = tin('#e9dfc8'), steel = tin('#8b949c'), dark = tin('#2b3138'), all = new THREE.Group(), parts = {}; all.name = 'robot';
  const part = (name, x, y, ...forms) => { const o = new THREE.Group(); o.name = name; o.position.set(x, y, 0); for (const [w, h, d, at, m, r] of forms) { const b = new THREE.Mesh(geo.box(w, h, d, { radius: r ?? 0.03 }), m); b.position.set(...at); b.name = name + '-shell-' + o.children.length; o.add(b); } all.add(o); parts[name] = o; };
  part('hips', 0, 0.93, [0.3, 0.14, 0.2, [0, 0.02, 0], dark]); part('chest', 0, 1.03, [0.44, 0.42, 0.28, [0, 0.24, 0], red, 0.06], [0.24, 0.2, 0.04, [0, 0.27, 0.14], cream, 0.02], [0.06, 0.06, 0.03, [-0.06, 0.3, 0.165], steel, 0.02], [0.06, 0.06, 0.03, [0.06, 0.3, 0.165], dark, 0.02]);
  part('head', 0, 1.49, [0.1, 0.07, 0.1, [0, 0.01, 0], steel], [0.27, 0.23, 0.25, [0, 0.15, 0.01], cream, 0.05], [0.07, 0.07, 0.03, [-0.065, 0.17, 0.14], dark, 0.03], [0.07, 0.07, 0.03, [0.065, 0.17, 0.14], dark, 0.03], [0.02, 0.1, 0.02, [0, 0.31, 0], steel, 0.008]);
  for (const [s, x] of [['right', -1], ['left', 1]]) { part(s + 'UpperArm', 0.29 * x, 1.4, [0.13, 0.13, 0.13, [0, 0, 0], steel, 0.06], [0.1, 0.24, 0.1, [0, -0.15, 0], red, 0.04]); part(s + 'Forearm', 0.29 * x, 1.1, [0.1, 0.1, 0.1, [0, 0, 0], steel, 0.045], [0.12, 0.2, 0.12, [0, -0.13, 0], cream, 0.04]); part(s + 'Hand', 0.29 * x, 0.85, [0.035, 0.11, 0.07, [-0.035, -0.06, 0], dark, 0.012], [0.035, 0.11, 0.07, [0.035, -0.06, 0], dark, 0.012], [0.11, 0.05, 0.09, [0, -0.005, 0], steel, 0.02]);
    part(s + 'Thigh', 0.1 * x, 0.88, [0.13, 0.13, 0.13, [0, 0, 0], steel, 0.06], [0.13, 0.3, 0.14, [0, -0.2, 0], red, 0.045]); part(s + 'Shin', 0.1 * x, 0.48, [0.11, 0.11, 0.11, [0, 0, 0], steel, 0.05], [0.14, 0.29, 0.15, [0, -0.2, 0], cream, 0.045]); part(s + 'Foot', 0.1 * x, 0.09, [0.15, 0.08, 0.27, [0, -0.05, 0.05], dark, 0.03]); }
  arm.scene.add(all); const d = movement(NAME).drive(parts, { name: 'robot' }); who = all; tall = 1.75; all.userData.armaturePace = d.stride ? d.stride / d.seconds : 0;`,
};
/** The program that shows a movement on a body. What goes somewhere stays in the picture, and the ground goes by under it, as fast as it goes. */
export function tryOn(m: Movement, body: string): string {
  const made = MADE[body], fits = BODIES.find(b => b.id === body); if (!made || !fits || fits.for !== m.body) throw new Error(`there is no such body for ${m.body === 'two' ? 'somebody on two legs' : 'an animal on four'}: ${BODIES.filter(b => b.for === m.body).map(b => b.id).join(', ')}`); const name = JSON.stringify(m.name), from = m.body === 'four' ? ((m.read.from ?? -90) < 0 ? -90 : 90) : Math.max(-80, Math.min(80, m.read.from ?? 0)) || 35;
  return `import * as THREE from 'three';
export default async function (arm) {
  const { human, body, movement, geo, look, photo, solve } = arm.sdk; let who, tall = 1; look.studio({ background: '#c9cdd1' });
  ${made.replace(/MOVE\b/g, `{ like: ${name} }`).replace('NAME', name)}
  const speed = who.userData.armaturePace ?? 0, gap = 0.5 * tall, bars = new THREE.Group(); bars.name = 'ground-marks';
  if (speed) { const g = new THREE.PlaneGeometry(1.7 * tall, 0.018 * tall).rotateX(-Math.PI / 2), mats = []; for (let i = -9; i <= 9; i++) { const m = new THREE.MeshBasicMaterial({ color: '#7d858d', transparent: true, depthWrite: false }), b = new THREE.Mesh(g, m); b.name = 'mark-' + (i + 9); b.position.set(0, 0.002, i * gap); mats.push([b, m, i]); bars.add(b); } arm.scene.add(bars); arm.allow.outside(bars, 'marks on the ground that go by');
    const long = gap / speed, n = Math.max(1, Math.round(4 / long)); arm.sdk.animate('ground', t => { const on = ((t / long) % 1 + 1) % 1; for (const [b, m, i] of mats) { const z = (i - on) * gap; b.position.z = z; m.opacity = 0.75 * Math.max(0, 1 - (Math.abs(z) / (8.2 * gap)) ** 2); } }, { duration: long * n, loop: 'repeat', objects: [bars] }); }
  photo({ of: who, side: ${from}, height: 'eye', fill: 0.86 }); await solve();
}`;
}
