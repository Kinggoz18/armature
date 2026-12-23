// Seeded defects for the fidelity calibration set. Each kind is a program
// generator run with seeds 1 to 5, and names the gate or measure that must catch it. The package
// that adds a measure adds its generators here; a kind without one is listed as not yet built.
export interface Defect {
  kind: string; addedIn: string;
  /** 'gate:<name>' (that gate fails) or 'measure:<id>' (that measure is outside its threshold). */
  catches: string;
  generator?: (seed: number) => string;
}
export const SEEDS = [1, 2, 3, 4, 5];
export const DEFECTS: Defect[] = [
  { kind: 'unbevelled hard edges on a hero box', addedIn: '7.2', catches: 'measure:form.unbevelled-edge-share' },
  { kind: 'faceted cylinder (8 and 12 segments, close-up)', addedIn: '7.2', catches: 'measure:form.silhouette-px' },
  { kind: 'flipped normals on a closed part', addedIn: '7.2', catches: 'gate:mesh' },
  { kind: 'visible open boundary', addedIn: '7.2', catches: 'gate:mesh' },
  { kind: 'degenerate triangle fan (visible)', addedIn: '7.2', catches: 'gate:mesh' },
  { kind: 'NaN normals', addedIn: '7.2', catches: 'gate:mesh' },
  { kind: 'non-unit tangents with a normal map', addedIn: '7.2', catches: 'gate:mesh' },
  { kind: 'non-power-of-two texture', addedIn: '7.2', catches: 'gate:export' },
  { kind: 'albedo 10 sRGB on a non-metal', addedIn: '7.3', catches: 'gate:surface' },
  { kind: 'metalness 0.5 on a whole object', addedIn: '7.3', catches: 'gate:surface' },
  { kind: 'roughness texture marked sRGB', addedIn: '7.3', catches: 'gate:surface' },
  { kind: 'over-exposed subject', addedIn: '7.4', catches: 'measure:look.clipping' },
  { kind: 'shadow acne', addedIn: '7.4', catches: 'measure:look.shadow-acne' },
  { kind: 'stretched UVs', addedIn: '7.5', catches: 'measure:uv.stretch-l2' },
  { kind: 'overlapping UVs on a baked part', addedIn: '7.5', catches: 'measure:uv.overlap' },
  // The plumbing's own check, so the runner's "caught" column is proven before 7.2 adds real ones:
  // a single mesh over the 16-bit vertex limit, caught by the first published threshold.
  { kind: 'a mesh over 65,535 vertices', addedIn: '7.0', catches: 'measure:mesh.vertices-max',
    generator: seed => `import * as THREE from 'three';
export default function (arm) {
  const n = 105;
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, n + ${seed}, n + ${seed}, n + ${seed}), new THREE.MeshStandardMaterial({ color: 0x8899aa }));
  m.name = 'dense-box'; m.position.y = 0.5; arm.scene.add(m); arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
}` },
];
