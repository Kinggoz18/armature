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
}
interface Kind { color: string; /** How large a grain is beside the whole, and at least and at most, in metres. */ grain: number; least: number; most: number; rough: number; glow: number; clear: number; /** How high and how broad where nothing is said. */ width: number; height: number; /** Grains fall back to the ground, or go out in the air. */ falls: number; haze: number }
const KINDS: Record<Sprayed, Kind> = {
  snow: { color: '#ffffff', grain: 0.0065, least: 0.003, most: 0.03, rough: 0.95, glow: 0.16, clear: 1, width: 1.6, height: 1.1, falls: 0.9, haze: 0.5 },
  water: { color: '#eef6fa', grain: 0.0058, least: 0.002, most: 0.03, rough: 0.12, glow: 0.05, clear: 0.72, width: 1.2, height: 0.8, falls: 1, haze: 0.2 },
  sand: { color: '#cdb084', grain: 0.0045, least: 0.0015, most: 0.012, rough: 1, glow: 0, clear: 1, width: 1.6, height: 0.7, falls: 0.9, haze: 0.45 },
  earth: { color: '#5b4632', grain: 0.012, least: 0.003, most: 0.05, rough: 1, glow: 0, clear: 1, width: 1.4, height: 0.8, falls: 1, haze: 0.2 },
  sparks: { color: '#ffb347', grain: 0.0032, least: 0.0008, most: 0.006, rough: 1, glow: 6, clear: 1, width: 0.9, height: 0.5, falls: 0.55, haze: 0 },
};
const SAID: [Sprayed, RegExp][] = [['snow', /snow|powder|slush/], ['sparks', /spark|ember|cinder/], ['sand', /sand/], ['earth', /earth|dirt|mud|gravel|soil|debris|chips|stones/], ['water', /spray|splash|water|drops?|droplet|squirt|jet|fountain|foam/]];
/** What a word for something thrown up means; null for smoke, steam and mist, which hang. */
export const sprayed = (kind: unknown): Sprayed | null => (typeof kind === 'string' ? SAID.find(([, r]) => r.test(kind.toLowerCase()))?.[0] ?? null : null);

export interface Spray { mesh: THREE.InstancedMesh; /** Seconds until it is again as it was. */ round: number; at(t: number): void; /** The haze about it, as smoke of its own (vapour.ts), or null. */ haze: { at: number[]; width: number; height: number; drift: number[]; thick: number; color: string } | null }
export function spray(where: string, kind: Sprayed, spec: SpraySpec, seed: number): Spray {
  const g = spec && typeof spec === 'object' ? spec : {}, K = KINDS[kind], num = (what: string, x: unknown, lo: number, hi: number, d: number): number => { if (typeof x !== 'number' || !Number.isFinite(x)) return d; const v = Math.max(lo, Math.min(hi, x)); if (v !== x) mended(`${where} ${what} is from ${lo} to ${hi} and was ${brief(x)}; ${v} is used`); return v; };
  const at = new THREE.Vector3(Number(g.at?.[0]) || 0, Number(g.at?.[1]) || 0, Number(g.at?.[2]) || 0), high = num('height', g.height, 0.02, 3000, typeof g.width === 'number' ? (K.height * g.width) / K.width : K.height), wide = num('width', g.width, 0.02, 3000, (K.width * high) / K.height), thick = num('thick', g.thick, 0, 1, 0.6);
  const way = Array.isArray(g.to) ? new THREE.Vector3((Number(g.to[0]) || 0) - at.x, 0, (Number(g.to[g.to.length - 1]) || 0) - at.z) : Array.isArray(g.drift) ? new THREE.Vector3(Number(g.drift[0]) || 0, 0, Number(g.drift[g.drift.length - 1]) || 0) : new THREE.Vector3(typeof g.drift === 'number' ? g.drift : 0, 0, 0), far = way.length(), round = far < 0.15 * wide /* straight up and down again on all sides */, go = far > 1e-4 ? way.clone().normalize() : new THREE.Vector3(1, 0, 0), side = new THREE.Vector3(-go.z, 0, go.x);
  const span = Math.max(wide, high, far), n = Math.round(500 + 3600 * thick), r = Math.max(K.least, Math.min(Math.max(K.most, 0.0035 * span) /* over a mountain it is stones as large as houses */, K.grain * span)), rnd = seeded(seed * 131 + 7), shape = kind === 'sparks' ? new THREE.BoxGeometry(1, 1, 7) : new THREE.OctahedronGeometry(1, 0);
  const color = new THREE.Color(g.color ?? K.color), m = new THREE.MeshStandardMaterial({ color, roughness: K.rough, metalness: 0, ...(K.glow ? { emissive: color, emissiveIntensity: K.glow } : {}), ...(K.clear < 1 ? { transparent: true, opacity: K.clear, depthWrite: false } : {}) }), mesh = new THREE.InstancedMesh(shape, m, n);
  // Each grain has its own strength, side and moment; most are thrown weakly, so that it is dense where it begins and thins out to its edge.
  const own = Array.from({ length: n }, () => { const strong = 0.25 + 0.75 * Math.pow(rnd(), 0.8), a = rnd() * 2 * Math.PI, aside = (rnd() + rnd() + rnd()) / 1.5 - 1; return { strong, a, aside, root: rnd() - 0.5, s: Math.pow(rnd(), 1.15), rise: 0.55 + 0.45 * rnd(), size: r * (0.45 + 1.1 * Math.pow(rnd(), 2.2)), spin: new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6), fine: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5] }; });
  const p = new THREE.Vector3(), was = new THREE.Vector3(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(), M = new THREE.Matrix4(), place = (o: (typeof own)[number], s: number, out: THREE.Vector3): THREE.Vector3 => {
    // Up fast, slower at the top, down again; what goes out in the air ends before it is down.
    const f = s * K.falls, y = high * o.strong * o.rise * 4 * f * (1 - f), reach = o.strong * f; out.set(0, Math.max(0, y), 0);
    if (round) out.addScaledVector(go, Math.cos(o.a) * reach * wide * 0.5).addScaledVector(side, Math.sin(o.a) * reach * wide * 0.5); else out.addScaledVector(go, far * reach * 1.1).addScaledVector(side, o.root * 0.35 * wide + o.aside * 0.5 * wide * Math.min(1, reach * 1.4));
    return out.addScaledVector(one.set(o.fine[0], o.fine[1], o.fine[2]), 0.05 * span * Math.min(1, 0.3 + s));
  };
  const seconds = Math.max(0.35, Math.min(4, 2 * Math.sqrt((2 * high) / 9.81))), pose = (t: number): void => { own.forEach((o, i) => { const s = (o.s + t / seconds) % 1; place(o, s, p); if (kind === 'sparks') { place(o, Math.max(0, s - 0.02), was); q.setFromUnitVectors(z, was.subVectors(p, was).lengthSq() > 1e-12 ? was.normalize() : z); } else q.setFromEuler(o.spin); mesh.setMatrixAt(i, M.compose(p, q, one.setScalar(o.size * (kind === 'snow' ? 1 - 0.35 * s : 1)))); }); mesh.instanceMatrix.needsUpdate = true; };
  pose(0); mesh.position.copy(at); mesh.castShadow = kind !== 'sparks' && thick > 0.3; mesh.receiveShadow = false; mesh.frustumCulled = false; mesh.computeBoundingBox(); mesh.computeBoundingSphere();
  return { mesh, round: seconds, at: pose, haze: K.haze ? { at: [at.x + go.x * far * 0.12, at.y - 0.04 * high, at.z + go.z * far * 0.12], width: wide * 0.8, height: high * 0.85, drift: [go.x * far * 0.7, go.z * far * 0.7], thick: K.haze * thick, color: `#${color.getHexString()}` } : null };
}
