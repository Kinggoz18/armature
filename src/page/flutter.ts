// What is so light that the air carries it: petals and leaves that turn as they come down, confetti, feathers, sheets of paper and banknotes,
// bubbles that rise, sparkles that hang and glint. Smoke is air with something in it (vapour.ts), and a splash is thrown and falls back (spray.ts);
// here each piece is a small bent sheet of its own, seen one by one, on its slow way through a part of the air, and some of them have come down.
import * as THREE from 'three';
import { seeded } from './geo/noise.ts';
import { brief, mended } from './mend.ts';

export const FLUTTERS = ['petals', 'leaves', 'confetti', 'feathers', 'paper', 'money', 'bubbles', 'sparkles'] as const;
export type Fluttered = (typeof FLUTTERS)[number];
export interface FlutterSpec {
  /** The middle of the ground it is over, or where it comes from when that is up in the air. */ at?: number[];
  /** How wide and how high the air is that it fills, in metres. */ width?: number; height?: number;
  /** 0 a few, 1 the air is full of it. */ thick?: number;
  /** One colour or several. */ color?: string | string[];
  /** How large one is, in metres. */ size?: number;
  /** How far the wind takes it on its way down, in metres to the right (and nearer). */ drift?: number | number[];
}
interface Kind { colors: string[]; size: number; /** How long one is beside its width. */ long: number; /** Its outline: how wide it is at a share of its length. */ wide: (u: number) => number; /** How far it is bent along its length and across it. */ bend: number; fold: number; many: number; /** The share that has come down and lies. */ lies: number; /** Metres in a second, down; up when below zero. */ fast: number; rough: number }
const oval = (u: number): number => Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)), KINDS: Record<Fluttered, Kind> = {
  petals: { colors: ['#f6cbd7', '#fbe4ea', '#efaabd', '#ffffff'], size: 0.019, long: 1.25, wide: u => oval(u ** 0.75), bend: 0.32, fold: 0.2, many: 420, lies: 0.3, fast: 0.6, rough: 0.7 },
  leaves: { colors: ['#c4661f', '#d9a02e', '#8c3f1c', '#a9892f', '#b5421f'], size: 0.062, long: 1.6, wide: u => Math.sin(Math.PI * u) ** 1.15, bend: 0.3, fold: 0.22, many: 150, lies: 0.45, fast: 0.8, rough: 0.75 },
  confetti: { colors: ['#e4453a', '#f2b632', '#3a8fd6', '#46a35a', '#b45fc4', '#f4f1ea', '#f07fa8'], size: 0.021, long: 1.7, wide: () => 1, bend: 0.4, fold: 0, many: 520, lies: 0.35, fast: 0.9, rough: 0.5 },
  feathers: { colors: ['#ffffff', '#f3efe6', '#e6e1d6'], size: 0.034, long: 3.6, wide: u => Math.min(1, 5 * u) * (1 - 0.75 * u ** 3) * (u > 0.94 ? (1 - u) / 0.06 : 1), bend: 0.45, fold: 0.18, many: 120, lies: 0.4, fast: 0.35, rough: 0.9 },
  paper: { colors: ['#f7f4ec', '#fdfcf8', '#efe9db'], size: 0.21, long: 1.41, wide: () => 1, bend: 0.28, fold: 0.03, many: 46, lies: 0.4, fast: 0.7, rough: 0.8 },
  money: { colors: ['#9db58f', '#b3c4a1', '#8aa77f'], size: 0.068, long: 2.35, wide: () => 1, bend: 0.3, fold: 0.04, many: 150, lies: 0.35, fast: 0.8, rough: 0.8 },
  bubbles: { colors: ['#ffffff'], size: 0.055, long: 1, wide: () => 1, bend: 0, fold: 0, many: 60, lies: 0, fast: -0.22, rough: 0.02 },
  sparkles: { colors: ['#ffe7a1', '#fff7dc', '#ffd36b'], size: 0.012, long: 1, wide: () => 1, bend: 0, fold: 0, many: 260, lies: 0, fast: 0.05, rough: 0.4 },
};
const SAID: [Fluttered, RegExp][] = [['petals', /petal|blossom/], ['confetti', /confetti|streamer|ticker ?tape/], ['money', /money|bank ?notes?|dollar|bills\b|cash/], ['feathers', /feather|\bdown\b/], ['bubbles', /bubble/], ['sparkles', /sparkle|glitter|glint|fairy ?dust|pixie|star ?dust|magic|fire ?fl(?:y|ies)|glow ?worm|twinkl/], ['leaves', /\bleaf\b|leaves|foliage/], ['paper', /paper|\bpages?\b|letters\b|sheets\b|documents/]];
/** What a word for something the air carries means; null when it is none. */
export const fluttered = (kind: unknown): Fluttered | null => (typeof kind === 'string' ? SAID.find(([, r]) => r.test(kind.toLowerCase().replace(/[-_]+/g, ' ')))?.[0] ?? null : null);

/** One piece: a strip with its middle line, bent. As long as `long` and one wide, about its own middle. */
function piece(k: Kind): THREE.BufferGeometry {
  const n = k.bend ? 6 : 1, P: number[] = [], I: number[] = []; for (let i = 0; i <= n; i++) { const u = i / n, w = Math.max(0.02, k.wide(u)) / 2, y = (u - 0.5) * k.long, z = k.bend * k.long * ((2 * u - 1) ** 2 - 0.33) * 0.5; P.push(-w, y, z + k.fold * w, 0, y, z, w, y, z + k.fold * w); if (i) { const a = 3 * (i - 1), b = 3 * i; I.push(a, a + 1, b + 1, a, b + 1, b, a + 1, a + 2, b + 2, a + 1, b + 2, b + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export interface Flutter { mesh: THREE.InstancedMesh; /** Seconds until it is again as it was. */ round: number; at(t: number): void }
export function flutter(where: string, kind: Fluttered, spec: FlutterSpec, seed: number): Flutter {
  const g = spec && typeof spec === 'object' ? spec : {}, K = KINDS[kind], num = (what: string, x: unknown, lo: number, hi: number, d: number): number => { if (typeof x !== 'number' || !Number.isFinite(x)) return d; const v = Math.max(lo, Math.min(hi, x)); if (v !== x) mended(`${where} ${what} is from ${lo} to ${hi} and was ${brief(x)}; ${v} is used`); return v; };
  // Given a place up in the air, it comes from there and falls to the ground under it.
  const from = [Number(g.at?.[0]) || 0, Number(g.at?.[1]) || 0, Number(g.at?.[2]) || 0], up = K.fast > 0.1 && from[1] > 0.6 ? from[1] : 0, foot = up ? 0 : from[1], high = up || num('height', g.height, 0.05, 40, 2.4), gone = typeof g.drift === 'number' ? [g.drift, 0] : Array.isArray(g.drift) ? [Number(g.drift[0]) || 0, Number(g.drift[g.drift.length - 1]) || 0] : [0, 0], wide = num('width', g.width, 0.05, 80, 2.8), thick = num('thick', g.thick, 0, 1, 0.5), deep = Math.min(wide, 0.35 * wide + 2.5);
  const small = Math.max(0.2, Math.min(1, Math.max(wide, high) / 1.2)), size = num('size', g.size, 0.0005, 1.5, K.size * small), room = Math.min(3, Math.max(0.5, Math.sqrt((wide * high) / 6.7))), n = Math.max(6, Math.round(K.many * (0.15 + 1.7 * thick ** 1.4) * room)), rnd = seeded(seed * 211 + 31 + FLUTTERS.indexOf(kind));
  const said = [g.color].flat().filter((c): c is string => typeof c === 'string' && c.length > 0), tints = (said.length ? said : K.colors).map(c => new THREE.Color(c));
  const shape = kind === 'bubbles' ? new THREE.SphereGeometry(0.5, 20, 14) : kind === 'sparkles' ? new THREE.OctahedronGeometry(0.5, 0) : piece(K);
  const m = kind === 'bubbles' ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, roughness: 0.02, metalness: 0, iridescence: 1, iridescenceIOR: 1.35, iridescenceThicknessRange: [180, 520], specularIntensity: 1, envMapIntensity: 2.2, depthWrite: false }) : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: K.rough, metalness: 0, side: THREE.DoubleSide, ...(kind === 'sparkles' ? { emissive: tints[0].clone(), emissiveIntensity: 5 } : {}) });
  const mesh = new THREE.InstancedMesh(shape, m, n), own = Array.from({ length: n }, (_, i) => {
    // Thicker towards the middle; what lies on the ground lies a little further out than what is still in the air.
    const lies = rnd() < K.lies && foot < 0.02, a = 2 * Math.PI * rnd(), r = (lies ? 0.62 : 0.5) * Math.pow(rnd(), 0.62); const t = tints[Math.floor(rnd() * tints.length)]; mesh.setColorAt(i, t.clone().multiplyScalar(0.86 + 0.2 * rnd()));
    return { lies, x: Math.cos(a) * r * wide, z: Math.sin(a) * r * deep, u: rnd(), size: size * (kind === 'bubbles' ? 0.35 + 1.5 * rnd() ** 2.4 : kind === 'sparkles' ? 0.4 + 1.3 * rnd() ** 2 : 0.75 + 0.5 * rnd()), yaw: 6.2832 * rnd(), tip: (rnd() - 0.5) * 2.4, roll: 6.2832 * rnd(), turns: 1 + Math.floor(3 * rnd()), sway: (0.3 + 0.7 * rnd()) * Math.min(0.3, 0.12 * wide), beat: 2 + Math.floor(3 * rnd()), flip: rnd() < 0.5 ? -1 : 1 };
  });
  const M = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), seconds = kind === 'sparkles' ? 4 : Math.max(2, Math.min(24, high / Math.abs(K.fast))), T = 2 * Math.PI;
  const pose = (t: number): void => {
    const c = t / seconds; own.forEach((o, i) => {
      if (o.lies) { p.set(o.x + gone[0], foot + 0.004 + 0.12 * o.size, o.z + gone[1]); e.set(-Math.PI / 2 + 0.16 * o.tip, 0, o.yaw, 'YXZ'); s.setScalar(o.size); }
      else if (kind === 'sparkles') { const k = 0.5 + 0.5 * Math.sin(T * (o.beat * c + o.u)); p.set(o.x, foot + high * (((i * 0.618) % 1) * 0.96 + 0.02), o.z); e.set(o.tip, o.yaw, o.roll); s.setScalar(o.size * (0.25 + 1.1 * k * k)); }
      else {
        const u = (((o.u + (K.fast > 0 ? -c : c)) % 1) + 1) % 1, w = T * (o.beat * c + o.u); p.set(o.x + o.sway * Math.sin(w) + gone[0] * (K.fast > 0 ? 1 - u : u), foot + 0.01 + high * u, o.z + 0.6 * o.sway * Math.cos(w) + gone[1] * (K.fast > 0 ? 1 - u : u)); const rise = K.fast < 0 ? Math.min(1, 5 * u) * Math.min(1, 8 * (1 - u)) : 1;
        if (kind === 'bubbles') e.set(0, o.yaw, 0); else e.set(o.tip + 0.7 * Math.sin(w), o.yaw + 0.5 * Math.cos(w), o.roll + o.flip * T * o.turns * c); s.setScalar(o.size * rise);
      }
      mesh.setMatrixAt(i, M.compose(p, q.setFromEuler(e), s));
    }); mesh.instanceMatrix.needsUpdate = true;
  };
  pose(0); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.position.set(from[0], 0, from[2]); mesh.frustumCulled = false; mesh.castShadow = kind !== 'bubbles' && kind !== 'sparkles'; mesh.receiveShadow = kind !== 'bubbles' && kind !== 'sparkles'; mesh.frustumCulled = false; mesh.computeBoundingBox(); mesh.computeBoundingSphere();
  return { mesh, round: seconds, at: pose };
}
