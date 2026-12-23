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
  arm.scene.add(mesh('base', new THREE.CylinderGeometry(.3, .3, .05, 32), 0, .025, 0, 0x444444));
  arm.scene.add(mesh('pole', new THREE.CylinderGeometry(.02, .02, .5, 16), 0, .3, 0, 0x886644));
  for (let i = 0; i < 3; i++) { const r = mesh('ring-' + i, new THREE.TorusGeometry(.1, .02, 12, 32), 0, .05 + .02 + i * .04, 0, [0xcc3333, 0x33cc33, 0x3333cc][i]); r.rotation.x = Math.PI / 2; arm.scene.add(r); }
  lights(arm.scene); cam(arm, [.8, .6, .9], [0, .25, 0]);
}
