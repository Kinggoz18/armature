// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
const M = (c, o={}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
const mesh = (name, geo, x, y, z, c = 0x99aabb, o = {}) => { const m = new THREE.Mesh(geo, M(c, o)); m.name = name; m.position.set(x, y, z); return m; };
const box = (n, w, h, d, x, y, z, c) => mesh(n, new THREE.BoxGeometry(w, h, d), x, y, z, c);
const lights = s => { s.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.8)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 6, 4); s.add(d); };
const cam = (arm, p, t, o, name='main', near=0.1, far=100) => { const c = new THREE.PerspectiveCamera(45, 1, near, far); c.position.set(...p); c.lookAt(...t); arm.camera(name, c, o); return c; };


export default function (arm) {
  arm.scene.add(box('floor', 20, .1, 20, 0, -.05, 0, 0x777777));
  for (let i = 0; i < 6; i++) arm.scene.add(mesh('ball-' + i, new THREE.SphereGeometry(.5, 256, 192), (i - 2.5) * 1.05, .5, 0, 0xcc4444 + i * 400));
  lights(arm.scene); cam(arm, [0, 2, 6], [0, .5, 0], { target: [0,.5,0], minDistance: 3, maxDistance: 20, minPolarAngle: 20, maxPolarAngle: 85 });
}