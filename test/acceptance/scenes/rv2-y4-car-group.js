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
  const g = new THREE.Group(); g.name = 'car';
  g.add(box('body', 1.8, .5, .9, 0, .55, 0, 0x2244aa)); g.add(box('cabin', .9, .4, .8, -.1, 1.0, 0, 0x88aadd));
  for (const [x, z] of [[-.6,-.45],[.6,-.45],[-.6,.45],[.6,.45]]) { const w = mesh('wheel', new THREE.CylinderGeometry(.3,.3,.12,24), x, .3, z, 0x111111); w.rotation.x = Math.PI/2; g.add(w); }
  arm.scene.add(g); lights(arm.scene); cam(arm, [3, 1.8, 3.5], [0, .6, 0]);
}
