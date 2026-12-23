// One great form that is seen whole, in plain Node: how high and how broad it is, that it stands behind the middle and leaves that level, what runs down it, and which words mean which form. And the pits of a ground that nothing wears down, and tracks in soft ground.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORMS, Great, RUNS, formOf, painted } from '../src/page/nature/great.ts';
import { Ground } from '../src/page/nature/ground.ts';
import { behind, tracksOf } from '../src/page/nature/tracks.ts';

const most = (g: Great): number => { let y = -Infinity; for (let i = -40; i <= 40; i++) for (let j = -40; j <= 40; j++) y = Math.max(y, g.height(g.x + (i / 40) * 1.1 * g.R, g.z + (j / 40) * 1.1 * g.R)); return y; };

test('a great form has the height that was said, stands behind the middle, and leaves level land there', () => {
  for (const kind of FORMS) for (const seed of [1, 2, 9]) { const r = new Ground({ relief: { kind, height: 300 } as never }, seed), g = r.great!; assert.ok(g, kind); if (kind === 'crater') { let low = 0; for (let i = 0; i < 40; i++) low = Math.min(low, g.height(g.x + Math.sin(i) * 0.02 * i * g.R, g.z + Math.cos(i) * 0.02 * i * g.R)); assert.ok(low < -0.8 * g.tall, 'a hole as deep as was said'); } else { const top = most(g); assert.ok(top > 0.7 * g.tall && top < 1.35 * g.tall, `${kind}: ${top} of ${g.tall}`); }
    for (const [x, z] of [[0, 0], [3, 2], [-8, 4]]) assert.ok(Math.abs(r.height(x, z)) < 2.5, `${kind} leaves the middle level`); assert.ok(g.z < 0 && Math.hypot(g.x, g.z) > g.R, 'behind it, and one does not stand on it'); }
  const big = new Great('cone', { height: 5000 }, 1); assert.ok(big.far <= 3601 && Math.abs(big.tall / big.far - new Great('cone', { height: 800 }, 1).tall / new Great('cone', { height: 800 }, 1).far) < 0.03, 'the largest look as large as they are, but stand nearer');
});
test('a cone can have lost its top, and turns with who looks at it', () => {
  const g = new Great('cone', { height: 800, crater: 0.6 }, 4); g.put([0, 0], 0); assert.ok(g.height(g.x, g.z) < 0.92 * g.tall, 'a hollow in its top'); assert.ok(g.mouth > 0.1 * g.R); const h = new Great('cone', { height: 800, crater: 0 }, 4); h.put([0, 0], 0); assert.ok(h.height(h.x, h.z) > 0.95 * h.tall, 'whole');
  g.put([0, 0], Math.PI / 2); assert.ok(g.x < -0.9 * g.far, 'seen from the right it stands to the left');
});
test('what runs down it starts at the top, always goes down, and is painted where it lies', () => {
  for (const kind of RUNS) { const g = new Great('cone', { height: 600 }, 7); g.put([0, 0], 0); const { runs } = g.runs({ kind }); assert.ok(runs.length > 0, kind); for (const r of runs) { const y = r.line.map(([x, z]) => g.height(x, z)); assert.ok(y[y.length - 1] < y[0], `${kind} ends lower than it begins`); const up = y.filter((v, i) => i > 3 && v > y[i - 1] + 0.012 * g.tall).length; assert.ok(up <= 0.12 * y.length, `${kind} hardly ever climbs`); }
    const p = painted(g, { kind, runs }), D = p.map.image.data as Uint8Array, at = (x: number, z: number): number => D[4 * (Math.floor((z - p.at[1]) * p.at[2] * 1024) * 1024 + Math.floor((x - p.at[0]) * p.at[2] * 1024))]; const [x, z] = runs[0].line[Math.floor(runs[0].line.length / 3)]; assert.ok(at(x, z) > 200, 'it is there'); assert.equal(at(g.x - 1.02 * g.R, g.z - 1.02 * g.R), 0, 'and nowhere else'); }
  assert.ok(new Great('cone', { height: 600 }, 7).runs({ kind: 'lava', count: 9 }).runs.length >= 9);
});
test('the words say which form it is, and the old ones keep their meaning', () => {
  for (const [w, k] of [['volcano', 'cone'], ['mountain', 'peak'], ['butte', 'mesa'], ['caldera', 'crater'], ['Impact Crater', 'crater'], ['hills', null], ['cliff', null], ['terraces', null], ['rolling', null]] as [string, string | null][]) assert.equal(formOf(w), k, w);
  assert.ok(new Ground({ relief: 'level', far: { kind: 'volcano', height: 900 } as never }, 1).great, 'also as the distance'); assert.equal(new Ground({ relief: 'level', far: 'mountains' }, 1).great, null); const isle = new Ground({ relief: { kind: 'island', size: 60 } as never }, 1); assert.ok(isle.isle && isle.water!.edge(0, 0) > 10 && isle.water!.edge(45, 0) < 0);
});
test('a pitted ground has rims and hollows, and is level where something stands', () => {
  const g = new Ground({ relief: { kind: 'craters', height: 0.5 } as never }, 3), h = new Ground({ relief: { kind: 'rolling', height: 0.5, size: 90 } }, 3); let rough = 0, plain = 0; for (let x = -60; x < 60; x += 1.3) for (let z = -60; z < -8; z += 1.3) { rough = Math.max(rough, Math.abs(g.height(x, z) - g.height(x + 1.3, z))); plain = Math.max(plain, Math.abs(h.height(x, z) - h.height(x + 1.3, z))); } assert.ok(rough > 3 * plain, `${rough} against ${plain}`); assert.ok(Math.abs(g.height(0.4, 0.3)) < 0.1);
});
test('tracks come from behind who made them, as broad as they are', () => {
  const l = behind(0, 0, 0, 1, 0.03); assert.ok(l[0][1] < -0.9 && l[l.length - 1][1] < l[0][1] - 20, 'away from where they face'); const w = tracksOf('wheels', l, 1.8, 'snow', 'feet')!, f = tracksOf(true, l, 0.5, 'sand', 'feet')!; assert.equal(w.kind, 1); assert.equal(f.kind, 2); assert.ok(w.apart > 1.3 && w.apart < 1.8 && w.deep > f.deep); assert.ok(f.pace > 0.5 && f.pace < 0.9); assert.equal(tracksOf('tyre tracks', l, 2, 'mud', 'feet')!.kind, 1); assert.equal(tracksOf('feet', [[0, 0]], 1, 'snow', 'feet'), null);
});
