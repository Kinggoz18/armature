// The scene description (tier T0): a flat JSON form a text-only or
// weak model can emit under schema-constrained decoding. The host validates it and compiles it to
// an ordinary SDK program, so the solver runs and the sense measures the live scene exactly as for
// code. Nothing here is trusted: every id is checked and every string is emitted as a JSON literal.
import * as z from 'zod';

export const SHAPES = ['box', 'cylinder', 'cone', 'sphere', 'capsule', 'torus', 'frustum'] as const;
/** How many numbers each shape's `size` takes, and what they are. */
export const SHAPE_SIZE: Record<(typeof SHAPES)[number], string[]> = {
  box: ['width', 'height', 'depth'], cylinder: ['radius', 'height'], cone: ['radius', 'height'], sphere: ['radius'],
  capsule: ['radius', 'length'], torus: ['radius', 'tube'], frustum: ['top radius', 'bottom radius', 'height'],
};
export const MATERIALS = ['oak', 'walnut', 'pine', 'steel', 'brass', 'chrome', 'plastic-black', 'plastic-white', 'rubber', 'fabric-grey', 'fabric-blue', 'leather', 'concrete', 'marble', 'ceramic', 'glass', 'paper', 'plaster'] as const;
export const LOOKS = ['studio-soft', 'studio-hard', 'daylight', 'overcast', 'sunset', 'night'] as const;
const RELATIONS = ['on', 'against', 'near', 'far', 'facing', 'aligned', 'leftOf', 'rightOf', 'inFrontOf', 'behind', 'inside'] as const;
const DIRECTIONAL = new Set(['leftOf', 'rightOf', 'inFrontOf', 'behind']);
const CHANNELS = ['x', 'y', 'z', 'rotX', 'rotY', 'rotZ', 'scale'] as const;

const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, 'ids are short lowercase names: letters, digits and dashes');
const vec3 = z.array(z.number()).length(3);
const reason = z.string().min(3).max(200);

export const Description = z.object({
  stage: z.object({
    ground: z.boolean().optional(), bounds: vec3.optional(),
    look: z.enum(LOOKS).optional().describe('Lighting preset; leave out when light is given'),
  }).optional(),
  parts: z.array(z.object({
    id, shape: z.enum(SHAPES),
    size: z.array(z.number().positive()).min(1).max(3).describe('Metres. box: width, height, depth. cylinder, cone: radius, height. sphere: radius. capsule: radius, length. torus: radius, tube. frustum: top radius, bottom radius, height'),
    material: z.enum(MATERIALS).optional(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe('Used when material is left out'),
    at: vec3.optional().describe('Starting position of its centre, metres; +Y is up, the ground is y = 0'),
    yaw: z.number().optional().describe('Degrees about +Y'), fixed: z.boolean().optional().describe('True: the solver never moves it'),
  })).min(1).max(200),
  groups: z.array(z.object({ id, parts: z.array(id).min(1).max(100) })).max(40).optional().describe('Parts that make one object'),
  attach: z.array(z.object({
    child: id, anchor: z.string().max(40), to: id, at: z.string().max(40),
    inset: z.number().optional(), gap: z.number().optional(),
  })).max(400).optional().describe('Exact placement: the child\'s anchor lands on the parent\'s. Anchors: center, top, bottom, left, right, front, back, top-edge:+z, bottom-corner:-x-z'),
  relations: z.array(z.object({
    type: z.enum(RELATIONS), a: id, b: id,
    frame: z.string().regex(/^(world|camera:[a-z0-9][a-z0-9-]*)$/).optional().describe('Required for leftOf, rightOf, inFrontOf, behind: world or camera:<shot id>'),
    gap: z.number().optional(), max: z.number().positive().optional(), min: z.number().positive().optional(),
  })).max(200).optional(),
  shots: z.array(z.object({
    id, subject: id.optional(), framing: z.enum(['front', 'three-quarter', 'side', 'back', 'high', 'low', 'top']).optional(),
    fill: z.number().min(0.05).max(0.95).optional(), lens: z.number().min(10).max(300).optional(),
  })).max(6).optional(),
  light: z.object({
    rig: z.enum(['key-fill-rim', 'key-fill']).optional(), mood: z.enum(['warm', 'neutral', 'cool']).optional(), contrast: z.enum(['low', 'medium', 'high']).optional(),
  }).optional(),
  motions: z.array(z.object({
    id, object: id, channel: z.enum(CHANNELS), from: z.number(), to: z.number(),
    seconds: z.number().positive().max(600), loop: z.enum(['once', 'repeat', 'pingpong']).optional(), ease: z.enum(['linear', 'in', 'out', 'inOut', 'smooth']).optional(),
  })).max(40).optional().describe('x, y, z in metres; rotX, rotY, rotZ in degrees; scale as a factor'),
  claims: z.array(z.object({
    type: z.enum(['present', 'count', 'visible', 'animates']), id: id.optional(), prefix: z.string().max(40).optional(), n: z.number().int().min(0).optional(),
    shot: id.optional(), minFrame: z.number().min(0).max(1).optional(), channel: z.string().max(20).optional(),
  })).max(60).optional(),
  allow: z.array(z.object({ type: z.enum(['overlap', 'floating', 'outside', 'detached']), a: id, b: id.optional(), reason })).max(40).optional(),
}).strict();
export type Description = z.infer<typeof Description>;

/** The JSON Schema a model is constrained to (derived from the one Zod schema). */
export function descriptionJsonSchema(): Record<string, unknown> {
  const s = z.toJSONSchema(Description) as Record<string, unknown>;
  delete s.$schema;
  return s;
}

const fail = (msg: string): never => { throw new Error(`description: ${msg}`); };
const lit = (v: unknown) => JSON.stringify(v);

/** Validate a description and return the SDK program it stands for. Errors name the entry. */
export function compileDescription(input: unknown): string {
  const parsed = Description.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 6).map(i => `${i.path.join('.') || '(root)'}: ${i.message}`);
    fail(`${issues.join('; ')}${parsed.error.issues.length > 6 ? `; +${parsed.error.issues.length - 6} more` : ''}`);
  }
  const d = parsed.data!;
  const ids = new Map<string, string>();   // id -> the variable that holds it
  const out: string[] = [];
  const take = (name: string, where: string) => { if (ids.has(name)) fail(`${where}: id "${name}" is used twice; every part, group and shot needs its own id`); const v = `o${ids.size}`; ids.set(name, v); return v; };
  const ref = (name: string, where: string) => ids.get(name) ?? fail(`${where}: nothing is named "${name}"; parts and groups: ${[...ids.keys()].slice(0, 12).join(', ')}`);

  out.push("export default async function (arm) {", "  const { part, shapes, mat, assembly, attach, rel, solve, look, shot, light, animate, claim } = arm.sdk;");
  if (d.stage?.bounds || d.stage?.ground !== undefined) out.push(`  arm.stage(${lit({ ...(d.stage.bounds ? { bounds: d.stage.bounds } : {}), ...(d.stage.ground !== undefined ? { ground: d.stage.ground } : {}) })});`);
  if (d.stage?.look && !d.light) out.push(`  look.preset(${lit(d.stage.look)});`);
  else if (!d.light) out.push("  look.preset('studio-soft');");

  for (const p of d.parts) {
    const want = SHAPE_SIZE[p.shape];
    if (p.size.length !== want.length) fail(`part "${p.id}": a ${p.shape} takes size [${want.join(', ')}], got ${p.size.length} number${p.size.length === 1 ? '' : 's'}`);
    const v = take(p.id, `part "${p.id}"`);
    const material = p.material ? `mat.preset(${lit(p.material)})` : `mat.pbr({ color: ${lit(p.color ?? '#cccccc')} })`;
    const opts = { ...(p.at ? { at: p.at } : {}), ...(p.yaw !== undefined ? { yaw: p.yaw } : {}), ...(p.fixed ? { fixed: true } : {}) };
    out.push(`  const ${v} = part(${lit(p.id)}, shapes.${p.shape}(${p.size.join(', ')}), ${material}, ${lit(opts)});`);
  }
  for (const a of d.attach ?? []) {
    const where = `attach ${a.child} to ${a.to}`;
    out.push(`  attach(${ref(a.child, where)}, ${lit(a.anchor)}).to(${ref(a.to, where)}, ${lit(a.at)}, ${lit({ ...(a.inset !== undefined ? { inset: a.inset } : {}), ...(a.gap !== undefined ? { gap: a.gap } : {}) })});`);
  }
  for (const g of d.groups ?? []) {
    const members = g.parts.map(p => ref(p, `group "${g.id}"`));
    out.push(`  const ${take(g.id, `group "${g.id}"`)} = assembly(${lit(g.id)}, [${members.join(', ')}]);`);
  }
  // Shots come before relations, so a relation may name a shot's camera as its frame.
  const shotIds = new Set<string>();
  for (const s of d.shots ?? []) {
    if (ids.has(s.id) || shotIds.has(s.id)) fail(`shot "${s.id}": the id is already used`);
    shotIds.add(s.id);
    const opts = [s.subject ? `subject: ${ref(s.subject, `shot "${s.id}"`)}` : '', s.framing ? `framing: ${lit(s.framing)}` : '', s.fill !== undefined ? `fill: ${s.fill}` : '', s.lens !== undefined ? `lens: ${s.lens}` : ''].filter(Boolean);
    out.push(`  shot(${lit(s.id)}, { ${opts.join(', ')} });`);
  }
  for (const r of d.relations ?? []) {
    const where = `relation ${r.type}(${r.a}, ${r.b})`, a = ref(r.a, where), b = ref(r.b, where);
    if (DIRECTIONAL.has(r.type)) {
      if (!r.frame) fail(`${where}: directions always name their frame; add "frame": "world" or "camera:<shot id>"`);
      if (r.frame !== 'world' && !shotIds.has(r.frame!.slice('camera:'.length))) fail(`${where}: no shot named ${r.frame!.slice('camera:'.length)}; shots: ${[...shotIds].join(', ') || 'none'}`);
      out.push(`  rel.${r.type}(${a}, ${b}, ${lit({ frame: r.frame, ...(r.gap !== undefined ? { gap: r.gap } : {}) })});`);
    } else if (r.type === 'near') out.push(`  rel.near(${a}, ${b}, ${lit(r.max !== undefined ? { max: r.max } : {})});`);
    else if (r.type === 'far') out.push(`  rel.far(${a}, ${b}, ${lit(r.min !== undefined ? { min: r.min } : {})});`);
    else out.push(`  rel.${r.type}(${a}, ${b});`);
  }
  if (d.light) out.push(`  light.rig(${lit(d.light.rig ?? 'key-fill-rim')}, ${lit({ ...(d.light.mood ? { mood: d.light.mood } : {}), ...(d.light.contrast ? { contrast: d.light.contrast } : {}) })});`);
  for (const a of d.allow ?? []) {
    const where = `allow ${a.type}(${a.a})`;
    if (a.type === 'overlap') { if (!a.b) fail(`${where}: overlap names two objects, a and b`); out.push(`  arm.allow.overlap(${lit(a.a)}, ${lit(a.b)}, ${lit(a.reason)});`); ref(a.a, where); ref(a.b!, where); }
    else { ref(a.a, where); out.push(`  arm.allow.${a.type}(${lit(a.a)}, ${lit(a.reason)});`); }
  }
  out.push('  await solve();');
  // Motion is declared after solving, from each object's solved transform.
  if (d.motions?.length) {
    out.push("  const E = { linear: x => x, in: x => x * x * x, out: x => 1 - (1 - x) ** 3, inOut: x => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2), smooth: x => x * x * (3 - 2 * x) };");
    out.push("  const local = (t, d, loop) => { if (loop === 'once') return Math.min(Math.max(t, 0), d); if (loop === 'repeat') return ((t % d) + d) % d; const m = ((t % (2 * d)) + 2 * d) % (2 * d); return m <= d ? m : 2 * d - m; };");
    const names = new Set<string>();
    for (const m of d.motions) {
      if (names.has(m.id)) fail(`motion "${m.id}": the id is used twice`); names.add(m.id);
      const o = ref(m.object, `motion "${m.id}"`), loop = m.loop ?? 'once', k = `E.${m.ease ?? 'inOut'}(local(t, ${m.seconds}, ${lit(loop)}) / ${m.seconds})`, value = `${m.from} + (${m.to} - ${m.from}) * ${k}`;
      const set = m.channel === 'scale' ? `${o}.scale.setScalar(${value})` : m.channel.startsWith('rot') ? `${o}.rotation.${m.channel.slice(3).toLowerCase()} = (${value}) * Math.PI / 180` : `${o}.position.${m.channel} = ${value}`;
      out.push(`  animate(${lit(m.id)}, t => { ${set}; }, { objects: [${o}], duration: ${m.seconds}, loop: ${lit(loop)} });`);
    }
  }
  for (const c of d.claims ?? []) {
    const where = `claim ${c.type}`;
    if (c.type === 'count') { if (!c.prefix || c.n === undefined) fail(`${where}: give prefix and n`); out.push(`  claim.count(${lit(c.prefix)}, ${c.n});`); continue; }
    if (!c.id) fail(`${where}: give the id it is about`);
    ref(c.id!, where);
    if (c.type === 'present') out.push(`  claim.present(${lit(c.id)});`);
    else if (c.type === 'visible') {
      if (c.shot && !shotIds.has(c.shot)) fail(`${where}(${c.id}): no shot named ${c.shot}`);
      out.push(`  claim.visible(${lit(c.id)}, ${lit({ ...(c.shot ? { shot: c.shot } : {}), ...(c.minFrame !== undefined ? { minFrame: c.minFrame } : {}) })});`);
    } else out.push(`  claim.animates(${lit(c.id)}, ${lit(c.channel ? { channel: c.channel } : {})});`);
  }
  out.push('}');
  return out.join('\n') + '\n';
}

/** A short guide to the description for a model that cannot read the schema. */
export const DESCRIPTION_GUIDE = `Scene description (JSON). Metres; +Y is up; the ground is y = 0. Every id is short and lowercase.
  parts: [{ id, shape, size, material | color, at?, yaw?, fixed? }]
    shape and size: box [width, height, depth] · cylinder [radius, height] · cone [radius, height] · sphere [radius]
      · capsule [radius, length] · torus [radius, tube] · frustum [top radius, bottom radius, height]
    material: ${MATERIALS.join(', ')}; or color "#rrggbb".
    at: where its centre starts. A part on the ground has at[1] = half its height. fixed: true for floors and walls.
  groups: [{ id, parts: [ids] }]   parts that make one object (a desk: its top and legs). They must touch.
  attach: [{ child, anchor, to, at, inset?, gap? }]   exact placement: the child's anchor lands on the parent's "at"
    anchor. Anchors: center, top, bottom, left, right, front, back, edges (top-edge:+z), corners (bottom-corner:-x-z).
  relations: [{ type, a, b, frame?, gap?, max?, min? }]   solved, never typed as positions:
    on, against, near (max metres), far (min metres), facing, aligned, inside, and leftOf, rightOf, inFrontOf,
    behind, which need frame: "world" or "camera:<shot id>".
  shots: [{ id, subject?, framing?, fill?, lens? }]   the camera is solved: framing three-quarter, front, side,
    back, high, low or top; fill 0.05 to 0.95 of the frame.
  light: { rig: key-fill-rim | key-fill, mood: warm | neutral | cool, contrast: low | medium | high }
    or stage.look: ${LOOKS.join(', ')}.
  motions: [{ id, object, channel, from, to, seconds, loop?, ease? }]   channel x, y, z (metres), rotX, rotY, rotZ
    (degrees) or scale; loop once, repeat or pingpong.
  claims: [{ type: present | visible | animates, id, shot?, minFrame? }] or { type: count, prefix, n }: what the
    result must show; each is measured.
  allow: [{ type: overlap | floating | outside | detached, a, b?, reason }]   intended exceptions, with a reason.`;
