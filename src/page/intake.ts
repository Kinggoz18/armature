// A model somebody brought in, read once in a page of its own and written anew as one plain file: meshes, pictures, bones and clips, and nothing else that was in it.
// What a file calls its parts is somebody else's text, so names come out as short plain words, and whatever else it says of itself is dropped.
import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { plainName, type AssetInfo } from '../shared/asset.ts';

const MOST = { triangles: 1_500_000, bones: 400, parts: 600 };
export type Read = Pick<AssetInfo, 'size' | 'triangles' | 'parts' | 'bones' | 'clips' | 'notes'> & { glb: string; views: string[] };

async function load(url: string, kind: string): Promise<{ scene: THREE.Object3D; clips: THREE.AnimationClip[] }> {
  if (kind === 'glb' || kind === 'gltf') {
    const [{ GLTFLoader }, { DRACOLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/loaders/DRACOLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
    const draco = new DRACOLoader().setDecoderPath('/vendor/three/examples/jsm/libs/draco/gltf/'); try { const g = await new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder).loadAsync(url); return { scene: g.scene, clips: g.animations }; } finally { draco.dispose(); }
  }
  if (kind === 'fbx' || kind === 'obj') {
    // Their pictures are still on the way when the shape is there: all of them are waited for, those that are missing too.
    const m = new THREE.LoadingManager(); let busy = 0, idle: (() => void) | null = null; const start = m.itemStart.bind(m), end = m.itemEnd.bind(m); m.itemStart = u => { busy++; start(u); }; m.itemEnd = u => { busy--; end(u); if (!busy) idle?.(); }; const quiet = (): Promise<void> => (busy ? Promise.race([new Promise<void>(r => { idle = r; }), new Promise<void>(r => setTimeout(r, 15_000))]) : Promise.resolve());
    if (kind === 'fbx') { const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js'), g = await new FBXLoader(m).loadAsync(url); await quiet(); return { scene: g, clips: g.animations ?? [] }; }
    const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js'), l = new OBJLoader(m), mtl = url.replace(/\.obj$/, '.mtl'); if ((await fetch(mtl)).ok) { const { MTLLoader } = await import('three/addons/loaders/MTLLoader.js'), c = await new MTLLoader(m).loadAsync(mtl); c.preload(); l.setMaterials(c); } const scene = await l.loadAsync(url); await quiet(); return { scene, clips: [] };
  }
  const { STLLoader } = await import('three/addons/loaders/STLLoader.js'), { PLYLoader } = await import('three/addons/loaders/PLYLoader.js'), g = await (kind === 'stl' ? new STLLoader() : new PLYLoader()).loadAsync(url);
  return { scene: new THREE.Group().add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xb9b4ab, roughness: 0.7, vertexColors: !!g.getAttribute('color') }))), clips: [] };
}
/** Whether every triangle has one normal of its own: a file that kept no normals, or an STL, which can only keep these. What is round in it is shaded round then, and edges stay edges. */
function facets(g: THREE.BufferGeometry): boolean {
  const N = g.getAttribute('normal'); if (g.index || !N || N.count < 30 || N.count > 1_500_000) return false; let same = 0, all = 0; const step = 3 * Math.max(1, Math.floor(N.count / 3 / 2000));
  for (let i = 0; i + 2 < N.count; i += step) { all++; if (Math.abs(N.getX(i) - N.getX(i + 1)) + Math.abs(N.getY(i) - N.getY(i + 1)) + Math.abs(N.getZ(i) - N.getZ(i + 2)) + Math.abs(N.getX(i) - N.getX(i + 2)) < 1e-4) same++; } return same > 0.98 * all;
}
/** Any material as one the file format can hold. */
function standard(m: THREE.Material): THREE.Material {
  // A picture that did not come with the file, or cannot be read, is left out: its colour stands.
  for (const [k, v] of Object.entries(m)) if ((v as THREE.Texture | null)?.isTexture) { const i = (v as THREE.Texture).image as { width?: number; height?: number; data?: unknown } | null; if (!i || !(Number(i.width) > 0) || !(Number(i.height) > 0) || (v as THREE.CompressedTexture).isCompressedTexture) { (m as unknown as Record<string, unknown>)[k] = null; lost.add(k); } else (v as THREE.Texture).name = ''; }
  const a = m as THREE.MeshPhongMaterial & THREE.MeshStandardMaterial; if (a.isMeshStandardMaterial || (a as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial) { m.name = ''; m.userData = {}; return m; }
  return new THREE.MeshStandardMaterial({ color: a.color ?? 0xffffff, map: a.map ?? null, normalMap: a.normalMap ?? null, emissive: a.emissive ?? 0x000000, emissiveMap: a.emissiveMap ?? null, roughness: a.shininess === undefined ? 0.75 : Math.min(0.95, Math.max(0.15, 1 - Math.sqrt(Math.max(0, a.shininess)) / 14)), metalness: 0, vertexColors: m.vertexColors, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side });
}
const lost = new Set<string>();
const box64 = (b: ArrayBuffer): Promise<string> => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(new Blob([b])); });

export async function takeAsset(url: string, kind: string): Promise<Read> {
  const { scene, clips } = await load(url, kind), notes: string[] = [], root = new THREE.Group(); root.add(scene); root.updateMatrixWorld(true);
  const drop: THREE.Object3D[] = []; root.traverse(o => { if ((o as THREE.Light).isLight || (o as THREE.Camera).isCamera || (o as THREE.Line).isLine || (o as THREE.Points).isPoints) drop.push(o); }); for (const o of drop) o.removeFromParent(); if (drop.length) notes.push(`${drop.length} lights, cameras, lines or points in it were left out`);
  const meshes: THREE.Mesh[] = [], bones: THREE.Object3D[] = [], used = new Set<string>(), renamed = new Map<string, string>(), name = (raw: string, or: string): string => { const a = plainName(raw, or); let k = a, i = 2; while (used.has(k)) k = `${a}-${i++}`; used.add(k); return k; };
  // A joint without a name is called by its number in the tracks that move it.
  const nameless = new Set<THREE.Object3D>(); root.traverse(o => { if (!o.name) { o.name = o.uuid; nameless.add(o); } });
  const moving = new Set(clips.flatMap(c => c.tracks.map(t => THREE.PropertyBinding.parseTrackName(t.name).nodeName)));
  root.traverse(o => {
    const was = o.name, said = nameless.has(o) ? '' : was, m = o as THREE.Mesh, goes = (o as THREE.Bone).isBone || moving.has(was); if (o === root) { o.name = ''; return; } if (m.isMesh) meshes.push(m); if (goes) bones.push(o);
    o.name = name(m.isMesh && /^(mesh|object|node|geometry|polysurface|group)?[_.\-\s]*\d*$/i.test(said) ? '' : said, m.isMesh ? 'part' : goes ? 'bone' : 'node'); if (was) renamed.set(was, o.name); o.userData = {};
  });
  if (!meshes.length) throw new Error('there is no mesh in it'); if (meshes.length > MOST.parts) throw new Error(`it has ${meshes.length} parts; ${MOST.parts} is the most`); if (bones.length > MOST.bones) throw new Error(`it has ${bones.length} bones; ${MOST.bones} is the most`);
  let triangles = 0; const parts: Read['parts'] = [], all = new THREE.Box3(), r3 = (v: THREE.Vector3): number[] => v.toArray().map(x => +x.toPrecision(5));
  for (const m of meshes) {
    let g = m.geometry; g.name = ''; g.userData = {}; if (!g.getAttribute('position')?.count) { m.removeFromParent(); continue; } if (!g.getAttribute('normal')) g.computeVertexNormals(); if ((kind === 'obj' || kind === 'stl') && facets(g)) { const was = g.groups; g = m.geometry = mergeVertices(toCreasedNormals(g, 0.7), 1e-6); g.groups = was; }
    const P = g.getAttribute('position'); for (let i = 0; i < P.count; i++) if (!Number.isFinite(P.getX(i) + P.getY(i) + P.getZ(i))) throw new Error('some of its points are no numbers'); { const n = g.index ? g.index.count : P.count; g.groups = g.groups.filter(q => q.count > 0 && q.start < n); if (Array.isArray(m.material) && (!g.groups.length || m.material.length < 2)) { g.clearGroups(); m.material = m.material[0] ?? new THREE.MeshStandardMaterial(); } if (!Array.isArray(m.material)) g.clearGroups(); } m.material = Array.isArray(m.material) ? m.material.map(standard) : standard(m.material);
    const b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) b.expandByPoint(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld)); all.union(b); const t = (g.index ? g.index.count : P.count) / 3; triangles += t;
    const mat = [m.material].flat()[0] as THREE.MeshStandardMaterial; parts.push({ name: m.name, size: r3(b.getSize(new THREE.Vector3())), centre: r3(b.getCenter(new THREE.Vector3())), triangles: t, color: mat.color ? `#${mat.color.getHexString()}` : null, textured: !!mat.map });
  }
  if (lost.size) notes.push(`pictures for its ${[...lost].join(', ')} were not with it or could not be read, and are left out`); if (meshes.some(m => m.geometry.morphAttributes.position)) notes.push('shapes it can be blended into (morph targets) are not used');
  if (triangles > MOST.triangles) throw new Error(`it has ${Math.round(triangles)} triangles; ${MOST.triangles} is the most. Simplify it first`);
  const inFile = new Set(bones.map(b => b.name)), called = new Set<string>(), moves = clips.map((c, i) => { const k0 = plainName(c.name, `clip-${i + 1}`); let k = k0, j = 2; while (called.has(k)) k = `${k0}-${j++}`; called.add(k); const tracks = c.tracks.flatMap(t => { const p = THREE.PropertyBinding.parseTrackName(t.name), to = renamed.get(p.nodeName); if (!to || !['position', 'quaternion', 'scale'].includes(p.propertyName)) return []; const q = t.clone(); q.name = `${to}.${p.propertyName}`; return [q]; }); return new THREE.AnimationClip(k, c.duration, tracks); }).filter(c => c.tracks.length && c.duration > 0); { const n = clips.reduce((k, c) => k + c.tracks.length, 0) - moves.reduce((k, c) => k + c.tracks.length, 0); if (n > 0) notes.push(`${n} of the tracks its clips move by were left out: they move no joint that is in it${moves.length < clips.length ? `, and ${clips.length - moves.length} of its ${clips.length} clips with them` : ''}`); }
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js'), glb = await new GLTFExporter().parseAsync(root, { binary: true, animations: moves, onlyVisible: false, maxTextureSize: 2048 }) as ArrayBuffer;
  return { size: r3(all.getSize(new THREE.Vector3())), triangles: Math.round(triangles), parts, clips: moves.map(c => ({ name: c.name, seconds: +c.duration.toFixed(3) })), notes, glb: await box64(glb), views: seen(root, all),
    bones: bones.map(b => { let p = b.parent; while (p && !inFile.has(p.name)) p = p.parent; return { name: b.name, parent: p?.name ?? null, at: r3(b.getWorldPosition(new THREE.Vector3())) }; }) };
}
/** It from before, from its left and from half above, over a grid with its numbers, so that whoever looks can say where a joint lies. */
function seen(root: THREE.Object3D, box: THREE.Box3): string[] {
  const S = 640, canvas = document.createElement('canvas'), gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); gl.setSize(S, S, false); gl.setClearColor(0xe9e8e4); const scene = new THREE.Scene(); scene.add(root, new THREE.HemisphereLight(0xffffff, 0x8a8a92, 2.2)); const sun = new THREE.DirectionalLight(0xffffff, 2.2); scene.add(sun);
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), half = 0.58 * Math.max(s.x, s.y, s.z, 1e-6), far = 4 * half, step = 10 ** Math.floor(Math.log10(half)) * (half / 10 ** Math.floor(Math.log10(half)) > 4 ? 1 : half / 10 ** Math.floor(Math.log10(half)) > 1.8 ? 0.5 : 0.2), out: string[] = [];
  for (const [label, way, across] of [['from the front: x, y', [0, 0, 1], 'x'], ['from its left: z, y', [1, 0, 0], 'z'], ['', [0.7, 0.45, 1], null]] as const) {
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.01 * half, 3 * far); cam.position.copy(c).addScaledVector(new THREE.Vector3(...way).normalize(), far); cam.lookAt(c); sun.position.copy(cam.position).add(new THREE.Vector3(-half, 2 * half, half)); gl.render(scene, cam);
    const d = document.createElement('canvas'); d.width = d.height = S; const x = d.getContext('2d')!; x.drawImage(canvas, 0, 0);
    if (across) { const mid = across === 'x' ? c.x : c.z, sign = across === 'x' ? 1 : -1, px = (u: number): number => S / 2 + (sign * (u - mid) * S) / (2 * half), py = (v: number): number => S / 2 - ((v - c.y) * S) / (2 * half); x.font = '11px sans-serif'; x.lineWidth = 1; for (let u = Math.ceil((mid - half) / step) * step; u <= mid + half; u += step) { x.strokeStyle = Math.abs(u) < 1e-9 ? '#c0392b' : 'rgba(20,40,80,.28)'; x.beginPath(); x.moveTo(px(u), 0); x.lineTo(px(u), S); x.stroke(); x.fillStyle = '#123'; x.fillText(String(Math.abs(u) < 1e-9 ? 0 : +u.toPrecision(3)), px(u) + 2, S - 4); } for (let v = Math.ceil((c.y - half) / step) * step; v <= c.y + half; v += step) { x.strokeStyle = Math.abs(v) < 1e-9 ? '#c0392b' : 'rgba(20,40,80,.28)'; x.beginPath(); x.moveTo(0, py(v)); x.lineTo(S, py(v)); x.stroke(); x.fillStyle = '#123'; x.fillText(String(Math.abs(v) < 1e-9 ? 0 : +v.toPrecision(3)), 3, py(v) - 2); } x.fillText(label, 40, 14); }
    out.push(d.toDataURL('image/png').split(',')[1]);
  }
  gl.dispose(); return out;
}
