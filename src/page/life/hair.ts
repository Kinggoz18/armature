// Hair that hangs, stands or sweeps back: manes, forelocks, tails, tufts, beards. It is made of locks, not of single hairs: flat tapering
// strips that lie over each other, each of its own tone, with finer ones between them. A few hundred thin wires leave gaps and read as a
// comb; a hundred locks and as many wisps read as hair.
import * as THREE from 'three';
import type { V3 } from './bones.ts';

export interface Lock { path: V3[]; r: (number | [number, number])[]; color: number; up?: V3 }
/** A number between 0 and 1 for a place in a list: the same for the same seed. */
export const chance = (seed: number) => (i: number): number => { const s = Math.sin(i * 127.1 + seed * 0.713 + 11.7) * 43758.5453; return s - Math.floor(s); };
const v3 = (p: THREE.Vector3): V3 => [p.x, p.y, p.z];

export interface Growth {
  /** Where a lock starts, which way is out of the skin there, and the way it goes: for a share along the line (0 to 1) and a side (-1 to 1). */
  root(f: number, side: number): { at: THREE.Vector3; out: THREE.Vector3; way: THREE.Vector3 };
  length: number; /** Half the width of a lock at its widest. */ wide: number;
  count: number; /** Fine hairs besides. */ wisps: number;
  /** How soon it gives in to its own weight, 0 (stands) to 1 (hangs at once). */ falls: number;
  /** How far neighbours differ, 0 to 1. */ loose: number;
  tone: THREE.Color; /** A second tone, for some of the locks. */ other?: THREE.Color; floor?: number; curl?: number; /** Cut to one length, as wide at the end as at the root: a brush, not a row of spikes. */ blunt?: boolean;
  /** Keeps a point outside what it lies on. */ clear?(p: THREE.Vector3): THREE.Vector3;
}
export function locksOf(g: Growth, seed: number): Lock[] {
  const rnd = chance(seed), list: Lock[] = [], down = new THREE.Vector3(0, -1, 0), n = g.count + g.wisps;
  for (let i = 0; i < n; i++) {
    const wisp = i >= g.count, f = wisp ? rnd(i) : (i + 0.5 + (rnd(i) - 0.5) * 0.9) / g.count, layer = wisp ? 1 : ((i * 7) % 5) / 5, side = (rnd(i + 5000) - 0.5) * 2, r = g.root(Math.min(1, Math.max(0, f)), side), L = g.length * (g.blunt ? 0.93 + 0.1 * rnd(i + 900) : 0.78 + 0.4 * rnd(i + 900)) * (wisp ? 0.92 : 1), steps = 6, at = r.at.clone(), way = r.way.clone().normalize(), pts: V3[] = [v3(at)], across = new THREE.Vector3().crossVectors(way, r.out).normalize(), swing = (rnd(i + 1700) - 0.5) * g.loose, turn = (rnd(i + 2600) - 0.5) * 6.28;
    way.addScaledVector(across, swing * 0.8).addScaledVector(r.out, (rnd(i + 3300) - 0.3) * 0.3 * g.loose).normalize();
    for (let k = 1; k <= steps; k++) {
      way.lerp(down, g.falls * (0.16 + 0.5 * (k / steps))).normalize(); at.addScaledVector(way, L / steps); const p = at.clone();
      if (g.curl) p.addScaledVector(across, Math.sin(turn + k * 1.5) * g.curl * L * 0.05 * (k / steps)).addScaledVector(r.out, Math.cos(turn + k * 1.5) * g.curl * L * 0.03 * (k / steps));
      if (g.clear) { p.copy(g.clear(p)); at.lerp(p, 0.8); } p.addScaledVector(r.out, g.wide * (0.2 + 0.5 * layer)); if (g.floor !== undefined) p.y = Math.max(g.floor, p.y); pts.push(v3(p));
    }
    const w = wisp ? g.wide * 0.09 : g.wide * (0.7 + 0.6 * rnd(i + 400)), c = (g.other && rnd(i + 77) < 0.3 ? g.other : g.tone).clone().multiplyScalar((0.62 + 0.3 * layer) * (0.85 + 0.42 * rnd(i + 300)));
    list.push({ path: pts, // The flat of a lock faces out all the way down: its width runs across the way it set off in.
      r: wisp ? [w, w, w, w * 0.7, w * 0.2] : g.blunt ? [[w * 0.24, w * 0.8], [w * 0.26, w], [w * 0.24, w], [w * 0.2, w * 0.92], [w * 0.1, w * 0.6]] : [[w * 0.2, w * 0.55], [w * 0.26, w], [w * 0.22, w * 0.95], [w * 0.16, w * 0.62], [w * 0.05, w * 0.06]], color: c.getHex(), up: v3(across) });
  }
  return list;
}
