// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
const M = (c, o={}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
const mesh = (name, geo, x, y, z, c = 0x99aabb, o = {}) => { const m = new THREE.Mesh(geo, M(c, o)); m.name = name; m.position.set(x, y, z); return m; };
const box = (n, w, h, d, x, y, z, c) => mesh(n, new THREE.BoxGeometry(w, h, d), x, y, z, c);
const lights = s => { s.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.8)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 6, 4); s.add(d); };
const cam = (arm, p, t, o, name='main', near=0.1, far=100) => { const c = new THREE.PerspectiveCamera(45, 1, near, far); c.position.set(...p); c.lookAt(...t); arm.camera(name, c, o); return c; };

export default function (arm) {
  arm.scene.add(box('floor', 8, .1, 8, 0, -.05, 0, 0x777777));
  arm.scene.add(box('desk', 1.4, .74, .7, 0, .37, 0, 0x8a6a4a));
  let y = .74; const hs = [.04, .03, .05, .025];
  hs.forEach((h, i) => { const b = box('book-' + i, .22 - i * .01, h, .16, 0, y + h / 2, 0, [0xaa3333, 0x3366aa, 0x33aa66, 0xaaaa33][i]); b.rotation.y = i * .5; arm.scene.add(b); y += h; });
  lights(arm.scene); cam(arm, [1.2, 1.4, 1.6], [0, .8, 0], { target: [0,.8,0], minDistance: 1, maxDistance: 4 });
}
