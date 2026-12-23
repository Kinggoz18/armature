// `armature doctor`: a short probe of a model
// endpoint that writes a tier profile. It measures what the driver depends on: whether tool calls
// come back well-formed, whether the scene-description schema is obeyed, whether the model sees
// images, whether an image in a tool result is read, and how much context it holds.
import { deflateSync } from 'node:zlib';
import { Description, descriptionJsonSchema, DESCRIPTION_GUIDE } from '../shared/description.ts';
import { firstJson, modelLabel, type ModelClient } from './models.ts';
import type { Tier } from './driver.ts';

export interface Profile {
  model: string; at: string; tier: Tier; reasons: string[];
  tools: { attempts: number; wellFormed: number; note?: string };
  schema: { attempts: number; valid: number; note?: string };
  vision: { attempts: number; correct: number; note?: string };
  toolImages: { accepted: boolean; read: boolean; note?: string };
  context: { tokens: number | null; note?: string };
  usage: { calls: number; input: number; output: number };
}
export interface DoctorOptions { toolAttempts?: number; schemaAttempts?: number; contextSizes?: number[]; log?: (line: string) => void }

// ---------- a tiny PNG encoder, so the vision probe needs no browser ----------
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type: string, data: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body = Buffer.concat([Buffer.from(type, 'ascii'), data]), sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body)); return Buffer.concat([len, body, sum]); };
/** An RGB image as base64 PNG; `pixel` gives each pixel's colour. */
export function png(width: number, height: number, pixel: (x: number, y: number) => [number, number, number]): string {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const [r, g, b] = pixel(x, y), i = y * (width * 3 + 1) + 1 + x * 3; raw[i] = r; raw[i + 1] = g; raw[i + 2] = b; }
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}
const COLOURS: Record<string, [number, number, number]> = { red: [215, 40, 40], green: [40, 170, 60], blue: [40, 80, 215], yellow: [235, 210, 40] };
/** `count` squares of one colour on a grey ground. */
export const squares = (count: number, colour: string): string => png(192, 96, (x, y) => {
  const cell = Math.floor(x / 48), inside = cell < count && x % 48 >= 10 && x % 48 < 38 && y >= 34 && y < 62;
  return inside ? COLOURS[colour] : [205, 205, 205];
});

export async function doctor(client: ModelClient, opts: DoctorOptions = {}): Promise<Profile> {
  const log = opts.log ?? (() => undefined), usage = { calls: 0, input: 0, output: 0 };
  const chat: ModelClient['chat'] = async req => { const t = await client.chat(req); usage.calls++; usage.input += t.usage.input; usage.output += t.usage.output; return t; };
  const said = (e: unknown) => String((e as Error).message ?? e).slice(0, 160);

  // 1. Tool calls: a stub tool, varied arguments; a call counts when the name and both arguments are right.
  const toolAttempts = opts.toolAttempts ?? 20, cities = ['Lagos', 'Oslo', 'Lima', 'Hanoi', 'Quito'];
  const tools = { attempts: toolAttempts, wellFormed: 0 } as Profile['tools'];
  const stub = [{ name: 'record_reading', description: 'Record one temperature reading.', schema: { type: 'object', properties: { city: { type: 'string' }, celsius: { type: 'number' } }, required: ['city', 'celsius'], additionalProperties: false } }];
  for (let i = 0; i < toolAttempts; i++) {
    const city = cities[i % cities.length], celsius = 10 + ((i * 7) % 25);
    try {
      const t = await chat({ system: 'You record readings by calling the tool. Do not answer in prose.', messages: [{ role: 'user', parts: [{ type: 'text', text: `Record this reading: ${city}, ${celsius} degrees Celsius.` }] }], tools: stub, maxTokens: 400 });
      const c = t.calls[0];
      if (t.calls.length === 1 && c.name === 'record_reading' && c.args && String(c.args.city).toLowerCase() === city.toLowerCase() && Number(c.args.celsius) === celsius) tools.wellFormed++;
    } catch (e) { tools.note = said(e); if (i === 0) { tools.attempts = 1; break; } }
  }
  log(`tools: ${tools.wellFormed} of ${tools.attempts} calls well-formed${tools.note ? ` (${tools.note})` : ''}`);

  // 2. Schema obedience: a small scene description, validated by the same schema the harness uses.
  const schemaAttempts = opts.schemaAttempts ?? 5, asks = ['a red ball on a wooden table', 'a mug and a book on a desk', 'three boxes in a row on the floor', 'a lamp beside a chair', 'a small tower of two stacked boxes'];
  const schema = { attempts: schemaAttempts, valid: 0 } as Profile['schema'];
  for (let i = 0; i < schemaAttempts; i++) {
    try {
      const t = await chat({ system: `Reply with one JSON object and nothing else: a scene description.\n${DESCRIPTION_GUIDE}`, messages: [{ role: 'user', parts: [{ type: 'text', text: `Describe: ${asks[i % asks.length]}.` }] }], json: { name: 'scene_description', schema: descriptionJsonSchema() }, maxTokens: 3000 });
      const parsed = Description.safeParse(firstJson(t.text));
      if (parsed.success) schema.valid++; else schema.note ??= parsed.error.issues[0] ? `${parsed.error.issues[0].path.join('.')}: ${parsed.error.issues[0].message}`.slice(0, 160) : 'no JSON object in the reply';
    } catch (e) { schema.note = said(e); if (i === 0) { schema.attempts = 1; break; } }
  }
  log(`schema: ${schema.valid} of ${schema.attempts} descriptions valid${schema.note ? ` (first fault: ${schema.note})` : ''}`);

  // 3. Vision: count and colour of squares in four generated images.
  const cases: [number, string][] = [[3, 'red'], [1, 'blue'], [4, 'green'], [2, 'yellow']];
  const vision = { attempts: cases.length, correct: 0 } as Profile['vision'];
  const reads = (text: string, n: number, colour: string) => { const j = firstJson(text) as { count?: unknown; colour?: unknown; color?: unknown } | undefined; return !!j && Number(j.count) === n && String(j.colour ?? j.color).toLowerCase() === colour; };
  for (const [n, colour] of cases) {
    try {
      const t = await chat({ system: 'Reply with one JSON object and nothing else.', messages: [{ role: 'user', parts: [{ type: 'text', text: 'How many coloured squares are in this image, and what colour are they? Reply as {"count": <number>, "colour": "<red|green|blue|yellow>"}.' }, { type: 'image', png: squares(n, colour) }] }], maxTokens: 300 });
      if (reads(t.text, n, colour)) vision.correct++;
    } catch (e) { vision.note = said(e); vision.attempts = 1; break; }
  }
  log(`vision: ${vision.correct} of ${vision.attempts} images read${vision.note ? ` (${vision.note})` : ''}`);

  // 4. An image inside a tool result: does the endpoint accept it, and does the model read it?
  const toolImages: Profile['toolImages'] = { accepted: false, read: false };
  if (!client.toolImages) toolImages.note = 'this API shape carries text in tool results; the driver sends images in a user turn instead';
  else if (vision.correct < 3) toolImages.note = 'not probed: the model did not read images';
  else {
    try {
      const t = await chat({
        system: 'Reply with one JSON object and nothing else.', maxTokens: 300,
        tools: [{ name: 'take_picture', description: 'Take a picture of the test card.', schema: { type: 'object', properties: {}, additionalProperties: false } }],
        messages: [
          { role: 'user', parts: [{ type: 'text', text: 'Take a picture of the test card, then say how many coloured squares it shows and their colour, as {"count": <number>, "colour": "<red|green|blue|yellow>"}.' }] },
          { role: 'assistant', text: '', calls: [{ id: 'toolu_doctor1', name: 'take_picture', args: {} }] },
          { role: 'tool', id: 'toolu_doctor1', name: 'take_picture', parts: [{ type: 'text', text: 'The picture:' }, { type: 'image', png: squares(2, 'green') }] },
        ],
      });
      toolImages.accepted = true; toolImages.read = reads(t.text, 2, 'green');
    } catch (e) { toolImages.note = said(e); }
  }
  log(`images in tool results: ${toolImages.read ? 'read' : toolImages.accepted ? 'accepted but not read' : 'not usable'}${toolImages.note ? ` (${toolImages.note})` : ''}`);

  // 5. Context: a code word at the start of a long prompt; the largest size at which it is still recalled.
  const context: Profile['context'] = { tokens: null };
  const filler = 'The harness measures the live scene and never the source. ';
  for (const size of opts.contextSizes ?? [2000, 6000, 14000, 30000]) {
    const word = `kestrel-${size}`;
    try {
      const t = await chat({ system: 'Answer with the code word only.', messages: [{ role: 'user', parts: [{ type: 'text', text: `The code word is ${word}. Remember it.\n${filler.repeat(Math.round((size * 3.5) / filler.length))}\nWhat is the code word?` }] }], maxTokens: 100 });
      if (t.text.toLowerCase().includes(word)) context.tokens = size; else { context.note = `the code word was lost at about ${size} tokens`; break; }
    } catch (e) { context.note = `${said(e)} at about ${size} tokens`; break; }
  }
  log(`context: ${context.tokens ? `at least ${context.tokens} tokens` : 'under the smallest probe'}${context.note ? ` (${context.note})` : ''}`);

  // The tier. The lines are guesses to be tuned against real runs.
  const toolRate = tools.wellFormed / tools.attempts, schemaRate = schema.valid / schema.attempts, sees = vision.correct >= 3, reasons: string[] = [];
  let tier: Tier;
  if (toolRate >= 0.9 && (context.tokens ?? 0) >= 14000) {
    tier = sees ? 'T2' : 'T1';
    reasons.push(`tool calls ${tools.wellFormed}/${tools.attempts} well-formed and context of at least ${context.tokens} tokens: it can drive the tools`, sees ? 'it reads images: views and binary questions are on (T3 is T2 plus a critic model the owner configures)' : 'it did not read images: text sense only');
  } else {
    tier = 'T0';
    reasons.push(toolRate < 0.9 ? `tool calls ${tools.wellFormed}/${tools.attempts} well-formed, under 90%: it emits scene descriptions instead of calling tools` : `context under 14,000 tokens (${context.tokens ?? 'below 2,000'}): a tool loop would not fit, so it emits scene descriptions`);
    if (schemaRate < 0.8) reasons.push(`only ${schema.valid}/${schema.attempts} scene descriptions were valid: expect many repair rounds, or no usable result`);
  }
  return { model: modelLabel(client.spec), at: new Date().toISOString(), tier, reasons, tools, schema, vision, toolImages, context, usage };
}

export const profileText = (p: Profile): string => [
  `${p.model}: tier ${p.tier}`,
  ...p.reasons.map(r => ` ${r}`),
  ` tool calls       ${p.tools.wellFormed} of ${p.tools.attempts} well-formed${p.tools.note ? ` (${p.tools.note})` : ''}`,
  ` scene schema     ${p.schema.valid} of ${p.schema.attempts} valid${p.schema.note ? ` (first fault: ${p.schema.note})` : ''}`,
  ` vision           ${p.vision.correct} of ${p.vision.attempts} images read${p.vision.note ? ` (${p.vision.note})` : ''}`,
  ` tool-result image ${p.toolImages.read ? 'read' : p.toolImages.accepted ? 'accepted, not read' : 'not usable'}${p.toolImages.note ? ` (${p.toolImages.note})` : ''}`,
  ` context          ${p.context.tokens ? `at least ${p.context.tokens} tokens` : 'under 2,000 tokens'}${p.context.note ? ` (${p.context.note})` : ''}`,
  ` cost of the probe: ${p.usage.calls} calls, ${p.usage.input} tokens in, ${p.usage.output} out`,
].join('\n');
