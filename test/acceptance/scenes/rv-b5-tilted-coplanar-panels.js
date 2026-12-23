// expect: depth-conflict
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
const M = (c, o={}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
const mesh = (name, geo, x, y, z, c = 0x99aabb, o = {}) => { const m = new THREE.Mesh(geo, M(c, o)); m.name = name; m.position.set(x, y, z); return m; };
const box = (n, w, h, d, x, y, z, c) => mesh(n, new THREE.BoxGeometry(w, h, d), x, y, z, c);
const lights = s => { s.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.8)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 6, 4); s.add(d); };
const cam = (arm, p, t, o, name='main', near=0.1, far=100) => { const c = new THREE.PerspectiveCamera(45, 1, near, far); c.position.set(...p); c.lookAt(...t); arm.camera(name, c, o); return c; };

export default function (arm) {
  arm.scene.add(box('floor', 8, .1, 8, 0, -.05, 0, 0x777777));
  const a = box('panel-a', 1, 1, .02, 0, .6, 0, 0x3366cc), b = box('panel-b', .6, .6, .02, 0, .6, 0, 0xcc6633);
  // same plane, both rotated 35 deg about Y; b is a hair in front but within depth precision
  a.rotation.y = b.rotation.y = .61; b.translateZ(.0000);
  // lift panels so they stand on floor: bottoms at 0.1 and 0.3 -> put on stand
  const stand = box('stand', .2, .1, .2, 0, .05, 0, 0x444444); a.position.y = .6; b.position.y = .6;
  const post = box('post', .1, .1, .1, 0, .05, 0, 0x444444); arm.scene.add(a, b, post);
  lights(arm.scene); cam(arm, [1.6, 1.2, 2.2], [0, .6, 0]);
}
