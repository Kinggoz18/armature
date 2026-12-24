// What is thrown up and falls again: snow from under a ski, water where something falls into it or is squirted, sand behind a wheel, sparks from
// a grindstone. Smoke is air with something in it (vapour.ts) and hangs; this is grains, each on its own way through the air, seen one by one
// at the edges and as a sheet where they are many. A haze of the same colour lies about them.
import * as THREE from 'three';
import { seeded } from './geo/noise.ts';
import { brief, mended } from './mend.ts';

export const SPRAYS = ['snow', 'water', 'sand', 'earth', 'sparks'] as const;
export type Sprayed = (typeof SPRAYS)[number];
export interface SpraySpec {
  /** Where it is thrown from; how far it flies: metres to the right (and nearer), or the place where it comes down. */ at?: number[]; drift?: number | number[]; to?: number[];
  /** How broad it is where it ends, how high it goes. */ width?: number; height?: number;
  /** 0 a few grains, 1 a wall of them. */ thick?: number; color?: string;
  /** It is not thrown up but falls from where it begins, down to `to` or as far as it is high. */ falls?: boolean;
}
interface Kind { color: string; /** How large a grain is beside the whole, and at least and at most, in metres. */ grain: number; least: number; most: number; rough: number; glow: number; clear: number; /** How high and how broad where nothing is said. */ width: number; height: number; /** Grains fall back to the ground, or go out in the air. */ falls: number; haze: number }
const KINDS: Record<Sprayed, Kind> = {
  snow: { color: '#ffffff', grain: 0.0065, least: 0.003, most: 0.03, rough: 0.95, glow: 0.16, clear: 1, width: 1.6, height: 1.1, falls: 0.9, haze: 0.5 },
  water: { color: '#eef6fa', grain: 0.0058, least: 0.002, most: 0.03, rough: 0.12, glow: 0.05, clear: 0.72, width: 1.2, height: 0.8, falls: 1, haze: 0.2 },
  sand: { color: '#cdb084', grain: 0.0045, least: 0.0015, most: 0.012, rough: 1, glow: 0, clear: 1, width: 1.6, height: 0.7, falls: 0.9, haze: 0.45 },
  earth: { color: '#5b4632', grain: 0.012, least: 0.003, most: 0.05, rough: 1, glow: 0, clear: 1, width: 1.4, height: 0.8, falls: 1, haze: 0.2 },
  sparks: { color: '#ffb347', grain: 0.0032, least: 0.0008, most: 0.006, rough: 1, glow: 6, clear: 1, width: 0.9, height: 0.5, falls: 0.55, haze: 0 },
};
const SAID: [Sprayed, RegExp][] = [['snow', /snow|powder|slush/], ['sparks', /spark|ember|cinder/], ['sand', /sand/], ['earth', /earth|dirt|mud|gravel|soil|debris|chips|stones|splinter|shaving|sawdust|shards?\b|rubble|pebble|crumb|\bgrit\b|clods?\b|\bturf\b|fragment|shrapnel/], ['water', /spray|splash|water|drops?|droplet|squirt|jet|fountain|foam/]];
/** What a word for something thrown up means; null for smoke, steam and mist, which hang. */
export const sprayed = (kind: unknown): Sprayed | null => (typeof kind === 'string' ? SAID.find(([, r]) => r.test(kind.toLowerCase()))?.[0] ?? null : null);

/** A crumb of earth: a lump with flat broken faces, no two sides of it alike. */
function crumb(seed: number): THREE.BufferGeometry { const g = new THREE.IcosahedronGeometry(1, 0), P = g.getAttribute('position'), push = new Map<string, number>(), r = seeded(seed * 7 + 19); for (let i = 0; i < P.count; i++) { const k = `${P.getX(i).toFixed(2)},${P.getY(i).toFixed(2)},${P.getZ(i).toFixed(2)}`; let s = push.get(k); if (s === undefined) push.set(k, s = 0.62 + 0.6 * r()); P.setXYZ(i, P.getX(i) * s * 1.15, P.getY(i) * s * 0.85, P.getZ(i) * s); } g.computeVertexNormals(); return g; }
export interface Spray { mesh: THREE.InstancedMesh; /** Seconds until it is again as it was. */ round: number; at(t: number): void; /** The haze about it, as smoke of its own (vapour.ts), or null. */ haze: { at: number[]; width: number; height: number; drift: number[]; thick: number; color: string } | null }
export function spray(where: string, kind: Sprayed, spec: SpraySpec, seed: number): Spray {
  const g = spec && typeof spec === 'object' ? spec : {}, K = KINDS[kind], num = (what: string, x: unknown, lo: number, hi: number, d: number): number => { if (typeof x !== 'number' || !Number.isFinite(x)) return d; const v = Math.max(lo, Math.min(hi, x)); if (v !== x) mended(`${where} ${what} is from ${lo} to ${hi} and was ${brief(x)}; ${v} is used`); return v; };
  const at = new THREE.Vector3(Number(g.at?.[0]) || 0, Number(g.at?.[1]) || 0, Number(g.at?.[2]) || 0), high = num('height', g.height, 0.02, 3000, typeof g.width === 'number' ? (K.height * g.width) / K.width : K.height), wide = num('width', g.width, 0.02, 3000, (K.width * high) / K.height), thick = num('thick', g.thick, 0, 1, 0.6);
  const way = Array.isArray(g.to) ? new THREE.Vector3((Number(g.to[0]) || 0) - at.x, 0, (Number(g.to[g.to.length - 1]) || 0) - at.z) : Array.isArray(g.drift) ? new THREE.Vector3(Number(g.drift[0]) || 0, 0, Number(g.drift[g.drift.length - 1]) || 0) : new THREE.Vector3(typeof g.drift === 'number' ? g.drift : 0, 0, 0), far = way.length(), round = far < 0.15 * wide /* straight up and down again on all sides */, go = far > 1e-4 ? way.clone().normalize() : new THREE.Vector3(1, 0, 0), side = new THREE.Vector3(-go.z, 0, go.x);
  const span = Math.max(wide, high, far), drops = kind === 'water' || kind === 'snow', n = Math.round(drops ? 450 + 2700 * thick : 500 + 3600 * thick), r = Math.max(K.least, Math.min(Math.max(K.most, 0.0035 * span) /* over a mountain it is stones as large as houses */, K.grain * span)), rnd = seeded(seed * 131 + 7), shape = kind === 'sparks' ? new THREE.BoxGeometry(1, 1, 7) : kind === 'earth' ? crumb(seed) : /* drops are round, however near one is to them */ new THREE.OctahedronGeometry(1, drops ? 1 : 0);
  const color = new THREE.Color(g.color ?? K.color), m = new THREE.MeshStandardMaterial({ color, roughness: K.rough, metalness: 0, ...(K.glow ? { emissive: color, emissiveIntensity: K.glow } : {}), ...(K.clear < 1 ? { transparent: true, opacity: K.clear, depthWrite: false } : {}) }), mesh = new THREE.InstancedMesh(shape, m, n);
  // Each grain has its own strength, side and moment; most are thrown weakly, so that it is dense where it begins and thins out to its edge.
  const own = Array.from({ length: n }, () => { const strong = 0.25 + 0.75 * Math.pow(rnd(), 0.8), a = rnd() * 2 * Math.PI, aside = (rnd() + rnd() + rnd()) / 1.5 - 1; return { strong, a, aside, root: rnd() - 0.5, s: Math.pow(rnd(), 1.15), rise: 0.55 + 0.45 * rnd(), size: r * (drops ? 0.28 + 1.05 * Math.pow(rnd(), 3.4) : 0.45 + 1.1 * Math.pow(rnd(), 2.2)), spin: new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6), fine: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5] }; });
  const p = new THREE.Vector3(), was = new THREE.Vector3(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(), M = new THREE.Matrix4(), place = (o: (typeof own)[number], s: number, out: THREE.Vector3): THREE.Vector3 => {
    // Up fast, slower at the top, down again; what goes out in the air ends before it is down.
    const f = s * K.falls, y = high * o.strong * o.rise * 4 * f * (1 - f), reach = o.strong * f; out.set(0, Math.max(0, y), 0);
    if (round) out.addScaledVector(go, Math.cos(o.a) * reach * wide * 0.5).addScaledVector(side, Math.sin(o.a) * reach * wide * 0.5); else out.addScaledVector(go, far * reach * 1.1).addScaledVector(side, o.root * 0.35 * wide + o.aside * 0.5 * wide * Math.min(1, reach * 1.4));
    return out.addScaledVector(one.set(o.fine[0], o.fine[1], o.fine[2]), 0.05 * span * Math.min(1, 0.3 + s));
  };
  // A stream that falls is close together where it begins and draws apart as it gains speed; at its foot some of it leaps up again, and what is dry lies there in a heap.
  if (g.falls) {
    const down = Array.isArray(g.to) && g.to.length > 2 ? Math.max(0.03, at.y - Number(g.to[1])) : Math.min(high, Math.max(0.03, at.y)), m1 = Math.round(1.7 * n), dry = kind !== 'water', time = Math.max(0.2, Math.sqrt((2 * down) / 9.81)), grain = Math.max(K.least, Math.min(K.most, 0.011 * wide + 0.0016 * down)), fell = new THREE.InstancedMesh(dry ? shape : new THREE.IcosahedronGeometry(1, 1), m, m1), hill = Math.min(0.5 * down, 0.42 * wide * (0.6 + thick)), broad = 2.1 * hill + 0.35 * wide;
    const each = Array.from({ length: m1 }, (_, i) => { const lies = dry && i % 3 === 0, a = rnd() * 6.2832, q = Math.sqrt(-2 * Math.log(1 - 0.94 * rnd())) * 0.24; return { lies, leaps: !lies && i % 9 === 1, x: Math.cos(a) * q, z: Math.sin(a) * q, t: rnd(), a, k: rnd(), size: grain * (0.55 + 0.9 * rnd() ** 2), spin: new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6) }; });
    const set = (t: number): void => { each.forEach((o, i) => { const s = (o.t + t / time) % 1; if (o.lies) { const u = Math.sqrt(o.k); p.set(far * go.x + Math.cos(o.a) * u * broad, -down + hill * (1 - u) ** 1.15 * 0.98 + 0.3 * o.size, far * go.z + Math.sin(o.a) * u * broad); q.setFromEuler(o.spin); one.setScalar(o.size); } else if (o.leaps) { const u = 0.6 * o.k + 0.2; p.set(far * go.x + Math.cos(o.a) * s * u * (0.5 * wide + 0.06 * down), -down + 4 * s * (1 - s) * u * Math.min(0.22 * down, 0.8 * wide + 0.03), far * go.z + Math.sin(o.a) * s * u * (0.5 * wide + 0.06 * down)); q.identity(); one.setScalar(0.8 * o.size); } else { const w = wide * (0.7 + 0.75 * s); p.set(o.x * w + go.x * far * s, -down * s * s, o.z * w + go.z * far * s); if (dry) q.setFromEuler(o.spin); else q.identity(); one.set(o.size * (dry ? 1 : 1.15), o.size * (dry ? 1 : 1.6 + 6 * s), o.size * (dry ? 1 : 1.15)); } fell.setMatrixAt(i, M.compose(p, q, one)); }); fell.instanceMatrix.needsUpdate = true; };
    set(0); fell.position.copy(at); fell.castShadow = dry; fell.receiveShadow = false; fell.frustumCulled = false; fell.computeBoundingBox(); fell.computeBoundingSphere(); mesh.dispose(); return { mesh: fell, round: time, at: set, haze: null };
  }
  const seconds = Math.max(0.35, Math.min(4, 2 * Math.sqrt((2 * high) / 9.81))), pose = (t: number): void => { own.forEach((o, i) => { const s = (o.s + t / seconds) % 1; place(o, s, p); if (kind === 'sparks' || kind === 'water') { place(o, Math.max(0, s - 0.02), was); q.setFromUnitVectors(z, was.subVectors(p, was).lengthSq() > 1e-12 ? was.normalize() : z); } else q.setFromEuler(o.spin); one.setScalar(o.size * (kind === 'snow' ? 1 - 0.35 * s : 1)); if (kind === 'water') one.z *= 1.25 + 1.1 * Math.abs(1 - 2 * s) * o.strong; /* drawn out along its way while it is fast */ mesh.setMatrixAt(i, M.compose(p, q, one)); }); mesh.instanceMatrix.needsUpdate = true; };
  pose(0); mesh.position.copy(at); mesh.castShadow = kind !== 'sparks' && thick > 0.3; mesh.receiveShadow = false; mesh.frustumCulled = false; mesh.computeBoundingBox(); mesh.computeBoundingSphere();
  return { mesh, round: seconds, at: pose, haze: K.haze ? { at: [at.x + go.x * far * 0.12, at.y - 0.04 * high, at.z + go.z * far * 0.12], width: wide * 0.8, height: high * 0.85, drift: [go.x * far * 0.7, go.z * far * 0.7], thick: K.haze * thick, color: `#${color.getHexString()}` } : null };
}
