// One part of a build at a time: where each part shows in the picture, and a sheet of one part large
// beside the same place in the user's reference picture.
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import type { Passes, Frame } from './passes.ts';
import { framed } from './views.ts';
import { subjectMask } from '../shared/mask.ts';

type Box = [number, number, number, number];
export interface PartQuery { name: string; at?: [number, number, number]; size?: [number, number, number] }
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(w => (w.length > 3 ? w.replace(/s$/, '') : w));
/** The objects a part is made of: the outermost ones whose name holds the part's name as whole words ("lens" is lens-ring and camera-lens). */
export function objectsOf(scene: THREE.Scene, name: string): THREE.Object3D[] {
  const want = words(name), out: THREE.Object3D[] = [];
  const holds = (n: string) => { const w = words(n); for (let i = 0; i + want.length <= w.length; i++) if (want.every((x, k) => w[i + k] === x)) return true; return false; };
  const walk = (o: THREE.Object3D) => { for (const c of o.children) if (c.visible) { if (c.name && holds(c.name) && !(c as THREE.Light).isLight && !(c as THREE.Camera).isCamera) out.push(c); else walk(c); } };
  if (want.length) walk(scene); return out;
}
/** A part that is a region of a larger skin (geo.masses): the skins it is in, and points round its box there. */
function regionOf(scene: THREE.Scene, name: string): { skins: THREE.Mesh[]; pts: THREE.Vector3[] } {
  const want = words(name).join('-'), skins: THREE.Mesh[] = [], pts: THREE.Vector3[] = [];
  scene.traverse(o => { const g = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry : null, all = g?.userData.regions as Record<string, number[]> | undefined; if (!all || !o.visible) return;
    for (const [k, b] of Object.entries(all)) if (words(k).join('-') === want && Array.isArray(b) && b.length === 6 && b.every(Number.isFinite)) {
      // The skin's own points inside the box, so what is seen is the part and not the corners of a box round it.
      const P = g!.getAttribute('position'), step = Math.max(1, Math.floor(P.count / 6000)), v = new THREE.Vector3(); skins.push(o as THREE.Mesh);
      for (let i = 0; i < P.count; i += step) { v.fromBufferAttribute(P, i); if (v.x >= b[0] && v.y >= b[1] && v.z >= b[2] && v.x <= b[3] && v.y <= b[4] && v.z <= b[5]) pts.push(v.clone().applyMatrix4(o.matrixWorld)); }
    } });
  return { skins, pts };
}
/** What a part of the plan is in the scene: its own objects, its region of a skin, or only where the plan says it is. */
function find(scene: THREE.Scene, q: PartQuery): { keep: THREE.Object3D[]; pts: THREE.Vector3[]; found: boolean } {
  const own = objectsOf(scene, q.name), r = regionOf(scene, q.name), pts = [...points(own), ...r.pts];
  return pts.length ? { keep: [...own, ...r.skins], pts, found: true } : { keep: [], pts: corners(q), found: false };
}
/** Points of an object's surface in the scene, a few hundred per mesh. */
function points(objects: THREE.Object3D[]): THREE.Vector3[] {
  const out: THREE.Vector3[] = [], m = new THREE.Matrix4();
  for (const o of objects) o.traverse(x => {
    const mesh = x as THREE.InstancedMesh, p = mesh.isMesh ? mesh.geometry.getAttribute('position') : null; if (!p || !mesh.visible) return;
    const n = mesh.isInstancedMesh ? mesh.count : 1, each = Math.max(8, Math.floor(600 / Math.min(n, 60))), step = Math.max(1, Math.floor(p.count / each)), jump = Math.max(1, Math.floor(n / 200));
    for (let i = 0; i < n; i += jump) { m.copy(mesh.matrixWorld); if (mesh.isInstancedMesh) { const k = new THREE.Matrix4(); mesh.getMatrixAt(i, k); m.multiply(k); } for (let j = 0; j < p.count; j += step) out.push(new THREE.Vector3().fromBufferAttribute(p, j).applyMatrix4(m)); }
  });
  return out.filter(v => Number.isFinite(v.x + v.y + v.z));
}
const corners = (q: PartQuery) => (q.at && q.size ? [0, 1, 2, 3, 4, 5, 6, 7].map(i => new THREE.Vector3(...q.at!).add(new THREE.Vector3((i & 1 ? 0.5 : -0.5) * q.size![0], (i & 2 ? 0.5 : -0.5) * q.size![1], (i & 4 ? 0.5 : -0.5) * q.size![2]))) : []);
/** Where points show in a camera's frame, 0 to 1 from the left and from the top, cut at its edges; null when nothing shows. */
function shows(pts: THREE.Vector3[], camera: THREE.Camera): Box | null {
  camera.updateMatrixWorld(); const b: Box = [Infinity, Infinity, -Infinity, -Infinity], near = (camera as THREE.PerspectiveCamera).near ?? 0, v = new THREE.Vector3();
  for (const p of pts) { if (-v.copy(p).applyMatrix4(camera.matrixWorldInverse).z <= near) continue; v.copy(p).project(camera); const x = (v.x + 1) / 2, y = (1 - v.y) / 2; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
  const c = b.map(n => Math.max(0, Math.min(1, n))) as Box; return c[2] - c[0] > 0.001 && c[3] - c[1] > 0.001 ? c : null;
}
const heroOf = (arm: Arm) => { const e = arm.cameras.values().next().value; if (!e) throw new Error('no camera is registered'); return e.camera as THREE.PerspectiveCamera; };
export function places(arm: Arm, parts: PartQuery[]): Record<string, Box | null> {
  arm.scene.updateMatrixWorld(true);
  return framed(arm, heroOf(arm), 512, cam => Object.fromEntries(parts.map(q => [q.name, shows(find(arm.scene, q).pts, cam)])));
}
/** A window round a box, a little larger than it and as square as the picture allows, in shares of the picture. */
function windowOf(b: Box, aspect: number): Box {
  const side = Math.min(1, Math.max((b[2] - b[0]) * aspect, b[3] - b[1], 0.06) * 1.25), w = Math.min(1, side / aspect), h = side;
  const x = Math.max(0, Math.min(1 - w, (b[0] + b[2]) / 2 - w / 2)), y = Math.max(0, Math.min(1 - h, (b[1] + b[3]) / 2 - h / 2)); return [x, y, x + w, y + h];
}
export async function partSheet(arm: Arm, passes: Passes, q: PartQuery, reference: ImageBitmap | null, box: Box | null, size = 384): Promise<{ png: string; caption: string; found: boolean }> {
  const scene = arm.scene, { keep: objects, pts, found } = find(scene, q), hero = heroOf(arm);
  const tiles: { label: string; draw(g: OffscreenCanvasRenderingContext2D, x: number, y: number): void }[] = [], put = (label: string, f: Frame, w?: Box) => tiles.push({ label, draw: (g, x, y) => { const cv = new OffscreenCanvas(f.width, f.height); cv.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(f.rgba), f.width, f.height), 0, 0); const k = Math.min(size / f.width, size / f.height); g.drawImage(cv, x + (size - f.width * k) / 2, y + (size - f.height * k) / 2, f.width * k, f.height * k); if (w) line(g, w, x + (size - f.width * k) / 2, y + (size - f.height * k) / 2, f.width * k, f.height * k); if (w) ruler(g, w, x + (size - f.width * k) / 2, y + (size - f.height * k) / 2, f.width * k, f.height * k); } });
  // The reference's outline in red over the scene, where its background is plain enough to know what is outline.
  const line = (g: OffscreenCanvasRenderingContext2D, w: Box, x: number, y: number, dw: number, dh: number) => {
    if (!reference) return; const n = Math.round(dw), m = Math.round(dh), W = Math.min(1024, Math.round(n / (w[2] - w[0]))), H = Math.round((W * reference.height) / reference.width), cv = new OffscreenCanvas(W, H), q = cv.getContext('2d')!; q.fillStyle = '#fff'; q.fillRect(0, 0, W, H); q.drawImage(reference, 0, 0, W, H);
    const px = q.getImageData(0, 0, W, H).data, mask = subjectMask(px, W, H), lum = (i: number) => 0.3 * px[4 * i] + 0.59 * px[4 * i + 1] + 0.11 * px[4 * i + 2]; g.fillStyle = mask ? 'rgba(230,30,30,0.9)' : 'rgba(230,30,30,0.55)';
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = Math.floor((w[0] + ((w[2] - w[0]) * i) / n) * W), b = Math.floor((w[1] + ((w[3] - w[1]) * j) / m) * H), at = b * W + a; if (a < 1 || b < 1 || a >= W - 1 || b >= H - 1) continue;
      // With no plain outline, its strongest lines.
      if (!mask) { if (Math.hypot(lum(at + 1) - lum(at - 1), lum(at + W) - lum(at - W)) > 42) g.fillRect(x + i, y + j, 1, 1); continue; }
      if (!mask[at]) continue; if (!mask[at - 1] || !mask[at + 1] || !mask[at - W] || !mask[at + W]) g.fillRect(x + i, y + j, 1.5, 1.5); }
  };
  // The ruler reads in shares of the whole picture, so a place seen in either crop can be written down as it is.
  const ruler = (g: OffscreenCanvasRenderingContext2D, w: Box, x: number, y: number, dw: number, dh: number) => {
    const span = w[2] - w[0], by = [0.01, 0.02, 0.05, 0.1].find(s => span / s <= 9) ?? 0.2; g.font = '10px sans-serif'; g.lineWidth = 1;
    for (const across of [true, false]) { const lo = across ? w[0] : w[1], hi = across ? w[2] : w[3], len = across ? dw : dh; for (let k = Math.ceil(lo / by); k * by < hi; k++) { const at = ((k * by - lo) / (hi - lo)) * len, t = (k * by).toFixed(2).replace(/^0/, ''); if (at < 24 || at > len - 8) continue; g.strokeStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); if (across) { g.moveTo(x + at, y); g.lineTo(x + at, y + dh); } else { g.moveTo(x, y + at); g.lineTo(x + dw, y + at); } g.stroke(); const tx = across ? x + at - 9 : x, ty = across ? y + dh - 12 : y + at - 6; g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(tx, ty, 19, 12); g.fillStyle = '#fff'; g.fillText(t, tx + 2, ty + 10); } }
  };
  if (reference && box) { const a = reference.width / reference.height, w = windowOf(box, a); tiles.push({ label: 'the reference', draw: (g, x, y) => { const sw = (w[2] - w[0]) * reference.width, sh = (w[3] - w[1]) * reference.height, k = Math.min(size / sw, size / sh); g.imageSmoothingQuality = 'high'; g.drawImage(reference, w[0] * reference.width, w[1] * reference.height, sw, sh, x + (size - sw * k) / 2, y + (size - sh * k) / 2, sw * k, sh * k); ruler(g, w, x + (size - sw * k) / 2, y + (size - sh * k) / 2, sw * k, sh * k); } }); }
  // The same camera, only the part of its frame the part is in: how the part looks where it is, lit as it is.
  framed(arm, hero, 1024, (cam, w, h) => {
    const c = cam as THREE.PerspectiveCamera, b = reference && box ? box : shows(pts, cam); if (!b || !c.isPerspectiveCamera) return;
    const win = windowOf(b, w / h), pw = Math.max(1, (win[2] - win[0]) * w), ph = Math.max(1, (win[3] - win[1]) * h), k = size / Math.max(pw, ph);
    try { c.setViewOffset(w, h, win[0] * w, win[1] * h, pw, ph); put(reference && box ? 'yours, the same place (red: the reference\'s lines)' : 'yours, from the camera', passes.beauty(scene, c, Math.round(pw * k), Math.round(ph * k)), reference && box ? win : undefined); } finally { c.clearViewOffset(); }
  });
  if (pts.length) {
    // By itself from two sides, so what other things hide is seen. A part inside a larger skin cannot be taken out of it.
    const s = new THREE.Box3().setFromPoints(pts).getBoundingSphere(new THREE.Sphere()), r = Math.max(s.radius, 0.005), start = Math.atan2(hero.position.x - s.center.x, hero.position.z - s.center.z), keep = new Set<THREE.Object3D>(), hidden: THREE.Object3D[] = [];
    if (objects.length) { for (const o of objects) { o.traverse(x => { keep.add(x); }); o.traverseAncestors(x => { keep.add(x); }); } scene.traverse(o => { if ((o as THREE.Mesh).isMesh && o.visible && !keep.has(o)) { hidden.push(o); } }); }
    const layers = hidden.map(o => o.layers.mask); hidden.forEach(o => o.layers.disableAll());
    try {
      for (const [turn, up, label, clay] of [[0.6, 20, 'by itself', false], [-0.9, 12, 'its form, from the other side', true]] as const) {
        const cam = new THREE.PerspectiveCamera(32, 1, Math.max(r / 50, 0.0005), r * 60), d = (r / Math.sin(THREE.MathUtils.degToRad(16))) * 1.02, e = THREE.MathUtils.degToRad(up), a = start + turn;
        cam.position.set(s.center.x + d * Math.cos(e) * Math.sin(a), s.center.y + d * Math.sin(e), s.center.z + d * Math.cos(e) * Math.cos(a)); cam.lookAt(s.center); cam.updateMatrixWorld();
        put(objects.length ? label : label.replace('by itself', 'closer'), clay ? passes.clayFrame(scene, cam, size) : passes.beauty(scene, cam, size));
      }
    } finally { hidden.forEach((o, i) => { o.layers.mask = layers[i]; }); }
  }
  if (!tiles.length) throw new Error(`no object is named "${q.name}-..." and the camera sees nothing where it should be`);
  const cols = Math.min(2, tiles.length), rows = Math.ceil(tiles.length / cols), canvas = new OffscreenCanvas(cols * size, rows * size), g = canvas.getContext('2d')!; g.fillStyle = '#111'; g.fillRect(0, 0, canvas.width, canvas.height);
  tiles.forEach((t, i) => { const x = (i % cols) * size, y = Math.floor(i / cols) * size; t.draw(g, x, y); g.font = '13px sans-serif'; const w = g.measureText(t.label).width + 8; g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(x, y, w, 19); g.fillStyle = '#fff'; g.fillText(t.label, x + 4, y + 14); });
  const b = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()); let out = ''; for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return { png: btoa(out), found, caption: `The part "${q.name}": ${tiles.map(t => t.label).join('; ')}.` };
}
/** What colour a part is in the picture and what colour its place in the reference is, on average, as #hex: the part's own pixels,
 * and the same pixels moved and scaled to the part's box in the reference. Null when little of it shows. */
export function hueOf(arm: Arm, passes: Passes, idOf: Map<THREE.Object3D, number>, q: PartQuery, reference: ImageBitmap, box: Box): { mine: string; theirs: string; apart: number } | null {
  const own = objectsOf(arm.scene, q.name), wanted = new Set<number>(); for (const o of own) o.traverse(x => { const id = idOf.get(x); if (id !== undefined) wanted.add(id); }); if (!wanted.size) return null;
  const { f, ids, w, h } = framed(arm, heroOf(arm), 256, (c, w, h) => ({ f: passes.beauty(arm.scene, c, w, h), ids: passes.ids(arm.scene, c, idOf, w, h), w, h })), at: number[] = []; let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0; i < w * h; i++) if (wanted.has(ids[i])) { at.push(i); const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); } if (at.length < 40) return null;
  const W = 256, H = Math.round((W * reference.height) / reference.width), cv = new OffscreenCanvas(W, H), g = cv.getContext('2d')!; g.drawImage(reference, 0, 0, W, H); const px = g.getImageData(0, 0, W, H).data, a = [0, 0, 0], b = [0, 0, 0];
  for (const i of at) { const u = box[0] + (((i % w) + 0.5 - x0) / (x1 - x0)) * (box[2] - box[0]), v = box[1] + ((((i / w) | 0) + 0.5 - y0) / (y1 - y0)) * (box[3] - box[1]), j = Math.min(H - 1, Math.floor(v * H)) * W + Math.min(W - 1, Math.floor(u * W)); for (let k = 0; k < 3; k++) { a[k] += f.rgba[4 * i + k] / at.length; b[k] += px[4 * j + k] / at.length; } }
  const hex = (c: number[]) => `#${c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('')}`; return { mine: hex(a), theirs: hex(b), apart: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) };
}
export interface Fit { position: [number, number, number]; target: [number, number, number]; fov: number; before: number; after: number; parts: number }
/** The camera from which the parts, where they now stand, would show nearest to their places in the reference picture: its
 * direction, height and distance, keeping the lens. Null with too few parts to tell, or when the camera is already right.
 * A model reads places off a picture far better than it can work out where the picture was taken from. */
type Triple = [number, number, number];
/** The objects of these parts, for a view of them. */
export const objectsOfParts = (scene: THREE.Scene, names: string[]): THREE.Object3D[] => names.flatMap(n => objectsOf(scene, n));
/** Nearer to the thing asked for, along the line the camera looks at it, where it shows small in its own picture (a car framed together with the parking lines
 * round it is a toy on a plain): the larger of its breadth and height comes to `want` of the picture. Null when it shows large enough, runs out of the picture, or is not there. */
export function frameOn(arm: Arm, names: string[], least = 0.45, want = 0.64): { position: Triple; target: Triple; before: number } | null {
  arm.scene.updateMatrixWorld(true); const hero = heroOf(arm), pts = points(objectsOfParts(arm.scene, names)); if (!hero.isPerspectiveCamera || pts.length < 8) return null;
  const size = (c: THREE.Camera) => { const b = shows(pts, c); return b ? { most: Math.max(b[2] - b[0], b[3] - b[1]), cut: b[0] <= 0.002 || b[1] <= 0.002 || b[2] >= 0.998 || b[3] >= 0.998 } : null; };
  const now = size(hero); if (!now || now.cut || now.most >= least) return null;
  const middle = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3()), out = hero.getWorldPosition(new THREE.Vector3()).sub(middle), c = new THREE.PerspectiveCamera(hero.fov, 1, hero.near, hero.far); let k = 1, seen = now.most;
  for (let i = 0; i < 8 && Math.abs(seen - want) > 0.01; i++) { k *= seen / want; c.position.copy(middle).addScaledVector(out, k); c.near = 1e-3; c.lookAt(middle); c.updateProjectionMatrix(); c.updateMatrixWorld(true); const s = size(c); if (!s) return null; seen = s.most; }
  return { position: c.position.toArray() as Triple, target: middle.toArray() as Triple, before: now.most };
}
export function fitCamera(arm: Arm, parts: (PartQuery & { box: Box })[]): Fit | null {
  arm.scene.updateMatrixWorld(true); const hero = heroOf(arm); if (!hero.isPerspectiveCamera) return null;
  const known = parts.map(q => { const f = find(arm.scene, q), step = Math.max(1, Math.floor(f.pts.length / 120)); return { box: q.box, pts: f.found ? f.pts.filter((_, i) => i % step === 0) : [] }; }).filter(k => k.pts.length > 3); if (known.length < 4) return null;
  return framed(arm, hero, 512, c0 => {
    const c = c0 as THREE.PerspectiveCamera, tan = Math.tan(THREE.MathUtils.degToRad(c.fov) / 2), aspect = c.aspect, v = new THREE.Vector3(), view = new THREE.Matrix4(), look = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), eye = new THREE.Vector3(), to = new THREE.Vector3();
    const all = known.flatMap(k => k.pts), middle = new THREE.Box3().setFromPoints(all).getCenter(new THREE.Vector3()), dir = c.getWorldDirection(new THREE.Vector3()), at = c.getWorldPosition(new THREE.Vector3());
    // The way it looks now, as an aim beside the middle of the parts and a turn, a rise and a distance about it.
    const reach = Math.max(0.01, middle.clone().sub(at).dot(dir)), aim = at.clone().addScaledVector(dir, reach), rel = at.clone().sub(aim), d0 = rel.length(), size = d0 * tan;
    const start = [Math.atan2(rel.x, rel.z), Math.asin(Math.max(-1, Math.min(1, rel.y / d0))), 0, aim.x, aim.y, aim.z];
    const set = (p: number[]) => { const d = d0 * Math.exp(p[2]), e = Math.max(-1.4, Math.min(1.4, p[1])); to.set(p[3], p[4], p[5]); eye.set(to.x + d * Math.cos(e) * Math.sin(p[0]), to.y + d * Math.sin(e), to.z + d * Math.cos(e) * Math.cos(p[0])); look.lookAt(eye, to, up).setPosition(eye); view.copy(look).invert(); };
    const cost = (p: number[]) => {
      set(p); let sum = 0;
      for (const k of known) {
        let a = Infinity, b = Infinity, x1 = -Infinity, y1 = -Infinity, behind = 0; for (const q of k.pts) { v.copy(q).applyMatrix4(view); if (v.z > -1e-4) { behind++; continue; } const x = 0.5 + v.x / (-v.z * tan * aspect) / 2, y = 0.5 - v.y / (-v.z * tan) / 2; a = Math.min(a, x); b = Math.min(b, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
        // A box read off a picture stops at its edge, so what runs past the edge is cut there too.
        const w = k.box, cut = (n: number) => Math.max(-0.02, Math.min(1.02, n)), e = behind > k.pts.length / 2 ? 1 : (Math.abs(cut(a) - w[0]) + Math.abs(cut(b) - w[1]) + Math.abs(cut(x1) - w[2]) + Math.abs(cut(y1) - w[3])) / 4;
        sum += Math.min(e, 0.35);   // one part that is in the wrong place does not drag the camera after it
      }
      return sum / known.length;
    };
    const before = cost(start); if (before < 0.03) return null;
    let best = start, bestCost = before;
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2]) for (const rise of [0, 0.3]) {
      let p = [start[0] + turn, start[1] + rise, 0, start[3], start[4], start[5]], cp = cost(p); const step = [0.25, 0.15, 0.25, size * 0.3, size * 0.3, size * 0.3];
      for (let n = 0; n < 60 && step[0] > 0.003; n++) { let moved = false; for (let i = 0; i < 6; i++) for (const s of [1, -1]) { const q = [...p]; q[i] += s * step[i]; const cq = cost(q); if (cq < cp - 1e-6) { p = q; cp = cq; moved = true; break; } } if (!moved) for (let i = 0; i < 6; i++) step[i] /= 2; }
      // Turning the camera round is believed only when it is clearly better: rough parts can fit two ways.
      if (cp < bestCost - (turn ? 0.008 : 0)) { best = p; bestCost = cp; }
    }
    if (bestCost > before * 0.75) return null;
    set(best); const r = (n: number) => +n.toPrecision(4), square = THREE.MathUtils.radToDeg(2 * Math.atan(tan * Math.min(1, aspect)));
    return { position: eye.toArray().map(r) as Fit['position'], target: to.toArray().map(r) as Fit['target'], fov: r(square), before, after: bestCost, parts: known.length };
  });
}
/** The reference's outline over the scene, inside each part's place: the share of the reference's shape there that the
 * scene does not cover and the share that sticks out of it, with the side each is on. Null without a plain background. */
export interface Outline { missing: number; extra: number; missingSide: string; extraSide: string }
export function outlines(arm: Arm, passes: Passes, idOf: Map<THREE.Object3D, number>, isGround: (o: THREE.Object3D) => boolean, reference: ImageBitmap, parts: { name: string; box: Box }[]): Record<string, Outline> | null {
  const w = 256, h = Math.round((w * reference.height) / reference.width), cv = new OffscreenCanvas(w, h), g = cv.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(reference, 0, 0, w, h);
  const want = subjectMask(g.getImageData(0, 0, w, h).data, w, h); if (!want) return null;
  const skip = new Set([...idOf].filter(([o]) => isGround(o)).map(([, id]) => id)), ids = framed(arm, heroOf(arm), w, (c, cw, ch) => (ch === h ? passes.ids(arm.scene, c, idOf, cw, ch) : null)); if (!ids) return null;
  const out: Record<string, Outline> = {}, side = (dx: number, dy: number) => { const m = Math.max(Math.abs(dx), Math.abs(dy)); return m < 0.08 ? 'all round' : [Math.abs(dy) > m * 0.5 ? (dy < 0 ? 'top' : 'bottom') : '', Math.abs(dx) > m * 0.5 ? (dx < 0 ? 'left' : 'right') : ''].filter(Boolean).join(' '); };
  for (const p of parts) {
    const [x0, y0, x1, y1] = [p.box[0] * w, p.box[1] * h, p.box[2] * w, p.box[3] * h].map(Math.round); let area = 0; const miss = [0, 0, 0], more = [0, 0, 0];
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) { const i = y * w + x, r = want[i], m = ids[i] && !skip.has(ids[i]) ? 1 : 0, u = (x - x0) / Math.max(1, x1 - x0) - 0.5, v = (y - y0) / Math.max(1, y1 - y0) - 0.5; area += r; if (r && !m) { miss[0]++; miss[1] += u; miss[2] += v; } else if (m && !r) { more[0]++; more[1] += u; more[2] += v; } }
    if (area < 20) continue;
    out[p.name] = { missing: miss[0] / area, extra: more[0] / area, missingSide: side(miss[1] / Math.max(1, miss[0]), miss[2] / Math.max(1, miss[0])), extraSide: side(more[1] / Math.max(1, more[0]), more[2] / Math.max(1, more[0])) };
  }
  return out;
}
/** How much of each part shows in the first camera's picture beside what would show with nothing else there, and what covers it most. */
export interface Shown { seen: number; by: string | null }
export function shown(arm: Arm, passes: Passes, idOf: Map<THREE.Object3D, number>, byId: Map<number, { mesh: THREE.Object3D; instance: number }>, parts: PartQuery[]): Record<string, Shown> {
  const out: Record<string, Shown> = {}, scene = arm.scene; scene.updateMatrixWorld(true);
  return framed(arm, heroOf(arm), 256, (cam, w, h) => {
    const all = passes.ids(scene, cam, idOf, w, h).slice();
    for (const q of parts) {
      // A region of a skin cannot be drawn without the rest of it.
      const own = objectsOf(scene, q.name); if (!own.length || regionOf(scene, q.name).skins.length) continue;
      const keep = new Set<THREE.Object3D>(), hidden: [THREE.Object3D, number][] = []; for (const o of own) o.traverse(x => { keep.add(x); });
      for (const m of idOf.keys()) if (!keep.has(m)) { hidden.push([m, m.layers.mask]); m.layers.disableAll(); }
      let alone: Uint32Array; try { alone = passes.ids(scene, cam, idOf, w, h); } finally { for (const [m, k] of hidden) m.layers.mask = k; }
      let n = 0, seen = 0; const by = new Map<string, number>();
      for (let i = 0; i < alone.length; i++) if (alone[i]) { n++; const hit = byId.get(all[i])?.mesh; if (hit && keep.has(hit)) seen++; else if (hit) by.set(hit.name, (by.get(hit.name) ?? 0) + 1); }
      if (n >= 30) out[q.name] = { seen: seen / n, by: [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null };
    }
    return out;
  });
}
