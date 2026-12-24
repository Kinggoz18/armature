// The SDK: parts, shapes, materials, assemblies, anchors and
// relations, reached through the context a program already receives:
//   export default async function (arm) {
//     const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk;
//   }
// Everything it builds is an ordinary three.js mesh or group, so the sense and every gate apply.
import { feeler } from './feel.ts';
import { flatPlace } from './footing.ts';
import { figured, isFigure } from './figured.ts';
import type { StuffSpec } from './things/stuff.ts';
import { aircraftGoes, boatGoes, partsGo, vehicleGoes } from './going.ts';
import * as THREE from 'three';
import type { Arm, OrbitRange } from './arm.ts';
import { solveLayout, type Relation, type SolveReport } from './solve.ts';
import { MotionSystem, type Ease, type Loop, type PoseValues } from './motion.ts';
import { bakePhysics, bakeMover, type BodySpec } from './bake.ts';
import { Ledger } from './claims.ts';
import { Meter, meshesUnder } from './meter.ts';
import { FRAMINGS, defaultPose, solveShot, subjectOf, subjectLabel, measureShot, type Framing, type ShotSpec, type ShotTerms, type Axis, type View, type Crop, fovFor } from './shot.ts';
import { makeRig, placeRig, balanceRig, prepareRig, solveExposure, relieveClipping, RATIOS, type Rig, type RigKind, type Mood, type Contrast, type ExposureSpec, type ExposureView } from './light.ts';
import { solveParams, sweep, metricText, viewMetric, type Param, type Objective, type MetricSpec, type MetricName } from './params.ts';
import { liveRelations } from './solve.ts';
import { makePicture, type Picture, type PictureOptions } from './picture.ts';
import { densePlaces, Near, outline, sightOf } from './dense.ts';
import { makeGeo, provenance, levelsOf, manifoldUsed, PartLOD, READY, lighter, type Geo, type FinishOptions } from './geo/index.ts';
import { TIER_LIMITS, type Tier } from '../shared/tiers.ts';
import { restamp, options, oneOf } from './geo/check.ts';
import { mended, quiet as hushed, brief, nearest, asPoint, hued, itself } from './mend.ts';
import { makeFigure, POSES, type FigureOptions } from './figure.ts';
import type { Develop } from './darkroom.ts';
import { isVapour, vapour, type SmokeSpec } from './vapour.ts';
import { spray, sprayed } from './spray.ts';
import { asFinned, boneless, legless, postOf, warmBlooded, beast, carry, fleece, sleek, hide, jelly, type BeastSpec, type Piece as BodyPiece } from './life/index.ts';
import { Nature, type LandSpec, type Land, type TreesSpec, type RocksSpec, type PlantsSpec, type Grown, type Branch, type BranchSpec, type Flower, type FlowerSpec } from './nature/index.ts';
import { coverWord, type CoverKind } from './nature/covers.ts';
import { lieOf, type Lie } from './nature/lying.ts';
import { byAnother, makePlaces, type Places } from './places/index.ts';
import { handy, human, implement, ridden, sense, worldOf, type HumanSpec, type Round } from './people/index.ts';
import * as PeopleDoor from './people/index.ts'; import * as LifeDoor from './life/index.ts';
import { aircraft, asSaid, boat, draggedUp, letIn, offStand, pullsOf, thing, toldOf, vehicle, type AircraftSpec, type BoatSpec, type ThingSpec, type VehicleSpec, type Built } from './things/index.ts';
import { berth, watersOf, type Hulk, type Waters } from './things/afloat.ts';
import { sizeBird, birdSaid, fishSaid, insectSaid, holdOn, aimHead, buildBird, footing, groundUnder, liftOver, buildFish, buildSchool, makeSea, padsOf, coralsOf, coralSkin, littleFish, leavesBehind, SEASONS, type Season, type Bed, sizeInsect, jointedAs, jointedIn, asJointed, type InsectSpec, type BirdSpec, type FishSpec, type SeaOptions, BIRD_MOVES, FISH_MOVES, INSECT_MOVES, INSECT_MOVE_LIKE, borne, FISH_MOVE_LIKE, BIRD_MOVE_LIKE, builtIn, inAir, kindOf, type Mover } from './wings/index.ts';
import { loadPerson, type PersonOptions } from './person.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isBackdropMesh } from './sense.ts';
import { mirrorWater } from './water.ts';
import { surface, isSurface, farGround, metricUV, SURFACES, type SurfaceOptions } from './surface.ts';
import { inMetres } from './things/counted.ts';
import { settled, takesUp, type Lends } from './things/takes.ts';
import { lying, standsIn } from './things/lies.ts';
import { flutter, fluttered } from './flutter.ts';
import { shine, shines, type ShineSpec } from './flame.ts';
import { planet as makeWorld, worldOf as worldWord, type Planet, type PlanetSpec } from './planet.ts';
import { apart, endOf, heldBy, MOUTH, pairsIn, personAsks, sideOf, touching, type Contact } from './touch.ts';
import { afterWhom, single, saidOf, aloft, WATER as IN_WATER, GROUND, VIEWER, falseOf, meanings, workplace, goingParts, restsOn, upOn, tops, type Around, type Meant, type Named } from './meant.ts';
import { shift } from './replay.ts';
import { COUNTRY, KIN, HORIZON, WATER, SCATTER, LIVES, GROWN, SOFT, WHOLE, STREWN, LAID, wholeOf } from './marks.ts';
import { soak } from './wet.ts';
import { FLIES } from './apart.ts';
import { makeStudio, fitStudio, removeStudio, type Studio, type StudioOptions } from './studio.ts';
import { ROUND, WIND, calm, cloudsGo, setMoment, windOf } from './wind.ts';
import { ofMars, weatherOf, makeOutdoor, showInSky, showsOf, hazeToSky, castShadows, fitOutdoor, removeOutdoor, sceneBox, TIMES_OF_DAY, type Outdoor, type OutdoorOptions } from './outdoor.ts';

const deg = THREE.MathUtils.degToRad;
const fail = (msg: string): never => { throw new Error(msg); };
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** Words for how much there is of a thing, which do not name it: a bunch of fish is fish. */
const SOME = /^(bunch|pile|stack|heap|group|set|pair|bundle|cluster|school|flock|herd|row|handful)$/;
/** What was passed, in a few words: an object is shown as its keys, since [object Object] says nothing. */
const got = (x: unknown): string => (x === undefined ? 'nothing' : x === null ? 'null' : Array.isArray(x) ? `an array of ${x.length}` : typeof x === 'object' ? `an object { ${Object.keys(x as object).slice(0, 4).join(', ').replace(/[^\x20-\x7e]/g, '?').slice(0, 60)} } (pass plain numbers, in order)` : typeof x === 'string' ? `the text "${x.replace(/[^\x20-\x7e]/g, '?').slice(0, 24)}"` : String(x));
const num = (x: unknown, what: string): number => (typeof x === 'number' && Number.isFinite(x) ? x : fail(`${what} must be a finite number, got ${got(x)}`));
/** A segment count: a whole number in range. A fraction here is nearly always a size passed one argument too late. */
const seg = (x: unknown, what: string, min = 3): number => { if (typeof x !== 'number' || !Number.isFinite(x) || (x > 0 && x < 1)) fail(`${what} must be a whole number from ${min} to 256, got ${got(x)}; check the order of the arguments`); const k = Math.max(min, Math.min(256, Math.round(x as number))); if (k !== x) mended(`${what} is a whole number from ${min} to 256 and was ${brief(x as number)}; ${k} is used`); return k; };
const pos = (x: unknown, what: string): number => { const v = num(x, what); if (v > 0) return v; const k = Math.max(1e-4, -v); mended(`${what} is more than 0 and was ${brief(v)}; ${brief(k)} is used`); return k; };
/** The options a call takes. One it does not have is left out and said: ignored in silence, { position: ... } left parts at the origin. */
const only = <T extends object>(where: string, opts: T | undefined, allowed: string[]): T => options<T>(where, opts, allowed);
/** Kept to a range, and said when it was outside. */
const within = (x: unknown, what: string, lo: number, hi: number): number => { const v = num(x, what), k = Math.max(lo, Math.min(hi, v)); if (k !== v) mended(`${what} is from ${lo} to ${hi} and was ${brief(v)}; ${k} is used`); return k; };
/** What a material is also called, and what there is for it. */
const LIKE: Record<string, string> = { wood: 'oak', timber: 'oak', pine: 'oak', mahogany: 'walnut', teak: 'walnut', gold: 'brass', bronze: 'brass', copper: 'brass', iron: 'steel', metal: 'steel', chrome: 'steel', silver: 'steel', aluminium: 'steel', aluminum: 'steel', stainless: 'steel', 'stainless-steel': 'steel', plastic: 'plastic-white', black: 'plastic-black', rubber: 'plastic-black', stone: 'concrete', cement: 'concrete', cloth: 'fabric', textile: 'fabric', porcelain: 'ceramic', china: 'ceramic', card: 'paper', cardboard: 'paper', wall: 'plaster' };

/** Shapes, in metres, centred on their own bounding box. */
export const shapes = {
  box: (w: number, h: number, d: number) => new THREE.BoxGeometry(pos(w, 'box width'), pos(h, 'box height'), pos(d, 'box depth')),
  cylinder: (radius: number, height: number, segments = 32) => new THREE.CylinderGeometry(pos(radius, 'cylinder radius'), radius, pos(height, 'cylinder height'), seg(segments, 'cylinder segments')),
  /** A cylinder with different radii at the top and bottom (a lampshade, a cup). */
  frustum: (radiusTop: number, radiusBottom: number, height: number, segments = 32) => new THREE.CylinderGeometry(num(radiusTop, 'top radius'), num(radiusBottom, 'bottom radius'), pos(height, 'frustum height'), seg(segments, 'frustum segments')),
  cone: (radius: number, height: number, segments = 32) => new THREE.ConeGeometry(pos(radius, 'cone radius'), pos(height, 'cone height'), seg(segments, 'cone segments')),
  sphere: (radius: number, segments = 32) => new THREE.SphereGeometry(pos(radius, 'sphere radius'), seg(segments, 'sphere segments'), Math.max(8, segments >> 1)),
  capsule: (radius: number, length: number) => new THREE.CapsuleGeometry(pos(radius, 'capsule radius'), pos(length, 'capsule length'), 8, 16),
  torus: (radius: number, tube: number) => new THREE.TorusGeometry(pos(radius, 'torus radius'), pos(tube, 'torus tube'), 16, 48),
  /** Revolve a profile of [radius, height] points about +Y (a vase, a bowl, a bottle). */
  lathe: (profile: [number, number][], segments = 48) => {
    if (!Array.isArray(profile) || profile.length < 2) fail('lathe needs at least two [radius, height] points');
    const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(num(r, 'lathe radius'), num(h, 'lathe height'))), segments);
    g.computeBoundingBox(); g.translate(0, -(g.boundingBox!.min.y + g.boundingBox!.max.y) / 2, 0); return g;
  },
  /** Extrude a 2D outline of [x, y] points by `depth` along +Z, centred. */
  extrude: (outline: [number, number][], depth: number) => {
    if (!Array.isArray(outline) || outline.length < 3) fail('extrude needs at least three [x, y] points');
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(num(x, 'outline x'), num(y, 'outline y')))), { depth: pos(depth, 'extrude depth'), bevelEnabled: false });
    g.computeBoundingBox(); const c = g.boundingBox!.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); return g;
  },
};

/** Material presets (physically based, roughness and metalness by eye; guesses). */
const PRESETS: Record<string, THREE.MeshStandardMaterialParameters> = {
  oak: { color: 0xa0784a, roughness: 0.6 }, walnut: { color: 0x5c3b24, roughness: 0.55 }, pine: { color: 0xc9a36b, roughness: 0.65 },
  steel: { color: 0x9aa0a6, roughness: 0.35, metalness: 1 }, brass: { color: 0xc9a14a, roughness: 0.3, metalness: 1 }, chrome: { color: 0xe8e8e8, roughness: 0.08, metalness: 1 },
  'plastic-black': { color: 0x1c1c1e, roughness: 0.4 }, 'plastic-white': { color: 0xf2f2f0, roughness: 0.4 }, rubber: { color: 0x222222, roughness: 0.9 },
  'fabric-grey': { color: 0x7d8085, roughness: 0.95 }, 'fabric-blue': { color: 0x3c5a8c, roughness: 0.95 }, leather: { color: 0x6b3a22, roughness: 0.5 },
  concrete: { color: 0x9b9b96, roughness: 0.9 }, marble: { color: 0xe9e6e0, roughness: 0.2 }, ceramic: { color: 0xf4f1ea, roughness: 0.25 },
  glass: { color: 0xd8e6ef, roughness: 0.05, transparent: true, opacity: 0.35 }, paper: { color: 0xf7f5ef, roughness: 0.85 }, plaster: { color: 0xe6e1d8, roughness: 0.85 },
};
type MaterialOptions = { color?: THREE.ColorRepresentation; roughness?: number; metalness?: number; emissive?: THREE.ColorRepresentation; opacity?: number } & Omit<Partial<THREE.MeshPhysicalMaterialParameters>, 'color' | 'emissive'>;
const PHYSICAL = new Set(['clearcoat', 'clearcoatRoughness', 'clearcoatNormalMap', 'transmission', 'thickness', 'ior', 'sheen', 'sheenColor', 'sheenRoughness', 'iridescence', 'iridescenceIOR', 'anisotropy', 'anisotropyRotation', 'specularIntensity', 'specularColor', 'attenuationColor', 'attenuationDistance', 'dispersion', 'reflectivity']);
export const mat = {
  /** The names three.js programmers reach for. */
  standard: (p: MaterialOptions = {}) => mat.pbr(p), physical: (p: MaterialOptions = {}) => mat.pbr(p), lambert: (p: MaterialOptions = {}) => mat.pbr({ roughness: 0.95, ...p }), phong: (p: MaterialOptions = {}) => mat.pbr({ roughness: 0.4, ...p }), basic: (p: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial(p),
  preset: (name: string) => {
    if (PRESETS[name]) return new THREE.MeshStandardMaterial(PRESETS[name]);
    const all = Object.keys(PRESETS), said = String(name).toLowerCase().trim().replace(/[\s_]+/g, '-'), like = PRESETS[LIKE[said] ?? ''] ? LIKE[said] : nearest(said, all) ?? fail(`unknown material preset "${name}"; use one of ${all.join(', ')}, or mat.pbr({ color, roughness, metalness })`);
    mended(`mat.preset: there is no "${String(name).slice(0, 40)}"; "${like}" is used (there are ${all.join(', ')}; any other is mat.pbr({ color, roughness, metalness }))`); return new THREE.MeshStandardMaterial(PRESETS[like]);
  },
  /** Any of three.js's own properties; one that only the physical material has (clearcoat, transmission, sheen) makes it that. */
  pbr: (p: MaterialOptions = {}): THREE.MeshStandardMaterial => {
    const { opacity, ...rest } = (p && typeof p === 'object' ? p : { color: p as THREE.ColorRepresentation }) as MaterialOptions, m = Object.keys(rest).some(k => PHYSICAL.has(k)) ? new THREE.MeshPhysicalMaterial() : new THREE.MeshStandardMaterial(), known: Record<string, unknown> = {}, over: string[] = [];
    for (const [k, v] of Object.entries(rest)) if (v !== undefined) { if (k in m) known[k] = v; else over.push(k); } if (over.length) mended(`mat.pbr: ${over.map(k => `"${k.slice(0, 30)}"`).join(', ')} is no property of a material and is left out`);
    m.setValues({ color: 0xcccccc, roughness: 0.6, metalness: 0, ...known, ...(opacity === undefined ? {} : { opacity, transparent: rest.transparent ?? opacity < 1 }) }); return m;
  },
  presets: () => Object.keys(PRESETS),
};

export interface PartOptions {
  /** Starting position in metres; the solver starts from it (the model's guess). */
  at?: [number, number, number];
  /** Turn about +Y, in degrees. */
  yaw?: number;
  /** Keep it where it is: the solver never moves it. */
  fixed?: boolean;
  /** For geometry from geo.*: options for the finishing pass (normals, uv, tangents, lod), or false to skip it. */
  finish?: false | FinishOptions;
}

/** The part contract: what the program says it will build, checked when it has. */
export interface PlanPart { id: string; size: [number, number, number]; tolerance: number; material?: string; finish?: string; rounded?: boolean; attach?: { to: string; at: string } }
export interface Plan { parts: PlanPart[]; symmetry: { parts: string[]; axis: 'x' | 'y' | 'z'; kind: 'rotational' | 'mirror' }[] }
const normalId = (id: unknown) => String(id ?? '').trim().toLowerCase().replace(/\s+/g, '-');
const ID = /^[a-z0-9][a-z0-9._~-]{0,47}$/;

/** Named points on a part's or group's box, in its own frame: centre; the six face centres top,
 * bottom, left (-X), right (+X), back (-Z), front (+Z); edges such as 'top-edge:+z'; corners such
 * as 'bottom-corner:-x-z'; and custom sockets. */
export function anchorPoint(o: THREE.Object3D, name: string): THREE.Vector3 {
  const sockets = o.userData.armatureSockets as Record<string, [number, number, number]> | undefined;
  if (sockets?.[name]) return new THREE.Vector3(...sockets[name]);
  const box = localBox(o), c = box.getCenter(new THREE.Vector3());
  const face: Record<string, [number, number]> = { top: [1, 1], bottom: [1, -1], right: [0, 1], left: [0, -1], front: [2, 1], back: [2, -1] };
  const at = (axis: number, sign: number, p: THREE.Vector3) => p.setComponent(axis, sign > 0 ? box.max.getComponent(axis) : box.min.getComponent(axis));
  if (name === 'center' || name === 'centre') return c;
  if (face[name]) return at(face[name][0], face[name][1], c.clone());
  const m = /^(top|bottom|left|right|front|back)-(edge|corner):((?:[+-][xyz]){1,2})$/.exec(name);
  if (m) {
    const p = at(face[m[1]][0], face[m[1]][1], c.clone());
    const parts = m[3].match(/[+-][xyz]/g)!;
    if ((m[2] === 'edge') !== (parts.length === 1)) fail(`anchor "${name}": an edge names one axis (top-edge:+z), a corner two (bottom-corner:-x-z)`);
    for (const s of parts) { const axis = 'xyz'.indexOf(s[1]); if (axis === face[m[1]][0]) fail(`anchor "${name}": ${s} is the face's own axis`); at(axis, s[0] === '+' ? 1 : -1, p); }
    return p;
  }
  return fail(`unknown anchor "${name}" on ${o.name}; use center, top, bottom, left, right, front, back, an edge such as top-edge:+z, a corner such as bottom-corner:-x-z${sockets ? `, or a socket: ${Object.keys(sockets).join(', ')}` : ''}`);
}

/** The box of an object in its own frame (children included, in the object's frame). */
export function localBox(o: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  o.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(o.matrixWorld).invert();
  o.traverse(c => {
    const g = (c as THREE.Mesh).geometry; if (!g) return;
    if (!g.boundingBox) g.computeBoundingBox();
    box.union(g.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld)));
  });
  return box;
}

const world = (o: THREE.Object3D, p: THREE.Vector3) => { o.updateMatrixWorld(true); return p.clone().applyMatrix4(o.matrixWorld); };

/** Values the harness solved and measured in its own run, replayed by an export instead of being
 * searched for again: the search reads pixels, which differ a little between
 * graphics cards, and an export must show what the harness checked. */
export interface Frozen {
  /** Addresses of the files the program loaded from the harness (a base body): an export carries them. */
  assets?: string[];
  seed: number;
  params: Record<string, number>;
  cameras: Record<string, { position: number[]; quaternion: number[]; fov?: number; near?: number; far?: number; zoom?: number; aim?: number[] }>;
  lights: { intensity: number; color: number; position: number[]; target?: number[]; ground?: number }[];
  renderer: { toneMapping: number; exposure: number };
  /** The size of the reference picture the program was run with: picture() places things by its shape. */
  reference?: { width: number; height: number } | null;
  physics: boolean;
  /** Whether the program used the solid kernel (geo booleans, rounding, SDF): an export carries it only then. */
  solids?: boolean;
  /** The describing calls that were made when the scene was, by the program or by the kit: an export takes along what they need. */
  calls?: string[];
  /** How the scene was asked for, where the kit goes by it: described and not modelled, what it is of where it is to move, and the shape of the picture. */
  described?: boolean; goes?: string | null; shape?: number;
  /** What the harness put right after the program had run (assist.ts): replayed by an export. */
  /** What was drawn coarser, as fine as the picture shows it (thin.ts). */ thinned?: { path: number[]; error: number }[];
  moved?: { path: number[]; by: [number, number, number] }[]; /** The camera the harness placed: its own lens holds, not that of the picture() it was made by, and it is turned about what it looks at now. */ refit?: { camera: string; orbit?: OrbitRange }; grade?: { saturation: number; contrast: number; gain?: [number, number, number] } | null; /** How strong the darkening where things meet is (creases.ts). */ creases?: number; batch?: boolean; /** Strewn things that gave up their shadows (places in the scene tree). */ unshadowed?: number[][]; background?: string;
  /** Whether the program reached for arm.sdk.geo at all: an export carries the geometry helpers only then. */
  geo?: boolean;
}

const hash01 = (i: number, k: number) => { let h = Math.imul(i + 1, 374761393) ^ Math.imul(k + 1, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** The height and steepness of a mesh under a point, from above. Its triangles are put in a grid once. */
export function heightOn(mesh: THREE.Mesh): (x: number, z: number) => { y: number; slope: number } | null {
  mesh.updateWorldMatrix(true, false); const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone(); g.applyMatrix4(mesh.matrixWorld); g.computeBoundingBox();
  const P = g.getAttribute('position').array, b = g.boundingBox!, n = Math.max(1, Math.min(400, Math.round(Math.sqrt(P.length / 18)))), w = (b.max.x - b.min.x || 1) / n, d = (b.max.z - b.min.z || 1) / n, cells: number[][] = Array.from({ length: n * n }, () => []);
  const at = (v: number, lo: number, s: number) => Math.max(0, Math.min(n - 1, Math.floor((v - lo) / s)));
  for (let t = 0; t < P.length; t += 9) { const xs = [P[t], P[t + 3], P[t + 6]], zs = [P[t + 2], P[t + 5], P[t + 8]]; for (let i = at(Math.min(...xs), b.min.x, w); i <= at(Math.max(...xs), b.min.x, w); i++) for (let j = at(Math.min(...zs), b.min.z, d); j <= at(Math.max(...zs), b.min.z, d); j++) cells[i + n * j].push(t); }
  return (x, z) => {
    if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z) return null; let best: { y: number; slope: number } | null = null;
    for (const t of cells[at(x, b.min.x, w) + n * at(z, b.min.z, d)]) {
      const ax = P[t], az = P[t + 2], bx = P[t + 3] - ax, bz = P[t + 5] - az, cx = P[t + 6] - ax, cz = P[t + 8] - az, det = bx * cz - cx * bz; if (Math.abs(det) < 1e-14) continue;
      const u = ((x - ax) * cz - cx * (z - az)) / det, v = (bx * (z - az) - (x - ax) * bz) / det; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const by = P[t + 4] - P[t + 1], cy = P[t + 7] - P[t + 1], y = P[t + 1] + u * by + v * cy; if (best && best.y >= y) continue;
      const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx; best = { y, slope: THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1)))) };
    }
    return best;
  };
}
/** The material for a geometry that carries colours: a copy that multiplies them in, on white where they are the colours. */
function withVertexColours(m: THREE.Material, painted: boolean, again: (s: { kind: string; opts: SurfaceOptions }) => THREE.Material): THREE.Material {
  const made = m.userData.armatureSurface as { kind: string; opts?: SurfaceOptions } | undefined, own = m as THREE.MeshStandardMaterial;
  // One that takes them already is left as it is: a copy of a material has lost whatever was written into its shader.
  if (!made && own.vertexColors && (!painted || !own.color || own.color.getHex() === 0xffffff)) return m;
  const c = (painted && made?.opts ? again({ kind: made.kind, opts: { ...made.opts, color: 0xffffff } }) : m.clone()) as THREE.MeshStandardMaterial;
  c.vertexColors = true; if (painted && !made && c.color) c.color.set(0xffffff); return c;
}

/** The SDK bound to one run. */
/** What photo() takes. */
/** What was set, in a line: things by their names, points in metres. */
const brief2 = (v: unknown, deep = 0): string => (v instanceof THREE.Object3D ? v.name : Array.isArray(v) ? `[${v.map(x => brief2(x, deep + 1)).join(', ')}]` : v && typeof v === 'object' ? (deep > 2 ? '{...}' : `{ ${Object.entries(v as object).map(([k, x]) => `${k}: ${brief2(x, deep + 1)}`).join(', ')} }`) : typeof v === 'number' ? String(+v.toFixed(2)) : typeof v === 'string' ? `'${v.slice(0, 40)}'` : String(v));
export interface PhotoOptions { of?: unknown; /** The same, for a program that says it as shot() does. */ subject?: unknown; /** The share of the picture it fills. */ fill?: number; lens?: number; /** Degrees the viewer walks round it, to the right; or the side of it that is to be seen, whichever way it faces: 'front', 'left', 'right', 'side', 'behind'. */ side?: number | string; height?: View; /** Where in the picture its middle is: across and down, 0 to 1. */ at?: [number, number]; /** Go along with what travels (true when it goes far), or stay and see it come and go. */ follow?: boolean; /** A head and shoulders, or a half figure, of somebody: the picture's lower edge cuts them. */ crop?: 'bust' | 'half'; /** What touches what, "cook right hand > ladle", "ladle > pot inside": made so (touch.ts). */ touches?: unknown; /** What is to be so in it, one short sentence each: "cup on table", "girl holds kite" (meant.ts). */ shows?: unknown ; /** What goes on, in the sentences of whoever asked and of the plan: made so where it can be, like what is said under shows, and not taken amiss where it cannot. */ story?: string | string[] }
/** Parts of a thing that stand by themselves; every other sits on one of these, or on the ground where that is said. */
const BODY_PART = /^(case|box|vessel|turned|cylinder|cast|tube|ball|sphere|frame|sheet|soundbox|bag|heap|slice|)$/i;
/** Ground that is laid and not grown. */
/** Air that has something in it, by its names: a mist among leaves is a mist. */
const VAPOURS = /steam|smoke|breath|mist|fog|dust|vapou?r|haze/i;
const PAVED = /^(pav(ing|ement|ed)|side ?walk|cobble(d|s|stones?)?|setts?|flag(stone)?s?|asphalt|tarmac|concrete|bricks?|road|street|plaza)$/i;
/** What a sentence says of somebody who lives, as changes to what the call that makes them was given: people/sense.ts and life/said.ts know their own words. */
type AsSaid = (text: string, spec: Record<string, unknown>) => Record<string, unknown> | null;
/** Whether words for a pose are one of the whole body: a leap, a spin, a slip. */
const wholeBody = (x: unknown): boolean => typeof x === 'string' && !!(PeopleDoor as { featOf?: (t: string) => unknown }).featOf?.(x), without = (spec: Record<string, unknown>, keys: string[]): Record<string, unknown> => Object.fromEntries(Object.entries(spec).filter(([k]) => !keys.includes(k)));
const personAsSaid: AsSaid = (text, spec) => (PeopleDoor as { asSaid?: AsSaid }).asSaid?.(text, spec) ?? null, beastAsSaid = (kind: 'body' | 'bird' | 'fish' | 'insect', text: string, spec: Record<string, unknown>): Record<string, unknown> | null => (LifeDoor as { asSaid?: (k: string, ...a: Parameters<AsSaid>) => ReturnType<AsSaid> }).asSaid?.(kind, text, spec) ?? null;
/** The level most of the feelers met: between two planks the middle one falls through, and at the edge of a pickup's bed one of them meets the roof of its cab. */
const mostMet = (tops: number[]): number => { const met = (v: number) => tops.filter(q => Math.abs(q - v) < 0.02).length; return [...tops].sort((p, q) => met(q) - met(p) || q - p)[0]; };
/** Light of its own in what lives: a jellyfish, a ghost, a star. */
/** What nobody can climb or cling to: leaves, grass, what is strewn. The wood of a tree is no such thing, though it grew. */
const notWood = (m: THREE.Mesh): boolean => isBackdropMesh(m) || SOFT.has(m) || (GROWN.has(m) ? !/wood|trunk|stem|bark/.test(m.name) : SCATTER.has(m));
/** Whether somebody asked for is a figure made of something (life/manikin.ts). An export that has no animals in it leaves that out. */
const madeAs = (id: string, spec: unknown, person = false): LifeDoor.Manikin | null => { const f = (LifeDoor as { manikinOf?: typeof LifeDoor.manikinOf & { missing?: boolean } }).manikinOf; return f && !f.missing && (spec === undefined || (spec && typeof spec === 'object')) ? f(id, (spec ?? {}) as Record<string, unknown>, person) : null; };
/** The parts of a thing that bear it, and not the leaves on them. */
const firm = (o: THREE.Object3D): THREE.Mesh[] => { const all: THREE.Mesh[] = []; o.traverse(q => { const m = q as THREE.Mesh; if (m.isMesh && m.geometry?.getAttribute('position')) all.push(m); }); const l = all.filter(m => !SOFT.has(m) && !/lea(?:f|ves)|needle|blossom|flower|moss|fruit/.test(m.name)); return l.length ? l : all; };
/** What somebody was given to hold: one thing or several. */
const held3 = (x: unknown): THREE.Object3D[] => (Array.isArray(x) ? x : [x]).filter((o): o is THREE.Object3D => !!(o as THREE.Object3D | null)?.isObject3D);
const aglow = (m: THREE.Material, glow: unknown, own: unknown): void => { if (glow === undefined || glow === null || glow === false || glow === 0 || !('emissive' in m)) return; const q = m as THREE.MeshStandardMaterial, g = typeof glow === 'object' ? glow as { color?: unknown; strength?: unknown } : { color: typeof glow === 'string' ? glow : undefined, strength: typeof glow === 'number' ? glow : undefined }; q.emissive = new THREE.Color(String(g.color ?? (typeof own === 'string' ? own : '#9ad8ff'))); q.emissiveIntensity = Math.min(4, Math.max(0.05, typeof g.strength === 'number' ? g.strength : 0.75)); };
/** What is smaller than a tenth of a millimetre on a mouse is made that thick, and nobody is told. */
const finest = <T extends { r?: unknown }>(m: T): T => { if (m.r === undefined) return m; const up = (x: unknown): unknown => (Array.isArray(x) ? x.map(up) : typeof x === 'number' ? Math.max(0.000101, x) : x); return { ...m, r: up(m.r) }; };
export class Kit {
  readonly shapes = shapes;
  /** Materials: presets and plain colours, and surfaces that carry a pattern and relief sized in metres (surface.ts). */
  readonly mat = { ...mat, surface: (kind: string, opts: SurfaceOptions = {}) => (mat.presets().includes(kind) && !SURFACES.includes(kind) ? (() => { mended(`mat.surface: "${kind}" has no pattern; it is a preset, mat.preset('${kind}'), which is used`); const m = mat.preset(kind); if (opts?.color !== undefined) m.color.set(opts.color); return m; })() : surface(kind, opts, this.arm.seed, fail)), surfaces: () => [...SURFACES] };
  /** The outdoor light, if the program asked for one. */
  outdoor: Outdoor | null = null;
  /** What the ground of look.outdoor was asked to be. */
  private groundKind: string | null = null;
  /** A street or a room makes its own place. */
  private lined = false;
  /** A street stands on ground that is paved and level; what is beyond it is still to be told. */
  private built = false;
  /** The studio, if the program asked for that. */
  lit: Studio | null = null;
  /** Relations the program declared, in order. */
  readonly relations: Relation[] = [];
  /** Attachments in the order they were made; attached objects move together in solve(). */
  readonly joints: { child: THREE.Object3D; childAnchor: string; parent: THREE.Object3D; parentAnchor: string; inset: number; gap: number }[] = [];
  readonly fixed = new Set<THREE.Object3D>();
  lastSolve: SolveReport | null = null;
  readonly arm: Arm;
  /** Set by an export's player before the program runs: solve() applies these and searches nothing. */
  frozen: Frozen | null = null;

  /** Motion: poses, timelines, animate, clips, baked physics and the mover. */
  readonly motion: MotionSystem;
  /** Claims, the exposed state, click handlers and features. */
  readonly ledger: Ledger;
  pose: (name: string, values: Record<string, PoseValues>) => void;
  timeline: (name: string) => ReturnType<MotionSystem['timeline']>;
  animate: (name: string, fn: (t: number) => void, opts?: { duration?: number; loop?: Loop; objects?: THREE.Object3D[] }) => void;
  clip: (object: THREE.Object3D, clip: THREE.AnimationClip, opts?: { loop?: Loop }) => void;
  duration: (seconds: number) => void;
  bake: { physics: (spec: { name?: string; bodies: (THREE.Object3D | BodySpec)[]; duration?: number; fps?: number }) => Promise<unknown> };
  mover: (object: THREE.Object3D, spec: { path: [number, number][]; speed?: number; name?: string; face?: boolean }) => Promise<unknown>;
  claim: Ledger['claim'];
  onClick: Ledger['onClick'];
  feature: Ledger['feature'];
  state: { define: <T extends Record<string, unknown>>(initial: T) => T };
  readonly eases: Ease[] = ['linear', 'in', 'out', 'inOut', 'smooth', 'step'];

  constructor(arm: Arm) {
    calm();
    this.arm = arm;
    const motion = (this.motion = new MotionSystem(arm.scene)), ledger = (this.ledger = new Ledger());
    motion.cameras = () => [...arm.cameras.values()].map(e => e.camera);
    this.pose = (name, values) => motion.pose(name, values);
    this.timeline = name => motion.timeline(name);
    this.animate = (name, fn, opts) => motion.animate(name, fn, opts);
    this.clip = (object, clip, opts) => motion.clip(object, clip, opts);
    this.duration = seconds => { motion.declared = pos(seconds, 'duration'); };
    this.bake = { physics: spec => bakePhysics(arm, motion, spec) };
    this.mover = (object, spec) => bakeMover(arm, motion, object, spec);
    // Whatever lives can also be made: of bronze, of oak, of painted wood (figured.ts).
    for (const k of ['body', 'bird', 'fish', 'insect', 'human'] as const) { const alive = this[k] as unknown as (id: string, spec: Record<string, unknown>) => THREE.Group; (this as unknown as Record<string, unknown>)[k] = (id: string, spec: Record<string, unknown> = {}) => (spec && typeof spec === 'object' && !((k === 'human' || k === 'body') && madeAs(String(id), spec, k === 'human')) && (isFigure(spec.made) || (typeof spec.material === 'string' && isFigure(spec.material))) ? this.figureOf(k, alive, id, spec) : k === 'human' ? alive(id, spec) : (made => { if (made?.isObject3D && spec && typeof spec === 'object' && !this.askedAs.has(made) /* the call that took it over has said how it was asked */) this.askedAs.set(made, { call: k, id: String(id), spec: { ...spec } }); return made; })(alive(id, spec))); }
    this.claim = ledger.claim; this.onClick = ledger.onClick; this.feature = ledger.feature;
    this.state = { define: initial => { if (!initial || typeof initial !== 'object') fail('state.define(object): pass the initial state object'); ledger.state = initial; return initial; } };
    // Whatever describes a thing takes its colours as numbers too.
    // The kinds of smoke() called by their own names, `fire('hearth', { at })`, and look.indoor(): what they mean is plain, and a program that stopped at them cost a whole reply.
    for (const kind of ['fire', 'flames', 'flame', 'steam', 'mist', 'fog', 'dust', 'breath', 'splash', 'sparks', 'embers', 'beam', 'jet', 'fireworks', 'petals', 'leaves', 'confetti', 'feathers', 'bubbles', 'sparkles', 'rain', 'snow', 'magic', 'tornado']) if (!(kind in this)) Object.defineProperty(this, kind, { enumerable: false, configurable: true, value: (a: unknown, b: unknown) => { let id = typeof a === 'string' ? a : kind; for (let k = 2; typeof a !== 'string' && this.ids.has(id); k++) id = `${kind}-${k}`; const g = (typeof a === 'string' ? b : a) as Record<string, unknown> | undefined; mended(`${kind}() is smoke('${id}', { kind: '${kind}', ... })`); return this.smoke(id, { ...(g && typeof g === 'object' ? g : {}), kind } as never); } });
    for (const n of ['indoor', 'indoors', 'interior', 'inside', 'room']) if (!(n in this.look)) Object.defineProperty(this.look, n, { enumerable: false, configurable: true, value: () => { this.insideSaid = true; mended(`look.${n}() is not needed: a room() brings the light of its windows and lamps`); } });
    const own = this as unknown as Record<string, (...a: unknown[]) => unknown>; for (const n of ['body', 'human', 'bird', 'fish', 'insect', 'land', 'trees', 'plants', 'rocks', 'branch', 'flower', 'building', 'street', 'fence', 'way', 'room', 'seat', 'table', 'shelf', 'bed', 'lamp', 'rug', 'hanging', 'potted', 'vehicle', 'boat', 'aircraft', 'thing', 'smoke']) { const f = own[n]; if (typeof f === 'function') own[n] = (...a) => {
      if (this.arm.goes) a = this.goingToo(n, a);
      if (n === 'thing') { const world = this.asWorld(a[0], hued(a[1])); if (world) return world; }
      const l = a.map(x => hued(x)), lies = this.liesOn(n, l), make = (): unknown => { const q = l.map(x => this.real(x)); q[1] = this.level(n, String(q[0]), this.called(q[1])); if (n === 'street' || n === 'way' || n === 'land') { const i = n === 'land' ? 0 : 1; q[i] = this.wetIn(q[i]); if (n === 'land') this.coverSaid = ((q[0] as { cover?: unknown } | undefined)?.cover as unknown[] | undefined) ?? []; } if (n === 'human') q[1] = this.handed(String(q[0]), q[1]); if (n === 'thing') q[1] = this.onOther(String(q[0]), q[1]); if (['thing', 'body', 'human', 'vehicle'].includes(n)) q[1] = this.upon(n, String(q[0]), q[1]); else if (n === 'bird' || n === 'insect') q[1] = this.perched(q[1]); const on = n === 'thing' && q[1] && typeof q[1] === 'object' ? (l[1] as { on?: unknown })?.on : null, who = typeof on === 'string' && /(bill|beak|mouth|jaws?|teeth|paws?|claws?|talons?)\s*$/i.test(on) ? this.whose(on)?.o ?? null : null, had = new Set(this.arm.scene.children), made = f(...q); for (const c of this.arm.scene.children) if (!had.has(c)) c.userData.armatureKind ??= n;   // by which call it was made
        if (made instanceof THREE.Object3D && q[1] && typeof (q[1] as { kind?: unknown }).kind === 'string') made.userData.armatureSays = (q[1] as { kind: string }).kind;   // and what it was said to be
        if (lies && made instanceof THREE.Object3D) { void this.nature; made.userData.armatureLies = lies; const ivy = lies.find(q => q.kind === 'ivy'); if (ivy && ivy.amount > 0) { const b = new THREE.Box3().setFromObject(made); this.plants(`${normalId(String(l[0]))}-ivy`, { form: 'vine', on: made as never, color: '#31522a', leafSize: 0.07, height: Math.max(0.2, (b.max.y - b.min.y) * (0.45 + 0.6 * ivy.amount)), density: 0.3 + 0.6 * ivy.amount }); } }
        if ((n === 'thing' || n === 'vehicle') && !who) this.foot(made, l[1], q[1]);
        if (who && LIVES.has(who) && !who.userData.armatureHands && made instanceof THREE.Object3D) this.takes(who, made, /(paws?|claws?|talons?)\s*$/i.test(on as string) ? 'hold' : 'mouth'); return made; }, need = this.missing(n, l[1]);
      if (need.length) { this.kinds.add(n); const shell = Object.assign(new THREE.Group(), { places: new Proxy({} as Record<string, number[]>, { get: (o, k) => (typeof k === 'string' ? [0, 1, 0] : Reflect.get(o, k)) }) }); shell.name = normalId(String(l[0])); this.waits.push({ shell, need, call: n, spec: l[1], make }); return shell; }
      this.kinds.add(n); const made = make(); if (['vehicle', 'boat', 'aircraft'].includes(n) && made instanceof THREE.Object3D) made.userData.armatureCarries = true; if (this.waits.length) this.wake(); return made;
    }; }
  }

  /** What was said to lie on a thing (snow: 0.4, covered: 'moss'): taken out of what its maker is told, since it is laid on it when all is made. A roof has its own snow. */
  private liesOn(call: string, l: unknown[]): Lie[] | null {
    const o = l[1] as Record<string, unknown> | undefined; if (!o || typeof o !== 'object' || ['land', 'trees', 'plants', 'rocks', 'branch', 'flower', 'smoke', 'room', 'insect', 'fish'].includes(call) || (o.covered === undefined && (o.snow === undefined || call === 'building'))) return null; const lies = lieOf(call === 'building' ? { covered: o.covered } : o), rest = { ...o }; delete rest.covered; if (call !== 'building') delete rest.snow; else { const s = lies?.find(q => q.kind === 'snow'); if (s) rest.snow ??= s.amount; } l[1] = rest; return lies;
  }
  /** Calls that name something which is not there yet: "hold: 'violin'", with the violin made three lines further down. They wait until it is, and what was handed
   * back for them stands for what they make then. */
  private readonly waits: { shell: THREE.Group; need: string[]; call: string; spec: unknown; make: () => unknown }[] = [];
  private readonly standsFor = new Map<THREE.Object3D, THREE.Object3D>();
  /** Two who do something with one another, each by the other. */
  private readonly partner = new WeakMap<THREE.Object3D, THREE.Object3D>();
  private there(k: unknown): THREE.Object3D | null { return typeof k === 'string' ? this.whose(k)?.o ?? null : null; }
  /** What a name means that nothing has quite: "bottle" is the milk-bottle, where there is one. */
  private close(k: unknown, me?: string): THREE.Object3D | null {
    if (typeof k !== 'string') return null; const o = this.there(k); if (o) return o; if (Kit.WORDS.test(k.trim())) return null; const last = (t: string): string => single(t.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 1).at(-1) ?? ''), l = this.named(k).filter(x => !x.at && !LIVES.has(x.o) && x.o.name !== (me ? normalId(me) : '')); if (!l.length || l.length > 6) return null; return (l.find(x => last(x.o.name) === last(k)) ?? l[0]).o;
  }
  /** A thing by its name, or by that of a part of it: "slab top" is the counter whose slab that is, "counter slab" as well. With the part comes where it is. */
  private whose(k: string): { o: THREE.Object3D; at: THREE.Vector3 | null } | null {
    const bare = k.trim().replace(/^(the|a|an)\s+/i, ''), short = bare.replace(/[\s._:/-]+(top|surface|front|back|left|right|side|bottom|edge|middle|cent(?:er|re)|face|end)$/i, ''), names = [...new Set([bare, short])].filter(Boolean), by = (n: string) => this.arm.scene.getObjectByName(normalId(n)) ?? null;
    for (const n of names) { const o = by(n); if (o) return { o, at: null }; }
    { const run = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, ''), r = run(bare), o = r.length > 4 ? this.arm.scene.children.find(q => WHOLE.has(q) && run(q.name) === r) : undefined; if (o) return { o, at: null }; }
    const placed = (o: THREE.Object3D, n: string): THREE.Vector3 | null => { const p = (o as { places?: Record<string, number[]> }).places, key = p ? [n, normalId(n), n.replace(/[\s-]+/g, '_')].find(q => Array.isArray(p[q])) : undefined; return key ? new THREE.Vector3(...(p![`${key}-top`] ?? p![key]) as [number, number, number]) : null; };
    for (const n of names) for (const o of this.arm.scene.children) if (WHOLE.has(o)) { const at = placed(o, n); if (at) return { o, at }; }
    const w = short.split(/[\s._:/]+/); for (let i = w.length - 1; i > 0; i--) { const o = by(w.slice(0, i).join(' ')); if (o) return { o, at: placed(o, w.slice(i).join(' ')) }; } return null;
  }
  /** What a phrase of a sentence about the scene names: one thing, several of a kind, or a part of one. */
  private named(k: string): Named[] {
    const one = this.whose(k); if (one) return [one]; const words = (t: string) => t.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 1 && !/^(the|an|her|his|its|two|three|four|both|all|some|old|big|small|large|little|of|with|and)$/.test(w)).map(single).filter((w, _i, l) => !SOME.test(w) || l.every(q => SOME.test(q))), W = words(k), wholes = this.arm.scene.children.filter(o => WHOLE.has(o) && !(KIN.has(o) && KIN.get(o) !== o)); if (!W.length) return [];
    const kin = (a: string, b: string): boolean => (a.length > 2 && b.length > a.length + 2 && b.endsWith(a)) || (a.length > 3 && b.length > a.length + 2 && b.startsWith(a)) /* a heli is a helicopter */, best = (list: { x: Named; name: string }[], loosely = false): Named[] => { let most = 0; const out: Named[] = []; for (const { x, name } of list) { const N = words(name), n = W.filter(w => N.includes(w) || (loosely && N.some(q => kin(w, q) || kin(q, w)))).length; if (!n || (n < W.length && n < N.length) || n < most) continue; if (n > most) { most = n; out.length = 0; } out.push(x); } return out.slice(0, 8); };
    const whole = best(wholes.map(o => ({ x: { o, at: null }, name: o.name }))); if (whole.length) return whole; const somebody = wholes.filter(o => o.userData.armatureHands), alive = wholes.filter(o => LIVES.has(o)); if (somebody.length === 1 && W.some(w => /^(man|woman|girl|boy|person|child|lady|figure|he|she|her|him)$/.test(w))) return [{ o: somebody[0], at: null }]; if (alive.length === 1 && W.some(w => /^(animal|creature|bird|it)$/.test(w))) return [{ o: alive[0], at: null }];
    const part = best(wholes.flatMap(o => Object.entries((o as { places?: Record<string, number[]> }).places ?? {}).filter(([q, p]) => Array.isArray(p) && !/-top$/.test(q)).map(([q, p]) => ({ x: { o, at: new THREE.Vector3(...(p as [number, number, number])) }, name: q })))).slice(0, 4); if (part.length) return part; const near = best(wholes.map(o => ({ x: { o, at: null }, name: o.name })), true); if (near.length) return near;   // a hazelnut is the nut that somebody speaks of
    // By what it was said to be, where its name says something else; and a roof is that of the one building there is.
    const kinds = best(wholes.filter(o => typeof o.userData.armatureSays === 'string').map(o => ({ x: { o, at: null }, name: o.userData.armatureSays as string }))); if (kinds.length) return kinds; if (W.some(w => /^(roof|rooftop|housetop)$/.test(w))) { const l = wholes.filter(o => o.userData.armatureKind === 'building'); if (l.length === 1) return [{ o: l[0], at: null }]; }
    // "The brass helmet" is the diving helmet, where there is no other helmet: what a phrase is about is its last word.
    const head = W[W.length - 1], heads = wholes.filter(o => { const N = words(o.name); return N[N.length - 1] === head; }); return heads.length && heads.length < 4 ? heads.map(o => ({ o, at: null })) : [];
  }
  /** What the picture is to show, in sentences, and how each of them stands (meant.ts). */
  private toBeSo: Meant[] = [];
  /** The same in the program's own words, whatever they say. */
  private readonly said: string[] = []; private coverSaid: unknown = [];
  private round(): Around {
    const nature = this.natureInstance, cam = this.arm.cameras.values().next().value?.camera as THREE.Camera | undefined, water = (x: number, z: number) => nature?.waterAt(x, z) ?? null;
    return { water, shore: (x, z) => { if (!nature) return null; for (let r = 0.25; r < 60; r *= 1.22) for (let k = 0; k < 24; k++) { const a = (k / 24) * 2 * Math.PI, X = x + r * Math.cos(a), Z = z + r * Math.sin(a); if (water(X, Z)) return [X + 0.6 * Math.cos(a), Z + 0.6 * Math.sin(a)]; } return null; }, holds: o => this.arm.scene.children.filter(q => q.userData.armatureHeldBy === o), eye: cam ? cam.getWorldPosition(new THREE.Vector3()) : null };
  }
  /** What goes along when a thing is moved: what somebody holds, who sits on it, and what stands on it. */
  private along(o: THREE.Object3D, had: Set<THREE.Object3D> = new Set()): Set<THREE.Object3D> {
    if (had.has(o)) return had; had.add(o); const b = new THREE.Box3().setFromObject(o), ray = new THREE.Raycaster();
    for (const q of this.arm.scene.children) { if (!WHOLE.has(q) || had.has(q) || GROWN.has(q) || COUNTRY.has(q)) continue; if (q.userData.armatureHeldBy === o || (q.userData.armatureOn as THREE.Object3D[] | undefined)?.some(w => { for (let p: THREE.Object3D | null = w; p; p = p.parent) if (p === o) return true; return false; })) { this.along(q, had); continue; } if (LIVES.has(o)) continue; const c = new THREE.Box3().setFromObject(q), m = c.getCenter(new THREE.Vector3()); if (c.isEmpty() || c.min.y < b.min.y + 0.03 || m.x < b.min.x || m.x > b.max.x || m.z < b.min.z || m.z > b.max.z) continue; ray.set(new THREE.Vector3(m.x, c.min.y + 0.04, m.z), new THREE.Vector3(0, -1, 0)); ray.far = 0.08; if (ray.intersectObject(o, true).length) this.along(q, had); }
    return had;
  }
  /** Somebody or something alive taken into the nearest water, as deep as is said of it: to the knees who wades or stands in it, to the back who swims. */
  private intoWater(o: THREE.Object3D, said: string): void {
    this.natureInstance?.comes(); o.updateMatrixWorld(true); const A = new THREE.Box3().setFromObject(o), s = A.getSize(new THREE.Vector3()), c = A.getCenter(new THREE.Vector3()), near = this.round(), at = (x: number, z: number) => this.natureInstance?.waterAt(x, z) ?? null, feet = [[0, 0], [0.35, 0.35], [-0.35, 0.35], [0.35, -0.35], [-0.35, -0.35]]; if (A.isEmpty() || feet.filter(([x, z]) => at(c.x + x * s.x, c.z + z * s.z)).length > 2) return;
    const n = near.shore(c.x, c.z); if (!n || Math.hypot(n[0] - c.x, n[1] - c.z) > 40) return; const d = new THREE.Vector2(n[0] - c.x, n[1] - c.z).normalize(), swims = /swim|float|paddl|bath/i.test(said), want = s.y * (swims ? 0.55 : /chest|neck/i.test(said) ? 0.6 : /belly|waist|hip|deep/i.test(said) ? 0.42 : /ankle|shallow|edge/i.test(said) ? 0.1 : 0.24);
    // On into it from the bank, until it is as deep as that under all of it, or as deep as it gets.
    let best: { x: number; z: number; deep: number; top: number; bed: number } | null = null; for (let r = 0.4 * Math.max(s.x, s.z); r < 14; r += 0.25) { const x = n[0] + d.x * r, z = n[1] + d.y * r, w = feet.map(([a, b]) => at(x + a * s.x, z + b * s.z)); if (w.some(q => !q)) { if (best) break; continue; } const deep = Math.min(...w.map(q => q!.top - q!.bed)), top = w[0]!.top, bed = Math.max(...w.map(q => q!.bed)); if (!best || Math.abs(deep - want) < Math.abs(best.deep - want)) best = { x, z, deep, top, bed }; if (deep >= want) break; }
    if (!best) return; const by = new THREE.Vector3(best.x - c.x, (swims ? best.top - 0.55 * s.y : Math.max(best.bed, best.top - 0.7 * s.y)) - A.min.y, best.z - c.z); for (const q of this.along(o)) this.carryBy(q, by); if (swims) this.arm.allow.floating(o, 'it swims'); this.natureInstance?.meetAt(best.x, best.z, best.top);
    mended(`${o.name}: it is to be in the water, which was ${brief(Math.hypot(n[0] - c.x, n[1] - c.z))} m away; it is taken there, to [${brief(best.x)}, ${brief(best.z)}] (x, z), ${brief(Math.max(0, best.deep))} m deep`);
  }
  /** Somewhere to stand at about the height a thing was given, on something near it: the deck of the boat, the top of the table, whose edge it was put past. */
  private besideOf(o: THREE.Object3D, box: THREE.Box3, among: (q: THREE.Object3D) => boolean): { by: THREE.Vector3; on: THREE.Object3D } | null {
    const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), own = this.along(o); let best: { by: THREE.Vector3; on: THREE.Object3D; far: number } | null = null;
    for (const q of this.arm.scene.children) {
      if (q === o || own.has(q) || !WHOLE.has(q) || LIVES.has(q) || GROWN.has(q) || COUNTRY.has(q) || HORIZON.has(q) || STREWN.has(q) || q.userData.armatureHeldBy || q.userData.armatureShell || !among(q)) continue; const b = new THREE.Box3().setFromObject(q); if (b.isEmpty() || b.max.y < box.min.y - 0.35 || b.min.y > box.min.y) continue;
      const z = b.getSize(new THREE.Vector3()), m = b.getCenter(new THREE.Vector3()), x0 = Math.max(b.min.x, Math.min(b.max.x, c.x)), z0 = Math.max(b.min.z, Math.min(b.max.z, c.z)), most = 0.8 + 0.35 * Math.max(z.x, z.z); if (Math.hypot(x0 - c.x, z0 - c.z) > most || Math.max(z.x, z.z) < 0.7 * Math.max(s.x, s.z)) continue;
      for (let t = 0.04; t <= 1; t += 0.08) { const x = x0 + (m.x - x0) * t, zz = z0 + (m.z - z0) * t, far = Math.hypot(x - c.x, zz - c.z); if (far > most || (best && far >= best.far)) break; const h = tops(q, x, zz).filter(y => Math.abs(y - box.min.y) < 0.35).sort((p, r) => Math.abs(p - box.min.y) - Math.abs(r - box.min.y))[0]; if (h === undefined) continue; best = { by: new THREE.Vector3(x - c.x, h - box.min.y + 0.0008, zz - c.z), on: q, far }; break; }
    }
    return best;
  }
  /** Who was put past the end of a boat or a cart, in the air, at the height of its deck, is on it: before it goes to the water, so that they go along. */
  private comeAboard(): void {
    const rides = this.arm.scene.children.filter(q => WHOLE.has(q) && /boat|ship|vehicle|cart|raft|gondola|canoe|ferry|barge|wagon|sledge|sleigh/i.test(`${q.userData.armatureKind ?? ''} ${q.name}`) && !LIVES.has(q)); if (!rides.length) return; const land = this.arm.scene.getObjectByName('land');
    for (const o of [...this.arm.scene.children]) {
      if (!WHOLE.has(o) || !LIVES.has(o) || rides.includes(o) || o.userData.armatureHeldBy || o.userData.armatureOn || o.userData.armatureWay || FLIES.test(o.name)) continue; o.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(o); if (box.isEmpty() || box.min.y - (land ? tops(land, box.getCenter(new THREE.Vector3()).x, box.getCenter(new THREE.Vector3()).z)[0] ?? 0 : 0) < 0.25) continue;
      if (rides.some(q => restsOn(o, q))) continue; const c = box.getCenter(new THREE.Vector3()), to = this.besideOf(o, box, q => rides.includes(q)); if (!to || rides.some(q => { const b = new THREE.Box3().setFromObject(q); return b.containsPoint(c.clone().setY(b.min.y + 0.01)) && tops(q, c.x, c.z).some(y => Math.abs(y - box.min.y) < 0.12); })) continue;
      for (const q of this.along(o)) this.carryBy(q, to.by); mended(`${o.name}: in the air ${brief(Math.hypot(to.by.x, to.by.z))} m from where ${to.on.name} can be stood on, at the height of its deck; it is put aboard`);
    }
  }
  /** "Potter shapes clay bowl on wheel": it is the bowl that is on the wheel. Before the word that says how two things stand to each other there may be somebody, what they do and what
   * they do it to; the last thing named is meant, unless the other is something one sits, lies or rides on: then "woman reads book in armchair" says where the woman is. */
  private meantBy(k: string, of: string): string {
    const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), K = ` ${plain(k)} `, wholes = this.arm.scene.children.filter(o => WHOLE.has(o) && o.name && !(KIN.has(o) && KIN.get(o) !== o)), hits = wholes.map(o => { const n = plain(o.name).replace(/ \d+$/, ''), w = n.split(' '), i = K.indexOf(` ${n} `), j = i >= 0 ? i : K.indexOf(` ${w[w.length - 1]} `); return { o, i: j < 0 || w[w.length - 1].length < 3 ? -1 : j + (i >= 0 ? n.length : w[w.length - 1].length) }; }).filter(h => h.i >= 0).sort((a, b) => a.i - b.i); if (new Set(hits.map(h => h.i)).size < 2) return k;
    const b = this.named(of)[0]?.o, P = Object.keys((b as { places?: object } | undefined)?.places ?? {}), bears = b && !(P.includes('top') && !P.some(k => /seat|mattress/.test(k))) && (/seat|saddle|deck|mattress|withers|back$/.test(Object.keys((b as { places?: object }).places ?? {}).join(' ')) || /bed|rug|sofa|chair|bench|stool|couch|boat|raft|cart|stairs|step/i.test(`${b.userData.armatureKind ?? ''} ${b.name}`)), doer = hits.find(h => LIVES.has(h.o)); return bears && doer ? doer.o.name : hits[hits.length - 1].o.name;
  }
  /** What was set on the ground because nothing held it up, and is said to rise or fly, goes back up to where it was put; what flies and was put on the ground leaves it. */
  private takeOff(): void {
    const said = [...this.said.map(aloft), ...this.toBeSo.filter(m => m.how === 'over' && GROUND.test(m.b)).map(m => ({ of: m.a, sure: false }))]; for (const up of said) if (up) for (const { o, at } of this.named(up.of)) {
      const was = o.userData.armatureSetDown as number | undefined; if (at || LIVES.has(o) || GROWN.has(o) || COUNTRY.has(o) || o.userData.armatureAir || o.userData.armatureWay || o.userData.armatureHeldBy || o.userData.armatureOn || !o.userData.armatureDescribed || /building|street|way|room|fence/.test(String(o.userData.armatureKind ?? '')) || (!up.sure && !was)) continue; o.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(o), s = box.getSize(new THREE.Vector3()); if (box.min.y > 0.3 + 0.1 * s.y) continue;
      // A tower rises too, on a foot as broad as itself; what ends in a basket or a point below cannot stand.
      if (!up.sure) { const foot = new THREE.Box3(), v = new THREE.Vector3(); o.traverse(q => { const m = q as THREE.Mesh, p = m.isMesh ? m.geometry?.getAttribute('position') : null; if (p) for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 6000))) if (v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).y < box.min.y + 0.08 * s.y) foot.expandByPoint(v); }); const f = foot.getSize(v); if (Math.max(f.x, f.z) > 0.5 * Math.max(s.x, s.z)) continue; }
      const by = new THREE.Vector3(0, was ?? Math.max(0.6 * s.y, o.userData.armatureKind === 'aircraft' ? 5 : 0), 0); for (const q of this.along(o)) { this.carryBy(q, by); q.userData.armatureStays = true; this.arm.allow.floating(q, 'it is in the air'); } delete o.userData.armatureSetDown; for (let i = this.arm.notes.length - 1; i >= 0; i--) if (this.arm.notes[i].includes(`${o.name}: at is where its foot stands`)) this.arm.notes.splice(i, 1); mended(`${o.name}: it is to be in the air; it is ${brief(by.y)} m up`);
    }
  }
  /** Those who live and are meant by one word of a sentence: by their name, or by what they are where that is told apart: "the child", "the woman", "the animal". */
  private alive(word: string): THREE.Object3D[] {
    const w = word.toLowerCase().replace(/['\u2019]s?$/, '').replace(/[^a-z-]/g, ''); if (w.length < 2) return []; const all = this.arm.scene.children.filter(o => LIVES.has(o) && WHOLE.has(o) && this.askedAs.has(o)), one = single(w), by = all.filter(o => o.name.split(/[-_ ]/).some(q => q === w || q === one)); if (by.length) return by;
    const of = (o: THREE.Object3D) => this.askedAs.get(o)!, people = all.filter(o => of(o).call === 'human'), young = (o: THREE.Object3D) => Number(of(o).spec.age ?? 30) < 14 || /^(boy|girl|child|baby)/i.test(String(of(o).spec.sex ?? '')), she = (o: THREE.Object3D) => /^(f|girl|woman|she)/i.test(String(of(o).spec.sex ?? 'female')), beasts = all.filter(o => of(o).call !== 'human');
    // One word for several: a couple is both of them, the family everybody.
    const many = word.toLowerCase().trim().split(/[^a-z]+/).filter(Boolean).at(-1) ?? w; if (/^(couple|pair|two|twins|friends|brothers|sisters|dancers|lovers|newlyweds|partners|both)$/.test(many)) return people.length === 2 ? people : []; if (/^(family|choir|band|team|crew|crowd|group|everybody|everyone|people|singers|players|guests)$/.test(many)) return people.length < 9 ? people : []; if (/^(children|kids|toddlers|youngsters)$/.test(many)) return people.filter(young);
    const l = /^(child|kid|toddler|baby|infant|youngster)$/.test(one) ? people.filter(young) : /^(boy|son)$/.test(one) ? people.filter(o => young(o) && !she(o)) : /^(girl|daughter)$/.test(one) ? people.filter(o => she(o) && (young(o) || people.length === 1)) : /^(man|father|dad|grandfather|gentleman|guy|he)$/.test(one) ? people.filter(o => !young(o) && !she(o)) : /^(woman|mother|mum|mom|grandmother|lady|she)$/.test(one) ? people.filter(o => !young(o) && she(o)) : /^(person|figure|somebody|adult|parent)$/.test(one) ? people.filter(o => !young(o)) : /^(animal|creature|beast|it)$/.test(one) ? beasts : one === 'bird' ? beasts.filter(o => of(o).call === 'bird') : one === 'fish' ? beasts.filter(o => of(o).call === 'fish') : [];
    return l.length === 1 ? l : [];
  }
  /** Whether a word of a sentence names something in the scene that does not live: "the bag" for what is called heavy-bag. */
  private isThing(word: string): boolean { const w = word.toLowerCase().replace(/[^a-z-]/g, ''), one = w.replace(/([^s])s$/, '$1'); return w.length > 2 && this.arm.scene.children.some(o => WHOLE.has(o) && !LIVES.has(o) && o.name.toLowerCase().split(/[-_ ]/).some(q => q === w || q === one)); }
  /** Whether a sentence says of a deed whom or what it is done to by name, and the call only at what point: braiding hair at [0, 1.4, 0]. */
  private nearer(told: unknown, had: unknown): boolean { const at = (v: unknown): unknown => (v as { at?: unknown } | null)?.at, one = at(told), does = (v: unknown): string => String((v as { what?: unknown } | null)?.what ?? ''); if (/^(carr|bring|serv)/i.test(does(told)) && /^(lift|hold|tak|pick|grab|grip)/i.test(does(had))) return true; return typeof one === 'string' && !/kick|\bhead|throw|toss|run|jump|leap|walk|shoot|\baim/i.test(String((had as { what?: unknown } | null)?.what ?? '')) /* there a point is where it is to go */ && (Array.isArray(at(had)) || (at(had) === undefined && (had as { with?: unknown } | null)?.with === undefined)) && !!(this.whose(one) ?? this.named(one)[0]); }
  /** What the picture's sentences say of somebody who lives, how they hold themselves and what they do, is so: where the call that made them says something else, or nothing, they are made again in their place. A small model has it right in its plan and in its sentences, and loses it between them and the numbers. */
  private readonly heard = new Set<string>();
  private asTold(): void {
    // "An orange crab holding up its claws", and the one animal there is called "creature": what the sentence calls it says what it is.
    for (const said of this.said) { const w = jointedIn(said); if (!w || this.alive(w.split(' ').pop()!).length) continue; const l = this.arm.scene.children.filter(o => LIVES.has(o) && WHOLE.has(o) && /^(?:body|fish)$/.test(this.askedAs.get(o)?.call ?? '')), had = l.length === 1 ? this.askedAs.get(l[0])! : null; if (!had || had.spec.kind !== undefined || !/^(?:creature|animal|beast|critter|subject|hero|main|it|body|figure|thing|monster)(?:[-_ ]?\d+)?$/i.test(had.id)) continue; this.anew(l[0], had.id, { ...had.spec, kind: w }); break; }
    const change = new Map<THREE.Object3D, { is: Record<string, unknown>; said: string[] }>(), deeds: { who: THREE.Object3D; doing: unknown; said: string }[] = [];
    const SHARE = /\b(pull|push|draw|saw|carr|lift|hold|drag|haul|heav|fold|stretch|tug|shak|mov|load|hoist|swing)(?:s|es|ies|ing|ying|ning)?\b/i;
    // Whoever looks on does not do what is said of all of them: "children playing leapfrog", and one of them watches.
    const heardOf = this.said.map(said => saidOf(said, w => this.alive(w), w => this.isThing(w))), ONLOOKS = /\b(watch(?:es|ing)?|look(?:s|ing)? on|onlook\w*|spectat\w*|wait(?:s|ing)?|cheer(?:s|ing)? (?:them|him|her|on)|bystander\w*|audience|referee|umpire)\b/i, looksOn = (who: THREE.Object3D, id: string): boolean => ONLOOKS.test(id.replace(/[-_]+/g, ' ')) || heardOf.some(t => t.some(q => q.who === who && ONLOOKS.test(q.rest) && t.filter(x => x.rest === q.rest).length === 1));
    for (const [n, said] of this.said.entries()) { const told = heardOf[n]; for (const { who, rest } of told) {
      const had = this.askedAs.get(who); if (had?.call === 'human' && told.length > 1 && !ONLOOKS.test(rest) && told.filter(q => q.rest === rest).length > 1 && looksOn(who, had.id)) continue; if (!had || this.heard.has(`${had.id}: ${rest}`)) continue; this.heard.add(`${had.id}: ${rest}`); if (!who.parent || (had.spec.move !== undefined && had.spec.move !== false && !/\b(danc|waltz|tango|hug|embrac|jump|leap|hop|slip|trip|fall|hurdl|spin|div|kick|swing|lung)/i.test(rest) /* a pair that dances is no two walkers, and who jumps does not walk */)) continue; const c = change.get(who) ?? { is: {}, said: [] }, /* two of whom one deed is told have the thing between them, whatever each was given to hold */ two = told.filter(q => q.rest === rest).length === 2 && SHARE.test(rest), spec = { ...(two ? without(had.spec, ['hold']) : had.spec), ...c.is };
      let is: Record<string, unknown> | null = null; try { is = had.call === 'human' ? personAsSaid(rest, spec) : beastAsSaid(had.call as 'body', rest, spec); } catch { continue; } if (two && is?.hold && is.doing === undefined) { const h = is.hold as Record<string, unknown>; is.doing = { what: SHARE.exec(rest)![0].toLowerCase(), with: h.both ?? h.right ?? h.left }; delete is.hold; } if (!is || !Object.keys(is).length) continue;
      // How the program has them stand, where another sentence says the same ("hovering at a flower"), is not undone by what else they do ("feeding on nectar").
      { const own = typeof had.spec.pose === 'string' ? had.spec.pose.toLowerCase().replace(/[^a-z]/g, '').slice(0, 4) : ''; if (is.pose !== undefined && own.length > 3 && !/^(stan|walk)/.test(own) && this.said.some(q => q !== said && new RegExp(`\\b${own}`, 'i').test(q))) { const { pose: _pose, ...rest } = is; void _pose; is = rest; if (!Object.keys(is).length) continue; } }
      // What touches what was said word by word: a sentence adds a face to it, and moves no hand.
      if (this.touchSaid.length) { const { doing: _d, hold: _h, arms: _a, pose: _p, spine: _s, on: _o, under: _u, legs: _l, seat: _t, ...rest } = is; void [_d, _h, _a, _p, _s, _o, _u, _l, _t]; is = rest; if (!Object.keys(is).length) continue; }
      const { doing, ...state } = is; if (doing !== undefined && (had.spec.doing === undefined || this.nearer(doing, had.spec.doing))) deeds.push({ who, doing, said: rest }); if (Object.keys(state).length) { Object.assign(c.is, state); c.said.push(rest); change.set(who, c); }
    } }
    // A skier who races downhill skis, and does not run: what somebody is called says what they do, before a verb that fits everybody.
    for (const who of new Set([...change.keys(), ...deeds.map(d => d.who), ...this.arm.scene.children.filter(o => this.askedAs.get(o)?.call === 'human')])) { const had = this.askedAs.get(who); if (!had || had.call !== 'human' || !who.parent || this.heard.has(`${had.id}: `) || had.spec.doing !== undefined || (had.spec.move !== undefined && had.spec.move !== false) || !/^(undefined|stand|standing|lean|leaning|crouch|walk|run|bend)$/.test(String(had.spec.pose))) continue; this.heard.add(`${had.id}: `);
      let is: Record<string, unknown> | null = null; try { is = personAsSaid(had.id.replace(/[-_\d]+/g, ' ').trim(), had.spec); } catch { /* it says nothing */ } if (typeof is?.pose !== 'string' || /^(stand|sit|lie|walk|run)/.test(is.pose)) continue; const c = change.get(who) ?? { is: {}, said: [] }; if (wholeBody(c.is.pose)) continue; /* "spinning on one leg" says more than "skater" */ Object.assign(c.is, is); c.said.unshift(had.id); change.set(who, c); for (let i = deeds.length - 1; i >= 0; i--) if (deeds[i].who === who && !/each other|one another/i.test(String((deeds[i].doing as { with?: unknown } | null)?.with ?? ''))) deeds.splice(i, 1); }
    // One deed said of two, with one thing between them: each has an end of it.
    for (const a of [...deeds]) { const q = a.doing as { what?: unknown; with?: unknown; at?: unknown } | null; if (!deeds.includes(a) || !q || typeof q !== 'object' || q.with === undefined || !/^\s*(both |together )*(pull|push|draw|saw|carr|lift|hold|drag|haul|heav|fold|stretch|tug|shak|mov|bring|load|hoist|swing)/i.test(String(q.what ?? ''))) continue; const l = deeds.filter(x => x !== a && x.who !== a.who && x.said === a.said && (x.doing as { with?: unknown } | null)?.with === q.with); if (l.length !== 1) continue; const word = typeof q.with === 'string' ? q.with : '', made = word ? (this.named(word)[0] ?? this.named(word.split(/\s+/).at(-1)!)[0])?.o : undefined; a.doing = { ...q, ...(made && !LIVES.has(made) ? { with: made } : {}), together: l[0].who }; deeds.splice(deeds.indexOf(l[0]), 1); }
    const busy = (o: THREE.Object3D): boolean => this.arm.scene.children.some(q => q !== o && (q.userData.armatureHeldBy === o || ((q.userData.armatureOn as THREE.Object3D[] | undefined) ?? []).includes(o))), named = (x: unknown): unknown => ((x as THREE.Object3D | null)?.isObject3D ? (x as THREE.Object3D).name : Array.isArray(x) ? x.map(named) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, q]) => [k, named(q)])) : x) /* before it is written out, for a thing writes out all it is made of */, short = (v: unknown): string => JSON.stringify(named(v), (_k, x: unknown) => (typeof x === 'number' ? +x.toFixed(2) : x))?.replace(/"(\w+)":/g, '$1: ').replace(/"/g, "'").slice(0, 110) ?? '';
    // Everything said of one of them goes into one making, for each takes seconds; those who only are so come first, and those who do something with them after.
    const deed = new Map<THREE.Object3D, { doing: unknown; said: string }>(); for (const d of deeds) if (!deed.has(d.who) && deed.size < 4) deed.set(d.who, d);
    for (const [who, c] of change) { const had = this.askedAs.get(who); if (!had || !who.parent || deed.has(who) || (had.call !== 'human' && busy(who))) continue; this.anew(who, had.id, { ...(wholeBody(c.is.pose) && !wholeBody(had.spec.pose) ? without(had.spec, ['legs', 'spine', 'move', ...(c.is.arms === undefined && /^(slip|trip|stumbl|fall|swing|hurdl|clear|vault|sumo|wobbl|teeter)/.test(String(c.is.pose).replace(/^\W*/, '')) ? ['arms'] : [])]) : had.spec), ...c.is }); mended(`${had.call} "${had.id}": the picture is to show it so: "${c.said.join('; ').slice(0, 90)}"; it is made so (${short(c.is)})`); }
    for (const [first, d] of deed) { const c = change.get(first), was = this.askedAs.get(first); if (c && was && /each other|one another/i.test(String((d.doing as { with?: unknown } | null)?.with ?? ''))) { const { pose: _p, ...state } = c.is; void _p; was.spec = { ...was.spec, ...state }; } }
    for (const [first, d] of deed) { const who = this.standsFor.get(first) ?? first, had = this.askedAs.get(who); if (!had || !who.parent || (had.spec.doing !== undefined && !this.nearer(d.doing, had.spec.doing))) continue; const one = this.partner.get(who), what = (v: unknown): unknown => (v as { what?: unknown } | null | undefined)?.what ?? v; if (one?.parent && what(this.askedAs.get(one)?.spec.doing) === what(d.doing)) continue; /* the other one of the two has done it with them */ const { arms: _arms, spine: _spine, look: _look, ...rest } = had.spec, { arms: _a, spine: _s, look: _l, ...is } = change.get(first)?.is ?? {}; void [_arms, _spine, _look, _a, _s, _l]; this.anew(who, had.id, { ...rest, ...is, doing: d.doing }); mended(`${had.call} "${had.id}": the picture is to show "${d.said.slice(0, 80)}", and the call that makes ${had.call === 'human' ? 'them' : 'it'} says nothing of it; it is done now (doing: ${short(d.doing)})`); }
  }
  /** What cannot stand by itself and is held by nobody lies: a hammer that was told from its head to the end of its handle, a phone, a spoon. */
  private lieDown(): void {
    for (const o of [...this.arm.scene.children]) {
      const had = this.askedAs.get(o); if (!had || had.call !== 'thing' || !o.parent || /(^|[-_ ])(hurdle|barrier|goal|goalpost|trestle|saw-?horse|stile|railing|high-?jump|vault)s?([-_ \d]|$)/i.test(o.name) || o.userData.armatureLain || o.userData.armatureHeldBy || o.userData.armatureWay || o.userData.armatureHung || this.toBeSo.some(m => !/\bl(?:ies|ying|aid)\b/i.test(m.said) && (m.how === 'hangs' || m.how === 'in' || m.how === 'against' || m.how === 'holds' || m.how === 'over') && [m.a, m.b].some(w => this.named(w).some(x => x.o === o)))) continue; o.userData.armatureLain = true;
      if (this.arm.scene.children.some(q => q !== o && WHOLE.has(q) && !LIVES.has(q) && !GROWN.has(q) && !COUNTRY.has(q) && !HORIZON.has(q) && standsIn(o, q))) continue; const told = this.said.some(s => { const m = /^(.*?)\b(?:l(?:ies|ying|aid)\b(?! (?:ahead|between|behind|beyond|before))|(?:rests?|resting|is|are) (?:flat|on (?:its|their|one) (?:side|back))|on (?:its|their) (?:side|back)\b)/i.exec(s); return !!m && m[1].split(/[^A-Za-z-]+/).filter(w => w.length > 2).some(w => this.named(w).some(x => x.o === o && !x.at)); }), turn = lying(o, had.spec, told); if (!turn) continue;
      const was = new THREE.Box3().setFromObject(o), c = was.getCenter(new THREE.Vector3()), P = (o as { places?: Record<string, number[]> }).places ?? {}, pivot = o.position.clone(); o.quaternion.premultiply(turn); o.updateMatrixWorld(true); const now = new THREE.Box3().setFromObject(o), d = now.getCenter(new THREE.Vector3()), by = new THREE.Vector3(c.x - d.x, was.min.y - now.min.y, c.z - d.z); o.position.add(by); o.updateMatrixWorld(true); const q = new THREE.Vector3(); for (const p of Object.values(P)) if (Array.isArray(p) && p.length === 3) { q.set(p[0], p[1], p[2]).sub(pivot).applyQuaternion(turn).add(pivot).add(by); p[0] = q.x; p[1] = q.y; p[2] = q.z; }
      mended(told ? `${o.name}: it is said to lie, and stood ${brief(was.max.y - was.min.y)} m high; it lies on its broad side` : `${o.name}: ${brief(was.max.y - was.min.y)} m high on a foot too small for it, and nobody holds it; it lies on its side (stands: true keeps it upright, lay: [-90, 0, 0] lays it as you want it)`);
    }
  }
  /** A knife that was put where a board is lies on the board, and not in it. */
  private outOf(): void {
    for (const o of this.arm.scene.children) { const had = this.askedAs.get(o); if (!had || had.call !== 'thing' || had.spec.air === true || o.userData.armatureHeldBy || o.userData.armatureWay || o.userData.armatureHung) continue; const A = new THREE.Box3().setFromObject(o), s = A.getSize(new THREE.Vector3()), c = A.getCenter(new THREE.Vector3()); if (A.isEmpty() || Math.max(s.x, s.y, s.z) > 1.6) continue;
      for (const b of this.arm.scene.children) { if (b === o || !WHOLE.has(b) || LIVES.has(b) || GROWN.has(b) || COUNTRY.has(b) || HORIZON.has(b) || !this.askedAs.get(b) || b.userData.armatureHeldBy || this.toBeSo.some(m => (m.how === 'in' || m.how === 'under') && this.named(m.a).some(x => x.o === o) && this.named(m.b).some(x => x.o === b))) continue; const B = new THREE.Box3().setFromObject(b), S = B.getSize(new THREE.Vector3()); if (S.y > 0.2 * Math.min(S.x, S.z) || S.x * S.z < 1.3 * s.x * s.z || c.x < B.min.x || c.x > B.max.x || c.z < B.min.z || c.z > B.max.z || A.min.y > B.max.y - Math.max(0.0015, 0.05 * Math.min(s.y, S.y)) || A.min.y < B.min.y - 0.02) continue;
        const y = tops(b, c.x, c.z)[0]; if (y === undefined || y < A.min.y + 0.0015) continue; const by = new THREE.Vector3(0, y - A.min.y + 0.0006, 0); for (const q of this.along(o)) this.carryBy(q, by); mended(`${o.name}: it lay ${brief(by.y)} m deep in ${b.name}; it lies on it`); break; } }
  }
  /** In a scene that is to move, what its kind does by itself is set going where the program says nothing of it: a car that is said to race drives, a boat lies on the waves or goes over them, sails turn, curtains and flames stir. */
  private goingToo(n: string, a: unknown[]): unknown[] {
    const g = a[1], text = (this.arm.goes ?? '').toLowerCase(); if (!g || typeof g !== 'object' || Array.isArray(g)) return a; const s = g as Record<string, unknown>; if (s.move !== undefined || s.moves !== undefined) return a; const own = String(a[0]).toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2), rests = /\b(?:parked|stopped|broken down|waiting|moored|anchored|abandoned|wrecked|aground)\b/.test(text), go = (more: Record<string, unknown>): unknown[] => [a[0], { ...s, ...more }, ...a.slice(2)];
    const at = Array.isArray(s.at) ? s.at as number[] : [0, 0], x = Number(at[0]) || 0, z = Number(at.at(-1)) || 0, f = THREE.MathUtils.degToRad(Number(s.facing) || 0), ahead = (m: number): number[][] => [[x, z], [+(x + m * Math.sin(f)).toFixed(1), +(z + m * Math.cos(f)).toFixed(1)]]; void own;
    if (n === 'vehicle') return !rests && /\b(?:driv|speed|rac(?:e|es|ing)\b|cross|roll|rush|pull|pass|climb|round|rattl|chug|thunder|travel|rid(?:e|es|ing)\b|go(?:es|ing)\b|deliver|chas|arriv|leav)/.test(text) ? go({ move: 'drive' }) : a;
    if (n === 'boat') return !rests && /\b(?:sail|cross|row|steam|plough|plow|glid|motor|pull|rac(?:e|es|ing)\b|leav|com(?:es|ing) in|paddl|cruis)/.test(text) ? go({ move: { kind: 'sail', along: ahead(45) } }) : go({ move: 'rock' });
    if (n === 'aircraft') return /\b(?:fl(?:y|ies|ying)|land|tak(?:es|ing) off|swoop|circl|hover|soar|loop|div)/.test(text) ? go({ move: 'fly' }) : a;
    if (n === 'thing') { const move = goingParts(text, String(a[0]), s.parts); return move ? go({ move }) : a; }
    return ['building', 'street', 'room', 'lamp', 'hanging', 'smoke'].includes(n) ? go({ moves: true }) : a;
  }
  /** And whoever lives in it: who is said to gallop, fly or swim does, on and on; the others breathe and look about. */
  private livesGo(): void {
    let followed = this.arm.scene.children.some(o => o.userData.armatureFollowed);
    for (const o of [...this.arm.scene.children]) {
      const had = this.askedAs.get(o); if (!had || !o.parent || had.spec.move !== undefined || o.userData.armatureWay || (this.arm.scene.children.some(q => q !== o && q.userData.armatureHeldBy === o && LIVES.has(q)))) continue; const pose = String((had.spec.pose as { name?: string } | null)?.name ?? had.spec.pose ?? '').toLowerCase(), S = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()), long = Math.max(S.x, S.z), says = (r: RegExp): boolean => r.test(pose) || saidOf(this.arm.goes ?? '', w => this.alive(w)).some(q => q.who === o && r.test(q.rest)), ring = (m: number): number => +Math.max(2.5, m * long).toFixed(1); let move: unknown = null;
      if (had.call === 'body') move = says(/gallop|\brun|sprint|bound|charg|chas|rac(?:e|es|ing)\b/) ? { kind: 'gallop', circle: ring(9) } : says(/\btrot/) ? { kind: 'trot', circle: ring(6) } : says(/\bwalk|prowl|stalk|stroll|wander|pad(?:s|ding)\b/) ? { kind: 'walk', circle: ring(4) } : /jump|leap|pounce|swim|climb|fly/.test(pose) ? null : 'idle';
      else if (had.call === 'human') move = had.spec.doing !== undefined ? true : says(/\brun|sprint|jog|chas|rac(?:e|es|ing)\b/) ? { kind: 'run', circle: ring(5) } : says(/\bwalk|stroll|march|hik/) ? { kind: 'walk', circle: ring(4) } : says(/danc/) ? 'dance' : says(/\bwav/) ? 'wave' : says(/clap|applau/) ? 'clap' : /^(undefined|stand|standing|sit|sitting|lean|leaning|)$/.test(pose) ? 'idle' : null;
      else if (had.call === 'bird') move = says(/hover/) ? 'hover' : says(/circl|soar|wheel/) ? { kind: 'soar', circle: ring(6) } : says(/glid/) ? 'glide' : says(/fl(?:y|ies|ying)|flight|flap|wing/) ? 'fly' : says(/swim|float|paddl/) ? 'swim' : says(/\bwalk|strut|wad/) ? 'walk' : says(/peck|feed/) ? 'peck' : 'idle';
      else if (had.call === 'fish') move = 'swim'; else if (had.call === 'insect') move = says(/flutter/) || /butterfl|moth/.test(had.id) && says(/fl(?:y|ies|ying)/) ? 'flutter' : says(/hover/) ? 'hover' : says(/fl(?:y|ies|ying)|buzz/) ? 'fly' : says(/crawl|walk|creep/) ? 'crawl' : 'idle';
      if (move === null) continue; const goes = typeof move === 'object' || (move !== 'idle' && move !== true && had.call !== 'human'), { pose: _pose, ...rest } = had.spec; void _pose; try { const next = this.anew(o, had.id, { ...(goes ? rest : had.spec), move }), shot = this.shots[0]; if (shot && Array.isArray(next.userData.armatureWay) && !followed && this.photoOf.some(x => x === next || (this.standsFor.get(x) ?? x) === next)) { followed = true; next.userData.armatureFollowed = true; this.motion.follow(shot.camera, next); } mended(`${had.call} "${had.id}": it is to move and nothing was said of how; it is set going (move: ${JSON.stringify(move).replace(/"/g, "'")})`); } catch { /* it stays as it was */ }
    }
  }
  /** What the program says touches what, and whose hands and stance that settles. */
  private readonly touchSaid: ReturnType<typeof pairsIn> = []; private readonly bound = new Set<string>(); private touched = false; private readonly copies = new Map<string, string>();
  private contacts(): Contact[] {
    const exact = (k: string): THREE.Object3D | null => { const n = normalId(k); return this.arm.scene.children.find(o => o.name === n && WHOLE.has(o)) ?? null; }, close = (k: string): THREE.Object3D | null => { const o = this.close(k); if (o && WHOLE.has(o)) return o; const l = this.alive(k.split(' ').at(-1)!); return l[0] ?? this.named(k).find(x => !x.at)?.o ?? null; };
    const l = this.touchSaid.map(q => ({ said: q.said, near: q.near, a: endOf(q.a, { exact, close }), b: endOf(q.b, { exact, close }) })), whose = new Map<THREE.Object3D, THREE.Object3D>();
    // "neighbour1 both hands > spade", and there are two spades: it is the one called after them, or else the nearest that is nobody else's; and wherever that name stands after it, it is that one.
    let now: { name: string; o: THREE.Object3D } | null = null; for (const c of l) for (const [e, f] of [[c.a, c.b], [c.b, c.a]] as const) {
      if (!e.loose || !e.o || LIVES.has(e.o)) continue; const all = this.named(e.loose).filter(x => !x.at && !LIVES.has(x.o)).map(x => x.o); if (all.length < 2) continue; if (!f.o || !LIVES.has(f.o)) { if (now?.name === e.loose) e.o = now.o; continue; }
      const by = f.o, mid = (o: THREE.Object3D): THREE.Vector3 => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()), own = all.find(o => o.userData.armatureHeldBy === by) ?? all.find(o => o.name.startsWith(`${by.name}-`) || o.name.endsWith(`-${by.name}`)) ?? all.filter(o => !whose.has(o) || whose.get(o) === by).sort((a, b) => mid(a).distanceTo(mid(by)) - mid(b).distanceTo(mid(by)))[0]; if (own) { e.o = own; whose.set(own, by); now = { name: e.loose, o: own }; } }
    for (const c of l) for (const [e, f] of [[c.a, c.b], [c.b, c.a]] as const) { const own = e.o && f.o && this.copies.get(`${f.o.name} ${e.o.name}`); if (own) { const o = this.arm.scene.getObjectByName(own); if (o) e.o = o; } } return l;
  }
  /** Each contact made so, by the members that whoever or whatever is in it is told by. Whoever is touched is put there first, and whoever touches them after. */
  private inTouch(): void {
    if (!this.touchSaid.length || this.touched) return; this.touched = true; const missing = this.contacts().flatMap(c => [c.a, c.b]).filter(e => !e.o && !e.ground);
    for (const word of new Set(missing.map(e => e.words.toLowerCase().trim()))) { const made = implement(word) ?? implement(word.split(/[\s-]+/).at(-1)!); if (made && !this.there(word)) this.thing(normalId(word), made.spec as unknown as ThingSpec); }
    // One stick was made, and three walk with it: each has their own. What is long enough for the two at its ends is carried by both.
    { const by = new Map<THREE.Object3D, THREE.Object3D[]>(), mid = (o: THREE.Object3D): THREE.Vector3 => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).setY(0); for (const c of this.contacts()) for (const [e, f] of [[c.a, c.b], [c.b, c.a]] as const) if (!c.near && e.o && f.o && sideOf(e.place) && LIVES.has(e.o) && !LIVES.has(f.o) && !(by.get(f.o) ?? []).includes(e.o)) by.set(f.o, [...(by.get(f.o) ?? []), e.o]);
      for (const [T, l] of by) { const had = this.askedAs.get(T); if (l.length < 2 || had?.call !== 'thing' || !heldBy(T, 1.7, false)) continue; const s = new THREE.Box3().setFromObject(T).getSize(new THREE.Vector3()).length(); for (const who of l.slice(1)) { if (mid(who).distanceTo(mid(l[0])) < s + 0.7) continue; const name = `${T.name}-of-${who.name}`; this.thing(name, { ...had.spec, at: mid(who).add(new THREE.Vector3(0.5, 0, 0)).toArray() } as unknown as ThingSpec); this.copies.set(`${who.name} ${T.name}`, name); mended(`${T.name}: ${who.name} is to have one as well; ${name} is made for them`); } } }
    const people = [...new Set(this.contacts().flatMap(c => [c.a.o, c.b.o]))].filter((o): o is THREE.Object3D => !!o && this.askedAs.get(o)?.call === 'human'), others = (o: THREE.Object3D): number => this.contacts().filter(c => (c.a.o === o && c.b.o && LIVES.has(c.b.o) && c.b.o !== o)).length, first = people.sort((a, b) => others(a) - others(b)).map(o => this.askedAs.get(o)!.id);
    for (const id of first) {
      if (this.bound.has(id)) continue; const who = this.arm.scene.children.find(o => this.askedAs.get(o)?.id === id && this.askedAs.get(o)?.call === 'human'), had = who && this.askedAs.get(who); if (!who || !had || who.userData.armatureWay) continue; const spec = { ...had.spec }, plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
      const deeds = this.said.flatMap(s => saidOf(s, w => this.alive(w), w => this.isThing(w))).filter(q => q.who === who).map(q => q.rest.trim()).filter(Boolean), onGround = (x: string): boolean => /\b(?:dig|shovel|sweep|swept|rak|hoe|draw|paint|writ|chalk|plant|mop|scrub|spread|pour|water|sow|plough|scratch|sprinkl|scatter|measur|mark)/i.test(x), deed = deeds.find(onGround) ?? deeds.find(x => !/^(?:is |are )?(?:stand|sit|kneel|smil|look|wear|watch)/i.test(x)) ?? deeds[0] ?? '';
      const ask = personAsks(who, this.contacts(), had.spec, deed.slice(0, 80), onGround), { hold, doing, arms, ...more } = ask.is; this.toBeSo.push(...ask.meant.map(m => ({ ...m, touch: true }))); this.bound.add(had.id);
      // What the program has said itself in the same words stays as it is.
      const same = (a: unknown, b: unknown): boolean => (this.close(a) ?? a) === (this.close(b) ?? b), own = plain(spec.doing) ? spec.doing : null; let changed = false;
      if (doing !== undefined && !(own && plain(doing) && same(own.with, doing.with) && own.at !== undefined && own.with !== undefined && !Array.isArray(doing.at))) { spec.doing = doing; delete spec.hold; changed = true; }
      if (hold !== undefined) { const h = hold as Record<string, unknown>, to = Object.values(h).some(v => plain(v)), was = plain(spec.hold) ? spec.hold : null, kept = !!was && Object.keys(h).every(k => was[k] !== undefined && same(plain(was[k]) ? (was[k] as Record<string, unknown>).part ?? (was[k] as Record<string, unknown>).thing : was[k], plain(h[k]) ? (h[k] as Record<string, unknown>).part : h[k])); if (doing === undefined && own && !to && Object.values(h).some(v => same(own.with, v))) { /* the work it is told has it in hand */ } else if (!kept || to) { spec.hold = h; if (to && doing === undefined) delete spec.doing; changed = true; } }
      if (plain(spec.arms) && (spec.hold !== had.spec.hold || spec.doing !== had.spec.doing)) { const { right, left, both } = spec.arms as Record<string, unknown>, h = plain(spec.hold) ? spec.hold : {}, busy = (s: string): boolean => h[s] !== undefined && plain(h[s]) || h.both !== undefined || plain(spec.doing); const next = { ...(busy('right') ? {} : right ?? both ? { right: right ?? both } : {}), ...(busy('left') ? {} : left ?? both ? { left: left ?? both } : {}) }; if (Object.keys(next).length) spec.arms = next; else delete spec.arms; }
      if (arms !== undefined) { const was = plain(spec.arms) ? spec.arms : {}, { both, ...rest } = was; spec.arms = { ...(both !== undefined ? { right: both, left: both } : {}), ...rest, ...(arms as object) }; changed = true; }
      for (const [k, v] of Object.entries(more)) if (!(k === 'on' && same(spec.on, v))) { spec[k] = v; changed = true; } if (!changed) continue;
      const next = this.anew(who, had.id, spec); mended(`${next.name}: ${this.touchSaid.filter(q => this.contacts().some(c => c.said === q.said && (c.a.o === next || c.b.o === next))).map(q => `"${q.said}"`).slice(0, 5).join(', ')}: made so (${brief2(Object.fromEntries(Object.entries({ hold: spec.hold, doing: spec.doing, arms: arms as unknown, ...more }).filter(([, v]) => v !== undefined)))})`);
    }
    // Animals, and one thing with another: by the kit's own ways of putting them there.
    for (const c of this.contacts()) {
      const A = c.a.o, B = c.b.o; if (!A || c.near && !B || (!B && !c.b.ground) || (B && LIVES.has(B) && this.askedAs.get(B)?.call === 'human') || this.askedAs.get(A)?.call === 'human') continue; const small = (x: THREE.Object3D, y: THREE.Object3D): boolean => new THREE.Box3().setFromObject(x).getSize(new THREE.Vector3()).length() < 0.75 * new THREE.Box3().setFromObject(y).getSize(new THREE.Vector3()).length(), add = (how: Meant['how'], b: string, said: string): void => { this.toBeSo.push({ a: A.name, how, b, said, touch: true }); };
      if (LIVES.has(A)) { if (!B) continue; if (MOUTH.test(c.a.place)) add(!LIVES.has(B) && heldBy(B, 1.7, true) && (small(B, A) || this.runs(B).more > 2.5) ? (this.contacts().some(q => q.a.o === B && q.b.ground) && this.runs(B).more > 1.8 ? 'drags' : 'holds') : 'mouths', B.name, `${A.name} has ${B.name} in its mouth`); else if (/\b(?:paws?|forepaws?|claws?|talons|hands?)\b/.test(c.a.place) && small(B, A)) add('holds', B.name, `${A.name} has ${B.name} in its paws`); else if (/\bnose\b|\bsnout\b/.test(c.a.place)) add('mouths', B.name, c.said); else if (!c.near && !LIVES.has(B)) add(/\binside\b/.test(c.b.place) ? 'in' : 'on', B.name, c.said); else if (c.near) add('faces', B.name, c.said); continue; }
      if (!B || A === B) continue; if (c.near) { add('beside', B.name, c.said); continue; } const into = /\binside\b/.test(c.b.place) || this.said.some(s => new RegExp(`\\b${single(A.name.split('-').at(-1)!)}.{0,40}\\b(?:in|into|inside)\\b.{0,30}\\b${single(B.name.split('-').at(-1)!)}`, 'i').test(s));
      if (MOUTH.test(c.b.place) && LIVES.has(B)) { if (small(A, B)) this.toBeSo.push({ a: B.name, how: 'mouths', b: A.name, said: c.said, touch: true }); continue; } if (this.contacts().some(q => (q.a.o === A && q.b.o && sideOf(q.b.place)) || (q.b.o === A && q.a.o && sideOf(q.a.place)))) continue; /* it is in somebody's hand */
      add(into ? 'in' : /\b(?:front|side|left|right)\b/.test(c.b.place) || /\bwall\b/.test(B.name) && !/\btop\b/.test(c.b.place) ? 'against' : 'on', B.name, c.said);
    }
  }
  /** What a sentence says of the hands and the stance of somebody whose contacts were said is not made so a second time, by a guess. */
  private unsaid(): void {
    if (!this.bound.size) return; const tied = (w: string): boolean => this.named(w).some(x => this.bound.has(this.askedAs.get(x.o)?.id ?? '')); for (let i = this.toBeSo.length - 1; i >= 0; i--) { const m = this.toBeSo[i]; if (!m.touch && ['at', 'holds', 'in', 'on', 'mouths', 'against', 'drags', 'lands'].includes(m.how) && (tied(m.a) || (m.how === 'holds' && tied(m.b)))) this.toBeSo.splice(i, 1); }
  }
  /** How each contact stands now: how far apart the two sides of it are, in metres, and whether that is touching. Null where it cannot be told. */
  touchesNow(): { said: string; apart: number | null; ok: boolean | null; lost: string | null }[] {
    if (!this.touchSaid.length) return []; this.arm.scene.updateMatrixWorld(true); return this.contacts().map(c => { const lost = [c.a, c.b].filter(e => !e.o && !e.ground).map(e => e.words); if (lost.length) return { said: c.said, apart: null, ok: false, lost: lost.join(' and ') }; const d = c.a.ground || c.b.ground ? null : apart(c); return { said: c.said, apart: d === null ? null : +d.toFixed(3), ok: d === null ? null : touching(c, d), lost: null }; });
  }
  /** Whoever chases, follows or herds another is behind them, turned the way they go and going as they do; and both are seen, from beside or half from before. */
  private goesAfter(): void {
    for (const said of [...this.said]) {
      const m = afterWhom(said); if (!m) continue; const all = (t: string): THREE.Object3D[] => { const words = t.replace(/\s+(?:across|over|through|down|up|along|into|in|on|at|past|round|around|with|while|as|by|from|towards?|out|off)\s.*$/i, '').toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2).reverse(); for (const w of words) { const l = this.alive(w); if (l.length) return l; } return []; };
      const behind = all(m.behind), ahead = all(m.ahead).filter(o => !behind.includes(o)), first = ahead[0]; if (!behind.length || !first || behind.some(o => o.userData.armatureHeldBy || o.userData.armatureOn) || first.userData.armatureHeldBy) continue;
      const norm = (v: number): number => ((v % 360) + 540) % 360 - 180, box = (o: THREE.Object3D): THREE.Box3 => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); }, mid = (o: THREE.Object3D): THREE.Vector3 => box(o).getCenter(new THREE.Vector3()).setY(0), long = (o: THREE.Object3D): number => { const s = box(o).getSize(new THREE.Vector3()); return this.askedAs.get(o)?.call === 'human' ? 0.45 : Math.max(s.x, s.z); };
      const way = (o: THREE.Object3D): number => { const l = (this.askedAs.get(o)?.spec.move as { along?: unknown } | undefined)?.along, p = Array.isArray(l) && l.length > 1 ? l.map(q => asPoint(q)) : null, a = p?.[0], b = p?.[1]; if (a && b) { const x = b[0] - a[0], z = (b[b.length > 2 ? 2 : 1] ?? 0) - (a[a.length > 2 ? 2 : 1] ?? 0); if (Math.hypot(x, z) > 0.05) return THREE.MathUtils.radToDeg(Math.atan2(x, z)); } return Number(o.userData.armatureFacing) || 0; };
      const lead = ahead.reduce((a, o) => (mid(o).sub(mid(behind[0])).length() < mid(a).sub(mid(behind[0])).length() ? o : a), first), f = way(lead), dir = new THREE.Vector3(Math.sin(deg(f)), 0, Math.cos(deg(f))), side = new THREE.Vector3(dir.z, 0, -dir.x), from = mid(lead), L = Math.max(...behind.map(long)), gap = long(lead) / 2 + L / 2 + (m.runs ? 0.55 : 0.4) * Math.max(long(lead), L);
      const off = behind.map(o => { const v = mid(o).sub(from); return { o, back: -v.dot(dir), aside: v.dot(side) }; }), fine = off.every(q => q.back > 0.75 * (long(lead) + long(q.o)) / 2 && q.back < 9 * gap && Math.abs(q.aside) < 0.9 * q.back + 0.3 && Math.abs(norm(way(q.o) - f)) < 40), done: string[] = [];
      if (!fine) { const row = Math.max(1, Math.ceil(Math.sqrt(behind.length) - 0.2)), W = Math.max(...behind.map(o => { const s = box(o).getSize(new THREE.Vector3()); return Math.min(s.x, s.z); })); off.sort((a, b) => a.aside - b.aside).forEach((q, i) => {
        const r = Math.floor(i / row), n = Math.min(row, behind.length - r * row), k = i - r * row, aside = (k - (n - 1) / 2) * 1.5 * Math.max(W, 0.35 * L) + (behind.length > 1 ? 0.22 * W * Math.sin(5.1 * i + 1) : 0), back = gap + r * 1.3 * L + (k % 2 ? 0.45 * L : 0), to = from.clone().addScaledVector(dir, -back).addScaledVector(side, aside), had = this.askedAs.get(q.o)!, turn = Math.round(norm(f - THREE.MathUtils.radToDeg(Math.atan2(aside, back)) * 0.6)), at0 = asPoint(had.spec.at) ?? [0, 0, 0], was = String((had.spec.pose as { name?: string } | null)?.name ?? had.spec.pose ?? ''), still = /^(?:|stand\w*|sit\w*|walk\w*|calling|alert|idle|rest\w*|graz\w*)$/i.test(was), mv = had.spec.move && typeof had.spec.move === 'object' ? had.spec.move as Record<string, unknown> : null;
        const spec: Record<string, unknown> = { ...had.spec, at: [+to.x.toFixed(3), at0.length > 2 ? at0[1] ?? 0 : 0, +to.z.toFixed(3)], facing: turn, ...(still && !mv ? { pose: m.runs ? 'run' : 'walk' } : {}) }; if (mv && Array.isArray(mv.along)) { const far = Math.max(2, ...(mv.along as unknown[]).map(asPoint).filter(p => p).map((p, _i, l) => Math.hypot(p![0] - l[0]![0], (p!.at(-1) ?? 0) - (l[0]!.at(-1) ?? 0)))); spec.move = { ...mv, along: [[+to.x.toFixed(3), +to.z.toFixed(3)], [+(to.x + dir.x * far).toFixed(3), +(to.z + dir.z * far).toFixed(3)]] }; } delete spec.on; this.anew(q.o, had.id, spec); done.push(had.id); }); }
      const q = this.shots[0] as unknown as { from?: { side?: number }; solved?: unknown } | undefined; if (q && !q.solved && !this.brought) { const now = Number(q.from?.side) || 0, a = Math.abs(norm(now - f)); if (a < 30 || a > 122) { const best = [f + 52, f - 52].map(norm).sort((x, y) => Math.abs(norm(x - now)) - Math.abs(norm(y - now)))[0]; q.from = { ...q.from, side: Math.round(best) }; done.push(`the picture is taken from side ${Math.round(best)}, where both are seen`); } }
      if (done.length) mended(`"${said.slice(0, 60)}": ${done.join(', ')}: behind ${lead.name} now, going the same way`); return;
    }
  }
  /** Two who dance, shake hands or hug are seen from beside: from before or behind, one hides the other. */
  private pairSeen(): void {
    const q = this.shots[0] as unknown as { from?: { side?: number }; solved?: unknown } | undefined; if (q?.solved || (!q && !this.brought)) return; const seen = [...new Set(this.photoOf.map(o => this.standsFor.get(o) ?? o))], both = seen.map(o => o.userData.armaturePair as THREE.Object3D[] | undefined).find(l => Array.isArray(l) && l.length === 2 && l.every(o => (this.standsFor.get(o) ?? o).parent)) ?? this.faceToFace(seen); if (!both) return; if (this.brought) { this.pairTurned(both); return; } if (!q || (q as { paired?: boolean }).paired) return; (q as { paired?: boolean }).paired = true;
    const [a, b] = both.map(o => new THREE.Box3().setFromObject(this.standsFor.get(o) ?? o).getCenter(new THREE.Vector3())), way = b.clone().sub(a).setY(0); if (way.length() < 0.12) return; const norm = (v: number): number => ((v % 360) + 540) % 360 - 180, along = THREE.MathUtils.radToDeg(Math.atan2(way.x, way.z)), side = Number(q.from?.side) || 0, best = [along + 90, along - 90].map(norm).sort((x, y) => Math.abs(norm(x - side)) - Math.abs(norm(y - side)))[0]; if (Math.abs(norm(best - side)) < 38) return;
    q.from = { ...q.from, side: Math.round(best) }; mended(`photo: ${both.map(o => o.name).join(' and ')} stood one before the other; they are seen from beside (side: ${Math.round(best)})`);
  }
  /** Two and no more, each turned to the other: across a table, over a net, nose to nose. */
  private faceToFace(seen: THREE.Object3D[]): THREE.Object3D[] | undefined {
    const l = seen.filter(o => LIVES.has(o) && o.parent && typeof o.userData.armatureFacing === 'number' && !o.userData.armatureHeldBy); if (l.length !== 2) return undefined; const [a, b] = l.map(o => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3())), way = Math.atan2(b.x - a.x, b.z - a.z), off = (o: THREE.Object3D, to: number): number => Math.abs(Math.atan2(Math.sin(deg(o.userData.armatureFacing as number) - to), Math.cos(deg(o.userData.armatureFacing as number) - to))); return Math.hypot(b.x - a.x, b.z - a.z) < 4.5 && off(l[0], way) < 0.9 && off(l[1], way + Math.PI) < 0.9 ? l : undefined;
  }
  /** In a room the viewer stands where the room was given its view: two who sit one before the other there are turned to sit side on, with the table between them, what they sit on and what they have. */
  private pairTurned(both: THREE.Object3D[]): void {
    if (both.some(o => o.userData.armaturePairTurned)) return; const cam = this.brought!.camera, now = both.map(o => this.standsFor.get(o) ?? o), box = (o: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(o), [A, B] = now.map(box), a = A.getCenter(new THREE.Vector3()), b = B.getCenter(new THREE.Vector3()), mid = a.clone().add(b).multiplyScalar(0.5).setY(0), eye = cam.getWorldPosition(new THREE.Vector3()), look = Math.atan2(eye.x - mid.x, eye.z - mid.z), way = Math.atan2(b.x - a.x, b.z - a.z), off = Math.abs(Math.atan2(Math.sin(2 * (way - look)), Math.cos(2 * (way - look)))) / 2; if (off > deg(42)) return;   // half a turn is no turn: the line between them counts, not which of them is nearer
    const reach = new THREE.Box3().union(A).union(B).expandByScalar(0.06), own = this.arm.scene.children.filter(o => { if (now.includes(o)) return true; if (!WHOLE.has(o) || o.userData.armatureShell || COUNTRY.has(o) || o.userData.armatureAir) return false; const q = box(o), s = q.getSize(new THREE.Vector3()), c = q.getCenter(new THREE.Vector3()); return !q.isEmpty() && Math.max(s.x, s.z) < 3.4 && (reach.containsPoint(c.clone().setY((reach.min.y + reach.max.y) / 2)) || now.some(p => o.userData.armatureHeldBy === p)); });
    const turn = Math.atan2(Math.sin(look + Math.PI / 2 - way), Math.cos(look + Math.PI / 2 - way)), by = Math.abs(turn) > Math.PI / 2 ? turn - Math.sign(turn) * Math.PI : turn, others = this.arm.scene.children.filter(o => WHOLE.has(o) && !own.includes(o) && !o.userData.armatureShell && !COUNTRY.has(o) && !o.userData.armatureAir && !LAID.has(o)).map(box).filter(q => !q.isEmpty() && q.max.y > 0.12), clash = (): boolean => own.some(o => { const q = box(o).expandByScalar(-0.04); return others.some(r => r.intersectsBox(q)); }), before = clash(); for (const o of own) this.turnAbout(o, mid, by); if (clash() && !before) { for (const o of own) this.turnAbout(o, mid, -by); return; }
    for (const o of now) o.userData.armaturePairTurned = true; mended(`${now.map(o => o.name).join(' and ')} were one before the other as the room is seen; they are turned to be seen from beside, with what is between them`);
  }
  /** A load on somebody's back lies against it all the way, leans as they do, and reaches from their hips up. */
  private ontoTheBack(what: THREE.Object3D, who: THREE.Object3D): boolean {
    const P = (who as { places?: Record<string, number[]> }).places ?? {}, face = who.userData.armatureFacing as number | undefined; if (!P.back || !P.hips || !P.neck || typeof face !== 'number') return false; const v = (k: string): THREE.Vector3 => new THREE.Vector3(...(P[k] as [number, number, number])), up = v('neck').sub(v('hips')), ahead = new THREE.Vector3(Math.sin(deg(face)), 0, Math.cos(deg(face))), lean = Math.atan2(up.dot(ahead), up.y); if (up.y < 0.2 || Math.abs(lean) > 1.3) return false;
    const aim = Number(this.askedAs.get(what)?.spec.facing) || 0; this.turnAbout(what, new THREE.Box3().setFromObject(what).getCenter(new THREE.Vector3()), Math.atan2(Math.sin(deg(face - aim)), Math.cos(deg(face - aim)))); const A = new THREE.Box3().setFromObject(what), s = A.getSize(new THREE.Vector3()), c = A.getCenter(new THREE.Vector3()), side = new THREE.Vector3(ahead.z, 0, -ahead.x), p = new THREE.Vector3(); let front = -Infinity; what.updateMatrixWorld(true); what.traverse(o => { const g = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry.getAttribute('position') : null; if (!g) return; for (let i = 0, step = Math.max(1, Math.floor(g.count / 900)); i < g.count; i += step) front = Math.max(front, p.fromBufferAttribute(g, i).applyMatrix4(o.matrixWorld).sub(c).dot(ahead)); });
    // Its foot at the hips where it is long, its middle at the middle of the back where it is short; touching the back, and tipped forward with it.
    const back = v('back'), hips = v('hips'), tall = Math.max(0.5, new THREE.Box3().setFromObject(who).getSize(new THREE.Vector3()).y), low = s.y > 0.42 * tall ? hips.y - 0.04 * tall : back.y - s.y / 2, by = back.clone().addScaledVector(ahead, -front + 0.012).setY(0).sub(new THREE.Vector3(c.x, 0, c.z)); by.y = low - A.min.y; const l = [...this.along(what)].filter(o => o !== who); for (const o of l) this.carryBy(o, by);
    const pivot = hips.clone().addScaledVector(ahead, -0.02), turn = new THREE.Quaternion().setFromAxisAngle(side, lean * 0.92); for (const o of l) { o.position.sub(pivot).applyQuaternion(turn).add(pivot); o.quaternion.premultiply(turn); for (const q of Object.values((o as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(q) && q.length === 3) { p.set(q[0], q[1], q[2]).sub(pivot).applyQuaternion(turn).add(pivot).toArray(q); } o.updateMatrixWorld(true); o.userData.armatureStays = true; o.userData.armatureOn = [who]; this.arm.allow.floating(o, `it is on the back of ${who.name}`); this.arm.allow.overlap(o, who, 'it is on their back'); } delete what.userData.armatureSetDown; if (who.parent === this.arm.scene) what.userData.armatureHeldBy = who;
    mended(`${what.name}: it is on the back of ${who.name} now, from the hips up`); return true;
  }
  /** Something that stands somewhere, turned round an upright line together with all that is known of where its parts are. */
  private turnAbout(o: THREE.Object3D, pivot: THREE.Vector3, angle: number): void {
    const up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), round = (p: number[]): void => { v.set(p[0], 0, p[2]).sub(pivot).applyAxisAngle(up, angle).add(pivot); p[0] = v.x; p[2] = v.z; }, y = o.position.y; o.position.sub(pivot).applyAxisAngle(up, angle).add(pivot); o.position.y = y; o.rotateOnWorldAxis(up, angle);
    for (const p of new Set([...Object.values((o as { places?: Record<string, number[]> }).places ?? {}), ...((o.userData.armatureRests as number[][] | undefined) ?? [])])) if (Array.isArray(p) && p.length === 3) round(p); const h = o.userData.armatureHands as { at: number[] } | undefined; if (h) { const at = [...h.at]; round(at); h.at = at; } if (typeof o.userData.armatureFacing === 'number') o.userData.armatureFacing = THREE.MathUtils.euclideanModulo((o.userData.armatureFacing as number) + THREE.MathUtils.radToDeg(angle) + 180, 360) - 180; o.updateMatrixWorld(true);
  }
  /** "Laughing as they walk down the aisle", and the picture shows two backs: where a sentence tells of a face, the viewer is on that side of them, or they come towards where the picture is taken from. */
  private facesSeen(): void {
    const text = this.said.join(' . '), told = /\b(?:laugh\w*|smil\w*|grin\w*|cry|cries|crying|weep\w*|tears|frown\w*|scowl\w*|wink\w*|sings?|singing|shout\w*|yawn\w*|blush\w*|faces?|expressions?|gasp\w*|surprised?|pout\w*|pleased|proud\w*)\b/i.test(text); if (/\b(?:from behind|back view|from the back|turned away|away from (?:us|the viewer|the camera)|their backs?|her back|his back|back to (?:us|the viewer|the camera))\b/i.test(text)) return;
    // Nothing said of a face: it is still the face one wants to see of whoever the picture is of, but not of somebody who walks away or takes in a view.
    if (!told && /\b(?:walk\w*|rid\w*|go(?:es|ing)?|sail\w*|disappear\w*|fad\w*|head\w*|wander\w*) (?:off|away|into|out|towards?)\b|\b(?:look|gaz|star|watch|overlook|point|admir|fac)(?:e?s|ing)? (?:[a-z]+ly )?(?:out|over|across|at|towards?|up|the|into|down)\b|\bdistance\b|\bhorizon\b|\bsilhouettes?\b/i.test(text)) return;
    const people = (this.photoOf.length ? this.photoOf : this.arm.scene.children).map(o => this.standsFor.get(o) ?? o).filter(o => this.askedAs.get(o)?.call === 'human' && o.parent && typeof o.userData.armatureFacing === 'number'); if (!people.length) return; const q = this.shots[0], cam = this.brought?.camera ?? null, norm = (v: number): number => ((v % 360) + 540) % 360 - 180;
    // Who goes along with them turns with them.
    for (const o of this.arm.scene.children) if (!people.includes(o) && this.askedAs.get(o)?.call === 'human' && typeof o.userData.armatureFacing === 'number' && people.some(p => Math.abs(norm((p.userData.armatureFacing as number) - (o.userData.armatureFacing as number))) < 45 && new THREE.Box3().setFromObject(p).expandByScalar(1).intersectsBox(new THREE.Box3().setFromObject(o)))) people.push(o);
    const from = (o: THREE.Object3D): number => { if (!cam) return Number((q as { from?: { side?: number } } | undefined)?.from?.side) || 0; const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()), e = cam.getWorldPosition(new THREE.Vector3()); return THREE.MathUtils.radToDeg(Math.atan2(e.x - c.x, e.z - c.z)); }, off = people.map(o => norm((o.userData.armatureFacing as number) - from(o))); if (!off.every(v => Math.abs(v) > 112)) return;
    if (!cam && q && !q.solved) { const f = people[0].userData.armatureFacing as number, c0 = new THREE.Box3().setFromObject(people[0]).getCenter(new THREE.Vector3()), busy = this.photoOf.some(o => { const p = this.standsFor.get(o) ?? o; if (people.includes(p) || !p.parent || p.userData.armatureHeldBy) return false; const c = new THREE.Box3().setFromObject(p).getCenter(new THREE.Vector3()), far = Math.hypot(c.x - c0.x, c.z - c0.z); return far > 0.15 && far < 3 && Math.abs(norm(THREE.MathUtils.radToDeg(Math.atan2(c.x - c0.x, c.z - c0.z)) - f)) < 60; }), /* with something before them they are seen from beside it, and it with them */ turn = busy ? 56 : 28, side = Math.round(norm(f + (off[0] > 0 ? -turn : turn))); (q as { from?: { side?: number } }).from = { ...(q as { from?: { side?: number } }).from, side }; mended(`photo: ${told ? 'the picture tells of a face, and ' : ''}${people.map(o => o.name).join(' and ')} ${people.length > 1 ? 'were' : 'was'} seen from behind; it is taken from their front (side: ${side})`); return; }
    if (!cam) return; const turned: string[] = []; people.forEach((o, i) => { const had = this.askedAs.get(o)!; if (had.spec.doing !== undefined || /sit|lie|kneel/.test(String(had.spec.pose)) || (had.spec.move !== undefined && had.spec.move !== false)) return; const facing = Math.round(norm(from(o) + Math.sign(off[i] || 1) * (180 - Math.abs(off[i])))); this.anew(o, had.id, { ...had.spec, facing, ...(typeof had.spec.look === 'string' && /^(away|forward)$/.test(had.spec.look) ? { look: undefined } : {}) }); turned.push(had.id); }); if (turned.length) mended(`${turned.join(' and ')}: the picture tells of a face, and the back was turned to it; they come towards the viewer now (facing: 0 is towards the viewer)`);
  }
  /** What sits on somebody's finger, lies in a hand, rides on a shoulder or a back is there, and the arm is held out for it: "a butterfly on a child's outstretched finger".
   * What is that small is lost in a picture of the whole of somebody: it is taken from nearer. */
  private onSomebody(): void {
    for (const m of this.toBeSo) { if (m.how !== 'on' && m.how !== 'in') continue; const p = /^(?:(.*?)['\u2019]s?\s+|(?:his|her|its|their|the|an?|one)\s+)?(?:[a-z-]+\s+){0,2}?(finger|fingertip|thumb|hand|palm|fist|wrist|forearm|arm|shoulder|head|lap|knee|back|chin|forehead|nose|horn|snout|trunk|rump)s?$/i.exec(m.b.trim()); if (!p) continue;
      const living = this.arm.scene.children.filter(o => LIVES.has(o) && WHOLE.has(o)), all = this.named(m.a).filter(x => !x.at && x.o.userData.armatureDescribed).map(x => x.o), /* of a pile, the one that all the others are on */ low = (o: THREE.Object3D): number => new THREE.Box3().setFromObject(o).min.y, what0 = all.length > 1 && /\b(?:pile|stack|tower|heap|load|several|all)\b|s$/i.test(m.a) ? [...all].sort((x, y) => low(x) - low(y))[0] : all[0], who0 = (p[1] ? this.named(p[1]).map(x => x.o) : living).filter(o => o !== what0 && LIVES.has(o)); if (!what0 || who0.length !== 1) continue; let who = who0[0]; const what = what0; if (all.some(o => (o.userData.armatureOn as THREE.Object3D[] | undefined)?.includes(who))) { this.sat.add(m); continue; }
      // Told to have it in hand as well as on the head, the back or the chin, they have it where the sentence says: it is taken out of their hands.
      if (what.userData.armatureHeldBy === who && /^(?:back|head|chin|forehead|shoulder)$/i.test(p[2]) && this.askedAs.get(who)?.call === 'human') { const had = this.askedAs.get(who)!, { hold: _h, doing: _d, ...rest } = had.spec; void [_h, _d]; who = this.anew(who, had.id, rest); }
      if (what.userData.armatureHeldBy || what.userData.armatureWay || who.userData.armatureWay || this.along(what).has(who)) continue; const box = (o: THREE.Object3D): THREE.Box3 => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); }, s = box(what).getSize(new THREE.Vector3()), W = box(who).getSize(new THREE.Vector3()), long = Math.max(s.x, s.y, s.z), part = p[2].toLowerCase(); if (long > (/^(?:back|head|chin|shoulder)$/.test(part) ? 1.3 : 0.75) * Math.max(W.x, W.y, W.z)) continue;
      const had = this.askedAs.get(who), human = had?.call === 'human', limb = /finger|thumb|hand|palm|fist|wrist|arm/.test(part); let side = /left/i.test(m.b) ? 'left' : 'right';
      if (human && limb) {
        const said = (had!.spec.arms && typeof had!.spec.arms === 'object' ? had!.spec.arms : {}) as Record<string, Record<string, unknown> | undefined>, out = (['right', 'left'] as const).find(k => /forward|out|up|side|front/i.test(String(said[k]?.reach ?? ''))); if (out && !/left|right/i.test(m.b)) side = out; const hold = had!.spec.hold && typeof had!.spec.hold === 'object' && !(had!.spec.hold as THREE.Object3D).isObject3D ? { ...had!.spec.hold as Record<string, unknown> } : null; if (hold) delete hold[side]; const { doing: _doing, hold: _hold, ...rest } = had!.spec; void [_doing, _hold];
        const own = (PeopleDoor as { bearsOn?: (part: string, spec: Record<string, unknown>) => Record<string, unknown> | null }).bearsOn?.(m.b, rest) ?? undefined, looks = rest.look === undefined || (typeof rest.look === 'string' && !/^(viewer|up|down|left|right|away|forward|back|ahead|sideways)$/.test(rest.look) && !this.whose(rest.look)); who = this.anew(who, had!.id, { ...rest, ...(hold && Object.keys(hold).length ? { hold } : {}), ...(own === undefined ? { arms: { ...said, [side]: { bend: 40, ...(out === side ? said[side] : { reach: 'forward' }), hand: /finger|thumb/.test(part) ? 'point' : part === 'fist' ? 'fist' : 'open' } } } : own ?? {}), ...(looks ? { look: what } : {}) });
        { const a = (own?.arms ?? said) as Record<string, { hand?: unknown; reach?: unknown } | undefined>, k = (['right', 'left'] as const).find(q => /point|open|flat|palm/.test(String(a[q]?.hand ?? ''))) ?? (['right', 'left'] as const).find(q => /forward|out|up|side|front/i.test(String(a[q]?.reach ?? ''))); if (own && k) side = k; }
      }
      // On a chin or a brow it stands on a head laid back; what is on a back or a head is carried by whoever stands or walks, and their hands are not held out before them.
      if (human && /^(?:chin|forehead|nose)$/.test(part) && long > 0.12) { const head = had!.spec.head && typeof had!.spec.head === 'object' ? had!.spec.head as Record<string, unknown> : {}, { hold: _h, doing: _d, look: _l, ...rest } = had!.spec; void [_h, _d, _l]; who = this.anew(who, had!.id, { ...rest, head: { ...head, nod: -34, tilt: 0, turn: 0 }, arms: { both: { reach: 'out', bend: 28, hand: 'open' } } }); /* from before, what stands on a chin hides the face under it */ const q = this.shots[0] as unknown as { from?: { side?: number }; solved?: unknown } | undefined, face = who.userData.armatureFacing as number | undefined; if (q && !q.solved && !this.brought && typeof face === 'number') { const norm = (v: number): number => ((v % 360) + 540) % 360 - 180, off = norm((Number(q.from?.side) || 0) - face); if (Math.abs(off) < 50) q.from = { ...q.from, side: Math.round(norm(face + (off < 0 ? -64 : 64))) }; } }
      else if (human && part === 'back' && this.askedAs.get(who)?.spec.hold !== undefined) { const { hold: _h, doing: _d, ...rest } = had!.spec; void [_h, _d]; who = this.anew(who, had!.id, rest); }
      who.updateMatrixWorld(true); if (human && part === 'back' && this.ontoTheBack(what, who)) { this.sat.add(m); continue; }
      const P = (who as { places?: Record<string, number[]> }).places ?? {}, key = [...(part === 'finger' || part === 'fingertip' || part === 'thumb' ? [`finger-${side}`, `${side}-finger`, `${side}-hand`] : /hand|palm|fist/.test(part) ? [`palm-${side}`, `${side}-palm`, `${side}-hand`] : /wrist|arm/.test(part) ? [`wrist-${side}`, `${side}-wrist`] : part === 'shoulder' ? [`shoulder-${side}`, `${side}-shoulder`] : part === 'knee' ? [`${side}-knee`] : part === 'head' ? ['head-top', 'crown', 'head'] : part === 'nose' || part === 'snout' ? ['nose', 'bill-tip'] : part === 'horn' ? ['horn-tip', 'horn', 'head'] : [part]), ...(part === 'back' ? ['withers'] : [])].find(k => P[k]); if (!key) continue;
      // On a shoulder or a back it is on the skin and the coat over the joint, not in it; on a hand it is where the hand is.
      const at = new THREE.Vector3(...(P[key] as [number, number, number])), top = limb ? null : tops(who, at.x, at.z).filter(y => y > at.y - 0.05 * W.y)[0] ?? null, A = box(what), c = A.getCenter(new THREE.Vector3()), foot = (LIVES.has(what) ? Object.entries((what as { places?: Record<string, number[]> }).places ?? {}).filter(([k]) => /foot|feet|claw|toe/.test(k)).map(([, q]) => q[1]).sort((a, b) => a - b)[0] : undefined) ?? A.min.y;
      const by = new THREE.Vector3(at.x - c.x, (top ?? at.y + (limb ? 0.012 * (W.y / 1.7) : 0)) - foot, at.z - c.z); if (by.length() > 0.01) for (const o of this.along(what)) this.carryBy(o, by); for (const o of this.along(what)) { o.userData.armatureStays = true; o.userData.armatureOn = [who]; this.arm.allow.floating(o, `it sits on the ${part} of ${who.name}`); } this.arm.allow.overlap(what, who, `it sits on the ${part}`); delete what.userData.armatureSetDown; this.sat.add(m);
      const shot = this.shots[0]?.photo as { crop?: Crop } | undefined; let near = ''; if (human && shot && !shot.crop && long < 0.17 * W.y && this.photoOf.some(o => o === who || this.standsFor.get(o) === who) && /finger|thumb|hand|palm|fist|wrist|arm|shoulder|head|nose/.test(part)) { const crop = this.cropOf('photo', long < 0.09 * W.y && !limb ? 'bust' : 'half', [who]); if (crop) { shot.crop = crop; near = ', and the picture is of it from near (crop: \'half\')'; } }
      mended(`${what.name}: "${m.said.slice(0, 70)}": it is on the ${part} of ${who.name} now${human && limb ? `, who holds ${part.startsWith('finger') ? 'a finger' : 'the hand'} out for it` : ''}${near}`);
    }
  }
  /** What is said to lean on something does: a guitar on a stool, a ladder against a tree, a bicycle against a fence. Its foot stands a little off, its back is to what holds it, and it goes back until the two touch. */
  private leansOn(): void {
    const RX = /((?:[\w'\u2019-]+\s+){1,9}?)(?:(?:is|are|was|stands?|standing|rests?|resting)\s+)?(?:lean(?:s|ing|t|ed)?|propped(?:\s+up)?)\s+(?:up\s+|back\s+)?(?:on|against|upon)\s+((?:[\w'\u2019-]+\s*){1,5}?)(?=[,.;:]|\s+(?:and|with|in|at|as|while|by|near|under|outside|inside)\b|$)/gi, up = new THREE.Vector3(0, 1, 0), done = new Set<THREE.Object3D>();
    for (const said of this.said.slice(0, 12)) for (const m of said.matchAll(RX)) {
      const head = m[1].trim().split(/\s+(?:with|of|in|that|which)\s+/i)[0].trim(), a = [m[1].trim(), head, head.split(/\s+/).pop() ?? ''].flatMap(w => (w ? this.named(w) : [])).find(x => !x.at && WHOLE.has(x.o) && !LIVES.has(x.o) && !GROWN.has(x.o) && !COUNTRY.has(x.o) && ['thing', 'vehicle'].includes(this.askedAs.get(x.o)?.call ?? ''))?.o, b = [m[2].trim(), m[2].trim().split(/\s+/).pop() ?? ''].flatMap(w => this.named(w)).find(x => x.o !== a && WHOLE.has(x.o) && !COUNTRY.has(x.o) && !HORIZON.has(x.o))?.o; if (!a || !b || done.has(a) || a.userData.armatureHeldBy || a.userData.armatureWay || a.userData.armatureLeans || b.userData.armatureHeldBy) continue; done.add(a);
      a.updateMatrixWorld(true); b.updateMatrixWorld(true); const A = new THREE.Box3().setFromObject(a), s = A.getSize(new THREE.Vector3()), B = new THREE.Box3().setFromObject(b), big = B.getSize(new THREE.Vector3()); if (A.isEmpty() || B.isEmpty() || s.y < 0.3 || s.y < 1.15 * Math.min(s.x, s.z) || big.y < 0.3 * s.y) continue;
      const f = THREE.MathUtils.degToRad(Number(a.userData.armatureFacing ?? this.askedAs.get(a)?.spec.facing) || 0), ahead = new THREE.Vector3(Math.sin(f), 0, Math.cos(f)), cycle = /bike|bicycle|motor|scooter|moped/i.test(`${m[1]} ${a.name}`), from = A.getCenter(new THREE.Vector3()).sub(B.getCenter(new THREE.Vector3())).setY(0), thin = big.x > 2.5 * big.z ? new THREE.Vector3(0, 0, Math.sign(from.z) || 1) : big.z > 2.5 * big.x ? new THREE.Vector3(Math.sign(from.x) || 1, 0, 0) : null, u = thin ?? (cycle ? (from.length() > 0.05 ? from.normalize() : new THREE.Vector3(0, 0, 1)) : ahead.clone()) /* away from what holds it */, side = new THREE.Vector3().crossVectors(up, u), to = cycle ? side.clone().multiplyScalar(Math.sign(side.dot(ahead)) || 1) : u, yaw = Math.atan2(to.x, to.z) - Math.atan2(ahead.x, ahead.z), told = /(\d{1,2})\s*(?:\u00b0|degrees?)/.exec(said), turn = THREE.MathUtils.degToRad(told && Number(told[1]) >= 4 && Number(told[1]) <= 32 ? Number(told[1]) : cycle ? 6 : 13), q = new THREE.Quaternion().setFromAxisAngle(side.clone().negate(), turn), floor = A.min.y, ends = (x: THREE.Box3, w: THREE.Vector3): [number, number] => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < 8; i++) { const v = new THREE.Vector3(i & 1 ? x.max.x : x.min.x, i & 2 ? x.max.y : x.min.y, i & 4 ? x.max.z : x.min.z).dot(w); lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; };
      const was = { p: a.position.clone(), q: a.quaternion.clone() }, foot = new THREE.Vector3((A.min.x + A.max.x) / 2, A.min.y, (A.min.z + A.max.z) / 2), M = new THREE.Matrix4().makeTranslation(foot.x, foot.y, foot.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeTranslation(-foot.x, -foot.y, -foot.z)), set = (N: THREE.Matrix4): void => { a.applyMatrix4(N); a.updateMatrixWorld(true); }; set(M); const all = M.clone(), go = (v: THREE.Vector3): void => { const T = new THREE.Matrix4().makeTranslation(v.x, v.y, v.z); set(T); all.premultiply(T); };
      // First clear of it, square before it (before a wall, wherever along it was put), then back until they meet.
      let now = new THREE.Box3().setFromObject(a); const [, bHi] = ends(B, u), [b0, b1] = ends(B, side), [aLo] = ends(now, u), [a0, a1] = ends(now, side), mid = (a0 + a1) / 2, along = b1 - b0 > 2.2 * (a1 - a0) ? Math.max(b0 + (a1 - a0) / 2, Math.min(b1 - (a1 - a0) / 2, mid)) : (b0 + b1) / 2; go(u.clone().multiplyScalar(bHi - aLo + 0.03).addScaledVector(side, along - mid).setY(floor - now.min.y)); now = new THREE.Box3().setFromObject(a);
      const plane = bHi + 0.015, ray = new THREE.Raycaster(), meshes = (o: THREE.Object3D): THREE.Mesh[] => { const l: THREE.Mesh[] = []; o.traverse(x => { if ((x as THREE.Mesh).isMesh && x.visible && !SOFT.has(x)) l.push(x as THREE.Mesh); }); return l; }, mine = meshes(a), its = meshes(b), [c0, c1] = ends(now, side), top = Math.min(now.max.y, B.max.y); let least = Infinity, high = 0; for (let i = 0; i < 15; i++) for (let j = 0; j < 24; j++) { const l = c0 + ((i + 0.5) / 15) * (c1 - c0), y = floor + 0.02 + ((j + 0.5) / 24) * (top - floor - 0.02), at = u.clone().multiplyScalar(plane).addScaledVector(side, l).setY(y); ray.set(at, u); const x = ray.intersectObjects(mine, false)[0]; if (!x) continue; ray.set(at, u.clone().negate()); const z = ray.intersectObjects(its, false)[0]; if (!z) continue; if (x.distance + z.distance < least) { least = x.distance + z.distance; high = y - floor; } }
      if (!Number.isFinite(least) || high < 0.28 * s.y) { a.position.copy(was.p); a.quaternion.copy(was.q); a.updateMatrixWorld(true); continue; } go(u.clone().multiplyScalar(-least + 0.0008));
      const v = new THREE.Vector3(); for (const p of Object.values((a as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(p) && p.length === 3) { v.set(p[0], p[1], p[2]).applyMatrix4(all); p[0] = v.x; p[1] = v.y; p[2] = v.z; } a.userData.armatureLeans = a.userData.armatureLain = a.userData.armatureStays = true; this.arm.allow.overlap(a, b, 'it leans there'); this.arm.allow.floating(a, `it leans on ${b.name}`); for (const x of this.toBeSo) if (x.said === said && /lean|propp/i.test(said)) this.sat.add(x);
      // Met head on it hides what it leans on, and nobody sees that it leans: from a little round to one side one does. A bicycle along a fence is seen from its side already.
      const shot = this.shots[0] as unknown as { from?: { side?: number }; solved?: unknown } | undefined; if (shot && !shot.solved && !cycle && this.photoOf.some(o => [a, b].includes(this.standsFor.get(o) ?? o))) { const norm = (v: number): number => ((v % 360) + 540) % 360 - 180, side = Number(shot.from?.side) || 0, face = THREE.MathUtils.radToDeg(Math.atan2(u.x, u.z)), off = norm(side - face); if (Math.abs(off) < 24) shot.from = { ...shot.from, side: Math.round(norm(face + (off < 0 ? -36 : 36))) }; }
      mended(`${a.name}: "${m[0].trim().slice(0, 70)}": it stood by itself; it leans on ${b.name} now, ${Math.round(THREE.MathUtils.radToDeg(turn))} degrees back`);
    }
  }
  /** Somebody "on her balcony", "on the roof", "in the doorway" is there, with the mat or rug under them, where the building has such a place and it can be stood on. */
  private toPlace(): void {
    const WHERE = /\b(?:on|at|in|onto|out on|up on)\s+(?:an?|the|her|his|their|its|my|our)\s+(?:[a-z-]+\s+){0,2}?(balcony|terrace|veranda|porch|roof ?tops?|roof|stage|stairs?|staircase|stoop|(?:front |door ?)?steps?|doorway|jetty|pier|platform|podium|landing)\b/i, ALSO: Record<string, string[]> = { terrace: ['terrace', 'porch', 'balcony'], veranda: ['porch', 'terrace'], porch: ['porch', 'entrance'], stoop: ['stoop', 'steps', 'step', 'entrance'], doorway: ['doorway', 'entrance', 'door'], staircase: ['stairs', 'steps'], stairs: ['stairs', 'steps'], stair: ['stairs', 'steps'], landing: ['landing', 'stairs'] };
    for (const said of this.said.slice(0, 10)) {
      const m = WHERE.exec(said); if (!m) continue; const word = m[1].toLowerCase().replace(/^roof ?tops?$/, 'roof').replace(/^(?:front |door ?)?steps?$/, 'stoop'), keys = ALSO[word] ?? [word], people = this.arm.scene.children.filter(o => this.askedAs.get(o)?.call === 'human' && o.parent && !o.userData.armatureHeldBy && !o.userData.armatureWay); let who = saidOf(said, w => this.alive(w)).map(q => q.who).find((o): o is THREE.Object3D => !!o && people.includes(o)); if (!who && people.length === 1) who = people[0]; if (!who || this.placedOn.has(who)) continue;
      const wholes = this.arm.scene.children.filter(o => WHOLE.has(o) && !LIVES.has(o) && !COUNTRY.has(o)); let found: { o: THREE.Object3D; at: THREE.Vector3 } | null = null; for (const k of keys) { for (const o of wholes) { const p = (o as { places?: Record<string, number[]> }).places?.[k]; if (Array.isArray(p) && p.length === 3) { found = { o, at: new THREE.Vector3(p[0], p[1], p[2]) }; break; } } if (found) break; } if (!found) continue; const { o: on, at } = found;
      const y = tops(on, at.x, at.z).filter(v => Math.abs(v - at.y) < 0.35).sort((a, b) => Math.abs(a - at.y) - Math.abs(b - at.y))[0]; if (y === undefined) continue; who.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(who), c = b.getCenter(new THREE.Vector3()); this.placedOn.add(who); if (Math.hypot(c.x - at.x, c.z - at.z) < 1.3 && Math.abs(b.min.y - y) < 0.3) continue;
      const by = new THREE.Vector3(at.x - c.x, y - b.min.y, at.z - c.z), under = wholes.filter(o => { if (o === on || o.userData.armatureHeldBy) return false; const q = new THREE.Box3().setFromObject(o), s = q.getSize(new THREE.Vector3()); return !q.isEmpty() && s.y < 0.2 && Math.max(s.x, s.z) < 2.6 && q.max.y < b.min.y + 0.12 && q.distanceToPoint(new THREE.Vector3(c.x, q.max.y, c.z)) < 0.9; }); let thick = 0; for (const o of under) { const q = new THREE.Box3().setFromObject(o), mid = q.getCenter(new THREE.Vector3()); this.carryBy(o, new THREE.Vector3(at.x - mid.x, y - q.min.y + 0.002, at.z - mid.z)); thick = Math.max(thick, q.max.y - q.min.y + 0.002); o.userData.armatureStays = true; }
      const had = this.askedAs.get(who)!, { on: _on, ...rest } = had.spec; void _on; try { const next = this.anew(who, had.id, { ...rest, at: [+at.x.toFixed(3), +(y + thick).toFixed(4), +at.z.toFixed(3)] }); this.placedOn.add(next); mended(`${had.id}: "${said.slice(0, 60)}": ${had.id} was ${brief(by.length())} m from there and is on the ${word} of ${on.name} now${under.length ? `, with ${under.map(o => o.name).join(' and ')}` : ''} (at: places.${keys.find(k => (on as { places?: Record<string, unknown> }).places?.[k])} of ${on.name})`); } catch { /* they stay where they were put */ }
    }
  }
  /** "People chatting on doorsteps", "neighbours on their balconies": each is at one of the nearest houses that have such a place, two of them side by side where there are more people than houses. */
  private toPlaces(): void {
    const MANY = /\b(?:on|at|in|out on|from)\s+(?:the |their |its |his |her )?(?:[a-z-]+\s+){0,1}?(door ?steps|front steps|stoops|balconies|porches|terraces|verandas|doorways|roof ?tops)\b/i, KEYS: [RegExp, string[]][] = [[/balcon/, ['balcony']], [/porch|verand/, ['porch', 'terrace', 'entrance']], [/terrace/, ['terrace', 'porch']], [/roof/, ['roof']], [/doorway/, ['doorway', 'entrance']], [/step|stoop/, ['stoop', 'steps', 'entrance', 'doorway']]];
    for (const said of this.said.slice(0, 6)) {
      const m = MANY.exec(said); if (!m) continue; const word = m[1].toLowerCase(), keys = KEYS.find(k => k[0].test(word))![1], people = this.arm.scene.children.filter(o => this.askedAs.get(o)?.call === 'human' && o.parent && !o.userData.armatureHeldBy && !o.userData.armatureWay && !this.placedOn.has(o)); if (!people.length) continue; const spots: { o: THREE.Object3D; at: THREE.Vector3; along: THREE.Vector3; used: number }[] = [];
      for (const o of this.arm.scene.children) { if (!WHOLE.has(o) || LIVES.has(o) || COUNTRY.has(o)) continue; const P = (o as { places?: Record<string, number[]> }).places, k = keys.find(q => Array.isArray(P?.[q])), d = P?.door ?? P?.front, c = P?.back ?? P?.top; if (!k || !P) continue; const at = new THREE.Vector3(...(P[k] as [number, number, number])), out = d && c ? new THREE.Vector3(d[0] - c[0], 0, d[2] - c[2]) : new THREE.Vector3(0, 0, 1); if (out.lengthSq() < 1e-6) out.set(0, 0, 1); out.normalize(); spots.push({ o, at, along: new THREE.Vector3(out.z, 0, -out.x), used: 0 }); }
      if (!spots.length) continue; for (const who of people) {
        who.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(who), c = b.getCenter(new THREE.Vector3()), near = [...spots].filter(q => q.used < 2).sort((p, q) => Math.hypot(p.at.x - c.x, p.at.z - c.z) + 2.5 * p.used - Math.hypot(q.at.x - c.x, q.at.z - c.z) - 2.5 * q.used); for (const q of near.slice(0, 4)) { const at = q.at.clone().addScaledVector(q.along, q.used ? 0.62 : people.length > spots.length ? -0.3 : 0), y = tops(q.o, at.x, at.z).filter(v => Math.abs(v - at.y) < 0.35).sort((e, f) => Math.abs(e - at.y) - Math.abs(f - at.y))[0]; if (y === undefined || Math.hypot(at.x - c.x, at.z - c.z) > 30) continue; q.used++; const had = this.askedAs.get(who)!, { on: _on, ...rest } = had.spec; void _on; this.placedOn.add(who); try { const next = this.anew(who, had.id, { ...rest, at: [+at.x.toFixed(3), +y.toFixed(4), +at.z.toFixed(3)] }); this.placedOn.add(next); this.arm.allow.overlap(next, q.o, 'they are on its step'); mended(`${had.id}: "${said.slice(0, 60)}": ${had.id} is at ${q.o.name} now (at: places.${keys.find(k => (q.o as { places?: Record<string, unknown> }).places?.[k])} of ${q.o.name})`); } catch { /* they stay where they were put */ } break; }
      }
    }
  }
  private overDone = false;
  /** What flies "over the rooftops" is over them: as high as it takes to clear the highest roof near it, with whoever rides on it. */
  private overRoofs(): void {
    const OVER = /\b(?:fl(?:y|ies|ying|ew)|swoop\w*|glid\w*|soar\w*|hover\w*|float\w*|drift\w*|sail\w*|circl\w*|zoom\w*|div(?:es|ing)|rac(?:es|ing)|riding|coming in)\b[^.;]*?\b(?:over|above|across|past|between)\s+(?:the |a |an |some )?(?:[a-z'-]+\s+){0,3}?(?:roof ?tops?|roofs|chimneys|city|town|village|houses|skyline|streets)\b/i, said = this.said.slice(0, 5).find(t => OVER.test(t)), houses = said && !this.overDone ? this.placed?.roofed() ?? [] : []; if (!said || !houses.length) return; this.overDone = true; const boxes = houses.map(o => new THREE.Box3().setFromObject(o)).filter(b => !b.isEmpty());
    const first = (o: THREE.Object3D): number => (o.userData.armatureAloft || o.userData.armatureKind === 'aircraft' ? 0 : 1), gone = new Set<THREE.Object3D>();
    for (const o of [...this.arm.scene.children].sort((p, q) => first(p) - first(q))) { if (gone.has(o) || !WHOLE.has(o) || COUNTRY.has(o) || GROWN.has(o) || houses.includes(o) || o.userData.armatureHeldBy || o.userData.armatureOn || o.userData.armatureWay || !(o.userData.armatureAloft || o.userData.armatureKind === 'aircraft' || o.userData.armatureStays || LIVES.has(o))) continue; o.updateMatrixWorld(true); const B = new THREE.Box3().setFromObject(o), s = B.getSize(new THREE.Vector3()); if (B.isEmpty() || B.min.y < 0.55 || Math.max(s.x, s.z) > 60) continue;
      const gap = (b: THREE.Box3): number => Math.hypot(Math.max(0, b.min.x - B.max.x, B.min.x - b.max.x), Math.max(0, b.min.z - B.max.z, B.min.z - b.max.z)), near = [...boxes].sort((p, q) => gap(p) - gap(q)).filter((b, i) => !i || gap(b) < 12), top = Math.max(...near.map(b => b.max.y)), by = top + Math.max(1.2, Math.min(5, 0.6 * Math.max(s.x, s.z))) - B.min.y; if (by < 0.4) continue;
      for (const q of this.along(o)) { gone.add(q); this.carryBy(q, new THREE.Vector3(0, by, 0)); q.userData.armatureStays = true; this.arm.allow.floating(q, 'it is in the air'); } delete o.userData.armatureSetDown; mended(`"${said.slice(0, 60)}": ${o.name} was ${brief(B.min.y)} m up, among the houses; it is over their roofs now, ${brief(B.min.y + by)} m up`); }
  }
  private readonly placedOn = new Set<THREE.Object3D>();
  /** Who is said to rise, leap, soar or fly, and was put at a height, is in the air and stays there: "a phoenix rising from glowing ashes" was set down in them. */
  private airborne(): void {
    const UP = /\b(?:ris(?:e|es|ing)|soar\w*|tak(?:es|ing) (?:off|flight|wing)|leap\w*|jump\w*|spring(?:s|ing)|pounc\w*|lift(?:s|ing)? off|float\w*|hover\w*|levitat\w*|ascend\w*|swoop\w*|div(?:es|ing)|fl(?:y|ies|ying)|flutter\w*|mid-?air|airborne|in the air|somersault\w*|bounc\w*)\b/i, done = new Set<THREE.Object3D>();
    for (const said of this.said) for (const q of saidOf(said, w => this.alive(w))) { const o = q.who, had = o && this.askedAs.get(o); if (!o || !had || done.has(o) || !UP.test(q.rest) || o.userData.armatureWay || o.userData.armatureHeldBy || o.userData.armatureOn || /\b(?:from|out of) (?:an? |the |his |her |their )?(?:chair|seat|bed|table|sofa|bench|desk|sleep)\b/i.test(q.rest)) continue; done.add(o); const y = asPoint(had.spec.at)?.[1] ?? 0; if (!(y > 0.02)) continue;
      for (const x of this.along(o)) { x.userData.armatureStays = true; this.arm.allow.floating(x, 'it is in the air'); } delete o.userData.armatureSetDown; }
  }
  /** A mountain that is said to erupt, to smoke or to spew does so out of its top, as large as its mouth, wherever and however small the program put its fire: fire and glowing stones, and over them a column of ash. */
  private erupts(): void {
    const N = this.natureInstance, P = N?.summit?.() ?? {}, at = P.crater ?? P.top; if (!N || !at || this.erupted) return; const text = this.said.join(' . ').toLowerCase(), wild = /\berupt|\bspew|\bbelch|\bblow(?:s|ing) its top|\blava (?:fountain|burst|shoot|spray|explod)|\bfountains? of (?:lava|fire)|\bexplo(?:de|ding|sion)/.test(text), smokes = wild || /\b(?:smok(?:e|es|ing)|steam(?:s|ing)?|ash|fumes?|plume)\b/.test(text) && /\b(?:volcano|crater|summit|cone|mountain|peak)\b/.test(text); if (!smokes) return; this.erupted = true;
    // What the program made for it is made again, there and in that size; its colours are kept.
    let ash: string | undefined, fire: string | undefined; for (const o of [...this.arm.scene.children]) { if (!o.userData.armatureAir) continue; const spec = o.userData.armatureAirSaid as { kind?: string; color?: string } | undefined, what = `${o.name} ${spec?.kind ?? ''}`.toLowerCase(), hot = /fire|flame|lava|erupt|spark|ember|explo|magma|glow/.test(what), grey = /smoke|ash|steam|plume|cloud|fume|dust/.test(what); if (!hot && !grey) continue; if (hot) fire = spec?.color ?? fire; else ash = spec?.color ?? ash; o.removeFromParent(); this.ids.delete(o.name); this.burning.delete(o); }
    const wide = Math.max(3, N.mouthOf || 6), put = (id: string, g: Record<string, unknown>): void => { let n = id, k = 2; while (this.ids.has(n)) n = `${id}-${k++}`; this.smoke(n, { at: [...at], ...g } as never); };
    put('ash-column', { kind: 'smoke', color: ash ?? '#453f3d', width: (wild ? 2.6 : 1.4) * wide, height: (wild ? 4.4 : 3) * wide, drift: (wild ? 1.6 : 1.1) * wide, thick: wild ? 0.9 : 0.6 }); if (wild) { put('eruption', { kind: 'fire', color: fire, width: 0.95 * wide, height: 1.5 * wide, thick: 0.85 }); put('glowing-stones', { kind: 'sparks', width: 1.9 * wide, height: 1.8 * wide, thick: 0.6 }); }
    mended(`the picture tells that it ${wild ? 'erupts' : 'smokes'}: ${wild ? 'fire, glowing stones and a column of ash come' : 'smoke comes'} out of the top of the mountain (land() gives places.crater and places.top for smoke())`);
  }
  private erupted = false;
  /** Steam that is said to come out of a kettle, smoke from a chimney, flames from a dragon's mouth begin where that is open, whatever point was given for them: a pot that was made smaller has its spout elsewhere. */
  private airFrom(): void {
    if (!this.said.length) return; const airs = this.arm.scene.children.filter(o => o.userData.armatureAir && Array.isArray(o.userData.armatureAt) && !o.userData.armatureFromSaid && (o as THREE.Mesh).isMesh); if (!airs.length) return;
    const AIR = /^(?:steam|smoke|vapou?r|fumes?|mist|fog|clouds?|flames?|fire|genie|spirit|ghost|water|spray|jets?|sparks|dust|bubbles|ash|lava|breath|puffs?|wisps?|plumes?|column)$/;
    for (const said of this.said) for (const m of said.matchAll(/((?:[\w'\u2019-]+\s+){1,6}?)(?:(?:is|are|was)\s+)?(?:[a-z]+ing|[a-z]+s|risen?|poured|[a-z]+ed)\s+(?:(?:up|out|upwards?|forth|slowly|gently|softly|thickly|lazily)\s+)*(?:out of|from)\s+(?:the |an? |its |his |her |their )?((?:[\w'\u2019-]+\s*){1,5}?)(?=[,.;:]|\s+(?:and|with|in|on|at|as|while|into|over|to|towards?|above|like|under|behind)\b|$)/gi)) {
      const words = m[1].toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2), airy = words.filter(w => AIR.test(w)), a = airs.find(o => words.some(w => o.name.toLowerCase().split(/[^a-z]+/).includes(w))) ?? (airy.length && airs.length === 1 ? airs[0] : null); if (!a || a.userData.armatureFromSaid) continue; const x = this.named(m[2].trim()).find(q => q.o !== a && !q.o.userData.armatureAir && WHOLE.has(q.o) && !COUNTRY.has(q.o)); if (!x) continue; x.o.updateMatrixWorld(true);
      const P = (x.o as { places?: Record<string, number[]> }).places ?? {}, B = new THREE.Box3().setFromObject(x.o), S = B.getSize(new THREE.Vector3()), part = /['\u2019]s\s+(\w+)|\b(\w+)$/.exec(m[2].toLowerCase().trim())?.slice(1).find(Boolean) ?? '', key = [part, 'spout-tip', 'spout', 'nozzle', 'chimney', 'funnel', 'smokestack', 'exhaust', 'crater', 'mouth', 'bill-tip'].find(k => k && Array.isArray(P[k])) ?? Object.keys(P).find(k => /chimney|funnel|stack|spout|nozzle/.test(k)), top = Object.entries(P).filter(([k]) => /-top$|^top$/.test(k)).sort((u, w) => w[1][1] - u[1][1])[0], to = x.at ?? (key ? new THREE.Vector3(...(P[key] as [number, number, number])) : top ? new THREE.Vector3(...(top[1] as [number, number, number])) : new THREE.Vector3((B.min.x + B.max.x) / 2, B.max.y, (B.min.z + B.max.z) / 2)), at = a.userData.armatureAt as number[], by = to.clone().sub(new THREE.Vector3(at[0], at[1], at[2])); a.userData.armatureFromSaid = true;
      const root = a.userData.armatureRoot as ((r: number) => void) | undefined; if (root) root(/spout|nozzle|bill|pipe|cigar/.test(`${key} ${part}`) ? 0.08 * Math.max(S.x, S.y, S.z) : /chimney|funnel|stack|exhaust|flue/.test(`${key} ${part}`) ? Math.min(0.35, 0.1 * Math.max(S.x, S.y, S.z)) : 0.32 * Math.min(S.x, S.z));
      if (by.length() < 0.12 * Math.max(S.x, S.y, S.z)) continue; for (const o of this.arm.scene.children) if (o === a || (o.name.startsWith(`${a.name}-`) && o.userData.armatureAir)) { o.position.add(by); o.userData.armatureAt = to.toArray(); o.updateMatrixWorld(true); } mended(`${a.name}: "${m[0].trim().slice(0, 70)}": it began ${brief(by.length())} m from there; it comes out of ${x.o.name} now (from: ${x.o.name})`);
    }
  }
  /** What is said to burn burns, where the program made no fire: flames out of the windows and the roof of a house, over a heap of wood, over a car, with dark smoke where it is large. */
  private setAlight(): void {
    if (this.burning.size || !this.said.length) return; for (const said of this.said) {
      const m = /\b(?:burning|blazing|flaming)\s+((?:[a-z-]+\s+){0,2}?[a-z-]+)\b/i.exec(said) ?? /\b((?:[a-z-]+\s+){0,2}?[a-z-]+)\s+(?:(?:is|are|stands?)\s+)?(?:on fire|in flames|ablaze|alight|burning|burns)\b/i.exec(said); if (!m) continue; const word = m[1].trim(); if (/\b(?:candles?|lamps?|lanterns?|match(?:es)?|stove|fire ?place|hearth|incense|cigar\w*|oil|gas|sun|city lights|fire|flames?|lights?)\b/i.test(word)) continue;
      const b = word.split(/\s+/).map((_, i, l) => l.slice(i).join(' ')).flatMap(w => this.named(w)).find(x => !x.at && WHOLE.has(x.o) && !LIVES.has(x.o) && !COUNTRY.has(x.o)); if (!b) continue; b.o.updateMatrixWorld(true); const B = new THREE.Box3().setFromObject(b.o), s = B.getSize(new THREE.Vector3()), c = B.getCenter(new THREE.Vector3()), P = (b.o as { places?: Record<string, number[]> }).places ?? {}, house = this.kinds.has('building') && s.y > 1.7 && Object.keys(P).some(k => /door|window|roof|ridge/.test(k)), id = normalId(b.o.name), put = (n: string, at: number[], width: number, height: number): void => { this.smoke(`${id}-fire${n}`, { kind: 'fire', at, width, height, thick: 0.75 }); };
      if (house) {
        // From inside: out of what is open on the sides that are seen, licking up the wall, and through the roof. Its light stands off from the wall, or there would be a white patch on it.
        const f = THREE.MathUtils.degToRad((b.o.userData.armatureFacing as number | undefined) ?? 0), front = new THREE.Vector3(Math.sin(f), 0, Math.cos(f)), right = new THREE.Vector3(front.z, 0, -front.x), q = this.shots[0], eye = this.brought?.camera?.getWorldPosition(new THREE.Vector3()) ?? null, side = THREE.MathUtils.degToRad(Number((q as { from?: { side?: number } } | undefined)?.from?.side ?? (q?.photo as { side?: unknown } | undefined)?.side) || 0), seen = eye ? eye.sub(c).setY(0).normalize() : new THREE.Vector3(Math.sin(side), 0, Math.cos(side));
        const all = Object.entries(P).filter(([k, p]) => /window|door|garage/.test(k) && Array.isArray(p) && p.length === 3).map(([k, p]) => { const d = new THREE.Vector3(p[0] - c.x, 0, p[2] - c.z); return { k, p, x: d.dot(right), z: d.dot(front) }; }), hx = Math.max(0.1, ...all.map(h => Math.abs(h.x))), hz = Math.max(0.1, ...all.map(h => Math.abs(h.z)));
        const holes = all.map(h => ({ ...h, out: (Math.abs(h.x) / hx > Math.abs(h.z) / hz + 0.02 ? right.clone().multiplyScalar(Math.sign(h.x)) : front.clone().multiplyScalar(Math.sign(h.z) || 1)) })).filter(h => h.out.dot(seen) > 0.2).sort((u, w) => w.out.dot(seen) - u.out.dot(seen)), apart: typeof holes = [], wide = Math.max(0.7, Math.min(3, 0.24 * Math.max(s.x, s.z))); for (const h of holes) if (apart.length < 4 && !apart.some(o => Math.hypot(o.p[0] - h.p[0], o.p[1] - h.p[1], o.p[2] - h.p[2]) < 0.9 * wide)) apart.push(h);
        const stand = (n: string, out: THREE.Vector3, by: number): void => { const l = this.arm.scene.getObjectByName(`${id}-fire${n}-light`); if (l) l.position.addScaledVector(out, by); };
        apart.forEach((h, i) => { const w = wide * (0.85 + 0.35 * ((i * 7) % 3) / 2), off = 0.34 * w; put(`-${i + 1}`, [h.p[0] + off * h.out.x, Math.max(B.min.y + 0.05, h.p[1] - (/door|garage/.test(h.k) ? 0.6 : 0.3) * w), h.p[2] + off * h.out.z], w, 1.9 * w); stand(`-${i + 1}`, h.out, 1.3 * w); });
        put('-roof', [c.x, B.max.y - 0.3 * s.y, c.z], 0.85 * Math.min(s.x, 16), 0.95 * Math.min(s.y, 10)); stand('-roof', seen, 0.5 * Math.max(s.x, s.z)); if (!apart.length) { const o = Math.abs(seen.dot(front)) > Math.abs(seen.dot(right)) ? front.clone().multiplyScalar(Math.sign(seen.dot(front)) || 1) : right.clone().multiplyScalar(Math.sign(seen.dot(right)) || 1); put('-front', [c.x + 0.55 * s.x * o.x, B.min.y + 0.05, c.z + 0.55 * s.z * o.z], 0.4 * Math.min(s.x, 10), 0.7 * Math.min(s.y, 6)); stand('-front', o, 2); }
      } else put('', [c.x, B.min.y + (s.y > 0.7 * Math.max(s.x, s.z) ? 0.55 : 0.3) * s.y, c.z], 0.85 * Math.max(0.6 * Math.min(s.x, s.z) + 0.4 * Math.max(s.x, s.z), 0.05), 1.15 * Math.max(s.y, 0.7 * Math.max(s.x, s.z)));
      if (Math.max(s.x, s.y, s.z) > 1.4 && !this.arm.scene.children.some(o => o.userData.armatureAir && /smoke/i.test(o.name))) this.smoke(`${id}-smoke`, { kind: 'smoke', at: [c.x, B.max.y - 0.05 * s.y, c.z], width: 1.1 * Math.max(s.x, s.z), height: 2.2 * s.y, drift: 0.5 * s.y, thick: 0.75, color: '#3b3836' });
      mended(`"${said.slice(0, 70)}": ${b.o.name} burns, and the program made no fire: flames are put to it (smoke('fire', { kind: 'fire', at, width, height }) says them your own way)`); return;
    }
  }
  /** What is said to spill, pour or tumble out of something was often put inside it, where nobody sees it: it comes out at its door or its mouth, the first of it on the threshold and the rest before it. */
  private spillsOut(): void {
    const done = new Set<THREE.Object3D>(), OUT = /\b([a-z-]+)\s+(?:is |are |was |were )?(?:spill(?:s|ing|ed)?|pour(?:s|ing|ed)?|tumbl(?:es?|ing|ed)|cascad(?:es?|ing|ed)|burst(?:s|ing)?|overflow(?:s|ing|ed)?|flood(?:s|ing|ed)?|stream(?:s|ing|ed)?|roll(?:s|ing|ed)?|fall(?:s|ing|en)?|com(?:es?|ing))\s+(?:right |all )?(?:out|from|through|onto|over)\b/g;
    for (const text of this.said) for (const m of text.toLowerCase().matchAll(OUT)) {
      const what = this.named(m[1]).filter(x => !x.at && !LIVES.has(x.o) && !COUNTRY.has(x.o) && !x.o.userData.armatureAir && !done.has(x.o)).map(x => x.o); if (!what.length) continue;
      for (const b of this.arm.scene.children) {
        const P = (b as { places?: Record<string, number[]> }).places, door = P?.doorway ?? P?.entrance ?? P?.door ?? P?.mouth; if (!door || what.includes(b) || b.userData.armatureShell || !WHOLE.has(b)) continue; const B = new THREE.Box3().setFromObject(b), S = B.getSize(new THREE.Vector3()), inside = what.filter(o => { const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()), s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); return c.x > B.min.x && c.x < B.max.x && c.z > B.min.z && c.z < B.max.z && Math.max(s.x, s.z) < 0.8 * Math.max(S.x, S.z); }); if (!inside.length || S.y < 1.2) continue;
        const c = B.getCenter(new THREE.Vector3()), way = P!.front ? new THREE.Vector3(P!.front[0] - c.x, 0, P!.front[2] - c.z) : new THREE.Vector3(door[0] - c.x, 0, door[2] - c.z); if (way.lengthSq() < 1e-6) continue; way.normalize(); const across = new THREE.Vector3(way.z, 0, -way.x); let out = 0;
        inside.sort((p, q) => { const v = (o: THREE.Object3D): number => { const s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); return s.x * s.y * s.z; }; return v(q) - v(p); }).forEach((o, i) => { const A = new THREE.Box3().setFromObject(o), s = A.getSize(new THREE.Vector3()), a = A.getCenter(new THREE.Vector3()), deep = Math.abs(way.x) * s.x + Math.abs(way.z) * s.z; if (!i) out = 0.28 * deep; else out += 0.5 * deep; const to = new THREE.Vector3(door[0], door[1], door[2]).addScaledVector(way, out).addScaledVector(across, i ? (i % 2 ? 0.3 : -0.3) * deep : 0), by = new THREE.Vector3(to.x - a.x, door[1] - A.min.y, to.z - a.z); out += 0.5 * deep; for (const q of this.along(o)) this.carryBy(q, by); done.add(o); });
        mended(`"${m[0]}": ${inside.map(o => o.name).join(', ')} lay inside ${b.name}, out of sight; ${inside.length > 1 ? 'they come' : 'it comes'} out at its ${P!.doorway || P!.entrance || P!.door ? 'door' : 'mouth'}`); break;
      }
    }
  }
  /** A mouse that runs from a cat, a snail before a bus: framed whole with what is many times its size, the one that the sentence is about was a speck. The picture is taken from close by it, from hardly above its own height, with the large one behind it. */
  private byTheSmall(): void {
    const [name, hero] = this.arm.cameras.entries().next().value ?? [], cam = hero?.camera as THREE.PerspectiveCamera | undefined, said = this.said[0]; if (!cam?.isPerspectiveCamera || !said || cam.userData.armatureBySmall || this.lastPhoto?.[0] !== name || (this.lastPhoto?.[1] as { crop?: unknown } | undefined)?.crop) return;
    const list = [...new Set(this.photoOf.map(o => this.standsFor.get(o) ?? o))].filter(o => o.parent); if (list.length < 2 || list.length > 4 || list.some(o => Array.isArray(o.userData.armatureWay))) return; const box = (o: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(o), size = (b: THREE.Box3): THREE.Vector3 => b.getSize(new THREE.Vector3()); let lead: THREE.Object3D | null = null;
    for (const w of said.toLowerCase().match(/[a-z]{3,}/g) ?? []) { const x = this.named(w).find(q => list.includes(q.o)); if (x) { lead = x.o; break; } } if (!lead || lead.userData.armatureHeldBy) return; this.arm.scene.updateMatrixWorld(true);
    const A = box(lead), s = size(A), long = Math.max(s.x, s.y, s.z), [large, B] = list.filter(o => o !== lead).map(o => [o, box(o)] as const).sort((p, q) => size(q[1]).length() - size(p[1]).length())[0], S = size(B), a = A.getCenter(new THREE.Vector3()), b = B.getCenter(new THREE.Vector3()), apart = Math.hypot(Math.max(B.min.x - a.x, 0, a.x - B.max.x), Math.max(B.min.z - a.z, 0, a.z - B.max.z)); if (Math.max(S.x, S.y, S.z) < 4.5 * long || apart < 0.6 * long || Math.abs(A.min.y - B.min.y) > 0.35 * S.y) return;
    const u0 = Math.atan2(a.x - b.x, a.z - b.z), foot = A.min.y, eye = foot + Math.max(0.045, 0.85 * s.y), ls = Math.max(s.y, 0.72 * Math.max(s.x, s.z)), ray = new THREE.Raycaster(), solid = this.arm.scene.children.filter(o => !o.userData.armatureAir && !HORIZON.has(o)), of = (o: THREE.Object3D, top: THREE.Object3D): boolean => { for (let q: THREE.Object3D | null = o; q; q = q.parent) if (q === top) return true; return false; };
    const clear = (from: THREE.Vector3, to: THREE.Vector3, but: THREE.Object3D[]): boolean => { const way = to.clone().sub(from), far = way.length(); ray.set(from, way.normalize()); ray.near = 0; ray.far = far; return !ray.intersectObjects(solid, true).some(h => { const m = h.object as THREE.Mesh; return m.isMesh && m.visible && !isBackdropMesh(m) && !m.userData.armatureAir && !GROWN.has(m) && !but.some(o => of(m, o)); }); };
    for (const off of [22, -22, 34, -34, 10, -10, 50, -50, 68, -68]) {
      const w = u0 + deg(off), dir = new THREE.Vector3(Math.sin(w), 0, Math.cos(w)); let best: { fov: number; at: THREE.Vector3; low: number; high: number } | null = null;
      for (let fov = 34; fov <= 62; fov += 4) { const d = ls / (2 * 0.34 * Math.tan(deg(fov) / 2)) + 0.5 * Math.max(s.x, s.z), at = new THREE.Vector3(a.x + dir.x * d, eye, a.z + dir.z * d), low = Math.atan2(foot - 0.1 * s.y - eye, d - 0.4 * Math.max(s.x, s.z)), high = Math.atan2(B.max.y - eye, Math.hypot(b.x - at.x, b.z - at.z)); best = { fov, at, low, high }; if (high - low < 0.92 * deg(fov)) break; }
      const { fov, at, low, high } = best!; if (high - low > 1.5 * deg(fov) || !clear(a, at, [lead, large]) || !clear(at, b, [lead, large]) || (high - low < deg(fov) && !clear(at, new THREE.Vector3(b.x, B.max.y - 0.06 * S.y, b.z), [lead, large]))) continue;
      const pitch = Math.max(low + 0.5 * deg(fov) - 0.03, Math.min(low + 0.5 * deg(fov), (low + high) / 2)), ya = Math.atan2(a.x - at.x, a.z - at.z), yb = Math.atan2(b.x - at.x, b.z - at.z), turn = Math.atan2(Math.sin(yb - ya), Math.cos(yb - ya)), yaw = ya + 0.42 * turn, aim = at.clone().add(new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(at.distanceTo(a)));
      const shape = this.arm.shape; cam.fov = shape >= 1 ? fov : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(deg(fov) / 2) / Math.max(0.75, shape))); cam.near = Math.min(cam.near, 0.1 * at.distanceTo(a)); cam.position.copy(at); cam.up.set(0, 1, 0); cam.lookAt(aim); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); cam.userData.armatureBySmall = true; this.aims.delete(name!); const spec = this.shots.find(q => q.name === name); if (spec?.solved) spec.solved = { ...spec.solved, position: at.clone(), aim: aim.clone() };
      mended(`photo: ${lead.name} is ${Math.round(Math.max(S.x, S.y, S.z) / long)} times smaller than ${large.name}, and framed with all of it was a speck; the picture is taken from close by ${lead.name}, with ${large.name} behind it`); return;
    }
  }
  /** Looked at along its length a lorry is its blade, and a train its buffers: what is long is seen from well round to one side, unless it was to come straight at the viewer or go away from them. */
  private fromTheSide(): void {
    const shot = this.shots[0] as unknown as { from?: { side?: number }; photo?: unknown; solved?: unknown } | undefined; if (!shot?.photo || shot.solved || this.brought) return; const now = this.photoOf.map(o => this.standsFor.get(o) ?? o), long = now.filter(o => ['vehicle', 'boat', 'aircraft'].includes(this.askedAs.get(o)?.call ?? '')); if (long.length !== 1 || now.some(o => LIVES.has(o) && !o.userData.armatureHeldBy)) return; const o = long[0], face = o.userData.armatureFacing as number | undefined; if (typeof face !== 'number') return;
    if (/\b(?:head[- ]?on|front view|rear view|from (?:the front|behind|in front)|(?:straight|right|directly) (?:at|towards?)|(?:at|towards?) (?:us|you|me|the (?:viewer|camera)))\b/i.test(this.said.join(' . '))) return;
    const f = deg(face), u = new THREE.Vector3(Math.sin(f), 0, Math.cos(f)), v = new THREE.Vector3(u.z, 0, -u.x), p = new THREE.Vector3(), reach = [Infinity, -Infinity, Infinity, -Infinity]; o.updateMatrixWorld(true); o.traverse(m => { /* its corners themselves: the box round what was turned as it was made is wider than it is */ const g = (m as THREE.Mesh).isMesh && !m.userData.armatureAir ? (m as THREE.Mesh).geometry.getAttribute('position') : null; if (!g) return; for (let i = 0, step = Math.max(1, Math.floor(g.count / 1500)); i < g.count; i += step) { p.fromBufferAttribute(g, i).applyMatrix4(m.matrixWorld); const a = p.dot(u), c = p.dot(v); reach[0] = Math.min(reach[0], a); reach[1] = Math.max(reach[1], a); reach[2] = Math.min(reach[2], c); reach[3] = Math.max(reach[3], c); } });
    if (reach[1] - reach[0] < 1.7 * (reach[3] - reach[2])) return; const norm = (d: number): number => ((d % 360) + 540) % 360 - 180, side = Number(shot.from?.side) || 0, off = norm(side - face), back = Math.abs(off) > 90, end = back ? norm(off - 180) : off; if (Math.abs(end) >= 27) return;
    const to = Math.round(norm(face + (back ? 180 : 0) + (end < 0 ? -36 : 36))); shot.from = { ...shot.from, side: to }; mended(`photo: ${o.name} was looked at along its length, where its ${back ? 'tail' : 'nose'} hides the rest of it; it is seen from side ${to} (say "head-on" in story where it is to come straight at the viewer)`);
  }
  /** Somebody who lies, a man or a dog, is seen from beside: from their feet or their head they are a heap. In tall grass and on a bed from a little higher, since what stands round them hides who lies. */
  private besideWhoLies(): void {
    const shot = this.shots[0] as unknown as { from?: { side?: number; height?: unknown; up?: number }; photo?: unknown; solved?: unknown } | undefined; if (!shot?.photo || shot.solved || this.brought) return; const now = this.photoOf.map(o => this.standsFor.get(o) ?? o).filter(o => LIVES.has(o) && WHOLE.has(o)); if (!now.length || now.length > 2) return;
    const v = new THREE.Vector3(), long = now.map(o => { const P = (o as { places?: Record<string, number[]> }).places ?? {}, a = P['head-top'] ?? P.head ?? P.nose, b = P['right-foot'] && P['left-foot'] ? [0, 1, 2].map(i => (P['right-foot'][i] + P['left-foot'][i]) / 2) : P.hips ?? P.rump; return a && b ? { o, way: new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]) } : null; }).filter((q): q is { o: THREE.Object3D; way: THREE.Vector3 } => !!q); const lies = long.filter(q => this.askedAs.get(q.o)?.call === 'human' && v.copy(q.way).setY(0).length() > 1.6 * Math.abs(q.way.y) && v.length() > 0.7 * (Number(q.o.userData.armatureTall) || 1.6)); if (!lies.length || lies.length < now.length) return;
    const norm = (d: number): number => ((d % 360) + 540) % 360 - 180, along = THREE.MathUtils.radToDeg(Math.atan2(lies[0].way.x, lies[0].way.z)), side = Number(shot.from?.side) || 0, off = Math.abs(norm(side - along)), end = Math.min(off, 180 - off); if (end >= 48) return; const best = [along + 68, along - 68, along + 112, along - 112].map(norm).sort((a, b) => Math.abs(norm(a - side)) - Math.abs(norm(b - side)))[0]; shot.from = { ...shot.from, side: Math.round(best) }; mended(`photo: ${lies[0].o.name} lies along the view, and all one sees is their feet or the top of their head; they are seen from beside (side: ${Math.round(best)})`);
  }
  private readonly sat = new Set<Meant>();
  private fires = 0;
  private readonly burning = new Set<THREE.Object3D>();
  /** Whoever holds something up, shows it or works at it is seen from the front or from the side, and not from behind: they turn by as little as that takes. Who looks into the distance, walks away or is said to be seen from behind stays as they are. */
  private noBacks(): void {
    const text = this.said.join(' . '); if (/\b(?:from behind|back view|from the back|turned away|walk\w* away|away from us|(?:her|his|their) backs?|into the distance|out (?:over|to|at|of)|at the (?:sea|view|sunset|sunrise|horizon|window|mountains?|valley|city|stars|moon|sky|landscape))\b/i.test(text)) return; const norm = (v: number): number => ((v % 360) + 540) % 360 - 180, side = Number((this.shots[0] as { from?: { side?: number } } | undefined)?.from?.side) || 0;
    for (const o of [...this.arm.scene.children]) { const had = this.askedAs.get(o), f = o.userData.armatureFacing as number | undefined; if (had?.call !== 'human' || !o.parent || typeof f !== 'number' || o.userData.armatureOn || o.userData.armatureHeldBy || o.userData.armaturePair || this.partner.get(o)?.parent || o.userData.armatureStance === 'sit' || (had.spec.move !== undefined && had.spec.move !== false)) continue;
      const q = had.spec, look = typeof q.look === 'string' ? q.look : q.look === undefined ? '' : null; if (look === null || !/^\s*(|hands?|viewer|camera|down|forward|ahead)\s*$/i.test(look) || (q.hold === undefined && !/hand/i.test(look) && !(q.doing && typeof q.doing === 'object' && (q.doing as { at?: unknown }).at === undefined))) continue; const off = norm(f - side); if (Math.abs(off) < 113) continue; const facing = Math.round(norm(side + Math.sign(off) * 66)); this.anew(o, had.id, { ...q, facing }); mended(`human "${had.id}": facing: ${Math.round(f)} had their back to the viewer, with what they hold out of sight; they are turned to ${facing}`); }
  }
  /** Several who stand at one table stand round it so that the viewer sees their faces and what is on it: whoever was put before it, their back to the viewer, has the next free side of it. */
  private roundTable(): void {
    const norm = (v: number): number => ((v % 360) + 540) % 360 - 180, q = this.shots[0] as { from?: { side?: number } } | undefined; if (/\b(?:from behind|back view|from the back)\b/i.test(this.said.join(' . '))) return; const side = THREE.MathUtils.degToRad(Number(q?.from?.side) || 0), v = new THREE.Vector3(Math.sin(side), 0, Math.cos(side)), l = new THREE.Vector3(v.z, 0, -v.x);
    const people = this.arm.scene.children.filter(o => { const had = this.askedAs.get(o); return had?.call === 'human' && o.parent && !o.userData.armatureHeldBy && o.userData.armatureStance !== 'sit' && !o.userData.armatureOn && (had.spec.move === undefined || had.spec.move === false) && Array.isArray(had.spec.at); }); if (people.length < 2) return;
    for (const T of this.arm.scene.children) {
      if (!WHOLE.has(T) || LIVES.has(T) || GROWN.has(T) || COUNTRY.has(T) || !/\b(table|counter|bench|desk|stall|altar|board|cake|cauldron|fire|barrel|crate|map|grill|barbecue)\b/i.test(`${T.name} ${String(T.userData.armatureKind ?? '')}`.replace(/[-_]+/g, ' '))) continue; const b = new THREE.Box3().setFromObject(T), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()); if (b.isEmpty() || b.max.y < 0.35 || b.max.y > 1.35 || Math.max(s.x, s.z) > 3.4 || Math.min(s.x, s.z) < 0.35) continue;
      const halfV = (Math.abs(v.x) * s.x + Math.abs(v.z) * s.z) / 2, halfL = (Math.abs(l.x) * s.x + Math.abs(l.z) * s.z) / 2, own = people.filter(o => o.parent).map(o => { const h = (o.userData.armatureHands as { at?: number[] } | undefined)?.at ?? this.askedAs.get(o)!.spec.at as number[], d = new THREE.Vector3(Number(h[0]) - c.x, 0, Number(h[2]) - c.z), f = THREE.MathUtils.degToRad(Number(o.userData.armatureFacing) || 0); return { o, y: Number(h[1]) || 0, near: d.dot(v), aside: d.dot(l), to: Math.abs(norm(THREE.MathUtils.radToDeg(Math.atan2(-d.x, -d.z) - f))) }; }).filter(p => Math.abs(p.near) < halfV + 0.95 && Math.abs(p.aside) < halfL + 0.95 && p.to < 75), before = own.filter(p => p.near > 0.55 * halfV && p.near > 0.8 * Math.abs(p.aside) - 0.12 && Math.abs(p.aside) < halfL + 0.12).sort((p, q2) => p.aside - q2.aside); if (own.length < 2 || !before.length || (before.length === 1 && own.length === 2 && Math.abs(before[0].aside) > 0.6 * halfL)) continue;
      // Its two ends first, from the outer ones inwards, then the far side.
      const taken = (n: number, a: number): boolean => own.some(p => !before.includes(p) && Math.hypot(p.near - n, p.aside - a) < 0.55), spots: [number, number][] = [[0, -halfL - 0.3], [0, halfL + 0.3], [-halfV - 0.28, 0], [-halfV - 0.28, -0.6 * halfL - 0.12], [-halfV - 0.28, 0.6 * halfL + 0.12]], left = spots.filter(([n, a]) => !taken(n, a)), put: string[] = [];
      for (const p of before) { let best = -1, least = Infinity; left.forEach(([n, a], i) => { const w = Math.abs(a - p.aside) + 0.25 * Math.abs(n - p.near) + (n < 0 && before.length < 3 && own.length < 4 ? 0.35 : 0); if (w < least) { least = w; best = i; } }); if (best < 0) break; const [n, a] = left.splice(best, 1)[0], had = this.askedAs.get(p.o)!, x = c.x + v.x * n + l.x * a, z = c.z + v.z * n + l.z * a, facing = Math.round(norm(THREE.MathUtils.radToDeg(Math.atan2(c.x - x, c.z - z)))); this.anew(p.o, had.id, { ...had.spec, at: [+x.toFixed(3), p.y, +z.toFixed(3)], facing }); put.push(had.id); }
      if (put.length) { mended(`${put.join(' and ')}: ${put.length > 1 ? 'they stood' : 'stood'} before ${T.name} with ${put.length > 1 ? 'their backs' : 'a back'} to the viewer; ${put.length > 1 ? 'they are' : 'moved'} round it, so that faces and what is on it are seen`); return; }
    }
  }
  /** What was said to be on something is put there, before anything is measured; what bears others comes first. */
  private makeSo(): void {
    this.inTouch(); this.unsaid(); if (this.said.length) { this.asTold(); this.madeAsTold(); this.goesAfter(); this.roundTable(); this.noBacks(); this.facesSeen(); this.pairSeen(); } this.byLine(); this.takingUp(); this.toPlace(); this.toPlaces(); this.onSomebody(); this.airborne(); this.overRoofs();
    this.takeOff(); this.sideBySide(); this.runsInto(); this.leansOn(); this.lieDown(); this.outOf(); this.spillsOut(); this.fromTheSide(); this.besideWhoLies();
    for (const m of this.toBeSo) if (!['holds', 'at', 'faces'].includes(m.how)) m.a = this.meantBy(m.a, m.b);
    // "Grips the trunk", "hammering at a birch": a bird at something upright and far larger than itself clings to it.
    for (const m of this.toBeSo) if (['holds', 'at', 'against', 'on', 'mouths'].includes(m.how) && /\b(?:grip|cling|hammer|drum|climb|creep|press|peck)/i.test(m.said)) { const who = this.named(m.a).find(x => this.askedAs.get(x.o)?.call === 'bird' && !x.o.userData.armatureWay), had = who && this.askedAs.get(who.o), words = m.b.toLowerCase().split(/[^a-z]+/), b = who && (this.named(m.b).find(x => x.o !== who.o && !LIVES.has(x.o)) ?? /* a wood, that is there but not yet grown */ [...this.woods].filter(([, q]) => q.id.toLowerCase().split(/[^a-z]+/).some(t => t.length > 2 && words.includes(t.replace(/s$/, '')))).map(([o]) => ({ o, at: null as THREE.Vector3 | null }))[0]); if (!who || !had || !b || /cling|hammer/.test(String(had.spec.pose))) continue; const A = new THREE.Box3().setFromObject(who.o), B = new THREE.Box3().setFromObject(b.o), s = A.getSize(new THREE.Vector3()), S = B.getSize(new THREE.Vector3()), c = A.getCenter(new THREE.Vector3()); /* of a wood, that grows when the camera is known, one tree is stood where the bird is */ const w = this.woods.get(b.o), bare = !b.o.children.length && w ? w : null; if (!bare && (S.y < 2 * Math.max(s.x, s.y, s.z) || (!GROWN.has(b.o) && S.y < 1.2 * Math.min(S.x, S.z)))) continue; if (bare) { const { where: _w, count: _c, rows: _r, from: _f, to: _t, ...rest } = bare.spec as Record<string, unknown>; void [_w, _c, _r, _f, _t]; b.o = this.trees(`${bare.id}-near`, { ...rest, at: [c.x, c.z] } as TreesSpec) as unknown as THREE.Object3D; if (!b.o.children.length) continue; }
      const next = this.anew(who.o, had.id, { ...had.spec, pose: /hammer|drum|peck/i.test(m.said) ? 'hammering' : 'clinging', on: b.o, at: [c.x, c.y, c.z] }); mended(`${next.name}: "${m.said.slice(0, 60)}": it clings to ${b.o.name} now (pose: 'clinging' or 'hammering', on: ${b.o.name})`); }
    // An animal that was to hold something, said in the picture's sentences only: it is given it, if it is small enough to be held.
    for (const m of this.toBeSo) if (m.how === 'holds' || (m.how === 'in' && /bill|beak|mouth|paw|teeth|jaw/i.test(m.b))) { const turned = m.how === 'in', word = turned ? m.b.replace(/['’]?s?\s*(bill|beak|mouth|paws?|teeth|jaws?)\b.*$/i, '') : m.a, thing = (turned ? m.a : m.b).replace(/\s+(?:in|between|with|across|crosswise|under)\b.*$/i, ''), all = this.named(word.trim().replace(/^(?:each|every|all|both|some)\s+(?:of\s+)?(?:the\s+)?/i, '').replace(/^(?:line|row|group|pair|column|trail|swarm|team|procession|chain)\s+of\s+/i, '') || 'animal').filter(x => LIVES.has(x.o) && !x.o.userData.armatureHands), many = all.length > 1 && (/^(?:each|every|all|both)\b|\bof\b/i.test(word.trim()) || /s$/i.test(word.trim())), who = all[0], what = this.named(thing).find(x => x.o !== who?.o && !x.at && !LIVES.has(x.o)); if (!who || !what || what.o.userData.armatureHeldBy || this.round().holds(who.o).length) continue;
      who.o.updateMatrixWorld(true); what.o.updateMatrixWorld(true); const S = new THREE.Box3().setFromObject(who.o).getSize(new THREE.Vector3()), s = new THREE.Box3().setFromObject(what.o).getSize(new THREE.Vector3()); if (Math.max(s.x, s.y, s.z) > (/* what goes on six legs carries more than its own size */ this.askedAs.get(who.o)?.call === 'insect' ? 1.5 : 0.7) * Math.max(S.x, S.y, S.z)) continue; if (many) { for (const x of all) if (!this.round().holds(x.o).length) this.takesAll(x.o, [what.o], 'mouth'); mended(`${all.length} of ${who.o.name.replace(/[-_]?\d+$/, '')}: each is to hold ${what.o.name}, and there was one of it; each has one now`); continue; } const bird = !!(who.o as { places?: Record<string, unknown> }).places?.['bill-tip'], free = /^(?:back|sit-up|sitting up|upright|on its back|floating|beg|begging|stand-up|hind)\b/i.test(String(((this.askedAs.get(who.o)?.spec.pose as { name?: string } | null)?.name ?? this.askedAs.get(who.o)?.spec.pose) ?? '')), /* whoever lies on its back or sits up has its forepaws for it */ paws = !bird && (/paw|hand|claw/i.test(m.said) || (free && !/\b(?:mouth|teeth|jaws?|bit(?:e|es|ing))\b/i.test(m.said))); this.takes(who.o, what.o, bird || !paws ? 'mouth' : 'hold'); mended(`${who.o.name}: it is to hold ${what.o.name}, which lay by itself; it has it ${bird ? 'in its bill' : paws ? 'between its paws' : 'in its mouth'} (hold: ${what.o.name} says so in the call that makes it)`); }
    // Washing something in a bucket, dipping a brush in a pot: an animal stands at that, up on its hind legs where the rim is high, with what it washes between its paws over the opening.
    for (const m of [...this.toBeSo]) if (m.how === 'in' && /\b(?:wash|rins|dip|dunk|soak)/i.test(m.said)) { const pair = this.toBeSo.find(q => q.how === 'at' && q.said === m.said), who = pair && this.named(pair.a).find(x => this.askedAs.get(x.o)?.call === 'body' && !x.o.userData.armatureWay)?.o, into = this.named(m.b).find(x => x.o !== who && !LIVES.has(x.o) && !COUNTRY.has(x.o) && !GROWN.has(x.o))?.o, what = this.named(m.a).find(x => x.o !== who && x.o !== into && !x.at && !LIVES.has(x.o))?.o, had = who && this.askedAs.get(who); if (!who || !into || !what || !had) continue;
      const B = new THREE.Box3().setFromObject(into), S = B.getSize(new THREE.Vector3()), c = B.getCenter(new THREE.Vector3()), W = new THREE.Box3().setFromObject(who).getSize(new THREE.Vector3()), w = new THREE.Box3().setFromObject(what).getSize(new THREE.Vector3()), R = (had.spec.real && typeof had.spec.real === 'object' ? had.spec.real : {}) as Record<string, unknown>, tall = Math.min(W.y, Number(R.height) || W.y); if (Math.max(w.x, w.y, w.z) > 0.8 * Math.max(W.x, W.y, W.z) || S.y > 2.2 * Math.max(W.y, tall) || S.y < 0.04 * W.y) continue; const from = Number(this.shots[0]?.from?.side) || 0, facing = from + 62, f = deg(facing), way = new THREE.Vector3(Math.sin(f), 0, Math.cos(f)), high = B.max.y - B.min.y > 0.5 * tall, { nod: _n, turn: _t, ...head } = (had.spec.head && typeof had.spec.head === 'object' ? had.spec.head : {}) as Record<string, unknown>; void [_n, _t];
      const next = this.anew(who, had.id, { ...had.spec, pose: high ? 'rear' : 'sit-up', facing, hold: what, /* clear of it at first, or the rim would be the ground it finds */ at: [c.x - way.x * (Math.max(S.x, S.z) + 1.5 * Math.max(W.x, W.z)), Math.max(0, B.min.y), c.z - way.z * (Math.max(S.x, S.z) + 1.5 * Math.max(W.x, W.z))], head: { ...Object.fromEntries(Object.entries(head).filter(([k]) => k !== 'look')), nod: -24 } }), p = (next as { places?: Record<string, number[]> }).places?.hold; if (p) { const by = new THREE.Vector3(c.x - way.x * 0.46 * S.x - p[0], 0, c.z - way.z * 0.46 * S.z - p[2]); for (const o of this.along(next)) this.carryBy(o, by); }
      this.arm.allow.overlap(next, into, 'it has its paws in it'); this.arm.allow.overlap(what, into, 'it is washed in it'); for (let i = this.toBeSo.length - 1; i >= 0; i--) { const q = this.toBeSo[i]; if (q === m || q === pair || (q.how === 'faces' && this.named(q.a).some(x => x.o === next || x.o === who))) this.toBeSo.splice(i, 1); } mended(`${had.id}: "${m.said.slice(0, 60)}": it stands at ${into.name} with ${what.name} between its paws, over it`); }
    // What is tossed up is before and over whoever tossed it, and they look there: over the middle of them it would be behind their own bill.
    for (const m of this.toBeSo) if (m.how === 'over' && /\b(?:toss|throw|flip|fling|flick)/i.test(m.said)) { const who = this.named(m.b).find(x => /^(?:bird|body)$/.test(this.askedAs.get(x.o)?.call ?? '') && !x.o.userData.armatureWay)?.o, what = this.named(m.a).find(x => x.o !== who && !LIVES.has(x.o) && !x.at)?.o, had = who && this.askedAs.get(who), P = (who as { places?: Record<string, number[]> } | undefined)?.places ?? {}, h = P.head, t = P['bill-tip'] ?? P.mouth ?? P.nose; if (!who || !what || !had || !h || !t) continue;
      const w = new THREE.Box3().setFromObject(what), s = w.getSize(new THREE.Vector3()), f = deg(Number(who.userData.armatureFacing) || 0), up = deg(60), far = 1.35 * Math.hypot(t[0] - h[0], t[1] - h[1], t[2] - h[2]) + 1.1 * Math.max(s.x, s.y, s.z), at = new THREE.Vector3(h[0] + Math.sin(f) * Math.cos(up) * far, h[1] + Math.sin(up) * far, h[2] + Math.cos(f) * Math.cos(up) * far); this.carryBy(what, at.clone().sub(w.getCenter(new THREE.Vector3()))); this.arm.allow.floating(what, 'it was tossed up'); const { nod: _n, turn: _t, ...head } = (had.spec.head && typeof had.spec.head === 'object' ? had.spec.head : {}) as Record<string, unknown>; void [_n, _t]; this.anewThere(who, had.id, { ...had.spec, head: { ...head, look: at.toArray() } }); mended(`${had.id}: "${m.said.slice(0, 60)}": ${what.name} is in the air before it, over the tip of its ${P['bill-tip'] ? 'bill' : 'nose'}, and it looks there`); }
    // What is dragged is held by one end, and the rest of it lies behind.
    for (const m of this.toBeSo) if (m.how === 'drags') { const who = this.named(m.a).find(x => LIVES.has(x.o) && !x.o.userData.armatureHands), what = this.named(m.b.replace(/\s+(?:to|towards?|into|through|across|over|along|behind|up|down|back)\b.*$/i, '')).find(x => x.o !== who?.o && !x.at && !LIVES.has(x.o)); if (!who || !what || (what.o.userData.armatureHeldBy && what.o.userData.armatureHeldBy !== who.o) || who.o.userData.armatureWay) continue; const S = new THREE.Box3().setFromObject(who.o).getSize(new THREE.Vector3()), r = this.runs(what.o); if (r.more < 1.8 || r.long < 0.5 * Math.max(S.x, S.z) || r.long > 6 * Math.max(S.x, S.z)) continue; if (this.trails(who.o, what.o)) { what.o.userData.armatureTrails = true; mended(`${who.o.name}: "${m.said.slice(0, 60)}": it has ${what.o.name} by one end now, and the rest trails behind it`); } }
    // Who is to wade, stand or swim in the water and was put beside it goes in.
    for (const m of this.toBeSo) if ((m.how === 'in' || m.how === 'on') && IN_WATER.test(m.b) && !this.whose(m.b)) for (const a of this.named(m.a)) if (LIVES.has(a.o) && !a.at && !a.o.userData.armatureWay && !a.o.userData.armatureHeldBy && !a.o.userData.armatureOn && a.o.userData.armatureDescribed) this.intoWater(a.o, m.said);
    // What comes down on a roof, a deck or a field is over it and near it; a bird or a butterfly that lands has landed.
    for (const m of this.toBeSo) if (m.how === 'lands') { const flies = this.named(m.a).filter(x => !x.at && x.o.userData.armatureDescribed && !LIVES.has(x.o) && (x.o.userData.armatureKind === 'aircraft' || /helicopter|drone|plane|balloon|airship|saucer|ufo|spaceship|rocket|capsule|shuttle|parachut|kite/i.test(`${x.o.name} ${m.a}`))); if (!flies.length) { m.how = 'on'; continue; } if (GROUND.test(m.b) && !this.whose(m.b)) continue;
      for (const a of flies) { const b = this.named(m.b).find(x => x.o !== a.o); if (!b || a.o.userData.armatureWay) continue; a.o.updateMatrixWorld(true); b.o.updateMatrixWorld(true); const f = falseOf(m, a, b, this.round()); if (!f?.move) continue; for (const q of this.along(a.o)) { this.carryBy(q, f.move); q.userData.armatureStays = true; this.arm.allow.floating(q, 'it is in the air'); } delete a.o.userData.armatureSetDown; mended(`${a.o.name}: it is to come down on ${b.o.name}, and ${f.say}; it is put over it, just before it touches`); }
    }
    // At a flower: a bird before it in the air with its bill in it, seen from the side; an insect on it.
    for (const m of this.toBeSo) if (m.how === 'mouths' || m.how === 'lands' || m.how === 'on' || m.how === 'at') for (const a of this.named(m.a).slice(0, 1)) {
      const had = this.askedAs.get(a.o); if (!had || (had.call !== 'bird' && had.call !== 'insect') || a.at || a.o.userData.armatureWay || a.o.userData.armatureHeldBy || this.sat.has(m)) continue; const b = this.named(m.b).find(x => x.o !== a.o && (GROWN.has(x.o) || x.o.userData.armatureKind === 'flower')), P = (b?.o as { places?: Record<string, number[]> } | undefined)?.places, key = P && ['bloom', 'head', 'flower', 'head-1', 'flower-1', 'bloom-1'].find(k => Array.isArray(P[k])); if (!b || !key) continue;
      const h = new THREE.Vector3(...(P![key] as [number, number, number])), B = new THREE.Box3().setFromObject(b.o), foot = new THREE.Vector3((B.min.x + B.max.x) / 2, h.y, (B.min.z + B.max.z) / 2), face = b.o.userData.armatureFacing as number | undefined, out = h.clone().sub(foot).setY(0); if (out.length() < 0.004) out.set(Math.sin(THREE.MathUtils.degToRad(face ?? 0)), 0, Math.cos(THREE.MathUtils.degToRad(face ?? 0))); out.normalize(); let who = a.o; const hovers = had.call === 'bird' && (m.how !== 'on' || /hover|fly|flight/i.test(String(had.spec.pose)));
      if (hovers) who = this.anew(who, had.id, { ...had.spec, pose: /hover/i.test(String(had.spec.pose)) ? had.spec.pose : 'hover', facing: Math.round(THREE.MathUtils.radToDeg(Math.atan2(-out.x, -out.z))), look: undefined, on: undefined, ...(had.spec.head && typeof had.spec.head === 'object' ? { head: { ...had.spec.head as object, look: undefined } } : {}) }); who.updateMatrixWorld(true); const Q = (who as { places?: Record<string, number[]> }).places ?? {}, A = new THREE.Box3().setFromObject(who), c = A.getCenter(new THREE.Vector3()), tip = hovers ? Q['bill-tip'] ?? Q.mouth ?? Q.nose : null, by = tip ? h.clone().addScaledVector(out, 0.004).sub(new THREE.Vector3(...(tip as [number, number, number]))) : new THREE.Vector3(h.x - c.x, h.y - A.min.y, h.z - c.z); if (by.length() < 0.004) continue;
      for (const o of this.along(who)) { this.carryBy(o, by); o.userData.armatureStays = true; this.arm.allow.floating(o, hovers ? 'it hovers' : `it sits on ${b.o.name}`); } this.arm.allow.overlap(who, b.o, 'it is at the flower'); this.sat.add(m); mended(`${who.name}: "${m.said.slice(0, 60)}": it is ${hovers ? 'in the air before the flower, with its bill in it' : 'on the flower'} now`);
    }
    // What an animal sniffs at, eats or drinks of is at its mouth: what is small comes to it, to what is large it goes.
    for (const m of this.toBeSo) if (m.how === 'mouths' && !IN_WATER.test(m.b) && !GROUND.test(m.b)) for (const a of this.named(m.a)) {
      const b = this.named(m.b).find(x => x.o !== a.o && !LIVES.has(x.o)); if (!b || b.at || a.at || !LIVES.has(a.o) || a.o.userData.armatureHands || a.o.userData.armatureWay || a.o.userData.armatureHeldBy || b.o.userData.armatureHeldBy || GROWN.has(b.o) || COUNTRY.has(b.o)) continue; a.o.updateMatrixWorld(true); b.o.updateMatrixWorld(true); const f = falseOf(m, a, b, this.round()); if (!f) continue;
      // At something large it is seen from the side: looking at the viewer it would be hidden by it, and looking away it would show its back.
      { const had = this.askedAs.get(a.o), size = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).length(); if (had && size(b.o) >= 0.75 * size(a.o)) { const from = Number(this.shots[0]?.from?.side) || 0, is = Number(had.spec.facing ?? a.o.userData.armatureFacing) || 0, turned = ((((is - from + 180) % 360) + 360) % 360) - 180; if (Math.abs(turned) < 55 || Math.abs(turned) > 125) { a.o = this.anew(a.o, had.id, { ...had.spec, facing: Math.round(from + (turned < 0 ? -80 : 80)) }); a.o.updateMatrixWorld(true); } } }
      const A = new THREE.Box3().setFromObject(a.o), B = new THREE.Box3().setFromObject(b.o), s = A.getSize(new THREE.Vector3()), S = B.getSize(new THREE.Vector3()), P = (a.o as { places?: Record<string, number[]> }).places ?? {}, q = new THREE.Vector3(...((P['bill-tip'] ?? P.mouth ?? P.nose) as [number, number, number])), c = A.getCenter(new THREE.Vector3()), way = q.clone().sub(c).setY(0); if (way.length() < 1e-3) way.set(0, 0, 1); way.normalize(); const half = (Math.abs(way.x) * S.x + Math.abs(way.z) * S.z) / 2 + 0.01, tongue = /\btongue/i.test(m.said), /* so far off that its tongue is seen to go there */ gap = tongue ? 0.16 * Math.min(1.4, Math.max(s.x, s.z)) : 0, spot = q.clone().addScaledVector(way, half + gap), C = B.getCenter(new THREE.Vector3()), by = new THREE.Vector3(spot.x - C.x, 0, spot.z - C.z);
      if (S.length() < 0.75 * s.length()) { for (const o of this.along(b.o)) this.carryBy(o, by); } else { for (const o of this.along(a.o)) this.carryBy(o, by.negate()); } mended(`${a.o.name}: "${m.said.slice(0, 60)}", and ${f.say}; ${S.length() < 0.75 * s.length() ? `${b.o.name} lies before it now` : 'it stands before it now'}`);
      if (tongue && this.askedAs.get(a.o)?.call === 'body') this.licks(a.o, b.o, m.said);
    }
    for (const m of this.toBeSo) if (m.how === 'hangs') for (const a of this.named(m.a)) if (!a.at && !LIVES.has(a.o) && a.o.userData.armatureDescribed && !a.o.userData.armatureHeldBy) this.hangFrom(a.o, m.b);
    // What is to be over something and lies beside it on the ground: what is tossed, dropped, or flies there is put over it, in the air.
    for (const m of this.toBeSo.filter(q => q.how === 'over')) for (const a of this.named(m.a)) {
      const b = this.named(m.b).find(x => x.o !== a.o); if (!b || a.at || LIVES.has(a.o) || a.o.userData.armatureWay || a.o.userData.armatureHeldBy || !a.o.userData.armatureDescribed || this.along(a.o).size > 1 || new THREE.Box3().setFromObject(a.o).min.y > 0.4) continue; const f = falseOf(m, a, b, this.round()); if (!f?.move) continue;
      shift(a.o, f.move); a.o.updateMatrixWorld(true); this.arm.allow.floating(a.o, `it is to be over ${b.o.name}`); mended(`${a.o.name}: it is to be over ${b.o.name}, and ${f.say}; it is put there, in the air`);
    }
    // An animal that is to look at something looks at where that is now.
    for (const m of this.toBeSo.filter(q => q.how === 'faces' && !VIEWER.test(q.b))) for (const a of this.named(m.a)) { const had = this.askedAs.get(a.o), b = this.named(m.b).find(x => x.o !== a.o); if (!had || !b || a.at || !/^(?:bird|body)$/.test(had.call) || a.o.userData.armatureWay || a.o.userData.armatureHeldBy || COUNTRY.has(b.o)) continue; const c = b.at ?? new THREE.Box3().setFromObject(b.o).getCenter(new THREE.Vector3()), head = had.spec.head && typeof had.spec.head === 'object' ? had.spec.head as Record<string, unknown> : {}, was = head.look as unknown; if (Array.isArray(was) && was.length === 3 && c.distanceTo(new THREE.Vector3(...(was as [number, number, number]))) < 0.1 * c.distanceTo(new THREE.Box3().setFromObject(a.o).getCenter(new THREE.Vector3()))) continue; const { nod: _n, turn: _t, ...rest } = head; void [_n, _t]; this.anewThere(a.o, had.id, { ...had.spec, head: { ...rest, look: c.toArray() } }); mended(`${had.id}: it is to look at ${b.o.name}, and looks there now`); }
    // Somebody who is to be at a wheel, a desk or a piano comes before it, with the stool they sit on and what they hold: a small model puts all three in one place.
    for (const m of this.toBeSo.filter(q => q.how === 'at')) for (const [i, a] of this.named(m.a).entries()) {
      const b = this.named(m.b).find(x => x.o !== a.o); if (!b || a.at || b.at || !a.o.userData.armatureHands || a.o.userData.armatureWay || !a.o.userData.armatureDescribed || LIVES.has(b.o) || b.o.userData.armatureHeldBy) continue; a.o.updateMatrixWorld(true);
      // Whoever works at something else is there already, and three do not stand before one basket.
      const work = (this.askedAs.get(a.o)?.spec.doing as { at?: unknown } | undefined)?.at, its = typeof work === 'string' ? this.whose(work)?.o ?? null : (work as THREE.Object3D | null)?.isObject3D ? work as THREE.Object3D : null; if ((work !== undefined && work !== null && its !== b.o) || (i && new THREE.Box3().setFromObject(b.o).getSize(new THREE.Vector3()).setY(0).length() < 0.9)) continue; b.o.updateMatrixWorld(true); const f = falseOf(m, a, b, this.round()); if (!f?.move || f.move.length() < 0.03) continue;
      const list = this.along(a.o), seat = this.arm.scene.children.find(q => q !== a.o && q !== b.o && WHOLE.has(q) && !LIVES.has(q) && !GROWN.has(q) && !COUNTRY.has(q) && !HORIZON.has(q) && !q.userData.armatureShell && restsOn(a.o, q) && !this.arm.scene.children.some(o => o !== a.o && LIVES.has(o) && restsOn(o, q))); if (seat && new THREE.Box3().setFromObject(seat).getSize(new THREE.Vector3()).length() < 3) for (const q of this.along(seat)) if (q !== b.o && !this.along(b.o).has(q)) list.add(q);
      const room = this.within(), box = new THREE.Box3().setFromObject(a.o).translate(f.move); if (room && (box.min.x < room.min.x || box.max.x > room.max.x || box.min.z < room.min.z || box.max.z > room.max.z)) continue;
      for (const o of list) { shift(o, f.move); const h = o.userData.armatureHands as { at: number[] } | undefined; if (h) h.at = [h.at[0] + f.move.x, h.at[1], h.at[2] + f.move.z]; for (const p of Object.values((o as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(p) && p.length === 3) { p[0] += f.move.x; p[2] += f.move.z; } o.updateMatrixWorld(true); }
      mended(`${a.o.name}: to be at ${b.o.name}, and ${f.say}; ${a.o.name} is put before it${seat ? `, with ${seat.name}` : ''}`);
    }
    // What is to be in something and is outside it goes in, onto the perch or the floor of it.
    for (const m of this.toBeSo.filter(q => q.how === 'in' && !IN_WATER.test(q.b) && !GROUND.test(q.b))) for (const a of this.named(m.a)) {
      const b = this.named(m.b).find(x => x.o !== a.o); if (b && !b.at && !a.at && a.o.userData.armatureDescribed && !a.o.userData.armatureHeldBy) b.o = this.openedFor(a.o, b.o, m.said); if (!b || a.at || a.o.userData.armatureWay || a.o.userData.armatureHeldBy || !a.o.userData.armatureDescribed || LIVES.has(b.o) || b.o.userData.armatureShell || GROWN.has(b.o) || COUNTRY.has(b.o)) continue; a.o.updateMatrixWorld(true); b.o.updateMatrixWorld(true); if (!b.at && b.o.userData.armatureKind === 'thing' && !a.o.userData.armatureInside && !Object.keys((b.o as { places?: object }).places ?? {}).some(k => /perch|swing|branch|seat|bench/i.test(k)) && !(Array.isArray(b.o.userData.armatureSheer) && (b.o.userData.armatureSheer as { way?: unknown }[]).some(q => q.way)) /* a wheel is run in, on the lowest of its rim */ && this.intoHollow(a.o, b.o, m.said)) continue; const f = falseOf(m, a, b, this.round()); if (!f) continue;
      const A = new THREE.Box3().setFromObject(a.o), B = b.at ? new THREE.Box3().setFromObject(b.o) : new THREE.Box3().setFromObject(b.o), s = A.getSize(new THREE.Vector3()), S = B.getSize(new THREE.Vector3()), c = A.getCenter(new THREE.Vector3()), C = B.getCenter(new THREE.Vector3()); if (s.x > S.x || s.z > S.z || s.y > 1.6 * S.y) continue;
      const places = (b.o as { places?: Record<string, number[]> }).places ?? {}, perch = LIVES.has(a.o) ? Object.entries(places).find(([k]) => /perch|swing|branch|seat|bench/i.test(k))?.[1] : undefined, x = perch?.[0] ?? C.x, z = perch?.[2] ?? C.z, h = perch ? perch[1] : tops(b.o, x, z).filter(y => y < B.max.y - 0.75 * Math.min(s.y, 0.8 * S.y))[0] ?? B.min.y + 0.06 * S.y;
      const by = new THREE.Vector3(x - c.x, h - A.min.y + 0.0008, z - c.z); for (const o of this.along(a.o)) this.carryBy(o, by); this.arm.allow.overlap(a.o, b.o, 'it is in it'); mended(`${a.o.name}: it is to be in ${b.o.name}, and ${f.say}; it is put there${perch ? ', on its perch' : ''}`);
    }
    // "Bowl on wheel", where the wheel was made with a bowl on it: that is the one, not a water bowl that stands by.
    const has = (of: string, word: string): boolean => { const w = word.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').pop() ?? '', P = Object.keys((this.named(of)[0]?.o as { places?: object } | undefined)?.places ?? {}); return w.length > 2 && P.some(k => k.split('-').includes(w)) && !this.arm.scene.children.some(o => WHOLE.has(o) && o.name === normalId(word)); };
    const on = this.toBeSo.filter(m => (m.how === 'on' || m.how === 'in') && !IN_WATER.test(m.b) && !GROUND.test(m.b) && !has(m.b, m.a) && !this.sat.has(m)); if (!on.length) return; const w = this.round();
    for (let pass = 0; pass < 2; pass++) for (const m of [...on].sort((p, q) => Number(on.some(x => x.a === p.b)) - Number(on.some(x => x.a === q.b)))) for (const a of this.named(m.a)) {
      const b = this.named(m.b).find(x => x.o !== a.o); if (!b || a.at || a.o.userData.armatureWay || a.o.userData.armatureHeldBy || a.o.userData.armatureKind === 'hanging' /* a picture stays on its wall */ || this.along(a.o).has(b.o) || this.tends(a.o, b.o)) continue; a.o.updateMatrixWorld(true); b.o.updateMatrixWorld(true); const f = falseOf(m, a, b, w); if (!f?.move || (m.how === 'on' && !b.at && this.isUpOn(a.o, b.o))) continue; { /* what is afloat is not taken down to what lies on the bed */ const y = new THREE.Box3().setFromObject(b.o).max.y, c = new THREE.Box3().setFromObject(a.o).getCenter(new THREE.Vector3()), wet = this.natureInstance?.waterAt(c.x, c.z) ?? null; if (wet && y < wet.top - 0.3 && new THREE.Box3().setFromObject(a.o).min.y > wet.top - 0.6) continue; }
      // Beside what stands there already.
      const list = this.along(a.o), A = new THREE.Box3().setFromObject(a.o), s = A.getSize(new THREE.Vector3()), B = new THREE.Box3().setFromObject(b.o), others = this.arm.scene.children.filter(q => WHOLE.has(q) && !list.has(q) && q !== b.o && !GROWN.has(q) && !COUNTRY.has(q)).map(q => new THREE.Box3().setFromObject(q)).filter(q => !q.isEmpty() && q.intersectsBox(B.clone().expandByVector(new THREE.Vector3(0, s.y, 0)))), free = (v: THREE.Vector3) => { const q = A.clone().translate(v).expandByScalar(-0.004); return !others.some(o => o.intersectsBox(q)); }, by = f.move.clone(); let go = by;
      if (!free(by)) search: for (let r = 1; r < 9; r++) for (let k = 0; k < 12; k++) { const v = by.clone().add(new THREE.Vector3(Math.cos((k * Math.PI) / 6) * r * 0.5 * s.x, 0, Math.sin((k * Math.PI) / 6) * r * 0.5 * s.z)), q = A.clone().translate(v), c = q.getCenter(new THREE.Vector3()); if (c.x < B.min.x || c.x > B.max.x || c.z < B.min.z || c.z > B.max.z || !free(v)) continue; go = v; break search; }
      for (const o of list) { shift(o, go); for (const p of Object.values((o as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(p) && p.length === 3) { p[0] += go.x; p[1] += go.y; p[2] += go.z; } o.updateMatrixWorld(true); } if (f.across) for (const o of list) { o.userData.armatureStays = true; this.arm.allow.floating(o, `it stands across the open top of ${b.o.name}`); } mended(`${a.o.name}: it is to be ${m.how} ${b.o.name}, and ${f.say}; it is put there`);
    }
  }
  /** Whether it stands on it, or on something that stands on it. */
  private isUpOn(a: THREE.Object3D, b: THREE.Object3D): boolean { return upOn(a, b, this.arm.scene.children.filter(q => q !== a && WHOLE.has(q) && !LIVES.has(q) && !GROWN.has(q) && !COUNTRY.has(q) && !HORIZON.has(q))); }
  /** Whether somebody does something to one who sits or lies on it: "combing her hair on the bench" has her on the bench, and whoever combs it beside it. */
  private tends(who: THREE.Object3D, on: THREE.Object3D): boolean { /* and who lies on it already, an arm over its edge, is where they should be */ if (who.userData.armatureHands && ((who.userData.armatureOn as THREE.Object3D[] | undefined) ?? []).includes(on)) return true; const t = who.userData.armatureTends as THREE.Object3D | undefined, one = t ? this.standsFor.get(t) ?? t : null; return !!one && ((one.userData.armatureOn as THREE.Object3D[] | undefined) ?? []).includes(on); }
  /** What is still not so of what the picture was to show. */
  unmet(): string[] {
    // A sentence that is not of the kind the page asks for ("golden light on faces", "woman in red") names no two things that could be measured: nothing is said of it.
    const w = this.round(), out: string[] = this.touchesNow().filter(q => q.ok === false).map(q => (q.lost ? `NOT SO: "${q.said}": nothing in the scene is called "${q.lost}"` : `NOT SO: "${q.said}": they are ${brief(q.apart!)} m apart`)).slice(0, 5), plain = (k: string): boolean => k.split(/\s+/).length < 3 && !/ing$|s'$|^(her|his|its)$/i.test(k) && !/light|sun|sky|rain|snow|fog|mist|wind|shadow|smoke|steam|moon|window|wall|ceiling|corner|room|air|dark|mood|colou?r|red|blue|green|white|black|yellow|golden|dress|coat|jacket|shirt|hat|suit|uniform|clothes|face|head|hand|feet|foot|lap|shoulder|hair|street|city|garden|park|forest|distance|background|foreground/i.test(k); for (const m of this.toBeSo) {
      if (m.touch) continue;
      if (m.story && (!['on', 'in', 'holds', 'hangs', 'lands', 'mouths'].includes(m.how) || !plain(m.a) || !plain(m.b))) continue; if (/\b(chin|nose|arms?|hands?|foot|feet|head|neck|shoulders?|lap|knees?|back|chest|mouth|ears?|eyes?|cheeks?)$/i.test(m.b) && m.how !== 'holds') continue;   // a place of somebody, which has no box of its own
      const a = this.named(m.a), b = IN_WATER.test(m.b) && !this.whose(m.b) ? 'water' as const : GROUND.test(m.b) && !this.whose(m.b) ? 'ground' as const : VIEWER.test(m.b) ? 'viewer' as const : this.named(m.b); if (!a.length) { if (!m.story && plain(m.a) && plain(m.b)) out.push(`NOT SO: "${m.said}": nothing in the scene is called "${m.a}"`); continue; } if (Array.isArray(b) && !b.length) { if (!m.story && plain(m.a) && plain(m.b)) out.push(`NOT SO: "${m.said}": nothing in the scene is called "${m.b}"`); continue; }
      const bad = a.flatMap(x => { if (m.how === 'on' && Array.isArray(b) && b.some(y => this.tends(x.o, y.o) || (!y.at && !x.at && this.isUpOn(x.o, y.o)))) return []; const list = Array.isArray(b) ? b.filter(y => y.o !== x.o || y.at || x.at) : [b], said = list.map(y => falseOf(m, x, y, w)); return list.length && said.every(q => q) ? [`${a.length > 1 ? `${x.o.name}: ` : ''}${said[0]!.say}`] : []; }); if (bad.length) out.push(`NOT SO: "${m.said}": ${bad.slice(0, 2).join('; ')}`);
    } return out.slice(0, 6);
  }
  private real(x: unknown, deep = 0): unknown { if (x instanceof THREE.Object3D) return this.standsFor.get(x) ?? x; if (!this.standsFor.size || deep > 5 || !x || typeof x !== 'object') return x; if (Array.isArray(x)) return x.map(y => this.real(y, deep + 1)); return Object.getPrototypeOf(x) === Object.prototype ? Object.fromEntries(Object.entries(x as object).map(([k, v]) => [k, this.real(v, deep + 1)])) : x; }
  /** Where a description names another thing: what it holds, works with, sits on, stands on. */
  private static readonly WORDS = /^(ground|floor|land|road|street|grass|water|air|wall|ceiling|closed|open|wide|none|both|left|right|chin|sill|alcove|behind|front|back|side|sides|near|around|viewer|camera|audience|up|down|upwards?|downwards?|ahead|forwards?|straight|away|aside|sky|horizon|distance|off|out|((both|her|his|their|the|bare|right|left) )*(feet|foot|boots?|shoes?|legs?|knees?|toes?|heels?|head|body|hands?|fingers?|fingertips|palms?|fists?|arms?|elbows?|teeth|mouth)|([\w-]+[ -])?(wings?|horns?|antlers?|antennae|feelers|halo|fangs|tail)|lap|work|(the )?others?|each other|one another|partner|him|her|them)$/i;
  private mentions(call: string, spec: unknown): { of: Record<string, unknown>; key: string }[] {
    const g = spec && typeof spec === 'object' && !(spec instanceof THREE.Object3D) ? spec as Record<string, unknown> : null; if (!g) return []; const out: { of: Record<string, unknown>; key: string }[] = [], see = (of: unknown, ...keys: string[]) => { if (of && typeof of === 'object' && !Array.isArray(of) && !(of instanceof THREE.Object3D)) for (const key of keys) out.push({ of: of as Record<string, unknown>, key }); };
    if (call === 'human' || call === 'body') { see(g, 'hold', 'mouth', 'seat'); if (call === 'human') see(g, 'look'); see(g.hold, 'left', 'right', 'both', 'part', 'thing'); for (const k of ['left', 'right', 'both']) see((g.hold as Record<string, unknown> | undefined)?.[k], 'part', 'thing'); see(g.doing, 'with', 'at', 'to'); if (call === 'human' && typeof g.at === 'string') see(g, 'at'); } if (call === 'bird') { see(g, 'hold'); see(g.bill, 'hold', 'holds'); } if (['human', 'body', 'thing', 'vehicle', 'bird', 'insect'].includes(call)) see(g, 'on'); if (call === 'smoke') see(g, 'from'); if (call === 'flower') see(g, 'in'); return out.filter(m => typeof m.of[m.key] === 'string' || (Array.isArray(m.of[m.key]) && m.key === 'on'));
  }
  private missing(call: string, spec: unknown): string[] { return [...new Set(this.mentions(call, spec).map(m => m.of[m.key]).filter((v): v is string => typeof v === 'string' && !Kit.WORDS.test(v.trim()) && !this.there(v)))]; }
  /** Names of things in what is held and worked with, taken for the things. */
  private called(spec: unknown): unknown {
    const g = spec && typeof spec === 'object' && Object.getPrototypeOf(spec) === Object.prototype ? { ...spec as Record<string, unknown> } : null; if (!g) return spec; const own = (v: unknown): unknown => (typeof v === 'string' && !Kit.WORDS.test(v.trim()) ? this.close(v) ?? v : v), inner = (v: unknown): unknown => (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, ['part', 'thing', 'with', 'at', 'to', 'left', 'right', 'both'].includes(k) ? (typeof x === 'string' ? own(x) : inner(x)) : x])) : own(v));
    // "hold: { part: 'ball', width: 0.02 }": a thing told on the spot, and not one that is there already. It is made, and then held.
    const told = (v: unknown, side: string): unknown => { const q = v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype ? v as Record<string, unknown> : null; if (!q) return v; const parts = Array.isArray(q.parts) ? q.parts : typeof q.part === 'string' && !this.there(q.part) && ['width', 'size', 'height', 'material', 'color', 'path', 'thick', 'profile'].some(k => q[k] !== undefined) ? [Object.fromEntries(Object.entries(q).filter(([k]) => !['to', 'at', 'across', 'by', 'thing'].includes(k)))] : null; if (!parts) return v; const made = this.thing(`held-${side}-${this.heldCount++}`, { parts } as ThingSpec); return q.to === undefined && q.across === undefined && q.by === undefined ? made : { ...Object.fromEntries(Object.entries(q).filter(([k]) => ['to', 'at', 'across', 'by'].includes(k))), part: made }; };
    if (g.hold && typeof g.hold === 'object' && !(g.hold instanceof THREE.Object3D)) { const h = g.hold as Record<string, unknown>; g.hold = ['left', 'right', 'both'].some(k => h[k] !== undefined) ? Object.fromEntries(Object.entries(h).map(([k, v]) => [k, told(v, k)])) : told(h, 'paws'); } if (g.mouth && typeof g.mouth === 'object' && !(g.mouth instanceof THREE.Object3D)) g.mouth = told(g.mouth, 'mouth');
    if (Array.isArray(g.hold)) g.hold = g.hold.map(v => own(told(v, 'paws'))); for (const k of ['hold', 'doing', 'tongue']) if (g[k] !== undefined) g[k] = inner(g[k]); if (typeof g.mouth === 'string') g.mouth = own(g.mouth); if (typeof g.seat === 'string') g.seat = own(g.seat); return g;
  }
  private heldCount = 1;
  /** Those whose things have come are made; with `all` the rest as well, without what they named. */
  private wake(all = false): void {
    for (let again = true; again;) { again = false; for (const w of [...this.waits]) { if (!all && w.need.some(k => !this.there(k))) continue; this.waits.splice(this.waits.indexOf(w), 1); const made = w.make(); if (made instanceof THREE.Object3D) this.standsFor.set(w.shell, made); again = true; break; } }
    this.nowMeant();
  }
  /** Whatever was said of something that another now stands for is said of that one. */
  private nowMeant(): void { if (this.standsFor.size) { const now = (o: THREE.Object3D) => this.standsFor.get(o) ?? o; for (const s of this.shots) if (s.subject) s.subject = s.subject.map(o => (o instanceof THREE.Object3D ? now(o) : o)); this.photoOf = this.photoOf.map(now); } }

  /** What stands on each thing already, as the ground it takes: the next one is put beside it when nobody says where. */
  private readonly taken = new Map<THREE.Object3D, THREE.Box2[]>();
  /** `on: 'counter'` with `at: [right, nearer]` from the middle of it, or with none: where that is in the scene, and how high its top is there. Small models reckon
   * the height of a table's top wrong more often than right; here it is measured. */
  private static sits(g: object): boolean { const p = (g as { pose?: unknown }).pose; return /^(sit|seat)/i.test(String((p as { name?: string } | null)?.name ?? p ?? '')); }
  /** Whether somebody of whom no pose is said sits on what they are put on: on a seat, a step, a low wall nobody stands unless it is said, or they reach up from it. */
  private settles(g: Record<string, unknown>, o: THREE.Object3D): boolean {
    if (g.pose !== undefined || (g.move !== undefined && g.move !== true && g.move !== false)) return false; const up = (v: unknown): boolean => { const p = asPoint((v as { at?: unknown } | null)?.at ?? v); return !!p && (p[1] ?? 0) > 1.55; }, arms = JSON.stringify(g.arms ?? ''); if (up(g.doing) || up(g.reach) || /"reach":"[^"]*\b(up|above)/.test(arms)) return false;
    const n = o.name.toLowerCase(), seat = !!(o as { places?: Record<string, number[]> }).places?.seat || /\b(seat|bench|chair|armchair|stool|sofa|couch|settee|pew|swing|saddle|throne|hammock|deckchair|recliner|pouffe|ottoman|rocker|bed|cot|bunk|mattress)\b/.test(n.replace(/[^a-z]+/g, ' ')); if (seat) return true; if (LIVES.has(o) || COUNTRY.has(o) || LAID.has(o) || GROWN.has(o) || /stage|plinth|pedestal|podium|platform|dais|deck|pier|jetty|dock|roof|hill|mound|boat|raft|ship|cart|wagon|ladder|scaffold|table|desk|counter|rug|carpet|mat\b|floor|path|road/.test(n)) return false;
    // Anything else with a level top as high as a seat.
    o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), steps = /step|stair|stoop/.test(n); return steps || (s.y > 0.26 && s.y < 0.82 && b.min.y < 0.3 && Math.max(s.x, s.z) > 0.28);
  }
  /** "on: 'perch'" of a bird, where the perch is a part of a cage made before: that cage, and the place where the perch is in it. */
  private perched(spec: unknown): unknown {
    const g = spec && typeof spec === 'object' ? spec as Record<string, unknown> : null, on = g?.on; if (!g) return spec;
    // On a cage is in it, on its perch: what has a perch inside walls that can be seen through was made to have a bird there.
    const whole = typeof on === 'string' ? this.arm.scene.getObjectByName(normalId(on)) ?? null : (on as THREE.Object3D | undefined)?.isObject3D ? on as THREE.Object3D : null, P = (whole as { places?: Record<string, number[]> } | null)?.places, bar = whole?.userData.armatureSheer ? P?.['perch-top'] ?? Object.entries(P ?? {}).find(([k]) => /^(perch|swing|bough|branch)/.test(k))?.[1] : undefined; if (whole && bar) { const at = Array.isArray(g.at) && g.at.length > 2 ? new THREE.Vector3(...(g.at as number[]).map(Number) as [number, number, number]) : null; if (!at || !new THREE.Box3().setFromObject(whole).containsPoint(at)) return { ...g, on: whole, at: [...bar] }; }
    if ( typeof on !== 'string' || this.arm.scene.getObjectByName(normalId(on))) return spec; const f = this.whose(on); if (!f) return spec;
    const two = Array.isArray(g.at) && g.at.length === 2 ? [Number(g.at[0]) || 0, Number(g.at[1]) || 0] : [0, 0]; return { ...g, on: f.o, ...(Array.isArray(g.at) && g.at.length > 2 ? {} : f.at ? { at: [f.at.x + two[0], f.at.y, f.at.z + two[1]] } : {}) };
  }
  /** Parts that say they are on another thing of the scene, "on: 'table top'" of a chess piece where the table was made before: the thing stands on that one, and each of them where it says there. */
  private onOther(id: string, spec: unknown): unknown {
    const g = spec && typeof spec === 'object' ? spec as Record<string, unknown> : null, parts = Array.isArray(g?.parts) ? g.parts as Record<string, unknown>[] : null; if (!g || !parts || g.on !== undefined) return spec; const own = new Set(parts.flatMap(p => (p && typeof p === 'object' ? [p.id, p.part].filter((x): x is string => typeof x === 'string').map(x => x.toLowerCase()) : [])));
    const FACE = /[\s._:/-]+(top|surface|front|back|left|right|side|bottom|inside|middle|cent(?:er|re)|end|start)$/i, of = (p: Record<string, unknown>): { o: THREE.Object3D; at: THREE.Vector3 | null } | null => {
      const on = p && typeof p === 'object' && typeof p.on === 'string' ? p.on.trim().replace(/^(the|a|an)\s+/i, '') : '', head = on.replace(FACE, ''); if (!on || !head || /^(ground|floor|land|table ?top)$/i.test(head) && !/top$/i.test(on) || own.has(head.toLowerCase()) || own.has(head.toLowerCase().replace(/-?\d+$/, '')) || own.has(on.toLowerCase())) return null; const face = FACE.exec(on)?.[1]?.toLowerCase(); if (face && !/^(top|surface|inside|middle|cent)/.test(face)) return null;
      const exact = this.whose(on) ?? this.whose(head), one = exact ?? this.named(head).find(x => WHOLE.has(x.o)) ?? null; return one && WHOLE.has(one.o) && !LIVES.has(one.o) && !COUNTRY.has(one.o) && !GROWN.has(one.o) ? one : null; };
    const hits = parts.map(of), first = hits.find(h => h); if (!first || hits.some(h => h && h.o !== first.o)) return spec; const X = first.o; X.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(X), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), roots = hits.filter(h => h).length;
    // One nail lies across the handle, and four beside it on the ground: those four are not lifted with it, the one is laid where its numbers have it.
    const own1 = parts.filter((p, i) => !hits[i] && p && typeof p === 'object' && (p.on === undefined || p.on === null)), afoot = own1.filter(p => { const a = Array.isArray(p.at) ? (p.at as unknown[]).map(Number) : [0, 0, 0]; return !(Math.abs(a[1]) > 0.02 * s.length()) && (a.length > 2 ? Math.hypot(a[0], a[2]) > 1e-6 : false); }); if (afoot.length > roots && afoot.length === own1.length) { mended(`thing "${id.slice(0, 30)}": most of its parts stand on the ground beside ${X.name}; those that are on it are laid beside it as well (a thing of their own, on: '${X.name}', lies on it)`); return { ...g, parts: parts.map((p, i) => { if (!hits[i]) return p; const { on: _on, face: _f, at: _a, ...rest } = p; void _on; void _f; void _a; const k = i / Math.max(1, parts.length - 1), a0 = afoot[0].at as number[]; return { ...rest, at: [+(a0[0] + (k - 0.5) * 0.3 * s.length()).toFixed(4), 0, +(a0[2] ?? 0).toFixed(4)] }; }) }; }
    const small = (x: unknown): number => (typeof x === 'number' ? Math.abs(x) : Array.isArray(x) && typeof x[0] === 'number' ? Math.abs(x[0]) : 0), metres = inMetres(parts.flatMap((p, i) => (hits[i] && Array.isArray(p.at) && p.at.length === 2 ? [{ at: (p.at as unknown[]).map(Number), w: small(p.width ?? p.diameter ?? p.size), h: Array.isArray(p.size) ? Math.abs(Number(p.size[2] ?? p.size[1])) || 0 : small(p.width ?? p.diameter ?? p.size) }] : [])), s.x, s.z);
    const placed = parts.map((p, i) => { const h = hits[i]; if (!h) return p; const { on: _on, face: _f, ...rest } = p; void _on; void _f; const at = Array.isArray(p.at) ? (p.at as unknown[]).map(Number) : [], high = at.length > 2 && at[1] > 0.004 && Math.abs(at[1] - (h.at?.y ?? b.max.y)) < Math.max(0.004, 0.06 * at[1]), o = h.at && !high ? [h.at.x - c.x, h.at.z - c.z] : [0, 0], v = high ? [at[0] - c.x, at[2] - c.z] : at.length > 2 ? [at[0], at[2]] : at.length === 2 ? (metres ? [at[0], -at[1]] : [(at[0] * s.x) / 2, (-at[1] * s.z) / 2]) : [0, 0]; return { ...rest, ...(BODY_PART.test(String(p.part ?? p.kind ?? '')) ? {} : { on: 'ground' }), at: [+(o[0] + (Number.isFinite(v[0]) ? v[0] : 0)).toFixed(4), 0, +(o[1] + (Number.isFinite(v[1]) ? v[1] : 0)).toFixed(4)] }; });
    if (parts.some((p, i) => hits[i] && /inside$/i.test(String(p.on).trim()))) this.toBeSo.push({ said: `${id} in ${X.name}`, a: normalId(id), how: 'in', b: X.name, story: true });
    const { real, ...more } = g; mended(`thing "${id.slice(0, 30)}": ${roots > 1 ? `${roots} of its parts stand` : 'it stands'} on ${X.name}, each where it says (on: '${X.name}' of the thing itself says the same)`); return { ...more, ...(roots > 1 ? {} : { real }), on: X, at: [0, 0], parts: placed };
  }
  /** What somebody has in hand while they do something is what a hand can hold. "doing: { what: 'throw', with: wheel, at: wheel }", a potter's word, had her throw the wheel over her head: what is
   * too large to be held is what they work at, and nothing is thrown at a thing within reach by who has nothing to throw. */
  private handed(id: string, spec: unknown): unknown {
    const g = spec && typeof spec === 'object' ? spec as Record<string, unknown> : null, d = g?.doing && typeof g.doing === 'object' && !Array.isArray(g.doing) && !(g.doing as THREE.Object3D).isObject3D ? g.doing as Record<string, unknown> : null; if (!g || !d) return spec;
    const get = (v: unknown): THREE.Object3D | null => (typeof v === 'string' ? this.whose(v)?.o ?? null : (v as THREE.Object3D | undefined)?.isObject3D ? v as THREE.Object3D : null), tool = Array.isArray(d.with) ? null : get(d.with), at = get(d.at), most = (o: THREE.Object3D): number => { const s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()), l = [s.x, s.y, s.z].sort((a, b) => b - a); return Math.max(l[1], 0.35 * l[0]); }, tall = typeof g.height === 'number' && g.height > 0.4 && g.height < 2.6 ? g.height : 1.7;
    const moved = tool !== at && /\b(push|pull|drag|tow|haul|steer|wheel|roll|mov|shov|heav|carr|lift|load|hold|play|row|paddl|hug|embrac)/i.test(String(d.what ?? '')) /* a cart is pushed, a chest is lifted: that is in both hands, however large */, big = !!tool && !tool.userData.armatureHands && !moved && (tool === at || most(tool) > 0.36 * tall); let out = d; if (big) { const { with: _w, ...rest } = d; void _w; out = { ...rest, at: at ?? tool }; mended(`human "${id.slice(0, 30)}" doing: ${tool!.name} is ${tool === at ? 'what they work at' : 'too large to have in hand'}, not what they hold`); }
    const to = get(out.at); if (to && /^(throw|cast|fling|toss)/i.test(String(out.what ?? '')) && out.with === undefined && !LIVES.has(to)) { const p = asPoint(g.at), c = new THREE.Box3().setFromObject(to).getCenter(new THREE.Vector3()); if (g.on !== undefined || g.seat !== undefined || (p && Math.hypot(p[0] - c.x, (p[2] ?? 0) - c.z) < 1.5)) out = { ...out, what: 'shape' }; }
    return out === d ? spec : { ...g, doing: out };
  }
  /** An animal that is to be on a thing, with its place said on the ground beside it or low on its side: it goes on top, at the nearest place there. */
  private onTop(id: string, o: THREE.Object3D, g: Record<string, unknown>): unknown {
    o.updateMatrixWorld(true); const a = asPoint(g.at), b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()); if (!a || Number(a[1]) > 0.04 || (o as { hangs?: unknown[] }).hangs?.length || b.isEmpty() || s.y < 0.3 * Math.max(s.x, s.z)) return g;
    const ray = new THREE.Raycaster(), x0 = a[0], z0 = a[2] ?? 0, want = b.min.y + 0.8 * s.y, top = (x: number, z: number): number => { ray.set(new THREE.Vector3(x, b.max.y + 1, z), new THREE.Vector3(0, -1, 0)); return ray.intersectObject(o, true).find(q => (q.object as THREE.Mesh).isMesh && !!q.face && q.face.normal.clone().transformDirection(q.object.matrixWorld).y > 0.5)?.point.y ?? -Infinity; }; if (top(x0, z0) >= want) return g;
    for (let k = 1; k <= 12; k++) { if (top(x0 + ((c.x - x0) * k) / 12, z0 + ((c.z - z0) * k) / 12) < want) continue; const t = Math.min(1, k / 12 + 0.15), x = +(x0 + (c.x - x0) * t).toFixed(3), z = +(z0 + (c.z - z0) * t).toFixed(3); mended(`body "${id}" at: [${brief(x0)}, ${brief(z0)}] is beside ${o.name}, or low on its side; it is put on top of it, at [${brief(x)}, ${brief(z)}]`); return { ...g, at: [x, a[1], z] }; } return g;
  }
  /** What was put on something and would stand half on a step of it is set down flat beside that. */
  private foot(made: unknown, said: unknown, spec: unknown): void {
    const on = (said as { on?: unknown } | null)?.on, y = asPoint((spec as { at?: unknown } | null)?.at)?.[1]; if (on === undefined || on === null || typeof y !== 'number' || !(made instanceof THREE.Object3D)) return; const o = typeof on === 'string' ? this.whose(on)?.o ?? null : (on as THREE.Object3D).isObject3D ? on as THREE.Object3D : null; if (!o || o === made || COUNTRY.has(o) || GROWN.has(o) || LIVES.has(o)) return;
    const by = flatPlace(made, o, y); if (!by) return; made.position.add(by); made.updateMatrixWorld(true); const p = (made as { places?: Record<string, number[]> }).places; if (p) for (const k of Object.keys(p)) p[k] = [p[k][0] + by.x, p[k][1] + by.y, p[k][2] + by.z]; mended(`${made.name}: half of it would be over an edge of ${o.name}; it stands flat on it, ${brief(Math.hypot(by.x, by.z))} m aside`);
  }
  private upon(call: string, id: string, spec: unknown): unknown {
    const g = spec && typeof spec === 'object' ? spec as Record<string, unknown> : null, on = g?.on; if (!g || on === undefined || on === null) return spec; const found = typeof on === 'string' ? this.whose(on) : null, o = typeof on === 'string' ? found?.o ?? null : (on as THREE.Object3D).isObject3D ? on as THREE.Object3D : null, bed = call === 'thing' && o && !found?.at && o.userData.armatureCarries ? (o as { places?: Record<string, number[]> }).places?.bed : undefined, /* a load is on the bed of what carries it, not on the roof of its cab */ spot = found?.at ?? (bed ? new THREE.Vector3(...(bed as [number, number, number])) : null), rest = { ...g }; if (call === 'thing' || call === 'vehicle' || call === 'human') delete rest.on;
    if (!o) { if (call !== 'body' && typeof on === 'string' && !/^(ground|floor|land|road|street|grass|water)$/i.test(on)) mended(`${call} "${id}" on: there is no "${on.slice(0, 30)}" yet (make it before what stands on it); at is used as it is`); return call === 'body' ? spec : rest; }
    o.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(o); if (box.isEmpty()) return spec; const own = (o as { at?: unknown; hangs?: unknown }), /* a branch knows its own middle: that of all its twigs is beside it */ mid = spot ?? (call === 'body' && own.hangs && typeof own.at === 'function' ? asPoint((own.at as (u: number) => unknown)(0.5)) && new THREE.Vector3(...asPoint((own.at as (u: number) => unknown)(0.5)) as [number, number, number]) : null) ?? box.getCenter(new THREE.Vector3()), at = asPoint(g.at), high = Number(at?.[1]) > 0.04 && (at?.length ?? 0) > 2, world = high && at![0] >= box.min.x && at![0] <= box.max.x && (at![2] ?? 0) >= box.min.z && (at![2] ?? 0) <= box.max.z;
    // What climbs is not on the top of a tree: it is told where by its own height, or finds its own place on the trunk.
    if (call === 'body' && /climb|cling|\bhug/i.test(JSON.stringify(g.pose ?? ''))) return spec;
    if (call === 'body' && !(Array.isArray(g.at) && g.at.length === 2) && g.at !== undefined) return this.onTop(id, o, g);
    // Whoever rides is astride it, and where that is is found when they are made (people/sense.ts).
    if (call === 'human' && ridden(g, o)) { const { at: _a, ...more } = rest; void _a; return { ...more, on: o }; }
    // Somebody who lies is along it, and lies back where it slopes.
    if (call === 'human' && /^\s*(lie|lying|lies|asleep|sleeping|reclin)/i.test(String((g.pose as { name?: string } | null)?.name ?? g.pose ?? ''))) return { ...rest, on: o };
    // Somebody who sits is on it with their seat, not with their feet.
    if (call === 'human' && this.settles(g, o)) rest.pose = 'sit'; if (call === 'human' && (Kit.sits(g) || rest.pose === 'sit')) { const seat = (o as { places?: Record<string, number[]> }).places?.seat ?? mid.toArray(), near = !!at && at[0] >= box.min.x - 0.1 && at[0] <= box.max.x + 0.1 && (at[2] ?? 0) >= box.min.z - 0.3 && (at[2] ?? 0) <= box.max.z + 0.3 && Array.isArray(g.at) && g.at.length > 2, side = Array.isArray(g.at) && g.at.length === 2 ? Number(g.at[0]) || 0 : 0; return { ...rest, seat: (g.seat as THREE.Object3D | undefined)?.isObject3D ? g.seat : o, at: near ? [at![0], box.min.y, at![2] ?? 0] : [Math.max(box.min.x + 0.2, Math.min(box.max.x - 0.2, seat[0] + side)), box.min.y, seat[2]] }; }
    const two = Array.isArray(g.at) && g.at.length === 2 ? [Number(g.at[0]) || 0, Number(g.at[1]) || 0] : at ? [at[0], at[2] ?? 0] : [0, 0], half = 0.06; let x = world ? two[0] : mid.x + two[0], z = world ? two[1] : mid.z + two[1]; x = Math.max(box.min.x + 0.01, Math.min(box.max.x - 0.01, x)); z = Math.max(box.min.z + 0.01, Math.min(box.max.z - 0.01, z));
    const mine = this.taken.get(o) ?? this.taken.set(o, []).get(o)!; if (!at && mine.length) { const wide = 0.14; for (let k = 1; k < 24 && mine.some(b => b.containsPoint(new THREE.Vector2(x, z))); k++) x = mid.x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * wide; x = Math.max(box.min.x + half, Math.min(box.max.x - half, x)); }
    const ray = new THREE.Raycaster(), tops: number[] = []; for (const [a, b] of [[0, 0], [0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]]) { ray.set(new THREE.Vector3(x + a, box.max.y + 1, z + b), new THREE.Vector3(0, -1, 0)); const h = ray.intersectObject(o, true).filter(q => (q.object as THREE.Mesh).isMesh && q.face && q.face.normal.clone().transformDirection(q.object.matrixWorld).y > 0.5).map(q => q.point.y); const near = world ? at![1] : spot ? spot.y : null; if (h.length) tops.push(near !== null ? h.reduce((p, c) => (Math.abs(c - near) < Math.abs(p - near) ? c : p)) : h[0]); }
    // A place that is known by its name is where it is, though a ray may go between two wires of the floor there.
    const top = tops.length ? mostMet(tops) : box.max.y, y = spot && !world && Math.abs(top - spot.y) > 0.05 && /\binside$/i.test(String(on)) ? spot.y : top; mine.push(new THREE.Box2(new THREE.Vector2(x - half, z - half), new THREE.Vector2(x + half, z + half))); return { ...rest, at: [x, y, z] };
  }

  private geoInstance: Geo | null = null;
  /** The geometry vocabulary: bevelled primitives, booleans, rounding, SDF blends, deformers, finishing. */
  get geo(): Geo { return (this.geoInstance ??= makeGeo(this.arm.seed, t => { if (this.arm.notes.filter(n => n.startsWith('geo.form:')).length < 4) this.arm.notes.push(t); })); }
  /** Whether the program reached for geo or sdf (read when the scene is frozen for export). */
  get geoUsed(): boolean { return !!this.geoInstance || !!this.placed; }
  /** Shapes for geo.sdf: sdf.sphere, sdf.union and the rest. */
  get sdf(): Geo['sdf'] { return this.geo.sdf; }

  private ids = new Set<string>();
  /** Blockout boxes standing in for planned parts: a part() with the same id replaces one. */
  private blockouts = new Map<string, THREE.Mesh>();
  private takeId(id: string): string {
    const n = normalId(id);
    if (!ID.test(n)) { const m = n.replace(/[^a-z0-9._~-]+/g, '-').replace(/^[^a-z0-9]+|-+$/g, '').slice(0, 44); if (!ID.test(m)) fail(`id "${id}": use a short lowercase name (letters, digits, dashes)`); mended(`id "${String(id).slice(0, 60)}": an id is a short lowercase name of letters, digits and dashes; "${m}" is used`); return this.takeId(m); }
    // Ground laid to the horizon first and the program's own land after it: the program's is the land.
    if (n === 'land' && this.ids.has(n)) { const disc = this.arm.scene.getObjectByName('land'); if (disc && HORIZON.has(disc)) { disc.removeFromParent(); this.ids.delete(n); this.arm.notes.push('look.outdoor: the part named "land" is the ground, so the one laid before it is taken away'); } }
    // The same name twice is a slip, not a reason to build nothing: the later one is numbered, and it is said.
    if (this.ids.has(n) && !this.blockouts.has(n)) { let k = 2; while (this.ids.has(`${n}-${k}`)) k++; const own = `${n}-${k}`; this.arm.notes.push(`id "${n}" was used twice: the later one is "${own}". If it was meant to take the place of the first, delete the first`); this.ids.add(own); return own; }
    this.ids.add(n); return n;
  }
  /** Levels of detail are made when the brief's asset tier asks for them, or in a scene with a device profile. */
  private lodWanted(): 'auto' | boolean { return this.arm.tier && TIER_LIMITS[this.arm.tier as Tier]?.lods ? true : this.arm.profile ? 'auto' : false; }

  /** A part as it was meant: a mesh for its shape and material, a colour or a list of properties for a material, options where the
   * material goes, a position or a turn by three.js's names. */
  private asPart(id: string, shape0: unknown, material0: unknown, opts0: unknown): { shape: THREE.BufferGeometry; material?: THREE.Material; opts: PartOptions } {
    const w = `part "${String(id).slice(0, 48)}"`; let shape = shape0 as THREE.BufferGeometry, material = material0 as THREE.Material | undefined, given = opts0 as Record<string, unknown> | undefined;
    if ((shape0 as THREE.Mesh)?.isMesh) { const m = shape0 as THREE.Mesh; m.updateWorldMatrix(true, false); shape = m.geometry.clone().applyMatrix4(m.matrixWorld); const made = provenance(m.geometry); if (made) restamp(shape, made); material ??= Array.isArray(m.material) ? m.material[0] : m.material; m.removeFromParent(); mended(`${w}: a mesh was given; its shape and material are used`); }
    if (!(shape instanceof THREE.BufferGeometry)) fail(`${w}: the shape must come from shapes.* or geo.*`);
    if (Array.isArray(material)) material = (material as unknown[]).find(m => m instanceof THREE.Material) as THREE.Material | undefined;
    if (material !== undefined && material !== null && !(material instanceof THREE.Material)) {
      const o = material as unknown; if (typeof o === 'number' || typeof o === 'string') { material = typeof o === 'string' && PRESETS[o] ? mat.preset(o) : mat.pbr({ color: o as THREE.ColorRepresentation }); mended(`${w}: the third argument is a material; one of that colour is made`); }
      else if (o && typeof o === 'object' && ['at', 'yaw', 'fixed', 'position', 'rotation'].some(k => k in o)) { given = { ...(o as Record<string, unknown>), ...(given ?? {}) }; material = undefined; mended(`${w}: the options were given where the material goes, part(id, shape, material, { at, yaw, fixed }); it has no material of its own`); }
      else if (o && typeof o === 'object') { material = mat.pbr(o as MaterialOptions); mended(`${w}: the third argument is a material; one with those properties is made`); }
      else fail(`${w}: the third argument is the material (mat.preset(...) or mat.pbr(...)); options go fourth: part(id, shape, material, { at, yaw, fixed })`);
    }
    let o = { ...options<Record<string, unknown>>(w, given ?? {}, ['at', 'yaw', 'fixed', 'finish', 'position', 'pos', 'rotation', 'rot', 'scale', 'castShadow', 'receiveShadow', 'name']) };
    const at = asPoint(o.at ?? o.position ?? o.pos), turn = o.rotation ?? o.rot, scale = o.scale; if ((o.at ?? o.position ?? o.pos) !== undefined && !at) mended(`${w}: at is [x, y, z]; what was given is left out`);
    // Turned and sized before it is placed: a part itself only turns about the vertical.
    const angles = turn === undefined ? null : typeof turn === 'number' ? [0, turn, 0] : asPoint(turn), big = scale === undefined ? null : typeof scale === 'number' ? [scale, scale, scale] : asPoint(scale);
    if (angles || big) {
      const m = new THREE.Matrix4(), deg = !!angles && angles.some(v => Math.abs(v) > 6.4); m.compose(new THREE.Vector3(), new THREE.Quaternion().setFromEuler(new THREE.Euler(...((angles ?? [0, 0, 0]).slice(0, 3).map(v => (deg ? THREE.MathUtils.degToRad(v) : v)) as [number, number, number]))), new THREE.Vector3(...((big ?? [1, 1, 1]) as [number, number, number])));
      const made = provenance(shape); shape = shape.clone().applyMatrix4(m); if (made) restamp(shape, made); mended(`${w}: a part takes no ${angles ? 'rotation' : 'scale'}; its shape is ${[angles ? `turned (read as ${deg ? 'degrees' : 'radians'})` : '', big ? 'sized' : ''].filter(Boolean).join(' and ')} instead`);
    }
    // Points that are no numbers take their triangles with them: one stray root of a negative number hid a whole scene.
    const P = shape.getAttribute('position'), bad = (i: number) => !Number.isFinite(P.getX(i)) || !Number.isFinite(P.getY(i)) || !Number.isFinite(P.getZ(i)); let any = false; for (let i = 0; i < P.count && !any; i++) any = bad(i);
    if (any) {
      const made = provenance(shape), n = shape.index?.count ?? P.count, at0 = (k: number) => (shape.index ? shape.index.getX(k) : k), keep: number[] = []; for (let k = 0; k + 2 < n; k += 3) { const f = [at0(k), at0(k + 1), at0(k + 2)]; if (!f.some(bad)) keep.push(...f); }
      if (!keep.length) fail(`${w}: every point of its shape is not a number (NaN): a division by zero, a root of a negative number, or a value that is undefined`);
      shape = shape.clone(); for (let i = 0; i < P.count; i++) if (bad(i)) (shape.getAttribute('position') as THREE.BufferAttribute).setXYZ(i, P.getX(keep[0]), P.getY(keep[0]), P.getZ(keep[0])); shape.setIndex(keep); shape.computeVertexNormals(); if (made) restamp(shape, made); mended(`${w}: ${Math.round(n / 3 - keep.length / 3)} of its ${Math.round(n / 3)} triangles have points that are not numbers (NaN) and are left out: look for a division by zero or a root of a negative number`);
    }
    return { shape, ...(material ? { material } : {}), opts: { ...(at ? { at: [at[0], at[1], at[2] ?? 0] } : {}), ...(o.yaw === undefined ? {} : { yaw: o.yaw as number }), ...(o.fixed === undefined ? {} : { fixed: !!o.fixed }), ...(o.finish === undefined ? {} : { finish: o.finish as false | FinishOptions }) } };
  }
  /** A part: a shape and a material, added to the scene. Geometry from geo.* is finished first
   * (welded, given normals and UVs, and tangents and levels of detail when they are needed);
   * shapes.* and raw three.js geometry are added exactly as given. */
  part = (id: string, shape: THREE.BufferGeometry, material?: THREE.Material, opts: PartOptions = {}): THREE.Mesh => {
    ({ shape, material, opts } = this.asPart(id, shape, material, opts));
    const lod = this.lodWanted(); let made = provenance(shape);
    const ready = !!made && READY.has(made.op) && !made.finished;
    if (made && opts.finish !== false && !made.finished && !ready) {
      const m = material as (THREE.MeshPhysicalMaterial | undefined), bumped = !!m && (!!m.normalMap || (m.anisotropy ?? 0) > 0);
      // A surface lays its own UVs out in metres afterwards, so the unwrap (the slow part of finishing) is not made for it.
      shape = this.geo.finish(shape, { tangents: bumped, lod, ...(isSurface(material) ? { uv: 'box' as const } : {}), ...(opts.finish ?? {}) }); made = provenance(shape);
      for (const n of made?.finished?.notes ?? []) this.arm.notes.push(`part ${normalId(id).slice(0, 48)}: ${n}`);
    }
    // A surface is sized in metres: the part's UVs are laid out in metres to match, on every level of detail.
    const metric = isSurface(material);
    // On something hundreds of metres across, a pattern a few metres wide repeats into stripes; without a scale asked for it grows with the part.
    const laid = material?.userData.armatureSurface as { kind: string; tile: number; opts: SurfaceOptions } | undefined;
    if (laid && laid.opts.scale === undefined && ['rock', 'grass', 'earth', 'sand', 'gravel', 'foliage'].includes(laid.kind)) { if (!shape.boundingBox) shape.computeBoundingBox(); const wide = Math.max(...shape.boundingBox!.getSize(new THREE.Vector3()).toArray()), times = wide / laid.tile / 48; if (times > 1.2) material = this.mat.surface(laid.kind, { ...laid.opts, scale: Math.min(50, times) }); }
    const levels0 = made && lod !== false && opts.finish !== false ? levelsOf(shape) : [];
    // The new geometry keeps the record of what made it: the settle test and the export read it.
    const inMetres = (g: THREE.BufferGeometry) => { const out = metricUV(g), p = provenance(g); if (p) restamp(out, p); return out; };
    if (metric) shape = inMetres(shape);
    // A form carries its own colours and the shading in its hollows in its vertices. Where it was painted, those are its
    // colours and the material gives only the finish; where it was not, the material's colour stands and is shaded.
    if (made?.args.painted === true && shape.getAttribute('own')) {
      // On a copy: the same geometry may be given to another part, in another colour.
      const whole = shape; shape = whole.clone(); shape.userData = { ...whole.userData }; const made0 = provenance(whole); if (made0) restamp(shape, made0);
      const m = (material ?? mat.pbr()) as THREE.MeshStandardMaterial, kind = m.userData.armatureSurface as { kind: string; base?: number } | undefined, c = kind ? new THREE.Color(kind.base ?? 0xffffff) : (m.color ?? new THREE.Color(0xffffff)), k = [c.r, c.g, c.b], col = shape.getAttribute('color') as THREE.BufferAttribute, own = shape.getAttribute('own');
      if (shape.userData.armatureMixed !== true) { for (let v = 0; v < col.count; v++) { const u = own.getX(v); if (u > 0) for (let q = 0; q < 3; q++) col.setComponent(v, q, col.getComponent(v, q) * (1 - u + u * k[q])); } shape.userData.armatureMixed = true; }
    }
    if (made && shape.getAttribute('color')) material = withVertexColours(material ?? mat.pbr({ color: 0xffffff }), made.args.painted === true, c => this.mat.surface(c.kind, c.opts));
    const mesh = new THREE.Mesh(shape, material ?? mat.pbr());
    mesh.name = this.takeId(id);
    // Water lying flat mirrors what is round it. The part gets its own copy of the material: two waters at two heights mirror differently.
    if ((mesh.material as THREE.Material).userData.armatureSurface?.kind === 'water') { const b = new THREE.Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute), z = b.getSize(new THREE.Vector3()); if (z.y < 0.2 * Math.min(z.x, z.z)) { mesh.userData.armatureWater = true; WATER.add(mesh); mesh.material = (mesh.material as THREE.Material).clone(); mirrorWater(mesh, Number((mesh.material as THREE.Material).userData.armatureSurface.opts?.relief ?? 1)); } }
    if (opts.at) mesh.position.set(num(opts.at[0], 'at x'), num(opts.at[1], 'at y'), num(opts.at[2], 'at z'));
    if (opts.yaw !== undefined) mesh.rotation.y = deg(num(opts.yaw, 'yaw'));
    if (opts.fixed) this.fixed.add(mesh);
    mesh.userData.armaturePart = true;
    const levels = metric ? levels0.map(l => ({ ...l, geometry: inMetres(l.geometry) })) : levels0;
    // With levels of detail the part's mesh is the first level of a THREE.LOD; the harness measures that level.
    let carrier: THREE.Object3D = mesh;
    if (levels.length) { carrier = new PartLOD(mesh, levels); carrier.name = `${mesh.name}~lod`; }
    const stood = this.blockouts.get(mesh.name);
    if (stood) this.replaceBlockout(stood, mesh, carrier, !!opts.at); else this.arm.scene.add(carrier);
    return mesh;
  };

  // ---------- the part contract ----------
  contract: Plan | null = null;
  private attached = new Set<string>();
  /** Say what will be built: each part's id and size, what it attaches to, and symmetries. Nothing
   * is added to the scene. When the program ends every planned id must exist at its planned size
   * (the relations gate says which does not). */
  plan = (spec: { parts: Partial<PlanPart>[]; symmetry?: Plan['symmetry'] }): Plan => {
    if (this.contract) fail('plan() may be called once per program');
    only('plan', spec, ['parts', 'symmetry']);
    if (!Array.isArray(spec?.parts) || !spec.parts.length || spec.parts.length > 200) fail('plan: parts must be a list of 1 to 200 parts such as { id, size: [w, h, d] }');
    const text = (v: unknown) => String(v).replace(/[^\x20-\x7e]/g, '?').slice(0, 40), seen = new Set<string>();
    const parts = spec.parts.map((p, i): PlanPart => {
      only(`plan parts[${i}]`, p, ['id', 'size', 'tolerance', 'material', 'finish', 'rounded', 'attach']);
      const id = normalId(p?.id); if (!ID.test(id)) fail(`plan parts[${i}]: id must be a short lowercase name (letters, digits, dashes)`);
      if (seen.has(id)) fail(`plan: id "${id}" appears twice`); seen.add(id);
      if (!Array.isArray(p.size) || p.size.length !== 3) fail(`plan "${id}": size must be [w, h, d] in metres`);
      const size = p.size!.map((v, k) => { const x = pos(v, `plan "${id}" size[${k}]`); return x <= 1000 ? x : fail(`plan "${id}": size[${k}] must be at most 1000 m, got ${x}`); }) as [number, number, number];
      const tolerance = p.tolerance === undefined ? 0.1 : num(p.tolerance, `plan "${id}" tolerance`);
      if (!(tolerance > 0 && tolerance <= 1)) fail(`plan "${id}": tolerance is the allowed relative difference per axis, more than 0 and at most 1; got ${tolerance}`);
      let attach: PlanPart['attach'];
      if (p.attach !== undefined) {
        only(`plan "${id}" attach`, p.attach, ['to', 'at']);
        const to = normalId(p.attach?.to); if (!ID.test(to) || to === id) fail(`plan "${id}": attach.to must be the id of another part`);
        if (typeof p.attach.at !== 'string' || !/^[a-z][a-z0-9:+-]{0,39}$/.test(p.attach.at)) fail(`plan "${id}": attach.at must be an anchor of the other part, such as 'top'`);
        attach = { to, at: p.attach.at };
      }
      if (p.rounded !== undefined && typeof p.rounded !== 'boolean') fail(`plan "${id}": rounded must be true or false`);
      return { id, size, tolerance, ...(p.material !== undefined ? { material: text(p.material) } : {}), ...(p.finish !== undefined ? { finish: text(p.finish) } : {}), ...(p.rounded !== undefined ? { rounded: p.rounded } : {}), ...(attach ? { attach } : {}) };
    });
    // An attachment chain must end: a loop could not be placed.
    for (const p of parts) { let at: PlanPart | undefined = p, steps = 0; while (at?.attach && steps++ <= parts.length) at = parts.find(q => q.id === at!.attach!.to); if (steps > parts.length) fail(`plan: the attachments of "${p.id}" form a loop`); }
    if (spec.symmetry !== undefined && (!Array.isArray(spec.symmetry) || spec.symmetry.length > 50)) fail('plan: symmetry must be a list of at most 50 entries such as { parts, axis, kind }');
    const symmetry = (spec.symmetry ?? []).map((y, i) => {
      only(`plan symmetry[${i}]`, y, ['parts', 'axis', 'kind']);
      if (!Array.isArray(y?.parts) || !y.parts.length || y.parts.length > 200) fail(`plan symmetry[${i}]: parts must be a list of part ids`);
      const ids = y.parts.map(q => { const id = normalId(q); return ID.test(id) ? id : fail(`plan symmetry[${i}]: "${text(q)}" is not a part id`); });
      if (!['x', 'y', 'z'].includes(y.axis)) fail(`plan symmetry[${i}]: axis must be 'x', 'y' or 'z'`);
      if (y.kind !== 'rotational' && y.kind !== 'mirror') fail(`plan symmetry[${i}]: kind must be 'rotational' or 'mirror'`);
      return { parts: ids, axis: y.axis, kind: y.kind };
    });
    return (this.contract = { parts, symmetry });
  };
  /** Make the plan's attachments that can be made now (both ends exist), parents before children.
   * solve() and the end of the program call this, so a planned attachment holds without attach(). */
  applyPlan(): void {
    const c = this.contract; if (!c) return;
    const depth = (p: PlanPart): number => { let n = 0, at: PlanPart | undefined = p; while (at?.attach && n <= c.parts.length) { n++; at = c.parts.find(q => q.id === at!.attach!.to); } return n; };
    for (const p of [...c.parts].sort((a, b) => depth(a) - depth(b))) {
      if (!p.attach || this.attached.has(p.id)) continue;
      const child = this.arm.scene.getObjectByName(p.id), parent = this.arm.scene.getObjectByName(p.attach.to); if (!child || !parent) continue;
      this.attach(child, 'bottom').to(parent, p.attach.at); this.attached.add(p.id);
    }
  }
  /** A grey box of the planned size for every planned part that is not built yet, attached as the
   * plan says, then solve(). A later part() with the same id takes the box's place and its relations. */
  blockout = async (): Promise<void> => {
    const c = this.contract ?? fail('blockout(): call plan({ parts: [...] }) first');
    for (const p of c.parts) {
      if (this.ids.has(p.id)) continue;
      const box = this.part(p.id, this.geo.box(p.size[0], p.size[1], p.size[2], { radius: 0 }), mat.pbr({ color: 0x9a9a9a, roughness: 0.8 }), { at: [0, p.size[1] / 2, 0] });
      box.userData.armatureBlockout = true; this.blockouts.set(p.id, box);
    }
    this.applyPlan();
    if (this.arm.hands) await this.solve();
  };
  /** The new part stands where the box stood, in the same group, and every attachment and relation that named the box names it. */
  private replaceBlockout(box: THREE.Mesh, mesh: THREE.Mesh, carrier: THREE.Object3D, placed: boolean): void {
    this.blockouts.delete(mesh.name);
    const parent = box.parent ?? this.arm.scene;
    if (!placed) { mesh.position.copy(box.position); if (mesh.rotation.y === 0) mesh.quaternion.copy(box.quaternion); }
    parent.remove(box); parent.add(carrier);
    for (const j of this.joints) { if (j.child === box) j.child = mesh; if (j.parent === box) j.parent = mesh; }
    for (const r of this.relations) { if (r.a === box) r.a = mesh; if (r.b === box) r.b = mesh; if (r.c === box) r.c = mesh; if (r.items) r.items = r.items.map(o => (o === box ? mesh : o)); }
    if (this.fixed.delete(box)) this.fixed.add(mesh);
    // Its size may differ from the box's: put each attachment it is part of back in place, in the order they were made.
    if (!placed) for (const j of this.joints) if (j.child === mesh || j.parent === mesh) this.place(j);
  }
  /** What the scene does not keep of the plan, as it stands now (read by the relations gate). */
  planProblems(): { msg: string; ids: string[] }[] {
    const c = this.contract; if (!c) return [];
    const out: { msg: string; ids: string[] }[] = [], dims = ['wide', 'tall', 'deep'], cm = (x: number) => `${+x.toFixed(x < 0.1 ? 4 : 3)} m`;
    for (const p of c.parts) {
      const o = this.arm.scene.getObjectByName(p.id);
      if (!o) { out.push({ msg: `${p.id} is in the plan but was not built: add part('${p.id}', ...) or an assembly with that id`, ids: [] }); continue; }
      const size = localBox(o).getSize(new THREE.Vector3()).toArray();
      for (let k = 0; k < 3; k++) if (Math.abs(size[k] - p.size[k]) > p.tolerance * p.size[k] + 1e-9) out.push({ msg: `${p.id} is ${cm(size[k])} ${dims[k]}; the plan says ${cm(p.size[k])} \u00b1 ${+(p.tolerance * 100).toFixed(1)}%`, ids: [p.id] });
      if (!p.attach) continue;
      const parent = this.arm.scene.getObjectByName(p.attach.to);
      if (!parent) { out.push({ msg: `${p.id} attaches to ${p.attach.to} in the plan, but ${p.attach.to} was not built`, ids: [p.id] }); continue; }
      let gap = Infinity; try { gap = world(o, anchorPoint(o, 'bottom')).distanceTo(world(parent, anchorPoint(parent, p.attach.at))); } catch { /* an anchor the parent does not have */ }
      if (!Number.isFinite(gap)) out.push({ msg: `${p.id} attaches to ${p.attach.to} at "${p.attach.at}" in the plan, which is not an anchor of ${p.attach.to}`, ids: [p.id, p.attach.to] });
      else if (gap > 0.001) out.push({ msg: `${p.id}'s bottom is ${cm(gap)} from the ${p.attach.at} of ${p.attach.to}; the plan attaches them. Call await solve() after building, or attach(${p.id}, 'bottom').to(${p.attach.to}, '${p.attach.at}')`, ids: [p.id, p.attach.to] });
    }
    return out;
  }

  /** A named point on a part, in its own frame, usable as an anchor. */
  socket = (o: THREE.Object3D, name: string, at: [number, number, number]): THREE.Object3D => {
    if (!/^[a-z][a-z0-9-]*$/.test(name)) fail(`socket "${name}": use a lowercase name`);
    (o.userData.armatureSockets ??= {})[name] = [num(at[0], 'socket x'), num(at[1], 'socket y'), num(at[2], 'socket z')];
    return o;
  };

  /** Parts that make one object. They move together and must stay connected (the connected gate). */
  /** Many copies of a thing, standing on the ground where nothing else stands, as one mesh per layer: trees, bushes,
   * rocks, posts. Filling a scene is most of what makes it look lived in, and one mesh per layer keeps it to one draw
   * call. Each copy is turned and scaled a little, from the run's seed. Layers share the placements (a trunk and its
   * crown); each layer's lowest point stands at y plus its `lift` (scaled with the copy). Copies keep clear of every other part
   * (or of `avoid`), except what covers most of the area (the ground). */
  /** A person from proportions, posed and dressed (figure.ts): one call where a model would otherwise stack blobs. The
   * group it returns carries `joints`: named points (hand-r, elbow-l, head, top ...) in the scene's own coordinates. */
  figure = (id: string, opts: FigureOptions = {}): THREE.Group & { joints: Record<string, [number, number, number]> } => {
    const f = makeFigure({
      part: (pid, g, m, o) => this.part(pid, g, m, { ...(o as PartOptions), finish: false }), assembly: (aid, parts) => this.assembly(aid, parts),
      geo: this.geo as never, sdf: this.sdf as never, surface: (kind, o) => this.mat.surface(kind, o as SurfaceOptions), pbr: o => mat.pbr(o as never),
      floating: (fid, reason) => { this.arm.allow.floating(fid, reason); }, note: t => { this.arm.notes.push(t); },
    }, id, opts, fail);
    return Object.assign(f.group, { joints: f.joints });
  };
  /** The camera of the reference picture, and the places in the scene that places in the picture stand for (picture.ts). */
  picture = (name: string, opts: PictureOptions = {}): Picture => {
    if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9._~-]{0,39}$/.test(name)) fail(`picture "${name}": the first argument is the camera's name, such as 'hero'`);
    this.oneCamera('picture', name);
    return makePicture(this.arm, name, opts, this.arm.reference, fail, (t, eye, to) => this.geo.seen(t, eye, to));
  };
  /** shot(), picture() and arm.camera() each make a camera; the last one said for a name is the one meant. */
  private oneCamera(by: string, name: string): void {
    if (!this.arm.cameras.has(name)) return; this.arm.cameras.delete(name); const i = this.shots.findIndex(s => s.name === name); if (i >= 0) this.shots.splice(i, 1);
    mended(`${by} "${name}": a camera with that name was made before, by shot(), picture() or arm.camera(); this one takes its place`);
  }
  /** Whatever stands on four legs, from its measures, its pose, its coat and the colours of its places (life/beast.ts). It comes back as one
   * assembly, with the places on it that other things can be put. */
  body = (id: string, spec: BeastSpec = {}): THREE.Group & { places: Record<string, [number, number, number]> } => {
    // What has wheels or a hull is no animal, whatever the call was: a small model that read of a vehicle's body made a milk float with fur.
    const has = (...k: string[]) => spec && typeof spec === 'object' && k.some(x => x in spec); if (has('wheels', 'axles', 'bumper', 'grille', 'boiler', 'chassis')) { mended(`body() makes animals; "${id}" has wheels, so vehicle() makes it`); return this.vehicle(id, spec as VehicleSpec); } if (has('beam', 'hull', 'sheer')) { mended(`body() makes animals; "${id}" has a hull, so boat() makes it`); return this.boat(id, spec as BoatSpec); } if (has('parts')) { mended(`body() makes animals; "${id}" is put together from parts, so thing() makes it`); return this.thing(id, spec as ThingSpec); }
    { const as = this.jointed('body', id, spec); if (as) return this.insect(id, as as InsectSpec) as never; } { const other = this.meant('body', spec); if (other) return other(id, spec as never); }
    { const f = madeAs(String(id), spec); if (f) return this.madeOf(String(id), spec as unknown as Record<string, unknown>, f); }
    if (LifeDoor.plainOne((spec && typeof spec === 'object' ? spec : {}) as unknown as Record<string, unknown>)) return this.plainBody(String(id), spec as unknown as Record<string, unknown>);
    // Whoever goes upright and has hands is somebody, however they look: a being of a tale and no animal.
    { const upright = (PeopleDoor as { uprightBeing?: ((id: string, spec: Record<string, unknown>) => Record<string, unknown> | null) & { missing?: boolean } }).uprightBeing, who = spec && typeof spec === 'object' && upright && !upright.missing /* an exported page of a dog has no people in it, and one of a troll has */ ? upright(String(id), spec as Record<string, unknown>) : null; if (who) { mended(`body() makes animals; "${id}" goes upright and has hands, so human() makes them`); return this.human(id, who as never) as unknown as ReturnType<Kit['body']>; } }
    // Put into the water at a height below nought: so deep it stands there.
    { const g = (spec && typeof spec === 'object' ? spec : {}) as Record<string, unknown>, at = g.at as unknown[]; if (typeof g.on === 'string' && IN_WATER.test(g.on) && Array.isArray(at) && at.length === 3 && typeof at[1] === 'number' && at[1] < -0.02) spec = { ...spec, at: [at[0], 0, at[2]], ...(g.deep === undefined ? { deep: -at[1] } : {}) } as BeastSpec; }
    // What goes in loops goes through the water, where there is some.
    { const g = (spec && typeof spec === 'object' ? spec : {}) as Record<string, unknown>, p = asPoint(g.at) ?? [0, 0, 0]; if (g.deep === undefined && /^(?:loop|arch|hump|undulat|writh|surfac|breach)/i.test(String((g.pose as { name?: unknown } | null)?.name ?? g.pose ?? '')) && (this.wetness || this.natureInstance?.waterAt(p[0], p[2] ?? 0) || (typeof g.on === 'string' && IN_WATER.test(g.on)))) spec = { ...spec, deep: 0 } as BeastSpec; }
    { const tall = typeof spec?.height === 'number' ? spec.height : 0.6; spec = this.sited('body', id, spec, [tall * 0.45, tall, tall * 1.5]); }
    const several = Array.isArray((spec as { hold?: unknown } | undefined)?.hold) ? held3((spec as { hold?: unknown }).hold) : null; if (several) spec = { ...spec, hold: several[0] } as BeastSpec;
    const made = beast(String(id), spec && typeof spec === 'object' ? spec : {}, { form: (m, o) => { const d = o?.detail as { amplitude: number; scale: number; octaves?: number } | undefined; return this.geo.form(m.map(q => finest(q)), { ...o, wish: true, ...(d && d.scale > 9999 ? { detail: { ...d, scale: 9999 } } : {}) } as Parameters<Geo['form']>[1]); }, strands: (l, o) => this.geo.strands(l, o), seed: this.arm.seed }, this.underneath(spec?.on, (asPoint(spec?.at) ?? [0, 0, 0])[1], typeof spec?.height === 'number' ? spec.height : 1), (y, near, big) => {
      // A trunk, a pole or a wall to climb: what it was said to be on, cut through at the height where it is to be.
      const o = this.under(spec?.on, asPoint(spec?.at)); if (!o) return null; let up: THREE.Object3D = o; while (up.parent && up.parent !== this.arm.scene) up = up.parent; const box = new THREE.Box3().setFromObject(up), tall = box.max.y - box.min.y; if (box.isEmpty() || tall < 0.8 * big) return null; const h = y ?? box.min.y + Math.min(Math.max(1.5 * big, Math.min(0.3 * tall, 3 * big)), tall - 0.7 * big); return postOf(up, Math.max(box.min.y + 0.02 * tall, Math.min(box.max.y - 0.02 * tall, h)), near, big, notWood);
    }), lake = made.floats === null ? null : this.natureInstance?.waterAt(made.at[0], made.at[2]) ?? null, deepSea = made.floats !== null && !lake ? this.outdoor?.sea ?? null : null, at: [number, number, number] = [made.at[0], lake ? lake.top - made.floats! : deepSea && made.base < 0.15 ? Math.min(0.42 * (deepSea.top ?? 6), 1.2 * made.tall + 0.5) : made.base, made.at[2]], turn = new THREE.Matrix4().makeRotationY(deg(made.facing)).setPosition(at[0], at[1], at[2] ?? 0).multiply(made.flip), bare = spec?.material instanceof THREE.Material ? spec.material : null, over = made.flip.elements[5] < 0.5;
    if (made.floats !== null && !over && !lake && !deepSea && !this.wetness && !this.natureInstance?.water()) mended(`body "${id}": it swims, and there is no water at [${brief(at[0])}, ${brief(at[2])}]; land({ water: ... }) before it lays some`);
    // A short coat has no hairs to see, only the sheen they give a skin.
    const of = (p: BodyPiece): THREE.Material => (bare && p.kind !== 'eye' ? bare : p.kind === 'eye' ? new THREE.MeshPhysicalMaterial({ map: p.map ?? null, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.2 }) : p.kind === 'coat' ? fleece(false, p.curly ? 'curls' : !!p.geometry.getAttribute('uv')) : p.kind === 'close' ? fleece(true) : p.kind === 'jelly' ? jelly(p.clear ?? 0.5) : p.kind === 'film' ? hide(made.tall, made.hide, true) : p.kind === 'skin' ? (made.bare ? hide(made.grain ?? made.tall, made.hide) : made.close || p.geometry.getAttribute('lie') ? sleek(made.tall, !!p.geometry.getAttribute('lie'), !made.close) : this.mat.surface('hair', { color: 0xffffff, relief: 0.4 })) : mat.pbr(p.kind === 'gloss' ? { color: 0xffffff, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 } : p.kind === 'horn' ? { color: 0xffffff, roughness: 0.5 } : p.kind === 'thin' ? { color: 0xffffff, roughness: 0.58, side: THREE.DoubleSide } : { color: 0xffffff, roughness: 0.82 }));
    const glows = (spec as { glow?: unknown; lit?: unknown; glowing?: unknown } | null)?.glow ?? (spec as { lit?: unknown } | null)?.lit ?? (spec as { glowing?: unknown } | null)?.glowing, lights = (p: BodyPiece): THREE.Material => { const m = of(p); if (glows === undefined || ['eye', 'horn', 'gloss'].includes(p.kind) || m === bare) return m; const own = m.clone(); own.onBeforeCompile = m.onBeforeCompile; own.customProgramCacheKey = m.customProgramCacheKey; aglow(own, glows, spec?.color); return own; };
    const parts: THREE.Object3D[] = made.pieces.map(p => {
      const mesh = this.part(`${normalId(id)}-${p.name}`, made.rig ? p.geometry : carry(p.geometry, turn), lights(p), { fixed: true, finish: false }); let own: THREE.Mesh = mesh;
      // A body that moves is one skin over a skeleton; its parts stay the parts they were.
      if (made.rig) { const s = new THREE.SkinnedMesh(mesh.geometry, mesh.material); s.name = mesh.name; s.userData = mesh.userData; s.frustumCulled = false; mesh.removeFromParent(); this.fixed.delete(mesh); this.arm.scene.add(s); this.fixed.add(s); own = s; }
      // Hairs let light through and pass it on: to the sky's light a coat is as open as the skin it grows from (darkroom.ts).
      // Nor does it throw hard shadows on itself, which made holes in it: the body under it throws the animal's.
      if (p.kind === 'close' || p.kind === 'coat') { own.castShadow = false; own.userData.armatureFlat = true; } if (p.kind === 'jelly') own.castShadow = false; if (['coat', 'close', 'own', 'thin', 'film', 'jelly'].includes(p.kind)) SOFT.add(own); return own;
    }), group = this.assembly(id, parts), places: Record<string, [number, number, number]> = {};
    for (const [k, v] of Object.entries(made.places)) places[k] = new THREE.Vector3(...v).applyMatrix4(turn).toArray() as [number, number, number];
    // Arms hold on to what they lie on, and a soft body sits in the mouth of a jar.
    if ((made.hide === 'wet' || made.grips) && spec?.on !== undefined) { let o = this.under(spec.on, asPoint(spec.at)); while (made.grips && o?.parent && o.parent !== this.arm.scene) o = o.parent; if (o) this.arm.allow.overlap(group, o, made.grips ? 'its feet hold it' : 'its arms hold it'); }
    const lifted = { by: 0 }; let feel: (() => void) | null = null;
    if (made.rig) {
      const { rig, move } = made.rig, still = turn.clone(), P = new THREE.Vector3(), W = new THREE.Vector3(); for (const b of rig.bones) group.add(b); turn.decompose(group.position, group.quaternion, group.scale); group.updateMatrixWorld(true); for (const o of parts) (o as THREE.SkinnedMesh).bind(rig.skeleton, new THREE.Matrix4());
      if (move.path) { const box = new THREE.Box3(); for (const o of parts) { const g = (o as THREE.Mesh).geometry; if (!g.boundingBox) g.computeBoundingBox(); box.union(g.boundingBox!); } const way: THREE.Vector3[] = [], turns: THREE.Vector3[] = [], first = move.path.getPointAt(0); for (let i = 0; i <= 24; i++) { const p = move.path.getPointAt(i / 24), w = move.path.getTangentAt(i / 24), m = new THREE.Matrix4().makeRotationY(Math.atan2(w.x, w.z)).setPosition(p.x, at[1], p.z); for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) { const c = new THREE.Vector3(x, y, z).applyMatrix4(m); way.push(c); turns.push(new THREE.Vector3(c.x - p.x + first.x, c.y, c.z - p.z + first.z)); } } group.userData.armatureWay = way; group.userData.armatureTurns = turns; }
      // Over uneven ground it goes as low as the lowest place under it, so that no foot hangs: how high that is all along its way is felt for once, when everything is laid.
      const own = typeof (spec as { ground?: unknown }).ground === 'function' ? (spec as unknown as { ground: (x: number, z: number) => number }).ground : null;
      let felt: number[] | null = null; const lay = (): void => { if (own || !move.path) return; const under = this.underneath(spec?.on, at[1], made.tall, group), n = Math.min(160, Math.max(12, Math.ceil(move.length / (0.3 * made.tall)))), L = 0.42 * made.tall, l: (number | null)[] = []; for (let i = 0; i <= n; i++) { const p = move.path.getPointAt(i / n), w = move.path.getTangentAt(i / n); const h = [[L, 0.13], [L, -0.13], [-L, 0.13], [-L, -0.13], [0, 0]].map(([a, b]) => under(p.x + w.x * a + w.z * b * made.tall, p.z + w.z * a - w.x * b * made.tall, at[1])).filter((v): v is number => v !== null); l.push(h.length ? Math.min(...h) : null); } if (l.every(v => v === null)) return; let last = l.find(v => v !== null)!; const f = l.map(v => (last = v ?? last)); felt = f.map((_, i) => Math.min(f[i], (f[Math.max(0, i - 1)] + f[i] + f[Math.min(n, i + 1)]) / 3) - 0.0015); };
      const height = own ?? ((x: number, z: number, u: number): number => { void x; void z; if (!felt) return at[1] + lifted.by; const k = u * (felt.length - 1), i = Math.min(felt.length - 2, Math.floor(k)); return felt[i] + (felt[i + 1] - felt[i]) * (k - i); }); feel = lay; if (move.path && !own) this.feels.push(lay);
      this.motion.animate(`${normalId(id)}-${move.kind}`, t => {
        made.rig!.at(t); if (!move.path) { still.decompose(group.position, group.quaternion, group.scale); group.position.y += lifted.by; return; }
        const u = move.closed ? (((t / move.seconds) % 1) + 1) % 1 : Math.max(0, Math.min(1, t / move.seconds)); move.path.getPointAt(u, P); move.path.getTangentAt(u, W); const h = height(P.x, P.z, u); group.position.set(P.x, Number.isFinite(h) ? h : at[1] + lifted.by, P.z); group.rotation.set(0, Math.atan2(W.x, W.z), 0);
      }, { duration: move.seconds, loop: move.closed ? 'repeat' : 'once', objects: [group] });
    }
    if (made.floats !== null && !over && !deepSea && !made.rig) { this.swimsLater(group, at[1] + made.floats); if ((spec as { deep?: unknown }).deep === undefined) this.overlooked(group, at[1] + made.floats); } if (!made.aloft && made.floats === null && !over) this.overlooked(group);
    const drifts = lake || deepSea || (made.aloft && made.floats === null && /swim|div/i.test(String(typeof spec?.pose === 'object' ? spec.pose?.name : spec?.pose))); if (made.floats !== null && !lake && !deepSea) group.userData.armatureFloats = { deep: made.floats, at: at[1] }; if (drifts) this.arm.allow.floating(group, 'it swims'); else if (made.aloft) this.arm.allow.floating(group, made.grips ? 'it holds on to what it hangs from or climbs' : 'it leaps');
    this.putDown.push({ group, again: () => {
      feel?.(); if (made.aloft || drifts) return;
      // What has come under its feet since it was made (a rock it was said to stand on, a path laid over the grass) bears it now.
      const under = this.underneath(spec?.on, at[1], made.tall, group), feet = (over ? [['', [at[0], group.position.y + (made.rig ? 0 : at[1]), at[2]]] as [string, [number, number, number]]] : Object.entries(places).filter(([k]) => /-foot-/.test(k))).map(([, p]) => { const h = under(p[0], p[2], p[1]); return h === null ? null : h - p[1]; }).filter((h): h is number => h !== null); if (!feet.length) return; const by = Math.max(...feet); if (Math.abs(by) < 0.002 || (made.stands && by < 0)) return;
      lifted.by = by; group.position.y += by; for (const p of Object.values(places)) p[1] += by; for (const list of [group.userData.armatureWay, group.userData.armatureTurns] as (THREE.Vector3[] | undefined)[]) for (const p of list ?? []) p.y += by; group.updateMatrixWorld(true);
    } });
    this.whole(group, made.facing, !bare, null, places);
    if (made.meets) this.arm.allow.overlap(group, made.meets, 'its tongue sticks to it'); Object.assign(group, { places }); for (const h of made.holds) this.takesAll(group, several && several.length > 1 && h.thing === several[0] ? several : [h.thing], h.at, made.rig ? made.rig.rig.bones[made.rig.rig.names.indexOf(h.at === 'mouth' ? 'head' : 'chest')] : undefined);
    return Object.assign(group, { places });
  };
  /** What the makers of what lives are lent. */
  private get lent() { return { form: (m: Parameters<Geo['form']>[0], o?: Record<string, unknown>) => { const d = o?.detail as { amplitude: number; scale: number; octaves?: number } | undefined; return this.geo.form(m.map(q => finest(q)), { ...o, wish: true, ...(d && d.scale > 9999 ? { detail: { ...d, scale: 9999 } } : {}) } as Parameters<Geo['form']>[1]); }, strands: (l: Parameters<Geo['strands']>[0], o: Parameters<Geo['strands']>[1]) => this.geo.strands(l, o), seed: this.arm.seed }; }
  /** A body that is only a shape: a ball, a star, a sheet with somebody under it (life/plain.ts). */
  private plainBody(id: string, spec: Record<string, unknown>): THREE.Group & { places: Record<string, [number, number, number]> } {
    const g = spec, made = LifeDoor.plain(id, g, this.lent), on = g.on, [x, y, z] = made.at, under = this.underneath(on, y, made.size[1])(x, z, y), base = on === undefined && y > 0.02 ? y : under ?? y, turn = new THREE.Matrix4().makeRotationY(deg(made.facing)).setPosition(x, base, z), clear = typeof g.clear === 'number' ? Math.min(1, Math.max(0, g.clear)) : g.clear === true ? 0.5 : 0, bare = g.material instanceof THREE.Material ? g.material : null;
    const group = this.assembly(id, made.pieces.map(p => { const m = bare && p.kind !== 'own' ? bare : mat.pbr(p.kind === 'cloth' ? { color: 0xffffff, roughness: 0.88, side: THREE.DoubleSide } : p.kind === 'own' ? { color: 0xffffff, roughness: 0.6 } : { color: 0xffffff, roughness: 0.48, clearcoat: 0.2, clearcoatRoughness: 0.5 }) as THREE.MeshPhysicalMaterial; if (!bare && clear && p.kind !== 'own') { m.transparent = true; m.opacity = 1 - 0.72 * clear; } if (!bare) aglow(m, g.glow, g.color); const o = this.part(`${normalId(id)}-${p.name}`, p.geometry.applyMatrix4(turn), m, { fixed: true, finish: false }); if (p.kind !== 'skin') SOFT.add(o); return o; })), at = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c).applyMatrix4(turn).toArray() as [number, number, number], [W, H, D] = made.size;
    const places = { top: at(0, H, 0), front: at(0, 0.5 * H, 0.5 * D), back: at(0, 0.5 * H, -0.5 * D), left: at(0.5 * W, 0.5 * H, 0), right: at(-0.5 * W, 0.5 * H, 0) } as Record<string, [number, number, number]>; Object.assign(group, { places }); if (on === undefined && base > 0.02 && under !== base) this.arm.allow.floating(group, 'said to be in the air'); this.whole(group, made.facing, false, null, {}); this.enliven(group as THREE.Group & { places: Record<string, [number, number, number]> }, id, { ...g, facing: made.facing }); return group as THREE.Group & { places: Record<string, [number, number, number]> };
  }
  /** Somebody made of something: the form that goes with its stuff, a face on its head as on anything else, and what it holds in its hand. */
  private madeOf(id: string, spec: Record<string, unknown>, of: LifeDoor.Manikin): THREE.Group & { places: Record<string, [number, number, number]> } {
    const g = spec, r = (g.real && typeof g.real === 'object' ? g.real : {}) as Record<string, unknown>, tall = [g.height, r.height, r.length].find((v): v is number => typeof v === 'number' && v > 0) ?? 0.4, at = asPoint(g.at) ?? [0, 0, 0], y0 = at[1] ?? 0, z0 = at[2] ?? 0, way = deg(typeof g.facing === 'number' ? g.facing : 20), told = g.on, top = this.underneath(told, y0, tall)(at[0], z0, y0), base = told === undefined && y0 > 0.02 ? y0 : top ?? y0;
    // On a stool or a wall its shins hang down before it: how high that is, is felt for where its feet come.
    const before = /sit|seat/i.test(String((g.pose as { name?: unknown } | undefined)?.name ?? g.pose ?? '')) ? this.underneath(undefined, 0, tall)(at[0] + Math.sin(way) * 0.42 * tall, z0 + Math.cos(way) * 0.42 * tall, 0) ?? 0 : base, seat = base - before > 0.1 * tall ? base - before : 0, made = LifeDoor.manikin(g, of, this.lent, seat), [W, H, D] = made.size, turn = new THREE.Matrix4().makeRotationY(deg(made.facing)).setPosition(at[0], base - seat + (made.leaps ? 0.14 * H : 0), z0), clear = typeof g.clear === 'number' ? Math.min(1, Math.max(0, g.clear)) : g.clear === true ? 0.5 : 0;
    const own = (kind: string): THREE.MeshPhysicalMaterial => mat.pbr(kind === 'cloth' ? { color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide } : { color: 0xffffff, roughness: 0.55 }) as THREE.MeshPhysicalMaterial, all = made.pieces.map(p => { const o = this.part(`${normalId(id)}-${p.name}`, p.geometry.applyMatrix4(turn), own(p.kind), { fixed: true, finish: false }); if (p.kind !== 'skin') SOFT.add(o); return { o, kind: p.kind }; }), skins = all.filter(q => q.kind === 'skin').map(q => q.o as THREE.Mesh), body = this.assembly(id, skins) as THREE.Group & { places: Record<string, [number, number, number]> };
    // Of its stuff, with the grain and the gloss of that, in the colours it was given.
    { const keep = skins.map(o => o.geometry.getAttribute('color').clone()); figured(`body "${id}"`, body, of.stuff as never, this.arm.seed); skins.forEach((o, i) => o.geometry.setAttribute('color', keep[i])); delete body.userData.armatureFigure; } if (clear) for (const o of skins) { const m = o.material = (o.material as THREE.Material).clone(); m.transparent = true; m.opacity = 1 - 0.72 * clear; } for (const o of skins) aglow(o.material as THREE.Material, g.glow, g.color); for (const q of all) if (q.kind !== 'skin') body.attach(q.o);
    const P: Record<string, [number, number, number]> = {}; for (const [k, v] of Object.entries(made.places)) P[k] = new THREE.Vector3(...v).applyMatrix4(turn).toArray() as [number, number, number]; Object.assign(body, { places: P }); this.whole(body, made.facing, false, null, {}); LIVES.add(body); body.userData.armatureFacing = made.facing; if (P['left-foot']) body.userData.armatureRests = [P['left-foot'], P['right-foot']]; if (made.leaps || (told === undefined && base > 0.02 && top !== base)) this.arm.allow.floating(body, made.leaps ? 'it leaps' : 'said to be in the air'); void [W, D];
    if (Object.keys(made.face).length || g.cape !== undefined) this.enliven(body, id, { face: made.face, ...(g.cape !== undefined ? { cape: g.cape } : {}), ...(g.look !== undefined ? { look: g.look } : {}), facing: made.facing }, { on: skins, lay: made.lay });
    const h = g.hold as Record<string, unknown> | undefined, held = held3((h as unknown as THREE.Object3D | undefined)?.isObject3D || Array.isArray(h) ? h : h && typeof h === 'object' ? h.right ?? h.left ?? h.both ?? h.part ?? h.thing : undefined); for (const o of held) this.takes(body, o, 'hold'); return body;
  }
  /** A face, arms, legs and a cape on something that is there (life/lively.ts): its front is felt for with rays, and it is lifted onto its legs. */
  private enliven(group: THREE.Group & { places?: Record<string, [number, number, number]> }, id: string, spec: Record<string, unknown>, /** A figure's own: the parts its face may be on, and what lays it down. */ own?: { on: THREE.Mesh[]; lay: THREE.Matrix4 | null }): void {
    group.updateMatrixWorld(true); const meshes: THREE.Mesh[] = own ? [...own.on] : []; if (!own) group.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.visible && !(m as unknown as { isInstancedMesh?: boolean }).isInstancedMesh && !GROWN.has(m)) meshes.push(m); }); if (!meshes.length || !LifeDoor.isLively(spec)) return;
    const facing = typeof spec.facing === 'number' ? spec.facing : 0, back = new THREE.Matrix4().makeRotationY(deg(facing)); if (own?.lay) back.multiply(new THREE.Matrix4().extractRotation(own.lay));
    if (own && typeof spec.face === 'object') { /* on its head, wherever that is in all of it: its hands may be over it */ const to = back.clone().invert(), v = new THREE.Vector3(), high = v.set(...(group.places?.head ?? [0, 0, 0])).applyMatrix4(to).y; let a = Infinity, b = -Infinity; for (const m of meshes) { const p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(to); if (v.y < a) a = v.y; if (v.y > b) b = v.y; } } spec = { ...spec, face: { ...(spec.face as object), at: [0, Math.max(-1, Math.min(0.97, (2 * (high - a)) / Math.max(1e-6, b - a) - 1))] } }; }
    const made = LifeDoor.lively(id, meshes, spec, back.clone().invert(), this.lent); if (made.lift) this.carryBy(group, new THREE.Vector3(0, made.lift, 0)); back.premultiply(new THREE.Matrix4().makeTranslation(0, made.lift, 0));
    for (const p of made.pieces) {
      const m = p.kind === 'eye' ? new THREE.MeshPhysicalMaterial({ map: p.map ?? null, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.1 }) : p.kind === 'decal' ? new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.55 }) : mat.pbr(p.kind === 'cloth' ? { color: 0xffffff, roughness: 0.82, side: THREE.DoubleSide } : p.kind === 'gloss' ? { color: 0xffffff, roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.2 } : { color: 0xffffff, roughness: 0.5, clearcoat: 0.15, clearcoatRoughness: 0.5 });
      const o = this.part(`${normalId(id)}-${p.name}`, p.geometry.applyMatrix4(back), m, { fixed: true, finish: false }); if (p.kind === 'decal') { o.castShadow = false; o.userData.armatureFlat = true; } if (p.kind === 'decal' || p.kind === 'cloth') SOFT.add(o); group.attach(o);
    }
    const P = (group.places ??= {}), v = new THREE.Vector3(); for (const [k, q] of Object.entries(made.places)) P[k] = v.set(...q).applyMatrix4(back).toArray() as [number, number, number]; WHOLE.add(group); group.userData.armatureFacing = facing; group.userData.armatureDescribed ??= 'subject';
    if (P['left-foot']) { LIVES.add(group); group.userData.armatureRests = [P['left-foot'], P['right-foot']]; if (/jump|leap|hop|fly/i.test(String(spec.pose ?? ''))) this.arm.allow.floating(group, 'it leaps'); } group.updateMatrixWorld(true);
    const h = spec.hold as Record<string, unknown> | undefined, held = (h as unknown as THREE.Object3D | undefined)?.isObject3D ? h : h && typeof h === 'object' ? h.right ?? h.left ?? h.both ?? h.part ?? h.thing : undefined; if ((held as THREE.Object3D | undefined)?.isObject3D && P.hold) this.takes(group, held as THREE.Object3D, 'hold');
  }
  /** What an animal holds comes to where its paws or its teeth are, or into its bill: crosswise when it is long, its middle there, and it goes along with them. */
  /** Which way a thing is longest as it lies there, whatever way it was turned: by how much to turn it about the plumb line until that runs from left to right, how much longer than broad it is, and how long. */
  private runs(o: THREE.Object3D): { yaw: number; more: number; long: number } {
    const v = new THREE.Vector3(); let n = 0, X = 0, Z = 0, xx = 0, zz = 0, xz = 0; const wood = firm(o), each = (f: (x: number, z: number) => void): void => wood.forEach(m => { const P = m.geometry.getAttribute('position'); for (let i = 0, by = Math.max(1, Math.floor(P.count / 900)); i < P.count; i += by) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); f(v.x, v.z); } });
    o.updateWorldMatrix(true, true); each((x, z) => { n++; X += x; Z += z; xx += x * x; zz += z * z; xz += x * z; }); if (!n) return { yaw: 0, more: 1, long: 0 }; X /= n; Z /= n; const a = 0.5 * Math.atan2(2 * (xz / n - X * Z), xx / n - X * X - (zz / n - Z * Z)), c = Math.cos(a), s = Math.sin(a); let l0 = Infinity, l1 = -Infinity, w0 = Infinity, w1 = -Infinity; each((x, z) => { const p = x * c + z * s, q = z * c - x * s; l0 = Math.min(l0, p); l1 = Math.max(l1, p); w0 = Math.min(w0, q); w1 = Math.max(w1, q); });
    return { yaw: a > Math.PI / 4 ? a - Math.PI : a, more: (l1 - l0) / Math.max(1e-6, w1 - w0), long: l1 - l0 };
  }
  /** Something long that is dragged: held by its thin end, the rest of it behind on the ground or the water, on the side away from who looks. */
  private trails(who: THREE.Object3D, o: THREE.Object3D): boolean {
    const P = (who as { places?: Record<string, number[]> }).places ?? {}, m = P['bill-tip'] ?? P.mouth ?? P.hold; if (!m || (o.parent && o.parent !== this.arm.scene)) return false; const { yaw, long } = this.runs(o), W = new THREE.Box3().setFromObject(who), low = typeof who.userData.armatureSwims === 'number' ? who.userData.armatureSwims as number : W.min.y, f = deg(Number(who.userData.armatureFacing ?? 0)), q0 = this.shots[0], turned = THREE.MathUtils.radToDeg(Math.atan2(Math.sin(f - deg(Number(q0?.from?.side) || 0)), Math.cos(f - deg(Number(q0?.from?.side) || 0)))); /* what goes away from the viewer and drags something after it would be seen from behind, under what it drags: it is seen from the side, and the thing is on its other side */ if (q0?.from && !q0.solved && Math.abs(turned) > 105 && this.photoOf.some(o1 => o1 === who || this.standsFor.get(o1) === who) && !/\b(?:from behind|back view|its back|away from (?:us|the viewer|the camera))\b/i.test(this.said.join(' '))) (q0.from as { side: number }).side = Math.round(THREE.MathUtils.radToDeg(f) - Math.sign(turned) * 72);
    const side = deg(Number(q0?.from?.side) || 0), ways = [1, -1].map(k => f + Math.PI + k * deg(24)), way = ways.sort((a, b) => Math.cos(a - side) - Math.cos(b - side))[0];
    const wood = firm(o), c = wood.reduce((b, q) => b.expandByObject(q), new THREE.Box3()).getCenter(new THREE.Vector3()), v = new THREE.Vector3(); let near = 0, far = 0; wood.forEach(g => { const A = g.geometry.getAttribute('position'); for (let i = 0, by = Math.max(1, Math.floor(A.count / 600)); i < A.count; i += by) { v.fromBufferAttribute(A, i).applyMatrix4(g.matrixWorld).sub(c); const x = v.x * Math.cos(yaw) + v.z * Math.sin(yaw), r = Math.hypot(v.y, v.z * Math.cos(yaw) - v.x * Math.sin(yaw)); if (x > 0.2 * long) near = Math.max(near, r); else if (x < -0.2 * long) far = Math.max(far, r); } });
    const thick = typeof who.userData.armatureSwims === 'number' ? 0 : Math.min(near, far, 0.12 * long), end = near <= far ? 1 : -1, drop = Math.asin(Math.max(-0.5, Math.min(0.5, (m[1] - low - thick) / Math.max(1e-3, long)))), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(...((): [THREE.Vector3, THREE.Vector3, THREE.Vector3] => { const x = new THREE.Vector3(-Math.sin(way) * Math.cos(drop) * end, Math.sin(drop) * end, -Math.cos(way) * Math.cos(drop) * end).normalize(), z = new THREE.Vector3().crossVectors(x, new THREE.Vector3(0, 1, 0)).normalize(), y = new THREE.Vector3().crossVectors(z, x); return [x, y, z]; })())).multiply(q), mid = new THREE.Vector3(m[0] + Math.sin(way) * Math.cos(drop) * 0.46 * long, m[1] - Math.sin(drop) * 0.46 * long, m[2] + Math.cos(way) * Math.cos(drop) * 0.46 * long);
    o.position.sub(c).applyQuaternion(turn).add(mid); o.quaternion.premultiply(turn); o.updateMatrixWorld(true); o.userData.armatureHeld = true; o.userData.armatureHeldBy = who; this.arm.allow.overlap(o, who, 'held'); this.arm.allow.floating(o, 'held'); this.arm.allow.detached(o, 'held'); return true;
  }
  private takes(who: THREE.Object3D, o: THREE.Object3D, where: 'mouth' | 'hold', bone?: THREE.Object3D): void {
    const P = (who as { places?: Record<string, number[]> }).places ?? {}, at = P[where] ?? P.mouth ?? P.hold; if (!at) return; o.updateMatrixWorld(true); const tip = P['bill-tip'] ?? P.nose, head = P.head, facing = where === 'mouth' && tip && head ? Math.atan2(tip[0] - head[0], tip[2] - head[2]) : deg(Number(who.userData.armatureFacing ?? 0));
    const box = new THREE.Box3().setFromObject(o), run = this.runs(o), jaws = who.userData.armatureJaws === true, long = run.more > 1.5, yaw = facing + run.yaw + (jaws ? Math.PI / 2 : 0), c = box.getCenter(new THREE.Vector3()).add(new THREE.Vector3(0, jaws ? -0.62 * (box.max.y - box.min.y) : 0, 0)), m = new THREE.Matrix4().makeTranslation(...(at as [number, number, number])).multiply(new THREE.Matrix4().makeRotationY(long ? yaw : 0)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    o.updateWorldMatrix(true, false); m.multiply(o.matrixWorld); if (o.parent) m.premultiply(o.parent.matrixWorld.clone().invert()); m.decompose(o.position, o.quaternion, o.scale); o.updateMatrixWorld(true); o.userData.armatureHeld = true; o.userData.armatureHeldBy = who; this.arm.allow.overlap(o, who, 'held'); this.arm.allow.floating(o, 'held'); this.arm.allow.detached(o, 'held'); bone?.attach(o);
  }
  /** What another holds already is not taken from them: there is one more of it. */
  private another(who: THREE.Object3D, o: THREE.Object3D): THREE.Object3D {
    const by = o.userData.armatureHeldBy as THREE.Object3D | undefined; if (!by || by === who || !by.parent || this.standsFor.get(by) === who) return o; let n = 2; while (this.ids.has(`${o.name}-${n}`) || this.arm.scene.getObjectByName(`${o.name}-${n}`)) n++; const from: THREE.Object3D[] = [], to: THREE.Object3D[] = []; o.traverse(q => from.push(q)); const c = o.clone(true); c.traverse(q => to.push(q)); to.forEach((q, i) => { q.name = i ? `${q.name}-${n}` : `${o.name}-${n}`; this.ids.add(q.name); q.userData = { ...from[i].userData }; for (const S of [SOFT, GROWN, SCATTER, WHOLE, LIVES]) if ((S as WeakSet<object>).has(from[i])) (S as WeakSet<object>).add(q); }); delete c.userData.armatureHeldBy; delete c.userData.armatureHeld; this.arm.scene.add(c); c.updateMatrixWorld(true); return c;
  }
  /** Several things in one bill, mouth or pair of paws: side by side along it, each across it, their ends hanging lower on one side or the other. */
  private takesAll(who: THREE.Object3D, l0: THREE.Object3D[], where: 'mouth' | 'hold', bone?: THREE.Object3D): void {
    const l = l0.map(o => this.another(who, o)); for (const o of l) this.takes(who, o, where, bone); if (l.length < 2) return; const P = (who as { places?: Record<string, number[]> }).places ?? {}, tip = P['bill-tip'] ?? P.nose, head = P.head; if (!tip || !head) return; const way = new THREE.Vector3(tip[0] - head[0], 0, tip[2] - head[2]), room = 0.62 * way.length(); if (room < 1e-5) return; way.normalize(); const thin = l.map(o => { const s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); return Math.abs(way.x) * s.x + Math.abs(way.z) * s.z; }), step = Math.min(room / (l.length - 1), 0.8 * Math.max(...thin));
    l.forEach((o, i) => { const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()), q = new THREE.Quaternion().setFromAxisAngle(way, deg((i % 2 ? -1 : 1) * (5 + 3 * i))), s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()), by = way.clone().multiplyScalar((i - (l.length - 1) / 2) * step).setY(P['bill-tip'] ? /* they hang from under the bill, and it is seen over them */ -0.3 * s.y : 0); if (o.parent && o.parent !== this.arm.scene) return; o.position.sub(c).applyQuaternion(q).add(c).add(by); o.quaternion.premultiply(q); o.updateMatrixWorld(true); for (const p of l) if (p !== o) this.arm.allow.overlap(o, p, 'they are held together'); });
  }
  /** What is under a place, for whatever is put down to stand: of all the tops there the one nearest to the height it was given, with room above it
   * to stand in. A model says a goat is on a boulder and not how high the boulder is, and when it does say it is wrong as often as not. */
  private underneath(on: unknown, y: number, tall: number, self?: THREE.Object3D, but?: (m: THREE.Mesh) => boolean): (x: number, z: number, near?: number) => number | null {
    const named = on instanceof THREE.Object3D ? on : typeof on === 'string' ? this.arm.scene.getObjectByName(normalId(on)) ?? null : null, list: THREE.Mesh[] = [], room = 0.55 * tall, far = named ? 1e3 : 1.6 * tall + 1; this.arm.scene.updateMatrixWorld(true);
    /* the stuff of a path is no thing to the checks, and is stood on all the same */ const look = (o: THREE.Object3D): void => { if (o === self || !o.visible) return; const m = o as THREE.Mesh; if (m.isMesh && !but?.(m) && (LAID.has(m) ? !/dirt|damp/.test(m.name) : !isBackdropMesh(m) && !SOFT.has(m)) && !SCATTER.has(m) && !GROWN.has(m) && !(m as THREE.InstancedMesh).isInstancedMesh && (m.material as THREE.Material)?.userData?.armatureSurface?.kind !== 'water') list.push(m); for (const c of o.children) look(c); }; look(named ?? this.arm.scene); const feel = feeler(list);
    return (x, z, near = y) => {
      if (!list.length) return null; const faces = (from: number, way: 1 | -1) => feel(x, z, from, way, 2 * (far + 3 * tall));
      const all = [...faces(near + far + 3 * tall, -1).filter(f => f.up > 0), ...faces(near - far - 3 * tall, 1).filter(f => f.up < 0)].sort((a, b) => a.y - b.y); let best: number | null = null;
      // A top is somewhere to stand when what comes next above it is the underside of something, far enough up; when it is another top, the place is inside that thing.
      all.forEach((f, i) => { if (f.up < 0.2 || Math.abs(f.y - near) > far) return; const over = all.slice(i + 1).find(q => q.y > f.y + 1e-4 || q.up < 0); if (over && (over.up > 0 || over.y - f.y < room)) return; if (best === null || Math.abs(f.y - near) < Math.abs(best - near)) best = f.y; });
      return best;
    };
  }
  /** What was put down before the thing it stands on was made: tried again when everything is there. */
  private readonly putDown: { group: THREE.Object3D; again(): void }[] = [];
  /** A bird or an insect on the ground is borne by what has come under its feet since it was made: a path laid over the grass would hide its toes. */
  private bearsLater(group: THREE.Object3D, tall: number): void {
    this.putDown.push({ group, again: () => {
      const feet = Object.entries((group as { places?: Record<string, number[]> }).places ?? {}).filter(([k]) => /foot|toe/.test(k)).map(([, p]) => p); if (group.userData.armatureHeldBy) return; if (!feet.length) { const box = new THREE.Box3().setFromObject(group), c = box.getCenter(new THREE.Vector3()); if (box.isEmpty()) return; feet.push([c.x, box.min.y, c.z]); } const low = Math.min(...feet.map(p => p[1])), under = this.underneath(null, low, tall, group);
      const by = Math.max(...feet.filter(p => p[1] < low + 0.03 * tall).map(p => { const h = under(p[0], p[2], p[1]); return h === null ? 0 : h - p[1]; })); if (by > 0.002 && by < 0.6 * tall) for (const q of this.along(group)) this.carryBy(q, new THREE.Vector3(0, by, 0));
    } });
  }
  /** Who goes over the ground, and feels how high it is all along the way. The land takes its shape last, when it is known where the eye is: it is felt again then, or a foot hangs by what the shape has changed. */
  private readonly feels: (() => void)[] = []; private feltOn: THREE.BufferGeometry | null = null;
  /** Whether anything in the scene was described, not modelled by hand. */
  describes(): boolean { let any = false; this.arm.scene.traverse(o => { any ||= o.userData.armatureDescribed !== undefined; }); return any || !!this.natureInstance; }
  /** Everything stands high over a town, and there is no ground at its height. */ private high = false;
  private carried = false; /** What look.outdoor was asked to lay, where that is a cover of the land: it is laid as one. */ private asked1: { kind: CoverKind; color?: string } | null = null;
  /** A program that laid a floor of its own, or a sea, has its place. */
  private floored(): boolean { let own = false; this.arm.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || own || HORIZON.has(m) || !this.ids.has(m.name) || wholeOf(m)) return; for (let p: THREE.Object3D | null = m; p; p = p.parent) if (p.userData.armatureDescribed) return; const b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3()); own = Math.min(s.x, s.z) > 9 && s.y < 0.6 && b.max.y < 0.5; }); return own; }
  /** Somebody described a subject under the open sky and no place for it: an empty plain with a blurred edge is no place. The ground that was asked for goes on
   * out to the horizon, with something growing on it, trees or a rise far off, and haze between. */
  carryOn(): void {
    if (this.high) { this.carried = true; const land = this.arm.scene.getObjectByName('land'); if (land && HORIZON.has(land)) { land.removeFromParent(); this.ids.delete('land'); } return; }
    if (!this.carried && this.placed?.glazed() && this.outdoor && !this.natureInstance?.landed) { this.carried = true; this.nature.land({ relief: 'level', cover: ['lawn', 'meadow'], far: { kind: 'hills' } }); this.nature.trees('garden-trees', { leaf: 'broad', crown: 'round', height: [5, 10], where: 'around', from: 24, to: 90, amount: 0.3 }); return; }
    const day = this.outdoor; if (this.asked1 && !this.carried && day && !day.sea && !this.open?.parent && !this.natureInstance?.landed && this.arm.hands && !this.floored()) { this.carried = true; this.nature.land({ relief: 'level', cover: this.asked1, ...(this.built ? { far: { kind: 'hills' } } : {}) }); return; }
    if (!this.carried && day && !day.sea && this.arm.hands && this.amongLeaves(day)) { this.carried = true; return; }
    // Open water is a place as well: a meadow laid over it would leave the boats in the grass.
    if (this.carried || !day || day.sea || this.open?.parent || this.natureInstance?.landed || this.lined || !this.arm.hands) return; const told: THREE.Object3D[] = []; this.arm.scene.traverse(o => { if (o.userData.armatureDescribed === 'subject') told.push(o); }); if (!told.length && !this.placed?.glazed()) return;
    // A program that laid a floor of its own, or a sea, has its place.
    if (this.floored()) return;
    if (this.groundKind === null && this.settingSaid(told)) return;
    if (this.groundKind === null && this.craft.length && told.every(o => this.craft.some(c => c.of === o && c.ashore))) { this.carried = true; this.nature.land({ relief: 'level', cover: 'sand', water: { kind: 'sea', side: 'behind' }, far: { kind: 'hills', from: 900, side: 'behind' } }); this.launch(); mended('nothing was said of the place: the boat lies off a beach, with hills far off over the sea (land({ water }) says it your own way; afloat: false puts it on chocks)'); return; }
    const kind = this.groundKind ?? 'grass', cover = ({ grass: ['grass', 'meadow'], foliage: ['meadow', 'grass'], earth: ['earth', 'grass'], bark: ['leaves', 'earth'], sand: 'sand', snow: 'snow', gravel: ['gravel', 'grass'], rock: ['rock', 'grass'], moss: ['moss', 'leaves'] } as Record<string, NonNullable<LandSpec['cover']>>)[kind]; if (!cover) { if (this.placed && /pav|cobble|concrete|brick|stone|tile|asphalt|sett|flag/.test(kind)) { this.carried = true; this.placed.among(this.townFrom()); mended('nothing was said of what lies round the paving: a town goes on round it (land() says it your own way)'); } return; } this.carried = true;
    // Round a street the land is level, with hills behind the roofs.
    if (this.built) { this.nature.land({ relief: 'level', cover, far: { kind: 'hills' } }); this.placed?.among(this.townFrom()); return; }
    const cold = kind === 'snow', bare = kind === 'sand' || kind === 'rock'; this.nature.land({ relief: 'rolling', cover, far: { kind: bare ? 'mesas' : 'hills' } }); if (!bare) this.nature.trees('trees-beyond', { leaf: cold ? 'needle' : 'broad', height: [8, 14], where: 'behind', from: 38, to: 170, amount: 0.34, ...(cold ? { snow: 0.5 } : {}) });
    mended('nothing was said of the place: the ground goes on to the horizon, with trees far off (land() and trees() say it your own way)');
  }
  /** Where it all goes on, taken from what was said of the picture where the program itself says nothing of it: "a rickshaw weaving through traffic" is in a street, a skier is on snow, before mountains. */
  private settingSaid(told: THREE.Object3D[]): boolean {
    const all = ` ${this.said.join(' . ').toLowerCase()} `, says = (r: RegExp): string | null => r.exec(all)?.[0].trim() ?? null, box = new THREE.Box3(); for (const o of told) box.expandByObject(o); const s = box.isEmpty() ? new THREE.Vector3(2, 2, 2) : box.getSize(new THREE.Vector3()), wide = Math.max(s.x, s.z), wheels = told.some(o => o.userData.armatureKind === 'vehicle'), people = told.some(o => o.userData.armatureHands), sentence = (w: string, how: string): void => { this.carried = true; mended(`nothing was said of the place in the calls, and "${w}" in what the picture tells: ${how} (land(), trees(), street() say it your own way)`); };
    const road = says(/\b(street|traffic|city|town|downtown|market ?place|alley|avenue|boulevard|crossroads|sidewalk|pavement|rush hour)\b/); if (road && (wheels || people) && !this.placed) { const mid = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3()); this.street('street', { houses: 12, sides: 2, road: 'asphalt', width: Math.max(7, Math.min(22, s.x + 2 * Math.abs(mid.x) + 2.5)) } as never); sentence(road, 'it is in a street'); return true; }
    const snow = says(/\b(snow(?:y|ing|field|storm)?|ski(?:er|ers|ing|s)?|snowboard\w*|sled(?:ge|ding)?|arctic|antarctic\w*|polar|glacier|igloo|frozen lake|pack ice)\b/), hills = says(/\b(mountains?|alps|alpine|peaks?|summit|himalaya\w*|downhill)\b/), far = (h: number, white: number) => ({ kind: 'mountains', height: h, from: 500, snow: white });
    if (snow) { this.nature.land({ relief: hills || /ski|snowboard|sled/.test(snow) ? 'slope' : 'rolling', cover: 'snow', far: hills || /ski|snowboard/.test(snow) ? far(700, 0.85) : { kind: 'hills' } } as LandSpec); this.nature.trees('trees-beyond', { leaf: 'needle', crown: 'cone', height: [8, 15], where: 'behind', from: 38, to: 170, amount: 0.3, snow: 0.6 } as never); sentence(snow, 'it lies in snow'); return true; }
    const shore = says(/\b(beach|seaside|sea ?shore|coast|surf|by the sea|ocean|waves)\b/); if (shore) { this.nature.land({ relief: 'level', cover: 'sand', water: { kind: 'sea', side: 'behind' }, far: { kind: 'hills', from: 900, side: 'behind' } } as LandSpec); sentence(shore, 'it is on a beach, with the sea behind'); return true; }
    const dry = says(/\b(desert|sahara|dunes?|oasis)\b/); if (dry) { this.nature.land({ relief: 'dunes', cover: 'sand' } as LandSpec); sentence(dry, 'it is among dunes'); return true; }
    const wood = says(/\b(forest|woods|woodland|jungle|rain ?forest|undergrowth|under (?:the )?trees)\b/); if (wood) { const wet = /jungle|rain/.test(wood), needles = /\b(pines?|firs?|spruces?|conifers?|needles?)\b/.test(all); this.nature.land({ relief: 'rolling', cover: wet ? ['moss', 'leaves'] : needles ? ['needles', 'moss'] : ['leaves', 'moss'] } as LandSpec); this.nature.trees('trees-around', { leaf: needles ? 'needle' : 'broad', height: [12, 20], where: 'around', from: Math.max(4, 0.8 * wide + 3), to: 70, amount: 0.6 } as never); sentence(wood, 'it stands in a wood'); return true; }
    if (hills) { this.nature.land({ relief: 'rolling', cover: ['grass', 'rock'], far: far(900, 0.5) } as LandSpec); sentence(hills, 'mountains stand behind it'); return true; }
    return false;
  }
  /** A room that the picture tells of and the program does not make: "in the kitchen", "in his office". */
  /** The program said that it is indoors, by a word of its own. */ private insideSaid = false;
  /** The photograph as it was last asked for. */ private lastPhoto: [string, PhotoOptions] | null = null;
  private roomSaid(): void {
    // "A recording studio with a big mixing desk": what is asked for is a room, and things by themselves before a plain ground are none.
    if (!this.lined && !this.built && !this.outdoor && !this.rigs.length && this.arm.hands && this.describes() && !this.natureInstance?.landed && !['land', 'trees', 'building', 'street', 'fence', 'way', 'vehicle', 'boat', 'aircraft', 'rocks', 'branch'].some(k => this.kinds.has(k))) {
      const m = /^\s*(?:an?|the|her|his|my|our)\s+(?:[\w'\u2019-]+\s+){0,5}?(kitchen|office|living room|bedroom|bathroom|study|(?:recording |dance |ballet |art |tv |yoga |pottery )?studio|workshop|classroom|laboratory|lab|caf[e\u00e9]|restaurant|bar|pub|gym|church|chapel|museum|theatre|theater|garage|nursery|bakery|hall|attic|cellar|basement|library|sauna|ward|surgery|(?:control|dressing|dining|tea|waiting|throne|engine|boiler|pump|machine|generator|turbine|server|locker|changing|store|court|ball|board|meeting|guard|music|sewing|treatment|operating|staff|play|drawing|sitting|utility|laundry) ?room|shop|salon|barber ?shop)\b(?!\s+(?:light|lamp|table|door|window|chair|sign|sink|counter|stool|clock|bell|key|flat|building|in the (?:rain|snow)))/i.exec(this.said[0] ?? '');
      if (m && !/\b(?:model|toy|miniature|doll'?s? ?house|drawing|picture) of\b/i.test(this.said[0])) {
        const told = this.arm.scene.children.filter(o => o.userData.armatureDescribed), box = new THREE.Box3(); let top = 0; for (const o of told) { const q = new THREE.Box3().setFromObject(o), hangs = q.min.y > 1.6; if (hangs) { top = Math.max(top, q.max.y); q.min.y = q.max.y = 0; } if (!q.isEmpty()) box.union(q); } const s = box.isEmpty() ? new THREE.Vector3(3, 2, 2) : box.getSize(new THREE.Vector3()), what = m[1].toLowerCase().replace(/\u00e9/g, 'e').replace(/\s+/g, '-');
        if (Math.max(s.x, s.z) > 1.1 && s.y < 5) { if (this.lit) { removeStudio(this.arm, this.lit); this.lit = null; } this.exposures.length = 0; const adjectives = m[0].replace(/^\s*(?:an?|the|her|his|my|our)\s+/i, '').toLowerCase().replace(/[^a-z ]+/g, ' ').trim().replace(/\s+/g, '-'); const works = /engine|boiler|pump|machine|generator|turbine/.test(what); this.room(this.ids.has(adjectives) ? `${what}-room` : adjectives.slice(0, 40), { width: +Math.max(works ? 6 : 4.2, s.x + 2.2).toFixed(1), depth: +Math.max(works ? 5.4 : 4, s.z + 2.6).toFixed(1), ...(top > 2.5 || s.y > 2.5 || works ? { height: +Math.min(6, Math.max(works ? 3.4 : 0, top, s.y + 0.2)).toFixed(2) } : {}) } as never); mended(`"${m[0].trim()}" is a room, and the program made only what stands in it: it is made round it (room('${what}', { ... }) says it your own way)`); return; }
      }
    }
    // Furniture that something has happened to ("left in a hurry", "laid for twelve") stands in its room, and not before a backdrop.
    { const t = this.said[0] ?? '', own = ['table', 'seat', 'bed', 'shelf', 'lamp', 'rug', 'potted', 'hanging', 'basin', 'thing', 'human', 'look', 'photo']; if (!this.lined && !this.built && !this.outdoor && !this.lit && !this.rigs.length && this.arm.hands && this.describes() && !this.natureInstance?.landed && (this.kinds.has('table') || this.kinds.has('bed')) && [...this.kinds].every(k => own.includes(k)) && /\b(left|abandoned|deserted|laid|set|after|waiting|unmade|covered|strewn|scattered|knocked|overturned|by candle ?light|at (?:dawn|dusk|night|midnight)|in the (?:morning|evening)|for (?:two|four|six|eight|ten|twelve|dinner|breakfast|tea|supper|lunch))\b/i.test(t)) {
      const what = /\b(dining|dinner|supper|feast|banquet)\b/i.test(t) ? 'dining-room' : /\b(kitchen|breakfast)\b/i.test(t) ? 'kitchen' : /\b(desk|writing)\b/i.test(t) ? 'study' : /\b(conference|meeting|board ?room)\b/i.test(t) ? 'meeting-room' : this.kinds.has('bed') ? 'bedroom' : /\b(coffee|sofa|arm ?chair)\b/i.test(t) ? 'living-room' : 'dining-room', box = new THREE.Box3(); for (const o of this.arm.scene.children) if (o.userData.armatureDescribed) box.expandByObject(o); const s = box.isEmpty() ? new THREE.Vector3(3, 2, 2) : box.getSize(new THREE.Vector3()); if (Math.max(s.x, s.z) > 1.1 && s.y < 3) { this.room(what, { width: +Math.max(4.8, s.x + 2.8).toFixed(1), depth: +Math.max(4.2, s.z + 2.8).toFixed(1) } as never); mended(`"${t.slice(0, 60)}": it stands in a room, and the program made none; it is made round it (room('${what}', { ... }) says it your own way)`); return; } } }
    if (this.lined || this.built || this.outdoor || this.rigs.length || !this.arm.hands || !this.describes() || this.natureInstance?.landed || ['land', 'trees', 'building', 'street', 'fence', 'way', 'vehicle', 'boat', 'aircraft', 'rocks', 'branch'].some(k => this.kinds.has(k)) || !this.arm.scene.children.some(o => o.userData.armatureHands)) return;
    const m = /\bin(?:side)? (?:a|an|the|his|her|their|my|our)(?: [a-z-]+){0,2}? (kitchen|office|living room|bedroom|bathroom|study|studio|workshop|classroom|hospital|surgery|shop|caf[e\u00e9]|restaurant|bar|pub|gym|church|museum|theatre|theater|laboratory|garage|nursery|bakery|hall|attic|cellar)\b/i.exec(this.said.join(' . '));
    // Somebody at their trade is where that trade is done: a butcher before a plain ground is a doll. Not a portrait, and not a figure of one.
    const trade = m || this.shots[0]?.photo?.crop ? null : workplace(this.said[0] ?? ''); if (!m && !trade && !this.insideSaid) return; const what = !m && !trade ? 'room' : m ? m[1].toLowerCase().replace(/\u00e9/g, 'e').replace(/\s+/g, '-') : trade!.room, last = this.lastPhoto;
    const box = new THREE.Box3(); for (const o of this.arm.scene.children) if (o.userData.armatureDescribed) box.expandByObject(o); const s = box.isEmpty() ? new THREE.Vector3(1, 2, 1) : box.getSize(new THREE.Vector3()); if (s.y > 5 || Math.max(s.x, s.z) > 9) return;
    if (this.lit) { removeStudio(this.arm, this.lit); this.lit = null; this.exposures.length = 0; } this.room(this.ids.has(what) ? `${what}-room` : what, { ...(Math.max(s.x, s.z) > 3.2 ? { width: +(s.x + 2.4).toFixed(1), depth: +(s.z + 2.8).toFixed(1) } : {}) } as never);
    // The picture is of them, as it was asked for, and not of the room.
    if (last) { { const i = this.shots.findIndex(q => q.name === last[0]); if (i >= 0) this.shots.splice(i, 1); } this.arm.cameras.delete(last[0]); this.photoOf = []; this.photo(last[0], last[1]); } mended(!m && !trade ? `it is indoors, and there was no room(): a plain one is made round it (room('...', { ... }) says which)` : m ? `nothing was said of the place in the calls, and "${m[0]}" in what the picture tells: it is in one (room('${what}', { ... }) says it your own way)` : `nothing was said of the place, and "${trade!.who}" in what the picture tells: it goes on in a ${what.replace(/-/g, ' ')} (room('${what}', { ... }) says it your own way; look.studio() with a portrait, crop: 'bust', keeps the plain ground)`);
  }
  /** How far off the streets round about begin: outside all that was built. */
  /** A town begins behind whoever takes the picture, who stands about twice as far off as what is there is wide; where they stand in a lane it begins at its end. */
  private townFrom(): number { const b = new THREE.Box3(); for (const o of this.arm.scene.children) if (o.userData.armatureDescribed) b.expandByObject(o); const s = b.isEmpty() ? new THREE.Vector3(20, 5, 20) : b.getSize(new THREE.Vector3()); return this.placed?.laned() ? Math.max(20, Math.min(90, Math.hypot(s.x, s.z) / 2 + 7)) : Math.max(24, Math.min(110, Math.max(s.x, s.z, s.y * 1.5) * 1.75 + 8)); }
  /** A bird on a branch, an insect on a flower or the flower by itself, and nothing said of where: behind it are leaves of the hour and of the plant's own season, far out of focus, and not the horizon. */
  private amongLeaves(day: Outdoor): boolean {
    if (this.lined || this.placed || this.grown.size || (this.natureInstance && !this.natureInstance.placeless)) return false; const birds: THREE.Object3D[] = [], rest: THREE.Object3D[] = []; for (const o of this.arm.scene.children) { if ((o as THREE.Light).isLight || HORIZON.has(o) || o.userData.armatureOutdoor || o.userData.armatureLook || isBackdropMesh(o as THREE.Mesh)) continue; (o.userData.armaturePerch ? birds : rest).push(o); } const alone = !birds.length && rest.length === 1 && rest[0].userData.armatureSeason?.flower ? rest[0] : null; if (!birds.length && !alone) return false;
    const perch = alone ?? birds[0].userData.armaturePerch as THREE.Object3D; let top: THREE.Object3D = perch; while (top.parent && top.parent !== this.arm.scene) top = top.parent;
    // It hangs in the air: one that grows from a tree out of the picture, or something long and thin that nothing carries. What stands on the ground has land.
    const box = new THREE.Box3(), size = new THREE.Vector3(), season = top.userData.armatureSeason as { season?: string; own: string[]; flower?: boolean } | undefined, hangs = (o: THREE.Object3D) => { box.setFromObject(o).getSize(size); return box.isEmpty() || box.min.y > 0.12; }; if (!season) { box.setFromObject(top).getSize(size); if (Math.hypot(size.x, size.z) < 3.5 * size.y || !hangs(top)) return false; } if (!rest.every(o => o === top || hangs(o))) return false;
    const at = new THREE.Box3().setFromObject(alone ?? birds[0]), mid = at.getCenter(new THREE.Vector3()), long = at.getSize(size).length(); if (alone && Math.max(size.x, size.z) > 0.7) return false; const word = String(season?.season ?? '').toLowerCase(), when = (SEASONS as readonly string[]).includes(word) ? word as Season : /fall|autumn/.test(word) ? 'autumn' : /snow|winter|bare|dead/.test(word) || this.groundKind === 'snow' ? 'winter' : 'summer', own = (season?.own ?? []).flatMap(c => { try { const q = new THREE.Color(c); return [[q.r, q.g, q.b].map(v => v ** (1 / 2.2)) as [number, number, number]]; } catch { return []; } });
    const land = this.arm.scene.getObjectByName('land'); if (land && HORIZON.has(land)) { land.removeFromParent(); this.ids.delete('land'); } const m = leavesBehind({ time: day.time, azimuth: day.azimuth, season: when, own, seed: this.arm.seed, radius: Math.max(6, 14 * long) }); m.position.copy(mid); m.userData.armatureOutdoor = true; this.arm.scene.add(m); this.arm.backdrop(m); if (!season) this.arm.allow.floating(top, 'a branch that goes on out of the picture');
    mended(`nothing was said of the place: behind ${season?.flower ? alone ? 'a flower' : 'what sits on a flower' : 'what sits on a branch'} there are ${when} leaves ${({ golden: 'in evening light', overcast: 'under a grey sky', morning: 'in morning light', night: 'at night', dusk: 'at dusk' } as Record<string, string>)[day.time] ?? 'in daylight'}, far out of focus (land() and trees() say it your own way)`); return true;
  }
  /** How wet the ground is, where somebody said so: of the street, the land or the day, or of what the picture is to show. */
  private soaked = 0;
  /** [3, -4, 0] for a petrol pump is no pump four metres under the ground: whoever writes that has the ground's two numbers in mind, as building() and trees() take them,
   * and filled up with a nothing. Under water, and for what flies or swims, a place may well be low. */
  private level(call: string, id: string, spec: unknown): unknown {
    const g = spec as { at?: unknown } | null | undefined, at = g && typeof g === 'object' && Array.isArray(g.at) ? (g.at as unknown[]) : null; if (!at || at.length !== 3 || !at.every(v => typeof v === 'number') || at[2] !== 0 || !((at[1] as number) < -0.4) || this.drowned || call === 'fish' || call === 'smoke' || call === 'land') return spec;
    mended(`${call} "${id}": at [${at.map(v => brief(v as number)).join(', ')}] would be ${brief(-(at[1] as number))} m under the ground; it is taken for [x, z], so it stands at [${brief(at[0] as number)}, 0, ${brief(at[1] as number)}]`); return { ...g, at: [at[0], 0, at[1]] };
  }
  private drowned = false;
  private wetIn(spec: unknown): unknown {
    if (!spec || typeof spec !== 'object' || Array.isArray(spec) || (spec as THREE.Object3D).isObject3D) return spec; const g = { ...(spec as Record<string, unknown>) }; let any = false; const say = (v: unknown): void => { this.soaked = Math.max(this.soaked, v === true || typeof v === 'string' ? 0.65 : typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0); };
    for (const k of ['wet', 'rain', 'wetness', 'puddles']) if (k in g) { say(g[k]); delete g[k]; any = true; }
    for (const [k, v] of Object.entries(g)) { if (typeof v === 'string' && /\b(wet|rainy|rain-?soaked)\b/i.test(v)) { g[k] = v.replace(/\b(wet|rainy|rain-?soaked)\b[\s-]*/gi, '').trim() || true; say(true); any = true; } else if (v && typeof v === 'object' && !Array.isArray(v) && (k === 'ground' || k === 'road' || k === 'path' || k === 'pavement')) { const w = this.wetIn(v); if (w !== v) { g[k] = w; any = true; } } }
    return any ? g : spec;
  }
  /** The ground takes the rain in: the road, the paving, the land round what is looked at. */
  private wetGround(): void {
    if (!this.arm.hands || !this.outdoor) return; let amount = this.soaked; if (this.natureInstance?.rains) amount = Math.max(amount, 0.75); if (!amount && this.said.some(s => /\b(wet|puddles?|after (?:the )?rain|rain-?(?:soaked|slick|washed)|glisten\w*)\b/i.test(s) && /\b(road|street|ground|paving|pavement|cobble\w*|tarmac|asphalt|path|square|yard|quay|deck|reflect\w*)\b/i.test(s))) amount = 0.65; if (!amount) return;
    const ground: THREE.Mesh[] = []; this.arm.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.visible && !WATER.has(m) && (LAID.has(m) || HORIZON.has(m))) ground.push(m); }); if (!ground.length) return;
    const main = this.photographed()[0], c = main ? new THREE.Box3().setFromObject(main).getCenter(new THREE.Vector3()) : new THREE.Vector3(), ray = new THREE.Raycaster(new THREE.Vector3(c.x, c.y + 300, c.z), new THREE.Vector3(0, -1, 0)), hit = ray.intersectObjects(ground, false).sort((a, b) => b.point.y - a.point.y)[0], level = hit?.point.y ?? 0;
    const soft = (m: THREE.Mesh): boolean => m === this.arm.scene.getObjectByName('land') && !/^(mud|sand|earth|gravel|rock|pebbles|stones|cobbles|paving|concrete|shingle)/.test(String([this.coverSaid].flat()[0] ?? 'grass')); for (const m of ground) soak(this.arm.scene, m, { amount, level }, !soft(m));
  }
  /** What was described, by the calls that did it. */
  private readonly kinds = new Set<string>();
  /** The describing calls that were made, by the program or by the kit itself (a room put round its furniture, a stool under who sits): an exported page takes along what they need. */
  calls(): string[] { return [...this.kinds]; }
  /** Somebody described a scene and said nothing of its light: it would be black. A made thing, somebody, a flower stand in a studio; what lives or stands out of doors has the
   * day; a fish has its water. A room brings its own light. */
  private lightIfNone(): void {
    // Before there is a camera it waits: how bright a scene is depends on what is seen of it, and everything is settled once more when one is there.
    if (this.outdoor || this.lit || this.rigs.length || !this.arm.hands || !this.describes() || this.arm.scene.environment || (!this.arm.cameras.size && !this.shots.length)) return; let light = false; this.arm.scene.traverse(o => { light ||= !!(o as THREE.Light).isLight && !o.userData.armatureGlow && (o as THREE.Light).intensity > 0; }); if (light) return;
    const has = (...k: string[]) => k.some(n => this.kinds.has(n)), out = has('land', 'trees', 'rocks', 'building', 'street', 'fence', 'way', 'vehicle', 'boat', 'aircraft', 'body', 'bird', 'insect');
    if (has('fish') && !out) this.look.underwater(); else if (out) this.look.outdoor(); else this.look.studio(); mended(`nothing was said of the light: ${has('fish') && !out ? 'look.underwater()' : out ? 'look.outdoor()' : 'look.studio()'} is used`);
  }
  /** What was asked of the daylight, for when more is heard of the sky afterwards. */
  private outdoorSaid: OutdoorOptions = {};
  /** What the picture tells of the sky is to be seen in it: "an igloo under the northern lights", "a full moon over the rooftops", with the hour and the weather it needs, and the view has room for it. */
  private skySaid(): void {
    if (this.outdoor && !this.outdoor.sea && !this.outdoor.tone && this.outdoor.time !== 'space' && this.said.some(ofMars) && !/\b(?:poster|picture|map|model|book|film|chocolate)\b/i.test(this.said.join(' '))) { const was = this.outdoor, next = makeOutdoor(this.arm, { ...this.outdoorSaid, sky: 'mars' }, fail); if (was.wide) next.wide = was.wide; this.outdoor = next; mended("look.outdoor: the picture tells of Mars: the sky is of dust there, and red (sky: 'mars' says so)"); }
    const o = this.outdoor; if (!o || o.sea) return; const text = this.said.join(' . '), told = !o.shows, shows = o.shows ?? (this.said.length ? showsOf(text) : null); if (shows && told && this.worlds.some(w => w.made.kind === 'moon')) delete shows.moon; if (!shows || !Object.keys(shows).length) return; const dark = o.time === 'night' || o.time === 'dusk', needs: OutdoorOptions = {}, side = Number((this.shots[0] as { from?: { side?: number } } | undefined)?.from?.side) || 0;
    if ((shows.aurora || shows.milky || shows.meteors || (shows.moon && /\b(night|midnight|dark|evening)\b/i.test(text))) && !dark) needs.time = 'night';
    if (shows.rainbow) { if (dark) needs.time = 'day'; const off = Math.abs(((((o.azimuth - side) % 360) + 540) % 360) - 180); if (off > 32 || o.elevation > 32) needs.sun = { azimuth: side - 16, elevation: 25 }; if (o.clouds > 0.75) needs.clouds = 0.55; }
    if (shows.bolts && o.weather !== 'storm') needs.weather = 'storm';
    // In an eclipse the day is dark, and the sun and the moon that were put up for it are the ones that are seen.
    if (shows.eclipse && !(o.tone && o.shows?.eclipse && !told)) { needs.time = 'dusk'; if (o.clouds > 0.4) needs.clouds = 0.25; const put = this.worlds.filter(w => /moon|sun|corona|eclipse|disc|disk|halo/i.test(w.shell.name) || w.made.kind === 'moon' || w.made.kind === 'sun'), gone = (x: unknown): boolean => put.some(w => w.shell === x); for (const w of put) { this.worlds.splice(this.worlds.indexOf(w), 1); w.shell.removeFromParent(); this.ids.delete(w.shell.name); } this.photoOf = this.photoOf.filter(x => !gone(x)); for (const q of this.shots) if (q.subject?.some(gone)) { const rest = q.subject.filter(x => !gone(x)), land = this.arm.scene.getObjectByName('land'); q.subject = rest.length ? rest : land ? [land] : this.described().filter(x => !gone(x)); } delete shows.moon; }
    if (Object.keys(needs).length) { const next = makeOutdoor(this.arm, { ...this.outdoorSaid, sky: shows.eclipse ? 'eclipse' : undefined, moon: undefined, ...needs }, fail); if (o.wide) next.wide = o.wide; this.outdoor = next; } if (told || Object.keys(needs).length) showInSky(this.arm, this.outdoor!, shows);
    // Room for it: a wider view, with what the picture is of low in it.
    const q = this.shots[0], P = q?.photo, room = q && !q.solved && !P?.crop ? (shows.rainbow ? 28 : shows.aurora || shows.milky || shows.eclipse ? 30 : shows.bolts || shows.meteors ? 35 : shows.moon && !shows.moon.behind ? 50 : 0) : 0; let wider = ''; if (room && P) { if (q.lens > room) q.lens = room; const most = room === 50 ? 0.62 : 0.44; if (q.fill > most) q.fill = most; P.lead = [P.lead?.[0] ?? 0, Math.min(P.lead?.[1] ?? 0, room === 50 ? -0.2 : -0.42)]; wider = ', and the picture has room for it above what it is of'; }
    const names = [shows.aurora && 'northern lights', shows.milky && 'the Milky Way', shows.rainbow && 'a rainbow', shows.eclipse && 'an eclipse of the sun', shows.bolts && 'lightning', shows.meteors && 'shooting stars', shows.moon && 'the moon'].filter(Boolean).join(' and '); if (told || Object.keys(needs).length) mended(`look.outdoor: ${told ? `the picture tells of ${names}; it is seen in the sky` : `${names} in the sky`}${needs.time || needs.weather || needs.sun ? `, and the light is of that hour and weather (${[needs.time, needs.weather, needs.sun && 'the sun behind the viewer'].filter(Boolean).join(', ')})` : ''}${wider}${told ? " (sky: 'aurora' | 'milky way' | 'rainbow' | 'eclipse' | 'lightning' | 'shooting stars', moon: 'full' say it in the call)" : ''}`);
  }
  /** How the picture looks out: degrees to the right of -z and up, and half of what it takes in. */
  private looksOut(): { turn: number; up: number; half: [number, number]; at: THREE.Vector3; camera: THREE.PerspectiveCamera } | null {
    const c = this.arm.cameras.values().next().value?.camera as THREE.PerspectiveCamera | undefined; if (!c?.isPerspectiveCamera) return null; c.updateMatrixWorld(true); const f = c.getWorldDirection(new THREE.Vector3()), tan = Math.tan(THREE.MathUtils.degToRad(c.fov) / 2), round = (v: number): number => +v.toFixed(1);
    return { turn: round(THREE.MathUtils.radToDeg(Math.atan2(f.x, -f.z))), up: round(THREE.MathUtils.radToDeg(Math.asin(Math.max(-1, Math.min(1, f.y))))), half: [round(THREE.MathUtils.radToDeg(Math.atan(tan * this.arm.shape))), round(c.fov / 2)], at: c.getWorldPosition(new THREE.Vector3()), camera: c };
  }
  // ---------- worlds: planets, moons and suns ----------
  private readonly worlds: { shell: THREE.Group; spec: PlanetSpec; made: Planet; sky: boolean; radius: number }[] = [];
  /** A planet, a moon or a sun. By itself, or as what the picture is of, it is a thing as wide as size says; behind anything else it is as far off as the sky. */
  planet = (id: string, spec: PlanetSpec & { at?: number[] } = {}): THREE.Group => {
    const g: PlanetSpec & { at?: number[] } = spec && typeof spec === 'object' ? { ...spec } : typeof spec === 'string' ? { kind: spec } : {}, name = normalId(id); if (typeof g.kind !== 'string' || !worldWord(g.kind)) { if (typeof g.kind === 'string') mended(`planet "${name}" kind: there is no "${String(g.kind).slice(0, 30)}"; ${worldWord(id) ? `"${id}" is` : 'a dry world of rock is'} made (kinds: earth rock moon gas ice lava sun)`); g.kind = worldWord(id) ? id : 'rock'; }
    const size = typeof g.size === 'number' && g.size > 0 ? Math.min(1e5, g.size) : typeof g.across === 'number' ? 4 : 2, radius = size / 2, at = asPoint(g.at), made = makeWorld(`planet "${name}"`, g, radius, this.arm.seed + 7 * this.worlds.length), shell = made.group; shell.name = this.takeId(name); made.ball.name = `${name}-ball`; shell.position.set(at?.[0] ?? 0, at?.[1] ?? radius, at?.[2] ?? 0); this.arm.scene.add(shell); WHOLE.add(shell); shell.userData.armatureDescribed = 'subject'; shell.userData.armatureStays = true; this.arm.allow.floating(shell, 'a world hangs in space');
    this.worlds.push({ shell, spec: { ...g, ...(at ? { at } : {}) } as PlanetSpec, made, sky: g.across !== undefined || g.right !== undefined || g.up !== undefined, radius }); return shell;
  };
  /** A ball that is called the Earth, a moon or a gas giant is that world, with the rings that were laid about it. */
  private asWorld(id: unknown, spec: unknown): THREE.Group | null {
    const g = spec && typeof spec === 'object' ? spec as { parts?: unknown; real?: unknown; at?: number[]; kind?: unknown; color?: unknown } : null, words = `${String(id).replace(/[-_]+/g, ' ')} ${typeof g?.kind === 'string' ? g.kind : ''}`.toLowerCase(); if (!g || !Array.isArray(g.parts) || !g.parts.length) return null; const parts = g.parts.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
    // "Rings" by themselves belong to the world that was made before them.
    if (/^(?:the |planet |planetary |saturn'?s? )*(?:rings?|ring system)$/.test(words.trim()) && this.worlds.length) { const w = this.worlds.at(-1)!; if (w.spec.rings) return w.shell; const color = [...parts.map(x => x.color), g.color].find((c): c is string => typeof c === 'string'), own = w.shell.name; w.shell.removeFromParent(); this.ids.delete(own); this.worlds.pop(); const next = this.planet(own, { ...w.spec, rings: color ?? true } as PlanetSpec); this.standsFor.set(w.shell, next); mended(`thing "${id}": it is the rings of ${own} (planet('${own}', { rings: true }))`); return next; }
    if (!/\b(?:earth|planet|moon|mars|venus|mercury|jupiter|saturn|neptune|uranus|pluto|sun|gas giant|asteroid|exoplanet|world)\b/.test(words) || /globe|lamp|model|toy|mobile|ball\b|stand|flower|ornament|clock|dial|sign|door|hat/.test(words) || !parts.every(x => /^(ball|sphere|orb|globe|ring|torus|disc|disk|band|vessel|turned|tube)$/.test(String(x.part)))) return null; const ball = parts.find(x => /^(ball|sphere|orb|globe)$/.test(String(x.part))); if (!ball) return null;
    const color = [ball.color, ball.lit, g.color, ball.material].find((c): c is string => typeof c === 'string' && /^#|^rgb/.test(c)), ring = parts.find(x => /^(ring|torus|disc|disk|band|tube)$/.test(String(x.part)) || /ring/.test(String(x.id))), wide = [ball.width, ball.size, Array.isArray(g.real) ? g.real[0] : g.real].flat().find((v): v is number => typeof v === 'number' && v > 0), named = worldWord(words)!, plain = named.kind === 'rock' && !/mars|rock/.test(words), a = asPoint(g.at), b = asPoint(ball.at), at = a || b ? [0, 1, 2].map(k => (a?.[k] ?? 0) + (b?.[k] ?? 0)) : undefined, big = parts.length > 1 || !!ring;
    const made = this.planet(String(id), { kind: plain && ring ? 'gas' : words, ...(color && named.kind !== 'earth' ? { color } : {}), ...(ring ? { rings: [ring.color, ring.stroke, ring.lit].find((c): c is string => typeof c === 'string') ?? true } : {}), ...(wide ? { size: wide } : {}), ...(at ? { at } : {}) }); void big; mended(`thing "${id}": a ball that is a world is made as one (planet('${id}', { kind, color, rings, across }))`); return made;
  }
  /** What the request names beside what the picture is of, and where it is: "a living room with a crackling fire" shows the fire, whatever stands in the room. */
  private toBeSeen(): void {
    const shot = this.shots[0], ph = shot?.photo as { seen?: THREE.Vector3[] } | undefined, said = this.said[0]; if (!ph || !said || shot.solved || ph.seen) return; const mine = new Set(this.photoOf.map(o => this.standsFor.get(o) ?? o)), ALIKE: [RegExp, RegExp][] = [[/^(?:fires?|fireplace|hearth|flames?|embers)$/, /^(?:fire|hearth|fireplace|stove)$/], [/^(?:windows?|windowsill|sill)$/, /^(?:window|sill)$/], [/^doors?$/, /^door$/], [/^doorway$/, /^door$/], [/^(?:stairs?|staircase|steps)$/, /^(?:stairs|steps)$/], [/^balcony$/, /^balcony$/], [/^chimneys?$/, /^chimney$/], [/^sign$/, /^sign$/], [/^mantel(?:piece)?$/, /^mantel$/], [/^stage$/, /^stage$/], [/^altar$/, /^altar$/], [/^stove$/, /^(?:stove|cooker)$/]], out: THREE.Vector3[] = [];
    for (const w of said.toLowerCase().match(/[a-z]{4,}/g) ?? []) {
      const like = ALIKE.find(([r]) => r.test(w)); for (const o of this.arm.scene.children) { if (!WHOLE.has(o) || LIVES.has(o)) continue; const P = (o as { places?: Record<string, number[]> }).places; if (like && P) for (const [k, p] of Object.entries(P)) if (like[1].test(k) && Array.isArray(p) && p.length === 3) out.push(new THREE.Vector3(p[0], p[1] + (/hearth|fire/.test(k) ? 0.3 : 0), p[2])); }
      if (!like) { const x = this.whose(w); if (x && !x.at && !mine.has(x.o) && !COUNTRY.has(x.o) && !x.o.userData.armatureAir && ![...mine].some(q => this.along(q).has(x.o))) { x.o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(x.o), s = b.getSize(new THREE.Vector3()); if (!b.isEmpty() && Math.max(s.x, s.y, s.z) < 12) out.push(b.getCenter(new THREE.Vector3())); } }
    }
    const apart: THREE.Vector3[] = []; for (const p of out) if (!apart.some(q => q.distanceTo(p) < 0.05)) apart.push(p); if (apart.length) ph.seen = apart.slice(0, 5);
  }
  /** Whether the picture is of worlds alone, out in space: then they are things as large as they were said to be. */
  private worldsAlone(): boolean { return !this.natureInstance?.landed && (!this.photoOf.length || (this.worlds.some(w => w.shell === this.photoOf[0]) && this.photoOf.every(q => this.worlds.some(w => w.shell === q)))); }
  /** Those that will hang in the sky are out of the way until it is known where: they throw no shadow on the land, and the picture is framed by the others. */
  private worldsAway(): void {
    if (!this.worlds.length) return; const alone = this.worldsAlone(), sky = this.worlds.filter(w => w.sky || !alone); if (!sky.length) return; for (const w of sky) w.shell.visible = false; const gone = (o: unknown): boolean => sky.some(w => w.shell === o);
    this.photoOf = this.photoOf.filter(o => !gone(o)); for (const s of this.shots) if (s.subject?.some(gone)) { const rest = s.subject.filter(o => !gone(o)), land = this.arm.scene.getObjectByName('land'), told = this.described().filter(o => !gone(o)); s.subject = rest.length ? rest : told.length ? told : land ? [land] : s.subject; }
  }
  /** Worlds behind what the picture is of hang where it sees them, as far off as the sky: large under who floats above one, else to one side and high. */
  private worldsFit(): void {
    if (!this.worlds.length) return; const v = this.looksOut(), o = this.outdoor, sun = o?.sun ?? this.arm.scene.children.find((q): q is THREE.DirectionalLight => (q as THREE.DirectionalLight).isDirectionalLight && (q as THREE.DirectionalLight).intensity > 0), to = sun ? sun.position.clone().sub(sun.target.position).normalize() : new THREE.Vector3(-0.5, 0.5, 0.7).normalize(), power = Math.max(0.3, (sun?.intensity ?? 3) / Math.PI) * 1.1, text = this.said.join(' . ').toLowerCase(), under = /\b(?:above|over|orbit\w*|circling|around|round)\s+(?:the\s+|a\s+|an\s+)?(?:[a-z-]+\s+){0,2}(?:earth|planet|moon|mars|world|gas giant|jupiter|saturn|neptune|venus)\b/.test(text), behind = /\b(?:past|before|against|in front of|across|silhouetted against|framed by|crossing)\s+(?:the\s+|an?\s+)?(?:[a-z-]+\s+){0,2}(?:moon|sun|planet|earth|mars|saturn|jupiter)\b/.test(text), first = this.photoOf[0], alone = this.worldsAlone() && !this.worlds.some(w => !w.shell.visible); let k = 0, low: THREE.Vector3 | null = null;
    if (v) for (const w of this.worlds) {
      if (alone && !w.sky) continue; w.shell.visible = true; const [hx, hy] = v.half, g = w.spec as PlanetSpec & { at?: number[] }, big = under && !k && g.across === undefined, dead = (() => { if (!behind || !first || this.worlds.some(q => q.shell === first)) return [0, 0.12] as [number, number]; const c = new THREE.Box3().setFromObject(first).getCenter(new THREE.Vector3()).sub(v.at), r = ((THREE.MathUtils.radToDeg(Math.atan2(c.x, -c.z)) - v.turn + 540) % 360) - 180, u = THREE.MathUtils.radToDeg(Math.asin(c.y / Math.max(1e-6, c.length()))); return [r / hx, (u - v.up) / hy + 0.12] as [number, number]; })() /* right behind who is before it */, spots: [number, number][] = [behind ? dead : [0.42, 0.3], [-0.55, 0.55], [0.12, 0.72], [-0.2, 0.42]], q = spots[k % 4]; k++;
      // Where the program put it is kept, if the picture sees it there.
      const p = asPoint(g.at), d = p ? new THREE.Vector3(...(p as [number, number, number])).sub(v.at) : null, far = d?.length() ?? 0, r0 = d ? ((THREE.MathUtils.radToDeg(Math.atan2(d.x, -d.z)) - v.turn + 540) % 360) - 180 : null, u0 = d ? THREE.MathUtils.radToDeg(Math.asin(d.y / Math.max(1e-6, far))) : null, saw = d && far > w.radius ? 2 * THREE.MathUtils.radToDeg(Math.asin(w.radius / far)) : 0, seen = r0 !== null && Math.abs(r0) < 0.85 * hx && Math.abs(u0! - v.up) < 0.85 * hy;
      const across = Math.max(0.3, Math.min(150, g.across ?? (big ? 118 : Math.min(1.7 * hy, Math.max(behind && k === 1 ? 0 : saw, k === 1 ? (behind ? 1.25 : 1.15) * hy : 0.22 * hy))))), right = g.right ?? (big ? 0.2 * hx : seen && !(behind && k === 1) ? r0! : q[0] * hx), up = g.up ?? (big ? v.up - 0.18 * hy - across / 2 : seen && !(behind && k === 1) ? u0! : this.natureInstance?.landed && !(behind && k === 1) ? Math.max(v.up + q[1] * hy, 0.3 * across) : v.up + q[1] * hy);
      const D = 5200, a = THREE.MathUtils.degToRad(180 - right - v.turn), e = THREE.MathUtils.degToRad(up), way = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); w.shell.position.copy(v.at).addScaledVector(way, D); w.shell.scale.setScalar((D * Math.sin(THREE.MathUtils.degToRad(across / 2))) / w.radius); if (v.camera.far < 2.4 * D) { v.camera.far = 2.4 * D; v.camera.updateProjectionMatrix(); }
      w.shell.traverse(m => { if ((m as THREE.Mesh).isMesh) { this.arm.backdrop(m); m.castShadow = m.receiveShadow = false; m.frustumCulled = false; } });
      // Over a land the most of its face is lit, from the side its sun is on: with the sun behind it there would be a black disc.
      if (o && o.time !== 'space') { const back = way.clone().negate(), l = to.clone(), side = new THREE.Vector3().crossVectors(back, new THREE.Vector3(0, 1, 0)).normalize(), left = l.dot(side) < 0 ? -1 : 1; if (l.dot(back) < 0.55) l.copy(back).multiplyScalar(0.72).addScaledVector(side, 0.6 * left).add(new THREE.Vector3(0, 0.34, 0)).normalize(); w.made.inSky(l); } delete w.shell.userData.armatureDescribed; if (big || across > 40) low = way;
    }
    for (const w of this.worlds) { const c = w.shell.getWorldPosition(new THREE.Vector3()), far = v ? c.distanceTo(v.at) : 0, R = w.radius * w.shell.scale.x; w.made.sun(to, power, far > R ? (THREE.MathUtils.degToRad(0.42) * Math.sqrt(far * far - R * R)) / R : undefined); }
    // What the sun does not reach would be black: a little light comes from where the picture is taken, as it does off the ship and the photographer.
    if (o?.time === 'space' && v && !this.arm.scene.getObjectByName('look-fill')) { const l = new THREE.DirectionalLight(0xdfe8ff, 0.16 * o.sun.intensity); l.name = 'look-fill'; l.userData.armatureOutdoor = true; l.target.userData.armatureOutdoor = true; l.position.copy(v.at).add(new THREE.Vector3(0, 0.35 * v.at.length() + 1, 0)); const q = new THREE.Box3(); for (const x of this.photoOf) q.expandByObject(x); if (!q.isEmpty()) l.target.position.copy(q.getCenter(new THREE.Vector3())); this.arm.scene.add(l, l.target); }
    // A world that fills half the sky lights what is before it.
    if (low && o?.time === 'space' && !this.arm.scene.getObjectByName('look-worldlight')) { const w = this.worlds.find(q => q.made)!, l = new THREE.DirectionalLight(new THREE.Color(w.made.kind === 'earth' ? '#8fb7ff' : '#ffe2c0'), 0.22 * o.sun.intensity); l.name = 'look-worldlight'; l.userData.armatureOutdoor = true; l.position.copy(low).multiplyScalar(40); this.arm.scene.add(l, l.target); l.target.userData.armatureOutdoor = true; }
  }
  /** What is to be seen in the sky is put where the camera sees it, once that is known. */
  private skyFits(): void {
    this.worldsFit(); const o = this.outdoor, out = this.looksOut(); if (!o?.shows || o.sea || !out) return;
    const view = { turn: out.turn, up: out.up, half: out.half }; if (JSON.stringify(o.shows.view) === JSON.stringify(view)) return; const level = this.arm.scene.backgroundIntensity; showInSky(this.arm, o, { ...o.shows, view }); this.arm.scene.backgroundIntensity = level;
  }
  /** Out in space, where the picture tells of it and the program has only a dark sky: "floating above the Earth", "orbiting a gas giant". */
  private spaceSaid(): void {
    if (!this.arm.hands || !this.said.length || this.natureInstance?.landed || this.placed || this.outdoor?.sea || (this.outdoor && this.outdoor.time !== 'night' && this.outdoor.time !== 'space') || this.lit?.preset) return; const text = this.said.join(' . ').toLowerCase(), about = /\b(?:above|over|orbit\w*|circling|around|round|past)\s+(?:the\s+|a\s+|an\s+)?((?:[a-z-]+\s+){0,2}(?:earth|planet|moon|mars|gas giant|jupiter|saturn|neptune|venus))\b/.exec(text), space = /\b(?:outer space|in space|through space|deep space|space ?walk\w*|weightless\w*|zero.gravity|space station|orbiting|in orbit|galaxy|among the stars|astronaut (?:is )?floating)\b/.exec(text) ?? (about && /earth|gas giant|jupiter|saturn|neptune|venus/.test(about[1]) && !/around|round|past/.test(about[0]) ? about : null);
    if (!space || /\b(?:launch|lift(?:s|ing)? off|landing pad|runway|on the (?:moon|surface)|horizon|desert|field|city|garden|bedroom|kitchen)\b/.test(text)) return; const world = about && !this.worlds.length ? about[1] : null; if (this.outdoor?.time === 'space' && !world) return; if (this.lit) { removeStudio(this.arm, this.lit); this.lit = null; } if (this.outdoor?.time === 'space') { this.planet('planet', { kind: world! }); this.worlds.at(-1)!.sky = true; } else this.look.space({ ...(world ? { planet: world } : {}) });
    mended(`the picture tells of "${space[0].trim().slice(0, 40)}": it is out in space${world ? `, with ${world} under it` : ''} (look.space({ planet: 'earth' }) says so)`);
  }
  settleDown(): void { if (this.waits.length) { this.wake(); this.wake(true); } this.roomSaid(); this.spaceSaid(); this.lightIfNone(); this.skySaid(); if (this.describes()) this.comeAboard(); if (this.fallsToo && this.natureInstance?.falls(this.fallsToo)) this.fallsToo = null; this.openWater(); this.giveWater(); this.carryOn(); if (this.natureInstance?.landed) { this.placed?.hills(q => { this.natureInstance!.hill(q); }); this.placed?.bridges(b => { this.natureInstance!.cross(b); }); } this.toGround(); this.bedIn(); if (!this.shots.some(q => !q.solved)) this.placed?.beyond(); for (const p of this.putDown.splice(0)) if (p.group.parent) p.again(); if (this.describes()) { this.gathered(); this.comeIn(); this.makeSo(); this.airFrom(); this.setAlight(); this.caught(); this.hangUp(); if (this.arm.goes) this.livesGo(); this.worldsAway(); this.toBeSeen(); if (this.outdoor?.time === 'space') for (const o of this.arm.scene.children) if (!(o as THREE.Light).isLight) this.arm.allow.floating(o, 'out in space nothing falls'); for (const aim of this.aims.values()) aim(); } }
  /** Out of doors everything stands on what is under it: a piece that was given a height with nothing there to bear it (a model gives how high a seat is where its feet are asked for) comes down with what is on
   * it, before anybody takes their place; a rock in the place of a bench or a vehicle goes aside; puddles in a street are the street's own. */
  private toGround(): void {
    const n = this.natureInstance, box = new THREE.Box3(), by = new THREE.Vector3(), lives = (m: THREE.Object3D): boolean => { for (let p: THREE.Object3D | null = m; p; p = p.parent) if (LIVES.has(p)) return true; return false; };
    for (const g of this.placed?.aloft() ?? []) {
      box.setFromObject(g); if (box.isEmpty()) continue; const y = box.min.y, tall = box.max.y - y, w = box.max.x - box.min.x, d = box.max.z - box.min.z, under = this.underneath(undefined, y, tall, g, lives), hs = [[0.5, 0.5], [0.08, 0.08], [0.92, 0.08], [0.08, 0.92], [0.92, 0.92]].map(([a, b]) => under(box.min.x + a * w, box.min.z + b * d)).filter(v => v !== null), to = hs.length ? Math.max(...hs) : 0; if (y - to < 0.02 || n?.onRock(box, y)) continue;
      by.set(0, to - y, 0); for (const q of this.along(g)) { shift(q, by); for (const p of Object.values((q as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(p) && p.length === 3) p[1] += by.y; q.updateMatrixWorld(true); }
      mended(`${g.name}: at is where its feet stand, and nothing is under it at ${brief(y)} m; it stands on the ground`);
    }
    if (n?.landed) { n.aside(); if ((this.built || n.paved(0, 0)) && n.dry()) { this.soaked = Math.max(this.soaked, 0.65); mended('land: puddles where a street or a yard is laid are its own: it is wet (street(id, { wet: true })), and no water of the land lies over it'); } }
  }
  /** What was put a step behind the wall of the room that everything else is in, or half into it (its middle on the wall's own line), stands in the room, with its back to
   * that wall, and what stands on it comes along. */
  private comeIn(): void {
    const room = this.within(); if (!room) return; const R = room.getSize(new THREE.Vector3()), box = new THREE.Box3(), came = new Set<THREE.Object3D>();
    // What bears others goes before them.
    for (const { o, list } of this.arm.scene.children.filter(o => WHOLE.has(o)).map(o => ({ o, list: this.along(o) })).sort((a, b) => b.list.size - a.list.size)) {
      if (came.has(o) || !WHOLE.has(o) || KIN.has(o) && KIN.get(o) !== o || !o.userData.armatureDescribed || o.userData.armatureLodOf || o.userData.armatureHeldBy) continue; let grown = false, shell = false; o.traverse(m => { grown ||= GROWN.has(m) || COUNTRY.has(m); shell ||= !!m.userData.armatureShell; }); if (grown || shell) continue; box.setFromObject(o); if (box.isEmpty()) continue;
      const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), by = new THREE.Vector3(); if (s.x > R.x || s.z > R.z || c.y > room.max.y || this.placed?.nook(c)) continue; for (const k of ['x', 'z'] as const) { const low = room.min[k] - box.min[k], high = box.max[k] - room.max[k]; if (low > 0.03 && low < 2.2 + s[k]) by[k] = low + 0.004; else if (high > 0.03 && high < 2.2 + s[k] && k === 'x') by[k] = -high - 0.004; }
      if (by.lengthSq() < 1e-8) continue; for (const q of list) if (!came.has(q)) { came.add(q); shift(q, by); for (const p of Object.values((q as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(p) && p.length === 3) { p[0] += by.x; p[1] += by.y; p[2] += by.z; } q.updateMatrixWorld(true); }
      mended(`${o.name}: it stood ${brief(by.length())} m ${c.x < room.min.x || c.x > room.max.x || c.z < room.min.z ? 'behind' : 'into'} the wall of the room; it is moved in, against that wall${list.size > 1 ? ', with what is on it' : ''}`);
    }
  }
  /** What was put at the middle of something with walls of bars or netting is in it: it stands on the floor there, or on the perch, and a feather or a leaf between two bars is no collision. */
  private caught(): void {
    const A = new THREE.Box3(); for (const o of this.arm.scene.children) for (const w of (o.userData.armatureSheer as { id: string; r: number; way?: [number, number]; half?: number }[] | undefined) ?? []) {
      const p = (o as { places?: Record<string, number[]> }).places ?? {}, floor = p[`${w.id}-inside`], top = p[`${w.id}-top`]; if (!floor || !top) continue; const high = top[1] - floor[1];
      for (const q of this.arm.scene.children) {
        if (q === o || !WHOLE.has(q) || !q.userData.armatureDescribed || GROWN.has(q) || COUNTRY.has(q) || LAID.has(q) || q.userData.armatureHeldBy) continue; A.setFromObject(q); if (A.isEmpty()) continue; const s = A.getSize(new THREE.Vector3()), c = A.getCenter(new THREE.Vector3());
        const dx = c.x - floor[0], dz = c.z - floor[2]; if ((w.way ? Math.abs(dx * w.way[1] - dz * w.way[0]) > 0.6 * w.r || Math.abs(dx * w.way[0] + dz * w.way[1]) > (w.half ?? w.r) + 0.5 * Math.min(s.x, s.z) : Math.hypot(dx, dz) > 0.6 * w.r) || Math.min(s.x, s.z) > 1.9 * w.r || s.y > 1.35 * high || c.y < floor[1] - 0.1 * high || A.min.y > top[1] - 0.15 * high) continue; const by = floor[1] - A.min.y;
        // In a wheel one runs along it, and not across.
        if (w.way) { const e = q.matrixWorld.elements, f0 = q.userData.armatureFacing as number | undefined, h = typeof f0 === 'number' ? THREE.MathUtils.degToRad(f0) : Math.atan2(e[8], e[10]), a = Math.atan2(-w.way[1], w.way[0]), turn = [a, a + Math.PI].map(k => Math.atan2(Math.sin(k - h), Math.cos(k - h))).sort((x, y) => Math.abs(x) - Math.abs(y))[0]; if (Math.abs(turn) > 0.14 && Math.max(s.x, s.z) > 0.8 * w.r) { const T = new THREE.Matrix4().makeTranslation(floor[0], 0, floor[2]).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeTranslation(-c.x, 0, -c.z)); const all = this.along(q); for (const x of all.has(o) ? this.arm.scene.children.filter(x => x === q || x.userData.armatureHeldBy === q) : all) { x.applyMatrix4(T); for (const l of Object.values((x as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(l) && l.length === 3) { const p1 = new THREE.Vector3(l[0], l[1], l[2]).applyMatrix4(T); l[0] = p1.x; l[2] = p1.z; } x.updateMatrixWorld(true); } if (typeof f0 === 'number') q.userData.armatureFacing = THREE.MathUtils.radToDeg(h + turn); mended(`${q.name}: it stands along "${w.id}", as one runs in a wheel, and not across it`); } }
        if (by > 0.0005 && by < 0.5 * high && !this.along(q).has(o)) for (const x of this.along(q)) { shift(x, new THREE.Vector3(0, by, 0)); for (const l of Object.values((x as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(l) && l.length === 3) l[1] += by; x.updateMatrixWorld(true); }
        this.arm.allow.overlap(o as THREE.Group, q as THREE.Group, `it is in ${w.id}`); if (s.y > 1.02 * high) mended(`${q.name}: it is ${brief(s.y)} m high, and there is room for ${brief(high)} in "${w.id}" of ${o.name}`);
      }
    }
  }
  /** What the sentences say of what was made, a lid that stands open, a lamp that is lit, a vase that smashes, is so: it is made again with what its description leaves out. What somebody or something is on already stays as it is. */
  private madeAsTold(): void {
    if (!this.said.length) return; const MADE = /^(thing|vehicle|boat|aircraft)$/, l = this.arm.scene.children.filter(o => { const had = this.askedAs.get(o); return !!had && MADE.test(had.call) && WHOLE.has(o); }), names = l.map((o, i) => { const s = this.askedAs.get(o)!, P = s.spec.parts, ids = (Array.isArray(P) ? P as Record<string, unknown>[] : []).filter(p => p && typeof p === 'object').map(p => String(p.id ?? p.part ?? '')); return { key: String(i), name: s.id, parts: ids }; }); if (!l.length) return;
    const change = new Map<THREE.Object3D, { is: Record<string, unknown>; said: string[] }>(); for (const { key, text, said } of toldOf(this.said, names)) { const o = l[Number(key)], had = this.askedAs.get(o)!; if (o.userData.armatureHeldBy || this.heard.has(`${had.id}: made`)) continue; const c = change.get(o) ?? { is: {}, said: [] }, last = had.id.toLowerCase().split(/[-_ ]+/).filter(w => !/^\d+$/.test(w)).pop() ?? '', low = said.toLowerCase(), at = low.lastIndexOf(last) >= 0 ? low.indexOf(last) + last.length : -1; let is: Record<string, unknown> | null = null; try { is = asSaid(had.call as 'thing', text, { ...had.spec, ...c.is }, at < 0 ? '' : low.slice(at), had.id); } catch { continue; } if (!is || !Object.keys(is).length) continue; Object.assign(c.is, is); c.said.push(text); change.set(o, c); }
    for (const [o, c] of change) { const had = this.askedAs.get(o)!; this.heard.add(`${had.id}: made`); if (!o.parent || this.arm.scene.children.some(q => q !== o && (q.userData.armatureHeldBy === o || ((q.userData.armatureOn as THREE.Object3D[] | undefined) ?? []).includes(o)))) continue; try { this.anew(o, had.id, { ...had.spec, ...c.is }); mended(`${had.call} "${had.id}": the picture is to show it so: "${c.said.join('; ').slice(0, 90)}"; it is made so (${Object.keys(c.is).join(', ')})`); } catch { /* it stays as it was */ } }
  }
  /** What something is to lie in has a way in: a box that was made shut loses its top, and its lid stands open. */
  private openedFor(o: THREE.Object3D, of: THREE.Object3D, said: string): THREE.Object3D {
    const had = this.askedAs.get(of); if (!had || had.call !== 'thing' || !of.parent || of.userData.armatureOpened || of.userData.armatureHeldBy || [...this.along(of)].some(q => q !== of && q !== o)) return of; const spec = letIn(had.spec); if (!spec) return of; const next = this.anew(of, had.id, spec); next.userData.armatureOpened = true; mended(`thing "${had.id}": ${o.name} is to be in it ("${said.slice(0, 60)}"), and it was shut; it stands open (open: true of a case, open: 'wide' of a lid)`); return next;
  }
  /** Things that were given no place at all stand where every thing is made, one in the other: they are set side by side. */
  private sideBySide(): void {
    const A = new THREE.Box3(), B = new THREE.Box3(), l = this.arm.scene.children.filter(o => { const had = this.askedAs.get(o); return had?.call === 'thing' && had.spec.at === undefined && had.spec.on === undefined && had.spec.in === undefined && WHOLE.has(o) && !o.userData.armatureHeldBy && !o.userData.armaturePlain /* a cord round a parcel, a rope from a hand */ && !o.userData.armatureWay && !o.userData.armatureInside && !this.toBeSo.some(m => /^(on|in|under|over|holds|hangs|against)$/.test(m.how) && [m.a, m.b].some(w => this.named(w).some(x => x.o === o)) && l0(m)); }), done = new Set<THREE.Object3D>(); function l0(m: { a: string; b: string }): boolean { return !!m.a && !!m.b; }
    let x1 = -Infinity, x0 = Infinity; for (const a of l) for (const b of l) { if (a === b || done.has(a) || done.has(b)) continue; A.setFromObject(a); B.setFromObject(b); if (A.isEmpty() || B.isEmpty()) continue; const s = A.getSize(new THREE.Vector3()), S = B.getSize(new THREE.Vector3()), C = A.clone().intersect(B); if (C.isEmpty()) continue; const c = C.getSize(new THREE.Vector3()), small = s.x * s.y * s.z < S.x * S.y * S.z ? s : S; if (c.x * c.y * c.z < 0.3 * small.x * small.y * small.z || Math.min(s.y, S.y) < 0.06 * Math.max(small.x, small.z)) continue;
      const mover = small === s ? a : b, stays = mover === a ? b : a, M = mover === a ? A : B, K = mover === a ? B : A, w = M.max.x - M.min.x; x0 = Math.min(x0, K.min.x); x1 = Math.max(x1, K.max.x); const left = -x0 < x1 + 1e-6 || Math.abs(x0 + x1) < 1e-6, gap = 0.12 * Math.min(w, K.max.x - K.min.x), to = left ? x0 - gap - M.max.x : x1 + gap - M.min.x, by = new THREE.Vector3(to, 0, K.max.z - M.max.z); if (left) x0 -= gap + w; else x1 += gap + w; for (const q of this.along(mover)) if (q !== stays) this.carryBy(q, by); done.add(mover); mended(`${mover.name}: it was given no place and stood in ${stays.name}, which had none either; it is set beside it (at: [x, 0, z] says where)`); }
  }
  /** Forks, a hook, tongs or two sticks have what a sentence says they lift (things/takes.ts). */
  private takingUp(): void {
    const k: Lends = { said: this.said, wholes: () => this.arm.scene.children.filter(o => WHOLE.has(o) && !COUNTRY.has(o) && !HORIZON.has(o)), asked: o => this.askedAs.get(o), named: k => this.named(k), loose: o => this.askedAs.get(o)?.call === 'thing' && !LIVES.has(o) && !GROWN.has(o) && !o.userData.armatureHeldBy && !o.userData.armatureWay && !o.userData.armatureHung, held: o => !!o.userData.armatureHeldBy || !!o.userData.armatureHung,
      move: (o, by) => { for (const q of this.along(o)) this.carryBy(q, by); }, turn: (o, q, about) => { const p = new THREE.Vector3(); for (const x of this.along(o)) { x.position.sub(about).applyQuaternion(q).add(about); x.quaternion.premultiply(q); x.updateMatrixWorld(true); for (const l of Object.values((x as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(l) && l.length === 3) { p.set(l[0], l[1], l[2]).sub(about).applyQuaternion(q).add(about); l[0] = p.x; l[1] = p.y; l[2] = p.z; } } },
      again: (o, spec) => this.anew(o, this.askedAs.get(o)!.id, spec), make: (id, spec) => { const o = this.thing(this.takeId(normalId(id)), spec as unknown as ThingSpec); o.userData.armatureHung = o.userData.armatureStays = true; return o; }, joined: (a, b, why) => { a.userData.armatureHung = a.userData.armatureStays = true; this.arm.allow.overlap(a, b, why); this.arm.allow.floating(a, why); /* what was said of the two is so now */ this.toBeSo = this.toBeSo.filter(m => { const A = this.named(m.a).map(x => x.o), B = this.named(m.b).map(x => x.o); return !((A.includes(a) && B.includes(b)) || (A.includes(b) && B.includes(a))); }); } }; takesUp(k); settled(k);
  }
  /** A tap, a hose or a spout that is to run into something is over it, a hand higher than its mouth, and comes out of a pipe that stands on the ground where nothing else holds it. */
  private runsInto(): void {
    const TAP = /(^|-)(tap|faucet|spigot|standpipe|shower|water-?spout|downpipe)(-|$)/, P = (o: THREE.Object3D): Record<string, number[]> => (o as { places?: Record<string, number[]> }).places ?? {}; for (const o of [...this.arm.scene.children]) { const had = this.askedAs.get(o); if (!had || had.call !== 'thing' || !TAP.test(o.name) || /-pipe(-\d+)?$/.test(o.name) || o.userData.armatureHeldBy || had.spec.on !== undefined || !P(o)['spout-tip']) continue; const text = this.said.filter(s => TAP.test(s.toLowerCase().replace(/[^a-z]+/g, '-'))).join(' . ').toLowerCase(), into = this.arm.scene.children.find(q => q !== o && P(q).mouth && this.askedAs.get(q)?.call === 'thing' && q.name.split('-').some(w => w.length > 2 && text.includes(w))), box = new THREE.Box3().setFromObject(o); if (box.isEmpty()) continue; const tip = P(o)['spout-tip'], by = new THREE.Vector3();
      if (into) { const m = P(into).mouth, h = new THREE.Box3().setFromObject(into).getSize(new THREE.Vector3()), up = Math.min(Math.max(tip[1] - m[1], 0.3 * h.y), 0.55 * h.y) /* no higher than one sees with it */; by.set(m[0] - tip[0], m[1] + up - tip[1], m[2] - tip[2]); if (by.length() > 0.02) { for (const q of this.along(o)) this.carryBy(q, by); mended(`${o.name}: it is to run into ${into.name}, and ended ${brief(by.length())} m from over its mouth; it is over it`); } box.translate(by); }
      if (box.min.y < 0.15 || o.userData.armatureHung) continue; const Y = new THREE.Vector3(0, 1, 0), t0 = new THREE.Vector3(...(P(o)['spout-tip'] as [number, number, number])); let c = box.getCenter(new THREE.Vector3()), away = new THREE.Vector3(c.x - t0.x, 0, c.z - t0.z); if (away.length() < 1e-4) away.set(0, 0, -1); away.normalize();
      // Its pipe comes from behind, and not between it and who looks.
      if (away.z > 0.3) { const a = Math.PI - 2 * Math.atan2(away.x, away.z) + Math.atan2(away.x, away.z), Q = new THREE.Quaternion().setFromAxisAngle(Y, a), G = new THREE.Matrix4().makeTranslation(t0.x, t0.y, t0.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(Q)).multiply(new THREE.Matrix4().makeTranslation(-t0.x, -t0.y, -t0.z)), v = new THREE.Vector3(); o.updateMatrix(); o.applyMatrix4(G); o.updateMatrixWorld(true); for (const p of Object.values(P(o))) { v.set(p[0], p[1], p[2]).applyMatrix4(G); p[0] = v.x; p[1] = v.y; p[2] = v.z; } box.setFromObject(o); c = box.getCenter(new THREE.Vector3()); away.applyQuaternion(Q); }
      const s = box.getSize(new THREE.Vector3()), thick = Math.max(0.018, Math.min(0.05, 0.16 * Math.min(s.x + s.z, s.y) + 0.012)), end = new THREE.Vector3(c.x + away.x * s.x * 0.42, c.y, c.z + away.z * s.z * 0.42), I = into ? new THREE.Box3().setFromObject(into) : null; let far = 0; if (I) while (far < 3 && I.clone().expandByScalar(thick * 1.6).containsPoint(new THREE.Vector3(end.x + away.x * far, (I.min.y + I.max.y) / 2, end.z + away.z * far))) far += 0.01; const foot: [number, number, number] = [+(end.x + away.x * far).toFixed(4), 0, +(end.z + away.z * far).toFixed(4)], path: number[][] = [[0, 0, 0], [0, c.y - (far > 0.02 ? thick : 0), 0]]; if (far > 0.02) path.push([-away.x * thick, c.y, -away.z * thick], [end.x - foot[0], c.y, end.z - foot[2]]);
      try { const pipe = this.thing(`${o.name}-pipe`, { at: foot, stands: true, material: 'worn grey iron', parts: [{ part: 'tube', id: 'pipe', path, thick }] } as unknown as ThingSpec); this.arm.allow.overlap(pipe, o, 'it comes out of it'); this.arm.allow.floating(o, 'it is on its pipe'); o.userData.armatureHung = o.userData.armatureStays = pipe.userData.armatureHung = pipe.userData.armatureStays = true; if (into) this.arm.allow.overlap(pipe, into, 'it stands behind it'); mended(`${o.name}: nothing held it ${brief(box.min.y)} m up; it comes out of a pipe that stands on the ground`); } catch { /* it stays as it was */ } }
  }
  /** What is to be in a cup, a jar or a box: down in it as far as it is wide enough for it. Where it is wide enough nowhere, a thing that holds somebody who lives grows until it is (a dragon in a giant cup), and a thing that is held gets smaller (a ship in a bottle). True where that is settled here. */
  private intoHollow(o: THREE.Object3D, of: THREE.Object3D, said: string): boolean {
    of.updateMatrixWorld(true); o.updateMatrixWorld(true); const B = new THREE.Box3().setFromObject(of), S = B.getSize(new THREE.Vector3()), A = new THREE.Box3().setFromObject(o), s = A.getSize(new THREE.Vector3()), ray = new THREE.Raycaster(), N = 14; let mid = B.getCenter(new THREE.Vector3());
    // Where its hollow is: the highest floor under its rim that one looks down upon, away from handles and spouts.
    const down = (x: number, z: number): number => { ray.set(new THREE.Vector3(x, B.max.y + 1, z), new THREE.Vector3(0, -1, 0)); return ray.intersectObject(of, true).find(h => (h.object as THREE.Mesh).isMesh)?.point.y ?? B.min.y; }, low: [number, number, number][] = []; for (let i = -4; i <= 4; i++) for (let k = -4; k <= 4; k++) { const x = mid.x + (i / 9) * S.x, z = mid.z + (k / 9) * S.z, y = down(x, z); if (y < B.max.y - 0.35 * S.y && y > B.min.y + 0.002) low.push([x, y, z]); }
    if (low.length < 6) return false; mid = new THREE.Vector3(low.reduce((q, l) => q + l[0], 0) / low.length, 0, low.reduce((q, l) => q + l[2], 0) / low.length); const floor = down(mid.x, mid.z);
    // Its own outline in every direction against the walls there, from the middle between them: what is as square as the box it goes into fits it to the corners.
    { const wall = (x: number, y: number, z: number, a: number): number => { ray.set(new THREE.Vector3(x, y, z), new THREE.Vector3(Math.cos(a), 0, Math.sin(a))); return ray.intersectObject(of, true).find(h => (h.object as THREE.Mesh).isMesh)?.distance ?? Infinity; }, y0 = floor + 0.012 * S.y + 1e-4, c0 = new THREE.Vector3(mid.x, 0, mid.z); for (const k of ['x', 'z'] as const) { const a = k === 'x' ? 0 : Math.PI / 2, p = wall(c0.x, y0, c0.z, a), q = wall(c0.x, y0, c0.z, a + Math.PI); if (Number.isFinite(p) && Number.isFinite(q)) c0[k] += (p - q) / 2; }
      const reach = (a: number): number => Math.min(s.x / 2 / Math.max(1e-6, Math.abs(Math.cos(a))), s.z / 2 / Math.max(1e-6, Math.abs(Math.sin(a)))) * 0.95, fits = (y: number): boolean => Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8).every(a => wall(c0.x, y, c0.z, a) >= reach(a)), closed = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).filter(a => Number.isFinite(wall(c0.x, y0, c0.z, a))).length > 5;
      if (closed && fits(y0) && fits(floor + Math.min(0.5 * s.y, 0.5 * (B.max.y - floor)))) { const c = A.getCenter(new THREE.Vector3()), by = new THREE.Vector3(c0.x - c.x, floor + 0.0008 - A.min.y, c0.z - c.z); for (const q of this.along(o)) if (q !== of) this.carryBy(q, by); o.userData.armatureStays = true; o.userData.armatureInside = of; this.arm.allow.overlap(o, of, 'it is in it'); this.arm.allow.floating(o, `it lies in ${of.name}`); if (by.length() > 0.02) mended(`${o.name}: it is to be in ${of.name} ("${said.slice(0, 60)}"); it lies in it`); return true; } }
    const free = (y: number): number => { let r = Infinity; for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6; ray.set(new THREE.Vector3(mid.x, y, mid.z), new THREE.Vector3(Math.cos(a), 0, Math.sin(a))); r = Math.min(r, ray.intersectObject(of, true).find(h => (h.object as THREE.Mesh).isMesh)?.distance ?? Infinity); } return r; }, at = Array.from({ length: N }, (_, i) => floor + ((i + 0.3) / N) * (B.max.y - floor)), wide = at.map(free), most = Math.max(...wide.filter(Number.isFinite), 0); if (!most) return false;
    const need = 0.44 * Math.hypot(s.x, s.z), lives = LIVES.has(o); let k = 1; if (need > 0.97 * most) { k = (need / (0.97 * most)) * 1.04; if (k > (lives ? 1.6 : 6) /* what is far too small to hold somebody was not meant to */ || (lives && this.along(of).size > 1 && ![...this.along(of)].every(q => q === of || q === o))) return false; }
    const grown = lives ? k : 1, n = need / (lives ? 1 : k), sit = at.findIndex((_, i) => wide.slice(i, i + 3).every(r => r * grown >= n * 0.98)), foot = B.min.y, h = foot + ((sit < 0 ? at[N - 1] : sit === 0 ? floor + 0.0008 : at[sit]) - foot) * grown;
    const sized = (q: THREE.Object3D, by: number, about: THREE.Vector3): void => { q.position.sub(about).multiplyScalar(by).add(about); q.scale.multiplyScalar(by); for (const p of Object.values((q as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(p) && p.length === 3) { p[0] = about.x + (p[0] - about.x) * by; p[1] = about.y + (p[1] - about.y) * by; p[2] = about.z + (p[2] - about.z) * by; } q.updateMatrixWorld(true); };
    if (k > 1.001) { if (lives) sized(of, k, new THREE.Vector3(mid.x, foot, mid.z)); else sized(o, 1 / k, new THREE.Vector3((A.min.x + A.max.x) / 2, A.min.y, (A.min.z + A.max.z) / 2)); }
    const now = new THREE.Box3().setFromObject(o), c = now.getCenter(new THREE.Vector3()), by = new THREE.Vector3(mid.x - c.x, h - now.min.y, mid.z - c.z); for (const q of this.along(o)) if (q !== of) this.carryBy(q, by); o.userData.armatureStays = true; o.userData.armatureInside = of; this.arm.allow.overlap(o, of, 'it is in it'); this.arm.allow.floating(o, `it lies in ${of.name}`);
    if (by.length() > 0.02 || k > 1.001) mended(`${o.name}: it is to be in ${of.name} ("${said.slice(0, 60)}"); it lies in it${k > 1.001 ? (lives ? `, and ${of.name} is ${brief(k)} times as large, to hold it` : `, and is ${brief(k)} times smaller, to go in`) : ''}`); return true;
  }
  /** A line from a hand to what it holds by it: a kite, a balloon, a dog on its lead. What flies on it is as near as its line is long, so that both are seen. */
  private byLine(): void {
    const LINE = /\b(string|lead|leash|line|tether|rope|reins?|cord|ribbon|thread|chain)s?\b/i, tied = new Set<THREE.Object3D>(); for (const who of this.arm.scene.children.filter(o => o.userData.armatureHands && this.askedAs.has(o))) {
      const spec = this.askedAs.get(who)!.spec, held = typeof spec.hold === 'string' ? { right: spec.hold } : spec.hold && typeof spec.hold === 'object' && !(spec.hold as THREE.Object3D).isObject3D ? spec.hold as Record<string, unknown> : {}, side = (['right', 'left', 'both'] as const).find(q => typeof held[q] === 'string' && LINE.test(held[q] as string)), says = this.said.find(t => LINE.test(t) && /hold|fl(?:y|ies)|walk|lead|pull|grip|tied|clutch/i.test(t) && saidOf(t, w => this.alive(w)).some(x => x.who === who)); if (!side && !says) continue;
      const word = side ? String(held[side]) : says!, inAir = (o: THREE.Object3D) => !LIVES.has(o) && (o.userData.armatureStays || new THREE.Box3().setFromObject(o).min.y > 0.5) && !o.userData.armatureHeldBy && /kite|balloon|glider|blimp|ballon/i.test(`${o.name} ${o.userData.armatureSays ?? ''}`), pets = (o: THREE.Object3D) => LIVES.has(o) && !o.userData.armatureHands, all = this.arm.scene.children.filter(o => WHOLE.has(o) && !tied.has(o) && !KIN.has(o) && o !== who), named = says ? this.named(says.replace(LINE, ' ')).map(x => x.o).filter(o => o !== who && (inAir(o) || pets(o))) : [], to = named[0] ?? (all.filter(inAir).length ? all.filter(inAir)[0] : /lead|leash|rein|rope|chain/i.test(word) && all.filter(pets).length === 1 ? all.filter(pets)[0] : undefined); if (!to) continue; tied.add(to); to.userData.armatureTied = who;
      who.updateMatrixWorld(true); to.updateMatrixWorld(true); const P = (who as { places?: Record<string, number[]> }).places ?? {}, hand = P[`${side === 'left' ? 'left' : 'right'}-hand`] ?? P['right-hand'] ?? P['left-hand'] ?? P.hand; if (!hand) continue; const from = new THREE.Vector3(...(hand as [number, number, number])), tall = new THREE.Box3().setFromObject(who).getSize(new THREE.Vector3()).y;
      if (!LIVES.has(to)) { const b = new THREE.Box3().setFromObject(to), size = b.getSize(new THREE.Vector3()).length(), way = b.getCenter(new THREE.Vector3()).sub(from), far = way.length(), most = 2.6 * tall + 1.2 * size; if (far > most) { const by = way.clone().multiplyScalar(most / far - 1); for (const q of this.along(to)) this.carryBy(q, by); to.updateMatrixWorld(true); mended(`${to.name}: ${brief(far)} m from the hand that holds its line, so that one of the two could hardly be seen; its line is ${brief(most)} m long`); }
        // What is flat and flies on a line stands across it, so that whoever holds it, and the viewer behind them, see its face.
        const f = new THREE.Box3().setFromObject(to), z = f.getSize(new THREE.Vector3()), flat = ([['x', z.x], ['y', z.y], ['z', z.z]] as const).slice().sort((p, q) => p[1] - q[1]); if (flat[0][1] < 0.3 * flat[1][1]) { const c = f.getCenter(new THREE.Vector3()), n = new THREE.Vector3(flat[0][0] === 'x' ? 1 : 0, flat[0][0] === 'y' ? 1 : 0, flat[0][0] === 'z' ? 1 : 0), want = from.clone().sub(c).normalize().multiplyScalar(0.6).add(new THREE.Vector3(0, 0, 0.5)).normalize(); if (n.dot(want) < 0) n.negate(); if (n.dot(want) < 0.8) { const turn = new THREE.Quaternion().setFromUnitVectors(n, want); to.position.sub(c).applyQuaternion(turn).add(c); to.quaternion.premultiply(turn); to.updateMatrixWorld(true); } } }
      const Q = (to as { places?: Record<string, number[]> }).places ?? {}, end = LIVES.has(to) ? new THREE.Vector3(...((Q.neck ?? Q.withers ?? Q.back ?? new THREE.Box3().setFromObject(to).getCenter(new THREE.Vector3()).toArray()) as [number, number, number])) : (() => { const b = new THREE.Box3().setFromObject(to), c = b.getCenter(new THREE.Vector3()), d = c.clone().sub(from).normalize(), ray = new THREE.Raycaster(from, d); return ray.intersectObject(to, true).find(h => (h.object as THREE.Mesh).isMesh)?.point ?? c; })();
      const long = from.distanceTo(end), sag = LIVES.has(to) ? 0.12 * long : 0.02 * long, r = Math.max(LIVES.has(to) ? 0.004 : 0.0016, Math.min(0.008, 0.0007 * long)), curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const f = i / 8, p = from.clone().lerp(end, f); p.y -= sag * 4 * f * (1 - f); return p; })), cord = this.part(`${to.name}-line`, new THREE.TubeGeometry(curve, 24, r, 6), mat.pbr({ color: LIVES.has(to) ? 0x5a3a22 : 0xe8e4da, roughness: 0.8 }), { at: [0, 0, 0], finish: false, fixed: true }); WHOLE.add(cord); KIN.set(cord, to); cord.userData.armatureDescribed = 'setting'; for (const q of [who, to]) this.arm.allow.overlap(cord, q, 'it is held or tied there'); this.arm.allow.floating(cord, 'it is held at one end and tied at the other'); if (!LIVES.has(to)) { to.userData.armatureStays = true; this.arm.allow.floating(to, 'it flies on its line'); }
      for (let i = this.arm.notes.length - 1; i >= 0; i--) if (this.arm.notes[i].includes('so nothing is held') && LINE.test(this.arm.notes[i])) this.arm.notes.splice(i, 1);
    }
  }
  /** What a sentence says hangs from the ceiling, a beam or a branch: under it, clear of the ground and of people's heads where there is room, by cords. */
  private hangFrom(o: THREE.Object3D, from: string): void {
    const room = this.within(), up = /\b(ceiling|roof|rafters?|vault|dome|skylight)\b/i.test(from) && room ? null : this.named(from).find(x => x.o !== o && !LIVES.has(x.o))?.o ?? null; if (!up && !room) return; o.updateMatrixWorld(true); up?.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(o), s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), B = up ? new THREE.Box3().setFromObject(up) : room!, ray = new THREE.Raycaster(), hit = (of: THREE.Object3D, x: number, y: number, z: number, way: number): number | null => { ray.set(new THREE.Vector3(x, y, z), new THREE.Vector3(0, way, 0)); return ray.intersectObject(of, true).find(h => (h.object as THREE.Mesh).isMesh)?.point.y ?? null; };
    const inside = (v: number, half: number, lo: number, hi: number): number => (hi - lo < 2 * half ? (lo + hi) / 2 : Math.max(lo + half, Math.min(hi - half, v))), x = up ? inside(c.x, 0, B.min.x, B.max.x) : inside(c.x, s.x / 2 + 0.05, B.min.x, B.max.x), z = up ? (B.min.z + B.max.z) / 2 : inside(c.z, s.z / 2 + 0.05, B.min.z, B.max.z), top = (px: number, pz: number): number => (up ? hit(up, px, B.min.y - 1, pz, 1) ?? B.min.y : B.max.y), roof = top(x, z), low = up ? 0 : B.min.y, free = roof - low - s.y; if (free < 0.05) return;
    // As low as it is well seen and above whoever walks under it; what hangs there already stays as it is.
    const hangs = Math.max(0.06, Math.min(up ? 0.35 * Math.max(0.3, s.y) : 0.3 * (roof - low), free - Math.min(2.1, 0.45 * free))), was = box.max.y, stays = Math.hypot(x - c.x, z - c.z) < 0.05 && was < roof - 0.02 && box.min.y - low > 0.4 * free; const by = new THREE.Vector3(x - c.x, stays ? 0 : roof - hangs - was, z - c.z); if (by.length() > 0.002) for (const q of this.along(o)) this.carryBy(q, by); o.userData.armatureStays = true; o.updateMatrixWorld(true); this.arm.allow.floating(o, `it hangs from ${up?.name ?? 'the ceiling'}`);
    const wide = Math.max(s.x, s.z), n = wide > 0.5 ? 2 : 1, r = Math.max(0.002, Math.min(0.012, 0.0022 * wide)); for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : i ? 0.3 : -0.3, px = x + (s.x >= s.z ? t * s.x : 0), pz = z + (s.x >= s.z ? 0 : t * s.z), a = hit(o, px, box.max.y + by.y + 1, pz, -1) ?? box.max.y + by.y - 0.1 * s.y, e = top(px, pz); if (e - a < 0.01) continue; const cord = this.part(`${o.name}-cord${n > 1 ? `-${i + 1}` : ''}`, this.geo.cylinder(r, e - a + 0.01), mat.pbr({ color: 0x2a2724, roughness: 0.6 }), { at: [px, (a + e) / 2, pz], finish: false, fixed: true }); WHOLE.add(cord); KIN.set(cord, o); cord.userData.armatureDescribed = 'setting'; this.arm.allow.overlap(cord, o, 'it hangs by it'); if (up) this.arm.allow.overlap(cord, up, 'it is tied there'); this.arm.allow.floating(cord, 'it hangs'); }
    if (by.length() > 0.02) mended(`${o.name}: it is to hang from ${up?.name ?? 'the ceiling'}; it hangs there by ${n > 1 ? 'two cords' : 'a cord'}, its top ${brief(roof - (box.max.y + by.y))} m under it`);
  }
  /** What was put in mid-air at the end of somebody's arm is in that hand, "chain-left at [-0.8, 1.4, 0]" beside a man with his arms out: the hand goes to it, since that is where it was put, and what is broad is taken in both. */
  private inHand(o: THREE.Object3D, box: THREE.Box3): boolean {
    const s = box.getSize(new THREE.Vector3()), long = Math.max(s.x, s.y, s.z); if (long > 1.7 || box.max.y < 0.35) return false; let best: { who: THREE.Object3D; hands: { side: 'right' | 'left'; at: THREE.Vector3 }[]; d: number } | null = null; const v = (p: number[]): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);
    for (const who of this.arm.scene.children) {
      const had = this.askedAs.get(who), free = (who.userData.armatureHands as { free?: ('right' | 'left')[] } | undefined)?.free ?? []; if (had?.call !== 'human' || !free.length || who.userData.armatureWay || !who.parent) continue; const P = (who as { places?: Record<string, number[]> }).places ?? {}, reach = 0.43 * (Number(who.userData.armatureTall) || 1.7), l = free.flatMap(side => { const from = P[`${side}-shoulder`], hand = P[`${side}-hand`]; if (!from || !hand) return []; const at = box.clone().expandByVector(s.clone().multiplyScalar(-0.12)).clampPoint(v(long > 0.28 && free.length > 1 ? from : hand), new THREE.Vector3()); return at.distanceTo(v(from)) < reach ? [{ side, at, d: at.distanceTo(v(hand)) }] : []; }).sort((a, b) => a.d - b.d);
      if (!l.length) continue; const hands = l.length > 1 && Math.max(s.x, s.z) > 0.28 && l[0].at.distanceTo(l[1].at) > 0.12 ? l : [l[0]]; if (!best || l[0].d < best.d) best = { who, hands, d: l[0].d };
    }
    if (!best) return false; const had = this.askedAs.get(best.who)!, arms = (had.spec.arms && typeof had.spec.arms === 'object' ? had.spec.arms : {}) as Record<string, unknown>, { both, ...own } = arms, plain = (q: unknown): object => (q && typeof q === 'object' ? q : {}); const next = this.anew(best.who, had.id, { ...had.spec, arms: { ...(both !== undefined ? { right: both, left: both } : {}), ...own, ...Object.fromEntries(best.hands.map(h => [h.side, { ...(plain(own[h.side] ?? both) as { palm?: unknown }).palm !== undefined ? { palm: (plain(own[h.side] ?? both) as { palm?: unknown }).palm } : {}, to: h.at.toArray().map(x => +x.toFixed(4)), hand: 'grip' }])) } });
    o.userData.armatureHeld = true; o.userData.armatureHeldBy = next; this.arm.allow.overlap(o, next, 'held'); this.arm.allow.floating(o, 'held'); mended(`${o.name}: it was in mid-air at the end of ${next.name}'s arm; ${next.name} has it in ${best.hands.length > 1 ? 'both hands' : `the ${best.hands[0].side} hand`} now (hold: in the call that makes them says the same)`); return true;
  }
  /** What stands on nothing: with its back a hand's breadth from a wall it is fixed there, and a lamp under a ceiling hangs from it by a cord. */
  private readonly loose: THREE.Object3D[] = [];
  private hangUp(): void {
    const box = new THREE.Box3(), ray = new THREE.Raycaster(), n = new THREE.Vector3(); let solid: THREE.Mesh[] | null = null;
    for (const o of this.loose.splice(0)) {
      if (o.userData.armatureStays) continue;   // it was put up there by what a sentence said of it
      // What is held hangs from nothing: it is held.
      if (o.parent !== this.arm.scene || o.userData.armatureHeld || o.userData.armatureHeldBy) continue; box.setFromObject(o); if (box.isEmpty() || box.min.y < 0.2) continue; const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      solid ??= (() => { const l: THREE.Mesh[] = []; this.arm.scene.updateMatrixWorld(true); this.arm.scene.traverse(q => { const m = q as THREE.Mesh; if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !isBackdropMesh(m) && !GROWN.has(m) && !COUNTRY.has(m) && !STREWN.has(m) && !SCATTER.has(m) && !SOFT.has(m) && !HORIZON.has(m)) l.push(m); }); return l; })(); const own = new Set<THREE.Object3D>(); o.traverse(q => { own.add(q); }); const others = solid.filter(m => !own.has(m));
      const first = (from: THREE.Vector3, way: THREE.Vector3, far: number) => { ray.set(from, way); ray.near = 0; ray.far = far; return ray.intersectObjects(others, false).find(h => !!h.face) ?? null; };
      // On something, or a little over it, where it will be put down: it stands.
      if ([[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]].some(([x, z]) => first(new THREE.Vector3(c.x + x * s.x, box.min.y + 0.03, c.z + z * s.z), new THREE.Vector3(0, -1, 0), 0.03 + Math.min(0.3, 0.6 * s.y)))) continue;
      let best: { d: number; u: THREE.Vector3; on: THREE.Object3D } | null = null; for (const u of [new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)]) {
        const deep = Math.abs(u.x) * s.x + Math.abs(u.z) * s.z, wide = Math.abs(u.z) * s.x + Math.abs(u.x) * s.z; if (deep > 0.62 || deep > 1.3 * Math.max(wide, s.y)) continue; const side = new THREE.Vector3(u.z, 0, -u.x), hits = [[0, 0], [-0.35, 0.3], [0.35, 0.3], [-0.35, -0.3], [0.35, -0.3]].map(([a, b]) => first(c.clone().addScaledVector(side, a * wide).add(new THREE.Vector3(0, b * s.y, 0)), u, deep / 2 + 0.4)).filter(h => { if (!h) return false; n.copy(h.face!.normal).transformDirection(h.object.matrixWorld); const b = new THREE.Box3().setFromObject(h.object).getSize(new THREE.Vector3()); return Math.abs(n.dot(u)) > 0.85 && b.y > 1.2; }) as THREE.Intersection[];
        if (hits.length < 3) continue; const d = Math.min(...hits.map(h => h.distance)) - deep / 2; if (!best || d < best.d) best = { d, u, on: hits[0].object };
      }
      if (best) { o.position.addScaledVector(best.u, best.d - 0.0004); o.updateMatrixWorld(true); this.arm.allow.floating(o, 'its back is on the wall, and it is fixed there'); this.arm.allow.overlap(o, best.on, 'fixed to it'); if (best.d > 0.02) mended(`${o.name}: ${brief(best.d)} m from the wall behind it, with nothing under it; it is fixed to that wall`); continue; }
      // A slab at the height of a table with nothing under it is the top of a counter: it gets its body, down to the ground.
      const bears = (): boolean => this.arm.scene.children.some(q => { if (q === o || !WHOLE.has(q)) return false; const b = new THREE.Box3().setFromObject(q), m = b.getCenter(new THREE.Vector3()); return !b.isEmpty() && Math.abs(b.min.y - box.max.y) < 0.05 && m.x > box.min.x && m.x < box.max.x && m.z > box.min.z && m.z < box.max.z; });
      if (s.y < 0.3 * Math.min(s.x, s.z) && Math.min(s.x, s.z) > 0.38 && Math.max(s.x, s.z) > 0.7 && box.min.y > 0.3 && box.min.y < 1.3 && bears()) {
        const down = first(new THREE.Vector3(c.x, box.min.y - 0.002, c.z), new THREE.Vector3(0, -1, 0), 4), deep = Math.max(0.05, down ? down.distance : box.min.y); let skin: THREE.Material | null = null; o.traverse(q => { skin ??= (q as THREE.Mesh).isMesh ? (Array.isArray((q as THREE.Mesh).material) ? ((q as THREE.Mesh).material as THREE.Material[])[0] : (q as THREE.Mesh).material as THREE.Material) : null; });
        const block = this.geo.box(Math.max(0.1, s.x - 0.1), deep, Math.max(0.1, s.z - 0.1), { radius: 0.004 }); block.setAttribute('color', new THREE.BufferAttribute(new Float32Array(block.getAttribute('position').count * 3).fill(1), 3));   // its skin takes its colour from the vertices
        const body = this.part(`${o.name}-body`, block, skin ?? mat.pbr({ color: 0xb8b2a8, roughness: 0.7 }), { at: [c.x, box.min.y - deep / 2 + 0.003, c.z], fixed: true, finish: false }); WHOLE.add(body); KIN.set(body, o); this.arm.allow.overlap(body, o, 'its top lies on it'); this.arm.allow.floating(o, 'its body is under it'); body.userData.armatureDescribed = 'setting'; mended(`${o.name}: a slab ${brief(box.min.y)} m up with nothing under it; it is the top of a counter, with a body down to the ground`); continue;
      }
      let lit = /lamp|light|shade|pendant|lantern|chandelier|bulb/i.test(o.name); o.traverse(q => { lit ||= (q as THREE.Light).isLight === true && !q.userData.armatureGlow; });
      // In a room what was put over everybody's head hangs there: a skeleton in a museum, a shaft over looms, a scoreboard. It has its cords, as many as it is long.
      if (!lit && box.min.y > 1.85 && !FLIES.test(o.name) && this.placed?.walls()) {
        const long = s.x >= s.z, L = long ? s.x : s.z, n = L < 0.7 ? 1 : Math.max(2, Math.min(5, Math.round(L / 1.7))), top = new THREE.Vector3(0, 1, 0), cords: { x: number; z: number; y0: number; y1: number; on: THREE.Object3D }[] = [];
        for (let i = 0; i < n; i++) { const t = n < 2 ? 0 : ((i / (n - 1)) * 2 - 1) * 0.36; let hit: { x: number; z: number; y: number } | null = null; for (const e of [0, 0.12, -0.12, 0.26, -0.26, 0.4, -0.4]) { const x = c.x + (long ? t * s.x : e * s.x), z = c.z + (long ? e * s.z : t * s.z); ray.set(new THREE.Vector3(x, box.max.y + 0.01, z), new THREE.Vector3(0, -1, 0)); ray.near = 0; ray.far = s.y + 0.02; const q = ray.intersectObject(o, true)[0]; if (q) { hit = { x, z, y: q.point.y }; break; } } if (!hit) continue; const up = first(new THREE.Vector3(hit.x, hit.y + 0.02, hit.z), top, 16); if (up) cords.push({ x: hit.x, z: hit.z, y0: hit.y - 0.006, y1: hit.y + 0.02 + up.distance, on: up.object }); }
        if (cords.length) { for (const [i, q] of cords.entries()) { const cord = this.part(`${o.name}-cord${i ? i + 1 : ''}`, this.geo.cylinder(0.006, q.y1 - q.y0 + 0.01), mat.pbr({ color: 0x3a3c3e, roughness: 0.5, metalness: 0.4 }), { at: [q.x, (q.y0 + q.y1 + 0.01) / 2, q.z], fixed: true, finish: false }); WHOLE.add(cord); KIN.set(cord, o); cord.userData.armatureDescribed = 'setting'; this.arm.allow.floating(cord, 'it hangs from the ceiling'); this.arm.allow.overlap(cord, q.on, 'fixed to it'); this.arm.allow.overlap(cord, o, 'it holds it'); } this.arm.allow.floating(o, 'it hangs from the ceiling on its cords'); mended(`${o.name}: ${brief(box.min.y)} m up in a room with nothing under it; it hangs from the ceiling on ${cords.length > 1 ? `${cords.length} cords` : 'a cord'}`); continue; }
      }
      // Nothing holds it, and nothing says that it flies: it comes down before the photograph is looked for. Its height is often how far in front it was meant to stand
      // ([0.5, 1.4, 0] for [0.5, 0, 1.4]): there, if right under it is no room.
      if (!lit && !FLIES.test(o.name) && !this.toBeSo.some(q => q.how === 'over' && this.named(q.a).some(x => x.o === o))) {
        if (this.inHand(o, box)) continue;
        /* a rope or a beam that somebody walks high over the ground is stretched there */ if (box.min.y > 1 && s.y < 0.8 && Math.min(s.x, s.z) < 0.4 && Math.max(s.x, s.z) > 1.8 && this.arm.scene.children.some(q => q.userData.armatureHands && ((q.userData.armatureOn as THREE.Object3D[] | undefined) ?? []).includes(o))) { this.arm.allow.floating(o.name || o, 'it is stretched up there, and somebody walks on it'); continue; }
        const land = this.arm.scene.getObjectByName('land') as THREE.Mesh | undefined, floor = (x: number, z: number, from: number): number | null => { ray.set(new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0)); ray.near = 0; ray.far = 500; const h = ray.intersectObjects(land?.isMesh ? [...others, land] : others, false).find(q => (q.face?.normal.clone().transformDirection(q.object.matrixWorld).y ?? 1) > 0.3); return h?.point.y ?? (land ? null : 0); };
        const rest = (x: number, z: number, from: number): number | null => { const l = [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]].map(([a, b]) => floor(x + a * s.x, z + b * s.z, from)).filter((v): v is number => v !== null); return l.length ? Math.max(...l) : null; };
        const free = (x: number, y: number, z: number): boolean => { const q = new THREE.Box3(new THREE.Vector3(x - 0.45 * s.x, y + 0.03, z - 0.45 * s.z), new THREE.Vector3(x + 0.45 * s.x, y + s.y, z + 0.45 * s.z)); return !this.arm.scene.children.some(e => e !== o && WHOLE.has(e) && !GROWN.has(e) && !COUNTRY.has(e) && e !== land && new THREE.Box3().setFromObject(e).intersectsBox(q)); };
        // A table or a deck close by whose top is just as high as it was given is where it was meant to be.
        { const to = this.besideOf(o, box, () => true); if (to && Math.hypot(to.by.x, to.by.z) > 0.01) { for (const q of this.along(o)) this.carryBy(q, to.by); mended(`${o.name}: ${brief(box.min.y)} m up with nothing under it, ${brief(Math.hypot(to.by.x, to.by.z))} m from ${to.on.name}, whose top is as high; it is put on it`); continue; } }
        // Given the height of a table's underside, or a hand's breadth less than its top: it stands on it.
        { const on = rest(c.x, c.z, box.min.y + 0.17); if (on !== null && on > Math.max(0.25, box.min.y + 0.004) && on - box.min.y < 0.17) { const was = box.min.y; for (const q of this.along(o)) this.carryBy(q, new THREE.Vector3(0, on - was + 0.0005, 0)); mended(`${o.name}: ${brief(was)} m up is in the top of what is under it; it stands on that, ${brief(on)} m up`); continue; } }
        const under = rest(c.x, c.z, box.min.y + 0.03), ahead = Math.abs(c.z) < 0.02 && box.min.y < 12 ? rest(c.x, box.min.y, 60) : null, there = under !== null && !free(c.x, under, c.z) && ahead !== null && free(c.x, ahead, box.min.y);
        const by = there ? new THREE.Vector3(0, ahead! - box.min.y, box.min.y - c.z) : under !== null ? new THREE.Vector3(0, under - box.min.y, 0) : null; if (by && by.length() > 0.02) { const list = this.along(o), was = box.min.y; for (const q of list) { shift(q, by); for (const p of Object.values((q as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(p) && p.length === 3) { p[0] += by.x; p[1] += by.y; p[2] += by.z; } q.updateMatrixWorld(true); } mended(`${o.name}: ${brief(was)} m up with nothing under it; ${there ? `that is taken for how far in front it stands: it is at [${brief(c.x)}, ${brief(c.z + by.z)}] (x, z)` : 'it is put down on what is under it (air: true keeps it up there)'}`); }
        continue;
      }
      if (!lit) continue; const up = first(new THREE.Vector3(c.x, box.max.y - 0.005, c.z), new THREE.Vector3(0, 1, 0), 4); if (!up || up.distance < 0.02) continue;
      const cord = this.part(`${o.name}-cord`, this.geo.cylinder(0.0035, up.distance + 0.01), mat.pbr({ color: 0x1c1a18, roughness: 0.7 }), { at: [c.x, box.max.y - 0.005 + up.distance / 2, c.z], fixed: true, finish: false }); WHOLE.add(cord); KIN.set(cord, o); cord.userData.armatureDescribed = 'setting'; this.arm.allow.floating(o, 'it hangs from the ceiling by its cord'); this.arm.allow.floating(cord, 'it hangs from the ceiling'); this.arm.allow.overlap(cord, up.object, 'fixed to it'); this.arm.allow.overlap(cord, o, 'it holds it'); mended(`${o.name}: with nothing under it, it hangs from what is over it by a cord`);
    }
  }
  /** A place in nature (nature/site.ts): the ground out to the horizon, and what grows, lies and flows there. What is said is kept, and made when the camera is known. */
  private natureInstance: Nature | null = null;
  private get nature(): Nature {
    void this.geo;   // an export must carry the geometry helpers too
    return (this.natureInstance ??= new Nature({ scene: this.arm.scene, renderer: this.arm.renderer, seed: this.arm.seed, part: (id, g, m) => this.part(id, g, m, { fixed: true, finish: false }), assembly: (id, parts) => this.assembly(id, parts), dug: m => { this.placed?.dig(m); }, forget: m => { this.ids.delete(m.name); this.fixed.delete(m); m.removeFromParent(); }, aloft: m => { this.arm.backdrop(m); m.userData.armatureAir = true; }, free: (m, why) => { this.arm.allow.floating(m, why); }, shape: () => this.arm.shape ?? null, top: m => heightOn(m), studio: () => !!this.lit && !this.outdoor, replaced: (was, is) => { this.standsFor.set(was, is); this.nowMeant(); }, redo: who => { const q = this.askedAs.get(who as THREE.Group); if (q) this.anew(who, q.id, q.spec as Record<string, unknown>); }, fires: () => [...this.burning].filter(o => o.parent && !!o.userData.armatureAt).map(o => { const [x, y, z] = o.userData.armatureAt as number[]; return { x, y, z, wide: (o.userData.armatureWide as number | undefined) ?? 0.6 }; }), words: () => this.said.join(' . '), asked: o => { const q = this.askedAs.get(o as THREE.Group); return q ? { call: q.call, spec: q.spec } : null; }, wind: () => this.windSaid, moving: () => this.motion.motions.length > 0, goes: (name, fn, seconds, what) => { if (!this.motion.motions.some(m => m.name === name)) this.motion.animate(name, fn, { duration: seconds, loop: 'repeat', objects: what }); }, camera: () => { const c = [...this.arm.cameras.values()][0]?.camera as THREE.PerspectiveCamera | undefined; return c?.isPerspectiveCamera ? c : null; },
      subject: () => { const s = this.shots.find(q => q.subject); return s ? subjectOf(this.arm, s) : []; }, outdoor: () => { if (!this.outdoor) { const back = this.arm.scene.background, dark = !!this.lit && back instanceof THREE.Color && 0.21 * back.r + 0.72 * back.g + 0.07 * back.b < 0.05; mended(`land: no light was asked for; look.outdoor(${dark ? "{ time: 'night' }" : ''}) is used`); this.look.outdoor(dark ? { time: 'night' } : this.worlds.length ? { time: 'dusk' } : {}); } return this.outdoor!; }, note: t => { this.arm.notes.push(t); } }));
  }
  private whitened = false;
  /** Water asked for with the light ("ground: { kind: 'water' }"), or as a cover: it is the land's, and is given to it. */
  private wetness: LandSpec['water'] | null = null;
  private pavedLand: LandSpec | null = null;
  /** A paved place in which trees are set out by where they stand, or that is itself what the picture is of, is a land with paving in its middle: a town round it had no trees, and the picture was taken from kilometres away. With houses or a street in it, it stays a town, and the picture is of those. */
  private opened(): void {
    const spec = this.pavedLand; if (!spec || this.natureInstance?.landed) return; const all = this.shots.filter(s => s.subject?.length === 1 && (typeof s.subject[0] === 'string' ? s.subject[0].toLowerCase() : s.subject[0].name) === 'land'); if (this.built) { const told: THREE.Object3D[] = []; this.arm.scene.traverse(o => { if (o.userData.armatureDescribed && o.name !== 'land' && !told.some(q => { for (let p = o.parent; p; p = p.parent) if (p === q) return true; return false; })) told.push(o); }); if (told.length) for (const s of all) s.subject = told; return; }
    if (!all.length && !this.natureInstance?.sown) return; this.pavedLand = null; const m = this.arm.scene.getObjectByName('land') as THREE.Mesh | undefined; if (m) { this.ids.delete(m.name); this.fixed.delete(m); HORIZON.delete(m); m.removeFromParent(); } this.grown.add('land'); const made = this.nature.land({ ...spec, relief: spec.relief ?? 'level' }); for (const s of all) { s.subject = [made.mesh]; if (s.lens === 60) s.lens = 30; /* the wide view of a place, where none was said: 60 is that of a thing */ } this.arm.notes.push('put right: land: the paving lies in a land here, as far as what stands in it, with grass beyond');
  }
  /** What a town's ground was said to be of by land(): the light may be asked for afterwards. */
  private pavedAs: { kind: string; color?: string } | null = null;
  private groundSaid: Record<string, unknown> | null = null;
  /** Rain or snow that was asked for by itself: it falls once there is a land for it to fall on. */
  private fallsToo: Record<string, unknown> | null = null;
  /** Water that was asked for with the light, and nobody has made a land that it could lie in: a boat wants it now, and at the end the picture does. A lake or a sea is open water to the
   * horizon, a river or a pond has its banks. A land that comes after all takes it in, and the boats with it. */
  private openWater(): boolean {
    const w = this.wetness; if (!w || !this.outdoor || this.grown.has('land') || this.arm.scene.getObjectByName('land')) return false; const kind = String((typeof w === 'object' ? (w as { kind?: unknown }).kind : w) ?? 'lake').toLowerCase();
    if (!/^(water|lake|sea|ocean)$/.test(kind)) { this.land({}); return true; } this.layGround({ kind: 'water' }); this.open = (this.arm.scene.getObjectByName('land') as THREE.Mesh | undefined) ?? null; fitOutdoor(this.arm, this.outdoor);
    // Whoever swims or lies on its back in it is in it to its waterline, with what it holds.
    for (const o of [...this.arm.scene.children]) { const f = o.userData.armatureFloats as { deep: number; at: number } | undefined; if (!f) continue; const by = new THREE.Vector3(0, -f.deep - f.at, 0); for (const q of this.along(o)) this.carryBy(q, by); if (typeof o.userData.armatureSwims === 'number') o.userData.armatureSwims = 0; this.arm.allow.floating(o, 'it swims'); }
    return true;
  }
  private open: THREE.Mesh | null = null;
  land = (given: LandSpec = {}): Land => {
    if (this.open) { const m = this.open; this.open = null; this.ids.delete(m.name); this.fixed.delete(m); HORIZON.delete(m); m.removeFromParent(); }
    let spec = given && typeof given === 'object' ? given : {};
    // Tarmac that was said together with a path of it is that road, with country on both its sides, and no paving without an end.
    { const p = spec.path as { kind?: unknown; wide?: unknown } | null | undefined, black = (c: unknown): boolean => /asphalt|tarmac|blacktop|\broad\b/i.test(String((c as { kind?: unknown } | null)?.kind ?? c ?? '')), all = Array.isArray(spec.cover) ? spec.cover : [spec.cover]; if (p && typeof p === 'object' && !Array.isArray(p) && black(p.kind) && all.some(black)) { const rest = all.filter(c => c !== undefined && !black(c)); spec = { ...spec, cover: (rest.length ? rest : ['grass', 'earth']) as LandSpec['cover'], path: { ...p, wide: Math.max(typeof p.wide === 'number' ? p.wide : 0, 6.5) } as LandSpec['path'] }; mended('land: tarmac covers the road (path) and not the country it runs through'); } }
    const cover = Array.isArray(spec.cover) ? spec.cover : [spec.cover], first = cover[0] as { kind?: unknown; color?: string } | string | undefined, stuff = String((first && typeof first === 'object' ? first.kind : first) ?? '');
    // Nothing grows on asphalt: a yard, a square or a street is paved with what was said, and lay as pale grass.
    // Said with something that lies round it, or with a shape or a distance of its own, it is a yard in a land.
    const rest = cover[1] as { kind?: unknown } | string | undefined, shape = typeof spec.relief === 'object' && spec.relief ? (spec.relief as { kind?: unknown }).kind : spec.relief, yard = (rest !== undefined && !PAVED.test(String((rest && typeof rest === 'object' ? rest.kind : rest) ?? ''))) || (shape !== undefined && !/^(level|flat|plain|none)$/i.test(String(shape))) || (!!spec.far && spec.far !== 'none');
    if (PAVED.test(stuff) && !yard && spec.water === undefined && !this.wetness && !this.natureInstance?.landed) { const black = /asphalt|tarmac|blacktop|\broad\b/i.test(stuff), g = { kind: black ? 'concrete' : stuff.toLowerCase(), ...(first && typeof first === 'object' && first.color ? { color: first.color } : black ? { color: '#6f7073' } : {}) }; this.pavedAs = g; this.pavedLand = spec; this.groundKind = g.kind; mended(`land: "${stuff.slice(0, 20)}" is no ground that things grow on; the place is paved with it, level, and a town goes on round it (street() and way() make roads)`); if (this.outdoor) this.look.outdoorGround({ ...(this.groundSaid ?? {}), ...g } as never); return { at: () => 0, water: null, mesh: (this.arm.scene.getObjectByName('land') as THREE.Mesh | undefined) ?? new THREE.Mesh(), places: {} }; }
    const wet = (c: unknown): boolean => /^(water|river|lake|sea|canal|pond)$/i.test(String((c as { kind?: unknown } | null)?.kind ?? c)); if (cover.some(wet)) { const dry = cover.filter(c => c !== undefined && !wet(c)) as NonNullable<LandSpec['cover']>[]; const said = spec.water ?? this.wetness, all = !dry.length && !/river|stream|brook|pond|pool|canal|puddle|fall|flood|swamp/i.test(String((said && typeof said === 'object' ? (said as { kind?: unknown }).kind : said) ?? '')) && !cover.some(c => /river|canal|pond/i.test(String((c as { kind?: unknown } | null)?.kind ?? c))); /* Covered by nothing but water it has no ground at all: a ship on the sea had a meadow before it. */ if (all) { const { cover: _c, ...rest } = spec; void _c; spec = { ...rest, water: { ...(said && typeof said === 'object' ? said : { kind: (said ?? 'lake') }), open: true } as LandSpec['water'] }; } else spec = { ...spec, cover: (dry.length ? dry : ['grass']) as LandSpec['cover'], water: spec.water ?? this.wetness ?? { kind: String((cover.find(wet) as { kind?: unknown } | null)?.kind ?? cover.find(wet)) === 'water' ? 'lake' : String(cover.find(wet)) as 'lake' } }; }
    if (spec.water === undefined && this.wetness) { spec = { ...spec, water: this.wetness }; mended('land: the water that was asked for with the light is in the land'); } this.wetness = null; this.grown.add('land'); this.whitened = /"snow"/.test(JSON.stringify((spec as { cover?: unknown } | null)?.cover ?? '') ?? ''); const l = this.nature.land(spec); this.launch(); return l;
  };
  /** A boat that was not said to be ashore wants water: a land without any gets a lake where the boat lies. */
  private giveWater(): void { const n = this.natureInstance; if (!n || !this.grown.has('land') || n.water() || !this.craft.some(c => c.ashore && c.of.parent)) return; n.land({ water: this.wetness ?? { kind: 'lake' } } as LandSpec); this.wetness = null; this.launch(); mended('land had no water, and there is a boat in it: it gets some, with the boat on it (water: { kind, side, from, wide } says where it lies; afloat: false leaves the boat ashore)'); }
  /** What of a place the program has made itself: a water lays its own bed only where there is none. */
  private readonly grown = new Set<string>();
  /** What grows in a pot, or was set on something in a studio, is a thing to look at like the pot itself. */
  private set1<T extends Grown>(g: T): T { const o = g as unknown as THREE.Object3D; if (o.isObject3D && o.userData.armaturePotted && !o.userData.armatureDescribed) { this.whole(o, null, false, null); this.arm.allow.floating(o as THREE.Group, 'it stands in what holds it'); } return g; }
  trees = (id: string, spec: TreesSpec = {}): Grown => { const g = this.set1(this.nature.trees(id, this.placed?.glazed() && id !== 'garden-trees' && (spec?.at !== undefined || /pot|citrus|lemon|orange|palm|fig/i.test(id)) ? this.placed.inBeds(id, spec) : spec)); this.woods.set(g, { id: String(id), spec }); return g; };
  /** How each wood and each tree was told, for one more of them where somebody needs it. */
  private readonly woods = new Map<THREE.Object3D, { id: string; spec: TreesSpec }>();
  rocks = (id: string, spec: RocksSpec = {}): Grown => {
    // Stones that somebody has set up in rows grew nowhere: graves are monument()'s.
    if (/grave|tomb ?stone|head ?stone/i.test(String(id).replace(/[-_]/g, ' '))) { const g = (spec ?? {}) as { size?: unknown; color?: unknown; at?: unknown; moss?: unknown; from?: unknown }, n = Array.isArray(g.size) ? Number(g.size[1]) : Number(g.size); mended(`rocks "${id}": stones that were set up in rows are monument('${id}', { rows: [6, 4], head: 'round', tilt: 7 }); they are made so`); return this.monument(id, { rows: [6, 4], tilt: 8, sunk: 0.1, kerb: false, ...(n > 0.4 && n < 3 ? { height: n * 0.85 } : {}), ...(typeof g.color === 'string' ? { color: g.color } : {}), ...(typeof g.moss === 'number' ? { moss: g.moss } : {}), at: Array.isArray(g.at) ? g.at : [0, -(typeof g.from === 'number' ? g.from : 3) - 5] }) as unknown as Grown; }
    this.grown.add('rocks'); return this.nature.rocks(id, spec); };
  plants = (id: string, spec: PlantsSpec = {}): Grown => { { const up = this.placed?.climbs('plants', String(id), spec); if (up) return Object.assign(up, { at: [[up.places.foot[0], up.places.foot[1], up.places.foot[2]]] }) as unknown as Grown; } this.grown.add('plants'); if (this.placed?.glazed()) spec = this.placed.inBeds(id, spec); const p = this.set1(this.nature.plants(id, spec)), one = p as unknown as THREE.Object3D; if (/pad|lil|lotus/i.test(String(spec?.form ?? '')) || (one.isObject3D && this.nature.waterAt(p.at[0]?.[0] ?? 0, p.at[0]?.[2] ?? 0))) this.arm.allow.floating(normalId(id), 'it stands in the water, or lies on it'); return p; };
  /** A flower seen from close by, a bunch in a vase or a bed of them (nature/flower.ts): what a picture is of, and what an insect comes to. */
  flower = (id: string, spec: FlowerSpec = {}): Flower => {
    // In a house of glass they stand in its beds, each at its own place along the path.
    if (this.placed?.glazed() && !(spec as { in?: unknown } | null)?.in) { const q = this.placed.inBeds(id, { width: 0.62, ...spec, count: (spec as { at?: unknown }).at === undefined ? Math.max(8, Number((spec as { count?: unknown }).count) || 12) : undefined } as FlowerSpec & { width: number; at?: unknown }), { width: _w, ...one } = q; void _w; const at = one.at as number[] | number[][] | undefined; if (Array.isArray(at) && Array.isArray(at[0])) { const all = (at as number[][]).slice(0, 26).map((p, i) => this.flowerOne(i ? `${id}-${i + 1}` : id, { ...one, count: 1, spread: undefined, at: p } as FlowerSpec)); return all[0]; } return this.flowerOne(id, one as FlowerSpec); } return this.flowerOne(id, spec);
  };
  private flowerOne = (id: string, spec: FlowerSpec = {}): Flower => { let g = spec && typeof spec === 'object' ? spec : {};
    // On a cactus, a branch or a hat there is only its head, on a stalk as short as itself: a whole flower with its leaves stands in the earth.
    { const on = (g as { on?: unknown }).on, w = typeof on === 'string' ? this.whose(on) : (on as THREE.Object3D | undefined)?.isObject3D ? { o: on as THREE.Object3D, at: null } : null; if (w && !g.in && !/^(?:ground|land|floor|grass|earth|soil)$/i.test(String(on))) { const o = w.o, spot = (): THREE.Vector3 => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), h = GROWN.has(o) || !!o.userData.armaturePotted ? this.headOf(o) : null; return h ? new THREE.Vector3(h[0], h[1], h[2]) : (typeof on === 'string' ? this.whose(on)?.at : null) ?? new THREE.Vector3(c.x, b.max.y, c.z); }, p = spot(), size = typeof g.size === 'number' && g.size > 0 ? g.size : 0.06, { on: _on, at: _at, ...rest } = g as FlowerSpec & { on?: unknown }; void _on; void _at; const f = this.flowerOne(id, { ...rest, at: [p.x, p.z], height: Math.max(0.02, 0.8 * size), leaves: { count: 0 }, tilt: g.tilt ?? 12 }); { /* over a pot it was put into the pot: from where its root is now */ f.updateMatrixWorld(true); const petals = new THREE.Box3(); f.traverse(m => { if ((m as THREE.Mesh).isMesh && !/stem|leaf|leaves/.test(m.name)) petals.expandByObject(m); }); const up = p.y - 0.06 * size - (petals.isEmpty() ? new THREE.Box3().setFromObject(f).min.y : petals.min.y); this.carryBy(f, new THREE.Vector3(0, up, 0)); } this.arm.allow.floating(f, 'it grows on what it is on'); this.arm.allow.overlap(f, o, 'it grows out of it'); this.putDown.push({ group: f, again: () => { const by = spot().sub(p); if (by.length() < 0.002 || by.length() > 4) return; p.add(by); this.carryBy(f, by); } }); return f; } }
    { const up = g.in || (g as { on?: unknown }).on ? null : this.placed?.climbs('flower', String(id), g); if (up) return up as unknown as Flower; } const f = this.nature.flower(String(id), g); this.whole(f, typeof g.facing === 'number' && Number.isFinite(g.facing) ? g.facing : 0, false, null, f.places); this.arm.allow.floating(f, g.in ? 'it stands in what holds it' : 'it grows from the ground'); if (!g.in) f.userData.armatureSeason = { flower: true, season: 'summer', own: [(g.petals as { color?: unknown } | undefined)?.color, (g.florets as { color?: unknown } | undefined)?.color].flat().filter(c => typeof c === 'string') }; return f; };
  /** A branch to stand on, a log, a stump (nature/bough.ts): part of the setting, not what a picture is of unless it is asked for; a branch grows from out of the picture and needs nothing under it. */
  branch = (id: string, spec: BranchSpec = {}): Branch => { const b = this.nature.branch(id, spec); WHOLE.add(b); b.userData.armatureDescribed = 'setting'; if (b.hangs.length) b.userData.armatureSeason = { season: spec?.snow ? 'winter' : spec?.season, own: [spec?.color, spec?.blossom].flat().filter(c => typeof c === 'string') }; for (const o of b.hangs) this.arm.allow.floating(o, 'it grows from a tree at its end'); return b; };
  /** Steam, smoke, mist, dust or breath (vapour.ts): seen through, and nothing to the checks. It rises from a place, or `from` what it comes out of. */
  smoke = (id: string, spec: SmokeSpec & { from?: unknown } = {}): THREE.Mesh => {
    const where = `smoke "${String(id).slice(0, 40)}"`, g = spec && typeof spec === 'object' ? { ...spec } : {}, out = typeof g.from === 'string' ? this.arm.scene.getObjectByName(normalId(g.from)) ?? null : (g.from as THREE.Object3D | undefined)?.isObject3D ? g.from as THREE.Object3D : null; if (g.from !== undefined && !out && !asPoint(g.from)) mended(`${where} from: there is no "${String(g.from).slice(0, 30)}" yet; at is used`);
    let at = asPoint(g.at) ?? (out ? null : asPoint(g.from)) ?? null; if (out && !at) { const p = (out as THREE.Object3D & { places?: Record<string, number[]> }).places ?? {}, k = ['chimney', 'funnel', 'smokestack', 'spout', 'mouth', 'exhaust'].find(q => p[q]) ?? Object.keys(p).find(q => /chimney|funnel|stack|spout/.test(q)); if (k) at = [...p[k]]; else { out.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(out), c = b.getCenter(new THREE.Vector3()); at = [c.x, b.max.y, c.z]; } }
    if (at && !out) { const by = this.placed?.overPad(at[0], at[2] ?? 0, true); if (by) at = [at[0] + by[0], (at[1] ?? 0) + by[1], (at[2] ?? 0) + by[2]]; } // the dust under what lands on a roof
    // Rain and falling snow are the weather's, all through the air between the viewer and what is far off, and no cloud over one place.
    const wetly = /^hail\w*$/i.test(String(g.kind ?? '').trim()) ? 'hail' : /^(?:rain\w*|drizzle|showers?|downpour|sleet)$/i.test(String(g.kind ?? '').trim()) ? 'rain' : /^(?:snow ?fall|snowing|falling snow|blizzard)$/i.test(String(g.kind ?? '').trim()) ? 'snow' : null; if (wetly) {
      const w = String((this.outdoorSaid as { weather?: unknown } | null)?.weather ?? ''), there = wetly === 'hail' ? /hail/i.test(w) : wetly === 'rain' ? /rain|storm|shower|drizzle/i.test(w) : /snow|blizzard/i.test(w), o = new THREE.Group(); o.name = this.takeId(normalId(id)); o.userData.armatureAir = true; o.userData.armatureAirSaid = { kind: g.kind, color: g.color }; this.arm.scene.add(o); this.arm.backdrop(o); if (!there && this.outdoor) this.fallsToo = { kind: wetly, ...(typeof g.thick === 'number' ? { amount: Math.max(0.2, Math.min(1, g.thick)) } : {}) };
      mended(`${where}: ${wetly} falls all through the air${there ? ', as the weather says already' : this.outdoor ? '; it does now' : ', out of doors'} (look.outdoor({ weather: '${wetly}' }) says it)`); return o as unknown as THREE.Mesh;
    }
    // What shines by itself, and water under pressure. "Fire" that is said of smoke is smoke: its own kind says which.
    const bright = shines(g.kind) ?? (g.kind === undefined ? shines(id) : null); if (bright) {
      const given = g as unknown as ShineSpec, end = bright === 'jet' || bright === 'beam' ? asPoint(given.to) ?? (typeof (given as { to?: unknown }).to === 'string' ? (() => { const o = this.whose(String(given.to)); if (!o) return null; if (o.at) return o.at.toArray(); o.o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o.o).getCenter(new THREE.Vector3()).toArray(); })() : null) : null, s = shine(where, bright, { ...given, at: at ? [at[0], at[1] ?? 0, at[2] ?? 0] : bright === 'fireworks' ? undefined : [0, bright === 'beam' ? 3 : 0, 0], ...(end ? { to: [end[0], end[1] ?? 0, end[2] ?? 0] } : {}) }, this.arm.seed + this.fires++); const main = s.objects[0] as THREE.Mesh; main.name = this.takeId(normalId(id)); let of = out; while (of?.parent && of.parent !== this.arm.scene) of = of.parent;
      for (const [k, o] of s.objects.entries()) { if (k) o.name = this.takeId(`${main.name}-${(o as THREE.Light).isLight ? 'light' : 'drops'}`); this.arm.scene.add(o); if ((o as THREE.Mesh).isMesh) this.arm.backdrop(o); o.userData.armatureAir = true; o.userData.armatureAirSaid = { kind: g.kind, color: g.color }; o.userData.armatureFrom = of ?? (at ? [at[0], at[1] ?? 0, at[2] ?? 0] : [0, 0, 0]); o.userData.armatureAt = at ? [at[0], at[1] ?? 0, at[2] ?? 0] : [0, 0, 0]; } if (bright === 'fire' || bright === 'explosion') { this.burning.add(main); main.userData.armatureWide = typeof given.width === 'number' ? given.width : bright === 'explosion' ? 4 : 0.62 * (typeof given.height === 'number' ? given.height : 0.9); }
      if (g.moves === true || (g.moves === undefined && !!of?.userData.armatureGoes)) this.motion.animate(`${main.name}-goes`, t => { s.at(t); }, { duration: s.round, loop: 'repeat', objects: s.objects }); return main;
    }
    // What is so light that the air carries it is pieces, each on its own way. Over a wide land it is the land's own weather, near the viewer and far off.
    const light = fluttered(g.kind) ?? (sprayed(g.kind) || isVapour(g.kind) || (typeof g.kind === 'string' && VAPOURS.test(g.kind)) ? null : fluttered(id)); if (light) {
      const over = g as SmokeSpec & { size?: number; color?: unknown }, wide = typeof g.width === 'number' ? g.width : 0; if ((light === 'petals' || light === 'leaves') && (wide >= 5 || /* the wind takes them all through a wood, not in one heap */ (!out && !!this.natureInstance?.leafy)) && this.outdoor && this.natureInstance?.falls({ kind: light, ...(typeof g.thick === 'number' ? { amount: g.thick } : {}), ...(over.color === undefined ? {} : { color: over.color as string }) })) { const none = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); none.name = normalId(id); none.visible = false; return none; }
      const f = flutter(where, light, { ...over, color: over.color as string | string[] | undefined, at: at ? [at[0], at[1] ?? 0, at[2] ?? 0] : [0, 0, 0] }, this.arm.seed); f.mesh.name = this.takeId(normalId(id)); this.arm.scene.add(f.mesh); this.arm.backdrop(f.mesh); f.mesh.userData.armatureAir = true; f.mesh.userData.armatureAirSaid = { kind: g.kind, color: g.color }; f.mesh.userData.armatureAt = f.mesh.userData.armatureFrom = at ? [at[0], at[1] ?? 0, at[2] ?? 0] : [0, 0, 0];
      if (g.moves === true || (g.moves === undefined && !!out?.userData.armatureGoes)) this.motion.animate(`${normalId(id)}-floats`, t => { f.at(t); }, { duration: f.round, loop: 'repeat', objects: [f.mesh] }); return f.mesh;
    }
    // What is thrown up and falls again is grains, with a haze of their own colour about them.
    const thrown = sprayed(g.kind); if (thrown) {
      const s = spray(where, thrown, { ...g, at: at ? [at[0], at[1] ?? 0, at[2] ?? 0] : [0, 0, 0] }, this.arm.seed); s.mesh.name = this.takeId(normalId(id)); this.arm.scene.add(s.mesh); this.arm.backdrop(s.mesh); s.mesh.userData.armatureAir = true; s.mesh.userData.armatureAirSaid = { kind: g.kind, color: g.color }; s.mesh.userData.armatureAt = at ? [at[0], at[1] ?? 0, at[2] ?? 0] : [0, 0, 0]; let of = out; while (of?.parent && of.parent !== this.arm.scene) of = of.parent; s.mesh.userData.armatureFrom = of ?? s.mesh.userData.armatureAt;
      const moves = g.moves === true || (g.moves === undefined && !!of?.userData.armatureGoes), haze = s.haze ? this.smoke(`${id}-haze`, { kind: 'steam', ...s.haze, dims: thrown === 'snow' || thrown === 'water' ? 0.22 : 0.7, moves, ...(of ? { from: of } : {}) }) : null; if (haze) haze.userData.armatureFrom = s.mesh.userData.armatureFrom;
      if (moves) this.motion.animate(`${normalId(id)}-flies`, t => { s.at(t); }, { duration: s.round, loop: 'repeat', objects: [s.mesh] }); return s.mesh;
    }
    // A storm of sand or dust that comes over the land is a wall from one side of the picture to the other, and not one cloud.
    if (/^(?:dust|sand)$/i.test(String(g.kind ?? '')) && typeof g.height === 'number' && g.height > 25 && at && Math.hypot(at[0], at[2] ?? 0) > 0.8 * g.height && /storm|wall|haboob/i.test(id) && !/-(?:left|right)$/.test(id)) { const w = typeof g.width === 'number' ? g.width : 1.3 * g.height, d = Math.hypot(at[0], at[2] ?? 0), [px, pz] = [-(at[2] ?? 0) / d, at[0] / d]; for (const [s, n, k] of [[-1, 'left', 0.86], [1, 'right', 0.94]] as const) this.smoke(`${id}-${n}`, { ...g, from: undefined, at: [at[0] * (1 + 0.05 * s) + s * 0.72 * w * px, at[1] ?? 0, (at[2] ?? 0) * (1 + 0.05 * s) + s * 0.72 * w * pz], width: w, height: k * g.height }); }
    const made = vapour(where, { ...g, at: at ? [at[0], at[1] ?? 0, at[2] ?? 0] : [0, 0, 0] }, this.arm.seed + (/-left$/.test(id) ? 3 : /-right$/.test(id) ? 7 : 0)); made.mesh.name = this.takeId(normalId(id)); this.arm.scene.add(made.mesh); this.arm.backdrop(made.mesh); made.mesh.userData.armatureAir = true; made.mesh.userData.armatureAirSaid = { kind: g.kind, color: g.color }; let top = out; while (top?.parent && top.parent !== this.arm.scene) top = top.parent; made.mesh.userData.armatureAt = at ? [at[0], at[1] ?? 0, at[2] ?? 0] : [0, 0, 0]; made.mesh.userData.armatureFrom = top ?? made.mesh.userData.armatureAt; /* it goes with what it comes out of */ if (g.moves === true || (g.moves === undefined && top?.userData.armatureGoes)) this.motion.animate(`${normalId(id)}-drifts`, t => { made.at(t); }, { duration: Math.min(600, made.round), loop: 'repeat', objects: [made.mesh] }); return made.mesh;
  };
  /** Buildings, streets, rooms and what stands in them, from their descriptions (places/): each comes back as one assembly, with the places on it that other things can be put. */
  private placed: Places | null = null;
  private get places(): Places { return (this.placed ??= makePlaces({ part: (id, g, m, o) => this.part(id, g, m, o), assembly: (id, parts) => this.assembly(id, parts), scene: this.arm.scene, seed: this.arm.seed, floating: (id, why) => { this.arm.allow.floating(id, why); }, overlap: (a, b, why) => { this.arm.allow.overlap(a, b, why); }, detached: (id, why) => { this.arm.allow.detached(id, why); }, decal: m => { const on = this.arm.scene.getObjectByName('land'); if (on) this.arm.decal(m, on); }, note: t => { this.arm.notes.push(t); }, heightOn, lands: () => { const l: THREE.Mesh[] = []; this.arm.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !HORIZON.has(m) && (m.name === 'land' || provenance(m.geometry)?.op === 'terrain')) l.push(m); }); return l; }, time: () => this.outdoor?.time ?? null, renderer: this.arm.renderer, camera: (name, c) => { this.arm.camera(name, c); }, cameras: this.arm.cameras, backdrop: m => { this.arm.backdrop(m); }, outside: (id, why) => { this.arm.allow.outside(id, why); },
    indoors: () => { const gone: string[] = []; if (this.outdoor) { removeOutdoor(this.arm, this.outdoor); this.outdoor = null; this.exposures.length = 0; gone.push('look.outdoor'); } const land = this.arm.scene.getObjectByName('land'); if (land && HORIZON.has(land)) { land.removeFromParent(); this.ids.delete('land'); } if (this.shots.length) { const c = this.arm.cameras.get('hero')?.camera, own = this.shots.some(s => s.camera === c); for (const s of this.shots) this.arm.cameras.delete(s.name); gone.push(`shot "${this.shots[0].name}"`); this.shots.length = 0; if (!own && c) this.arm.camera('hero', c); } return gone; }, shots: () => this.shots, shape: this.arm.shape, snowy: () => this.whitened || this.groundKind === 'snow', said: () => this.said, pictured: () => this.ofPicture, sandy: () => this.groundKind === 'sand' || /sand|dune|desert/.test(JSON.stringify(this.coverSaid ?? '')), smoke: (id, g) => this.smoke(id, g as SmokeSpec), water: (x, z) => !!this.natureInstance?.waterAt(x, z), flow: () => this.natureInstance?.flow() ?? null, gone: m => { m.removeFromParent(); this.ids.delete(m.name); m.geometry?.dispose(); }, unname: id => { this.ids.delete(id); }, aloft: () => { this.high = true; const land = this.arm.scene.getObjectByName('land'); if (land && HORIZON.has(land)) { land.removeFromParent(); this.ids.delete('land'); } }, outdoors: o => { if (!this.outdoor) { const dull = o.weather !== 'clear'; this.look.outdoor({ time: (dull && o.time === 'day' ? 'overcast' : o.time) as never, clouds: dull ? 0.9 : 0.25, haze: 0.12, ground: 'grass', ...(o.time === 'day' ? { sun: { azimuth: -52, elevation: 40 } } : {}) } as OutdoorOptions); } }, animate: (name, fn, o) => { this.motion.animate(name, fn, o); }, pivot: id => { const g = new THREE.Group(); g.name = this.takeId(id); this.arm.scene.add(g); return g; }, named: (o, id) => { this.ids.delete(o.name); o.name = this.takeId(id); }, carry: (o, by) => this.carryBy(o, by), room: (id, spec) => { this.room(id, spec); }, tied: o => this.joints.some(j => j.child === o || j.parent === o), vehicle: (id, g) => this.vehicle(id, g as VehicleSpec), trees: (id, g) => this.nature.trees(id, g as TreesSpec) })); }
  /** Its place in the room as the room counts, wherever the program counts from (places/frame.ts). */
  private counted<S extends object>(spec: S): S { const g = spec as { at?: unknown; on?: unknown; in?: unknown }, p = Array.isArray(g.at) && g.on === undefined && g.in === undefined && (g.at.length === 2 || g.at.length === 3) && g.at.every(v => typeof v === 'number' && Number.isFinite(v)) ? g.at as number[] : null, by = p && this.placed ? this.placed.counted([[p[0], p[p.length - 1]]]) : null; return by && (by[0] || by[1]) ? { ...spec, at: p!.map((v, i) => v + (i === 0 ? by[0] : i === p!.length - 1 ? by[1] : 0)) } : spec; }
  /** What is put into a street that is there goes where there is room for it (places/town.ts). Gives the description back with its place put right, without the words the makers do not know. */
  private sited<S extends object>(kind: string, id: string, spec: S, size: [number, number, number]): S {
    if (!spec || typeof spec !== 'object') return spec; if (/^(human|body)$/.test(kind)) spec = this.counted(spec); const g = spec as Record<string, unknown>, put = this.placed?.sited({ kind, name: normalId(id), where: `${kind} "${id}"`, size }, g) ?? null, named = g.in !== undefined || g.street !== undefined; if (!put && !named) return spec;
    const { in: _i, street: _s, along: _a, side: _d, ...rest } = g; void _i; void _s; void _a; void _d; if (put && typeof rest.on === 'string' && this.placed?.isStreet(rest.on as string)) delete rest.on; return { ...rest, ...(put ? { at: put.at, ...(put.facing === undefined ? {} : { facing: put.facing }) } : {}) } as S;
  }
  building: Places['building'] = (id, spec) => {
    // A "building" half a metre wide is a box, a crate, a kennel: a thing, of what its walls were to be of.
    const g = (spec ?? {}) as { width?: unknown; depth?: unknown; height?: unknown; at?: unknown; facing?: unknown; on?: unknown; walls?: { made?: unknown; color?: unknown } | string }, n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : NaN), w = n(g.width), d = n(g.depth), h = n(g.height);
    if (w < 1.3 && h < 1.4 && !(d >= 1.3)) { const walls = g.walls && typeof g.walls === 'object' ? g.walls : { made: g.walls }, made = String(walls.made ?? 'boards'), of = /board|batten|log|shingle|frame|wood/i.test(made) ? 'worn pine' : /metal/i.test(made) ? 'painted steel' : /glass/i.test(made) ? 'glass' : /plaster|concrete|adobe/i.test(made) ? 'plaster' : 'stone', at = asPoint(g.at, 2); mended(`building("${id}"): ${brief(w)} m wide it is no building; thing() makes it, a box of ${of}`);
      return this.thing(id, { ...(at ? { at: at.length === 2 ? [at[0], 0, at[1]] : at } : {}), ...(typeof g.facing === 'number' ? { facing: g.facing } : {}), ...(g.on !== undefined ? { on: g.on } : {}), parts: [{ part: 'case', id: 'box', size: [w, h, d > 0 ? d : w], corner: 0.01, material: of, ...(walls.color !== undefined ? { color: walls.color } : {}) }] } as unknown as ThingSpec) as unknown as ReturnType<Places['building']>; }
    // A tower that carries an arm with a hook is a crane: a machine, which vehicle() makes.
    { const o = (spec ?? {}) as Record<string, unknown>, up = ([] as unknown[]).concat(o.towers ?? o.tower ?? []).find((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !!(x as { arm?: unknown }).arm), arm = (up?.arm ?? o.arm) as Record<string, unknown> | undefined, named = /crane/i.test(`${id} ${String(o.kind ?? '')}`); if (arm && typeof arm === 'object' || (named && /tower/i.test(`${id} ${String(o.kind ?? '')}`))) { const walls = (up?.walls ?? o.walls) as { color?: unknown } | undefined, high = n(up?.height) || n(o.height), at = asPoint(g.at, 2); mended(`building("${id}"): a tower crane is a machine; vehicle({ kind: 'tower crane', height, arm: { boom, raise, drop, tool: 'hook' } }) makes it`); return this.vehicle(id, { kind: 'tower crane', ...(high > 3 ? { height: high } : {}), ...(arm ? { arm } : {}), ...(walls && typeof walls === 'object' && walls.color !== undefined ? { paint: walls.color } : {}), ...(at ? { at: at.length === 2 ? [at[0], 0, at[1]] : at } : {}), ...(typeof g.facing === 'number' ? { facing: g.facing } : {}) } as unknown as VehicleSpec) as unknown as ReturnType<Places['building']>; } }
    return this.together('subject', () => this.places.building(id, spec));
  };
  street: Places['street'] = (id, spec) => this.bringing('street', () => this.together('subject', () => this.places.street(id, spec)));
  fence: Places['fence'] = (id, spec) => this.together('setting', () => this.places.fence(id, spec));
  way: Places['way'] = (id, spec) => this.together('setting', () => this.places.way(id, spec));
  stairs: Places['stairs'] = (id, spec) => this.together('setting', () => this.places.stairs(id, spec));
  basin: Places['basin'] = (id, spec) => this.together('setting', () => this.places.basin(id, spec));
  monument: Places['monument'] = (id, spec) => this.together('subject', () => this.places.monument(id, spec));
  room: Places['room'] = (id, spec) => { const was = this.lined, made = this.bringing('room', () => this.together('setting', () => this.places.room(id, spec))); if (this.placed?.glazed()) this.lined = was; return made; };
  seat: Places['seat'] = (id, spec) => this.together('setting', () => this.places.seat(id, spec));
  table: Places['table'] = (id, spec) => {
    // table('throne', { kind: 'stool' }): what is called a stool, or is a drummer's throne, is sat on.
    const kind = String((spec as { kind?: unknown } | undefined)?.kind ?? ''), name = String(id).toLowerCase(); if (/^\s*(\w+[ -])?(stool|chair|bench|throne|seat|pouffe|armchair)\s*$/i.test(kind) || (!kind && /(^|[-_ ])(stool|throne|chair)$/.test(name))) { mended(`table "${name.slice(0, 40)}": ${kind ? `a ${kind.trim()}` : 'by its name it'} is something to sit on; it is made with seat()`); return (this.seat as (id: string, spec: unknown) => ReturnType<Places['table']>)(id, { ...(spec as object), kind: kind || 'stool' }); }
    return this.together('setting', () => this.places.table(id, spec));
  };
  shelf: Places['shelf'] = (id, spec) => this.together('setting', () => this.places.shelf(id, spec));
  bed: Places['bed'] = (id, spec) => this.together('setting', () => this.places.bed(id, spec));
  lamp: Places['lamp'] = (id, spec) => this.together('setting', () => this.places.lamp(id, spec));
  rug: Places['rug'] = (id, spec) => this.together('setting', () => this.places.rug(id, spec));
  hanging: Places['hanging'] = (id, spec) => this.together('setting', () => this.places.hanging(id, spec));
  potted: Places['potted'] = (id, spec) => this.together('setting', () => this.places.potted(id, spec));
  /** Something made, put together from parts by their names and places: vessels, cases, castings, and what is fitted to them (things/thing.ts). */
  thing = (id: string, spec: ThingSpec = {}): THREE.Group & { places: Record<string, [number, number, number]>; moves: Record<string, THREE.Group> } => {
    // Somebody, or an animal, asked for as a thing without any parts is meant as what it is.
    if (!Array.isArray((spec as { parts?: unknown } | null)?.parts)) { const n = String(id).toLowerCase().replace(/[^a-z]+/g, ' ').trim(), who = /\b(man|woman|boy|girl|child|kid|person|lady|gentleman|baby|chef|nurse|farmer|soldier|figure)$/.test(n), what = /\b(dog|cat|cow|sheep|goat|pig|rabbit|deer|bear|wolf|mouse|squirrel|elephant|lion|tiger)$/.test(n); if (who || what) { mended(`thing "${String(id).slice(0, 30)}": it lives; ${who ? 'human()' : 'body()'} makes it`); const { material: _m, metal: _t, wear: _w, ...rest } = (spec ?? {}) as Record<string, unknown>; void _m; void _t; void _w; const made = who ? this.human(id, { ...(/\b(boy|girl|child|kid)$/.test(n) ? { age: 8 } : {}), ...rest } as never) : this.body(id, rest as never); return Object.assign(made as unknown as THREE.Group & { places: Record<string, [number, number, number]> }, { moves: {} }); } }
    // A face, arms and legs, a cape: put on whatever its parts make, once they are made (life/lively.ts).
    { const g = spec as Record<string, unknown> | null; if (g && typeof g === 'object' && (g.face !== undefined || g.expression !== undefined || (g.arms !== undefined && g.legs !== undefined)) && LifeDoor.isLively(g)) { const { face, expression, arms, legs, cape, hold, look, pose, ...rest } = g, made = this.thing(id, rest as ThingSpec); this.enliven(made, String(id), { face, expression, arms, legs, cape, hold, look, pose, facing: g.facing }); return made; } }
    const known = (this.placed ?? (byAnother(String(id)) ? this.places : null))?.instead(String(id), spec as Record<string, unknown>); if (known) return Object.assign(this.together('setting', known), { moves: {} }); const air = (spec as { air?: unknown } | null)?.air === true, move = (spec as { move?: unknown } | null)?.move, built = thing(String(id), air || move !== undefined ? { ...this.bare(spec), ...(air ? { air } : {}), ...(move !== undefined ? { move } : {}) } as ThingSpec : this.bare(spec), { form: (m, o) => this.geo.form(m, o), seed: this.arm.seed }), made = this.standing(id, built, air, 'thing', spec); if (built.held) made.userData.armatureHow = { ...built.held, grip: new THREE.Vector3(...built.held.grip).applyMatrix4(built.m).toArray() }; /* whoever takes it asks it how; where it stands is known by now */ made.userData.armatureSizes = built.sizes; if (built.sheer) made.userData.armatureSheer = built.sheer; if (air) this.arm.allow.floating(made, 'said to be in the air'); else this.loose.push(made); this.setOff(id, 'thing', made, spec); return made; };
  /** Whatever goes on wheels, from its measures, its side line, its wheels and what it carries (things/vehicle.ts). */
  vehicle = (id: string, spec: VehicleSpec = {}) => {
    // The great wheel of a fair goes round, but nowhere: it is built.
    { const g = (spec && typeof spec === 'object' ? spec : {}) as Record<string, unknown>; if (/\b(ferris|big|giant|observation|panoramic)[ -]?wheel\b/i.test(`${String(id).replace(/[-_]/g, ' ')} ${String(g.kind ?? '')}`)) { mended(`vehicle "${id}": a big wheel is built, building('${id}', { height: 24 }); it is made so`); return this.building(id, { ...(Array.isArray(g.at) ? { at: g.at } : {}), ...(typeof g.facing === 'number' ? { facing: g.facing } : {}), ...(typeof g.height === 'number' ? { height: g.height } : typeof g.length === 'number' ? { height: g.length } : {}), ...(g.paint !== undefined ? { color: g.paint } : {}), ...(g.second !== undefined ? { colors: [g.second] } : {}), kind: 'big wheel', ...(g.move !== undefined || g.moves !== undefined ? { moves: g.moves ?? true } : {}) } as never) as never; } }
    // A train that goes runs on a line laid along its way, and not on a piece of its own that it leaves.
    const goes = !!(spec as { move?: unknown } | null)?.move, g = this.railed(spec), laid = goes && g === spec && (spec as { rails?: unknown }).rails !== false, off = laid ? { ...spec, lay: true } : spec, lent = { form: (m: Parameters<Geo['form']>[0], o?: Parameters<Geo['form']>[1]) => this.geo.form(m, o), seed: this.arm.seed }, make = (name: string, s: Record<string, unknown>): Built => vehicle(name, this.bare(s) as VehicleSpec, lent), own = (g && typeof g === 'object' ? g : {}) as Record<string, unknown>, put = (name: string, b: Built, s: object | null) => this.standing(name, b, false, 'vehicle', s && g !== spec ? { ...s, rails: true } : s), dir = (b: Built): THREE.Vector3 => new THREE.Vector3().setFromMatrixColumn(b.m, 2).setY(0).normalize(), way = (b: Built): number => THREE.MathUtils.radToDeg(Math.atan2(b.m.elements[8], b.m.elements[10]));
    // One behind the other, hook to hook: what is pulled is made first, so that the rails under what pulls it reach to the end of the line.
    const every = pullsOf(String(id), own), flank = every.filter(s => s.side === 'left' || s.side === 'right').slice(0, 2), pulls = every.filter(s => !flank.includes(s)).map(({ side: _s, ...s }) => { void _s; return s as Record<string, unknown>; }), names = pulls.map((s, i) => String(s.id ?? `${String(s.kind ?? 'behind').trim().split(/\s+/).pop()!.replace(/[^a-z]+/gi, '-')}${pulls.length > 1 ? `-${i + 1}` : ''}`)), long = (b: Built): number => (b.hitch ? b.hitch.front - b.hitch.back : 0), behind = pulls.map((s, i) => { const { id: _n, ...rest } = s; void _n; return make(names[i], { ...rest, at: [0, 0, 0], facing: own.facing, stand: false, rails: false }); });
    const total = behind.reduce((s, b) => s + long(b), 0), own1 = flank.length ? { ...own, stand: false } : own, first = make(String(id), behind.length && own.rails !== false ? { ...own1, ...(own.rails === undefined || own.rails === true ? { rails: undefined } : {}), ...(behind[0].hitch?.rail ? { rails: laid ? false : { behind: total + 0.9 } } : { hitched: behind[0].hitch?.y ?? 0.4 }) } : laid ? { ...own1, rails: false } : own1);
    const after = (h: Built, tail: number, b: Built): number => { const e = h.m.elements, d = dir(h), at = tail - (b.hitch?.front ?? 0), was = b.m.elements[13]; b.m.makeRotationY(THREE.MathUtils.degToRad(way(h))).setPosition(e[12] + d.x * at, was, e[14] + d.z * at); return at + (b.hitch?.back ?? 0); };
    if (!behind.length && first.hitch?.follows && !this.placed) { // Set down in line with something that pulls: it is coupled to it, and not in it, nor before it.
      const e = first.m.elements, mine = first.hitch, near = this.rolling.find(r => { const h = r.built.m.elements, d = dir(r.built), x = e[12] - h[12], z = e[14] - h[14], along = x * d.x + z * d.z, side = Math.abs(x * d.z - z * d.x), turned = Math.abs(((way(first) - way(r.built)) % 180 + 270) % 180 - 90); return r.rail === mine.rail && side < 1.6 && turned < 16 && along < r.front + mine.front - mine.back + 5 && along > r.tail - (mine.front - mine.back) - 5; });
      if (near) { const b = make(String(id), { ...own, facing: way(near.built), stand: false, ...(mine.rail ? { rails: { ahead: -near.over, behind: near.over } } : {}) }), was = new THREE.Vector3(e[12], 0, e[14]); near.tail = after(near.built, near.tail, b); const to = b.m.elements, far = Math.hypot(to[12] - was.x, to[14] - was.z); if (far > 0.35) mended(`vehicle "${id}" is coupled behind "${near.id}": it was ${brief(far)} m from there; tows: [...] on what pulls it says so in a word`); const made = put(String(id), b, null); this.arm.allow.overlap(made, near.group, 'they are coupled'); this.setOff(id, 'vehicle', made, spec); return made; }
    }
    const head = put(String(id), first, g !== spec ? g : spec);
    // Beside it, a wheel at the outer side and its own frame fixed to the other's: it goes wherever that goes.
    const beside = flank.map((s, i) => { const { id: n0, side, ...rest } = s as Record<string, unknown>, e = side === 'left' ? 1 : -1, name = String(n0 ?? `${String(s.kind ?? 'beside').replace(/[^a-z]+/gi, '-')}${flank.length > 1 ? `-${i + 1}` : ''}`), a = first.flank ?? { half: 0.5, rear: 0 }, gap = 0.12, b = make(name, { ...rest, flanked: { side: e, reach: gap + a.half * 0.8 }, at: [0, 0, 0], facing: own.facing, stand: false, rails: false }), q = b.flank ?? { half: 0.4, rear: 0 }, m0 = first.m.elements, d = dir(first), l = new THREE.Vector3(d.z, 0, -d.x), x = e * (a.half + gap + q.half), z = a.rear - q.rear + 0.12, y = b.m.elements[13]; b.m.makeRotationY(THREE.MathUtils.degToRad(way(first))).setPosition(m0[12] + l.x * x + d.x * z, y, m0[14] + l.z * x + d.z * z); const made = put(name, b, null); this.arm.allow.overlap(head, made, 'they are coupled'); return { name, made }; });
    if (beside.length && !behind.length) { const line = this.assembly(`${normalId(id)}-together`, [head, ...beside.map(b => b.made)]); this.whole(line, way(first), false, null); line.userData.armatureRest = head.userData.armatureRest; const whole = Object.assign(line, { places: head.places, moves: { ...head.moves, ...Object.fromEntries(beside.flatMap(b => Object.entries(b.made.moves).map(([k, g]) => [k.replace(/^([a-z]+)/, `$1-${b.name}`), g]))) } }); this.setOff(id, 'vehicle', whole, off); return whole; }
    if (!first.hitch || first.hitch.follows) { this.setOff(id, 'vehicle', head, off); return head; } this.rolling.push({ id: String(id), built: first, group: head, front: first.hitch.front, tail: first.hitch.back, rail: first.hitch.rail, over: Math.min(1.2, (first.hitch.front - first.hitch.back) * 0.08) }); if (!behind.length) { this.setOff(id, 'vehicle', head, off); return head; }
    let tail = first.hitch.back; const all = [head, ...behind.map((b, i) => { tail = after(first, tail, b); return put(names[i], b, null); }), ...beside.map(b => b.made)]; for (let i = 1; i <= behind.length; i++) this.arm.allow.overlap(all[i - 1], all[i], 'they are coupled'); const line = this.assembly(`${normalId(id)}-in-line`, all); this.whole(line, way(first), false, null); line.userData.armatureRest = head.userData.armatureRest;
    // Every wheel of the line rolls with it, each under a name of its own.
    const wheels = Object.fromEntries(all.slice(1).flatMap((v, i) => Object.entries(v.moves).map(([k, g]) => [k.replace(/^([a-z]+)/, `$1-${names[i] ?? beside[i - behind.length].name}`), g]))), whole = Object.assign(line, { places: head.places, moves: { ...head.moves, ...wheels } }); this.setOff(id, 'vehicle', whole, off); return whole;
  };
  /** Whatever pulls, as it was put down, and how far back what it pulls reaches by now. */
  private rolling: { id: string; built: Built; group: THREE.Group; front: number; tail: number; rail: boolean; over: number }[] = [];
  /** A tram put into a street runs on the rails in its road, which are laid if there were none, and not on some of its own. */
  private railed(spec: VehicleSpec): VehicleSpec { const g = spec && typeof spec === 'object' ? spec as Record<string, unknown> : {}, wheels = [g.wheels, ...(Array.isArray(g.axles) ? g.axles : [])].map(w => (w && typeof w === 'object' ? (w as { rim?: unknown }).rim : w)); if (!this.placed || !wheels.includes('rail')) return spec; const r = this.placed.railsFor(g); return r ? { ...spec, rails: false, track: r.gauge + 0.06, ...(Array.isArray(g.axles) ? { axles: g.axles.map(a => (a && typeof a === 'object' ? { ...a, track: r.gauge + 0.06 } : a)) } : {}) } as VehicleSpec : spec; }
  /** Without the words that say where in a street it goes. */
  private bare<S>(spec: S): S { if (!spec || typeof spec !== 'object' || !('in' in spec || 'street' in spec || 'air' in spec || 'move' in spec)) return spec; const { in: _i, street: _s, along: _a, side: _d, air: _f, move: _m, ...rest } = spec as Record<string, unknown>; void _i; void _s; void _a; void _d; void _f; void _m; return rest as S; }
  /** Whatever floats, from its hull, its houses and its rig (things/boat.ts): afloat where there is water, on chocks where there is none. */
  boat = (id: string, spec: BoatSpec = {}) => {
    const g0 = spec && typeof spec === 'object' ? spec : typeof spec === 'string' ? { kind: spec } : {}, spot = Array.isArray(g0.at) ? (g0.at as unknown[]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v)) : [], sea = this.wet() ?? (g0.afloat !== false && this.openWater() ? this.wet() : null);
    // A small open boat that is put on dry land beside the water has been drawn up there: it lies on its side with its oars in it.
    const up = g0.afloat === undefined && (g0 as { beached?: unknown }).beached === undefined && spot.length > 1 && !!sea?.settled && sea.waters.level(spot[0], spot[2] ?? spot[1]) === null && draggedUp(String(id), g0 as Record<string, unknown>), g: BoatSpec = up ? { ...g0, beached: true } as BoatSpec : g0, dry = !!(g as { beached?: unknown }).beached, wet = g.afloat !== false && !dry && !!sea, b = boat(String(id), this.bare(g), { form: (m, o) => this.geo.form(m, o), seed: this.arm.seed }, wet || g.afloat === true), made = this.standing(id, b, wet || g.afloat === true, 'boat', g), e = b.m.elements, q = b.hulk!;
    if (dry) this.beds.push({ of: made, deep: Math.max(0.03, Math.min(0.08, 0.013 * q.long)) }); this.craft.push({ of: made, name: `boat "${id}"`, hulk: { x: e[12], z: e[14], facing: THREE.MathUtils.radToDeg(Math.atan2(e[8], e[10])), long: q.long, beam: q.beam, draft: q.draft }, y: e[13], ashore: q.dry && g.afloat !== false && !dry, chocks: made.moves.chocks, said: g.at !== undefined }); if (wet && this.natureInstance?.water()) this.natureInstance.float(this.craft[this.craft.length - 1]); this.setOff(id, 'boat', made, g); return made;
  };
  /** Boats that were dragged up: their weight beds them in the sand or the grass they lie on by a hand's breadth, and there they lie still. */
  private readonly beds: { of: THREE.Group; deep: number }[] = [];
  private bedIn(): void { if (this.natureInstance?.landed) for (const { of, deep } of this.beds.splice(0)) if (of.parent) { shift(of, new THREE.Vector3(0, -deep, 0)); for (const p of Object.values((of as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(p) && p.length === 3) p[1] -= deep; of.updateMatrixWorld(true); } }
  /** Boats, and where each lies: one made before there was any water stands on chocks until there is. */
  private readonly craft: { of: THREE.Group; name: string; hulk: Hulk; y: number; ashore: boolean; chocks: THREE.Group | undefined; said: boolean }[] = [];
  /** The water there is to float in: of the land, or a part of the scene that has the look of water. */
  private wet(): { waters: Waters; level: number | null; settled: boolean; reach: number } | null {
    const land = this.natureInstance?.water(); if (land) return { ...land, reach: 260 }; const own = new Set(this.craft.map(c => c.of as THREE.Object3D)), w = watersOf(this.arm.scene, o => { if (isBackdropMesh(o as THREE.Mesh) || SCATTER.has(o)) return true; for (let p: THREE.Object3D | null = o; p; p = p.parent) if (own.has(p)) return true; return false; }); return w ? { ...w, level: null, settled: true } : null;
  }
  /** Where in the water a hull goes that was wanted at a place: there, if it can lie there, or the nearest place where it can. */
  private berthed(name: string, h: Hulk, y: number, said: boolean): { x: number; y: number; z: number } | null {
    const w = this.wet(); if (!w) return null; if (!w.settled && w.level !== null) { if (said && Math.abs(w.level - y) > 0.05) mended(`${name}: at says ${brief(y)} m, and the water of the land stands at ${brief(w.level)} m; it lies in it`); return { x: h.x, y: w.level, z: h.z }; }
    const to = berth(w.waters, h, w.reach); if (!to) { const l = w.waters.level(h.x, h.z); mended(`${name}: there is no water here with room and depth for a hull of ${brief(h.long)} by ${brief(h.beam)} m that lies ${brief(h.draft)} m deep${l === null ? '' : '; it lies as deep as it can'}`); return l === null ? null : { x: h.x, y: l, z: h.z }; }
    const far = Math.hypot(to.x - h.x, to.z - h.z); if (far > 0.3) mended(`${name} was put at [${brief(h.x)}, ${brief(h.z)}], where there is no water it can lie in; it lies in the water at [${brief(to.x)}, ${brief(to.y)}, ${brief(to.z)}]`); else if (said && Math.abs(to.y - y) > 0.05) mended(`${name}: at says ${brief(y)} m, and the water stands at ${brief(to.y)} m; it lies in it`); return to;
  }
  /** Boats that were made before the water was: the chocks go, and each goes to where it can lie. */
  private launch(): void {
    for (const c of this.craft) { if (!c.ashore || !c.of.parent) continue; const to = this.berthed(c.name, c.hulk, c.y, false); if (!to) continue; c.ashore = false; if (c.chocks) { c.chocks.traverse(o => { if ((o as THREE.Mesh).isMesh) { this.ids.delete(o.name); this.fixed.delete(o as THREE.Mesh); } }); c.chocks.removeFromParent(); }
      c.of.position.x += to.x - c.hulk.x; c.of.position.y += to.y - c.y; c.of.position.z += to.z - c.hulk.z; c.hulk.x = to.x; c.hulk.z = to.z; c.y = to.y; c.of.updateMatrixWorld(true); if (this.natureInstance?.water()) this.natureInstance.float(c); this.arm.allow.floating(c.of as THREE.Group, 'its hull lies in the water, which bears it'); }
  }
  /** Whatever flies on wings (things/aircraft.ts): on its wheels or floats, or with `flying`, so many metres up. */
  aircraft = (id: string, spec: AircraftSpec = {}) => { const made = this.standing(id, aircraft(String(id), this.bare(spec), { form: (m, o) => this.geo.form(m, o), seed: this.arm.seed }), !!spec?.flying, 'aircraft', spec); if (spec?.flying) this.arm.allow.floating(made, 'it flies'); this.setOff(id, 'aircraft', made, spec); return made; };
  /** Has what was put together from parts do what it does (going.ts): a car drives over the ground, a boat rocks, an aircraft flies, a disc turns. Whoever sits in it and
   * whatever lies on it goes along, and the camera and the haze are told of all the places it goes to. */
  private setOff(id: string, kind: 'vehicle' | 'boat' | 'aircraft' | 'thing', made: THREE.Group & { places: Record<string, [number, number, number]>; moves: Record<string, THREE.Group> }, spec: object): void { this.askedAs.set(made, { call: kind, id: String(id), spec: { ...(spec && typeof spec === 'object' ? spec : {}) } });
    const asked = (spec as { move?: unknown } | null)?.move, rest = made.userData.armatureRest as THREE.Matrix4 | undefined, where = `${kind} "${String(id).slice(0, 30)}"`, motion = `${normalId(id)}-goes`; if (!asked || !rest || !(['string', 'object'].includes(typeof asked) || asked === true)) return; if (kind === 'vehicle') offStand(made); made.updateMatrixWorld(true);
    if (kind === 'thing') { const w = typeof asked === 'object' ? partsGo(where, asked as Record<string, unknown>, made.moves, made.userData.armatureAxes as ReadonlyMap<string, THREE.Vector3> | undefined, rest) : partsGo(where, Object.fromEntries(Object.keys(made.moves).map(k => [k, 20])), made.moves, made.userData.armatureAxes as ReadonlyMap<string, THREE.Vector3> | undefined, rest); if (w) { this.motion.animate(motion, t => w.at(t), { duration: w.seconds, loop: 'repeat', objects: w.objects }); /* who sits on a seat that swings swings with it */ for (const g of new Set(w.objects)) this.motion.carry(g, () => this.onPart(made, g)); } return; }
    const inv = rest.clone().invert(), box = new THREE.Box3(), one = new THREE.Box3(), M = new THREE.Matrix4(); made.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(one.copy(m.geometry.boundingBox!).applyMatrix4(M.multiplyMatrices(inv, m.matrixWorld))); }); if (box.isEmpty()) return;
    const s = box.getSize(new THREE.Vector3()), g = spec as Record<string, unknown>, word = `${typeof g.kind === 'string' ? g.kind : ''} ${id}`.toLowerCase().replace(/[-_]+/g, ' '), rim = [g.wheels, ...(Array.isArray(g.axles) ? g.axles : [])].map(w => (w && typeof w === 'object' ? (w as { rim?: unknown }).rim : w)), waves = (this.natureInstance?.ground as { water?: { waves?: number } | null } | undefined)?.water?.waves, craft = { long: s.z, wide: s.x, tall: s.y, rest, moves: made.moves, word, rails: rim.includes('rail') || (/loco|\btrain|tram\b|tramcar|railcar|railway|metro|subway|tender|diesel|steam engine/.test(word) && !/fire|traction|\broad|bus\b/.test(word)), waves: (this.natureInstance?.ground as { open?: boolean } | undefined)?.open ? 0 /* the swell itself bears it (nature/site.ts) */ : typeof waves === 'number' ? waves : undefined, ridden: () => riders > 0 }; let riders = 0;
    const w = kind === 'vehicle' ? vehicleGoes(where, asked as never, craft) : kind === 'boat' ? boatGoes(where, asked as never, craft) : aircraftGoes(where, asked as never, { ...craft, flying: !!g.flying }), G0 = made.matrixWorld.clone(), back = inv.clone().multiply(G0), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), tip = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
    // How high the ground is under its front and its back wheels, all along the way: felt for once, when everything is laid.
    let felt: [number, number][] | null = null; const y0 = new THREE.Vector3().setFromMatrixPosition(rest).y, put = (t: number): void => {
      w.root(t, P, Q); if (felt && w.feet) { const u = w.loop ? (((t / w.seconds) % 1) + 1) % 1 : Math.max(0, Math.min(1, t / w.seconds)), k = u * (felt.length - 1), i = Math.min(felt.length - 2, Math.floor(k)), f = k - i, a = felt[i][0] + (felt[i + 1][0] - felt[i][0]) * f, b = felt[i][1] + (felt[i + 1][1] - felt[i][1]) * f, [z1, z0] = w.feet; P.y = b + ((0 - z0) / (z1 - z0)) * (a - b); Q.multiply(tip.setFromAxisAngle(X, -Math.atan2(a - b, z1 - z0))); }
      M.compose(P, Q, S).multiply(back).decompose(made.position, made.quaternion, made.scale); w.parts(t);
    };
    const lay = (): void => { if (!w.way || !w.feet) return; const load = this.ridersOf(made), aboard0 = (m: THREE.Mesh): boolean => load.some(q => { let own = false; q.traverse(x => { own ||= x === m; }); return own; }), under = this.underneath(null, y0, s.y, made, aboard0) /* what it carries is no ground under its wheels */, n = Math.min(120, Math.max(24, Math.ceil(w.way.length / 1.5))), L = new THREE.Vector3(), l: ([number, number] | null)[] = []; felt = null; for (let i = 0; i <= n; i++) { w.root((w.seconds * i) / n * (w.loop ? 1 : 0.99999), P, Q); const h = w.feet.map(z => { const x = w.half ?? 0, at = (d: number): number | null => { L.set(d, 0, z).applyQuaternion(Q).add(P); return under(L.x, L.z, y0); }, side = (e: number): number | null => { const l = (craft.rails ? [-0.03, 0, 0.03] : [0]).map(d => at(e * x + d)).filter((v): v is number => v !== null); return l.length ? Math.max(...l) : null; }, a = side(1), b = x > 0.05 ? side(-1) : a; return a === null ? b : b === null ? a : (a + b) / 2; }); l.push(h[0] === null || h[1] === null ? null : [h[0], h[1]]); } let last = l.find(v => v !== null) ?? null; if (!last) return; const f = l.map(v => (last = v ?? last!)), at = (i: number) => f[w.loop ? (i + n) % n : Math.max(0, Math.min(n, i))]; // Who is aboard is found before it is lifted: three metres up a hill nobody was in it any more.
      const aboard = load, before = made.matrixWorld.clone().invert(); felt = f.map((v, i) => [0, 1].map(k => (at(i - 1)[k] + 2 * v[k] + at(i + 1)[k]) / 4) as [number, number]); put(0); made.updateMatrixWorld(true); const by = made.matrixWorld.clone().multiply(before); for (const r of aboard) { r.applyMatrix4(by); r.updateMatrixWorld(true); } };
    made.userData.armatureGoes = true; made.userData.armaturePivot = new THREE.Vector3().applyMatrix4(back.clone().invert());
    // It is where it begins from now on, and what is put on it later is put on it there.
    put(0); made.updateMatrixWorld(true); const by = made.matrixWorld.clone().multiply(G0.clone().invert()), v = new THREE.Vector3(); for (const k of Object.keys(made.places)) made.places[k] = v.set(...made.places[k]).applyMatrix4(by).toArray() as [number, number, number];
    if (w.way) {
      const way: THREE.Vector3[] = [], turns: THREE.Vector3[] = [], first = new THREE.Vector3(); for (let i = 0; i <= 24; i++) { w.root((w.seconds * i) / 24 * (w.loop ? 1 : 0.99999), P, Q); M.compose(P, Q, S); if (!i) first.copy(P); for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) { const c = new THREE.Vector3(x, y, z).applyMatrix4(M); way.push(c); turns.push(c.clone().sub(P).add(first)); } } made.userData.armatureWay = way; made.userData.armatureTurns = turns;
      w.root(0, P, Q); v.set(0, 0, 1).applyQuaternion(Q); made.userData.armatureHeads = made.userData.armatureFacing = THREE.MathUtils.radToDeg(Math.atan2(v.x, v.z)); if (w.feet) { this.putDown.push({ group: made, again: lay }); this.feels.push(lay); }
      if (craft.rails && (spec as { lay?: unknown }).lay) { const n = Math.min(40, Math.max(2, Math.ceil(w.way.length / 6))), line = Array.from({ length: n + 1 }, (_, i) => { const p = w.way!.at(i / n).p; return [p.x, p.z] as [number, number]; }); if (!w.loop) { const far = 2.5 * s.z + 12, end = (a: [number, number], b: [number, number]): [number, number] => { const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [a[0] + ((a[0] - b[0]) / l) * far, a[1] + ((a[1] - b[1]) / l) * far]; }; line.unshift(end(line[0], line[1])); line.push(end(line[line.length - 1], line[line.length - 2])); } this.way(`${id}-line`, { made: 'rails', width: Math.max(0.3, 2 * (w.half ?? 0.75) - 0.068), points: line } as never); }
    }
    // What goes on two wheels keeps itself upright as long as it goes.
    if (kind === 'vehicle' && !Object.keys(made.moves).some(k => /^wheel.*-(left|right)$/.test(k))) made.userData.armatureUpright = true;
    this.motion.carry(made, () => { const l = this.ridersOf(made); riders = l.length; return l; }); this.motion.animate(motion, put, { duration: w.seconds, loop: w.loop ? 'repeat' : 'once', objects: [made, ...Object.values(made.moves)] });
  }
  /** Who sits or stands on one part of a thing, and what lies on it: over it, and not with their feet on the ground beside it. */
  private onPart(whole: THREE.Object3D, part: THREE.Object3D): THREE.Object3D[] {
    const b = new THREE.Box3().setFromObject(part), c = new THREE.Box3(), m = new THREE.Vector3(), out = new Set<THREE.Object3D>(), low = new THREE.Box3().setFromObject(whole).min.y; if (b.isEmpty()) return []; for (const q of this.arm.scene.children) { if (q === whole || !WHOLE.has(q) || GROWN.has(q) || COUNTRY.has(q) || (KIN.has(q) && KIN.get(q) !== q) || c.setFromObject(q).isEmpty()) continue; const s = c.getSize(m).clone(), near = 0.32 * Math.min(1, s.y); c.getCenter(m); if (m.x < b.min.x - near || m.x > b.max.x + near || m.z < b.min.z - near || m.z > b.max.z + near || c.min.y > b.max.y + 0.05 || c.max.y < b.min.y + 0.03) continue; const on = String((this.askedAs.get(q)?.spec as { on?: unknown } | undefined)?.on ?? ''), named = on && normalId(on.split(' ')[0]) === whole.name; if (!named && c.min.y < low + 0.04) continue; out.add(q); for (const r of this.along(q)) if (r !== whole) out.add(r); }
    return [...out].filter(q => q.parent === this.arm.scene);
  }
  /** Who sits in something and what lies on it: whatever stands within its outline and not on the ground beside it. */
  private ridersOf(o: THREE.Object3D): THREE.Object3D[] {
    const b = new THREE.Box3().setFromObject(o), c = new THREE.Box3(), m = new THREE.Vector3(), out = this.along(o); for (const q of this.arm.scene.children) { if (q === o || out.has(q) || (!WHOLE.has(q) && !q.userData.armatureAir) || GROWN.has(q) || COUNTRY.has(q) || (KIN.has(q) && KIN.get(q) !== q)) continue; if (q.userData.armatureAir ? q.userData.armatureFrom === o : !c.setFromObject(q).isEmpty() && (c.getCenter(m), c.min.y > b.min.y + 0.03 && c.min.y < b.max.y + 0.1 && m.x > b.min.x && m.x < b.max.x && m.z > b.min.z && m.z < b.max.z && c.getSize(m).length() < 1.5 * b.getSize(new THREE.Vector3()).length())) { out.add(q); for (const r of this.along(q)) out.add(r); } }
    out.delete(o); return [...out].filter(q => q.parent === this.arm.scene);
  }
  /** What a maker hands over, as ordinary parts of one assembly; what turns by itself is a group about its own pivot, in `moves`. */
  private standing(id: string, b: Built, afloat = false, kind = '', spec: object | null = null): THREE.Group & { places: Record<string, [number, number, number]>; moves: Record<string, THREE.Group> } {
    // Its height given as where its middle is, as part() has it, left everything hanging in the air: it stands, unless something is there to hold it up.
    const box = new THREE.Box3(), one = new THREE.Box3(), own = new THREE.Box3(); for (const p of b.made) { const o = p.group ? b.pivots.get(p.group) : undefined; p.geometry.computeBoundingBox(); one.copy(p.geometry.boundingBox!); if (o) one.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(b.axles.get(p.group) ?? new THREE.Quaternion()).setPosition(o)); own.union(one); box.union(one.applyMatrix4(b.m)); }
    // In a room its place, or that of its parts, may be counted from another wall; what is long says so with both its ends.
    if (kind && spec && this.placed && !box.isEmpty() && (spec as { on?: unknown }).on === undefined && (spec as { in?: unknown }).in === undefined) { const c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).multiplyScalar(0.5), ex = Math.max(0, h.x - 0.5), ez = Math.max(0, h.z - 0.5), by = this.placed.counted(ex > 1.5 || ez > 1.5 ? [[c.x - ex, c.z - ez], [c.x + ex, c.z + ez]] : [[c.x, c.z]]); if (by[0] || by[1]) { const g = spec as { at?: unknown }, n = Array.isArray(g.at) ? g.at.map(Number) : null; b.m.premultiply(new THREE.Matrix4().makeTranslation(by[0], 0, by[1])); for (const k of Object.keys(b.places)) b.places[k] = [b.places[k][0] + by[0], b.places[k][1], b.places[k][2] + by[1]]; box.translate(new THREE.Vector3(by[0], 0, by[1])); if (n) spec = { ...spec, at: n.map((v, i) => v + (i === 0 ? by[0] : i === n.length - 1 ? by[1] : 0)) } as object; } }
    // What was put over a pad goes with the pad onto its roof.
    if (/^(aircraft|vehicle|thing)$/.test(kind) && spec && this.placed && !box.isEmpty()) { const c = box.getCenter(new THREE.Vector3()), by = this.placed.overPad(c.x, c.z, kind === 'aircraft'); if (by) { b.m.premultiply(new THREE.Matrix4().makeTranslation(...by)); for (const k of Object.keys(b.places)) b.places[k] = [b.places[k][0] + by[0], b.places[k][1] + by[1], b.places[k][2] + by[2]]; box.translate(new THREE.Vector3(...by)); const g = spec as { at?: unknown }, n = Array.isArray(g.at) ? g.at.map(Number) : null; if (n) spec = { ...spec, at: n.length > 2 ? [n[0] + by[0], n[1] + by[1], n[2] + by[2]] : [n[0] + by[0], by[1], n[1] + by[2]] } as object; } }
    // In a street it goes where there is room for it, and stands on the paving; what flies over one does not.
    if (kind && kind !== 'aircraft' && spec && this.placed && !own.isEmpty()) { const z = own.getSize(new THREE.Vector3()), was = spec as { at?: unknown; facing?: unknown }, put = this.sited(kind, id, spec, [z.x, z.y, z.z]) as { at?: unknown; facing?: unknown }; if (put !== spec && Array.isArray(put.at) && put.at !== was.at) { const at = put.at as [number, number, number], N = new THREE.Matrix4().makeRotationY(deg(typeof put.facing === 'number' ? put.facing : 0)).setPosition(at[0], at[1] - own.min.y, at[2]), go = N.clone().multiply(b.m.clone().invert()), v = new THREE.Vector3(); for (const k of Object.keys(b.places)) b.places[k] = v.set(...b.places[k]).applyMatrix4(go).toArray() as [number, number, number]; b.m.copy(N); box.copy(own).applyMatrix4(b.m); afloat = true; } }
    // A hull lies in the water: at its height, and where there is some.
    let berthed = false; if (b.hulk && !b.hulk.dry && spec) { const e = b.m.elements, was = [e[12], e[13], e[14]], said = Array.isArray((spec as { at?: unknown }).at) && !this.placed, to = this.berthed(`boat "${id}"`, { x: was[0], z: was[2], facing: THREE.MathUtils.radToDeg(Math.atan2(e[8], e[10])), long: b.hulk.long, beam: b.hulk.beam, draft: b.hulk.draft }, was[1], said); berthed = !!to; if (to) { b.m.premultiply(new THREE.Matrix4().makeTranslation(to.x - was[0], to.y - was[1], to.z - was[2])); for (const k of Object.keys(b.places)) b.places[k] = [b.places[k][0] + to.x - was[0], b.places[k][1] + to.y - was[1], b.places[k][2] + to.z - was[2]]; box.copy(own).applyMatrix4(b.m); } }
    // What goes on air or swims is on the water where the land is under it, and not on the bed of the sea.
    if (b.rides !== undefined && spec) { const c = box.getCenter(new THREE.Vector3()), w = this.natureInstance?.waterAt(c.x, c.z) ?? null, deep = this.outdoor?.sea?.top, sea = w ?? (typeof deep === 'number' ? { top: deep, bed: -Infinity } : null); if (sea && sea.top - sea.bed > Math.max(0.15, b.rides)) { const up = sea.top - b.rides - box.min.y; b.m.premultiply(new THREE.Matrix4().makeTranslation(0, up, 0)); for (const k of Object.keys(b.places)) b.places[k] = [b.places[k][0], b.places[k][1] + up, b.places[k][2]]; box.translate(new THREE.Vector3(0, up, 0)); afloat = true; } }
    let down = 0; const y = box.min.y; if (!afloat && y > 0.002 && y < 0.95 * (box.max.y - y)) { let held = false; this.arm.scene.traverse(o => { const m = o as THREE.Mesh; if (held || !m.isMesh || isBackdropMesh(m)) return; one.setFromObject(m); if (Math.abs(one.max.y - y) < 0.02 + 0.02 * (box.max.y - y) && one.min.x < box.max.x && one.max.x > box.min.x && one.min.z < box.max.z && one.max.z > box.min.z) held = true; }); if (!held) { down = y; b.m.premultiply(new THREE.Matrix4().makeTranslation(0, -y, 0)); for (const k of Object.keys(b.places)) b.places[k] = [b.places[k][0], b.places[k][1] - y, b.places[k][2]]; mended(`${id}: at is where its foot stands, and nothing is under it at ${brief(y)} m; it stands on the ground`); } }
    const moves: Record<string, THREE.Group> = {}, turn = new THREE.Quaternion().setFromRotationMatrix(b.m), all = b.made.map(p => { const o = p.group ? b.pivots.get(p.group) : undefined; if (!o) return this.part(`${normalId(id)}-${p.name}`, p.geometry.applyMatrix4(b.m), p.material, { fixed: true, finish: false }); const mesh = this.part(`${normalId(id)}-${p.name}`, p.geometry, p.material, { fixed: true, finish: false }), g = (moves[p.group] ??= (() => { const g = new THREE.Group(); g.name = this.takeId(`${normalId(id)}-${p.group}`); g.position.copy(o).applyMatrix4(b.m); g.quaternion.copy(turn).multiply(b.axles.get(p.group) ?? new THREE.Quaternion()); this.arm.scene.add(g); return g; })()); g.add(mesh); return g; });
    const group = this.assembly(id, [...new Set(all)]), e = b.m.elements; this.glowing(group, b); for (const o of all) o.traverse(m => { if (((m as THREE.Mesh).material as THREE.Material | undefined)?.userData?.armatureOver) m.renderOrder = 2; if (((m as THREE.Mesh).material as THREE.Material | undefined)?.userData?.armatureWide) this.arm.backdrop(m as THREE.Mesh); }); /* foam lies on the water, whichever is drawn first; and a picture of a boat is not one of all its wake */ this.whole(group, THREE.MathUtils.radToDeg(Math.atan2(e[8], e[10])), false, null); if (spec) { const words = new Set<string>(), read = (x: unknown, deep: number): void => { if (Array.isArray(x)) { if (deep < 3) for (const q of x.slice(0, 60)) read(q, deep + 1); } else if (x && typeof x === 'object' && !(x as THREE.Object3D).isObject3D) for (const [k, v] of Object.entries(x)) { if (/^(part|kind|id|what|name|style)$/.test(k) && typeof v === 'string') for (const w of v.toLowerCase().split(/[^a-z]+/)) if (w.length > 2) words.add(w.replace(/s$/, '')); if (k === 'parts') read(v, deep + 1); } }; read(spec, 0); this.toldOf.set(group, words); } if (down) group.userData.armatureSetDown = down; if (b.hulk && !b.hulk.dry && berthed) this.arm.allow.floating(group, 'its hull lies in the water, which bears it'); /* a shoe against its side is not what holds a boat up */ group.userData.armatureRest = b.m.clone(); group.userData.armatureAxes = b.axes; for (const [k, c] of b.cranks) if (moves[k]) moves[k].userData.armatureCrank = c; return Object.assign(group, { places: b.places, moves });
  }
  /** What gives light of itself lights what is near it a little: the three largest of a thing, and not more than nine in all. */
  private glowing(group: THREE.Group, b: Built): void {
    if (!b.glows?.length) return; let had = 0; this.arm.scene.traverse(o => { if (o.userData.armatureGlow) had++; });
    for (const g of [...b.glows].sort((a, c) => c.size - a.size).slice(0, Math.max(0, Math.min(3, 9 - had)))) { const l = new THREE.PointLight(g.color, 2.4 * g.size * g.size, 9 * g.size, 2); l.name = this.takeId(`${normalId(group.name || 'thing')}-glow`); l.userData.armatureGlow = true; l.position.set(...g.at).applyMatrix4(b.m); this.arm.scene.add(l); l.updateMatrixWorld(true); group.updateMatrixWorld(true); group.attach(l); }
  }
  /** The camera a street or a room was looked at with when it was made: along the street, or from inside the room. */
  private brought: { by: 'street' | 'room'; camera: THREE.PerspectiveCamera } | null = null;
  private bringing<T>(by: 'street' | 'room', make: () => T): T { if (by === 'room') this.lined = true; else this.built = true; const had = new Set([...this.arm.cameras.values()].map(e => e.camera)), made = make(); for (const e of this.arm.cameras.values()) if (!had.has(e.camera) && (e.camera as THREE.PerspectiveCamera).isPerspectiveCamera) this.brought = { by, camera: e.camera as THREE.PerspectiveCamera }; return made; }
  /** Whatever a call puts into the scene belongs together: a house with its shutters, a street with its houses, its pavement and its lamps. */
  private together<T>(as: 'subject' | 'setting', make: () => T): T {
    const had = new Set(this.arm.scene.children), made = make(); let first: THREE.Object3D | null = null;
    for (const c of this.arm.scene.children) if (!had.has(c) && !WHOLE.has(c) && !(c as THREE.Light).isLight && !HORIZON.has(c)) { first ??= c; WHOLE.add(c); KIN.set(c, first); c.userData.armatureDescribed ??= as; }
    return made;
  }
  /** A living thing's shape in one stuff, on what holds it up: a plinth, a round foot, a pole through it. */
  private figureOf(call: string, alive: (id: string, spec: Record<string, unknown>) => THREE.Group, id: string, given: Record<string, unknown>): THREE.Group {
    const { made: m0, material: m1, stand, move, ...spec } = given, made = (isFigure(m0) ? m0 : m1) as StuffSpec, where = `${call} "${id}"`; if (call === 'body') spec.coat = 'bare';
    if (move !== undefined) mended(`${where}: what is made of ${String(typeof made === 'string' ? made : (made as { material?: string }).material)} keeps its pose; what carries it moves it`);
    const group = alive(id, spec) as THREE.Group & { places?: Record<string, number[]> }, st = figured(where, group, made, this.arm.seed), s = (stand && typeof stand === 'object' ? stand : typeof stand === 'string' ? { kind: stand } : null) as { kind?: unknown; made?: unknown; height?: unknown; width?: unknown; color?: unknown } | null; if (!s) return group;
    const kind = /pole|rod|staff|spike|post/i.test(String(s.kind)) ? 'pole' : /disc|disk|round|foot|coin/i.test(String(s.kind)) ? 'disc' : 'plinth', b = new THREE.Box3().setFromObject(group), z = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), of = typeof s.made === 'string' ? s.made : kind === 'pole' ? 'polished brass' : st.painted ? 'dark painted wood' : z.y > 0.7 ? 'grey stone' : 'dark walnut', num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : d), low = b.min.y;
    if (kind === 'pole') {
      const up = low < 0.1 * z.y ? 0.45 * z.y : 0, tall = num(s.height, low + up + 1.75 * z.y), thick = num(s.width, Math.max(0.006, Math.min(0.06, 0.028 * Math.max(z.x, z.y, z.z)))); if (up) this.carryBy(group, new THREE.Vector3(0, up, 0));
      const pole = this.thing(`${id}-pole`, { at: [c.x, 0, c.z], parts: [{ part: 'turned', id: 'pole', width: thick, height: tall, material: of }] } as ThingSpec); KIN.set(pole, group); this.arm.allow.overlap(pole, group, 'it goes through it and holds it'); this.arm.allow.floating(group, 'its pole holds it'); pole.userData.armatureDescribed = 'setting'; return group;
    }
    const high = num(s.height, kind === 'disc' ? 0.05 * z.y : z.y > 0.7 ? 0.55 * z.y : 0.16 * z.y), wide = num(s.width, 1.16 * Math.max(z.x, z.z)), w = kind === 'disc' ? wide : 1.14 * z.x + 0.06 * z.y, d = kind === 'disc' ? wide : 1.14 * z.z + 0.06 * z.y, lip = Math.min(0.12 * high, 0.05 * Math.max(w, d));
    this.carryBy(group, new THREE.Vector3(0, high, 0)); const foot = this.thing(`${id}-stand`, { at: [c.x, low, c.z], ...(s.color !== undefined ? { color: s.color } : {}), parts: kind === 'disc' ? [{ part: 'turned', id: 'disc', width: w, height: high, material: of, profile: [[1, 0], [1, 0.7], [0.96, 1]] }] : [{ part: 'case', id: 'foot', size: [w * 1.1, lip * 1.6, d * 1.1], corner: lip * 0.2, material: of }, { part: 'case', id: 'die', on: 'foot top', size: [w * 0.96, high - lip * 2.8, d * 0.96], corner: 0.004, material: of }, { part: 'case', id: 'cap', on: 'die top', size: [w * 1.06, lip * 1.2, d * 1.06], corner: lip * 0.3, material: of }] } as unknown as ThingSpec);
    KIN.set(foot, group); this.arm.allow.overlap(foot, group, 'it stands on it'); this.arm.allow.floating(group, 'it stands on its base'); foot.userData.armatureDescribed = 'setting'; return group;
  }
  /** Something whole taken elsewhere, with the places on it that others go by. */
  private carryBy(o: THREE.Object3D, by: THREE.Vector3): void { shift(o, by); for (const p of new Set([...Object.values((o as { places?: Record<string, number[]> }).places ?? {}), ...((o.userData.armatureRests as number[][] | undefined) ?? [])])) if (Array.isArray(p) && p.length === 3) { p[0] += by.x; p[1] += by.y; p[2] += by.z; } const h = o.userData.armatureHands as { at: number[] } | undefined; if (h) h.at = [h.at[0] + by.x, h.at[1] + by.y, h.at[2] + by.z]; o.updateMatrixWorld(true); }
  /** Something the kit made as one from a description: what a picture is of when nobody says, one thing to the checks, and, when it lives, one that stands by its own strength. */
  private whole(group: THREE.Object3D, facing: number | null, lives: boolean, soft: RegExp | null, places?: Record<string, [number, number, number]>): void {
    // `thing.at = [0, 38, 0]` after it was made moves it there, as somebody who writes that means it to.
    let stood: THREE.Vector3 | null = null; const now = (): THREE.Vector3 => (stood ??= ((q: number[] | null) => new THREE.Vector3(q?.[0] ?? 0, q?.[1] ?? 0, q?.[2] ?? 0))(asPoint(this.askedAs.get(group)?.spec.at))), go = (v: unknown): void => { const p = asPoint(v); if (!p) return; const to = new THREE.Vector3(p[0], p[1] ?? 0, p[2] ?? 0), by = to.clone().sub(now()); stood = to; if (by.lengthSq() < 1e-12) return; this.carryBy(group, by); const had = this.askedAs.get(group); if (had) had.spec.at = to.toArray(); };
    // "thing.at[2] -= 0.15" too.
    Object.defineProperty(group, 'at', { configurable: true, enumerable: false, get: () => new Proxy(now().toArray() as number[], { set: (l, k, v) => { if (/^[012]$/.test(String(k)) && typeof v === 'number' && Number.isFinite(v)) { l[Number(k)] = v; go([...l]); } return true; } }), set: go });
    WHOLE.add(group); if (lives) { LIVES.add(group); group.userData.armatureRests = Object.entries(places ?? {}).filter(([k]) => /foot|toe|seat|rump|hips?$|pelvis|knee/.test(k)).map(([, v]) => v); } Object.assign(group.userData, { armatureDescribed: 'subject', ...(facing === null ? {} : { armatureFacing: facing }) });
    if (soft) group.traverse(o => { if ((o as THREE.Mesh).isMesh && soft.test(o.name.slice(group.name.length))) SOFT.add(o); });
  }
  /** Anything with feathers, from its measures, its pose, its wings and the colours of its places (wings/bird.ts). With `on` its toes close
   * round what is there. It comes back as one assembly, with the places on it that other things can be put. */
  /** A piece of something that moves: one skin over bones, which stays the part it was. */
  private boned(mesh: THREE.Mesh): THREE.SkinnedMesh { const s = new THREE.SkinnedMesh(mesh.geometry, mesh.material); s.name = mesh.name; s.userData = mesh.userData; s.frustumCulled = false; mesh.removeFromParent(); this.fixed.delete(mesh); this.arm.scene.add(s); this.fixed.add(s); return s; }
  /** Hangs the skins of a moving thing on its bones and tells the clock where it is at any moment; the camera and the haze are told of all the places it goes to.
   * `more`: how much higher and lower than it was built it reaches as it moves. Gives back which way it looks as it begins, where it has a way. */
  private setGoing(id: string, group: THREE.Group, parts: THREE.SkinnedMesh[], m: Mover, place: THREE.Matrix4, more = 0): number | null {
    for (const b of m.bones.bones) if (!b.parent) group.add(b); place.decompose(group.position, group.quaternion, group.scale); group.updateMatrixWorld(true); for (const o of parts) o.bind(m.bones.skeleton, new THREE.Matrix4());
    const box = new THREE.Box3(), way: THREE.Vector3[] = [], turns: THREE.Vector3[] = [], P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), M = new THREE.Matrix4(), first = new THREE.Vector3(); for (const o of parts) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox!); } box.min.y -= 0.7 * more; box.max.y += more;
    // A picture of one that flies is framed by less than its wings can reach in every direction, or it is a speck with room all round; stretched out across the view it still fits.
    const near = more <= 0 ? 1 : m.way ? 0.7 : 0.84;
    for (let i = 0; i <= (m.way ? 24 : 0); i++) { if (m.way) { m.root((m.seconds * i) / 24, P, Q); M.compose(P, Q, S); } else { M.copy(place); P.setFromMatrixPosition(place); } if (!i) first.copy(P); for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) { const c = new THREE.Vector3(x, y, z).applyMatrix4(M); way.push(m.way ? c : c.clone().sub(P).multiplyScalar(near).add(P)); turns.push(c.clone().sub(P).multiplyScalar(near).add(first)); } } if (m.way || more > 0) { group.userData.armatureWay = way; group.userData.armatureTurns = turns; }
    // What walks goes as high as what is under it, all along its way: felt for once, when everything is laid.
    let felt: number[] | null = null; const high = (t: number): number => { const u = t / m.seconds, k = (m.loop ? u - Math.floor(u) : Math.max(0, Math.min(1, u))) * (felt!.length - 1), i = Math.min(felt!.length - 2, Math.floor(k)); return felt![i] + (felt![i + 1] - felt![i]) * (k - i); };
    if (m.ground && m.way) { const lay = (): void => { const tall = Math.max(0.004, box.max.y - box.min.y), under = this.underneath(null, first.y, tall, group), n = 96, l = Array.from({ length: n + 1 }, (_, i) => { m.root((m.seconds * i) / n * (m.loop ? 1 : 0.9999), P, Q); return under(P.x, P.z, first.y); }); let last = l.find(v => v !== null) ?? null; if (last === null) return; const f = l.map(v => (last = v ?? last!)); felt = f.map((v, i) => (f[Math.max(0, i - 1)] + v + f[Math.min(n, i + 1)]) / 3); group.position.y = felt[0]; group.updateMatrixWorld(true); }; this.putDown.push({ group, again: lay }); this.feels.push(lay); }
    this.motion.animate(`${normalId(id)}-${m.kind}`, t => {
      m.pose(t); if (!m.way) { place.decompose(group.position, group.quaternion, group.scale); return; } m.root(t, P, Q);
      if (felt) P.y = high(t); group.position.copy(P); group.quaternion.copy(Q);
    }, { duration: m.seconds, loop: m.loop ? 'repeat' : 'once', objects: [group] });
    // It is where it begins from now on: the photograph is composed on it before the clock runs.
    if (!m.way) return null; m.root(0, P, Q); group.position.copy(P); group.quaternion.copy(Q); group.updateMatrixWorld(true); const w = new THREE.Vector3(0, 0, 1).applyQuaternion(Q); return (group.userData.armatureHeads = THREE.MathUtils.radToDeg(Math.atan2(w.x, w.z)));
  }
  /** A bird on a trunk, a post or a wall: to it the bark is the floor. It is built standing on that, its body close along it, its tail pressed to it and its bill to it or away from it, and then all is turned up. */
  private clinging(id: string, spec: BirdSpec): (THREE.Group & { places: Record<string, [number, number, number]> }) | null {
    const g = (spec && typeof spec === 'object' ? spec : {}) as Record<string, unknown>, bagged = (k: string): Record<string, unknown> => (g[k] && typeof g[k] === 'object' && !Array.isArray(g[k]) ? g[k] as Record<string, unknown> : {}), word = String(bagged('pose').name ?? g.pose ?? '').toLowerCase(); if (!/cling|climb|gripp|hammer|drum|creep/.test(word) || g.on === undefined || g.move) return null;
    const told = this.spotOf(g), put = this.under(g.on, told); if (!put) return null; let up: THREE.Object3D = put; while (up.parent && up.parent !== this.arm.scene) up = up.parent;
    const strikes = /hammer|drum/.test(word), { look: _l, ...head } = bagged('head'), { raise: _r, ...tail } = { ...(typeof g.tail === 'string' ? { shape: g.tail } : {}), ...bagged('tail') } as Record<string, unknown>; void [_l, _r]; const z = sizeBird(id, birdSaid(`bird "${id}"`, { ...g, on: undefined, at: undefined, pose: strikes ? 'hammering' : 'clinging', upright: undefined, bank: 0, tail: { ...tail, hold: undefined }, neck: { ...(typeof g.neck === 'object' ? bagged('neck') : {}), hold: undefined }, head: { ...head, nod: undefined, turn: 0 }, ...(/spread|half|open|rais/.test(JSON.stringify(g.wings ?? '')) && !/spread|open/.test(word) ? { wings: { ...bagged('wings'), hold: 'folded', beat: undefined } } : {}) } as BirdSpec)), box = new THREE.Box3().setFromObject(up), tall = box.max.y - box.min.y, big = z.scale; if (box.isEmpty() || tall < 1.3 * big) return null;
    const y = Math.max(box.min.y + 0.7 * big, Math.min(box.max.y - 0.7 * big, told && (told[1] ?? 0) > box.min.y + 0.5 * big ? told[1] : box.min.y + Math.min(Math.max(1.4, 3 * big), 0.6 * tall))), about: [number, number] | null = told ? [told[0], told[2] ?? 0] : null, rods = [about, null].map(q => LifeDoor.postOf(up, y, q, big, notWood)).filter((q): q is NonNullable<typeof q> => !!q && (!about || q.at.distanceTo(new THREE.Vector3(about[0], y, about[1])) < 2.5)), /* the trunk, and not the first twig beside it */ rod = rods.sort((p, q) => (q.wall ? 9 : q.r) - (p.wall ? 9 : p.r))[0]; if (!rod) return null;
    // On the side of it that shows the bird from the side, a little towards who looks.
    const out = (rod.wall?.clone() ?? new THREE.Vector3(Math.sin(deg(66)), 0, Math.cos(deg(66)))), way = rod.way.clone().normalize(); out.addScaledVector(way, -out.dot(way)).normalize(); const place = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(out, way), out, way).setPosition(rod.at.clone().addScaledVector(out, rod.r)), R = rod.r > 0 ? rod.r : 1e5;
    const made = buildBird(id, z, m => { const inv = m.clone().invert(), nm = new THREE.Matrix3().getNormalMatrix(inv), at = (p: THREE.Vector3) => { const w = p.applyMatrix4(m), a = Math.max(-0.85, Math.min(0.85, w.x / R)), c = Math.sqrt(1 - a * a); return { p: new THREE.Vector3(R * a, R * (c - 1), w.z).applyMatrix4(inv), n: new THREE.Vector3(a, c, 0).applyMatrix3(nm).normalize() }; }; return { along: null, top: (x, q) => at(new THREE.Vector3(x, 0, q)).p.y, stand: (x, q) => at(new THREE.Vector3(x, 0, q)), under: p => at(p.clone()) }; }, this.arm.seed, null);
    const parts = made.pieces.map(p => this.part(`${normalId(id)}-${p.name}`, p.geometry.applyMatrix4(place), p.material, { fixed: true, finish: false })), group = this.assembly(id, parts), places: Record<string, [number, number, number]> = {}; for (const [k, v] of Object.entries(made.places)) places[k] = new THREE.Vector3(...v).applyMatrix4(place).toArray() as [number, number, number];
    { const by = (k: string) => parts[made.pieces.findIndex(p => p.name === k)] as THREE.Mesh | undefined, coat = by('feathers') ?? by('sheen'); for (const s of [by('skin'), by('wing-skin')]) if (s && coat) { Object.assign(s.material as THREE.Material, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }); s.userData.armatureDecalOn = coat; this.arm.decals.add(s); } }
    const facing = THREE.MathUtils.radToDeg(Math.atan2(-out.x, -out.z)); { const h = held3(g.hold); if (h.length) { (group as { places?: object }).places = places; group.userData.armatureFacing = facing; this.takesAll(group, h, 'mouth'); } }
    group.userData.armaturePerch = up; this.arm.allow.floating(group, 'it clings to what it is on'); for (const o of new Set([put, up])) this.arm.allow.overlap(group, o, 'its claws and its tail are pressed to it'); this.whole(group, facing, true, /feather|down|plume/, places); return Object.assign(group, { places });
  }
  bird = (id: string, spec: BirdSpec = {}): THREE.Group & { places: Record<string, [number, number, number]> } => {
    void this.geo;   // an export carries what this is built with only where geo was reached for
    { const as = this.jointed('bird', id, spec); if (as) return this.insect(id, as as InsectSpec) as never; } { const held = this.clinging(String(id), spec); if (held) return held; const w = String((spec?.pose as { name?: unknown } | undefined)?.name ?? spec?.pose ?? ''); if (/^(?:cling|climb|creep|hammer|drum)/i.test(w)) spec = { ...spec, pose: /^(?:hammer|drum)/i.test(w) ? 'pecking' : 'perched' }; } { const other = this.meant('bird', spec); if (other) return other(id, spec as never); }
    const g0 = birdSaid(`bird "${id}"`, spec), moves = g0.move ? kindOf(`bird "${id}"`, g0.move, BIRD_MOVES, BIRD_MOVE_LIKE, g0.pose === undefined && typeof g0.move === 'object' && g0.move.along ? 'fly' : 'idle') : null, built = moves && builtIn(moves), g: BirdSpec = built ? { ...g0, pose: built, bank: 0, wings: g0.wings && typeof g0.wings === 'object' ? { ...g0.wings, hold: undefined } as BirdSpec['wings'] : g0.wings } : g0, told = this.spotOf(g), put = this.under(g.on, told), said = told ?? this.headOf(put), z = sizeBird(String(id), g), tiny = (m: THREE.Object3D): boolean => { if (put) return false; let o: THREE.Object3D = m; while (o.parent && o.parent !== this.arm.scene) o = o.parent; const q = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); return Math.max(q.x, q.y, q.z) < 0.8 * z.scale; },   // what is smaller than itself lies there to be held, not to be stood on
      found = z.on === 'air' ? null : footing(this.arm.scene, put, said, z.scale, m => isBackdropMesh(m) || tiny(m), z.on === 'water' || z.read.pose === 'wading'), lake = put || z.on === 'air' || found?.water != null ? null : this.natureInstance?.waterAt(said?.[0] ?? 0, said?.[2] ?? 0) ?? null, there = lake ? { thing: null, y: lake.bed, water: lake.top } : found;
    // On what was said, or on what is really there: a thing laid on it, a floor a little higher, the bed of the water it wades in.
    const wet = there?.water ?? null, legs = z.read.shape.legs.length * z.scale, deep = wet !== null && there!.y !== null && there!.y < wet - 0.8 * legs, on = z.on === 'water' || deep || !(put || (there?.y != null && Math.abs(there.y - (said?.[1] ?? 0)) > 0.001)) ? null : there?.thing ?? null, perch = on ? groundUnder(on, said && there!.y !== null ? [said[0], there!.y, said[2] ?? 0] : said, z.scale) : null, at = perch ? perch.at : new THREE.Vector3(said?.[0] ?? 0, said?.[1] ?? 0, said?.[2] ?? 0);
    const land = z.read.pose === 'landing' && put ? (t => groundUnder(t.thing ?? put, said && t.y !== null ? [said[0], t.y, said[2] ?? 0] : said, z.scale))(footing(this.arm.scene, put, said, z.scale, m => isBackdropMesh(m))) : null; if (land) at.copy(land.at).setY(land.at.y + z.scale);
    if (on) holdOn(z); if (!perch && wet !== null) at.y = z.on === 'water' ? wet : wet - (z.read.pose === 'wading' || z.read.pose === 'one-leg' ? 0.34 : 0.12) * legs; else if (!perch && there?.y != null && z.on !== 'water') at.y = there.y;
    // Across what it holds, on the side that is seen, unless it was told which way to look.
    const across = perch?.along ? THREE.MathUtils.radToDeg(Math.atan2(perch.along.z, -perch.along.x)) : 30, facing = typeof g.facing === 'number' && Number.isFinite(g.facing) ? g.facing : perch?.along ? (Math.cos(deg(across)) < 0 ? across + 180 : across) + 40 : 30, place = new THREE.Matrix4().makeRotationY(deg(facing)).setPosition(at); aimHead(z, facing, at);
    // One in the air whose height nobody said is as high as its wings need.
    if (moves && inAir(moves) && !(said?.[1])) at.y = Math.max(1.2, 1.3 * z.read.wing.length * z.scale); place.setPosition(at);
    const made = buildBird(String(id), z, perch ? m => perch.to(place.clone().multiply(m)) : null, this.arm.seed, moves ? { kind: moves, spec: typeof g.move === 'object' && g.move ? g.move : {}, at: at.clone(), facing: deg(facing) } : null);
    // One that comes down on something has its feet over the place, and claws and tail clear of it.
    if (land) { const f = ['foot-left', 'foot-right'].map(k => made.places[k] ?? [0, 0, 0]), m = new THREE.Vector3((f[0][0] + f[1][0]) / 2, 0, (f[0][2] + f[1][2]) / 2).applyMatrix4(place).sub(at), gap = 0.1 * z.scale, hang = Math.min(...made.pieces.filter(p => p.name === 'legs' || p.name === 'claws').map(p => { p.geometry.computeBoundingBox(); return p.geometry.boundingBox!.min.y; }), 0); place.setPosition(at.x - m.x, land.at.y, at.z - m.z); at.y = land.at.y + Math.max(gap - hang, Math.min(liftOver(land.to(place), made.pieces.map(p => p.geometry), gap), 1.2 * z.scale - hang)); place.setPosition(at.x - m.x, at.y, at.z - m.z); }
    const parts = made.pieces.map(p => { const m = this.part(`${normalId(id)}-${p.name}`, made.mover ? p.geometry : p.geometry.applyMatrix4(place), p.material, { fixed: true, finish: false }); return made.mover ? this.boned(m) : m; }), group = this.assembly(id, parts), places: Record<string, [number, number, number]> = {}, heads = made.mover ? this.setGoing(id, group, parts as THREE.SkinnedMesh[], made.mover, place, moves === 'fly' || moves === 'hover' ? (z.read.wing.tip === 'flipper' ? 0.3 : 0.8) * z.read.wing.length * z.scale : 0) : null;
    for (const [k, v] of Object.entries(made.places)) places[k] = new THREE.Vector3(...v).applyMatrix4(place).toArray() as [number, number, number];
    // Its skin lies close under its feathers, here and there in one plane with one of them: it is drawn a hair behind.
    { const by = (k: string) => parts[made.pieces.findIndex(p => p.name === k)] as THREE.Mesh | undefined, coat = by('feathers') ?? by('sheen'); for (const s of [by('skin'), by('wing-skin')]) if (s && coat) { Object.assign(s.material as THREE.Material, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }); s.userData.armatureDecalOn = coat; this.arm.decals.add(s); } }
    { const h = held3(g.hold); if (h.length) { (group as { places?: object }).places = places; group.userData.armatureFacing = facing; this.takesAll(group, h, 'mouth', made.mover ? (parts.find(p => (p as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh | undefined)?.skeleton.bones.find(b => b.name === 'head') : undefined); } }
    if (z.on === 'ground' && !on && !put && !land && !lake && wet === null && !made.aloft && !made.mover) this.bearsLater(group, z.scale); if (z.on === 'water' && !made.mover) this.swimsLater(group, at.y);
    if (perch?.along && z.on === 'perch') group.userData.armaturePerch = on ?? put; if (made.aloft) this.arm.allow.floating(group, 'it is in the air'); else if (wet !== null && z.on === 'water') this.arm.allow.floating(group, 'it swims'); else if (lake) this.nature.meetAt(at.x, at.z, at.y); for (const o of new Set([on, put])) if (o && z.on !== 'air') this.arm.allow.overlap(group, o, 'its toes hold it'); this.whole(group, heads ?? facing, true, /feather|down|plume/, places); return Object.assign(group, { places });
  };
  /** Anything that swims, from its measures, its fins and the colours of its places (wings/fish.ts). `at` is its middle; one that lies is put down
   * on its side on what is there. */
  fish = (id: string, spec: FishSpec = {}): THREE.Group & { places: Record<string, [number, number, number]> } => {
    { const as = this.jointed('fish', id, spec); if (as) return this.insect(id, as as InsectSpec) as never; } { const other = this.meant('fish', spec); if (other) return other(id, spec as never); }
    void this.geo; const g = fishSaid(`fish "${id}"`, spec), said = this.spotOf(g), at = new THREE.Vector3(said?.[0] ?? 0, said?.[1] ?? 0, said?.[2] ?? 0), way = deg(typeof g.facing === 'number' && Number.isFinite(g.facing) ? g.facing : 70), moves = g.move ? { kind: kindOf(`fish "${id}"`, g.move, FISH_MOVES, FISH_MOVE_LIKE, 'swim'), spec: typeof g.move === 'object' ? g.move : {}, at: at.clone(), facing: way } : null, made = g.school ? buildSchool(String(id), g, this.arm.seed, moves) : buildFish(String(id), g, this.arm.seed, false, moves), lies = made.pose === 'lying';
    if (lies) { const put = this.under(g.on, said), mid = put && !said ? groundUnder(put, null, 0.3)?.at : null; if (mid) at.set(mid.x, at.y, mid.z); const there = footing(this.arm.scene, put, said, 0.3, m => isBackdropMesh(m)); at.y = (there.y ?? at.y) - Math.min(...made.pieces.map(p => p.geometry.boundingBox!.min.y)); }
    const place = new THREE.Matrix4().makeRotationY(deg(typeof g.facing === 'number' && Number.isFinite(g.facing) ? g.facing : 70)).setPosition(at), parts = made.pieces.map(p => { const m = this.part(`${normalId(id)}-${p.name}`, made.mover ? p.geometry : p.geometry.applyMatrix4(place), p.material, { fixed: true, finish: false }); return made.mover ? this.boned(m) : m; }), group = this.assembly(id, parts), places: Record<string, [number, number, number]> = {}, heads = made.mover ? this.setGoing(id, group, parts as THREE.SkinnedMesh[], made.mover, place) : null;
    for (const [k, v] of Object.entries(made.places)) places[k] = new THREE.Vector3(...v).applyMatrix4(place).toArray() as [number, number, number]; if (!lies) this.arm.allow.floating(group, 'it swims'); this.whole(group, heads ?? (typeof g.facing === 'number' && Number.isFinite(g.facing) ? g.facing : 70), true, /fin|veil/, places); return Object.assign(group, { places });
  };
  /** Insects, spiders and what is built like them (wings/insect.ts). `on` or `at` is what it stands on; its feet come down where that really is. */
  insect = (id: string, spec: InsectSpec = {}): THREE.Group & { places: Record<string, [number, number, number]> } => {
    { const as = this.jointed('insect', id, spec); if (as) spec = as as InsectSpec; } void this.geo; const g0 = insectSaid(`insect "${id}"`, spec), moves = g0.move ? kindOf(`insect "${id}"`, g0.move, INSECT_MOVES, INSECT_MOVE_LIKE, 'crawl') : null, g: InsectSpec = !moves || moves === 'idle' ? g0 : { ...g0, pose: borne(moves) ? 'flying' : 'standing', ...(borne(moves) && g0.wings && typeof g0.wings === 'object' ? { wings: { ...g0.wings, hold: undefined } as InsectSpec['wings'] } : {}) }, told = this.spotOf(g), put = this.under(g.on, told), z = sizeInsect(String(id), g), said = told && !this.stalk(put, told, z.scale) ? told : this.headOf(put) ?? told, there = z.aloft ? null : footing(this.arm.scene, put, said, Math.max(z.scale, 0.02), m => isBackdropMesh(m)), on = there?.thing && (put || (there.y !== null && Math.abs(there.y - (said?.[1] ?? 0)) > 1e-4)) ? there.thing : null, perch = on ? groundUnder(on, said && there!.y !== null ? [said[0], there!.y, said[2] ?? 0] : said, z.scale) : null, at = perch ? perch.at : new THREE.Vector3(said?.[0] ?? 0, there?.y ?? said?.[1] ?? 0, said?.[2] ?? 0);
    const way = deg(typeof g.facing === 'number' && Number.isFinite(g.facing) ? g.facing : 40), place = new THREE.Matrix4().makeRotationY(way).setPosition(at), made = z.build(perch ? m => perch.to(place.clone().multiply(m)) : null, this.arm.seed, moves ? { kind: moves, spec: typeof g.move === 'object' && g.move ? g.move : {}, at: at.clone(), facing: way } : null), parts = made.pieces.map(p => { const m = this.part(`${normalId(id)}-${p.name}`, made.mover ? p.geometry : p.geometry.applyMatrix4(place), p.material, { fixed: true, finish: false }); return made.mover ? this.boned(m) : m; }), group = this.assembly(id, parts), places: Record<string, [number, number, number]> = {}, heads = made.mover ? this.setGoing(id, group, parts as THREE.SkinnedMesh[], made.mover, place, moves && borne(moves) ? 0.5 * z.scale : 0) : null; if (put && (perch?.along || put.userData.armatureSeason)) group.userData.armaturePerch = put; if (!on && !put && !z.aloft && !made.aloft && !made.mover) this.bearsLater(group, z.scale); if (!made.aloft && !z.aloft) this.overlooked(group);
    for (const [k, v] of Object.entries(made.places)) places[k] = new THREE.Vector3(...v).applyMatrix4(place).toArray() as [number, number, number]; if (made.aloft) this.arm.allow.floating(group, 'it is in the air'); for (const o of new Set([on, put])) if (o && !made.aloft) this.arm.allow.overlap(group, o, 'its feet hold it');
    // In its jaws, or in the greater of its claws: a bit of leaf, a crumb, what it has caught.
    { const fw = new THREE.Vector3(Math.sin(way), 0, Math.cos(way)), hd = places.head ?? [at.x, at.y, at.z]; if (!places['claw-right']) group.userData.armatureJaws = true; places.mouth ??= [hd[0] + fw.x * 0.09 * z.scale, hd[1], hd[2] + fw.z * 0.09 * z.scale]; if (places['claw-right']) places.mouth = [...places['claw-right']] as [number, number, number]; const h = held3((g as { hold?: unknown }).hold); if (h.length) { (group as { places?: object }).places = places; group.userData.armatureFacing = THREE.MathUtils.radToDeg(way); this.takesAll(group, h, 'mouth', made.mover ? (parts.find(p => (p as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh | undefined)?.skeleton.bones.find(b => b.name === 'head') : undefined); } } this.whole(group, heads ?? (typeof g.facing === 'number' && Number.isFinite(g.facing) ? g.facing : 40), true, /fur|hair|wing/, places); return Object.assign(group, { places });
  };
  /** What stands on the ground and is broader than it is high, both ways, is seen from a little above (shot.ts). */
  private overlooked(o: THREE.Object3D, /** Where the water is that it lies in: what is under it does not count. */ line = -Infinity): void { const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), up = b.max.y - Math.max(b.min.y, line), k = Math.min(s.x, s.z) / Math.max(1e-6, up); if (k > 1.15 && up < 1) o.userData.armatureOver = Math.round(Math.min(line > -Infinity ? 17 : 26, 8 + 14 * (k - 1.15))); }
  /** Swimming where the water is when all is laid: it comes to who stands in the middle, and stands higher or lower than it did. */
  private swimsLater(group: THREE.Object3D, line: number): void { group.userData.armatureSwims = line; this.putDown.push({ group, again: () => { if (group.userData.armatureHeldBy) return; const c = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3()), w = this.natureInstance?.waterAt(c.x, c.z) ?? null, by = w ? w.top - (group.userData.armatureSwims as number) : 0; if (Math.abs(by) < 0.003 || Math.abs(by) > 6) return; group.userData.armatureSwims = w!.top; for (const q of this.along(group)) this.carryBy(q, new THREE.Vector3(0, by, 0)); } }); }
  /** Small ones that the picture is of together, a line of beetles, and that were put far apart for their size: close, as they go in life. */
  private gathered(): void {
    const groups = new Map<string, THREE.Object3D[]>(); for (const o of this.arm.scene.children) { const had = this.askedAs.get(o); if (!had || !LIVES.has(o) || !WHOLE.has(o) || had.call === 'human' || had.spec.move || o.userData.armatureHeldBy || o.userData.armatureWay) continue; const on = had.spec.on as THREE.Object3D | string | undefined, k = `${had.call} ${o.name.replace(/[-_ ]?(?:\d+|[a-z])$/, '')} ${typeof on === 'string' ? on : on?.name ?? ''}`; groups.set(k, [...(groups.get(k) ?? []), o]); }
    for (const [, l] of groups) {
      if (l.length < 3 || !(l.every(o => this.photoOf.includes(o)) || this.said.some(t => /\b(?:line|row|file|queue|column|trail|chain|parade|procession|string|cluster|group|swarm)\b/i.test(t)))) continue; const b = l.map(o => new THREE.Box3().setFromObject(o)), c = b.map(q => q.getCenter(new THREE.Vector3())), size = b.map(q => { const s = q.getSize(new THREE.Vector3()); return Math.max(s.x, s.y, s.z); }).sort((p, q) => p - q)[l.length >> 1], next = c.map((p, i) => Math.min(...c.filter((_q, j) => j !== i).map(q => q.distanceTo(p)))).sort((p, q) => p - q)[l.length >> 1], span = Math.max(...c.map(p => Math.max(...c.map(q => q.distanceTo(p))))); if (size > 0.3 || span < 9 * size * (l.length - 1) || !(next > 0)) continue;
      const mid = c.reduce((p, q) => p.add(q), new THREE.Vector3()).divideScalar(l.length), way = c.reduce((p, q) => (q.distanceTo(mid) > p.length() ? q.clone().sub(mid) : p), new THREE.Vector3()).normalize(), order = l.map((o, i) => ({ o, t: c[i].clone().sub(mid).dot(way) })).sort((p, q) => p.t - q.t); order.forEach(({ o }, i) => { const had = this.askedAs.get(o)!, p = mid.clone().addScaledVector(way, (i - (l.length - 1) / 2) * 1.5 * size), low = had.spec.on === undefined ? new THREE.Box3().setFromObject(o).min.y : mid.y; this.anew(o, had.id, { ...had.spec, at: [p.x, low, p.z] }); });
      mended(`${l[0].name} and the ${l.length - 1} with it: ${brief(size)} m long each and spread over ${brief(span)} m, they would be specks in the picture; they go close behind one another now`);
    }
  }
  /** What has jointed legs and wears its bones outside is insect()'s, whichever call was written: what it is called says so, as "antlers" says how horns are (wings/names.ts). */
  private jointed(call: 'body' | 'bird' | 'fish' | 'insect', id: string, spec: unknown): Record<string, unknown> | null {
    const g = (spec && typeof spec === 'object' ? spec : {}) as Record<string, unknown>, is = jointedAs(g.kind ?? g.species ?? g.type) ?? jointedAs(id); if (!is) return null; const as = asJointed(g, is.is, call === 'insect'), told = (o: Record<string, unknown>): string => JSON.stringify(o).replace(/"(\w+)":/g, '$1: ').replace(/"/g, "'");
    if (call !== 'insect') { mended(`${call}(): a ${is.name} has jointed legs and wears its bones outside; insect() makes it${Object.keys(is.is).length ? `, with ${told(Object.fromEntries(Object.keys(is.is).filter(k => as[k] !== undefined).map(k => [k, as[k]])))}` : ''}`); return as; }
    const new1 = Object.keys(is.is).filter(k => JSON.stringify(as[k]) !== JSON.stringify(g[k] ?? (k === 'pincers' ? g.claws : undefined))); if (!new1.length) return null; mended(`insect "${id}": a ${is.name} is built so: ${told(Object.fromEntries(new1.map(k => [k, as[k]])))}`); return as;
  }
  /** A small model writes body() for a fish, or for the ground, now and then: what only one of the calls takes says which was meant. */
  private meant(call: 'body' | 'bird' | 'fish', spec: unknown): ((id: string, spec: never) => THREE.Group & { places: Record<string, [number, number, number]> }) | null {
    const g = (spec && typeof spec === 'object' ? spec : {}) as Record<string, unknown>, has = (...k: string[]) => k.filter(q => g[q] !== undefined && g[q] !== null).length, swims = has('fins', 'gills', 'scales', 'school'), flies = has('bill', 'comb', 'wattle', 'gloss', 'bare', 'fluff') + (g.wings && typeof g.wings === 'object' && ('tip' in g.wings || 'beat' in g.wings) ? 1 : 0), walks = has('torso', 'trunk', 'coat', 'mane', 'horns', 'tusks', 'armour', 'ears', 'nose');
    // A face with an expression, a skin tone, hair of a length, clothes: that is somebody, however large (a giant), and human() makes them.
    if (call === 'body' && !has('coat', 'torso', 'mane', 'tusks', 'armour', 'trunk', 'ears', 'horns') && has('sex', 'age', 'wear', 'expression', 'beard') + (typeof g.hair === 'string' || (g.hair && typeof g.hair === 'object' && 'length' in (g.hair as object)) ? 1 : 0) + (typeof g.skin === 'string' && /^(very )?(pale|light|fair|tan|tanned|olive|brown|dark|black|white|rosy|freckled|ruddy|medium|deep|golden)\b/i.test(g.skin) ? 1 : 0) >= 2) {
      mended('body(): what is described there is a person; human() is used'); return ((id: string, s: unknown) => { const { real, pose, head, eyes, paint: _p, color: _c, pattern: _q, legs: _l, tail: _t, mouth: _m, nose: _n, ...rest } = s as Record<string, unknown>; void [_p, _c, _q, _l, _t, _m, _n]; const R = (real && typeof real === 'object' ? real : {}) as Record<string, unknown>, P = pose && typeof pose === 'object' ? pose as Record<string, unknown> : null, H = head && typeof head === 'object' ? head as Record<string, unknown> : null, E = eyes && typeof eyes === 'object' ? eyes as Record<string, unknown> : null;
        return this.human(id, { ...(typeof R.height === 'number' ? { height: R.height } : {}), ...(P ? { pose: P.name ?? 'stand', ...(P.raise === 'both' ? { arms: { both: { reach: 'up', bend: 15 } } } : {}) } : pose !== undefined ? { pose } : {}), ...(H?.look !== undefined ? { look: H.look } : {}), ...(E?.color ? { face: { eyes: { color: E.color } } } : {}), ...rest } as HumanSpec); }) as never; }
    // Many arms, or threads that trail: no fish and no bird, whatever it was called. Its fins, scales and gills are nobody's.
    if (call !== 'body' && boneless(g)) { mended(`${call}(): what is described there has arms or threads and no backbone; body() makes it, with arms: { count: 8 }`); return ((id: string, s: unknown) => { const { gills, scales, body, tail, mouth, bend, school, ...rest } = s as Record<string, unknown>; void [gills, scales, tail, mouth, bend, school]; return this.body(id, { ...(body && typeof body === 'object' && (body as { shape?: unknown }).shape ? { torso: body } : {}), ...rest } as BeastSpec); }) as never; }
    // What coils or slithers on the land is no fish and no bird; it has no legs, and body() lays it.
    if (call !== 'body' && legless(g) && /coil|slither|strik|rais|rear/.test(String(typeof g.pose === 'object' ? (g.pose as { name?: unknown } | null)?.name : g.pose))) { mended(`${call}(): what is described there has no legs and lies on the land; body() makes it with legs: 'none'`); return ((id: string, s: unknown) => { const { gills, scales, body, bend, school, fins, mouth, tail, ...rest } = s as Record<string, unknown>; void [gills, scales, body, bend, school, fins, mouth, tail]; return this.body(id, { ...rest, legs: 'none' } as BeastSpec); }) as never; }
    // Thin as a rope for its length, and said to loop, or put high over the water: a straight bar in the air is nothing that lives. It goes through the surface in arches.
    if (call === 'fish' && !this.drowned) { const R = (g.real && typeof g.real === 'object' ? g.real : {}) as Record<string, unknown>, L = Number(R.length ?? g.length), kg = Number(R.weight), at = asPoint(g.at), word = String((g.pose as { name?: unknown } | null)?.name ?? g.pose ?? '').toLowerCase(); if (L > 0 && kg > 0 && (2 * Math.sqrt(kg / (1000 * Math.PI * L))) / L < 0.05 && (/loop|arch|hump|undulat|writh/.test(word) || ((at?.[1] ?? 0) > 0.08 * L && !/leap|jump|lying|dead/.test(word)))) { mended(`fish(): what is long and thin and rises out of the water goes in loops; body() makes it, with legs: 'none', pose: 'loops'`); return ((id: string, s: unknown) => { const { gills, scales, body, bend, school, fins, mouth, tail, pitch, roll, at: a, ...rest } = s as Record<string, unknown>, p = asPoint(a); void [gills, scales, body, bend, school, fins, mouth, tail, pitch, roll]; return this.body(id, { ...rest, legs: 'none', pose: 'loops', ...(p ? { at: [p[0], 0, p[2] ?? 0] } : {}) } as unknown as BeastSpec); }) as never; } }
    // Tusks, a coat, a moustache or the weight of a seal ashore: no fish, whatever it was called, and what has fins and is no fish has flippers.
    if ((call === 'fish' || (call === 'body' && has('fins') && !boneless(g))) && !flies && warmBlooded(g)) { mended(`${call}(): what is described there is no fish: it has flippers, and body() makes it with legs: { feet: 'flippers' }`); return ((id: string, s: unknown) => this.body(id, asFinned(s as Record<string, unknown>) as BeastSpec)) as never; }
    if (has('relief', 'cover', 'far') && !swims && !flies && !walks) { mended(`${call}(): what is described there is the ground; land() is used`); return ((_: string, { color: _c, at: _a, ...land }: Record<string, unknown>) => { void _c; void _a; return Object.assign(this.land(land as LandSpec).mesh, { places: {} }); }) as never; }
    const best = swims > 0 && swims > flies && swims > walks ? 'fish' : flies > 0 && flies > swims && flies > walks ? 'bird' : walks > 0 && walks > swims && walks > flies ? 'body' : call; if (best === call) return null; mended(`${call}(): what is described there is what ${best}() makes; ${best}() is used`); return this[best] as never;
  }
  /** The place that was said. A thing is no place, though it has one: read as one, the foot of a flower was where the bee sat. */
  private spotOf(g: { at?: unknown; on?: unknown }): number[] | null { return asPoint(g.at) ?? ((g.on as THREE.Object3D | null | undefined)?.isObject3D ? null : asPoint(g.on)); }
  /** Something high and thin that a small one is put on, with no word of how high: a reed, a stem of grass. It sits at the tip of that, and not at its foot. */
  private stalk(put: THREE.Object3D | null, told: number[], small: number): boolean {
    if (!put || (told.length > 2 && Math.abs(told[1]) > 0.02)) return false; const b = new THREE.Box3().setFromObject(put), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), p = (put as unknown as { perches?: { at: number[] }[] }).perches?.[0]?.at, x = told[0], z = told.length > 2 ? told[2] : told[1]; if (b.isEmpty() || s.y < 4 * small) return false; return (!!p && Math.hypot(p[0] - x, p[2] - z) < 0.35 * s.y && [...(put as THREE.Object3D & { spots?: unknown[] }).children].length < 4) || (s.y > 3 * Math.max(s.x, s.z) && Math.hypot(c.x - x, c.z - z) < 0.6 * Math.max(s.x, s.z) + 0.05);
  }
  /** Where on a plant something settles that was only told which plant: on its highest flower or leaf, not in the middle among the stalks. */
  private headOf(put: THREE.Object3D | null): number[] | null {
    { const p = (put as unknown as { perches?: { at: number[] }[] } | null)?.perches?.[0]?.at; if (p) return [...p]; }
    const list: THREE.Mesh[] = []; put?.updateWorldMatrix(true, true); put?.traverse(o => { if ((o as THREE.Mesh).isMesh && GROWN.has(o) && !(o as THREE.InstancedMesh).isInstancedMesh) list.push(o as THREE.Mesh); }); if (!list.length) return null;
    const box = new THREE.Box3(), top = new THREE.Vector3(0, -Infinity, 0), v = new THREE.Vector3(), sum = new THREE.Vector3(); let n = 0; for (const m of list) box.expandByObject(m); const tall = box.max.y - box.min.y, all = (f: () => void) => { for (const m of list) { const p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); f(); } } };
    all(() => { if (v.y > top.y) top.copy(v); }); all(() => { if (v.y > top.y - 0.12 * tall && Math.hypot(v.x - top.x, v.z - top.z) < 0.2 * tall) { sum.add(v); n++; } }); return n ? sum.divideScalar(n).setY(top.y).toArray() : null;
  }
  /** The part somebody means by `on`: the thing itself or its name; for a point, or a place in the air, whatever is there under it. */
  private under(on: unknown, at: number[] | null): THREE.Object3D | null {
    if ((on as THREE.Object3D | undefined)?.isObject3D) return on as THREE.Object3D; if (Array.isArray(on) && on.some(o => (o as THREE.Object3D)?.isObject3D)) { const g = on.find(o => (o as THREE.Object3D)?.isObject3D) as THREE.Object3D; return g; }
    if (typeof on === 'string') { const o = this.arm.scene.getObjectByName(normalId(on)); if (o) return o; mended(`on: there is no part "${on.slice(0, 40)}" yet; what is under the bird is used`); } if (on === undefined || !at) return null;
    this.arm.scene.updateMatrixWorld(true); const ray = new THREE.Raycaster(new THREE.Vector3(at[0], (at[1] ?? 0) + 0.02, at[2] ?? 0), new THREE.Vector3(0, -1, 0)), near = ray.intersectObjects(this.arm.scene.children, true).find(h => !isBackdropMesh(h.object as THREE.Mesh)); return near && near.distance < 0.3 ? near.object : null;
  }
  /** A person from a description: build, pose, face, hair and clothes (people/human.ts). One assembly, with the places on it that other
   * things can be put. What is given to hold is moved into the hand, its grip where its own nothing is and its length along its own y. */
  human = (id: string, spec: HumanSpec = {}): THREE.Group & { places: Record<string, [number, number, number]> } => {
    // A man of snow or of dough is no person who is made of something, but a figure with a form of its own.
    { const f = madeAs(String(id), spec, true); if (f) { const o = this.madeOf(String(id), spec as unknown as Record<string, unknown>, f); this.askedAs.set(o, { call: 'body', id: String(id), spec: { ...(spec as Record<string, unknown>) } }); return o; } }
    const asked = { ...(spec && typeof spec === 'object' ? spec : {}) } as Record<string, unknown>;
    // "with: 'spoon'", and nobody made one: a plain one is made for them.
    { const d = asked.doing as Record<string, unknown> | undefined, w = d && typeof d === 'object' && typeof d.with === 'string' ? d.with : null, t = w && !this.close(w) ? implement(w) : null; if (t) spec = { ...spec, doing: { ...d, with: this.thing(`${normalId(id)}-${t.word}`.slice(0, 44), t.spec as unknown as ThingSpec) } } as HumanSpec; }
    // "at: 'armchair'" of somebody who sits is what they sit on; who stands at a table or a stall is behind it, and before what is taller than they are.
    const given = (spec as { at?: unknown } | null)?.at, there = typeof given === 'string' ? this.whose(given)?.o ?? this.named(given)[0]?.o ?? null : (given as THREE.Object3D | undefined)?.isObject3D ? given as THREE.Object3D : null; spec = { ...(spec && typeof spec === 'object' ? spec : {}) };
    if (there) { const b = new THREE.Box3().setFromObject(there), c = b.getCenter(new THREE.Vector3()); if (ridden(spec as Record<string, unknown>, there, false)) { delete spec.at; spec.on = there; } else if (this.settles(spec as Record<string, unknown>, there)) (spec as { pose?: unknown }).pose = 'sit'; if (spec.on === there) { /* astride it */ } else if (Kit.sits(spec)) { delete spec.at; if (!(spec.seat as THREE.Object3D | undefined)?.isObject3D) spec.seat = there; } else { const low = b.max.y - b.min.y < 1.35; spec.at = [c.x, Math.max(0, b.min.y), low ? b.min.z - 0.3 : b.max.z + 0.34]; spec.facing ??= 0; } }
    else if (typeof given === 'string') { mended(`human "${id}": at is [x, y, z], or a chair and its id; there is no "${given.slice(0, 30)}" yet, so the middle of the scene is used`); spec.at = [0, 0, 0]; }
    // Who sits where a chair or a stool stands sits on that, whatever else of the height of a seat is there: a wheel, a table, a crate.
    if (Kit.sits(spec) && !spec.seat && !spec.on && (spec as { in?: unknown }).in === undefined) { const p = asPoint(spec.at); if (p) { let best: THREE.Object3D | null = null, far = 0.4; for (const o of this.arm.scene.children) { const s = WHOLE.has(o) && !LIVES.has(o) && !o.userData.armatureCarries ? (o as { places?: Record<string, number[]> }).places?.seat : undefined; if (!s) continue; const d = Math.hypot(s[0] - p[0], s[2] - (p[p.length > 2 ? 2 : 1] ?? 0)); if (d < far) { far = d; best = o; } } if (best) (spec as { seat?: unknown }).seat = best; } }
    if (!(spec as { held?: boolean }).held && (!Kit.sits(spec) || (spec as { in?: unknown }).in !== undefined || (spec as { street?: unknown }).street !== undefined)) spec = this.sited('human', id, spec, [0.62, 1.7, 0.5]); const outer = this.forNow; this.forNow = []; const meant = sense(String(id), spec, this.senses(String(id))), forThem = this.forNow; this.forNow = outer; spec = meant.spec;
    // What is held may be named by its id, as everything else may.
    { const h = (spec as { hold?: Record<string, unknown> } | null)?.hold, named = (x: unknown): unknown => (typeof x === 'string' ? this.close(x) ?? x : x); if (h && typeof h === 'object' && !(h as { isObject3D?: boolean }).isObject3D) spec = { ...spec, hold: Object.fromEntries(Object.entries(h).map(([k, v]) => [k, typeof v === 'string' ? named(v) : v && typeof v === 'object' && !(v as THREE.Object3D).isObject3D && !(v as THREE.BufferGeometry).isBufferGeometry ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([n, q]) => [n, /^(part|thing|object)$/.test(n) ? named(q) : q])) : v])) } as HumanSpec; }
    const works = !!spec && typeof spec === 'object' && ((spec as { doing?: unknown }).doing !== undefined || typeof (spec as { reach?: unknown }).reach === 'object'), world = works ? worldOf(this.arm.scene, { find: x => ((x as THREE.Object3D)?.isObject3D ? x as THREE.Object3D : typeof x === 'string' ? this.arm.scene.getObjectByName(normalId(x)) ?? this.close(x, String(id)) ?? this.named(x)[0]?.o ?? null : null), ground: m => COUNTRY.has(m) || LAID.has(m) || /^(ground|floor|stage)/i.test(m.name), air: m => isBackdropMesh(m) || (m as THREE.InstancedMesh).isInstancedMesh === true || GROWN.has(m) || STREWN.has(m), room: this.placed?.walls() ?? null }) : null;
    const made = human(String(id), spec, { seed: this.arm.seed, ...(world ? { world } : {}) }), at = made.stand?.at ?? asPoint(spec?.at) ?? [0, 0, 0], facing = made.stand?.facing ?? (Number(spec?.facing) || 0), turn = new THREE.Matrix4().makeRotationY(deg(facing)).setPosition(at[0], at[1], at[2] ?? 0), places: Record<string, [number, number, number]> = {};
    // Who turns over, dives or stands on the hands: the whole body goes round the hips, and its lowest point is where that has it.
    if (made.whole && !made.rig) { const W = made.whole, tall = made.bones.size.height * made.scale, c = new THREE.Vector3(...W.about), v = new THREE.Vector3(); turn.multiply(new THREE.Matrix4().makeTranslation(c.x, c.y, c.z)).multiply(new THREE.Matrix4().makeRotationX(deg(W.pitch ?? 0))).multiply(new THREE.Matrix4().makeRotationZ(deg(W.side ?? 0))).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)); let low = Infinity; for (const p of made.pieces) { const P = p.geometry.getAttribute('position'); for (let q = 0; q < P.count; q += 3) { if (W.belly && (Math.abs(P.getX(q)) > 0.08 * tall || P.getY(q) < 0.36 * tall || P.getY(q) > 0.8 * tall)) continue; low = Math.min(low, v.fromBufferAttribute(P, q).applyMatrix4(turn).y); } } if (W.feet) low = v.set(0, 0, 0).applyMatrix4(turn).y; if (Number.isFinite(low)) turn.premultiply(new THREE.Matrix4().makeTranslation(0, (at[1] || 0) + (W.lift ?? 0) - low, 0)); }
    const parts: THREE.Object3D[] = made.pieces.map(p => {
      const mesh = this.part(`${normalId(id)}-${p.name}`, made.rig ? p.geometry : p.geometry.applyMatrix4(turn), p.material, { fixed: true, finish: false }); if (!made.rig) return mesh;
      // Who moves is one skeleton with everything over it.
      const s = new THREE.SkinnedMesh(mesh.geometry, mesh.material); s.name = mesh.name; s.userData = mesh.userData; s.frustumCulled = false; mesh.removeFromParent(); this.fixed.delete(mesh); this.arm.scene.add(s); this.fixed.add(s); return s;
    });
    for (const p of parts) { this.arm.allow.detached(p.name, 'worn on the body'); p.userData.armatureFine = /-(head|eyes?|cornea|brows|lashes|teeth|hand|nails)\b/.test(p.name) ? 0.1 : 0.25; if (/-(hair|beard|brows?|lashes|stubble|moustache)/.test(p.name)) p.userData.armatureFlat = true; }
    for (const [k, v] of Object.entries(made.places)) places[k] = new THREE.Vector3(...v).applyMatrix4(turn).toArray() as [number, number, number];
    const held: (THREE.Object3D | string)[] = [], inHand: { o: THREE.Object3D; i: number; rel?: THREE.Matrix4 }[] = []; for (const [i, q] of made.grips.entries()) {
      const it = q.thing as THREE.Object3D & THREE.BufferGeometry, o = it?.isBufferGeometry ? this.part(`${normalId(id)}-held-${q.side}`, it, mat.pbr({ color: 0x8a7a66, roughness: 0.6 })) : it?.isObject3D ? it : null; if (o && !o.userData.armatureStood) o.userData.armatureStood = { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), at: Object.fromEntries(Object.entries((o as { places?: Record<string, number[]> }).places ?? {}).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, [...v]])) }; if (!o) { mended(`human "${id}": hold.${q.side} takes a part, an assembly or a geometry; nothing is held`); continue; }
      const [x, y, z] = q.turn.map(v => new THREE.Vector3(...v)), m = turn.clone().multiply(new THREE.Matrix4().makeBasis(x, y, z).setPosition(...q.at)); o.updateWorldMatrix(true, false); const go = m.clone().multiply(o.matrixWorld.clone().invert()), with2 = this.riding(o, parts); if (o.parent) m.premultiply(o.parent.matrixWorld.clone().invert()); m.decompose(o.position, o.quaternion, new THREE.Vector3()); o.updateMatrixWorld(true); for (const p of Object.values((o as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(p) && p.length === 3) { const v = new THREE.Vector3(...(p as [number, number, number])).applyMatrix4(go); p[0] = v.x; p[1] = v.y; p[2] = v.z; } const it2 = o.name || o; this.arm.allow.detached(it2, 'held in the hand'); this.arm.allow.floating(it2, 'held in the hand'); held.push(it2); inHand.push({ o, i }); for (const r of with2) { this.goes(r, o, go); if (made.rig && !r.userData.armatureAir) inHand.push({ o: r, i, rel: o.matrixWorld.clone().invert().multiply(r.matrixWorld) }); }
    }
    const group = this.assembly(id, parts); if (made.rig) this.moves(id, group, parts, made.rig, turn, inHand, [at[0], at[1] || 0, at[2] ?? 0]); this.whole(group, made.rig?.way ? THREE.MathUtils.radToDeg(made.rig.at(0).root!.yaw) /* who goes somewhere looks where they go */ : facing, true, /hair|brow|lash|beard|shirt|trouser|skirt|dress|coat|jacket|jumper|scarf|apron|cloak|sewn|hem/, places); for (const o of meant.on) this.arm.allow.overlap(o.name || o, group.name, 'sits on it'); if (meant.on.length) group.userData.armatureOn = meant.on; if (made.whole && ((made.whole.lift ?? 0) > 0.01 || (made.whole.lift ?? 0) < -0.01)) { this.arm.allow.floating(group.name, 'in the air, or in the water'); if ((made.whole.lift ?? 0) < 0) this.arm.allow.outside(group.name, 'in the water'); group.userData.armatureAloft = true; } if (made.cut !== null) { group.userData.armatureCut = made.cut + at[1]; this.arm.allow.floating(group.name, 'a bust or a half figure, which ends in the air'); } for (const o of held) { this.arm.allow.overlap(o, group.name, 'held in the hand'); for (const q of held) if (q !== o) this.arm.allow.overlap(o, q, 'held together'); const it = typeof o === 'string' ? this.arm.scene.getObjectByName(o) : o; if (it) { it.userData.armatureHeld = true; it.userData.armatureHeldBy = group; } }
    // Who digs has the blade in the ground.
    if (works && /\b(dig|hoe|rak|till|shovel|plough|plow|weed|plant)/i.test(String((spec.doing as { what?: unknown } | undefined)?.what ?? spec.doing ?? ''))) for (const o of held) this.arm.allow.outside(o, 'it goes into the ground');
    // What the work is done on: the tool is in it and the hands lie on it.
    if (world && made.stand) for (const o of new Set([...made.touched, ...held.flatMap(h => (typeof h === 'string' ? this.arm.scene.getObjectByName(h) ?? [] : h)).flatMap(h => { const b = new THREE.Box3().setFromObject(h); return world.near(b.getCenter(new THREE.Vector3()).toArray() as [number, number, number], Math.max(...b.getSize(new THREE.Vector3()).toArray()) / 2).filter(x => new THREE.Box3().setFromObject(x).intersectsBox(b)); })])) { if (held.includes(o.name) || held.includes(o)) continue; this.arm.allow.overlap(o.name || o, group.name, 'the work is done there'); for (const h of held) this.arm.allow.overlap(h, o.name || o, 'the work is done there'); }
    group.userData.armatureHands = { free: (['right', 'left'] as const).filter((s, i) => !made.busy[i] && !made.grips.some(q => q.side === s || q.both)), at: [at[0], at[1] || 0, at[2] ?? 0] }; this.askedAs.set(group, { call: 'human', id: String(id), spec: asked }); this.madeFor.set(group, forThem); Object.assign(group.userData, { armatureTall: made.bones.size.height * made.scale, armatureStance: made.bones.stance }); Object.assign(group, { places }); if (meant.with) this.withOne(group, meant.with, !!meant.held); if (meant.tends) group.userData.armatureTends = meant.tends; return group as THREE.Group & { places: typeof places };
  };
  /** Somebody made again under their own name: the names go with the one who had them, and whatever was said of that one is said of the new one. */
  private anew(who: THREE.Object3D, id: string, spec: Record<string, unknown>): THREE.Object3D {
    const had0 = this.askedAs.get(who), call = had0?.call ?? 'human', at0 = who.parent, gone: { o: THREE.Object3D; had: { call: string; id: string; spec: Record<string, unknown> } | undefined }[] = [], held = this.arm.scene.children.filter(o => o.userData.armatureHeldBy === who).map(o => ({ o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() })); who.traverse(o => { if (o.name) this.ids.delete(o.name); }); who.removeFromParent(); this.placed?.leaves(who.name); this.askedAs.delete(who); for (const o of this.madeFor.get(who) ?? []) if (o.parent && !this.arm.scene.children.some(q => q !== who && ((q.userData.armatureOn as THREE.Object3D[] | undefined) ?? []).includes(o))) { gone.push({ o, had: this.askedAs.get(o) }); o.traverse(q => { if (q.name) this.ids.delete(q.name); }); o.removeFromParent(); this.placed?.leaves(o.name); this.askedAs.delete(o); } /* and what was made plain for them, which is made anew or not wanted any more */ for (let i = this.motion.motions.length - 1; i >= 0; i--) if (this.motion.motions[i].objects.includes(who)) this.motion.motions.splice(i, 1); /* what moved the one who was there goes with them */ 
    // What the one who was there had in hand is where it was put again, before anybody takes it up anew.
    for (const o of this.arm.scene.children) { const was = o.userData.armatureStood as { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3; at: Record<string, number[]> } | undefined; if (o.userData.armatureHeldBy !== who || LIVES.has(o)) continue; delete o.userData.armatureHeldBy; delete o.userData.armatureHeld; if (was) { o.position.copy(was.p); o.quaternion.copy(was.q); o.scale.copy(was.s); o.updateMatrixWorld(true); const P = (o as { places?: Record<string, number[]> }).places; if (P) for (const [k, v] of Object.entries(was.at)) P[k] = [...v]; } }
    let next: THREE.Object3D; try { next = (this as unknown as Record<string, (id: string, spec: unknown) => THREE.Object3D>)[call](id, spec); } catch (e) {
      // What cannot be made so stays as it was, with what was made for it and what it had in hand: it is not lost.
      if (!at0) throw e; for (const o of [...this.arm.scene.children]) if (o !== who && o.name === who.name) o.removeFromParent(); for (const { o, had } of [{ o: who, had: had0 }, ...gone]) { (o === who ? at0 : this.arm.scene).add(o); o.traverse(q => { if (q.name) this.ids.add(q.name); }); if (had) this.askedAs.set(o, had); } for (const h of held) { h.o.position.copy(h.p); h.o.quaternion.copy(h.q); h.o.scale.copy(h.s); h.o.updateMatrixWorld(true); h.o.userData.armatureHeldBy = who; h.o.userData.armatureHeld = true; } mended(`${id}: it could not be made anew (${(e as Error).message.slice(0, 120)}); it stays as it was`); return who;
    }
    if (this.waits.some(w => w.shell === next)) { this.wake(true); next = this.standsFor.get(next) ?? next; /* it waited for a thing of that name, and there is none */ } this.standsFor.set(who, next); this.nowMeant(); return next;
  }
  /** Made anew, and where it was taken since it was first put down: by itself it would stand where the call put it. */
  private anewThere(who: THREE.Object3D, id: string, spec: Record<string, unknown>): THREE.Object3D {
    const places = (o: THREE.Object3D): Record<string, number[]> => (o as { places?: Record<string, number[]> }).places ?? {}, was = { ...places(who) }, old = new THREE.Box3().setFromObject(who), d = who.position, p = asPoint(spec.at), /* it is built where it is now: what it looks at and reaches for is told in the world */ there = d.lengthSq() > 1e-8 && (p || spec.at === undefined) ? { ...spec, at: p && p.length === 2 ? [p[0] + d.x, 0, p[1] + d.z] : [(p?.[0] ?? 0) + d.x, (p?.[1] ?? 0) + (Math.abs(d.y) > 0.02 ? d.y : 0), (p?.[2] ?? 0) + d.z] } : spec, next = this.anew(who, id, there), now = places(next), key = ['back', 'rump', 'breast', 'chest'].find(k => was[k] && now[k]), by = key ? new THREE.Vector3(was[key][0] - now[key][0], was[key][1] - now[key][1], was[key][2] - now[key][2]) : old.getCenter(new THREE.Vector3()).sub(new THREE.Box3().setFromObject(next).getCenter(new THREE.Vector3())); if (by.length() > 1e-4) for (const o of this.along(next)) this.carryBy(o, by); return next;
  }
  /** Its tongue goes into what it is said to go into: straight on from its mouth, to a little behind the surface. */
  private licks(who: THREE.Object3D, into: THREE.Object3D, said: string): void {
    const had = this.askedAs.get(who), P = (who as { places?: Record<string, number[]> }).places ?? {}, m = P.mouth ?? P.nose; if (!had || !m || (had.spec.tongue && typeof had.spec.tongue === 'object')) return; const B = new THREE.Box3().setFromObject(into), c = B.getCenter(new THREE.Vector3()), from = new THREE.Vector3(m[0], m[1], m[2]), to = new THREE.Vector3(c.x, Math.max(B.min.y + 0.12 * (B.max.y - B.min.y), Math.min(B.max.y - 0.1 * (B.max.y - B.min.y), m[1])), c.z), way = to.clone().sub(from).normalize(), ray = new THREE.Raycaster(from, way, 0, 20); into.updateMatrixWorld(true); const hit = ray.intersectObject(into, true)[0], far = hit ? hit.distance : from.distanceTo(to), at = from.clone().addScaledVector(way, far + 0.04 + 0.1 * far);
    this.anewThere(who, had.id, { ...had.spec, tongue: { to: at.toArray() } }); mended(`${had.id}: "${said.slice(0, 60)}": its tongue goes into ${into.name} now (tongue: { to: [x, y, z] })`);
  }
  /** An animal that looks at the viewer looks into the camera, wherever that came to stand: it was built when nobody knew where that would be. */
  private meetsEyes(cam: THREE.Camera): void {
    cam.updateMatrixWorld(true); const eye = cam.getWorldPosition(new THREE.Vector3()); for (const o of [...this.arm.scene.children]) { const had = this.askedAs.get(o), head = had?.spec.head as Record<string, unknown> | undefined; if (!had || !/^(?:bird|body)$/.test(had.call) || had.spec.move || o.userData.armatureWay || o.userData.armatureHeldBy || !head || typeof head !== 'object' || head.look !== 'viewer') continue; const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()), off = THREE.MathUtils.radToDeg(Math.atan2(eye.x - c.x, eye.z - c.z) - Math.atan2(-c.x, 9 - c.z)); if (Math.abs(((off + 540) % 360) - 180) < 14) continue; const held = this.arm.scene.children.filter(q => q.userData.armatureHeldBy === o && q.userData.armatureTrails); const next = this.anewThere(o, had.id, { ...had.spec, head: { ...head, look: eye.toArray() } }); for (const q of held) this.trails(next, q); }
  }
  /** Somebody made again with something changed of what was asked for, to answer what another does with them. */
  private answers(who: THREE.Object3D, change: Record<string, unknown>): THREE.Object3D {
    const had = this.askedAs.get(who); if (!had || !who.parent || this.answering.has(had.id)) return who; /* two who talk to each other answer once, and not each other for ever */
    const as = (v: unknown): string => (v && typeof v === 'object' ? JSON.stringify(v, (_k, q) => ((q as THREE.Object3D | null)?.isObject3D ? (q as THREE.Object3D).uuid : q)) : String(v)); if (Object.entries(change).every(([k, v]) => as(had.spec[k]) === as(v))) return who; // nothing in it is new
    const spec: Record<string, unknown> = { ...had.spec }, stood = (who.userData.armatureHands as { at?: number[] } | undefined)?.at; if (change.arms !== undefined || change.pose !== undefined || change.at !== undefined) delete spec.doing; for (const [k, v] of Object.entries(change)) if (v === undefined) delete spec[k]; else spec[k] = v; if (change.at === undefined && stood && !/^(sit|kneel)$/.test(String(who.userData.armatureStance ?? ''))) { spec.at = [...stood]; delete spec.on; }
    // What was in a hand that is wanted now goes into the other one.
    const arms = change.arms as Record<string, unknown> | undefined, hold = spec.hold && typeof spec.hold === 'object' && !(spec.hold as THREE.Object3D).isObject3D ? { ...spec.hold as Record<string, unknown> } : null; if (arms && hold) { for (const s of ['right', 'left']) if (arms[s] && hold[s] !== undefined) { const o = s === 'right' ? 'left' : 'right'; if (!arms[o] && hold[o] === undefined) hold[o] = hold[s]; delete hold[s]; } spec.hold = hold; }
    this.answering.add(had.id); try { return this.anew(who, had.id, spec); } finally { this.answering.delete(had.id); }
  }
  private readonly answering = new Set<string>();
  /** What was made plain for somebody because nobody had made it: a tray, a pair of poles, a rope. */
  private readonly madeFor = new WeakMap<THREE.Object3D, THREE.Object3D[]>();
  private forNow: THREE.Object3D[] = [];
  /** Who does something with somebody else: that one is made again to answer it, and the two may touch. */
  private withOne(me: THREE.Object3D, w: { who: THREE.Object3D; change: Record<string, unknown> | null; faced?: boolean }, held: boolean): void {
    const other = w.change ? this.answers(w.who, w.change) : w.who; this.partner.set(me, other); this.partner.set(other, me); if (w.faced) for (const o of [me, other]) o.userData.armaturePair = [me, other];
    this.arm.allow.overlap(other.name || other, me.name, 'they are with one another'); const up = held ? me : w.change?.held ? other : null, by = up === me ? other : me; if (up) { this.arm.allow.floating(up.name || up, 'somebody carries them'); up.userData.armatureOn = [by]; up.userData.armatureHeldBy = by; }
  }
  /** What everybody was asked for with, for when more is heard of them afterwards. */
  private readonly askedAs = new Map<THREE.Object3D, { call: string; id: string; spec: Record<string, unknown> }>();
  /** Somebody of whom only a sentence tells that they work: the same person made again in their place, with that to do: { what: 'shape', with: clay, at: wheel }. Whoever has something to do or to hold, or goes somewhere, is left as they are: null. */
  atWork = (who: THREE.Object3D, doing: { what: string; with?: unknown; at?: unknown }): THREE.Object3D | null => {
    const had = this.askedAs.get(who); if (!had || !who.parent || had.spec.doing !== undefined || had.spec.reach !== undefined || had.spec.hold !== undefined || (had.spec.move !== undefined && had.spec.move !== false)) return null;
    const { arms: _arms, spine: _spine, look: _look, ...rest } = had.spec; void _arms; void _spine; void _look; const next = this.anew(who, had.id, { ...rest, doing }); mended(`human "${had.id}": the picture is to show them at work (${doing.what}), and nothing was said of it in the call; they do it now (doing: { what, with, at } says so)`); return next;
  };
  /** What goes along when a thing is taken up into a hand: what lies in it or on it, what hangs in the air over it, and the steam that comes out of it. */
  private riding(o: THREE.Object3D, but: THREE.Object3D[]): THREE.Object3D[] {
    if (o.userData.armatureHow) return []; /* made for this hand a moment ago */ const stuck = this.arm.scene.children.filter(q => q.userData.armatureRides === o), b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), wide = Math.max(s.x, s.z), list = [...new Set([...stuck, ...this.along(o)])].filter(q => { if (stuck.includes(q)) return true; if (q === o || but.includes(q)) return false; const t = new THREE.Box3().setFromObject(q).getSize(new THREE.Vector3()); return Math.max(t.x, t.y, t.z) < 1.7 * wide + 0.05; }); if (b.isEmpty() || Math.max(s.x, s.y, s.z) > 1.3) return list; const ray = new THREE.Raycaster();
    for (const q of [...this.arm.scene.children]) {
      if (q === o || but.includes(q) || list.includes(q)) continue; if (q.userData.armatureAir) { const f = q.userData.armatureFrom as THREE.Object3D | number[] | undefined, p = Array.isArray(f) ? f : null; if (f === o || (p && p[0] > b.min.x && p[0] < b.max.x && p[2] > b.min.z && p[2] < b.max.z && p[1] > b.min.y - 0.05 && p[1] < b.max.y + 0.35)) list.push(q); continue; }
      if (!WHOLE.has(q) || GROWN.has(q) || COUNTRY.has(q) || LIVES.has(q) || q.userData.armatureHeldBy || q.userData.armatureHow) continue; const c = new THREE.Box3().setFromObject(q), t = c.getSize(new THREE.Vector3()), m = c.getCenter(new THREE.Vector3()); if (c.isEmpty() || Math.max(t.x, t.y, t.z) > 1.7 * wide + 0.05 || (t.x * t.y * t.z > 2.5 * s.x * s.y * s.z && Math.min(t.x, t.z) > 1.6 * Math.min(s.x, s.z)) /* a bucket does not lie in the brush that stands in it */) continue;
      const off = Math.max(b.min.x - m.x, m.x - b.max.x, b.min.z - m.z, m.z - b.max.z), up = c.min.y - b.max.y; if (off < 0 && m.y > b.min.y && up < 0.02) { list.push(q); continue; } if (off > 0.32 || up < -0.02 || up > 0.85) continue;
      ray.set(new THREE.Vector3(m.x, c.min.y - 0.004, m.z), new THREE.Vector3(0, -1, 0)); ray.far = 0.12; const under = ray.intersectObjects(this.arm.scene.children.filter(x => x !== q && x !== o), true)[0]; if (!under) list.push(q);
    } return list;
  }
  /** Taken along with what went into a hand, as it lay in it. Steam only goes where that has gone. */
  private goes(r: THREE.Object3D, o: THREE.Object3D, go: THREE.Matrix4): void {
    if (r.userData.armatureAir) { const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), f = r.userData.armatureAt as number[] | undefined; if (f) r.position.add(new THREE.Vector3(c.x - f[0], b.max.y - f[1], c.z - f[2])); r.updateMatrixWorld(true); return; }
    const m = go.clone().multiply(r.matrixWorld); if (r.parent) m.premultiply(r.parent.matrixWorld.clone().invert()); m.decompose(r.position, r.quaternion, r.scale); r.updateMatrixWorld(true); for (const p of Object.values((r as { places?: Record<string, number[]> }).places ?? {})) if (Array.isArray(p) && p.length === 3) { const v = new THREE.Vector3(...(p as [number, number, number])).applyMatrix4(go); p[0] = v.x; p[1] = v.y; p[2] = v.z; }
    r.userData.armatureHeld = true; this.arm.allow.floating(r.name || r, 'it goes with what is in the hand'); this.arm.allow.overlap(r.name || r, o.name || o, 'it lies in it');
  }
  /** Puts who moves over their skeleton, and has it go: on the spot, or along its way over the ground, with what they hold in their hands. */
  private moves(id: string, group: THREE.Group, parts: THREE.Object3D[], rig: NonNullable<ReturnType<typeof human>['rig']>, turn: THREE.Matrix4, inHand: { o: THREE.Object3D; i: number; rel?: THREE.Matrix4 }[], at: [number, number, number]): void {
    const still = turn.clone(), size = new THREE.Vector3(), way = new THREE.Matrix4(), put = new THREE.Matrix4(); for (const b of rig.bones) group.add(b); turn.decompose(group.position, group.quaternion, group.scale); group.updateMatrixWorld(true); for (const o of parts) (o as THREE.SkinnedMesh).bind(rig.skeleton, new THREE.Matrix4());
    if (rig.way) {
      // Where all of it goes, for whoever takes the picture or asks what is in the way.
      const box = new THREE.Box3(), first = rig.at(0).root!, pts: THREE.Vector3[] = [], turns: THREE.Vector3[] = []; for (const o of parts) { const g = (o as THREE.Mesh).geometry; if (!g.boundingBox) g.computeBoundingBox(); box.union(g.boundingBox!); } for (let i = 0; i <= 24; i++) { const r = rig.at((i / 24) * rig.seconds * (rig.closed ? 1 : 0.9999)).root!; way.makeRotationY(r.yaw).setPosition(r.x, at[1], r.z); for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) { const c = new THREE.Vector3(x, y, z).applyMatrix4(way); pts.push(c); turns.push(new THREE.Vector3(c.x - r.x + first.x, c.y, c.z - r.z + first.z)); } } group.userData.armatureWay = pts; group.userData.armatureTurns = turns;
    }
    this.motion.animate(`${normalId(id)}-${rig.kind}`, t => {
      const now = rig.at(t); if (now.root) { group.position.set(now.root.x, at[1], now.root.z); group.rotation.set(0, now.root.yaw, 0); way.compose(group.position, group.quaternion, group.scale); } else { still.decompose(group.position, group.quaternion, group.scale); way.copy(still); }
      for (const { o, i, rel } of inHand) { put.copy(way).multiply(now.grips[i]); if (rel) put.multiply(rel); if (o.parent) { o.parent.updateWorldMatrix(true, false); put.premultiply(o.parent.matrixWorld.clone().invert()); } put.decompose(o.position, o.quaternion, size); }
    }, { duration: rig.seconds, loop: rig.closed ? 'repeat' : 'once', objects: [group, ...inHand.map(h => h.o)] });
  }
  /** What the scene tells of whoever is described: what a word stands for, where a face is, what bears them (people/sense.ts). */
  private senses(id: string): Round {
    const scene = this.arm.scene, me = normalId(id), shell = this.placed?.walls()?.shell ?? null, under = (m: THREE.Object3D, o: THREE.Object3D | null): boolean => { for (let q: THREE.Object3D | null = m; q; q = q.parent) if (q === o) return true; return false; }, high = (g: Record<string, unknown>): number => { const H = typeof g.height === 'number' && g.height > 0.3 ? (g.height > 40 ? g.height / 100 : g.height) : typeof g.age === 'number' && g.age < 15 ? 0.78 + 0.062 * g.age : 1.68; return Kit.sits(g) ? 0.45 * Math.min(1, H / 1.5) + 0.43 * H : 0.93 * H; };
    const people = (): { name: string; eyes: [number, number, number] }[] => [...scene.children.filter(o => o.userData.armatureHands && o.name !== me).map(o => ({ name: o.name, eyes: ((o as { places?: Record<string, number[]> }).places?.eyes ?? new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).toArray()) as [number, number, number] })), ...this.waits.filter(w => w.call === 'human' && w.shell.name !== me).map(w => { const g = (w.spec && typeof w.spec === 'object' ? w.spec : {}) as Record<string, unknown>, on = typeof g.at === 'string' ? this.there(g.at) : (g.at as THREE.Object3D | undefined)?.isObject3D ? g.at as THREE.Object3D : typeof g.on === 'string' ? this.there(g.on) : null, a = on ? new THREE.Box3().setFromObject(on).getCenter(new THREE.Vector3()).setY(0).toArray() : asPoint(g.at) ?? [0, 0, 0]; return { name: w.shell.name, eyes: [a[0], (Kit.sits(g) ? 0 : a[1] || 0) + high(g), a[2] ?? 0] as [number, number, number] }; })];
    return {
      ground: { scene, indoors: !!shell, say: mended, solid: m => !isBackdropMesh(m) && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && (!GROWN.has(m) || m.userData.armatureRock === true) && !STREWN.has(m) && !WATER.has(m) && !((m.material as THREE.Material)?.transparent && ((m.material as THREE.Material).opacity ?? 1) < 0.2), ground: m => COUNTRY.has(m) || LAID.has(m) || HORIZON.has(m) || /^(ground|floor|stage|land)\b/i.test(m.name) || (!!shell && under(m, shell)), whole: o => wholeOf(o) ?? ((): THREE.Object3D => { let t = o; while (t.parent && !(t.parent as THREE.Scene).isScene) t = t.parent; return t; })() },
      find: k => { const f = this.whose(k) ?? this.named(k)[0] ?? this.spoken(k); return f ? { o: f.o, at: f.at ? f.at.toArray() as [number, number, number] : null } : null; },
      face: n => { const P = people(), k = normalId(n), one = P.find(p => p.name === k); if (one) return one.eyes; const W = n.toLowerCase().split(/[^a-z]+/).filter(x => x.length > 2), by = P.filter(p => p.name.toLowerCase().split(/[^a-z]+/).some(x => W.includes(x))); if (by.length === 1) return by[0].eyes; if (P.length && /^(each other|one another|him|her|them|other|the other|friend|partner|companion|(old |young |little )?(man|woman|girl|boy|child|kid|person|mother|father|son|daughter|baby|customer|patient|student|teacher|dog walker))$/.test(n.trim().toLowerCase())) return P.length === 1 || /other|another/.test(n) ? P[0].eyes : null; return null; },
      stool: (at, facing, h) => { const o = (this as unknown as { seat(id: string, spec: object): THREE.Object3D }).seat(`${id}-stool`, { made: 'wood', back: 0, height: Math.round(h * 100) / 100, width: 0.36, at: [at[0], at[1], at[2]], facing }); mended(`human "${id}" sits where nothing is to sit on: a stool ${h.toFixed(2)} m high is put there (at: 'chair', a seat or a bench made before, is better)`); return o; },
      small: (word0, more) => { const word = word0.normalize('NFD').replace(/[\u0300-\u036f]/g, '') /* an épée is an epee */, n0 = normalId(`${id}-${word}`.slice(0, 40)), n = this.arm.scene.getObjectByName(n0) ? `${n0}-2` : n0, own = handy(word, more.color ?? more.colour, Number(more.tall) || undefined), t = own ? null : implement(word), theirs = <T extends THREE.Object3D | null>(o: T): T => { if (o) this.forNow.push(o); return o; }; if (t && !/^(cup|cloth)$/.test(t.word)) return theirs(this.thing(n, { ...t.spec, ...(more.at ? { at: more.at } : {}), ...(typeof more.facing === 'number' ? { facing: more.facing } : {}) } as unknown as ThingSpec)); if (!own) return theirs(this.places.small(n, word, more)); const parts = own.pieces.map(p => this.part(`${n}-${p.name}`, p.geometry, p.material, { fixed: true, finish: false })), g = this.assembly(n, parts); this.whole(g, 0, false, null, {}); g.userData.armatureHow = own.tells; for (const p of parts) this.arm.allow.detached(p.name, 'part of what is in the hand'); return theirs(g); },
      thing: spec => { const p = (spec.parts as { part?: unknown }[] | undefined)?.[0]?.part, n = normalId(`${id}-${typeof p === 'string' ? p : 'held'}`.slice(0, 40)); const o = this.thing(this.arm.scene.getObjectByName(n) ? `${n}-2` : n, spec as ThingSpec); this.forNow.push(o); return o; },
      space: () => this.outdoor?.time === 'space',
      raises: (o, least) => { const under = new THREE.Box3().setFromObject(o).min.y, by = Math.max(Number(o.userData.armatureSetDown) || 0, least) - under; if (by < 0.02) return; for (const q of this.along(o)) { this.carryBy(q, new THREE.Vector3(0, by, 0)); q.userData.armatureStays = true; this.arm.allow.floating(q.name || q, 'it is jacked up over who lies under it'); } },
      water: (x, z) => { let y: number | null = null; const b = new THREE.Box3(); scene.traverse(o => { if (!WATER.has(o as THREE.Mesh)) return; b.setFromObject(o); if (x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z) y = Math.max(y ?? -Infinity, b.max.y); }); return y; },
      vehicle: (kind, at, facing) => { const n = normalId(`${id}-${kind}`.slice(0, 40)); return this.vehicle(this.arm.scene.getObjectByName(n) ? `${n}-2` : n, { kind, at, facing } as VehicleSpec); },
      people: () => scene.children.filter(o => o.userData.armatureHands && o.name !== me), first: (who, change) => this.answers(who, change), asked: who => this.askedAs.get(who)?.spec ?? null,
      say: mended,
    };
  }
  /** A thing by the words its own description used: "flowers" is the bouquet one of whose parts is flowers. */
  private spoken(k: string): { o: THREE.Object3D; at: THREE.Vector3 | null } | null { const W = k.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2).map(w => w.replace(/s$/, '')), last = W[W.length - 1]; if (!last) return null; for (const [o, t] of this.toldOf) if (t.has(last) && o.parent) return { o, at: null }; return null; }
  private readonly toldOf = new Map<THREE.Object3D, Set<string>>();
  figurePoses = () => Object.keys(POSES);
  /** A person from a modelled base body (person.ts): scaled, posed by its bones, and baked to ordinary meshes. */
  person = async (id: string, opts: PersonOptions = {}): Promise<THREE.Group & { joints: Record<string, [number, number, number]> }> => {
    const p = await loadPerson(this.arm.assets, opts, POSES, fail);
    const parts = p.meshes.map(b => this.part(`${id}-${b.name}`, b.geometry, b.material ?? this.mat.surface(b.surface!.kind, { color: b.surface!.color }), { fixed: true, finish: false }));
    // What is worn stands off the skin by design, so it touches nothing.
    for (const b of p.meshes) if (b.surface || b.name === 'hair' || b.name === 'beard') this.arm.allow.detached(`${id}-${b.name}`, 'worn on the body');
    return Object.assign(this.assembly(id, parts), { joints: p.joints });
  };
  private scattered: { x: number; z: number; r: number }[] = [];
  scatter = (id: string, layers: { shape: THREE.BufferGeometry; material?: THREE.Material; lift?: number }[] | THREE.BufferGeometry, optsOrMaterial?: unknown, maybeOpts?: unknown): THREE.Object3D => {
    const where = `scatter "${String(id).slice(0, 40)}"`;
    // scatter(id, shape, material, opts) is the one-layer form.
    const one = layers instanceof THREE.BufferGeometry;
    const list = one ? [{ shape: layers as THREE.BufferGeometry, material: optsOrMaterial as THREE.Material | undefined }] : layers as { shape: THREE.BufferGeometry; material?: THREE.Material; lift?: number }[];
    let opts = ((one ? maybeOpts : optsOrMaterial) ?? {}) as { count?: number | 'dense'; within?: number[]; avoid?: (THREE.Object3D | string)[]; gap?: number; scale?: number[]; turn?: boolean; y?: number; seed?: number; on?: THREE.Object3D | string; slope?: number; between?: number[]; colors?: THREE.ColorRepresentation[] };
    if (!Array.isArray(list) || !list.length || list.length > 6 || list.some(l => !(l?.shape instanceof THREE.BufferGeometry))) fail(`${where}: give a shape, or 1 to 6 layers [{ shape, material, lift }], then { count, within: [xMin, zMin, xMax, zMax] }`);
    opts = { ...only(where, opts, ['count', 'within', 'avoid', 'gap', 'scale', 'turn', 'y', 'seed', 'on', 'slope', 'between', 'colors']) };
    const dense = opts.count === 'dense'; let count = dense ? 1 : opts.count === undefined ? 40 : num(opts.count, `${where} count`); if (opts.count === undefined) mended(`${where}: it has no count (how many, or 'dense'); 40 are stood`); if (!Number.isInteger(count) || count < 1 || count > 2000) { const k = Math.max(1, Math.min(2000, Math.round(count))); mended(`${where}: count is a whole number from 1 to 2000, or 'dense' for as many as close over the area, and was ${brief(count)}; ${k} is used`); count = k; }
    let w = opts.within; if (Array.isArray(w) && w.length === 4) w = [Math.min(w[0], w[2]), Math.min(w[1], w[3]), Math.max(w[0], w[2]), Math.max(w[1], w[3])];   // far before near is the same area
    if (!Array.isArray(w) || w.length !== 4 || w.some(v => typeof v !== 'number' || !Number.isFinite(v)) || !(w[2] > w[0]) || !(w[3] > w[1])) {
      // Without an area: over what they stand on, or a little further than what is there.
      const o = typeof opts.on === 'string' ? this.arm.scene.getObjectByName(normalId(opts.on)) : opts.on, b = new THREE.Box3(); if (o) b.setFromObject(o); else this.arm.scene.traverse(m => { if ((m as THREE.Mesh).isMesh && !HORIZON.has(m) && !isBackdropMesh(m)) b.expandByObject(m); }); if (b.isEmpty()) b.set(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 0, 5));
      const c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()), k = o ? 0.49 : 1, rx = Math.max(1, Math.min(200, z.x * k)), rz = Math.max(1, Math.min(200, z.z * k)); w = [c.x - rx, c.z - rz, c.x + rx, c.z + rz]; mended(`${where}: within is the area on the ground, [xMin, zMin, xMax, zMax] in metres; without one it is taken as [${w.map(brief).join(', ')}]`);
    }
    const gap = opts.gap === undefined ? 0.3 : num(opts.gap, `${where} gap`); let sc = typeof (opts.scale as unknown) === 'number' ? [(opts.scale as unknown as number) * 0.85, (opts.scale as unknown as number) * 1.15] : opts.scale ?? [0.8, 1.25]; if (Array.isArray(sc) && sc.length === 2 && sc[0] > sc[1]) sc = [sc[1], sc[0]];
    if (!Array.isArray(sc) || sc.length !== 2 || !(sc[0] > 0) || !(sc[1] >= sc[0]) || sc[1] > 20) { mended(`${where}: scale is [smallest, largest], such as [0.8, 1.25], which is used`); sc = [0.8, 1.25]; }
    const y = opts.y === undefined ? 0 : num(opts.y, `${where} y`);
    // The copies' footprint: the widest layer, about its own middle.
    const shapes = list.map(l => { const g = l.shape.index ? l.shape.toNonIndexed() : l.shape.clone(); if (!g.getAttribute('normal')) g.computeVertexNormals(); for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'color') g.deleteAttribute(n); g.computeBoundingBox(); return g; });
    const all = new THREE.Box3(); for (const g of shapes) all.union(g.boundingBox!);
    // The footprint is a circle about the shape's own origin, wide enough for a shape modelled off its centre.
    const radius = Math.max(Math.abs(all.min.x), Math.abs(all.max.x), Math.abs(all.min.z), Math.abs(all.max.z));
    // A shape with thousands of triangles, copied, is the whole budget: said here, where the count is known.
    let heavy = shapes.map(g => g.getAttribute('position').count / 3), total = heavy.reduce((t, n) => t + n, 0) * count; const LIMIT = 400_000;
    // A little over is the kit's to put right: the heavier shapes are thinned, then fewer copies stood. Far over is a mistake to be told of.
    if (total > LIMIT && total < LIMIT * 6) {
      void this.geo;   // the simplifier comes with the geometry helpers: an export must carry them too
      const room = Math.max(300, (LIMIT / count) * 0.9); shapes.forEach((g, i) => { if (heavy[i] < 900) return; const thin = lighter(g, Math.floor(room * (heavy[i] / heavy.reduce((t, n) => t + n, 0)))); if (thin && areaOf(thin) > areaOf(g) * 0.75) { const flat = thin.index ? thin.toNonIndexed() : thin; for (const n of Object.keys(flat.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'color') flat.deleteAttribute(n); flat.userData = { ...g.userData }; flat.computeBoundingBox(); shapes[i] = flat; } });
      heavy = shapes.map(g => g.getAttribute('position').count / 3); const each = heavy.reduce((t, n) => t + n, 0), fits = Math.floor(LIMIT / each); if (fits < count && fits >= count * 0.35) { this.arm.notes.push(`${where}: ${fits} copies stand, not ${count}: the shape is ${Math.round(each)} triangles and 400,000 is the most for one scatter. A lighter shape lets more stand.`); count = fits; } total = each * count;
    }
    if (total > LIMIT) { const each = heavy.reduce((t, n) => t + n, 0), fits = Math.floor(LIMIT / each); if (fits < 1) fail(`${where}: the shape alone is ${Math.round(each)} triangles, and one scatter may have 400,000; give it fewer (a lower subdivision, fewer segments, no geo.displace on a small thing)`); mended(`${where}: ${count} copies of ${Math.round(each)} triangles is over the 400,000 one scatter may have; ${fits} stand. A lighter shape lets more stand`); count = fits; }
    // On a surface (a terrain, a roof): each copy stands where the surface is, and not where it is steeper than \`slope\`.
    let on = opts.on === undefined || opts.on === null ? null : typeof opts.on === 'string' ? this.arm.scene.getObjectByName(normalId(opts.on)) ?? null : opts.on; if (typeof opts.on === 'string' && !on) mended(`${where}: on names "${opts.on.slice(0, 40)}", which is not a part yet${/^land$/i.test(opts.on) ? ' (look.outdoor({ ground }) lays it, so call that before scatter)' : ' (make the ground with part() before scattering on it)'}; they stand at height ${opts.y ?? 0}`);
    if (on && !(on as THREE.Mesh).isMesh) { let one: THREE.Object3D | null = null; on.traverse(o => { if (!one && (o as THREE.Mesh).isMesh) one = o; }); on = one; } const steep = opts.slope === undefined ? 40 : num(opts.slope, `${where} slope`);
    let span = opts.between; if (span !== undefined && (!Array.isArray(span) || span.length !== 2 || span.some(v => typeof v !== 'number' || !Number.isFinite(v)) || !(span[1] > span[0]))) { mended(`${where}: between is [lowest, highest], the heights in metres they grow between (a tree line); what was given is left out`); span = undefined; }
    const surface = on ? heightOn(on as THREE.Mesh) : null, land = surface && ((x: number, z: number) => { const h = surface(x, z); return h && (!span || (h.y >= span[0] && h.y <= span[1] - (span[1] - span[0]) * 0.18 * (1 + Math.sin(x * 0.031 + z * 0.017) * Math.cos(x * 0.011)))) ? h : null; }); let bare = 0;
    // What to keep clear of: the footprints of the parts named, or of every part but those covering most of the area.
    this.arm.scene.updateMatrixWorld(true);
    const area = (w![2] - w![0]) * (w![3] - w![1]), boxes: THREE.Box3[] = [];
    const add = (o: THREE.Object3D) => { const b = new THREE.Box3().setFromObject(o); if (!b.isEmpty()) boxes.push(b); };
    if (opts.avoid !== undefined) { for (const t of (Array.isArray(opts.avoid) ? (opts.avoid as unknown[]).flat(2) : [opts.avoid]) as (THREE.Object3D | string)[]) { const o = typeof t === 'string' ? this.arm.scene.getObjectByName(normalId(t)) : t; if (!(o instanceof THREE.Object3D)) { mended(`${where}: avoid names "${String(t).slice(0, 40)}", which is not a part, and it is left out`); continue; } add(o as THREE.Object3D); } }
    else this.arm.scene.traverse(o => { if (!(o as THREE.Mesh).isMesh || !o.userData.armaturePart || o.userData.armatureScatter || isBackdropMesh(o)) return; const b = new THREE.Box3().setFromObject(o); if (b.isEmpty() || b.max.y < y - 0.01) return; /* the ground: wide and flat, or what they stand on */ if (o === on || ((b.max.x - b.min.x) * (b.max.z - b.min.z) > area * 0.5 && b.max.y <= y + 0.5)) return; boxes.push(b); });
    let x0 = ((opts.seed ?? this.arm.seed) * 2654435761 + [...String(id)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261)) >>> 0 || 1;
    const rnd = () => (x0 = (Math.imul(x0, 1664525) + 1013904223) >>> 0) / 4294967296;
    const placed: { x: number; y: number; z: number; r: number; s: number; turn: number }[] = [];
    // A wood, a hedge: how many it takes, and how light the far ones have to be, is worked out from the camera.
    const levels: THREE.BufferGeometry[][] = [shapes]; let level: number[] = [], clumps: number[] = [];
    if (dense) {
      void this.geo; const heavyAll = heavy.reduce((t, n) => t + n, 0), flatten = (g: THREE.BufferGeometry) => { const f = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(f.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'color') f.deleteAttribute(n); f.computeBoundingBox(); return f; };
      const mid = shapes.map((g, i) => { const thin = heavy[i] > 260 ? lighter(g, 220) : null; return thin && areaOf(thin) > areaOf(g) * 0.6 ? flatten(thin) : g; }), far = shapes.map(g => (g.getAttribute('position').count / 3 > 60 ? outline(g) : g)); for (const l of [mid, far]) if (shapes.some(g => g.getAttribute('color'))) l.forEach((g, i) => { if (!shapes[i].getAttribute('color')) g.deleteAttribute('color'); }); else for (const g of l) g.deleteAttribute('color');
      const midAll = mid.reduce((t, g) => t + g.getAttribute('position').count / 3, 0), farAll = far.reduce((t, g) => t + g.getAttribute('position').count / 3, 0), taken = new Near(Math.max(1, radius * 4)); if (opts.avoid === undefined) for (const p of this.scattered) taken.add(p);
      const tall = all.max.y - all.min.y, heights = new Map<string, number>(), key = (x: number, z: number) => `${x},${z}`, places = densePlaces({ area: w!, radius, height: tall, scale: sc, gap: opts.gap === undefined ? -0.7 * radius : gap, sight: sightOf([...this.arm.cameras.values()][0]?.camera ?? [...this.arm.cameras.values()][0]), triangles: [heavyAll, midAll, farAll], most: 7000, limit: 150_000, rnd,
        free: (x, z, r) => !boxes.some(b => x + r * 0.6 > b.min.x && x - r * 0.6 < b.max.x && z + r * 0.6 > b.min.z && z - r * 0.6 < b.max.z) && !taken.hits(x, z, q => (q + r) * 0.6),
        ground: (x, z) => { if (!land) return y; const h = land(x, z); if (!h || h.slope > steep) { bare++; return null; } heights.set(key(x, z), h.y); return h.y; } });
      levels.push(mid, far); for (const p of places) for (let k = 0; k < p.clump; k++) { const a = p.turn + k * 2.4, d = k ? p.r * 1.15 : 0, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, h = !k ? heights.get(key(p.x, p.z)) ?? y : land ? land(x, z)?.y ?? heights.get(key(p.x, p.z))! : y; placed.push({ x, y: h, z, r: p.r, s: p.s * (k ? 0.75 + 0.35 * rnd() : 1), turn: a }); level.push(p.level); clumps.push(p.clump); }
      count = placed.length; this.arm.notes.push(`${where}: ${count} copies close over the area, ${level.filter(l => l === 2).length} of them far off and drawn light`);
    }
    for (let tries = 0; !dense && tries < count * (land ? 60 : 40) && placed.length < count; tries++) {
      const s0 = sc[0] + (sc[1] - sc[0]) * rnd(), r = radius * s0, x = w![0] + r + rnd() * (w![2] - w![0] - 2 * r), z = w![1] + r + rnd() * (w![3] - w![1] - 2 * r), turn = opts.turn === false ? 0 : rnd() * Math.PI * 2;
      if (w![2] - w![0] < 2 * r || w![3] - w![1] < 2 * r) continue;   // this copy is wider than the area
      if (boxes.some(b => x + r + gap > b.min.x && x - r - gap < b.max.x && z + r + gap > b.min.z && z - r - gap < b.max.z)) continue;
      if (placed.some(p => Math.hypot(p.x - x, p.z - z) < p.r + r + gap)) continue;
      // Copies from earlier scatters are kept clear of one by one (their mesh's box would cover the whole area).
      if (opts.avoid === undefined && this.scattered.some(p => Math.hypot(p.x - x, p.z - z) < p.r + r + gap)) continue;
      let py = y; if (land) { const h = land(x, z); if (!h || h.slope > steep) { bare++; continue; } py = h.y; }
      placed.push({ x, y: py, z, r, s: s0, turn });
    }
    if (!placed.length) {
      // Nothing is free there: they are left out, and what the program does with them next still holds.
      mended(`${where}: no copy fits in the area clear of the other parts, so there are none; widen within, lower gap or scale, or name what to avoid${bare ? ` (${bare} places were off the surface or steeper than ${steep} degrees)` : ''}`);
      for (const l of levels) for (const g of l) g.dispose(); const none = new THREE.Group(); none.name = this.takeId(id); this.arm.scene.add(none); return none;
    }
    this.scattered.push(...placed);
    if (placed.length < count) this.arm.notes.push(`${where}: ${placed.length} of ${count} copies fit clear of the other parts`);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const parts = list.map((l, k) => {
      const copies = placed.map((p, i) => levels[level[i] ?? 0][k].clone().applyMatrix4(m.compose(new THREE.Vector3(p.x, p.y + ((l.lift ?? 0) - shapes[k].boundingBox!.min.y) * p.s, p.z), q.setFromAxisAngle(up, p.turn), new THREE.Vector3(p.s, p.s, p.s))));
      // Each copy a little lighter or darker, and in one of the colours given: a wood of identical trees reads as stamped.
      const own = !!shapes[k].getAttribute('color'), tint = opts.colors?.map(c => new THREE.Color(c).toArray());
      copies.forEach((g, i) => { const n = g.getAttribute('position').count, c = new Float32Array(n * 3), a = g.getAttribute('color'), t = tint ? tint[Math.floor(hash01(i, k) * tint.length)] : null, l = 0.84 + 0.32 * hash01(i, 7 + k); for (let v = 0; v < n; v++) for (let q = 0; q < 3; q++) c[3 * v + q] = l * (a ? a.getComponent(v, q) : 1) * (t ? t[q] : 1); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); });
      const merged = mergeGeometries(copies, false) ?? fail(`${where}: the copies could not be merged into one mesh`);
      for (const c of copies) c.dispose();
      const mesh = this.part(list.length > 1 ? `${id}-${k + 1}` : id, merged, withVertexColours(l.material ?? mat.pbr(), own || !!tint, c => this.mat.surface(c.kind, c.opts)), { fixed: true, finish: false });
      mesh.userData.armatureScatter = { copies: placed.length }; SCATTER.add(mesh);
      return mesh;
    });
    for (const l of levels) for (const g of l) g.dispose();
    return parts.length > 1 ? this.assembly(id, parts) : parts[0];
  };

  assembly = (id: string, parts: (THREE.Object3D | string)[]): THREE.Group => {
    const g = new THREE.Group(); g.name = this.takeId(id);
    this.arm.scene.add(g);
    // A part with levels of detail is carried by its THREE.LOD: the whole of it joins the assembly. Lists inside the list, and parts kept in
    // an object by name, are taken for what they hold. An id names the part made with it.
    const lost: string[] = [], given: THREE.Object3D[] = [], take = (p: unknown, deep = 0): void => {
      if (p instanceof THREE.Object3D) { if (p !== g && !given.includes(p)) given.push(p); return; } if (Array.isArray(p) && deep < 5) { for (const q of p) take(q, deep + 1); return; }
      if (typeof p === 'string') { const found = this.arm.scene.getObjectByName(p.trim().toLowerCase().replace(/\s+/g, '-')); if (found && found !== g) take(found); else lost.push(`the id "${p.replace(/[^\x20-\x7e]/g, '?').slice(0, 40)}", which no part has yet`); return; }
      if (p && typeof p === 'object' && deep < 5 && Object.getPrototypeOf(p) === Object.prototype && Object.values(p).some(v => v instanceof THREE.Object3D || Array.isArray(v))) { for (const v of Object.values(p)) if (v instanceof THREE.Object3D || Array.isArray(v)) take(v, deep + 1); return; }
      lost.push(p === undefined ? 'undefined' : p === null ? 'null' : `a ${typeof p}`);
    };
    take(parts ?? []); if (lost.length) mended(`assembly "${id}": ${lost.slice(0, 4).join('; ')} ${lost.length > 1 ? 'are no parts and are' : 'is no part and is'} left out; pass what part() or assembly() returned, or a part's id`);
    if (!given.length) { mended(`assembly "${id}" has no parts, so it stands for nothing`); return g; }
    for (const p of given) { g.attach(p.parent?.userData.armatureLodOf === p ? p.parent : p); }
    this.arm.assembly(g, 'declared with sdk.assembly');
    g.userData.armatureAssembly = true;
    return g;
  };

  /** Level 1: exact placement. attach(child, 'bottom').to(parent, 'top', { inset, gap }). */
  attach = (child: THREE.Object3D, childAnchor: string) => ({
    to: (parent: THREE.Object3D, parentAnchor: string, opts: { inset?: number; gap?: number } = {}) => {
      if (!(child instanceof THREE.Object3D) || !(parent instanceof THREE.Object3D)) fail('attach(child, anchor).to(parent, anchor): both must be parts or assemblies');
      only('attach().to', opts, ['inset', 'gap']);
      if (child === parent) fail(`attach: ${child.name} cannot attach to itself`);
      anchorPoint(child, childAnchor); anchorPoint(parent, parentAnchor);
      const j = { child, childAnchor, parent, parentAnchor, inset: opts.inset === undefined ? 0 : num(opts.inset, 'inset'), gap: opts.gap === undefined ? 0 : num(opts.gap, 'gap') };
      this.joints.push(j); this.place(j);
      return child;
    },
  });

  /** Move a child so its anchor lands on the parent's: `inset` pulls the parent's point in from
   * its edges, `gap` pushes it out along the parent's face. */
  place(j: Kit['joints'][number]): void {
    const box = localBox(j.parent), c = box.getCenter(new THREE.Vector3());
    const p = anchorPoint(j.parent, j.parentAnchor), out = p.clone().sub(c);
    if (j.inset) for (let a = 0; a < 3; a++) { const half = (box.max.getComponent(a) - box.min.getComponent(a)) / 2; const d = out.getComponent(a); if (half > 1e-9 && Math.abs(Math.abs(d) - half) < 1e-9 && !this.isFaceAxis(j.parentAnchor, a)) p.setComponent(a, p.getComponent(a) - Math.sign(d) * j.inset); }
    if (j.gap) { const axis = this.faceAxis(j.parentAnchor); if (axis) p.setComponent(axis.axis, p.getComponent(axis.axis) + axis.sign * j.gap); }
    const target = world(j.parent, p), have = world(j.child, anchorPoint(j.child, j.childAnchor));
    const delta = target.sub(have);
    const parentInv = new THREE.Matrix4().copy(j.child.parent!.matrixWorld).invert();
    const wp = j.child.getWorldPosition(new THREE.Vector3()).add(delta);
    j.child.position.copy(wp.applyMatrix4(parentInv));
    j.child.updateMatrixWorld(true);
  }
  private faceAxis(anchor: string): { axis: number; sign: number } | null {
    const f = /^(top|bottom|left|right|front|back)/.exec(anchor)?.[1];
    return f ? { axis: { top: 1, bottom: 1, right: 0, left: 0, front: 2, back: 2 }[f]!, sign: { top: 1, bottom: -1, right: 1, left: -1, front: 1, back: -1 }[f]! } : null;
  }
  private isFaceAxis(anchor: string, a: number): boolean { return this.faceAxis(anchor)?.axis === a; }

  /** Level 2 relations; each is solved by solve() and checked on the live scene by the relations gate. */
  readonly rel = makeRelations(this);

  /** Solve everything declared, in order: relations (layout), parameters, shots, light rigs, then
   * exposure. Returns the layout report; the digest shows every part's report. */
  /** In a run without the hands (the evaluation's conditions C and D) the solver's calls are errors that say so. */
  private needHands(what: string): void { if (!this.arm.hands) fail(`${what} is not available in this run: place parts yourself (attach and positions), register your own camera with arm.camera, and add your own lights`); }

  solve = async (opts: { budget?: number } = {}): Promise<SolveReport & { levelThree: ReturnType<Kit['levelThreeResults']> }> => {
    this.needHands('solve()');
    only('solve', opts, ['budget']);
    const budget = opts.budget === undefined ? undefined : Math.round(pos(opts.budget, 'solve budget'));
    this.applyPlan(); this.settleDown(); if (this.exposures.length && !this.arm.cameras.size && !this.shots.length) this.photoIfNone();   // the light of the day is set by a picture, and none was asked for yet
    // Attached parts are in one rigid unit, so no attachment needs placing again; doing so undid
    // adjustments made after attaching (a mirror raised on its wall).
    // A program with only shots, rigs or parameters keeps its layout as it is.
    const levelThree = this.params.length || this.shots.length || this.rigs.length || this.exposures.length;
    if (this.relations.length || !levelThree) this.lastSolve = solveLayout(this);
    this.solveLevelThree(false, budget);
    return { ...(this.lastSolve ?? { relations: [], hard: [], evaluations: 0, moved: [], lines: [] }), levelThree: this.levelThreeResults() };
  };
  /** What solve() did beyond the layout, for the program to read: each shot's camera
   * position and aim, the exposure, parameter values, and every report line. */
  levelThreeResults() {
    const v = (p: THREE.Vector3): [number, number, number] => [p.x, p.y, p.z];
    return {
      shots: Object.fromEntries(this.shots.filter(s => s.solved).map(s => [s.name, { position: v(s.solved!.position), aim: v(s.solved!.aim), fov: s.camera.fov, met: !s.solved!.problems.length }])),
      exposure: this.exposures[0]?.solved?.exposure ?? null,
      params: Object.fromEntries(this.params.map(p => [p.name, p.value])),
      lines: this.reportLines().filter(l => !(this.lastSolve?.lines ?? []).includes(l)),
    };
  }

  /** Ground out to the horizon, for look.outdoor and look.underwater. */
  private bedOf: Bed | null = null;
  /** The bed of a water, its stones and what grows there, round what swims in it and as far off as that is big; leaves on the surface over it. */
  private layBed(): void {
    const b = this.bedOf, sea = this.outdoor?.sea; if (!b || !sea) return; this.bedOf = null; const box = new THREE.Box3(), one = new THREE.Box3(), goes: THREE.Vector3[] = []; for (const o of this.arm.scene.children) { if (o.userData.armatureOutdoor || o.userData.armatureLook || o.name === 'land' || isBackdropMesh(o as THREE.Mesh)) continue; one.setFromObject(o); if (!one.isEmpty()) box.union(one); if (Array.isArray(o.userData.armatureWay)) goes.push(...o.userData.armatureWay as THREE.Vector3[]); } const own0 = box.isEmpty() ? 0.5 : Math.min(box.getSize(new THREE.Vector3()).length() / 2, 6), mid = box.isEmpty() ? new THREE.Vector3(0, 1, 0) : box.getCenter(new THREE.Vector3()); for (const p of goes) box.expandByPoint(p); if (goes.length) box.getCenter(mid); const r = box.isEmpty() ? 0.5 : Math.min(box.getSize(new THREE.Vector3()).length() / 2, 6), from = Math.max(0.25, 0.75 * r), to = Math.max(2.6 * from + 1.2, Math.min(sea.clear * 1.1, 9));
    // It is laid behind what swims, for whoever looks: from the side the photograph was asked for, or from where a camera stands.
    const seen = this.shots.find(q => q.subject?.length), cam = [...this.arm.cameras.values()][0]?.camera, side = seen?.from ? deg((seen.from as { side?: number }).side ?? 0) : cam && !seen ? Math.atan2(cam.position.x - mid.x, cam.position.z - mid.z) : 0;
    const own = new Set(this.grown), at = { where: 'around', from, to }; const ground = !own.has('land') && !this.arm.scene.getObjectByName('land') ? this.land(b.land as LandSpec) : null; const size = (b.rocks?.size as number[] | undefined) ?? [0.1, 0.4], fits = Math.min(1, Math.max(0.3, r * 2.2)); if (b.rocks && !own.has('rocks')) { this.rocks('bed-stones', { where: 'behind', from: from + size[1] * fits * 0.6, to, count: 9, ...b.rocks, size: size.map(v => v * fits) } as RocksSpec); this.rocks('bed-pebbles', { ...at, from: from * 0.6, count: 16, ...b.rocks, size: [size[0] * 0.35 * fits, size[0] * 0.9 * fits] } as RocksSpec); } if (!own.has('plants')) b.plants.forEach((p, i) => this.plants(`bed-plants-${i + 1}`, { ...at, ...p } as PlantsSpec));
    if (b.corals && !own.has('plants')) { const m = this.part('corals', coralsOf(b.corals, { r: own0, to: Math.min(to * 0.8, 3 * own0 + 1.6), ground: (x, z) => ground?.at(x, z) ?? 0, mid, goes, side, seed: this.arm.seed }), coralSkin(), { fixed: true, finish: false }); GROWN.add(m); STREWN.add(m); this.arm.allow.overlap(m, 'land', 'they grow on the bed');
      const f = this.part('little-fish', littleFish(66, r, Math.min(to * 0.8, 3 * r + 1.6), (x, z) => ground?.at(x, z) ?? 0, mid, side, this.arm.seed), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, side: THREE.DoubleSide }), { fixed: true, finish: false }); f.userData.armatureAloft = true; GROWN.add(f); STREWN.add(f); SCATTER.add(f); this.arm.allow.floating(f, 'they swim'); this.arm.allow.overlap(f, m, 'they hang among the corals');
      // Where something swims, these drift too.
      if (this.motion.motions.length) this.motion.animate('little-fish', t => { const a = (t / 14) * Math.PI * 2; f.position.set(0.22 * Math.sin(a), 0.05 * Math.sin(2 * a + 1), 0.08 * Math.sin(a + 0.7)); }, { duration: 14, loop: 'repeat', objects: [f] }); }
    if (b.pads && sea.top !== null && !own.has('plants')) { const g = padsOf(sea.top, b.pads, r, this.arm.seed); for (const [k, q] of Object.entries(g)) { const m = this.part(`lily-${k}`, q.geometry.translate(mid.x, 0, mid.z), q.material, { fixed: true, finish: false }); GROWN.add(m); STREWN.add(m); SCATTER.add(m); this.arm.allow.floating(m, 'it lies on the water'); this.arm.allow.overlap(m, 'land', 'its stalks are rooted in the bed'); } this.arm.allow.overlap('lily-pads', 'lily-stalks', 'each leaf is on its stalk'); }
  }
  private layGround(ground: NonNullable<OutdoorOptions['ground']>): void {
    // Ground that runs to the horizon, so the scene has no edge: a disc a little below the scene's own ground, fading into the haze.
    const g = typeof ground === 'string' ? { kind: ground } : ground; only('look.outdoor ground', g as object, ['kind', 'color', 'y']); if ((g as { kind?: unknown }).kind === undefined) (g as { kind: string }).kind = 'earth';
    // The program's own land is the land: one laid under it would only be in its way.
    const own = this.arm.scene.getObjectByName('land'); if (own) this.arm.notes.push('look.outdoor: the part named "land" is the ground, so none is laid under it');
    else { const water = g.kind === 'water', disc = this.geo.cylinder(900, 0.2, { segments: 72, edge: 0 });
    const skin = this.mat.surface(String(g.kind), { scale: 1, ...(g.color === undefined ? {} : { color: g.color }) });
    const m = this.part('land', disc, water ? skin : farGround(skin), { at: [0, (g.y === undefined ? 0 : num(g.y, 'look.outdoor ground.y')) - 0.1 - (water ? 0 : 0.004), 0], fixed: true, finish: false });
    m.userData.armatureHorizon = true; HORIZON.add(m); m.userData.armatureBackdrop = false; }
  }
  /** Lighting and tone presets; exposure solved on the rendered pixels. */
  readonly look = {
    preset: (name: string) => {
      this.darken(); applyLook(this.arm, name);
      // The studio presets have a room to be mirrored and a ground to stand on (studio.ts): two lamps alone left chrome and brass black.
      const studio = /^studio-(soft|hard)$/.exec(LOOKS[name] ? name : nearest(String(name), Object.keys(LOOKS)) ?? ''); if (studio && this.arm.hands) { const back = this.arm.scene.background; this.lit = Object.assign(makeStudio(this.arm, { light: studio[1] as 'soft' | 'hard' }), { preset: true }); this.arm.scene.background = back; }
    },
    presets: () => Object.keys(LOOKS),
    /** A sky to see and be lit by, a sun that casts shadows, haze for depth; exposure is solved unless one is declared. */
    /** A studio for one thing: soft boxes that show in chrome, paint and glass, a plain ground without a horizon, a soft shadow (studio.ts). */
    studio: (opts: StudioOptions = {}) => { if (typeof opts === 'string') opts = { background: opts }; this.darken(); this.lit = makeStudio(this.arm, opts); },
    /** The ground under the open sky. */
    outdoorGround: (ground: NonNullable<OutdoorOptions['ground']> | { kind: string; color?: string } | string): void => { const g = typeof ground === 'string' ? { kind: ground } : ground, kind = String(g.kind ?? 'grass'), cover = this.arm.hands && !SURFACES.includes(kind) ? coverWord(kind) : null, like = SURFACES.includes(kind) || mat.presets().includes(kind) ? kind : ({ meadow: 'grass', lawn: 'grass', field: 'grass', heather: 'grass', heath: 'grass', moor: 'grass', moss: 'grass', leaves: 'foliage', forest: 'foliage', wood: 'foliage', soil: 'earth', dirt: 'earth', mud: 'earth', clay: 'earth', stubble: 'thatch', straw: 'thatch', hay: 'thatch', stone: 'rock', stones: 'gravel', pebbles: 'gravel', shingle: 'gravel', tarmac: 'concrete', asphalt: 'concrete', road: 'concrete', pavement: 'paving', flagstones: 'paving', cobble: 'cobbles', beach: 'sand', desert: 'sand', ice: 'snow', boards: 'planks', deck: 'planks', wooden: 'planks' } as Record<string, string>)[kind.toLowerCase()] ?? nearest(kind, SURFACES) ?? 'grass'; this.asked1 = cover && { kind: cover, ...(typeof (g as { color?: unknown }).color === 'string' ? { color: (g as { color: string }).color } : {}) }; if (cover) return; if (like !== kind) mended(`look.outdoor ground: there is no "${kind.slice(0, 24)}"; "${like}" is used`); this.layGround({ ...g, kind: like } as NonNullable<OutdoorOptions['ground']>); },
    outdoor: (opts: OutdoorOptions & { /** Wind for all that grows, for water and what falls: a strength from 0 to 1, a word, or { power, from } with where it comes from in degrees as the sun has it. The scene moves with it. */ wind?: number | string | { power?: number; from?: number } } = {}) => {
      if (opts && typeof opts === 'object') { const g = opts.ground as { kind?: unknown; water?: unknown } | string | undefined, kind = String((typeof g === 'object' && g ? g.kind : g) ?? ''), wet = /^(water|lake|pond|river|stream|sea|ocean|canal|shallows|flood|puddles|marsh|swamp)$/i.test(kind), w = (opts as { water?: unknown }).water ?? (typeof g === 'object' && g ? g.water : undefined) ?? (wet ? { kind: /^water$/i.test(kind) ? 'lake' : kind.toLowerCase() } : undefined); if (w && w !== true) { this.wetness = w as LandSpec['water']; const { water: _w, ...rest } = opts as Record<string, unknown>; void _w; if (wet) delete rest.ground; opts = rest as typeof opts; } this.groundKind = typeof opts.ground === 'string' ? opts.ground : opts.ground?.kind ?? null; }
      if (typeof opts === 'string') opts = { time: opts }; if (opts === null || typeof opts !== 'object') opts = {}; opts = this.wetIn(opts) as typeof opts;
      this.darken();
      // No ground at all, at night, is out in space.
      { const g0 = (opts as { ground?: unknown }).ground, none = /^(none|void|nothing|space|empty)$/i.test(String((g0 && typeof g0 === 'object' ? (g0 as { kind?: unknown }).kind : g0) ?? '')); if (none) { const { ground: _none, ...rest } = opts as Record<string, unknown>; void _none; opts = { ...rest, ...(/^(undefined|night|dusk|midnight|dark)$/i.test(String(rest.time)) ? { time: 'space' } : {}) } as typeof opts; } }
      const { ground: ground0, wind: wind0, ...rest } = opts, ground = /^(space|outer space|orbit|cosmos)$/i.test(String(rest.time)) ? undefined : ground0, wind = wind0 ?? (weatherOf(rest.weather) === 'storm' ? 0.5 : undefined), power = windOf(wind); this.windSaid = power === null ? null : { power, from: typeof (wind as { from?: unknown } | undefined)?.from === 'number' ? (wind as { from: number }).from : null }; calm(); this.outdoorSaid = rest; this.outdoor = makeOutdoor(this.arm, rest, fail); if (this.outdoor.time === 'space') { this.high = true; const land = this.arm.scene.getObjectByName('land'); if (land && HORIZON.has(land)) { land.removeFromParent(); this.ids.delete('land'); } }
      for (const w of [rest.planets].flat().filter(Boolean)) { const s = typeof w === 'string' ? { kind: w } : w && typeof w === 'object' ? { ...w as PlanetSpec } : null; if (!s) continue; const n = normalId(String(s.kind ?? 'planet')) || 'planet'; let id = n, i = 2; while (this.ids.has(id)) id = `${n}-${i++}`; this.planet(id, s); this.worlds.at(-1)!.sky = true; }
      // A ground nobody has heard of ("meadow", "tarmac", "heather") is the nearest there is, and not the end of the program.
      // A place that was paved with land() stays so: what the light says of the ground (how wet it is) is added to it.
      this.groundSaid = ground && typeof ground === 'object' ? ground as Record<string, unknown> : null; if (this.pavedAs) this.groundKind = this.pavedAs.kind; const under = this.pavedAs ? { ...(this.groundSaid ?? {}), ...this.pavedAs } as unknown as typeof ground : ground; if (under !== undefined) this.look.outdoorGround(under);
      fitOutdoor(this.arm, this.outdoor);
      if (this.arm.hands && !this.exposures.length) this.exposures.push({ shot: null, band: BY_TIME[this.outdoor.time] ?? [0.44, 0.58], card: true, top: FULL_SUN[this.outdoor.time] ?? 0.62 });
      return { time: this.outdoor.time, sun: { azimuth: this.outdoor.azimuth, elevation: this.outdoor.elevation } };
    },
    /** Light under water, in place of the light of day (wings/sea.ts); `floor` is laid as look.outdoor lays its ground. */
    /** Out in space: black, stars, one hard sun, nothing underfoot; with a planet, if one is said, large under who floats above it or to one side. */
    space: (opts: { planet?: unknown; planets?: unknown; sun?: { azimuth?: number; elevation?: number }; nebula?: string; sky?: unknown } | string = {}): void => {
      const g = typeof opts === 'string' ? { planet: opts } : opts && typeof opts === 'object' ? opts : {}; this.look.outdoor({ time: 'space', ...(g.sun ? { sun: g.sun } : {}), ...(g.nebula ? { nebula: g.nebula } : {}), ...(g.sky ? { sky: g.sky } : {}), planets: [g.planet, g.planets].flat().filter(Boolean) } as OutdoorOptions);
    },
    underwater: (opts: SeaOptions = {}) => { this.drowned = true;
      void this.geo; if (this.outdoor) removeOutdoor(this.arm, this.outdoor); const o = typeof opts === 'string' ? { water: opts } : opts && typeof opts === 'object' ? opts : {}, kind = typeof o.floor === 'string' ? o.floor : (o.floor as { kind?: unknown } | undefined)?.kind, cover = o.water !== undefined && typeof kind === 'string' ? ({ pebbles: 'gravel', stone: 'stones', rocks: 'stones', silt: 'mud', dirt: 'mud', soil: 'mud' }[kind] ?? kind) : null, f = o.floor === undefined || o.floor === true || (cover !== null && ['sand', 'gravel', 'stones', 'mud', 'rock'].includes(cover)) ? null : o.floor; this.outdoor = makeSea(this.arm, o); const sea = this.outdoor.sea!, bare = f === null && o.water !== undefined && sea.bed === null;
      // A bed that was named is laid as it was said; else the water brings its own, once it is known whether the program lays one.
      const bed = sea.bed ?? { land: { relief: { kind: 'rolling', height: 0.16, size: 2.2 }, cover: ['sand', 'stones'] }, plants: [], pads: 0 };
      this.bedOf = f === null && (!bare || cover !== null) ? cover === null || f !== null ? bed : { ...bed, land: { ...bed.land, cover: [cover, cover === 'stones' ? 'gravel' : 'stones'] } } : null; if (f !== null && !(typeof f === 'string' && /^(none|no|off)$/i.test(f)) && f !== (false as unknown)) this.layGround(typeof f === 'string' ? { kind: f, ...(f === 'sand' ? { color: 0xb9ad88 } : {}) } : f as { kind: string }); fitOutdoor(this.arm, this.outdoor);
      if (this.arm.hands && !this.exposures.length) this.exposures.push({ shot: null, band: [0.34, 0.48], card: true });
    },
    /** The strength of the finished picture's colours and its contrast (1 and 1 leave it as it is). A guided build sets both by the reference. */
    grade: (opts: { saturation?: number; contrast?: number } = {}) => {
      only('look.grade', opts, ['saturation', 'contrast']); const v = (k: 'saturation' | 'contrast') => { const x = opts[k] ?? 1; return within(x, `look.grade ${k} (1 changes nothing)`, 0.2, 3); };
      this.graded = { saturation: v('saturation'), contrast: v('contrast') };
    },
    times: () => [...TIMES_OF_DAY],
    /** Solve the renderer's exposure so the shot's object pixels land in `band`. */
    exposure: (opts: { shot?: string; band?: [number, number] } = {}) => {
      this.needHands('look.exposure()');
      only('look.exposure', opts, ['shot', 'band']);
      let band = opts.band ?? [0.35, 0.5];
      if (!Array.isArray(band) || band.length !== 2 || !(num(band[0], 'band low') >= 0) || !(num(band[1], 'band high') <= 1) || band[0] >= band[1] - 0.04) { mended('look.exposure: band is [low, high] mean luminance with 0 <= low, high <= 1 and at least 0.04 apart; [0.35, 0.5] is used'); band = [0.35, 0.5]; }
      if (opts.shot !== undefined && typeof opts.shot !== 'string') opts = { ...opts, shot: undefined };
      this.exposures.push({ shot: opts.shot ?? null, band: [band[0], band[1]] });
    },
  };

  /** What was said of the wind (look.outdoor). */
  private windSaid: { power: number; from: number | null } | null = null;
  /** With wind the clouds go over, whatever else there is; so they do, slowly, where something else moves. */
  private skies(): void {
    this.skyFits();
    const o = this.outdoor, power = this.windSaid ? this.windSaid.power : this.motion.motions.length ? 0.16 : 0, w = WIND.way.value; if (!o?.active || !power || o.sea || o.time === 'night' || !(this.arm.scene.background instanceof THREE.Texture)) return;
    if (!(w.z > 0)) { const c = [...this.arm.cameras.values()][0]?.camera, a = this.windSaid?.from == null ? null : THREE.MathUtils.degToRad(this.windSaid.from), v = a !== null ? new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)) : c ? new THREE.Vector3(1, 0, -0.35).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize() : new THREE.Vector3(1, 0, 0); w.set(v.x, v.z, power, 0); }
    cloudsGo(w.x, w.y, power, o.sun.position.clone().sub(o.sun.target.position).normalize()); if (!this.motion.motions.some(m => m.name === 'wind')) this.motion.animate('wind', setMoment, { duration: ROUND, loop: 'repeat', objects: [] });
  }
  /** The light there was, taken away before another is put in. */
  private darken(): void { if (this.outdoor) { removeOutdoor(this.arm, this.outdoor); this.outdoor = null; } if (this.lit) { removeStudio(this.arm, this.lit); this.lit = null; } }
  // ---------- Level 3: parameters, objectives, shots, light rigs, exposure ----------
  readonly params: Param[] = [];
  readonly objectives: Objective[] = [];
  readonly shots: ShotSpec[] = []; /** What the last picture was said to be of. */ private ofPicture: THREE.Object3D[] = [];
  readonly rigs: Rig[] = [];
  readonly exposures: ExposureSpec[] = [];
  private paramsSolved = false;
  private meterInstance: Meter | null = null;
  get meter(): Meter { return (this.meterInstance ??= new Meter(this.arm)); }

  /** A free parameter: the search sets it between min and max by calling apply(value), which must
   * set everything it changes from the value alone. Returns the parameter; .value is the current value. */
  param = (name: string, range: { min: number; max: number; init?: number }, apply: (value: number) => void): Param => {
    this.needHands('param()');
    if (typeof name !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(name)) fail(`param "${name}": use a short lowercase name`);
    if (this.params.some(p => p.name === name)) fail(`param "${name}" is already declared`);
    only(`param "${name}"`, range, ['min', 'max', 'init']);
    const min = num(range?.min, `param "${name}" min`), max = num(range?.max, `param "${name}" max`);
    if (!(max > min)) fail(`param "${name}": max must be greater than min`);
    const init = range.init === undefined ? (min + max) / 2 : num(range.init, `param "${name}" init`);
    if (init < min || init > max) fail(`param "${name}": init ${init} is outside ${min} to ${max}`);
    if (typeof apply !== 'function') fail(`param "${name}": the third argument is apply(value), a function that sets the scene from the value`);
    const p: Param = { name, min, max, init, value: init, apply };
    apply(init); this.params.push(p); this.paramsSolved = false;
    return p;
  };

  /** What the parameter search minimises, maximises or hits. Metrics: occlusion and frameShare
   * ({ of, from: camera }), distance ({ a, b }), height ({ of }), or any name with { fn } (the
   * program's own measure). Every term is reported before and after. */
  readonly objective = {
    minimize: (metric: string, opts: Record<string, unknown> = {}) => this.addObjective('minimize', metric, opts),
    maximize: (metric: string, opts: Record<string, unknown> = {}) => this.addObjective('maximize', metric, opts),
    target: (metric: string, value: number, opts: Record<string, unknown> = {}) => this.addObjective('target', metric, { ...opts, value: num(value, `objective.target(${metric}) value`) }),
  };
  private addObjective(kind: Objective['kind'], metric: string, opts: Record<string, unknown>): Objective {
    this.needHands(`objective.${kind}()`);
    only(`objective.${kind}(${metric})`, opts, ['of', 'from', 'a', 'b', 'fn', 'weight', 'value']);
    const builtIn = ['occlusion', 'frameShare', 'distance', 'height'];
    const m: MetricSpec = builtIn.includes(metric) ? { metric: metric as MetricName } : { metric: 'custom', label: String(metric) };
    if (m.metric === 'custom' && typeof opts.fn !== 'function') fail(`objective.${kind}("${metric}"): unknown metric; use ${builtIn.join(', ')}, or give { fn: () => number } for your own measure`);
    if ((m.metric === 'occlusion' || m.metric === 'frameShare') && (!opts.of || typeof opts.from !== 'string')) fail(`objective.${kind}("${metric}") needs { of: object, from: 'camera name' }`);
    if (m.metric === 'distance' && (!opts.a || !opts.b)) fail(`objective.${kind}("distance") needs { a, b }`);
    if (m.metric === 'height' && !opts.of) fail(`objective.${kind}("height") needs { of }`);
    Object.assign(m, { of: opts.of, from: opts.from, a: opts.a, b: opts.b, fn: opts.fn });
    const weight = opts.weight === undefined ? 1 : pos(opts.weight, 'objective weight');
    const o: Objective = { ...m, kind, weight, value: opts.value as number | undefined, text: `${kind} ${metricText(m)}${kind === 'target' ? ` = ${+(opts.value as number).toPrecision(6)}` : ''}` };
    this.objectives.push(o); this.paramsSolved = false;
    return o;
  }

  /** A solved camera: name the subject, the framing and how much of the frame it fills; solve()
   * places the camera. Returns the camera, registered under `name`. */
  shot = (name: string, opts: { subject?: THREE.Object3D | string | (THREE.Object3D | string)[]; framing?: Framing; fill?: number; lens?: number; front?: Axis; from?: { side?: number; height?: number } } = {}): THREE.PerspectiveCamera => {
    this.needHands('shot()');
    if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9._~-]{0,39}$/.test(name)) fail(`shot "${name}": use a short lowercase name`);
    this.oneCamera('shot', name);
    opts = only(`shot "${name}"`, opts, ['subject', 'framing', 'fill', 'lens', 'front', 'from']);
    const front = opts.front === undefined ? '+z' : oneOf(`shot "${name}"`, "front (the subject's own axis it faces along)", /^[xz]$/.test(opts.front) ? `+${opts.front}` : opts.front, ['+z', '-z', '+x', '-x'] as const);
    const framing = opts.framing === undefined ? 'three-quarter' : oneOf(`shot "${name}"`, 'framing', opts.framing, Object.keys(FRAMINGS) as Framing[]);
    const fill = opts.fill === undefined ? 0.6 : within(typeof opts.fill === 'number' && opts.fill > 1 && opts.fill <= 100 ? opts.fill / 100 : opts.fill, `shot "${name}" fill (the share of the frame the subject spans)`, 0.05, 0.95);
    const lens = opts.lens === undefined ? 35 : within(opts.lens, `shot "${name}" lens (a full-frame focal length in mm)`, 10, 300);
    const asked = opts.subject === undefined ? null : (Array.isArray(opts.subject) ? (opts.subject as unknown[]).flat(2) : [opts.subject]) as (THREE.Object3D | string)[], good = asked?.filter(o => o instanceof THREE.Object3D || typeof o === 'string') ?? null; if (asked && good!.length < asked.length) mended(`shot "${name}": the subject is parts, assemblies or their ids; ${asked.length - good!.length} of what was given is none of these and is left out`);
    const list = good?.length ? good : null;
    const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100); camera.name = name;
    let from: ShotSpec['from'];
    if (opts.from !== undefined) {
      only(`shot "${name}" from`, opts.from, ['side', 'height']);
      const angle = (k: 'side' | 'height', lo: number, hi: number) => { const v = opts.from![k]; if (v === undefined) return undefined; return within(v, `shot "${name}" from.${k} (degrees)`, lo, hi); };
      from = { side: angle('side', -180, 180), height: angle('height', -30, 89) };
    }
    const spec: ShotSpec = { name, camera, subject: list, framing, fill, lens, front, ...(from ? { from } : {}) };
    // Until solve(), the camera stands where a model would put it by hand (the fixed default).
    try { defaultPose(camera, subjectOf(this.arm, spec), lens); } catch { defaultPose(camera, [], lens); }
    this.arm.camera(name, camera); this.shots.push(spec);
    return camera;
  };

  /** A photograph of something: the viewer stands at +Z, the way everything in a scene is laid out for, and the camera is held where a
   * photographer would hold it. `of` may be anything a program has in its hands: what a call returned, an id, a place, a list, or nothing. */
  private photoOf: THREE.Object3D[] = [];
  /** The side of a thing that is to be seen, said as a word (side: 'left', shows: ['bus seen from its side']): it goes by the way the thing itself faces. Told in degrees a model turns the thing
   * by ninety, walks round it by ninety as well, and has its front before it again. */
  private sideSaid(o: PhotoOptions, subject: THREE.Object3D[]): number | undefined {
    const main = subject[0]; if (!main) return undefined; const said = [o.shows].flat().filter((s): s is string => typeof s === 'string').map(s => /^(.*?)\s*(?:is\s+|are\s+)?(?:seen|shown|viewed|photographed|looked at)\s+from\s+(?:the\s+|its\s+|his\s+|her\s+|their\s+)?(front|left|right|side|behind|back|rear)\b/i.exec(s)).find(m => m && this.named(m[1]).some(x => x.o === main))?.[2], word = String(said ?? (typeof o.side === 'string' && !Number.isFinite(Number(o.side)) ? o.side : '')).toLowerCase(); if (!word) return undefined;
    const f = (main.userData.armatureFacing as number | undefined) ?? 0, turn = /front/.test(word) ? 0 : /behind|back|rear/.test(word) ? 180 : /left/.test(word) ? 90 : /right/.test(word) ? -90 : null, near = (a: number): number => ((a % 360) + 540) % 360 - 180; if (turn !== null) return near(f + turn); if (!/side|profile/.test(word)) return undefined; const a = near(f + 90), b = near(f - 90), from = typeof o.side === 'number' ? o.side : 0; return Math.abs(near(a - from)) <= Math.abs(near(b - from)) ? a : b;
  }
  /** What the photograph is of; without one, what is described or made in the scene. */
  /** How the picture from this camera is to be developed (darkroom.ts): the lens, what it is of, and the room it is in. The opening is that of an ordinary fast lens, and
   * smaller where the thing itself would not be sharp from end to end: a photographer gives up the background, never the subject. */
  developing(c: THREE.PerspectiveCamera): Omit<Develop, 'samples'> {
    const room = this.placed?.walls() ?? this.natureInstance?.inside() ?? null, list = this.photographed().filter(o => !COUNTRY.has(o)), about = new THREE.Box3(); for (const o of list) about.expandByObject(o); if (about.isEmpty()) return { room, about: null, lens: null };
    c.updateMatrixWorld(true); const toEye = c.matrixWorld.clone().invert(), size = about.getSize(new THREE.Vector3()); let near = Infinity, far = 0; for (let i = 0; i < 8; i++) { const d = -new THREE.Vector3(i & 1 ? about.max.x : about.min.x, i & 2 ? about.max.y : about.min.y, i & 4 ? about.max.z : about.min.z).applyMatrix4(toEye).z; near = Math.min(near, d); far = Math.max(far, d); }
    if (!(near > 0.01) || room || !this.photoOf.length) return { room, about, lens: null };
    const mid = (near + far) / 2, half = Math.min((far - near) / 2, size.length() / 2) * 0.7, wide = Math.max(c.projectionMatrix.elements[0], c.projectionMatrix.elements[5]) / 2, ends = list.map(o => (o as THREE.Object3D & { places?: Record<string, [number, number, number]> }).places?.head).find(Boolean), head = ends ? -new THREE.Vector3(...ends).applyMatrix4(toEye).z : NaN, focus = Number.isFinite(head) && head > near * 0.8 && head < far * 1.2 ? head * 0.7 + mid * 0.3 : mid - half * 0.25;
    // 36 mm of film: the length of the lens over 2.8 is how wide it opens, over 2 for what lives.
    const film = (0.036 * c.projectionMatrix.elements[0]) / 2, open = film / (list.every(o => LIVES.has(o)) ? 2 : 2.8), blur = (z: number) => wide * Math.abs(1 / focus - 1 / Math.max(0.01, z)), most = 0.0024 / Math.max(1e-9, blur(mid + half), blur(mid - half)); return { room, about, lens: { aperture: Math.min(open, most), focus } };
  }
  /** The room everything stands in, without the side that is open to the viewer. */
  within(): THREE.Box3 | null { return this.placed?.walls()?.box ?? null; }
  /** Which side to look from at something that goes somewhere: from beside its way as it sets out, turned no further than that takes. Met head on, a bird is a ball and a fish a line. */
  private besideWay(o: THREE.Object3D): number {
    const w = o.userData.armatureWay as THREE.Vector3[] | undefined; if (!w || w.length < 16) return 0; const mid = (i: number) => { const p = new THREE.Vector3(); for (let k = 0; k < 8; k++) p.addScaledVector(w[8 * i + k], 1 / 8); return p; }, d = mid(1).sub(mid(0)); if (Math.hypot(d.x, d.z) < 1e-4) return 0;
    const a = typeof o.userData.armatureHeads === 'number' ? o.userData.armatureHeads as number : THREE.MathUtils.radToDeg(Math.atan2(d.x, d.z)), s = Math.abs(a) < 50 ? 50 : Math.abs(a) > 118 ? 118 : 0; return s ? Math.round(a > 0 ? a - s : a + s) : 0;
  }
  /** The picture as it would be from other places round the same subject, each worked out as the photograph itself was and none kept: which side tells most is guessed before there is anything to see, and seen at a glance after.
   * Degrees round from where it stands now, and whether from higher up. Nothing where the camera was not looked for (in a room, in a lane, over a land). */
  views(turns: { round: number; high?: boolean }[]): { side: number; high: boolean; camera: THREE.PerspectiveCamera }[] {
    const spec = this.shots[0], now = spec?.solved; if (!spec?.photo || !now || !spec.subject || this.brought || spec.camera !== this.arm.cameras.values().next().value?.camera || spec.camera.userData.armatureWithin) return []; const norm = (v: number): number => ((v % 360) + 540) % 360 - 180, out: { side: number; high: boolean; camera: THREE.PerspectiveCamera }[] = [{ side: Math.round(norm(now.az)), high: false, camera: spec.camera }];
    for (const { round, high } of turns) {
      const camera = spec.camera.clone(), one: ShotSpec = { ...spec, camera, solved: undefined, from: { side: norm(now.az + round) }, photo: { ...spec.photo, ...(high ? { view: 'high' as const } : {}) } };
      try { const r = hushed(() => solveShot(this.arm, this.meter, one, this.shotTerms(spec), 60)), side = Math.round(norm(r.az)); if (r.problems.length || out.some(o => o.high === !!high && Math.abs(norm(o.side - side)) < 14)) continue; camera.updateMatrixWorld(true); out.push({ side, high: !!high, camera }); } catch { /* from there it cannot be taken */ }
    }
    return out;
  }
  photographed(): THREE.Object3D[] { return this.photoOf.length ? this.photoOf : this.described(); }
  /** Asked for the twig, a picture of beetles on a twig is of the beetles: who lives, is small beside what was asked for and on it, and whom the first sentence speaks of before that. */
  private dwellers(w: string, subject: THREE.Object3D[], told: unknown[]): THREE.Object3D[] {
    const on = subject.length === 1 && !LIVES.has(subject[0]) && !COUNTRY.has(subject[0]) ? subject[0] : null, first = told.flat(2).find((t): t is string => typeof t === 'string' && t.trim().length > 3)?.toLowerCase() ?? ''; if (!on || !first) return subject;
    const B = new THREE.Box3().setFromObject(on), S = B.getSize(new THREE.Vector3()).length(), stem = (o: THREE.Object3D): string => o.name.toLowerCase().split(/[^a-z]+/).filter(q => q.length > 1)[0] ?? '', at = (t: string): number => (t ? new RegExp(`\\b${t.replace(/s$/, '')}(?:e?s)?\\b`).exec(first)?.index ?? -1 : -1), there = Math.max(-1, ...on.name.toLowerCase().split(/[^a-z]+/).filter(q => q.length > 2).map(at));
    const l = this.arm.scene.children.filter(o => LIVES.has(o) && WHOLE.has(o) && !o.userData.armatureHeldBy).filter(o => { const b = new THREE.Box3().setFromObject(o), i = at(stem(o)); return i >= 0 && (there < 0 || i < there) && b.getSize(new THREE.Vector3()).length() < 0.3 * S && b.expandByScalar(0.02 * S).intersectsBox(B); }); if (!l.length) return subject; mended(`${w}: the picture is of ${l.length > 3 ? `the ${l.length} ${stem(l[0])}s` : l.map(o => o.name).join(' and ')}, who ${l.length > 1 ? 'are' : 'is'} on ${on.name}, and not of all of that (of: ${l[0].name})`); return l;
  }
  /** Asked for a machine and the counter it stands on, a picture shows the machine: what is much larger and lies under the others is where they are, not what the picture is of. */
  private uppermost(w: string, list: THREE.Object3D[]): THREE.Object3D[] {
    if (list.length < 2) return list; const box = new Map(list.map(o => [o, new THREE.Box3().setFromObject(o)])), size = (o: THREE.Object3D) => box.get(o)!.getSize(new THREE.Vector3()).length(), under = list.filter(a => !LIVES.has(a) && !a.userData.armatureSheer && list.some(b => { if (a === b || size(a) < 2.2 * size(b)) return false; const A = box.get(a)!, B = box.get(b)!, c = B.getCenter(new THREE.Vector3()); return ((B.min.y > A.max.y - 0.06 - 0.1 * (A.max.y - A.min.y) && B.min.y < A.max.y + 0.1) || (B.max.y - A.max.y > 0.5 * (B.max.y - B.min.y) && B.min.y < A.max.y)) && c.x > A.min.x && c.x < A.max.x && c.z > A.min.z && c.z < A.max.z; }));
    // Somebody before a house is a picture of somebody: framed with all of the house they were as tall as its door handle is wide.
    const place = (o: THREE.Object3D): boolean => GROWN.has(o) || /house|street|building|fence|way|room|tree/i.test(String(o.userData.armatureKind ?? '')), alive = list.filter(o => LIVES.has(o)), who = alive.length ? alive : list.some(place) ? list.filter(o => !place(o)) : [], tall = Math.max(0, ...who.map(size)), /* what is fixed to a house is a part of it: a ladder up to it, a sign on it, a balcony */ fixed = (o: THREE.Object3D): boolean => !alive.length && who.every(q => { const p = box.get(q)!, h = box.get(o)!; return Math.max(p.min.x - h.max.x, h.min.x - p.max.x, p.min.z - h.max.z, h.min.z - p.max.z, p.min.y - h.max.y, h.min.y - p.max.y) < 0.35 && !/vehicle|aircraft|boat/.test(String(q.userData.armatureKind ?? '')); }), close = (o: THREE.Object3D): boolean => !place(o) && who.some(q => box.get(q)!.intersectsBox(box.get(o)!) && size(q) > 0.12 * size(o)), behind = who.length ? list.filter(o => !who.includes(o) && !under.includes(o) && !fixed(o) && !(o === list[0] && !place(o)) /* a ship with gulls about it is a picture of the ship */ && !close(o) /* and one in the arms of a monster is of both */ && size(o) > (alive.length ? 3.2 : 2.2) * tall && (size(o) > 14 || place(o))) : [];   // a house or a tree; the cage round a bird and the boat under a man are in the picture as they were asked for
    if (behind.length) { mended(`${w}: the picture is of ${who.map(o => o.name).join(' and ')}; ${behind.map(o => o.name).join(' and ')} ${behind.length > 1 ? 'are' : 'is'} what stands behind`); return list.filter(o => !behind.includes(o) && !under.includes(o)); }
    const rest = list.filter(o => !under.includes(o)); if (!under.length || !rest.length) return list; mended(`${w}: ${under.map(o => o.name).join(' and ')} is what the others stand on, so the picture is of what is on it`); return rest;
  }
  /** Views from inside a room, worked out again when what they are of has been put elsewhere. */
  private readonly aims = new Map<string, () => void>();
  /** A number over 35 looks down on the top of what is asked for. For a laid table or a board that is meant; of what stands up, somebody or a tower or a balloon, it shows a hat, and is mostly metres taken for degrees. */
  private lookedDown(w: string, subject: THREE.Object3D[], view: number): number {
    if (view <= 35 || !subject.length) return view; const b = new THREE.Box3(); for (const o of subject) b.expandByObject(o); const s = b.getSize(new THREE.Vector3()); if (b.isEmpty() || s.y < 0.45 * Math.max(s.x, s.z)) return view;
    mended(`${w} height: ${view} degrees looks down on the top of it; 20 is used (height: 'above' if that is meant)`); return 20;
  }
  photo = (name: string | PhotoOptions = 'hero', given: PhotoOptions = {}): THREE.PerspectiveCamera => {
    if (this.waits.length) { this.wake(); this.wake(true); } if (typeof name === 'object' && name) { given = name; name = 'hero'; } given = this.real(given) as PhotoOptions; if (name === 'hero' || !this.lastPhoto) this.lastPhoto = [name, given]; const w = `photo "${name}"`, o = { ...(given && typeof given === 'object' ? given : {}) } as PhotoOptions & Record<string, unknown>, main = this.arm.scene.children.length ? this.described() : [];
    const near = (p: number[]): THREE.Object3D | null => { let best: THREE.Object3D | null = null, d = Infinity; const at = new THREE.Vector3(p[0], p[1], p[2] ?? 0); for (const m of main.length ? main : [...this.arm.assemblies.keys()].filter((x): x is THREE.Object3D => x instanceof THREE.Object3D)) { const x = new THREE.Box3().setFromObject(m).distanceToPoint(at); if (x < d) { d = x; best = m; } } return best; };
    const street = (x: unknown): boolean => (typeof x === 'string' && !!this.placed?.isStreet(x)) || (!!x && typeof x === 'object' && !(x instanceof THREE.Object3D) && Array.isArray((x as { houses?: unknown }).houses)), said0 = o.of ?? o.subject, given0 = street(said0) ? undefined : Array.isArray(said0) && said0.some(street) ? said0.filter(x => !street(x)) : said0, asked = Array.isArray(given0) ? given0.map(x => itself(x)) : itself(given0), all = asked === undefined || asked === null ? [] : Array.isArray(asked) && !asked.every(x => typeof x === 'number') ? (asked as unknown[]).flat(2) : [asked], found = all.map(x => (x instanceof THREE.Object3D ? x : typeof x === 'string' ? this.arm.scene.getObjectByName(normalId(x)) ?? null : Array.isArray(x) && x.length > 1 && x.every(q => typeof q === 'number') ? near(x) : null)).filter((x): x is THREE.Object3D => !!x),
      // The land reaches to the horizon and smoke has no outline: neither says how far off to stand where something else is named with it, and of smoke alone the picture is of what it rises from.
      solid = found.filter(q => !COUNTRY.has(q) && q.name !== 'land' && !q.userData.armatureAir), ground = found.find(q => COUNTRY.has(q) || q.name === 'land'), list = solid.length === found.length ? found : solid.length ? solid : ground ? [ground] : main.length ? main : found;
    this.ofPicture = list; if (all.length > found.length) mended(`${w}: of is what a call returned, or its id; ${all.length - list.length} of what was given is none of these, so ${list.length ? 'the rest is' : main.length ? `${main.map(m => m.name).slice(0, 3).join(' and ')} is` : 'the whole scene is'} its subject`);
    // A hammock, a bed or a cradle that was named with what lies in it is in the picture as well; the house and the street behind them are not what it is of.
    const furnished = (o: THREE.Object3D): boolean => o.userData.armatureDescribed === 'setting' && all.length > 1 && !o.userData.armatureShell && !/house|street|building|fence|way|room|tree|land|rug|stage/i.test(`${o.userData.armatureKind ?? ''} ${o.name}`) && new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).length() < 5, living = !list.some(o => o.userData.armatureDescribed === 'subject') ? [] : this.uppermost(w, list.filter(o => o.userData.armatureDescribed === 'subject' || furnished(o))), subject = this.dwellers(w, living.length ? [...new Set([...living, /* Whoever looks into a hole is seen with the hole. */ ...list.filter(o => o.userData.armatureSunk)])] : list.length ? [...new Set(this.uppermost(w, list))] : main, [o.story, o.shows]), view = subject.some(q => q.userData.armatureSunk) && (o.height === undefined || /^(low|eye|level|ground|worm|chest|knee)/.test(String(o.height))) ? 20 : o.height ?? 'eye' /* into a pool one looks from above */, shape = this.arm.shape, ahead = subject.length === 1 && !LIVES.has(subject[0]) ? subject[0].userData.armatureFacing as number | undefined : undefined, side = this.sideSaid(o, subject) ?? (typeof o.side === 'number' && Number.isFinite(o.side) ? Math.max(-180, Math.min(180, o.side)) : undefined) ?? (this.brought ? 0 : (subject.length === 1 ? subject[0].userData.armatureAside as number | undefined : undefined) ?? (ahead !== undefined && Math.abs(ahead) < 18 ? 35 : subject.length === 1 ? this.besideWay(subject[0]) : 0)),   // a car or a chest met head on is a flat front: walked round a little, unless it was turned already
      height: View = typeof view === 'string' && /high|above|bird|top|aerial|drone/.test(view) && subject.some(q => q.userData.armatureAloft) ? (mended(`${w} height: '${view}' looks down on the roof of what is up in a tree, and the tree is not seen for one; it is taken level with its floor (height: 40 is so many degrees down)`), 7) : typeof view === 'number' && Number.isFinite(view) ? this.lookedDown(w, subject, Math.max(-20, Math.min(85, view))) : oneOf(w, 'height', /level|straight|middle|front|normal|head|chest|side/.test(String(view)) ? 'eye' : /ground|worm|knee|foot|below|under/.test(String(view)) ? 'low' : /bird|top|overhead|aerial|drone|plan/.test(String(view)) ? 'above' : String(view), ['eye', 'low', 'high', 'above'] as const);
    { const l = pairsIn(o.touches ?? o.contacts ?? o.touch); if (l.length) { this.touchSaid.length = 0; this.touchSaid.push(...l); } }
    if (o.story !== undefined) { const l = [o.story].flat().filter((x): x is string => typeof x === 'string').slice(0, 12); this.said.push(...l); this.toBeSo.push(...l.flatMap(x => meanings(x)).map(x => ({ ...x, story: true }))); }
    if (o.shows !== undefined) this.said.push(...[o.shows].flat().filter((x): x is string => typeof x === 'string').slice(0, 20)); if (o.shows !== undefined) this.toBeSo.push(...(Array.isArray(o.shows) ? o.shows : typeof o.shows === 'string' ? o.shows.split(/[;,\n]+/) : []).filter((x): x is string => typeof x === 'string').flatMap(x => meanings(x)).slice(0, 16));
    if (name === 'hero' || !this.photoOf.length) this.photoOf = subject; const crop = this.cropOf(w, o.crop, subject);
    // A street and a room were given their view when they were made. A picture of the place, or of a chair in it, is that view; of somebody in the
    // room, it is taken from there with a few steps towards them: a camera put anywhere else stands behind a wall.
    // A house of glass that is to be seen from inside is not photographed through its wall.
    const inner = this.placed?.within(list.length ? list : subject, (Array.isArray(o.shows) ? o.shows : [o.shows ?? '']).filter(x => typeof x === 'string').join('; '), typeof o.side === 'number' ? o.side : undefined); if (inner) { const cam = new THREE.PerspectiveCamera(typeof o.lens === 'number' && o.lens < 40 ? fovFor(o.lens) : inner.fov, shape, 0.05, 900); cam.position.set(...inner.eye); cam.lookAt(...inner.look); cam.updateMatrixWorld(true); cam.userData.armatureWithin = true; this.arm.cameras.delete(name); this.arm.camera(name, cam); if (inner.say) this.arm.notes.push(`${w}: ${inner.say}`); else mended(`${w}: what it is to show is inside ${inner.name}, and it is taken from in there (room('${inner.name}', { walls: 'glass' }) makes it as a room, with beds to plant in)`); return cam; }
    const lane = this.brought ? null : this.placed?.laneView(list, (Array.isArray(o.shows) ? o.shows : [o.shows ?? '']).filter(x => typeof x === 'string').join('; ')); if (lane) { const cam = new THREE.PerspectiveCamera(typeof o.lens === 'number' && o.lens < 32 ? fovFor(o.lens) : lane.fov, shape, 0.05, 900); cam.position.set(...lane.eye); cam.lookAt(...lane.look); cam.updateMatrixWorld(true); this.arm.cameras.delete(name); this.arm.camera(name, cam); mended(`${w}: ${lane.name} runs between houses, and it is taken from in there, along it (street('${lane.name}', { sides: 2, width: 2.4, pavement: 0 }) makes one with its houses)`); return cam; }
    const view0 = this.brought, near0 = view0?.by === 'room' && this.placed?.asRoom() ? [] : living.filter(x => !/-(a|b)\d+$/.test(x.name)); if (view0 && (view0.by === 'room' || this.sideSaid(o, subject) === undefined) && (view0.by === 'room' || (near0.every(x => this.placed?.between(x)) && !subject.some(x => x.userData.armatureDescribed === 'subject' && !/-(a|b)\d+$/.test(x.name) && list.length && !this.placed?.between(x))))) {
      if (view0.by === 'room' && !near0.length) this.placed?.about(list); const cam = near0.length ? view0.camera.clone() : view0.camera, from = view0.camera; if (near0.length) { cam.userData.armatureOfSomebody = true; const aim = (): void => { cam.position.copy(from.position); cam.quaternion.copy(from.quaternion); cam.fov = from.fov; cam.updateMatrixWorld(true); const box = new THREE.Box3(); for (const x of near0) box.expandByObject(x); if (crop) { if (crop.about && crop.reach) { const [x, z] = crop.about; box.min.x = Math.max(box.min.x, x - crop.reach); box.max.x = Math.min(box.max.x, x + crop.reach); box.min.z = Math.max(box.min.z, z - crop.reach); box.max.z = Math.min(box.max.z, z + crop.reach); } box.min.y = crop.y; box.max.y += 0.12 * (box.max.y - crop.y); } const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), eye = cam.getWorldPosition(new THREE.Vector3()), way = c.clone().sub(eye), far = way.length(); if (typeof o.lens === 'number') cam.fov = fovFor(o.lens); const tan = Math.tan(deg(cam.fov) / 2), fill = crop ? 1 : Math.max(0.3, Math.min(0.95, typeof o.fill === 'number' ? o.fill : 0.66)), need = Math.max(s.y / (2 * tan * Math.max(1, 1 / shape) * fill), Math.hypot(s.x, s.z) / (2 * tan * Math.max(1, shape) * fill)), near = Math.min(far, Math.max(need, 0.6)); cam.position.copy(c).addScaledVector(way.normalize(), -near); cam.position.y = Math.max(0.5, cam.position.y); cam.lookAt(c); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); if (view0.by === 'room') this.placed?.keepIn(cam); }; aim(); this.aims.set(name, aim); }
      if (this.arm.cameras.get(name)?.camera !== cam) { this.arm.cameras.delete(name); this.arm.camera(name, cam); } return cam;
    }
    // A land is looked over from where somebody stands in it: when it is asked for, or when there is nothing else in it to look at.
    const country = subject.length > 1 ? null : subject[0] ?? this.arm.scene.getObjectByName('land'); if (country && COUNTRY.has(country)) return this.shot(name, { subject: [country], fill: o.fill === undefined ? 0.66 : o.fill, lens: o.lens === undefined ? 30 : o.lens, from: { side, height: typeof height === 'number' ? Math.max(0, height) : { eye: 0, low: 0, high: 14, above: 40 }[height] } });
    const camera = this.shot(name, { ...(subject.length ? { subject } : {}), framing: 'front', fill: crop ? Math.max(0.82, Math.min(0.95, typeof o.fill === 'number' && Number.isFinite(o.fill) ? o.fill : 0.88)) : o.fill === undefined ? 0.66 : o.fill, lens: o.lens === undefined ? (crop ? 85 : 60) : o.lens, from: { side } }), spec = this.shots.at(-1)!, face = subject.length === 1 ? subject[0].userData.armatureFacing as number | undefined : undefined;
    // What goes further than it is long is gone along with: framed with its whole way it was a dot on the horizon.
    const goers = subject.filter(q => Array.isArray(q.userData.armatureWay)), goer = goers.length && (subject.length === 1 || (() => { const on = this.ridersOf(goers[0]); return subject.every(q => goers.includes(q) || on.includes(q)); })()) ? goers[0] : null; if (goer) {
      const span = (l: THREE.Vector3[]) => { const s = new THREE.Box3().setFromPoints(l).getSize(new THREE.Vector3()); return Math.hypot(s.x, s.z); }, far = o.follow === undefined ? span(goer.userData.armatureWay as THREE.Vector3[]) > 1.35 * span(goer.userData.armatureTurns as THREE.Vector3[]) : !!o.follow;
      if (far) { for (const q of goers) q.userData.armatureFollowed = true; this.motion.follow(camera, goer); }
    }
    // What looks to one side has more room on that side; a thing on the ground stands a little below the middle.
    const at = Array.isArray(o.at) && o.at.length === 2 && o.at.every(n => typeof n === 'number' && Number.isFinite(n)) ? [2 * Math.max(0.1, Math.min(0.9, o.at[0])) - 1, 1 - 2 * Math.max(0.1, Math.min(0.9, o.at[1]))] as [number, number] : [face === undefined ? 0 : -0.1 * Math.sin(deg(face - side)), -0.05] as [number, number];
    spec.photo = { view: height, shape, lead: at, ...(o.fill === undefined && o.at === undefined ? { open: true } : {}), ...(subject.length && subject.every(x => LIVES.has(x) || x.userData.armatureFrameLow !== undefined) ? { alive: true } : {}), ...(crop ? { crop } : {}) };
    // The photograph is the picture that was asked for: a camera a program set up before it, by hand, comes after it.
    const rest = [...this.arm.cameras].filter(([k]) => k !== name), own = this.arm.cameras.get(name)!; this.arm.cameras.clear(); this.arm.cameras.set(name, own); for (const [k, v] of rest) this.arm.cameras.set(k, v); return camera;
  };
  /** Where the picture's lower edge cuts who it is of. Asked for in a word; and somebody made as a head and shoulders, or as a half figure, that ends in
   * the air is cut there without it. One that stands on a plinth is a bust, and is shown with what it stands on. */
  private cropOf(w: string, asked: unknown, subject: THREE.Object3D[]): Crop | null {
    const said = asked === undefined || asked === null || asked === false ? '' : String(asked), word = !said ? null : /whole|full|none|feet|^no/i.test(said) ? 'whole' : /half|waist|hip|belt|knee/i.test(said) ? 'half' : /bust|head|should|chest|face|close|portrait|neck/i.test(said) ? 'bust' : oneOf(w, 'crop', said, ['bust', 'half'] as const); if (word === 'whole' || !subject.length) return null;
    this.arm.scene.updateMatrixWorld(true); let y = -Infinity, all = true; const heads: [number, number][] = [], ray = new THREE.Raycaster(); let top = -Infinity;
    for (const s of subject) {
      const box = new THREE.Box3().setFromObject(s), P = (s as { places?: Record<string, number[]> }).places, up = s.position.y, cut = s.userData.armatureCut as number | undefined, h = box.max.y - box.min.y, at = (k: string): number | null => (P?.[k] ? P[k][1] + up : null); let line: number | null = null;
      if (word) { const chest = at('chest'), waist = at('waist'), hips = at('hips'), crown = at('head-top') ?? box.max.y; line = word === 'bust' ? (chest !== null ? chest - 0.12 * (crown - chest) : box.max.y - 0.4 * h) : waist !== null && hips !== null ? waist + 0.6 * (hips - waist) : box.max.y - 0.58 * h; }
      if (cut !== undefined) { const floor = cut + up + 0.09 * (box.max.y - cut - up); if (line !== null) line = Math.max(line, floor); else { ray.set(new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y + 0.02, (box.min.z + box.max.z) / 2), new THREE.Vector3(0, -1, 0)); ray.far = 0.1; const own = new Set<THREE.Object3D>(); s.traverse(o => own.add(o)); if (!ray.intersectObject(this.arm.scene, true).some(q => (q.object as THREE.Mesh).isMesh && !own.has(q.object))) line = floor; } }
      if (line === null) all = false; else { y = Math.max(y, line); top = Math.max(top, box.max.y); const head = P?.neck ?? P?.head; if (head) heads.push([head[0] + s.position.x, head[2] + s.position.z]); }
    }
    if (!all || !Number.isFinite(y)) return null; for (const s of subject) s.userData.armatureCropped = true;
    return { y, ...(word === 'bust' && heads.length === 1 && subject.length === 1 ? { about: heads[0], reach: 0.68 * (top - y) } : {}) };
  }
  /** A program that described something and forgot the photograph gets the one it would have asked for. */
  photoIfNone(): void { const land = this.arm.scene.getObjectByName('land'); if (this.described().length || (land && COUNTRY.has(land))) { this.photo(); mended('there was no photo(); one is taken of what is described'); } }
  /** What the program described (an animal, a person, a building): what a picture is of when nobody says. */
  private described(): THREE.Object3D[] {
    const out: THREE.Object3D[] = []; this.arm.scene.traverse(o => { if (o.userData.armatureDescribed === 'subject') out.push(o); }); if (out.length) return out;
    // What the program put together itself stands in what was described round it, and is what the picture is of; not its ground, nor what grows there.
    const own = this.arm.scene.children.filter(o => { let mesh = false, laid = false; o.traverse(m => { if ((m as THREE.Mesh).isMesh) { mesh = true; laid ||= isBackdropMesh(m as THREE.Mesh) || COUNTRY.has(m) || GROWN.has(m) || STREWN.has(m) || LAID.has(m); } }); return mesh && !laid && !o.userData.armatureDescribed && this.ids.has(o.name); }).map(o => ({ o, s: new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()) })).filter(q => q.s.y > 0.06 * Math.max(q.s.x, q.s.z)).map(q => q.o);
    if (own.length) return own; this.arm.scene.traverse(o => { if (o.userData.armatureDescribed === 'setting' && !o.userData.armatureExtra) out.push(o); }); return out;
  }

  /** Lights placed around a shot's subject relative to its camera; the fill is set by measuring the
   * key-to-fill ratio, and exposure is solved after. */
  readonly light = {
    rig: (kind: RigKind = 'key-fill-rim', opts: { shot?: string; mood?: Mood; contrast?: Contrast; key?: 'screen-left' | 'screen-right'; exposure?: boolean; reflections?: boolean; tone?: 'agx' | 'keep'; shadows?: boolean } = {}): Rig => {
      this.needHands('light.rig()');
      if (kind !== 'key-fill-rim' && kind !== 'key-fill') fail(`light.rig: unknown rig "${kind}"; use key-fill-rim or key-fill`);
      only('light.rig', opts, ['shot', 'mood', 'contrast', 'key', 'exposure', 'reflections', 'tone', 'shadows']);
      if (opts.shadows !== undefined && typeof opts.shadows !== 'boolean') fail('light.rig: shadows is true or false');
      if (opts.tone !== undefined && opts.tone !== 'agx' && opts.tone !== 'keep') fail(`light.rig: tone must be 'agx' (default) or 'keep' (leave renderer.toneMapping as you set it); got "${opts.tone}"`);
      const mood = opts.mood ?? 'neutral', contrast = opts.contrast ?? 'medium', key = opts.key ?? 'screen-left';
      if (!['warm', 'neutral', 'cool'].includes(mood)) fail(`light.rig: mood must be warm, neutral or cool; got "${mood}"`);
      if (!RATIOS[contrast]) fail(`light.rig: contrast must be low, medium or high; got "${contrast}"`);
      if (key !== 'screen-left' && key !== 'screen-right') fail(`light.rig: key must be 'screen-left' or 'screen-right' (view directions name the screen); got "${key}"`);
      if (this.rigs.length) fail('light.rig: one rig per scene; it is placed for one shot');
      const rig: Rig = { kind, shot: opts.shot ?? null, mood, contrast, key, exposure: opts.exposure !== false, reflections: opts.reflections !== false, tone: opts.tone ?? 'agx', shadows: opts.shadows === true, lights: makeRig(this.arm, kind, mood) };
      this.rigs.push(rig);
      if (rig.exposure) this.exposures.push({ shot: rig.shot, band: [0.4, 0.54], card: true });
      return rig;
    },
  };

  /** The shot (or camera) a rig or exposure is for: the named one, else the first shot, else the first camera. */
  private cameraFor(name: string | null, what: string): { camera: THREE.Camera; name: string; spec?: ShotSpec } {
    if (name) {
      const spec = this.shots.find(s => s.name === name), entry = this.arm.cameras.get(name);
      if (!entry) fail(`${what}: no shot or camera named "${name}"`);
      return { camera: entry!.camera, name, spec };
    }
    if (this.shots.length) return { camera: this.shots[0].camera, name: this.shots[0].name, spec: this.shots[0] };
    const first = this.arm.cameras.values().next().value;
    if (!first) fail(`${what}: no camera yet; declare a shot or register a camera first`);
    return { camera: first!.camera, name: first!.name };
  }

  /** Terms a shot's search must also respect: visible claims and objectives on this camera
   * (soft), and relations drawn in its frame or visibleFrom it (hard). */
  shotTerms(spec: ShotSpec): ShotTerms {
    const name = spec.name, first = this.arm.cameras.keys().next().value === name;
    const soft: ShotTerms['soft'] = [], hard: ShotTerms['hard'] = [];
    // A visible claim on this camera must hold (as a soft term the search traded a
    // claim for its framing preference and reported MET). The search asks a quarter more than the
    // claim, since it reads 96 px and the claim 256.
    for (const c of this.ledger.claims) if (c.kind === 'visible' && (c.camera === name || (!c.camera && first))) {
      const o = this.arm.scene.getObjectByName(c.id), meshes = o ? meshesUnder([o]) : new Set<THREE.Object3D>();
      const share = (m: { counts: Map<THREE.Object3D, number>; pixels: number }) => { let n = 0; for (const x of meshes) n += m.counts.get(x) ?? 0; return n / m.pixels; };
      hard.push({
        label: `claim visible(${c.id}, ${(c.minFrame * 100).toFixed(1)}%)`,
        cost: m => Math.max(0, 1.25 * c.minFrame - share(m)) / c.minFrame,
        unmet: m => (share(m) < c.minFrame ? `claim visible(${c.id}) needs ${(c.minFrame * 100).toFixed(1)}% of the frame and gets ${(share(m) * 100).toFixed(2)}% from the best camera found; move what hides it, or choose another framing` : null),
      });
    }
    for (const o of this.objectives) if ((o.metric === 'occlusion' || o.metric === 'frameShare') && o.from === name && !this.params.length) {
      const meshes = meshesUnder([o.of instanceof THREE.Object3D ? o.of : this.arm.scene.getObjectByName(String(o.of)) ?? new THREE.Object3D()]);
      soft.push({ label: o.text, cost: m => { const v = viewMetric(this.meter, m.camera, meshes, o.metric as 'occlusion' | 'frameShare', Math.round(Math.sqrt(m.pixels))); return o.weight * (o.kind === 'minimize' ? v : o.kind === 'maximize' ? -v : Math.abs(v - o.value!)); } });
    }
    const rels = this.relations.filter(r => r.opts.frame === `camera:${name}` || (r.kind === 'visibleFrom' && r.opts.camera === name));
    if (rels.length) hard.push({ label: `${rels.length} relation${rels.length > 1 ? 's' : ''} in camera ${name}'s frame`, cost: () => {
      const view = Object.create(this, { relations: { value: rels } }) as Kit;
      return liveRelations(view).reduce((a, r) => a + (r.met ? 0 : r.unit === 'm' ? r.residual : r.unit === 'deg' ? r.residual / 100 : r.residual), 0);
    } });
    return { soft, hard };
  }

  /** Parameters, shots, rigs and exposure. `pendingOnly` solves only what no solve() has covered
   * (the runtime calls this when the program returns, with a note). */
  solveLevelThree(pendingOnly: boolean, budget?: number): string[] {
    // The outdoor light and a rig's shadows are fitted to the scene as it now stands: here, at every solve and when the
    // program has finished (the harness and an exported scene both come through here), before anything is measured.
    // A backdrop named by its id is marked now, so the sun, the haze and the shots leave it out as they do one passed itself.
    for (const b of this.arm.backdrops) if (typeof b === 'string') { const o = this.arm.scene.getObjectByName(normalId(b)); if (o) o.userData.armatureBackdrop = true; }
    // Colours a kit geometry carries show whoever made the mesh: a crowd of painted trees put in a plain InstancedMesh came out white.
    this.arm.scene.traverse(o => { const m = o as THREE.Mesh, g = m.geometry; if (m.isMesh && g?.userData?.painted && g.getAttribute('color') && !Array.isArray(m.material) && m.material && !m.material.vertexColors) m.material = withVertexColours(m.material, true, c => this.mat.surface(c.kind, c.opts)); });
    this.opened(); this.layBed(); this.launch(); if (this.natureInstance) { this.natureInstance.settle(this.shots.find(s => typeof s.from?.side === 'number')?.from?.side as number | undefined); for (const s of this.shots) if (s.subject) s.subject = this.natureInstance.subjects(s.subject, s); this.erupts(); }
    if (this.feels.length) { const land = this.arm.scene.getObjectByName('land') as THREE.Mesh | undefined; if (land?.geometry && land.geometry !== this.feltOn) { this.feltOn = land.geometry; for (const f of this.feels) f(); } }
    // Where a scene is described, what was put together from plain shapes in it is told the call that makes it whole, even if no such call was made yet.
    // A page that was handed over has nobody to tell, and may not carry that part of the kit.
    (this.placed ?? (this.arm.hands && !this.frozen && this.describes() ? this.places : null))?.settle();
    if (this.outdoor) fitOutdoor(this.arm, this.outdoor);
    for (const rig of this.rigs) if (rig.solved) this.rigShadows(rig);
    if (this.frozen) return this.applyFrozen(this.frozen);
    const done: string[] = [];
    if (this.params.length && (!pendingOnly || !this.paramsSolved)) {
      const r = solveParams(this.arm, this.meter, this.params, this.objectives, this.joints, budget);
      this.paramLines = r.lines; this.paramsSolved = true; done.push('parameters');
    } else if (!this.params.length) {
      // Without parameters, an objective can only steer a shot's camera.
      const stray = this.objectives.find(o => !((o.metric === 'occlusion' || o.metric === 'frameShare') && this.shots.some(s => s.name === o.from)));
      if (stray) fail(`objective ${stray.text}: declare param(...) for the search to change, or make it an occlusion or frameShare objective from a shot's camera`);
    }
    for (const spec of this.shots) if (!pendingOnly || !spec.solved) {
      const solve = () => solveShot(this.arm, this.meter, spec, this.shotTerms(spec), budget ?? 240); spec.solved = solve();
      // A valley or a cliff turns to where it is seen from: the first shot is looked for again in the land as it then lies.
      if (spec === this.shots[0] && this.natureInstance?.turn(spec.camera)) spec.solved = solve(); if (spec === this.shots[0]) this.meetsEyes(spec.camera);
      done.push(`shot "${spec.name}"`);
    }
    this.byTheSmall();
    // The town round a paved place is laid when it is known where the picture is taken from: laid before, it stood in the way, and the camera went round it into one of its houses.
    this.placed?.beyond();
    for (const rig of this.rigs) if (!pendingOnly || !rig.solved) {
      const at = this.cameraFor(rig.shot, 'light.rig');
      let replaced = 0;
      for (const o of [...this.arm.scene.children]) if (o.userData.armatureLook && (o as THREE.Light).isLight) { this.arm.scene.remove(o); replaced++; }
      const subject = at.spec ? subjectOf(this.arm, at.spec) : (meshesUnder([this.arm.scene]).size ? [...meshesUnder([this.arm.scene])] : []);
      placeRig(rig, at.camera, subject); this.rigShadows(rig);
      balanceRig(this.arm, this.meter, rig, at.camera, subject, at.name, replaced); done.push('light rig');
    }
    this.natureInstance?.grow(); this.skies(); this.wetGround();
    if (this.lit?.preset && (this.rigs.length || (this.arm.scene.environment && this.arm.scene.environment !== this.lit.env))) this.darken();
    if (this.lit) fitStudio(this.arm, this.lit);
    if (this.outdoor && this.shots.length) fitOutdoor(this.arm, this.outdoor);   // the haze starts behind the subject as the solved cameras see it
    // Exposure is one setting for the scene: solved once, for every shot.
    // The default exposure follows what the program did after solve() (a lamp added, a wall moved), unless the program set its own.
    const stale = pendingOnly && this.exposures.length > 0 && this.exposures.every(e => e.card && e.solved && Math.abs(e.solved.exposure - this.arm.renderer.toneMappingExposure) < 1e-9);
    if (this.exposures.length && (!pendingOnly || stale || this.exposures.some(e => !e.solved))) {
      const spec = this.exposureSpec(), views = this.exposureViews();
      let res = solveExposure(this.arm, this.meter, spec, views);
      if (this.rigs[0]) res = relieveClipping(this.arm, this.meter, this.rigs[0], spec, views, res);
      for (const e of this.exposures) e.solved = res;
      this.skyLevel(res.exposure);
      if (!stale) done.push('exposure');
    }
    return done;
  }
  /** What look.grade set, if the program did. */
  graded: { saturation: number; contrast: number } | null = null;
  /** Light and exposure once more, after the harness moved something: nothing else is searched again. */
  settleLight(): void {
    if (this.lit) fitStudio(this.arm, this.lit);
    if (this.outdoor) fitOutdoor(this.arm, this.outdoor);
    for (const rig of this.rigs) if (rig.solved) this.rigShadows(rig);
    if (this.exposures.length && this.arm.cameras.size) { const res = solveExposure(this.arm, this.meter, this.exposureSpec(), this.exposureViews()); for (const e of this.exposures) e.solved = res; this.skyLevel(res.exposure); }
  }
  /** Whether exposure is the harness's to choose: the program declared no band of its own. */
  ownExposure(): boolean { return this.exposures.length > 0 && this.exposures.every(e => e.card); }
  /** Exposure so that a reading of the picture comes to `want`, at most a stop from where it stands. */
  expose(want: number, read: () => number): void {
    const r = this.arm.renderer, e0 = Math.log2(r.toneMappingExposure); let lo = e0 - 1, hi = e0 + 1; const set = (e: number) => { r.toneMappingExposure = 2 ** e; this.skyLevel(2 ** e); };
    for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; set(m); if (read() < want) lo = m; else hi = m; }
    set((lo + hi) / 2); for (const e of this.exposures) if (e.solved) e.solved = { ...e.solved, exposure: r.toneMappingExposure };
  }
  /** The exposure the harness chose, brighter by so many stops (darker below 0). */
  brighten(stops: number): void { const r = this.arm.renderer; r.toneMappingExposure *= 2 ** stops; this.skyLevel(r.toneMappingExposure); for (const e of this.exposures) if (e.solved) e.solved = { ...e.solved, exposure: r.toneMappingExposure }; }
  /** The painted sky is a picture, not a lamp: it is drawn as bright as it was painted whatever exposure the ground asks
   * for. (Dimmed with the rest, a clear day came out as dusk.) */
  private skyLevel(exposure: number): void { if (this.outdoor && exposure > 0) { const level = Math.min(20, 1.1 / exposure); this.arm.scene.backgroundIntensity = level; hazeToSky(this.outdoor, level); } }
  /** The key light's shadow, fitted to the scene from where the rig has just put the light. */
  private rigShadows(rig: Rig): void {
    if (!rig.shadows) return;
    const box = sceneBox(this.arm);
    if (!box.isEmpty()) castShadows(this.arm, rig.lights.key, box);
  }
  /** In an export: parameters, cameras, the rig and exposure take the values the harness solved. */
  private applyFrozen(f: Frozen): string[] {
    for (const p of this.params) if (typeof f.params[p.name] === 'number') { p.value = f.params[p.name]; p.apply(p.value); }
    this.arm.scene.updateMatrixWorld(true); this.paramsSolved = true;
    for (const spec of this.shots) {
      const c = f.cameras[spec.name]; if (!c) continue;
      poseCamera(spec.camera, c);
      const position = spec.camera.position.clone(), aim = c.aim ? new THREE.Vector3(...c.aim) : position.clone().add(spec.camera.getWorldDirection(new THREE.Vector3()));
      spec.solved = { az: 0, el: 0, distance: position.distanceTo(aim), fill: spec.fill, coverage: 1, occlusion: 0, occluders: [], cropped: 0, clearance: 0, evaluations: 0, problems: [], lines: [], cost: 0, position, aim };
    }
    this.natureInstance?.grow(); this.skies(); this.wetGround();
    for (const rig of this.rigs) {
      const at = this.cameraFor(rig.shot, 'light.rig');
      for (const o of [...this.arm.scene.children]) if (o.userData.armatureLook && (o as THREE.Light).isLight) this.arm.scene.remove(o);
      placeRig(rig, at.camera, at.spec ? subjectOf(this.arm, at.spec) : [...meshesUnder([this.arm.scene])]); this.rigShadows(rig);
      prepareRig(this.arm, rig);
      rig.solved = { ratio: RATIOS[rig.contrast], fill: rig.lights.fill.intensity, lines: [], problems: [] };
    }
    if (this.lit) fitStudio(this.arm, this.lit);
    this.arm.renderer.toneMapping = f.renderer.toneMapping as THREE.ToneMapping; this.arm.renderer.toneMappingExposure = f.renderer.exposure; this.skyLevel(f.renderer.exposure);
    for (const e of this.exposures) e.solved = { exposure: f.renderer.exposure, meanLuminance: 0, clippedHigh: 0, clippedLow: 0, problems: [], lines: [] };
    return [];
  }

  /** Every declared exposure applies to the one renderer: their bands are intersected. */
  private exposureSpec(): ExposureSpec {
    // A band the program declared is about its subject; the harness's own default (a grey card) steps aside for it.
    const own = this.exposures.filter(e => !e.card), given = own.length ? own : this.exposures;
    const band: [number, number] = [Math.max(...given.map(e => e.band[0])), Math.min(...given.map(e => e.band[1]))];
    if (band[0] >= band[1] - 0.04) fail(`look.exposure: the declared bands do not overlap by 0.04 (${given.map(e => `${e.band[0]} to ${e.band[1]}`).join(', ')}); exposure is one setting for the scene`);
    const card = this.exposures.every(e => e.card); if (card && this.natureInstance?.landed) { band[0] += 0.05; band[1] += 0.05; }   // grass, earth and leaves are darker than the card
    return { shot: this.exposures[0].shot, band, ...(card ? { card: true, ...(card && this.exposures[0]?.top ? { top: this.exposures[0].top } : {}) } : {}) };
  }
  /** Each shot's subject; without shots, every object pixel of the named or first camera. */
  private exposureViews(): ExposureView[] {
    if (this.shots.length) return this.shots.map(spec => { const objs = subjectOf(this.arm, spec); return { name: spec.name, camera: spec.camera, subject: meshesUnder(objs), label: subjectLabel(objs) }; });
    const at = this.cameraFor(this.exposures[0].shot, 'exposure');
    return [{ name: at.name, camera: at.camera, subject: null, label: 'all objects' }];
  }
  private paramLines: string[] = [];

  /** Every solver report line, in solve order, for the digest. */
  reportLines(): string[] {
    return [
      ...(this.lastSolve?.lines ?? []), ...this.paramLines,
      ...this.shots.flatMap(s => s.solved?.lines ?? [`SOLVE shot "${s.name}": not solved; call await solve()`]),
      ...this.rigs.flatMap(r => r.solved?.lines ?? []), ...(this.exposures[0]?.solved?.lines ?? []),
    ];
  }

  /** Shots and declared exposure as they stand now, for the frame gate. */
  levelThreeProblems(): { msg: string; ids: string[] }[] {
    const out: { msg: string; ids: string[] }[] = [];
    const wider = (spec: ShotSpec) => (spec.lens > 18 ? ` Try a wider lens (lens: ${spec.lens > 24 ? 24 : 18}) or a lower fill.` : ' Try a lower fill.');
    for (const spec of this.shots) {
      const m = measureShot(this.arm, this.meter, spec);
      if (m.edge > 1.0) out.push({ msg: `shot "${spec.name}": ${m.subject} runs off the frame (${((m.edge - 1) * 50).toFixed(0)}% past the edge). Lower fill, or solve() again after moving things.`, ids: [] });
      // Only a subject that is too small fails; a larger one that fits whole is fine.
      if (m.fill < 0.75 * spec.fill) out.push({ msg: `shot "${spec.name}": ${m.subject} spans ${m.fill.toFixed(2)} of the frame, under three quarters of the ${spec.fill.toFixed(2)} asked.${spec.solved ? ' Something keeps the camera from coming closer.' + wider(spec) : ' Call await solve() after the layout is final.'}`, ids: [] });
      if (m.occlusion > 0.5) out.push({ msg: `shot "${spec.name}": ${m.subject} is ${(m.occlusion * 100).toFixed(0)}% hidden. ${spec.solved?.occluders.length ? `Move ${spec.solved.occluders[0].id}, hide it, or choose another framing.` : 'Move what is in front of it.'}${wider(spec)}`, ids: spec.solved?.occluders.slice(0, 2).map(o => o.id) ?? [] });
    }
    // Only a band the program asked for can fail: the default is the harness's own business.
    if (this.exposures.length && !this.exposureSpec().card) {
      const spec = this.exposureSpec(), [lo, hi] = spec.band;
      this.meter.refresh();
      for (const v of this.exposureViews()) {
        const st = this.meter.exposureOn(v.camera, 256, v.subject);
        if (st.meanLuminance < lo || st.meanLuminance > hi) out.push({ msg: `exposure on "${v.name}": ${v.label} reads mean luminance ${st.meanLuminance.toFixed(2)}, outside the band ${lo.toFixed(2)} to ${hi.toFixed(2)}. ${cap(this.exposures[0].solved?.problems[0] ?? 'call await solve() after the lights are final.')}`, ids: [] });
      }
    }
    return out;
  }

  /** Probe: metric values across one parameter's values (the parameter is restored). */
  sweep = (name: string, values: number[], metrics: MetricSpec[]) => sweep(this.arm, this.meter, this.params, name, values, metrics);
}

/** What an export replays: parameter values, every camera, every light and the renderer's tone
 * settings, as they stand after the program has run and everything is solved. */
export function freezeState(arm: Arm, physics: boolean): Frozen {
  const kit = arm.usedKit(), v = (p: THREE.Vector3) => [p.x, p.y, p.z];
  const cameras: Frozen['cameras'] = {};
  for (const [name, e] of arm.cameras) {
    const c = e.camera as THREE.PerspectiveCamera, shot = kit?.shots.find(s => s.name === name);
    cameras[name] = { position: v(c.position), quaternion: c.quaternion.toArray(), fov: c.fov, near: c.near, far: c.far, zoom: c.zoom, aim: shot?.solved ? v(shot.solved.aim) : undefined };
  }
  const lights: Frozen['lights'] = [];
  arm.scene.traverse(o => {
    const l = o as THREE.DirectionalLight & THREE.HemisphereLight; if (!l.isLight) return;
    lights.push({ intensity: l.intensity, color: l.color.getHex(), position: v(l.position), target: l.target ? v(l.target.position) : undefined, ground: l.groundColor ? l.groundColor.getHex() : undefined });
  });
  return { assets: [...arm.assets], reference: arm.reference, seed: arm.seed, params: Object.fromEntries((kit?.params ?? []).map(p => [p.name, p.value])), cameras, lights, renderer: { toneMapping: arm.renderer.toneMapping, exposure: arm.renderer.toneMappingExposure }, physics, solids: manifoldUsed(), geo: !!kit?.geoUsed, calls: kit?.calls() ?? [], ...(arm.described ? { described: true } : {}), ...(arm.goes ? { goes: arm.goes } : {}), shape: arm.shape, ...(kit?.graded ? { grade: kit.graded } : {}) };
}

/** Surface area: a shape of separate blades that was thinned has lost blades, not detail. */
function areaOf(g: THREE.BufferGeometry): number { const p = g.getAttribute('position'), n = g.index ? g.index.count : p.count, at = (i: number) => (g.index ? g.index.getX(i) : i), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let s = 0; for (let i = 0; i + 2 < n; i += 3) { a.fromBufferAttribute(p, at(i)); b.fromBufferAttribute(p, at(i + 1)).sub(a); c.fromBufferAttribute(p, at(i + 2)).sub(a); s += b.cross(c).length() / 2; } return s; }
/** Put a camera where a frozen record says. */
export function poseCamera(camera: THREE.Camera, c: Frozen['cameras'][string]): void {
  camera.position.fromArray(c.position); camera.quaternion.fromArray(c.quaternion);
  const pc = camera as THREE.PerspectiveCamera;
  if (c.fov !== undefined && pc.isPerspectiveCamera) pc.fov = c.fov;
  if (c.near !== undefined) pc.near = c.near; if (c.far !== undefined) pc.far = c.far; if (c.zoom !== undefined) pc.zoom = c.zoom;
  pc.updateProjectionMatrix?.(); camera.updateMatrixWorld(true);
}

const FRAMES = /^(world|camera:[a-z0-9][a-z0-9._~-]*)$/;
function makeRelations(kit: Kit) {
  // Objects need names: relations, reports and the relations gate refer to them by name.
  const obj = (o: unknown, role: string, kind: string): THREE.Object3D => (o instanceof THREE.Object3D ? (o.name.trim() ? o : fail(`rel.${kind}: ${role} has no name; set object.name first`)) : fail(`rel.${kind}: ${role} must be a part or an assembly, got ${typeof o}`));
  // A camera frame is checked when declared: it must be registered and not look straight down.
  const frame = (kind: string, f: unknown): string => {
    if (typeof f !== 'string') return fail(`rel.${kind} needs a frame: { frame: 'world' } or { frame: 'camera:hero' } (directions always name their frame)`);
    if (!FRAMES.test(f)) return fail(`rel.${kind}: unknown frame "${f}"; use 'world' or 'camera:<name>'`);
    if (f !== 'world') {
      const name = f.slice('camera:'.length), cam = kit.arm.cameras.get(name)?.camera;
      if (!cam) fail(`rel.${kind}: no camera named ${name} is registered; register it with arm.camera before declaring relations in its frame`);
      cam!.updateMatrixWorld(true);
      if (cam!.getWorldDirection(new THREE.Vector3()).setY(0).length() < 1e-3) fail(`rel.${kind}: camera ${name} looks straight down or up, so left, right, in front and behind are undefined in its frame; use frame 'world'`);
    }
    return f;
  };
  const add = (r: Relation) => { if (!kit.arm.hands) fail(`rel.${r.kind} is not available in this run: place parts yourself (attach and positions)`); kit.relations.push(r); return r; };
  const two = (kind: Relation['kind']) => (a: THREE.Object3D, b: THREE.Object3D, opts?: Record<string, unknown>) => {
    only(`rel.${kind}`, opts, []);
    return add({ kind, a: obj(a, 'the first object', kind), b: obj(b, 'the second object', kind), opts: {} });
  };
  const directional = (kind: Relation['kind']) => (a: THREE.Object3D, b: THREE.Object3D, opts: { frame?: string; gap?: number } = {}) => {
    only(`rel.${kind}`, opts, ['frame', 'gap']);
    const o: Record<string, unknown> = { frame: frame(kind, opts?.frame) }; if (opts.gap !== undefined) o.gap = num(opts.gap, `${kind} gap`);
    return add({ kind, a: obj(a, 'the first object', kind), b: obj(b, 'the second object', kind), opts: o });
  };
  return {
    on: two('on'),
    against: two('against'),
    near: (a: THREE.Object3D, b: THREE.Object3D, opts: { max?: number } = {}) => {
      only('rel.near', opts, ['max']);
      return add({ kind: 'near', a: obj(a, 'the first object', 'near'), b: obj(b, 'the second object', 'near'), opts: { max: opts.max === undefined ? 0.5 : pos(opts.max, 'near max') } });
    },
    far: (a: THREE.Object3D, b: THREE.Object3D, opts: { min?: number } = {}) => {
      only('rel.far', opts, ['min']);
      return add({ kind: 'far', a: obj(a, 'the first object', 'far'), b: obj(b, 'the second object', 'far'), opts: { min: opts.min === undefined ? 1 : pos(opts.min, 'far min') } });
    },
    facing: two('facing'),
    aligned: (a: THREE.Object3D, b: THREE.Object3D, opts: { axis?: 'x' | 'z' | 'yaw' } = {}) => {
      only('rel.aligned', opts, ['axis']);
      const axis = opts.axis ?? 'yaw'; if (!['x', 'z', 'yaw'].includes(axis)) fail(`rel.aligned: axis must be 'x', 'z' or 'yaw', got "${axis}"`);
      return add({ kind: 'aligned', a: obj(a, 'the first object', 'aligned'), b: obj(b, 'the second object', 'aligned'), opts: { axis } });
    },
    leftOf: directional('leftOf'), rightOf: directional('rightOf'), inFrontOf: directional('inFrontOf'), behind: directional('behind'),
    inside: two('inside'),
    evenly: (items: THREE.Object3D[], opts: { along?: 'x' | 'z' } = {}) => {
      if (!Array.isArray(items) || items.length < 3) fail('rel.evenly needs at least three objects');
      only('rel.evenly', opts, ['along']);
      const along = opts.along ?? 'x'; if (along !== 'x' && along !== 'z') fail(`rel.evenly: along must be 'x' or 'z', got "${along}"`);
      return add({ kind: 'evenly', a: obj(items[0], 'each object', 'evenly'), items: items.map(i => obj(i, 'each object', 'evenly')), opts: { along } });
    },
    symmetric: (a: THREE.Object3D, b: THREE.Object3D, opts: { about?: THREE.Object3D; axis?: 'x' | 'z' } = {}) => {
      only('rel.symmetric', opts, ['about', 'axis']);
      const axis = opts.axis ?? 'x'; if (axis !== 'x' && axis !== 'z') fail(`rel.symmetric: axis must be 'x' or 'z', got "${axis}"`);
      return add({ kind: 'symmetric', a: obj(a, 'the first object', 'symmetric'), b: obj(b, 'the second object', 'symmetric'), c: obj(opts.about, 'about', 'symmetric'), opts: { axis } });
    },
    clear: (a: THREE.Object3D, opts: { front?: number; back?: number; left?: number; right?: number } = {}) => {
      const sides = Object.entries(opts ?? {}); if (!sides.length) fail('rel.clear needs at least one side: { front, back, left, right } in metres');
      for (const [k, v] of sides) { if (!['front', 'back', 'left', 'right'].includes(k)) fail(`rel.clear: unknown side "${k}"`); pos(v, `clear ${k}`); }
      return add({ kind: 'clear', a: obj(a, 'the object', 'clear'), opts });
    },
    visibleFrom: (a: THREE.Object3D, camera: string) => {
      if (typeof camera !== 'string') fail('rel.visibleFrom(a, cameraName): name a registered camera');
      if (!kit.arm.cameras.has(camera)) fail(`rel.visibleFrom: no camera named ${camera} is registered; register it with arm.camera first`);
      return add({ kind: 'visibleFrom', a: obj(a, 'the object', 'visibleFrom'), opts: { camera } });
    },
  };
}

/** How bright a grey card stands at each time of day: night is dark, and a sunny noon is brighter than a room. */
/** And how light it may be in the full light of that hour. */
const FULL_SUN: Record<string, number> = { day: 0.64, morning: 0.62, golden: 0.6, overcast: 0.62, dusk: 0.44, night: 0.36, space: 0.6 };
const BY_TIME: Record<string, [number, number]> = { day: [0.46, 0.6], morning: [0.44, 0.58], golden: [0.4, 0.54], overcast: [0.42, 0.56], dusk: [0.26, 0.38], night: [0.19, 0.29], space: [0.3, 0.44] };
/** Look presets: renderer tone mapping and exposure, a background, and a named light rig. */
const LOOKS: Record<string, { tone: THREE.ToneMapping; exposure: number; background: number; hemi: [number, number, number]; key: [number, number, [number, number, number]]; fill?: [number, number, [number, number, number]] }> = {
  'studio-soft': { tone: THREE.AgXToneMapping, exposure: 1.0, background: 0xe9e9ec, hemi: [0xffffff, 0x9a9a9a, 1.4], key: [0xffffff, 2.2, [3, 5, 4]], fill: [0xdfe8ff, 0.8, [-4, 3, 2]] },
  'studio-hard': { tone: THREE.AgXToneMapping, exposure: 1.0, background: 0x2a2a2e, hemi: [0xffffff, 0x404040, 0.6], key: [0xffffff, 3.5, [4, 6, 2]] },
  daylight: { tone: THREE.AgXToneMapping, exposure: 1.0, background: 0xbcd6ef, hemi: [0xcfe6ff, 0x7a6a55, 1.6], key: [0xfff2dd, 3.0, [6, 10, 4]] },
  overcast: { tone: THREE.AgXToneMapping, exposure: 1.1, background: 0xc8ccd0, hemi: [0xf0f2f5, 0x8a8a8a, 2.2], key: [0xffffff, 0.8, [2, 8, 3]] },
  sunset: { tone: THREE.AgXToneMapping, exposure: 1.0, background: 0xf0b48a, hemi: [0xffd2a8, 0x5a4a60, 1.2], key: [0xffa560, 3.0, [-8, 2.5, 3]] },
  night: { tone: THREE.AgXToneMapping, exposure: 1.2, background: 0x0b0f1a, hemi: [0x5a6a9a, 0x101018, 0.6], key: [0xbfd0ff, 1.2, [-3, 6, -2]] },
};
function applyLook(arm: Arm, name: string): void {
  let l = LOOKS[name]; if (!l) { const like = nearest(String(name), Object.keys(LOOKS)) ?? Object.keys(LOOKS)[0]; mended(`look.preset: there is no "${String(name).slice(0, 40)}"; "${like}" is used (there are ${Object.keys(LOOKS).join(', ')})`); l = LOOKS[like]; }
  arm.renderer.toneMapping = l.tone; arm.renderer.toneMappingExposure = l.exposure;
  arm.scene.background = new THREE.Color(l.background);
  for (const o of [...arm.scene.children]) if (o.userData.armatureLook) arm.scene.remove(o);
  const add = (light: THREE.Light) => { light.userData.armatureLook = true; light.name = `look-${light.type.toLowerCase()}`; arm.scene.add(light); };
  add(new THREE.HemisphereLight(l.hemi[0], l.hemi[1], l.hemi[2]));
  const key = new THREE.DirectionalLight(l.key[0], l.key[1]); key.position.set(...l.key[2]); add(key);
  if (l.fill) { const f = new THREE.DirectionalLight(l.fill[0], l.fill[1]); f.position.set(...l.fill[2]); add(f); }
}
