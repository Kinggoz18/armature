// A way that a body can really take. Somebody says "from here over there and back again" in three points, and the corner between them is as sharp as they are put: a camel turned about
// within a third of a second, and whoever sat on it was thrown round with it. Here the way is gone as one goes it, towards a place a little ahead and never into a tighter bend than the
// body has in it: the corner is cut, the beginning stays, and what was wide enough stays as it was said.
import * as THREE from 'three';

/** How tight a curve is at its tightest, as one over the radius there; looked at every `step` metres. */
export function tightest(curve: THREE.Curve<THREE.Vector3>, step: number): number {
  const n = Math.max(8, Math.min(4000, Math.ceil(curve.getLength() / step))), P = curve.getSpacedPoints(n); let most = 0;
  for (let i = 1; i < n; i++) { const a = P[i - 1], b = P[i], c = P[i + 1], x = b.x - a.x, z = b.z - a.z, u = c.x - b.x, w = c.z - b.z, l = (Math.hypot(x, z) + Math.hypot(u, w)) / 2; if (l > 1e-9) most = Math.max(most, Math.abs(Math.atan2(x * w - z * u, x * u + z * w)) / l); }
  return most;
}

/** The points of a way over the ground, with no bend tighter than `least` metres; the very same points where there is none. */
export function steered(points: THREE.Vector3[], closed: boolean, least: number): THREE.Vector3[] {
  // There and back again: it goes round at either end, and does not turn about on the spot.
  if (closed && points.length === 2) { const [a, b] = points, long = a.distanceTo(b); if (!(long > 1e-3) || !(least > 0)) return points; const w = Math.min(least * 1.1, long / 3), dx = ((b.x - a.x) / long) * w, dz = ((b.z - a.z) / long) * w; points = [[a, 0, 1], [b, 0, 1], [b, 0.95, 0], [b, 0, -1], [a, 0, -1], [a, -0.95, 0]].map(([p, u, v]) => new THREE.Vector3((p as THREE.Vector3).x + dx * (u as number) + dz * (v as number), 0, (p as THREE.Vector3).z + dz * (u as number) - dx * (v as number))); }
  if (points.length < 3 || !(least > 0)) return points; const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal'); curve.arcLengthDivisions = 600; const L = curve.getLength(), R = Math.min(least, closed ? L / 7 : L * 0.35); if (!(L > 1e-3)) return points;
  const step = R / 24, n = Math.max(24, Math.min(6000, Math.ceil(L / step))), d = L / n, C = curve.getSpacedPoints(n); if (tightest(curve, R / 10) < 1.04 / R) return points;
  const on = (i: number): THREE.Vector3 => (closed ? C[((i % n) + n) % n] : C[Math.min(n, i)]), ahead = Math.max(2, Math.round((1.1 * R) / d)), laps = closed ? 3 : 1, out: { p: THREE.Vector3; i: number }[] = []; let x = C[0].x, z = C[0].z, i = 0, bend = 0, way = Math.atan2(C[1].x - C[0].x, C[1].z - C[0].z);
  for (let k = 0; k < laps * n * 3 && i < laps * n; k++) {
    out.push({ p: new THREE.Vector3(x, 0, z), i }); let best = i, near = Infinity; for (let j = i; j <= i + 2 * ahead && (closed || j <= n); j++) { const q = on(j), l = (q.x - x) ** 2 + (q.z - z) ** 2; if (l < near) { near = l; best = j; } } i = Math.max(best, k % 4 ? i : i + 1); if (!closed && i >= n) break;
    // Beyond its end the way goes on as it went, so that the last steps are not a circle round the last point.
    const over = closed ? 0 : Math.max(0, i + ahead - n), to = on(i + ahead), e = C[n], f = C[n - 1], tx = to.x + (over ? (e.x - f.x) * over : 0), tz = to.z + (over ? (e.z - f.z) * over : 0), far = Math.hypot(tx - x, tz - z) || 1e-6, off = Math.atan2(tx - x, tz - z) - way, want = Math.max(-1 / R, Math.min(1 / R, (2 * Math.sin(Math.atan2(Math.sin(off), Math.cos(off)))) / far));
    const turn = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > Math.PI / 2 ? Math.sign(Math.sin(off) || 1) / R : want, most = d / (0.3 * R) / R; bend += Math.max(-most, Math.min(most, turn - bend)); way += bend * d; x += Math.sin(way) * d; z += Math.cos(way) * d;
  }
  let l = out; if (closed) { const a = out.findIndex(q => q.i >= n), b = out.findIndex(q => q.i >= 2 * n); if (a < 0 || b < 0) return points; const s = out[a].p, e = out[b].p, gx = e.x - s.x, gz = e.z - s.z; l = out.slice(a, b).map((q, k) => ({ i: q.i, p: new THREE.Vector3(q.p.x - (gx * k) / (b - a), 0, q.p.z - (gz * k) / (b - a)) })); }
  const every = Math.max(1, Math.round((R * 0.3) / d), Math.ceil(l.length / 220)), end = l[l.length - 1].p, some = l.filter((_, k) => k % every === 0).map(q => q.p); if (!closed && some[some.length - 1].distanceTo(end) > 0.1 * R) some.push(end); return some.length > 2 ? some : points;
}
