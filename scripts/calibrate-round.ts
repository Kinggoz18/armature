// Builds src/page/geo/round-table.json: node scripts/calibrate-round.ts
// (--check compares the checked-in table with what it measures now, and writes nothing.)
// Manifold's smoothOut takes a "minSmoothness" from 0 to 1, not a radius. For a cube of side 0.1 m
// this runs smoothOut(60, m) for m = 0.05, 0.1, ..., 0.9 and measures the edge radius the result
// has (the measure of src/page/geo/measure.ts), stored as radius / side. geo.round reads the table
// the other way: from the radius asked, as a share of the part's smallest dimension, to m.
//
// The obvious way would refine with refineToTolerance(0.0005): at that tolerance the
// cube comes out with 48 to 432 triangles, too few to hold a fillet, and the measured radius is not
// even monotonic in m (0.033, 0.034, 0.019, 0.014, 0.017, ... m). Every edge is
// split into 32 instead, an even mesh that resolves radii down to about half a millimetre. A row
// whose result still has creases (the fillet is under the mesh spacing) is marked unresolved and
// geo.round does not use it.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { ROOT } from '../src/host/server.ts';
import { initManifold, smooth, type Factory } from '../src/page/geo/manifold.ts';
import { measure } from '../src/page/geo/measure.ts';
import { weld } from '../src/page/geo/mesh.ts';

const SIDE = 0.1, PIECES = 32, SHARP = 60;
const kernel = (await import(path.join(ROOT, 'vendor/manifold-3d-3.5.5/manifold.js'))) as { default: Factory };
await initManifold(kernel.default);
const cube = weld(new THREE.BoxGeometry(SIDE, SIDE, SIDE), 1e-6), rows: { smoothness: number; ratio: number; maxTurn: number; resolved: boolean; triangles: number }[] = [];
for (let i = 1; i <= 18; i++) {
  const smoothness = +(i * 0.05).toFixed(2), a = smooth('calibrate-round', { positions: cube.P, index: cube.tri }, SHARP, smoothness, 0, PIECES);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a.positions, 3)); g.setIndex(new THREE.BufferAttribute(a.index, 1));
  const m = measure(g);
  rows.push({ smoothness, ratio: +((m.edgeRadiusMin ?? 0) / SIDE).toPrecision(4), maxTurn: +m.maxTurn.toFixed(1), resolved: m.sharpEdges === 0 && m.edgeRadiusMin !== null, triangles: m.triangles });
  if (process.argv[2] !== '--check') console.log(`smoothness ${smoothness.toFixed(2)}  radius ${(m.edgeRadiusMin ?? 0).toFixed(5)} m  ratio ${rows.at(-1)!.ratio}  largest turn ${m.maxTurn.toFixed(1)} deg  ${rows.at(-1)!.resolved ? '' : 'unresolved'}`);
}
// The table must rise with smoothness where it is used, or reading it backwards is ambiguous.
const used = rows.filter(r => r.resolved);
for (let i = 1; i < used.length; i++) if (!(used[i].ratio > used[i - 1].ratio)) throw new Error(`the table does not rise at smoothness ${used[i].smoothness}; it cannot be read backwards`);
const out = { about: 'Edge radius reached by Manifold smoothOut(60, smoothness) on a cube, as a share of its side. Written by scripts/calibrate-round.ts; do not edit.', manifold: '3.5.5', side: SIDE, sharpAngle: SHARP, pieces: PIECES, rows };
const file = path.join(ROOT, 'src/page/geo/round-table.json'), text = JSON.stringify(out, null, 1) + '\n';
// --check: the checked-in table is what this script measures now (the measure and the table must not drift apart).
if (process.argv[2] === '--check') {
  if (readFileSync(file, 'utf8') !== text) { console.error('src/page/geo/round-table.json is not what scripts/calibrate-round.ts measures; run node scripts/calibrate-round.ts'); process.exit(1); }
  console.log(`round-table.json matches: ${used.length} of ${rows.length} rows resolved`);
} else { writeFileSync(file, text); console.log(`wrote src/page/geo/round-table.json: ${used.length} of ${rows.length} rows resolved`); }
