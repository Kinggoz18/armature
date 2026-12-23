// Anything alive as a carver, a founder or a toymaker makes it: the shape it was described with, all of one stuff. "bronze", "white marble", "oak"
// take its colours away; "painted wood", "porcelain", "plush" keep them under the gloss of that stuff. So a statue, a weathercock, a toy, a chess
// piece and the animals of a roundabout come from the same words as the living thing.
import * as THREE from 'three';
import { read, stuffs, type StuffSpec } from './things/stuff.ts';

/** Words after which what was painted on it stays: its eyes, its markings, the colours of its clothes. */
const PAINTED = /\b(paint(ed)?|toy|porcelain|china|glazed?|plush|felt|knit\w*|wool(len)?|cloth|fabric|stuffed|plastic|vinyl|resin|enamel(led)?|lacquer(ed)?|colou?r(ed|s)|polychrome)\b/i, SOFTLY = /\b(plush|felt|knit\w*|wool(len)?|cloth|fabric|stuffed|teddy)\b/i;
/** What says that it is no figure at all. */
const ALIVE = /^(flesh|skin|real|alive|living|life|fur|hair|feathers?|scales)\b/i;
export const isFigure = (made: unknown): made is StuffSpec => (typeof made === 'string' && !!made.trim() && !ALIVE.test(made.trim())) || (!!made && typeof made === 'object' && !(made as THREE.Material).isMaterial && typeof (made as { material?: unknown }).material === 'string');
/** How sharp a surface is at each vertex, -1 in a hollow to 1 on an edge: where hands and weather have been, and where dirt stays. */
function edges(g: THREE.BufferGeometry, size: number): Float32Array {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), ix = g.index, bend = new Float32Array(p.count), sum = new Float32Array(p.count), count = ix ? ix.count : p.count, at = (i: number) => (ix ? ix.getX(i) : i), ref = size * 0.0065 + 0.0002;
  for (let i = 0; i + 2 < count; i += 3) for (let k = 0; k < 3; k++) { const a = at(i + k), b = at(i + ((k + 1) % 3)), dx = p.getX(b) - p.getX(a), dy = p.getY(b) - p.getY(a), dz = p.getZ(b) - p.getZ(a), l = dx * dx + dy * dy + dz * dz; if (l < 1e-14) continue; bend[a] -= (2 * (n.getX(a) * dx + n.getY(a) * dy + n.getZ(a) * dz)) / l; bend[b] += (2 * (n.getX(b) * dx + n.getY(b) * dy + n.getZ(b) * dz)) / l; sum[a]++; sum[b]++; }
  return bend.map((v, i) => Math.tanh((v / Math.max(1, sum[i])) * ref));
}
/** Every piece of a living thing given one stuff; `keep`: what it was painted with shows through it. */
export function figured(where: string, group: THREE.Object3D, made: StuffSpec, seed: number): { name: string; painted: boolean } {
  const words = typeof made === 'string' ? made : `${(made as { material?: string }).material ?? ''} ${(made as { finish?: string }).finish ?? ''}`, painted = PAINTED.test(words), soft = SOFTLY.test(words), box = new THREE.Box3().setFromObject(group), s = box.getSize(new THREE.Vector3()), size = Math.max(s.x, s.y, s.z), long = s.y >= Math.max(s.x, s.z) * 0.95 ? 1 : s.x > s.z ? 0 : 2;
  // Painted wood is seen as its paint; what is soft is seen as cloth with a nap.
  const of: StuffSpec = soft ? 'white felt' : painted && !/porcelain|china|glaz|plastic|vinyl|enamel|lacquer/i.test(words) ? { material: 'paint', color: '#ffffff', wear: read(where, made, 'paint').wear ?? 0.3 } : painted ? { ...(typeof made === 'string' ? { material: made } : made), color: '#ffffff' } : made;
  const st = stuffs(`${where} made`, of, 'bronze', seed, undefined, undefined, 1), white = new THREE.Color(1, 1, 1), tint = painted ? white : st.color, order = long === 0 ? [0, 1, 2] : long === 1 ? [1, 0, 2] : [2, 1, 0], done = new Set<THREE.BufferGeometry>();
  group.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh || Array.isArray(m.material)) return; const was = m.material as THREE.MeshPhysicalMaterial, g = m.geometry, p = g.getAttribute('position'), n = p.count;
    // An eye, a face with its brows and lips, a printed cloth: their picture stays, under the gloss of the paint.
    if (painted && was.map && !(was.alphaTest > 0)) { const k = was.clone(); k.onBeforeCompile = was.onBeforeCompile; k.customProgramCacheKey = was.customProgramCacheKey; k.roughness = soft ? 0.95 : 0.36; if ('clearcoat' in k) { k.clearcoat = soft ? 0 : 0.5; k.clearcoatRoughness = 0.2; } if ('sheen' in k) k.sheen = soft ? 0.5 : 0; k.normalMap = null; k.bumpMap = null; k.roughnessMap = null; m.material = k; return; }
    if (!done.has(g)) {
      done.add(g); if (!g.getAttribute('normal')) g.computeVertexNormals(); const e = edges(g, size), skin = new Float32Array(4 * n), at = [p.getX.bind(p), p.getY.bind(p), p.getZ.bind(p)]; for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) skin[4 * i + k] = at[order[k]](i) + 0.31 * (k + 1); skin[4 * i + 3] = e[i]; } g.setAttribute('skin', new THREE.BufferAttribute(skin, 4)); if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(2 * n), 2));
      if (!painted || !g.getAttribute('color')) { const c = painted ? new THREE.Color().copy(was.color ?? white) : tint, a = new Float32Array(3 * n); for (let i = 0; i < n; i++) { a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
      else if (g.getAttribute('color').itemSize === 4) { const q = g.getAttribute('color'), a = new Float32Array(3 * n); for (let i = 0; i < n; i++) { a[3 * i] = q.getX(i); a[3 * i + 1] = q.getY(i); a[3 * i + 2] = q.getZ(i); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    }
    m.material = was.side === THREE.DoubleSide && !st.glass ? twoSided(st.material) : st.material; m.castShadow = true; delete m.userData.armatureFlat;
  });
  group.userData.armatureFigure = st.name; return { name: st.name, painted };
}
const both = new WeakMap<THREE.Material, THREE.Material>();
/** The same stuff for what is thin and seen from both sides: a wing, a hem. */
function twoSided(m: THREE.Material): THREE.Material { let t = both.get(m); if (!t) { t = m.clone(); t.onBeforeCompile = m.onBeforeCompile; t.customProgramCacheKey = m.customProgramCacheKey; t.side = THREE.DoubleSide; both.set(m, t); } return t; }
