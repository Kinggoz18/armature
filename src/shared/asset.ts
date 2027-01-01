// What is known of a model or a picture somebody brought in: how large it is, its parts, its bones, its clips, and whose it is.
export interface AssetPart { name: string; size: number[]; centre: number[]; triangles: number; color: string | null; textured: boolean }
export interface AssetBone { name: string; parent: string | null; at: number[] }
export interface AssetInfo {
  name: string; kind: 'model' | 'picture'; /** The file's kind as it came. */ from: string; size: number[]; triangles: number; parts: AssetPart[]; bones: AssetBone[]; clips: { name: string; seconds: number }[];
  /** Whose it is and under what terms, as whoever brought it in said. */ licence: string | null; author: string | null; source: string | null; sha256: string; added: string; notes: string[];
}
/** What a program gets of it: where its file lies, beside what is known of it. */
export type AssetAt = AssetInfo & { url: string };
export const ASSET_NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** A name in the plain signs a program can write. What a file calls its parts is somebody else's text: nothing of it but short plain words is kept. */
export const plainName = (raw: unknown, otherwise: string): string => String(raw ?? '').replace(/^mixamorig:?/i, '').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '') || otherwise;
const n = (v: number): string => String(Math.abs(v) < 0.005 ? 0 : Math.abs(v) < 10 ? +v.toFixed(2) : Math.round(v)), of = (l: number[]): string => l.map(n).join(', ');
/** What is told of it to whoever builds with it. */
export function assetLine(a: AssetInfo, full = true): string {
  if (a.kind === 'picture') return `'${a.name}': a picture, ${a.size[0]} x ${a.size[1]} pixels`;
  const head = `'${a.name}': a model of ${a.triangles} triangles, ${of(a.size)} (wide, high, deep, in the file's own units)`; if (!full) return head;
  return [head, `  parts: ${a.parts.slice(0, 24).map(p => `${p.name} [${of(p.size)}] at [${of(p.centre)}]${p.textured ? ', textured' : ''}`).join('; ')}${a.parts.length > 24 ? `; and ${a.parts.length - 24} more` : ''}`,
    a.bones.length ? `  bones: ${a.bones.slice(0, 80).map(b => `${b.name}${b.parent ? ` < ${b.parent}` : ''}`).join(', ')}${a.bones.length > 80 ? `, and ${a.bones.length - 80} more` : ''}` : '  no bones: rig() gives it some',
    ...(a.clips.length ? [`  clips: ${a.clips.slice(0, 30).map(c => `${c.name} (${n(c.seconds)} s)`).join(', ')}`] : [])].join('\n');
}
/** How a program uses one. The same words go to every model that is given one, and to the page of the docs. */
export const ASSET_GUIDE = `const hero = await arm.sdk.asset('hero', { file: 'knight', height: 1.8, at: [0, 0, 0], facing: 20 });
It is an ordinary assembly, in metres, standing on at with its middle over it; its parts are meshes named <id>-<part>. Sizes: height, or longest, or scale.
facing turns it (degrees); turn: [x, y, z] sets it upright first where the file has another side up. keep: ['part', ...] or drop: ['part', ...] takes some of its parts.
Everything below counts in metres from the point between its feet, before facing: x to its left, y up, z to its front.
- hero.names, hero.mesh('helmet'), hero.drop('cape')
- hero.paint('helmet', { color: '#884422', roughness: .4, metalness: 1 }) or hero.paint('*', material); map: await arm.sdk.assetPicture('cloth')
- hero.warp('body', p => { if (p.y > 1.5) p.x *= 1.1; })      moves its points: p is a THREE.Vector3 to change
- hero.cut('body', p => p.y < .1, 'feet')      the triangles there become a part of their own (whole triangles); without a name they are taken away
- hero.simplify('body', 8000)
- bones: hero.rig({ hips: { at: [0, .95, 0] }, spine: { at: [0, 1.1, 0], parent: 'hips' }, 'left-arm': { at: [.18, 1.42, 0], parent: 'spine' }, ... }, { only: { helmet: ['head'] } })
  A bone runs from its at to its child's; the last of a limb takes to: [x, y, z] for its end. Skin goes by the bones near it; only: { part: [bones] } holds a part to some.
  For a person who stands upright: hero.rig('person') finds the joints itself; hero.rig('person', { joints: { 'left-wrist': [..] } }) puts one right. Its bones: hips, spine, chest, neck, head, and left- and right- shoulder, arm, forearm, hand, leg, shin, foot.
- hero.pose({ 'left-arm': [0, 0, -60] })      degrees about x, y, z, from how it stood; 'hips' may also have at: hero.pose({ hips: { turn: [0, 0, 0], at: [0, -.1, 0] } })
- hero.animate(t => ({ 'left-arm': [0, 0, -60 + 20 * Math.sin(t * 2 * Math.PI)] }), { duration: 1, loop: 'repeat' })
- hero.play('walk', { loop: 'repeat' }) plays a clip the file came with; hero.bones, hero.clips list them
- hero.strain({ 'left-arm': [0, 0, -90] }) says how far that pose draws the skin out, and where: over 3 look at it, and mend it with only, or with more bones
Measured like everything else: it stands, and nothing goes through it.`;
