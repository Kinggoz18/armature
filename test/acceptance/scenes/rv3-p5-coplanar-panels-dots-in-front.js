// expect: depth-conflict
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
const M = (c, o={}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
const mesh = (name, geo, x, y, z, c = 0x99aabb, o = {}) => { const m = new THREE.Mesh(geo, M(c, o)); m.name = name; m.position.set(x, y, z); return m; };
const box = (n, w, h, d, x, y, z, c) => mesh(n, new THREE.BoxGeometry(w, h, d), x, y, z, c);
const lights = s => { s.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.8)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 6, 4); s.add(d); };
const cam = (arm, p, t, o, name='main', near=0.1, far=100) => { const c = new THREE.PerspectiveCamera(45, 1, near, far); c.position.set(...p); c.lookAt(...t); arm.camera(name, c, o); return c; };


export default function (arm) {
  arm.scene.add(box('floor', 20, .1, 20, 0, -.05, 0, 0x777777));
  const a = box('pa', 2, 2, .02, 0, 1.2, 0, 0x3366cc), b = box('pb', 2, 2, .02, 0, 1.2, 0, 0xcc6633); arm.scene.add(a, b);
  // third surface: tiny dots 1 mm in front at each triangle's centroid and its corners pulled 20% inwards
  const tris = [[[-1,-1],[1,-1],[-1,1]], [[1,-1],[1,1],[-1,1]]];
  let n = 0; for (const t of tris) { const c = [(t[0][0]+t[1][0]+t[2][0])/3, (t[0][1]+t[1][1]+t[2][1])/3]; const pts = [c, ...t.map(v => [v[0] + .2*(c[0]-v[0]), v[1] + .2*(c[1]-v[1])])]; for (const q of pts) arm.scene.add(box('dot' + n++, .02, .02, .004, q[0], 1.2 + q[1], .011 + .0005, 0xffffff)); }
  lights(arm.scene); cam(arm, [1.2, 1.6, 3.5], [0, 1.2, 0]);
}
