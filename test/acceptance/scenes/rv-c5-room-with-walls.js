// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
const M = (c, o={}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
const mesh = (name, geo, x, y, z, c = 0x99aabb, o = {}) => { const m = new THREE.Mesh(geo, M(c, o)); m.name = name; m.position.set(x, y, z); return m; };
const box = (n, w, h, d, x, y, z, c) => mesh(n, new THREE.BoxGeometry(w, h, d), x, y, z, c);
const lights = s => { s.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.8)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 6, 4); s.add(d); };
const cam = (arm, p, t, o, name='main', near=0.1, far=100) => { const c = new THREE.PerspectiveCamera(45, 1, near, far); c.position.set(...p); c.lookAt(...t); arm.camera(name, c, o); return c; };

export default function (arm) {
  const W = 4, D = 4, H = 2.6, t = .1;
  arm.scene.add(box('floor', W, t, D, 0, -t/2, 0, 0x886644));
  arm.scene.add(box('wall-back', W, H, t, 0, H/2, -D/2 - t/2, 0xddddcc));
  arm.scene.add(box('wall-left', t, H, D, -W/2 - t/2, H/2, 0, 0xddddcc));
  arm.scene.add(box('wall-right', t, H, D, W/2 + t/2, H/2, 0, 0xddddcc));
  arm.scene.add(box('sofa', 1.8, .45, .8, 0, .225, -1.5, 0x445566));
  arm.scene.add(mesh('lamp-base', new THREE.CylinderGeometry(.15, .15, .03, 24), 1.3, .015, -1.5, 0x222222));
  arm.scene.add(mesh('lamp-pole', new THREE.CylinderGeometry(.015, .015, 1.5, 12), 1.3, .78, -1.5, 0x222222));
  lights(arm.scene); cam(arm, [0, 1.6, 3.5], [0, 1, -1.5]);
}
