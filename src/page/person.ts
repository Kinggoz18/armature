// A person from a base mesh (person).
//
// The figure made from blended shapes (figure.ts) is a mannequin; this starts from a modelled human body with real
// proportions, a face, hands and textures (Quaternius, "Universal Base Characters", CC0, which the owner fetches
// into .armature/characters/). The body is scaled to the height asked, posed by its bones with the same angles
// figure() takes, and then baked: every vertex is moved to where its bones put it and the result is an ordinary
// mesh, so the harness measures the posed body like anything else and an export carries no skeleton.
import * as THREE from 'three';

type V = [number, number, number];
export interface PersonPose { out?: number; forward?: number; bend?: number; twist?: number }
export interface PersonOptions {
  base?: 'male' | 'female'; height?: number; pose?: string;
  arms?: { left?: PersonPose; right?: PersonPose }; legs?: { left?: PersonPose; right?: PersonPose }; head?: { turn?: number; nod?: number };
  skin?: 'dark' | 'light'; hair?: { style?: 'buzzed' | 'parted' | 'long' | 'buns' | 'none'; color?: THREE.ColorRepresentation }; beard?: boolean;
  top?: { kind?: 'jacket' | 'shirt' | 'tshirt' | 'none'; color?: THREE.ColorRepresentation; material?: string }; bottom?: { kind?: 'trousers' | 'shorts' | 'none'; color?: THREE.ColorRepresentation; material?: string }; shoes?: THREE.ColorRepresentation | false;
  at?: V; yaw?: number;
}
export const PERSON_OPTIONS = ['base', 'height', 'pose', 'arms', 'legs', 'head', 'skin', 'hair', 'beard', 'top', 'bottom', 'shoes', 'at', 'yaw'];
const ROOT = '/characters/universal-base/Universal%20Base%20Characters%5BStandard%5D/';
const HAIR = ROOT + 'Hairstyles/Rigged%20to%20Head%20Bone/glTF%20(Godot%20-Unreal)/', HAIR_FILES = { buzzed: 'Hair_Buzzed.gltf', parted: 'Hair_SimpleParted.gltf', long: 'Hair_Long.gltf', buns: 'Hair_Buns.gltf' };
/** Which bones a garment covers, and how far it stands off the skin (metres on a 1.75 m body). */
const GARMENTS: Record<string, { bones: RegExp; off: number }> = {
  tshirt: { bones: /^(spine_0[123]|clavicle_[lr]|upperarm_[lr])$/, off: 0.009 }, shirt: { bones: /^(spine_0[123]|clavicle_[lr]|upperarm_[lr]|lowerarm_[lr])$/, off: 0.009 },
  jacket: { bones: /^(spine_0[123]|clavicle_[lr]|upperarm_[lr]|lowerarm_[lr])$/, off: 0.024 }, trousers: { bones: /^(spine_01|pelvis|thigh_[lr]|calf_[lr])$/, off: 0.019 }, shorts: { bones: /^(spine_01|pelvis|thigh_[lr])$/, off: 0.019 }, shoes: { bones: /^(foot_[lr]|ball_[lr]|ball_leaf_[lr])$/, off: 0.02 },
};
const PACK = '/characters/universal-base/Universal%20Base%20Characters%5BStandard%5D/Base%20Characters/Godot%20-%20UE/';
const FILES = { male: 'Superhero_Male_FullBody.gltf', female: 'Superhero_Female_FullBody.gltf' };
const rad = (d: number) => (d * Math.PI) / 180;

/** The directions of a limb's two segments for the angles given (the same rule figure.ts uses). The figure faces +Z; side -1 is its right. */
export function segments(side: -1 | 1, p: PersonPose, knee: boolean): [THREE.Vector3, THREE.Vector3] {
  const out = rad(p.out ?? 0), fw = rad(p.forward ?? 0), bend = rad(p.bend ?? 0), tw = rad(p.twist ?? 0);
  const u = new THREE.Vector3(side * Math.sin(out) * Math.cos(fw), -Math.cos(out) * Math.cos(fw), Math.sin(fw));
  let axis = new THREE.Vector3().crossVectors(u, new THREE.Vector3(0, 0, 1)); if (axis.lengthSq() < 1e-6) axis.set(-1, 0, 0); axis.normalize();
  const turned = (ax: THREE.Vector3, angle: number) => u.clone().applyAxisAngle(ax, angle);
  if (tw) { const a = axis.clone().applyAxisAngle(u, tw), b = axis.clone().applyAxisAngle(u, -tw), ya = turned(a, 0.5).y, yb = turned(b, 0.5).y; axis = Math.abs(ya - yb) < 1e-6 ? (side > 0 ? a : b) : ya > yb ? a : b; }
  return [u, turned(axis, knee ? -bend : bend)];
}

export interface Baked { name: string; geometry: THREE.BufferGeometry; material: THREE.Material | null;
  /** For a garment: the surface it is made of and its colour (the kit makes the material). */
  surface?: { kind: string; color: THREE.ColorRepresentation } }
export interface Person { meshes: Baked[]; joints: Record<string, V>; height: number }

/** Turn a bone, in the world, so that the line to its child points along `dir`. */
function aim(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3): void {
  const from = bone.getWorldPosition(new THREE.Vector3()), to = child.getWorldPosition(new THREE.Vector3());
  const q = new THREE.Quaternion().setFromUnitVectors(to.sub(from).normalize(), dir.clone().normalize());
  const world = q.multiply(bone.getWorldQuaternion(new THREE.Quaternion())), parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
  bone.quaternion.copy(parent.multiply(world)); bone.updateMatrixWorld(true);
}

/** In an export there is no server: the files the scene loaded are carried in the page, by address. */
const carried = (): Record<string, string> | undefined => (globalThis as unknown as { __armatureAssets?: Record<string, string> }).__armatureAssets;

export async function loadPerson(used: Set<string>, o: PersonOptions, poses: Record<string, { arms: { left: PersonPose; right: PersonPose }; legs: { left: PersonPose; right: PersonPose } }>, fail: (m: string) => never): Promise<Person> {
  if (o === null || typeof o !== 'object') fail(`person: the options are { ${PERSON_OPTIONS.join(', ')} }`);
  for (const k of Object.keys(o)) if (!PERSON_OPTIONS.includes(k)) fail(`person: unknown option "${k.slice(0, 40)}"; use ${PERSON_OPTIONS.join(', ')}`);
  const base = o.base ?? 'male'; if (!Object.hasOwn(FILES, base)) fail('person: base is male or female');
  if (o.height !== undefined && !(typeof o.height === 'number' && o.height >= 0.5 && o.height <= 2.5)) fail('person: height must be a number from 0.5 to 2.5');
  if (o.skin !== undefined && o.skin !== 'dark' && o.skin !== 'light') fail('person: skin is dark or light');
  if (!Object.hasOwn(poses, o.pose ?? 'stand')) fail(`person: pose is one of ${Object.keys(poses).join(', ')}`);
  if (o.shoes !== undefined && o.shoes !== false && typeof o.shoes !== 'number' && typeof o.shoes !== 'string') fail('person: shoes is a colour or false');
  const hairStyle = o.hair?.style ?? 'buzzed'; if (hairStyle !== 'none' && !Object.hasOwn(HAIR_FILES, hairStyle)) fail(`person: hair.style is one of ${Object.keys(HAIR_FILES).join(', ')}, none`);
  for (const [name, kind, list] of [['top', o.top?.kind, ['jacket', 'shirt', 'tshirt', 'none']], ['bottom', o.bottom?.kind, ['trousers', 'shorts', 'none']]] as const) if (kind !== undefined && !(list as readonly string[]).includes(kind)) fail(`person: ${name}.kind is one of ${list.join(', ')}`);
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  // The pack names two pictures it does not hold ("..._Normal_png.png"), and the hairstyles' pictures are in a folder of their own.
  const manager = new THREE.LoadingManager();
  const where = (url: string) => { const name = url.split('/').pop() ?? ''; if (/_Normal_png\.png$/.test(name)) return url.replace(/_Normal_png\.png$/, '_Normal.png'); if (url.includes('/Hairstyles/') && /\.png$/.test(name)) return ROOT + 'Hairstyles/Textures/' + name; return url; };
  manager.setURLModifier(url => { if (/^(data|blob):/.test(url)) return url; const at = where(url).replace(/^https?:\/\/[^/]+/, ''); used.add(at); return carried()?.[at] ?? at; });
  let gltf: { scene: THREE.Group };
  try { gltf = await new GLTFLoader(manager).loadAsync(PACK + FILES[base]); }
  catch (e) { return fail(`person: the base body could not be loaded (${String((e as Error)?.message ?? e).slice(0, 120)}). It is the "Universal Base Characters" pack (CC0), unpacked into .armature/characters/universal-base/; without it, use figure(id, { ... })`); }
  const root = gltf.scene, bones = new Map<string, THREE.Object3D>(), skinned: THREE.SkinnedMesh[] = [];
  root.traverse(x => { if ((x as THREE.Bone).isBone) bones.set(x.name, x); if ((x as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(x as THREE.SkinnedMesh); });
  const B = (n: string) => bones.get(n) ?? fail(`person: the base body has no bone "${n}"`);
  root.updateMatrixWorld(true);
  const headBind = B('Head').matrixWorld.clone();
  // To the height asked, as modelled (measured on the body in its own pose).
  const tall = new THREE.Box3().setFromObject(root), H = o.height ?? 1.75;
  root.scale.multiplyScalar(H / (tall.max.y - tall.min.y)); root.updateMatrixWorld(true);
  // Pose: each limb's upper and lower bone is turned onto the direction the angles give.
  const preset = poses[o.pose ?? 'stand'];
  // Which way each foot points as modelled: a bent leg must not tip the foot with the shin.
  const level = (s: string) => B(`ball_${s}`).getWorldPosition(new THREE.Vector3()).sub(B(`foot_${s}`).getWorldPosition(new THREE.Vector3())).normalize();
  const feet = { r: level('r'), l: level('l') };
  for (const [side, s, key] of [[-1, 'r', 'right'], [1, 'l', 'left']] as const) {
    const arm = segments(side, { ...preset.arms[key], ...(o.arms?.[key] ?? {}) }, false), leg = segments(side, { ...preset.legs[key], ...(o.legs?.[key] ?? {}) }, true);
    aim(B(`upperarm_${s}`), B(`lowerarm_${s}`), arm[0]); aim(B(`lowerarm_${s}`), B(`hand_${s}`), arm[1]);
    aim(B(`thigh_${s}`), B(`calf_${s}`), leg[0]); aim(B(`calf_${s}`), B(`foot_${s}`), leg[1]); aim(B(`foot_${s}`), B(`ball_${s}`), feet[s]);
  }
  if (o.head?.turn || o.head?.nod) { const h = B('Head'), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(o.head.nod ?? 0), rad(o.head.turn ?? 0), 0, 'YXZ')); const world = q.multiply(h.getWorldQuaternion(new THREE.Quaternion())); h.quaternion.copy(h.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world)); }
  root.updateMatrixWorld(true);
  // Bake: every vertex to where its bones put it, then into the scene's frame (standing at `at`, turned by `yaw`).
  const place = new THREE.Matrix4().compose(new THREE.Vector3(...(o.at ?? [0, 0, 0])), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rad(o.yaw ?? 0)), new THREE.Vector3(1, 1, 1));
  const meshes: Baked[] = []; let low = Infinity;
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (const m of skinned) {
    m.skeleton.update();
    const g = m.geometry.clone(), pos = g.getAttribute('position') as THREE.BufferAttribute, nor = g.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i); q.copy(p).addScaledVector(new THREE.Vector3().fromBufferAttribute(nor, i), 0.01);
      m.applyBoneTransform(i, p).applyMatrix4(m.matrixWorld); m.applyBoneTransform(i, q).applyMatrix4(m.matrixWorld);
      pos.setXYZ(i, p.x, p.y, p.z); q.sub(p).normalize(); nor.setXYZ(i, q.x, q.y, q.z); low = Math.min(low, p.y);
    }
    // Clothes are cut from the body itself: the skin a garment covers, moved out along its normals. They fit and
    // follow the pose because they are the posed body, a little larger.
    const idx = m.geometry.getAttribute('skinIndex') as THREE.BufferAttribute, wgt = m.geometry.getAttribute('skinWeight') as THREE.BufferAttribute;
    if (idx && wgt && pos.count > 3000) {
      const boneOf = (i: number) => { let best = 0, w = -1; for (let k = 0; k < 4; k++) if (wgt.getComponent(i, k) > w) { w = wgt.getComponent(i, k); best = idx.getComponent(i, k); } return m.skeleton.bones[best]?.name ?? ''; };
      const names = Array.from({ length: pos.count }, (_, i) => boneOf(i)), index = g.index!, scale = H / 1.75;
      const wear: [string, string, THREE.ColorRepresentation][] = [];
      const bottom = o.bottom?.kind ?? 'trousers', top = o.top?.kind ?? 'tshirt';
      if (bottom !== 'none') wear.push([bottom, o.bottom?.material ?? 'cloth', o.bottom?.color ?? 0x2f3540]);
      if (top !== 'none') wear.push([top, o.top?.material ?? (top === 'jacket' ? 'leather' : 'cloth'), o.top?.color ?? (top === 'jacket' ? 0x33261d : 0x8a8f96)]);
      if (o.shoes !== false) wear.push(['shoes', 'leather', o.shoes ?? 0x2a2420]);
      for (const [kind, material, color] of wear) {
        const spec = GARMENTS[kind], keep: number[] = [];
        for (let t = 0; t < index.count; t += 3) { const a = index.getX(t), b = index.getX(t + 1), c = index.getX(t + 2); if (spec.bones.test(names[a]) && spec.bones.test(names[b]) && spec.bones.test(names[c])) keep.push(a, b, c); }
        if (!keep.length) continue;
        // Cloth hangs over muscle, it does not follow it: the covered skin is smoothed (each point towards the mean of its
        // neighbours, a few times) before it is moved out. Points that sit at one place (a seam in the body's layout) move as one.
        const cp = new Float32Array(pos.count * 3), cn = new Float32Array(pos.count * 3), covered = new Set(keep);
        for (const i of covered) { cp[3 * i] = pos.getX(i); cp[3 * i + 1] = pos.getY(i); cp[3 * i + 2] = pos.getZ(i); }
        const spot = new Map<string, number>(), twin = new Map<number, number>();
        for (const i of covered) { const key = `${Math.round(cp[3 * i] * 2e4)},${Math.round(cp[3 * i + 1] * 2e4)},${Math.round(cp[3 * i + 2] * 2e4)}`; if (!spot.has(key)) spot.set(key, i); twin.set(i, spot.get(key)!); }
        const near = new Map<number, Set<number>>(), link = (a: number, b: number) => { const x = twin.get(a)!, y = twin.get(b)!; if (x === y) return; (near.get(x) ?? near.set(x, new Set()).get(x)!).add(y); (near.get(y) ?? near.set(y, new Set()).get(y)!).add(x); };
        for (let t = 0; t < keep.length; t += 3) { link(keep[t], keep[t + 1]); link(keep[t + 1], keep[t + 2]); link(keep[t + 2], keep[t]); }
        for (let pass = 0; pass < (kind === 'shoes' ? 6 : kind === 'jacket' ? 5 : 3); pass++) {
          const next = new Map<number, [number, number, number]>();
          for (const [i, ns] of near) { let x = 0, y = 0, z = 0; for (const j of ns) { x += cp[3 * j]; y += cp[3 * j + 1]; z += cp[3 * j + 2]; } const n = ns.size; next.set(i, [(cp[3 * i] + x / n) / 2, (cp[3 * i + 1] + y / n) / 2, (cp[3 * i + 2] + z / n) / 2]); }
          for (const [i, v] of next) { cp[3 * i] = v[0]; cp[3 * i + 1] = v[1]; cp[3 * i + 2] = v[2]; }
          for (const i of covered) { const j = twin.get(i)!; if (j !== i) { cp[3 * i] = cp[3 * j]; cp[3 * i + 1] = cp[3 * j + 1]; cp[3 * i + 2] = cp[3 * j + 2]; } }
        }
        // Smoothing pulls cloth inwards where the body bulges (a shoulder, a calf): no point may end up under the skin it covers.
        if (kind !== 'shoes') for (const i of covered) { if (twin.get(i) !== i) continue; const d = (cp[3 * i] - pos.getX(i)) * nor.getX(i) + (cp[3 * i + 1] - pos.getY(i)) * nor.getY(i) + (cp[3 * i + 2] - pos.getZ(i)) * nor.getZ(i); if (d < 0) { cp[3 * i] -= d * nor.getX(i); cp[3 * i + 1] -= d * nor.getY(i); cp[3 * i + 2] -= d * nor.getZ(i); } }
        for (const i of covered) { const j = twin.get(i)!; if (j !== i) { cp[3 * i] = cp[3 * j]; cp[3 * i + 1] = cp[3 * j + 1]; cp[3 * i + 2] = cp[3 * j + 2]; } }
        const cloth = new THREE.BufferGeometry(); cloth.setAttribute('position', new THREE.BufferAttribute(cp, 3)); cloth.setIndex(keep); cloth.computeVertexNormals();
        const sn = cloth.getAttribute('normal');
        // Seam twins share a normal too, or the cloth would open along the seam when it is moved out.
        const sum = new Map<number, [number, number, number]>(); for (const i of covered) { const j = twin.get(i)!, v = sum.get(j) ?? [0, 0, 0]; v[0] += sn.getX(i); v[1] += sn.getY(i); v[2] += sn.getZ(i); sum.set(j, v); }
        for (const i of covered) { const v = sum.get(twin.get(i)!)!, l = Math.hypot(v[0], v[1], v[2]) || 1; cn[3 * i] = v[0] / l; cn[3 * i + 1] = v[1] / l; cn[3 * i + 2] = v[2] / l; cp[3 * i] += cn[3 * i] * spec.off * scale; cp[3 * i + 1] += cn[3 * i + 1] * spec.off * scale; cp[3 * i + 2] += cn[3 * i + 2] * spec.off * scale; }
        // Only the points the garment uses are kept: the rest would sit at the origin and be measured as part of it.
        const order = [...covered], slot = new Map(order.map((v, n) => [v, n])), fp = new Float32Array(order.length * 3), fn = new Float32Array(order.length * 3);
        order.forEach((v, n) => { for (let c = 0; c < 3; c++) { fp[3 * n + c] = cp[3 * v + c]; fn[3 * n + c] = cn[3 * v + c]; } low = Math.min(low, cp[3 * v + 1]); });
        const made = new THREE.BufferGeometry(); made.setAttribute('position', new THREE.BufferAttribute(fp, 3)); made.setAttribute('normal', new THREE.BufferAttribute(fn, 3)); made.setIndex(keep.map(v => slot.get(v)!));
        cloth.dispose();
        meshes.push({ name: kind, geometry: made, material: null, surface: { kind: material, color } });
      }
    }
    for (const n of ['skinIndex', 'skinWeight']) g.deleteAttribute(n);
    const mat0 = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    if (pos.count > 3000 && o.skin === 'light') {
      const light = await new THREE.TextureLoader(manager).loadAsync(ROOT + 'Base%20Characters/Textures/' + (base === 'male' ? 'T_Superhero_Male_Ligh.png' : 'T_Superhero_Female_Light_BaseColor.png'));
      light.flipY = false; light.colorSpace = THREE.SRGBColorSpace; light.wrapS = light.wrapT = THREE.RepeatWrapping; mat0.map = light; mat0.needsUpdate = true;
    }
    const part = pos.count > 3000 ? 'body' : /eye/i.test(mat0.name) ? 'eyes' : 'brows';
    // The brows take the hair's colour (the pack's own hair picture is grey, to be tinted).
    const shown = part === 'brows' ? Object.assign(mat0.clone(), { color: new THREE.Color(o.hair?.color ?? 0x3a2a1c).multiplyScalar(1.8) }) : mat0;
    meshes.push({ name: part, geometry: g, material: shown });
  }
  // Hair and a beard are modelled for the body's own pose: they are carried to where the head now is.
  const carry = B('Head').matrixWorld.clone().multiply(headBind.clone().invert());
  for (const [name, file] of [...(hairStyle !== 'none' ? [['hair', HAIR_FILES[hairStyle]]] : []), ...(o.beard ? [['beard', 'Hair_Beard.gltf']] : [])] as [string, string][]) {
    try {
      const h = await new GLTFLoader(manager).loadAsync(HAIR + file); h.scene.updateMatrixWorld(true);
      h.scene.traverse(x => { const hm = x as THREE.Mesh; if (!hm.isMesh) return; const g = hm.geometry.clone(); g.applyMatrix4(hm.matrixWorld).applyMatrix4(carry); for (const n of ['skinIndex', 'skinWeight']) g.deleteAttribute(n);
        const hmat = ((Array.isArray(hm.material) ? hm.material[0] : hm.material) as THREE.MeshStandardMaterial).clone(); hmat.color = new THREE.Color(o.hair?.color ?? 0x3a2a1c).multiplyScalar(1.8); hmat.side = THREE.DoubleSide;
        const hp = g.getAttribute('position'); for (let i = 0; i < hp.count; i++) low = Math.min(low, hp.getY(i));
        meshes.push({ name, geometry: g, material: hmat }); });
    } catch (e) { fail(`person: the ${name} could not be loaded (${String((e as Error)?.message ?? e).slice(0, 100)})`); }
  }
  // The lowest point stands on the ground; then the whole figure goes to its place.
  const stand = new THREE.Matrix4().makeTranslation(0, -low, 0).premultiply(place);
  for (const b of meshes) { b.geometry.applyMatrix4(stand); b.geometry.computeBoundingBox(); b.geometry.computeBoundingSphere(); }
  const J: Record<string, V> = {};
  for (const [name, bone] of [['hand-r', 'hand_r'], ['hand-l', 'hand_l'], ['elbow-r', 'lowerarm_r'], ['elbow-l', 'lowerarm_l'], ['shoulder-r', 'upperarm_r'], ['shoulder-l', 'upperarm_l'], ['hip-r', 'thigh_r'], ['hip-l', 'thigh_l'], ['knee-r', 'calf_r'], ['knee-l', 'calf_l'], ['ankle-r', 'foot_r'], ['ankle-l', 'foot_l'], ['neck', 'neck_01'], ['head', 'Head']] as const) J[name] = B(bone).getWorldPosition(new THREE.Vector3()).applyMatrix4(stand).toArray() as V;
  return { meshes, joints: J, height: H };
}
