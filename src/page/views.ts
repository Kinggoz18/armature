// Engineered views for arm_look: composed sheets with a
// caption. `marks` shows each view twice, unmarked and with numbered marks; the same object
// carries the same number in every view.
import { objectsOfParts } from './parts.ts';
import * as THREE from 'three';
import { lensAt } from './picture.ts';
import type { Arm } from './arm.ts';
import type { Passes, Frame } from './passes.ts';
import { sampleCameras } from './gates.ts';
import { copyOf, isBackdropMesh, stepOf } from './sense.ts';
import { subjectOf } from './shot.ts';

export type Sheet = 'overview' | 'form' | 'marks' | 'ortho' | 'wire' | 'blind' | 'report';
export interface SheetResult { png: string; width: number; height: number; caption: string; marks?: { n: number; id: string }[] }

/** Bounds of the subject: every mesh except backdrops and ground-like ones (lowest, spanning half
 * the footprint). */
function subjectBox(scene: THREE.Scene): THREE.Box3 {
  const boxes: THREE.Box3[] = [];
  scene.traverse(o => { if ((o as THREE.Mesh).isMesh && o.visible && !isBackdropMesh(o)) { const b = new THREE.Box3().setFromObject(o); if (!b.isEmpty() && [b.min.x, b.max.x, b.min.y, b.max.y, b.min.z, b.max.z].every(Number.isFinite)) boxes.push(b); } });
  if (!boxes.length) return new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1));
  const all = boxes.reduce((a, b) => a.clone().union(b)), lowest = all.min.y, foot = (all.max.x - all.min.x) * (all.max.z - all.min.z) || 1;
  const subject = boxes.filter(b => !(b.min.y <= lowest + 0.002 && ((b.max.x - b.min.x) * (b.max.z - b.min.z)) / foot >= 0.5));
  return subject.length ? subject.reduce((a, b) => a.clone().union(b)) : all;
}

/** Draw from a camera at the shape of the user's reference picture (square without one), as the comparison with it is drawn:
 * what a model is shown is then what it is judged on, edges included. */
export function framed<T>(arm: Arm, camera: THREE.Camera, size: number, draw: (c: THREE.Camera, w: number, h: number) => T): T {
  const c = camera as THREE.PerspectiveCamera, r = arm.reference; if (!r || !c.isPerspectiveCamera) return draw(camera, size, size);
  const aspect = Math.max(0.35, Math.min(2.8, r.width / r.height)), w = size, h = Math.round(w / aspect), was = { aspect: c.aspect, fov: c.fov };
  try { c.aspect = aspect; c.fov = lensAt(c, was.fov, aspect); c.updateProjectionMatrix(); return draw(c, w, h); } finally { c.aspect = was.aspect; c.fov = was.fov; c.updateProjectionMatrix(); }
}
export function orbitAround(scene: THREE.Scene, base: THREE.Camera, count: number, elevationDeg = 25, about?: THREE.Object3D[]): THREE.PerspectiveCamera[] {
  const own = new THREE.Box3(); for (const o of about ?? []) own.expandByObject(o);
  const box = own.isEmpty() ? subjectBox(scene) : own, c = box.getCenter(new THREE.Vector3());
  const r = Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 0.1);
  const fov = (base as THREE.PerspectiveCamera).isPerspectiveCamera ? (base as THREE.PerspectiveCamera).fov : 40;
  const d = r / Math.sin(THREE.MathUtils.degToRad(fov / 2)) * 1.05;
  const start = Math.atan2(base.position.x - c.x, base.position.z - c.z);
  return Array.from({ length: count }, (_, i) => {
    const cam = new THREE.PerspectiveCamera(fov, 1, Math.max(d / 200, 0.01), d * 4);
    const a = start + ((i + 1) * 2 * Math.PI) / (count + 1), e = THREE.MathUtils.degToRad(elevationDeg);
    cam.position.set(c.x + d * Math.cos(e) * Math.sin(a), c.y + d * Math.sin(e), c.z + d * Math.cos(e) * Math.cos(a));
    cam.lookAt(c); cam.updateMatrixWorld(); return cam;
  });
}
function orthoViews(scene: THREE.Scene): { cam: THREE.OrthographicCamera; label: string; span: number }[] {
  const box = subjectBox(scene), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const r = Math.max(s.x, s.y, s.z) * 0.6 + 0.01, far = r * 10;
  const mk = (dir: THREE.Vector3, up: THREE.Vector3, label: string) => {
    const cam = new THREE.OrthographicCamera(-r, r, r, -r, 0.01, far);
    cam.position.copy(c).addScaledVector(dir, r * 4); cam.up.copy(up); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    return { cam, label, span: 2 * r };
  };
  return [mk(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), 'top (looking -Y, screen-up is -Z)'), mk(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), 'front (looking -Z)'), mk(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), 'side (looking -X)')];
}

async function compose(tiles: Frame[], cols: number, labels: string[], overlay?: (g: OffscreenCanvasRenderingContext2D, i: number, x: number, y: number, size: number) => void): Promise<{ png: string; width: number; height: number }> {
  const size = tiles[0].width, rows = Math.ceil(tiles.length / cols);
  const canvas = new OffscreenCanvas(cols * size, rows * size), g = canvas.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height);
  tiles.forEach((t, i) => {
    const x = (i % cols) * size, y = Math.floor(i / cols) * size;
    g.putImageData(new ImageData(new Uint8ClampedArray(t.rgba), size, size), x, y);
    overlay?.(g, i, x, y, size);
    if (labels[i]) {
      g.font = `${Math.max(11, size / 28)}px sans-serif`; g.fillStyle = 'rgba(0,0,0,0.6)';
      const w = g.measureText(labels[i]).width + 8; g.fillRect(x, y + size - 20, w, 20); g.fillStyle = '#fff'; g.fillText(labels[i], x + 4, y + size - 6);
    }
    g.strokeStyle = '#444'; g.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  });
  const b = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
  let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return { png: 'data:image/png;base64,' + btoa(s), width: canvas.width, height: canvas.height };
}

export async function sheet(kind: Sheet, arm: Arm, passes: Passes, idOf: Map<THREE.Object3D, number>, byId: Map<number, { mesh: THREE.Object3D; instance: number }>, size = 384): Promise<SheetResult> {
  const entries = [...arm.cameras.values()];
  const hero = entries[0];
  const aim = (() => { const own = objectsOfParts(arm.scene, arm.subject); if (own.length) return own; const q = arm.usedKit()?.shots.find(x => x.name === hero.name && x.subject); return q ? subjectOf(arm, q) : undefined; })();
  if (kind === 'overview' || kind === 'blind') {
    const cams = [hero.camera, ...orbitAround(arm.scene, hero.camera, 3, 25, kind === 'overview' ? aim : undefined)];
    const tiles = cams.map(c => passes.beauty(arm.scene, c, size));
    // The blind sheet is what a voter sees (docs/evaluation.md): the same four views with no label, since a camera's name can give away how the scene was made.
    if (kind === 'blind') return { ...(await compose(tiles, 2, ['', '', '', ''])), caption: 'The first camera, then three views orbiting the subject.' };
    const out = await compose(tiles, 2, [`"${hero.name}"`, 'orbit 1', 'orbit 2', 'orbit 3']);
    return { ...out, caption: `Overview: the "${hero.name}" camera, then three views orbiting the subject (the floor is left out of the framing) at 25 degrees elevation. Beauty renders with the scene's own lights and materials.` };
  }
  if (kind === 'report') {
    // The picture itself, large enough to judge, over the form from three other sides: flat backs, floating parts and
    // wrong proportions show there and not from the front.
    const third = Math.round(size / 3), main = framed(arm, hero.camera, size, (c, w, h) => passes.beauty(arm.scene, c, w, h)), tall = main.height, sides = orbitAround(arm.scene, hero.camera, 3, 15, aim).map(c => passes.clayFrame(arm.scene, c, third));
    const canvas = new OffscreenCanvas(size, tall + third), g = canvas.getContext('2d')!; g.putImageData(new ImageData(new Uint8ClampedArray(main.rgba), size, tall), 0, 0);
    sides.forEach((t, i) => { g.putImageData(new ImageData(new Uint8ClampedArray(t.rgba), third, third), i * third, tall); g.strokeStyle = '#444'; g.strokeRect(i * third + 0.5, tall + 0.5, third - 1, third - 1); });
    const b = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return { png: 'data:image/png;base64,' + btoa(s), width: canvas.width, height: canvas.height, caption: `The "${hero.name}" camera, and under it the form in clay from three other sides.` };
  }
  if (kind === 'form') {
    const cams = [hero.camera, ...orbitAround(arm.scene, hero.camera, 5, 20, aim)];
    const tiles = cams.map(c => passes.clayFrame(arm.scene, c, size));
    const out = await compose(tiles, 3, [`"${hero.name}" (clay)`, 'orbit 1', 'orbit 2', 'orbit 3', 'orbit 4', 'orbit 5']);
    return { ...out, caption: 'Form: every surface in one neutral clay material from six views, to judge shape and proportion without colour or texture.' };
  }
  if (kind === 'wire') {
    const cams = [hero.camera, ...orbitAround(arm.scene, hero.camera, 3)];
    const out = await compose(cams.map(c => passes.wireFrame(arm.scene, c, size)), 2, [`"${hero.name}" (wireframe)`, 'orbit 1', 'orbit 2', 'orbit 3']);
    return { ...out, caption: 'Wireframe: every triangle edge drawn over clay from four views, to judge topology: where the triangles are spent, whether curves have enough segments, and whether flat areas waste them.' };
  }
  if (kind === 'ortho') {
    const views = orthoViews(arm.scene);
    // Outline every object from the ID pass: in clay, faces with the same normal (a desk top and
    // the floor seen from above) shade identically and would otherwise merge.
    const tiles = views.map(v => {
      const f = passes.clayFrame(arm.scene, v.cam, size), ids = passes.ids(arm.scene, v.cam, idOf, size);
      for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) { const i = y * size + x; if (ids[i] !== ids[i + 1] || ids[i] !== ids[i + size]) f.rgba.set([20, 20, 20], 4 * i); }
      return f;
    });
    const out = await compose(tiles, 3, views.map(v => v.label), (g, i, x, y, s) => {
      const span = views[i].span, bar = Math.pow(10, Math.floor(Math.log10(span / 3))), px = (bar / span) * s;
      g.fillStyle = '#ffcc00'; g.fillRect(x + 8, y + 8, px, 4); g.font = '11px sans-serif'; g.fillText(`${bar} m`, x + 8, y + 26);
    });
    return { ...out, caption: 'Orthographic clay views (top, front, side) with object outlines and a scale bar in metres, framed on the subject, for proportion and alignment.' };
  }
  // marks: hero and one orbit view, each unmarked and then with numbered marks at each visible object's centre.
  const cams = [hero.camera, ...orbitAround(arm.scene, hero.camera, 1)];
  const numberOf = new Map<string, number>(); let next = 1;
  const keyOf = (id: number) => { const h = byId.get(id); /* nobody points at one blade of a meadow */ return h && stepOf(h.mesh) === 1 ? copyOf(h.mesh, h.instance) : null; };
  const centres = cams.map(c => {
    const ids = passes.ids(arm.scene, c, idOf, size), acc = new Map<string, [number, number, number]>();
    for (let i = 0; i < ids.length; i++) { const k = ids[i] ? keyOf(ids[i]) : null; if (!k) continue; const a = acc.get(k) ?? [0, 0, 0]; a[0] += i % size; a[1] += Math.floor(i / size); a[2]++; acc.set(k, a); }
    return [...acc.entries()].filter(([, a]) => a[2] >= 20).map(([k, a]) => { if (!numberOf.has(k)) numberOf.set(k, next++); return { n: numberOf.get(k)!, x: a[0] / a[2], y: a[1] / a[2] }; });
  });
  const beauty = cams.map(c => passes.beauty(arm.scene, c, size));
  const tiles = [beauty[0], beauty[0], beauty[1], beauty[1]];
  const out = await compose(tiles, 2, [`"${hero.name}"`, `"${hero.name}" marked`, 'orbit', 'orbit marked'], (g, i, x, y) => {
    if (i % 2 === 0) return;
    for (const m of centres[i >> 1]) {
      g.beginPath(); g.arc(x + m.x, y + m.y, 9, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill(); g.strokeStyle = '#000'; g.stroke();
      g.fillStyle = '#000'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(m.n), x + m.x, y + m.y); g.textAlign = 'start'; g.textBaseline = 'alphabetic';
    }
  });
  const marks = [...numberOf.entries()].map(([id, n]) => ({ n, id }));
  return { ...out, marks, caption: `Marks: each view unmarked, then with numbered marks at the centre of each visible object. ${marks.map(m => `${m.n} = ${m.id}`).join(', ')}.` };
}
/** A closer look at one object (an examiner's "unclear" earns one closer view): beauty and
 * clay from the first camera's side and from a quarter turn round, framed on the object alone. */
export async function closer(id: string, arm: Arm, passes: Passes, size = 384): Promise<SheetResult> {
  const o = arm.scene.getObjectByName(id);
  if (!o) { const names: string[] = []; arm.scene.traverse(x => { if (x.name && x.name !== arm.scene.name && !(x as THREE.Light).isLight) names.push(x.name); }); throw new Error(`closer view: no object named ${id.replace(/[^\x20-\x7e]/g, '?').slice(0, 40)}; there are ${names.slice(0, 30).join(', ')}`); }
  const box = new THREE.Box3().setFromObject(o);
  if (box.isEmpty()) throw new Error(`closer view: ${id} has no geometry`);
  const c = box.getCenter(new THREE.Vector3()), r = Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 0.02);
  const hero = [...arm.cameras.values()][0].camera, start = Math.atan2(hero.position.x - c.x, hero.position.z - c.z);
  const cams = [0, Math.PI / 2].map(turn => {
    const cam = new THREE.PerspectiveCamera(35, 1, Math.max(r / 50, 0.005), r * 40), d = (r / Math.sin(THREE.MathUtils.degToRad(17.5))) * 1.15, e = THREE.MathUtils.degToRad(20), a = start + turn;
    cam.position.set(c.x + d * Math.cos(e) * Math.sin(a), c.y + d * Math.sin(e), c.z + d * Math.cos(e) * Math.cos(a)); cam.lookAt(c); cam.updateMatrixWorld(); return cam;
  });
  const tiles = [passes.beauty(arm.scene, cams[0], size), passes.clayFrame(arm.scene, cams[0], size), passes.beauty(arm.scene, cams[1], size), passes.clayFrame(arm.scene, cams[1], size)];
  const out = await compose(tiles, 2, ['closer', 'closer (clay)', 'quarter turn', 'quarter turn (clay)']);
  return { ...out, caption: `Closer: the object from the first camera's side and a quarter turn round, each as rendered and in clay.` };
}
export { sampleCameras };
