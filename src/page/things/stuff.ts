// What made things are made of, by its name: "worn brass", "black enamel", "dark walnut", "red leather", "frosted glass". A flat colour is
// what makes a model look like a toy. Each of these has what time and a workshop leave on it: grain that runs through the wood and shows
// its rings at the ends, metal bright at the edges and brown in the hollows, paint gone at the corners, a gloss that is never quite even.
// It is worked out in the shader from where a point is in the piece, in metres, so nothing is stretched, repeats or blurs from close by.
import * as THREE from 'three';
import { mended, nearest } from '../mend.ts';

/** kind 0: paint, plastic, glaze, rubber, cast iron; 1: wood; 2: bare metal; 3: leather; 4: woven and braided. */
interface Look { kind: 0 | 1 | 2 | 3 | 4; color: string; rough: number; metal?: number; coat?: number; coatRough?: number; /** Of the pattern, per metre. */ freq?: number; /** Of the pattern, in metres. */ relief?: number; /** What shows under paint, in grain, in hollows. */ under?: string; underMetal?: number; /** How uneven a gloss is. */ wave?: number; brush?: number; pores?: number; sheen?: number; wear?: number; spec?: number }
const LOOKS: Record<string, Look> = {
  steel: { kind: 2, color: '#b4b8bd', rough: 0.3, brush: 0.35, under: '#4a4642' }, chrome: { kind: 2, color: '#e9ebee', rough: 0.05, brush: 0, under: '#6b6a68', wear: 0.12 }, nickel: { kind: 2, color: '#d2cabd', rough: 0.14, brush: 0.04, under: '#5a5246' }, silver: { kind: 2, color: '#ece8e0', rough: 0.13, brush: 0, under: '#3b342e' },
  gold: { kind: 2, color: '#e8bd62', rough: 0.16, brush: 0, under: '#6e4a1c' }, brass: { kind: 2, color: '#d2a552', rough: 0.2, brush: 0.12, under: '#4e3313' }, copper: { kind: 2, color: '#d88b63', rough: 0.24, brush: 0.12, under: '#4a2418' }, bronze: { kind: 2, color: '#9f7845', rough: 0.34, brush: 0.1, under: '#2e2415' },
  aluminium: { kind: 2, color: '#cfd2d5', rough: 0.36, brush: 0.6, under: '#77787a' }, pewter: { kind: 2, color: '#94979a', rough: 0.44, brush: 0.1, under: '#3a3b3c' }, gunmetal: { kind: 2, color: '#4a4e55', rough: 0.36, brush: 0.2, under: '#1c1d20' }, zinc: { kind: 2, color: '#a9afb3', rough: 0.5, brush: 0.05, under: '#6d7275' },
  iron: { kind: 0, color: '#26272a', rough: 0.5, metal: 0.55, freq: 900, relief: 0.00011, under: '#4d3427', underMetal: 0.1, wave: 0.6, wear: 0.2 }, rust: { kind: 0, color: '#7a4427', rough: 0.92, metal: 0.05, freq: 700, relief: 0.0004, under: '#3a2118', wave: 1, wear: 0.8 },
  enamel: { kind: 0, color: '#e9e6dc', rough: 0.13, under: '#2b2320', underMetal: 0.4, wave: 0.8 }, paint: { kind: 0, color: '#3c5a4a', rough: 0.3, coat: 0.6, coatRough: 0.12, under: '#8b8c8c', underMetal: 1, wave: 0.35 }, lacquer: { kind: 0, color: '#0d0d0f', rough: 0.35, coat: 1, coatRough: 0.04, under: '#8a6a3c', underMetal: 0.9, wave: 0.25 },
  matt: { kind: 0, color: '#2a2b2d', rough: 0.72, freq: 2600, relief: 0.00002, under: '#8b8c8c', underMetal: 1, wave: 0.2 }, crinkle: { kind: 0, color: '#1b1c1e', rough: 0.5, freq: 900, relief: 0.00016, under: '#8b8c8c', underMetal: 1, wave: 0.2 }, hammered: { kind: 0, color: '#59666b', rough: 0.3, metal: 0.45, freq: 260, relief: 0.0002, under: '#8b8c8c', underMetal: 1, wave: 0.3 },
  carpaint: { kind: 0, color: '#8b979e', rough: 0.42, metal: 0.12, coat: 0.6, coatRough: 0.03, under: '#8d6a55', wave: 0.1, wear: 0, spec: 0.08 },
  bakelite: { kind: 0, color: '#1d1310', rough: 0.17, under: '#3a2216', wave: 0.5 }, plastic: { kind: 0, color: '#dcdad4', rough: 0.34, freq: 2400, relief: 0.000012, wave: 0.3, wear: 0.12 }, ivory: { kind: 0, color: '#ebe0c4', rough: 0.28, wave: 0.4 }, rubber: { kind: 0, color: '#161617', rough: 0.78, freq: 1800, relief: 0.00003, under: '#77736b', wave: 0.2, spec: 0.6 },
  porcelain: { kind: 0, color: '#f1eee7', rough: 0.09, wave: 1, wear: 0.1 }, stoneware: { kind: 0, color: '#8f8472', rough: 0.4, freq: 1500, relief: 0.00004, under: '#5b4a38', wave: 1.4 }, terracotta: { kind: 0, color: '#b3633f', rough: 0.86, freq: 1300, relief: 0.00008, wave: 1 }, marble: { kind: 0, color: '#e6e3dc', rough: 0.16, wave: 0.2 }, slate: { kind: 0, color: '#3a3f44', rough: 0.7, freq: 500, relief: 0.0001, wave: 0.8 },
  cork: { kind: 0, color: '#b98a58', rough: 0.9, freq: 520, relief: 0.0004, under: '#5a3a20', wear: 0.6 }, paper: { kind: 0, color: '#ece4d2', rough: 0.9, freq: 1500, relief: 0.00002 }, card: { kind: 0, color: '#c5a77c', rough: 0.9, freq: 900, relief: 0.00003 }, wax: { kind: 0, color: '#efe3c4', rough: 0.42, wave: 1.5 }, felt: { kind: 0, color: '#2f5a43', rough: 1, freq: 2600, relief: 0.0001, sheen: 0.5, spec: 0.2 },
  oak: { kind: 1, color: '#b98a55', under: '#7a5128', rough: 0.5, coat: 0.35, coatRough: 0.28, freq: 330, pores: 1 }, walnut: { kind: 1, color: '#7b5133', under: '#321c10', rough: 0.46, coat: 0.45, coatRough: 0.16, freq: 300, pores: 0.7 }, mahogany: { kind: 1, color: '#7d4229', under: '#3d1a10', rough: 0.42, coat: 0.8, coatRough: 0.1, freq: 230, pores: 0.6 }, pine: { kind: 1, color: '#d9b27a', under: '#b07a3e', rough: 0.6, coat: 0.2, coatRough: 0.35, freq: 220, pores: 0 },
  beech: { kind: 1, color: '#d3a878', under: '#b3834f', rough: 0.5, coat: 0.3, coatRough: 0.25, freq: 420, pores: 0.25 }, ebony: { kind: 1, color: '#2a201b', under: '#0c0807', rough: 0.36, coat: 0.6, coatRough: 0.12, freq: 260, pores: 0.4 }, rosewood: { kind: 1, color: '#6d3322', under: '#1d0a08', rough: 0.4, coat: 0.8, coatRough: 0.1, freq: 150, pores: 0.5 }, teak: { kind: 1, color: '#a8743f', under: '#6b3f1c', rough: 0.6, coat: 0.15, coatRough: 0.4, freq: 300, pores: 0.7 }, driftwood: { kind: 1, color: '#a49a8b', under: '#6a6157', rough: 0.88, freq: 220, pores: 1, relief: 0.0006 }, bark: { kind: 1, color: '#6d5644', under: '#2b201a', rough: 0.95, freq: 80, pores: 1, relief: 0.0026, spec: 0.3 },
  grillecloth: { kind: 4, color: '#5e422b', rough: 0.95, freq: 1250, relief: 0.00018, under: '#c29a55', spec: 0.3 },
  leather: { kind: 3, color: '#7a4526', rough: 0.5, freq: 620, relief: 0.00016, under: '#c08a5a', coat: 0.15, coatRough: 0.4 }, leatherette: { kind: 3, color: '#1a1a1b', rough: 0.5, freq: 900, relief: 0.00022, under: '#4a4643' }, suede: { kind: 0, color: '#8a6243', rough: 1, freq: 2200, relief: 0.00006, sheen: 0.6, spec: 0.2 },
  bread: { kind: 0, color: '#b06a2c', rough: 0.72, freq: 260, relief: 0.0005, under: '#e3c088', wave: 2.6, wear: 0.42, spec: 0.35 }, cake: { kind: 0, color: '#d9a55c', rough: 0.95, freq: 420, relief: 0.0007, under: '#e9cb8d', wave: 1.4, spec: 0.2 }, icing: { kind: 0, color: '#f4e9dc', rough: 0.5, wave: 0.6, wear: 0 }, fruit: { kind: 0, color: '#b3261c', rough: 0.3, freq: 700, relief: 0.00001, under: '#d8a53a', wave: 2.4, wear: 0.05 }, straw: { kind: 0, color: '#cbb074', rough: 0.9, freq: 500, relief: 0.00005, wave: 1, spec: 0.3 }, wicker: { kind: 4, color: '#b98a50', rough: 0.8, freq: 210, relief: 0.0012, under: '#6b4420', wave: 1, spec: 0.4 },
  cloth: { kind: 4, color: '#5b6470', rough: 0.95, freq: 1500, relief: 0.00016, wave: 0.4, sheen: 0.25, spec: 0.3 }, canvas: { kind: 4, color: '#b9ae93', rough: 0.95, freq: 1100, relief: 0.0002, wave: 0.25, spec: 0.3 }, velvet: { kind: 0, color: '#5a1420', rough: 1, freq: 2400, relief: 0.00004, sheen: 1, spec: 0.15 }, braid: { kind: 4, color: '#4a2f1e', rough: 0.85, freq: 900, relief: 0.0003, brush: 1, under: '#b8925a', spec: 0.4 }, rope: { kind: 4, color: '#b79a6a', rough: 0.95, freq: 700, relief: 0.0004, brush: 1, spec: 0.2 },
};
export const STUFFS = Object.keys(LOOKS);
/** What each is also called. */
const LIKE: Record<string, string> = { metal: 'steel', stainless: 'steel', aluminum: 'aluminium', tin: 'pewter', lead: 'pewter', zink: 'zinc', spruce: 'pine', fir: 'pine', larch: 'pine', poplar: 'pine', hickory: 'beech', elm: 'oak', chestnut: 'oak', willow: 'beech', pearwood: 'beech', yew: 'mahogany', sapele: 'mahogany', olivewood: 'walnut', 'mother-of-pearl': 'porcelain', galvanised: 'zinc', galvanized: 'zinc', 'cast-iron': 'iron', castiron: 'iron', wrought: 'iron', wood: 'oak', timber: 'oak', ash: 'beech', maple: 'beech', birch: 'beech', cherry: 'mahogany', cedar: 'mahogany', plywood: 'pine', bamboo: 'pine', weathered: 'driftwood', ceramic: 'porcelain', china: 'porcelain', glaze: 'porcelain', glazed: 'porcelain', earthenware: 'terracotta', clay: 'terracotta', pottery: 'stoneware', stone: 'slate', granite: 'slate', painted: 'paint', gloss: 'paint', varnish: 'lacquer', japanned: 'lacquer', piano: 'lacquer', vitreous: 'enamel', enameled: 'enamel', enamelled: 'enamel', powder: 'matt', matte: 'matt', wrinkle: 'crinkle', crackle: 'crinkle', hammertone: 'hammered', ebonite: 'bakelite', celluloid: 'ivory', bone: 'ivory', resin: 'plastic', nylon: 'plastic', acrylic: 'plastic', tyre: 'rubber', tire: 'rubber', gutta: 'rubber', hide: 'leather', calf: 'leather', vulcanite: 'leatherette', leathercloth: 'leatherette', skai: 'leatherette', fabric: 'cloth', textile: 'cloth', wool: 'cloth', linen: 'canvas', cotton: 'canvas', silk: 'velvet', cane: 'wicker', basket: 'wicker', basketwork: 'wicker', rattan: 'wicker', hay: 'straw', reed: 'straw', bristle: 'straw', loaf: 'bread', crust: 'bread', pastry: 'bread', biscuit: 'bread', sponge: 'cake', wafer: 'bread', waffle: 'bread', cookie: 'bread', dough: 'bread', rush: 'wicker', seagrass: 'wicker', horsehair: 'cloth', pernambuco: 'rosewood', skin: 'wax', limestone: 'stoneware', sandstone: 'stoneware', concrete: 'stoneware', cement: 'stoneware', plaster: 'stoneware', stucco: 'stoneware', chalk: 'stoneware', gypsum: 'stoneware', frosting: 'icing', apple: 'fruit', pear: 'fruit', tomato: 'fruit', raffia: 'rope', jute: 'rope', twine: 'rope', cardboard: 'card', parchment: 'paper', cord: 'braid', string: 'rope', hemp: 'rope', cotta: 'terracotta', metallic: 'carpaint', 'car-paint': 'carpaint' };
const SHADES: Record<string, string> = { oxide: '#7f3626', wafer: '#d3a25e', horsehair: '#e6dcc4', pernambuco: '#7a3a1c', skin: '#d8a688', limestone: '#cbc1ab', sandstone: '#c7a777', concrete: '#a09e97', cement: '#a09e97', plaster: '#e9e3d6', stucco: '#e4dac6', chalk: '#efece2', gypsum: '#e9e3d6', cream: '#ece0c2', ivory: '#ebe2c8', burgundy: '#5a1420', oxblood: '#4a1214', bordeaux: '#5a1420', racing: '#12382a', petrol: '#1f4a55', mint: '#a9cdb8', sage: '#8a9a7c', mustard: '#c0922e', rust: '#8a4322', sand: '#cdb68c', charcoal: '#2c2d30', tan: '#b07a48', cognac: '#93501f', honey: '#c08a3e', navy: '#1a2744', sky: '#8fb6cf', brick: '#8c3f2b', bottle: '#1d3b2a', red: '#a8201c', green: '#2f5d3a', blue: '#254a7c', yellow: '#dcae2c', orange: '#cc5f1c', white: '#eceae4', black: '#131314', grey: '#7d8083', gray: '#7d8083', brown: '#5a3a24', pink: '#d99a9f', turquoise: '#3f9a9a', teal: '#1f5f63', purple: '#4a2f5c', straw: '#cdb06a', cane: '#c79a5a', wicker: '#b98a50', amber: '#c9781e', gold: '#c99a3f', silver: '#c4c6c8', copper: '#b46a42', coffee: '#4a3022', chocolate: '#3f2618', caramel: '#a8642c', olive: '#5e6338', lime: '#8fae3c', coral: '#d9705c', plum: '#4c2438', lavender: '#a79ac4', peach: '#e3b08c', graphite: '#3b3d40', slate: '#4b545c', stone: '#a8a196', egg: '#a8c4b4', cobalt: '#1f4a8c', sapphire: '#1d3f7c', emerald: '#1f6b4a', ruby: '#7c1420', scarlet: '#b0241c', cherry: '#8c1c24', wine: '#561a26', forest: '#24462e', seafoam: '#9cc4b0', ochre: '#b98a3a', terracotta: '#b3633f', pistachio: '#a9c08a', lemon: '#e0cf5c', pearl: '#e4e0d6', smoke: '#8d9194', steel: '#8a939a', gunmetal: '#4a4e55' };
const WEAR: Record<string, number> = { new: 0, pristine: 0, clean: 0.05, polished: 0.1, used: 0.4, worn: 0.6, old: 0.62, aged: 0.6, antique: 0.6, vintage: 0.45, tarnished: 0.75, patinated: 0.7, battered: 0.9, chipped: 0.85, scratched: 0.7, dirty: 0.7, rusty: 0.85, weathered: 0.8 }, FINISH: Record<string, number> = { polished: 0.45, glossy: 0.5, shiny: 0.45, mirror: 0.25, satin: 1.35, brushed: 1.2, matt: 1.9, matte: 1.9, dull: 1.8, rough: 2.2, raw: 1.8, oiled: 1.3 };
/** A name half said is that name: "cornflower" is cornflowerblue. */
const named = (w: string): string | null => (w in SHADES || w in THREE.Color.NAMES ? w : w.length > 3 ? Object.keys(THREE.Color.NAMES).find(k => k.startsWith(w)) ?? null : null);
const PLAIN = new Set(['red', 'green', 'blue', 'yellow', 'orange', 'white', 'black', 'grey', 'gray', 'brown', 'pink', 'purple']);
/** One colour from the words for it: "grey blue" lies between the two, "navy blue" is navy, "pale" and "dark" go to white and to black. */
function shaded(words: string[], pale: boolean, dark: boolean): THREE.Color | undefined { const own = words.filter(w => !PLAIN.has(w)), l = (own.length ? own.slice(-1) : words.slice(-2)).map(w => new THREE.Color(SHADES[w] ?? w)); if (!l.length) return undefined; const c = l.length > 1 ? l[0].lerp(l[1], 0.5) : l[0]; if (dark) c.multiplyScalar(0.45); if (pale) c.lerp(new THREE.Color('#ffffff'), 0.36); return c; }
/** Words that mean one colour to who names a paint and another to who names a cloth, and pairs that are no mixture. */
const CLOTH: Record<string, string> = { khaki: '#b0a07a', beige: '#d3c3a2', maroon: '#5f1a22', denim: '#3f5878', indigo: '#28304f', camel: '#b98d57', 'light blue': '#a9c3dc', 'pale blue': '#bcd0e0', 'light green': '#b3cdad', 'light brown': '#a5825e', 'light pink': '#eac5cb', 'light yellow': '#eedf9f', 'off white': '#ece6d8', 'dark grey': '#3d4046', 'dark gray': '#3d4046', 'dark brown': '#3a261a' };
/** A colour said in words alone, as clothes and hair have it: "dark green", "navy blue", "a pale dusty pink", "#7a2c2a". Nothing where no word is a colour. */
export function hueOf(text: string): THREE.Color | undefined {
  const t = text.trim().toLowerCase(); if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(t) || /^(rgb|hsl)a?\(/.test(t)) return new THREE.Color(t); if (/^[0-9a-f]{6}$/.test(t)) return new THREE.Color(`#${t}`); const words = t.replace(/([a-z])(blue|green|red|gr[ae]y|brown|pink|yellow|orange|purple|white)\b/g, (m, a: string, b: string) => (t in THREE.Color.NAMES || /^(dark|light)$/.test(m.slice(0, -b.length)) || !(m.slice(0, -b.length) in SHADES) ? m : `${a} ${b}`)).split(/[^a-z]+/).filter(Boolean);
  const known = CLOTH[words.join(' ')] ?? (words.length < 3 && words.some(w => w in CLOTH) && !words.some(w => /^(dark|light|pale|deep)$/.test(w)) ? CLOTH[words.find(w => w in CLOTH)!] : undefined); if (known) return new THREE.Color(known); const own = words.join(''); if (!(words[words.length - 1] in SHADES) && own in THREE.Color.NAMES) return new THREE.Color(own); return shaded(words.filter(w => !/^(dark|deep|light|pale|and|with|the|very)$/.test(w)).map(named).filter((w): w is string => !!w), words.some(w => w === 'pale' || w === 'light'), words.some(w => w === 'dark' || w === 'deep'));
}
export const GLASS = new Set(['glass', 'crystal', 'lens', 'perspex', 'plexiglass']);
export type StuffSpec = string | THREE.Material | { material?: string; color?: string | number; colour?: string | number; wear?: number; finish?: string; rough?: number };
export interface Stuff { key: string; material: THREE.Material; /** The tint its vertices carry when nothing else is said. */ color: THREE.Color; turned: boolean; glass: boolean; name: string }

/** What was asked for, put together from the words: "worn dark green enamel" is a kind, a colour and an age. */
/** A three.js material a program made itself, said in our words: what it is like is kept, and it gets the grain and the wear of its kind. */
const asWords = (m: THREE.MeshPhysicalMaterial): StuffSpec => { const r = m.roughness ?? 0.6, clear = (m.transmission ?? 0) > 0.3 || (m.transparent && m.opacity < 0.7); return { material: clear ? (r > 0.3 ? 'frosted glass' : 'glass') : (m.metalness ?? 0) > 0.5 ? 'steel' : (m.sheen ?? 0) > 0 ? 'velvet' : (m.clearcoat ?? 0) > 0.6 ? 'lacquer' : r < 0.3 ? 'enamel' : r < 0.62 ? 'plastic' : 'matt', color: `#${m.color?.getHexString() ?? '888888'}`, rough: clear ? undefined : r }; };
export function read(where: string, given: StuffSpec | undefined, d: string): { name: string; color?: THREE.Color; /** What lies in the hollows of a metal and over what is worn of it, where that was said. */ under?: THREE.Color; wear?: number; gloss: number; frost: number } {
  const own = given as { isMaterial?: boolean; material?: unknown } | undefined; if (own && typeof own === 'object' && own.isMaterial) given = asWords(given as THREE.MeshPhysicalMaterial); else if (own && typeof own === 'object' && (own.material as { isMaterial?: boolean } | undefined)?.isMaterial) given = { ...(asWords(own.material as THREE.MeshPhysicalMaterial) as object), ...Object.fromEntries(Object.entries(own).filter(([k, v]) => k !== 'material' && v !== undefined)) } as StuffSpec;
  const o = (typeof given === 'object' && given ? given : { material: given as string | undefined }) as { material?: string; color?: string | number; colour?: string | number; wear?: number; finish?: string; rough?: number }, text = String(o.material ?? d).toLowerCase(), words = text.split(/[^a-z0-9#]+/).filter(Boolean); let name = '', shade: string | undefined, wear = o.wear, gloss = 1, frost = 0, dark = 1; const shades: string[] = [];
  const unknown: string[] = []; for (const w of [...words, ...(o.finish ? String(o.finish).toLowerCase().split(/[^a-z]+/) : [])]) {
    if (GLASS.has(w)) { name = 'glass'; continue; } if (w === 'frosted' || w === 'milk' || w === 'opal' || w === 'etched') { frost = w === 'frosted' || w === 'etched' ? 0.55 : 0.9; name ||= 'glass'; continue; } if (w === 'clear' || w === 'smoked') { if (w === 'smoked') shade = '#5a5048'; continue; }
    if (w in WEAR) wear ??= WEAR[w]; if (w in FINISH) { gloss *= FINISH[w]; if (w === 'matt' || w === 'matte' || w === 'hammered') { if (!name) name = 'matt'; } continue; } if (w in WEAR) { if (w === 'rusty') name ||= 'iron'; continue; }
    const kind = w in LOOKS ? w : LIKE[w]; if (kind && !(name && name !== 'matt' && (w === 'rust' || w === 'ivory' || w === 'cherry' || w === 'paint'))) { if (name && name !== 'matt' && name !== kind && w in SHADES) { shades.push(w); continue; } if (name === 'carpaint' && kind !== 'carpaint') continue; name = kind; continue; }
    if (w === 'dark' || w === 'deep') { dark = 0.55; continue; } if (w === 'light' || w === 'pale') { dark = 1.5; continue; } if (/^#?[0-9a-f]{6}$/.test(w)) { shade = `#${w.replace('#', '')}`; continue; } const c = named(w); if (c) { shades.push(c); continue; } if (!/^(and|with|the|in|of|a|very|slightly|colou?r(ed)?|duck|finish|real|solid|fine|bright|soft|warm|cool|rich|muted|medium|vivid|royal|classic|vintage|two|tone)$/.test(w)) unknown.push(w);
  }
  if (!name) { const like = unknown.map(w => nearest(w, STUFFS)).find(Boolean); const own0 = d.toLowerCase().split(/[^a-z-]+/).reverse().map(w => (w in LOOKS ? w : LIKE[w])).find(Boolean), tinted = !!shade || shades.length > 0; name = like ?? (tinted ? (own0 && LOOKS[own0].kind !== 1 && LOOKS[own0].kind !== 2 ? own0 : 'paint') : ''); if (tinted) unknown.length = 0; /* a colour alone is that colour of what the part is of anyway */ if (!name || unknown.length && !like) { name ||= d.split(' ').pop()!; if (!(name in LOOKS) && name !== 'glass') name = LIKE[name] ?? 'paint'; if (unknown.length) mended(`${where}: there is no material "${text.slice(0, 40)}"; ${name} is used (there are ${STUFFS.join(', ')} and glass; a colour, new, worn, polished, brushed, matt go before it)`); } }
  const said = o.color ?? o.colour, color = said !== undefined ? colour(where, said, '#888888') : shade ? new THREE.Color(shade) : shades.length ? shaded(shades, dark > 1, dark < 1) : dark !== 1 && name !== 'glass' ? new THREE.Color(LOOKS[name].color).multiplyScalar(dark) : undefined;
  if (color && said !== undefined && TONED.has(name)) { const is = beside(name, color); if (is === 'patina') return { name, under: color, wear: Math.max(wear ?? 0.7, 0.7), gloss, frost }; if (is === 'paint') name = 'paint'; } else if (color && colouredMetal(name, color)) name = 'paint';
  return { name, color, wear, gloss: typeof o.rough === 'number' ? o.rough / (LOOKS[name]?.rough ?? 0.05) : gloss, frost };
}
/** Metals that have a colour of their own. */
const TONED = new Set(['brass', 'copper', 'bronze', 'gold', 'silver', 'nickel', 'chrome', 'pewter']);
/** What a colour said beside such a metal is: "aged brass, #5a4f47" is brass with that on it, "copper, #b87333" is copper, and only a clear colour of another hue is paint over it. */
function beside(name: string, c: THREE.Color): 'tone' | 'patina' | 'paint' {
  const a = c.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace), b = new THREE.Color(LOOKS[name].color).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace), d = Math.abs(a.h - b.h), far = Math.min(d, 1 - d), pale = b.s < 0.35 && b.l > 0.5;
  if (pale ? a.s < 0.2 && a.l > 0.62 * b.l : far < 0.045 && a.s > 0.6 * b.s && a.l > 0.6 * b.l) return 'tone'; if (!pale && a.l > 0.9) return 'paint'; const verdigris = !pale && a.h > 0.36 && a.h < 0.55 && a.s < 0.5; return !verdigris && a.s > (pale ? 0.36 : 0.45) && a.l > 0.12 && a.l < 0.92 && far > (pale ? 0 : 0.045) ? 'paint' : 'patina';
}
/** Green steel is painted steel: a metal in a colour that no such metal has by itself. A paler or a darker steel is still steel, and gold may be red. */
function colouredMetal(name: string, c: THREE.Color): boolean { if (LOOKS[name]?.kind !== 2) return false; const a = c.getHSL({ h: 0, s: 0, l: 0 }), b = new THREE.Color(LOOKS[name].color).getHSL({ h: 0, s: 0, l: 0 }), d = Math.abs(a.h - b.h), far = Math.min(d, 1 - d); return a.s > 0.3 && a.l > 0.03 && a.l < 0.93 && (b.s < 0.15 || far > 0.08); }
/** A colour however it was said; a middle grey, and a word about it, when it is none. */
export function colour(where: string, c: unknown, d: string): THREE.Color {
  if (c === undefined || c === null) return new THREE.Color(d); if (typeof c === 'number' && Number.isFinite(c)) return new THREE.Color(c); if ((c as THREE.Color)?.isColor) return (c as THREE.Color).clone(); const t = String(c).trim().toLowerCase(); if (t in SHADES) return new THREE.Color(SHADES[t]);
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(t) || t.replace(/\s/g, '') in THREE.Color.NAMES || /^(rgb|hsl)\(/.test(t)) return new THREE.Color(t.replace(/\s/g, '')); if (/^[0-9a-f]{6}$/.test(t)) return new THREE.Color(`#${t}`); const words = t.split(/[^a-z]+/).filter(Boolean), hit = shaded(words.map(named).filter((w): w is string => !!w), words.includes('light') || words.includes('pale'), words.includes('dark') || words.includes('deep')); if (hit) return hit;
  mended(`${where}: "${t.slice(0, 24)}" is no colour (one is '#8a5a3c'); ${d} is used`); return new THREE.Color(d);
}

const NOISE = /* glsl */`
varying vec4 vSkin; varying vec2 vMet; varying vec3 vObj;
uniform vec4 uA, uC, uD; uniform vec3 uB;
struct ArmK { vec3 col; float rough, metal, coat; };
float aH3(vec3 p) { p = fract(p * vec3(.1031, .11369, .13787)); p += dot(p, p.yxz + 19.19); return fract((p.x + p.y) * p.z); }
vec3 aV3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float aN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(aH3(i), aH3(i + vec3(1,0,0)), f.x), mix(aH3(i + vec3(0,1,0)), aH3(i + vec3(1,1,0)), f.x), f.y), mix(mix(aH3(i + vec3(0,0,1)), aH3(i + vec3(1,0,1)), f.x), mix(aH3(i + vec3(0,1,1)), aH3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float aF(vec3 p) { return .533 * aN(p) + .267 * aN(p * 2.03 + 7.1) + .133 * aN(p * 4.1 + 3.3) + .067 * aN(p * 8.2 + 1.7); }
/** How much of a pattern this fine can still be seen: what is finer than a pixel goes over to its mean, and does not glitter. */
float aS(float px, float f) { return 1. - smoothstep(.22, .75, px * f); }
vec2 aW(vec3 p) { vec3 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 g = vec3(float(x), float(y), float(z)), o = g + aV3(i + g) * .9 - f; float d = dot(o, o); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(vec2(a, b)); }
/** The same, each step of it only while it can be seen: from ten metres off, ripples of three millimetres are stripes and not a surface. */
float aFs(vec3 p, float f, float px) { return .533 * aS(px, f) * aN(p * f) + .267 * aS(px, f * 2.03) * aN(p * f * 2.03 + 7.1) + .133 * aS(px, f * 4.1) * aN(p * f * 4.1 + 3.3) + .067 * aS(px, f * 8.2) * aN(p * f * 8.2 + 1.7); }
float armChip(vec3 p, float e, float px) { return aS(px, 55.) * smoothstep(0., .05, max(0., e) * .95 + .62 * aF(p * 70. + 5.) + .3 * aF(p * 330.) + .16 * aN(p * 900.) - (1.62 - .7 * uA.z)) * step(.02, uA.z); }
`;
/** The height of the pattern, and what it does to colour and gloss, for each kind. */
const KINDS: string[] = [
  /* smooth */ `
float armH(vec3 p, float e, float px) { float s = aS(px, uA.x), h = uC.x * .00009 * aFs(p, 38., px); if (uA.y > 0.) h += uA.y * s * (.65 * aN(p * uA.x) + .35 * aN(p * uA.x * 2.3 + 4.)); return h - (uC.y > 0. ? armChip(p, e, px) * .00012 * aS(px, 900.) : 0.); }
void armLook(vec3 p, float e, float px, inout ArmK k) {
  float slow = aF(p * 9. + 2.), w = uA.z; k.col *= .955 + .09 * slow; if (uA.y > .00005) k.col *= 1. - .3 * aS(px, uA.x) * (.5 - aN(p * uA.x)) * min(1., uA.y * 3000.);
  float grime = clamp(-e * .9 + (aF(p * 60. + 11.) - .5) * 1.1, 0., 1.) * min(1., w * 1.4); k.col = mix(k.col, k.col * .35 + vec3(.022, .017, .012), grime * .75); k.rough = mix(k.rough, .8, grime * .55);
  k.rough = clamp(k.rough + (aF(p * 23. + 31.) - .45) * (.05 + .3 * w) * (1. - .5 * k.rough), .03, 1.);
  k.col = mix(k.col, mix(k.col, vec3(dot(k.col, vec3(.33))) * 1.25 + .05, .5), clamp(e, 0., 1.) * w * .35 * (1. - k.metal));
  if (uC.y > 0.) { float c = armChip(p, e, px); k.col = mix(k.col, uB * (.7 + .6 * aN(p * 300.)), c); k.metal = mix(k.metal, uC.z, c); k.rough = mix(k.rough, .48, c); k.coat *= 1. - c; }
}`,
  /* wood */ `
void armGrain(vec3 p, float px, out float ring, out float fib, out float pore) {
  vec3 q = p + uC.xyz; float wander = aF(vec3(q.x * 2.6, q.yz * 4.)); vec2 c = (q.yz + vec2(.05, -.075) + (vec2(wander, aF(vec3(q.x * 3.7 + 9., q.yz * 4.))) - .5) * vec2(.05, .075)) * vec2(1., .62); float r = length(c) * uA.x * (.8 + .4 * aN(vec3(q.x * .7, q.yz * 9.))) + (aF(vec3(q.x * 9., q.yz * 40.)) - .5) * 1.3, w = fract(r), dark = .55 + .45 * aH3(vec3(floor(r), 3., 7.));
  float s = aS(px, uA.x); ring = mix(.42, smoothstep(.1, .8, w) * (1. - smoothstep(.88, 1., w)) * dark, s);
  float f = aS(px, 1100.); fib = mix(.5, .6 * aN(vec3(q.x * 16., q.yz * 1100.)) + .4 * aN(vec3(q.x * 40., q.yz * 2300.)), f); fib = mix(fib, aN(vec3(q.x * 5., q.yz * 320.)), .4);
  pore = uC.w * aS(px, 1700.) * smoothstep(.7, .84, aN(vec3(q.x * 75., q.yz * 1700.))) * (.35 + .65 * ring);
}
float armH(vec3 p, float e, float px) { float r, f, o; armGrain(p, px, r, f, o); return uA.y * ((f - .5) * .5 - .9 * o + .25 * r); }
void armLook(vec3 p, float e, float px, inout ArmK k) {
  float r, f, o; armGrain(p, px, r, f, o); vec3 lit = k.col, dk = uB * (k.col / max(vec3(.004), uD.yzw)); float t = clamp(r * .4 + (f - .5) * .66 + .12, 0., 1.);
  k.col = mix(lit, dk, t); k.col *= 1. - .62 * o; k.col *= .9 + .2 * aF(vec3(p.x * 9., p.yz * 24.) + uC.xyz * 3.); float w = uA.z;
  float rub = clamp(e, 0., 1.) * w * smoothstep(.3, .7, aF(p * 70.)); k.col = mix(k.col, lit * 1.25 + .02, rub * .55); float grime = clamp(-e + (aF(p * 40. + 3.) - .5), 0., 1.) * w; k.col *= 1. - .6 * grime;
  k.rough = clamp(k.rough + .12 * (f - .5) + .2 * w * (aF(p * 21.) - .4), .06, 1.); k.coat *= 1. - .85 * rub; k.coat *= 1. - .5 * o;
}`,
  /* metal */ `
float armH(vec3 p, float e, float px) { float s = aS(px, 2600.); return .0000035 * uC.x * s * aN(vec3(p.x * 60., p.yz * 2600.)) + .00003 * uC.w * aFs(p, 30., px); }
void armLook(vec3 p, float e, float px, inout ArmK k) {
  float w = uA.z, slow = aF(p * 14. + 3.), fine = aF(p * 90. + 8.);
  // Old in the hollows, bright where hands and cloths go.
  float old = clamp(-e * 1.1 + (fine - .5) * 1.0 + (slow - .5) * .9 - .12 + w * .35 + max(0., w - .45) * 1.15, 0., 1.) * min(1., w * 1.5); k.col = mix(k.col, uB, old * .86); k.rough = mix(k.rough, .62, old * .8); k.metal = mix(k.metal, .35, old * .7);
  k.col *= mix(vec3(1.), vec3(.86, .78, .7), smoothstep(.45, .75, slow) * w * .7 * uC.y); float rub = clamp(e, 0., 1.) * min(1., w * 1.6); k.col = mix(k.col, min(vec3(1.), k.col * 1.22 + .03), rub * .6); k.rough *= 1. - .4 * rub;
  float streak = mix(.5, .55 * aN(vec3(p.x * 9., p.yz * 420.)) + .45 * aN(vec3(p.x * 30., p.yz * 1500.)), aS(px, 900.) * .7 + .3); k.rough = clamp(k.rough + uC.x * .3 * (streak - .5) + (fine - .45) * (.05 + .22 * w), .035, 1.); k.col *= 1. + uC.x * .14 * (streak - .5);
}`,
  /* leather */ `
float armH(vec3 p, float e, float px) { float s = aS(px, uA.x); vec2 c = aW(p * uA.x + .35 * aN(p * uA.x * .4)); return uA.y * (s * smoothstep(0., .42, c.y - c.x) + 1.6 * aFs(p, 55., px)); }
void armLook(vec3 p, float e, float px, inout ArmK k) {
  float w = uA.z, s = aS(px, uA.x); vec2 c = aW(p * uA.x + .35 * aN(p * uA.x * .4)); float t = mix(.8, smoothstep(0., .42, c.y - c.x), s); k.col *= .62 + .4 * t; k.col *= .84 + .32 * aF(p * 17. + 4.);
  float rub = clamp(e * 1.1 + (aF(p * 48.) - .5) * .8, 0., 1.) * min(1., w * 1.5); k.col = mix(k.col, mix(uB, k.col * 2.1 + .012, .72), rub * .5); k.col *= 1. - .55 * clamp(-e, 0., 1.); k.rough = clamp(k.rough + .16 * (1. - t) + .25 * w * (aF(p * 26. + 5.) - .45) - .1 * rub, .2, 1.);
}`,
  /* woven */ `
vec3 armWeave(float px) { vec2 q = vMet; if (uC.x > .5) q = vec2(q.x + q.y, q.x - q.y) * .7071; q *= uA.x; vec2 c = floor(q), f = fract(q); float over = mod(c.x + c.y, 2.), a = sin(3.14159 * f.x), b = sin(3.14159 * f.y); float h = over > .5 ? a * (.55 + .45 * b) : b * (.55 + .45 * a); return vec3(h, over, aH3(vec3(over > .5 ? c.x : c.y, over, 5.))); }
float armH(vec3 p, float e, float px) { return uA.y * aS(px, uA.x) * armWeave(px).x; }
void armLook(vec3 p, float e, float px, inout ArmK k) { vec3 w = armWeave(px); float s = aS(px, uA.x); if (uC.y > 0.) k.col = mix(k.col, uB, step(1. - uC.y, w.z) * (.35 + .65 * s)); k.col *= mix(.78, .5 + .55 * w.x, s) * (.92 + .16 * w.z) * (.93 + .14 * aF(p * 20.)); }`,
];
/** All of them in one shader, picked by a number: the driver takes a quarter of a second over each shader it has not seen, and a vehicle has a dozen kinds of stuff. */
const ALL = `${KINDS.map((k, i) => k.replace('float armH(', `float armH${i}(`).replace('void armLook(', `void armLook${i}(`)).join('')}
uniform float uK;
float armH(vec3 p, float e, float px) { return ${KINDS.map((_, i) => (i < KINDS.length - 1 ? `uK < ${i}.5 ? armH${i}(p, e, px) : ` : `armH${i}(p, e, px)`)).join('')}; }
void armLook(vec3 p, float e, float px, inout ArmK k) { ${KINDS.map((_, i) => `${i ? 'else ' : ''}${i < KINDS.length - 1 ? `if (uK < ${i}.5) ` : ''}armLook${i}(p, e, px, k);`).join(' ')} }
`;
const once = new Map<string, THREE.Material>();
let count = 0;
/** The material for a kind of stuff; asked for twice, the same one. */
export function stuffs(where: string, given: StuffSpec | undefined, d: string, seed: number, dirt?: { amount: number; to: number }, age?: number, shade = 1): Stuff {
  const q = read(where, given, d); if (q.name === 'glass') { const g = glass(q.color ?? new THREE.Color('#ffffff'), q.frost); return { key: g.name, material: g, color: new THREE.Color(1, 1, 1), turned: false, glass: true, name: 'glass' }; }
  const L = LOOKS[q.name], wear = clampN(q.wear ?? (age !== undefined ? age * (L.wear !== undefined && L.wear < 0.2 ? 0.6 : 1) : L.wear ?? 0.28), 0, 1), rough = clampN(L.rough * q.gloss, 0.03, 1), color = q.color ?? new THREE.Color(L.color), key = [q.name, rough.toFixed(3), wear.toFixed(2), dirt ? `${dirt.amount.toFixed(2)}-${dirt.to.toFixed(2)}` : '', q.under ? q.under.getHexString() : '', shade < 1 ? shade.toFixed(2) : ''].join('|'), had = once.get(key); if (had) return { key, material: had, color, turned: L.kind === 2, glass: false, name: q.name };
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: rough, metalness: L.metal ?? (L.kind === 2 ? 1 : 0), clearcoat: L.coat ? clampN(L.coat / Math.max(0.6, q.gloss), 0, 1) : 1e-4, clearcoatRoughness: clampN((L.coatRough ?? 0.1) * q.gloss, 0.02, 1), ...(L.sheen ? { sheen: L.sheen, sheenRoughness: 0.6, sheenColor: color.clone().lerp(new THREE.Color('#ffffff'), 0.4) } : {}), ...(L.spec !== undefined ? { specularIntensity: L.spec } : {}), ...(shade < 1 ? { envMapIntensity: shade } : {}) });
  const own = new THREE.Color(L.color), under = q.under ?? new THREE.Color(L.under ?? '#6b6257'), s = (seed % 97) * 0.37 + ++count * 0.013;
  const uA = new THREE.Vector4(L.freq ?? 900, L.relief ?? (L.kind === 1 ? 0.00009 : 0), wear, s), uB = new THREE.Vector3(under.r, under.g, under.b), warm = ['brass', 'copper', 'bronze', 'gold'].includes(q.name) ? 1 : 0.25;
  const uC = L.kind === 0 ? new THREE.Vector4(L.wave ?? 0, L.under ? 1 : 0, L.underMetal ?? 0, 0) : L.kind === 1 ? new THREE.Vector4(s % 3.1, (s * 1.7) % 2.3, (s * 2.3) % 1.9, L.pores ?? 0.5) : L.kind === 2 ? new THREE.Vector4(L.brush ?? 0.05, warm, 0, 0.5) : new THREE.Vector4(L.brush ?? 0, L.under && L.kind === 4 ? 0.16 : 0, 0, 0), uD = L.kind === 1 ? new THREE.Vector4(0, own.r, own.g, own.b) : new THREE.Vector4(dirt?.amount ?? 0, dirt?.to ?? 1, 0, 0), dirty = !!dirt && L.kind !== 1;
  living(m, L.kind, { uA, uB, uC, uD }, dirty); m.name = `stuff-${q.name}`; m.userData.armatureLiving = key; once.set(key, m); return { key, material: m, color, turned: L.kind === 2, glass: false, name: q.name };
}
const clampN = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** The pattern put into the material's own shader, where three.js has worked out the colour, the gloss and the way the surface looks. */
function living(m: THREE.MeshPhysicalMaterial, kind: number, u: Record<string, THREE.Vector4 | THREE.Vector3>, dirty: boolean): void {
  m.onBeforeCompile = s => {
    for (const [k, x] of Object.entries(u)) s.uniforms[k] = { value: x }; s.uniforms.uK = { value: kind };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 skin; varying vec4 vSkin; varying vec2 vMet; varying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = skin; vMet = uv; vObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}${ALL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 armP = vSkin.xyz + uA.w; float armPx = max(length(dFdx(vSkin.xyz)), length(dFdy(vSkin.xyz))), armE = vSkin.w; ArmK armK = ArmK(diffuseColor.rgb, roughness, metalness, 1.); armLook(armP, armE, armPx, armK);
${'  if (uD.x > 0. && (uK < .5 || uK > 1.5)) { float up = 1. - smoothstep(0., uD.y, vObj.y), n = aF(vObj * 7.) * .6 + aF(vObj * 41.) * .4, d = clamp(uD.x * (up * 1.5 - .35 + (n - .5) * 1.3) + uD.x * .25 * max(0., -armE), 0., 1.); armK.col = mix(armK.col, vec3(.23, .19, .145) * (.7 + .6 * n), d * .85); armK.rough = mix(armK.rough, .95, d); armK.coat *= 1. - d; armK.metal *= 1. - d; }'}  diffuseColor.rgb = armK.col;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = armK.rough;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = armK.metal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec3 dx = dFdx(vSkin.xyz), dy = dFdy(vSkin.xyz); float h = armH(armP, armE, armPx), hx = armH(armP + dx, armE, armPx) - h, hy = armH(armP + dy, armE, armPx) - h; vec3 X = dFdx(-vViewPosition), Y = dFdy(-vViewPosition), R1 = cross(Y, normal), R2 = cross(normal, X); float det = dot(X, R1) * faceDirection; if (abs(det) > 1e-20) normal = normalize(abs(det) * normal - sign(det) * (hx * R1 + hy * R2)); }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
 // Seen along, a varnish gives back the bright walls of a room and goes milky all over. An eye looks past that, and a photographer flags it off: what is not metal keeps its colour there.
 material.specularF90 *= mix(mix(.45, .28, smoothstep(.12, .5, armK.rough)), 1., armK.metal);
#ifdef USE_CLEARCOAT
 material.clearcoat *= armK.coat; material.clearcoatF90 = .36;
#endif`);
  };
  m.customProgramCacheKey = () => 'armature-stuff';
}

/** Glass as an eye sees it without tracing light: clear where one looks straight through, darker and brighter at the edges, with the room
 * mirrored in it at full strength (three.js fades a clear thing's reflections with it). `solid`: a lump that shows the room bent through it. */
export function glass(tint: THREE.Color, frost = 0, solid = 0, coat?: THREE.Color, /** The glass of a window: 0 to 1, how much of what is behind it is taken away. */ pane = 0): THREE.MeshPhysicalMaterial {
  const key = `glass|${tint.getHexString()}|${frost.toFixed(2)}|${solid.toFixed(2)}|${coat?.getHexString() ?? ''}|${pane.toFixed(2)}`, had = once.get(key) as THREE.MeshPhysicalMaterial | undefined; if (had) return had;
  const m = new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.03 + 0.55 * frost, metalness: 0, transparent: true, opacity: 0.35, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: pane ? 0.62 : 1.1, ...(coat ? { specularColor: coat, specularIntensity: 1, ior: 1.72 } : {}) }), uG = new THREE.Vector4(frost, solid, coat ? 1 : 0, pane);
  m.onBeforeCompile = s => {
    s.uniforms.uG = { value: uG }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uG;').replace('#include <opaque_fragment>', `
  float armC = saturate(abs(dot(normalize(geometryNormal), geometryViewDir))), armF = .04 + .96 * pow(1. - armC, 5.); vec3 armT = diffuse; float armDeep = 1. - dot(armT, vec3(.3, .5, .2));
  float armRim = pow(1. - armC, 2.6), armA = 1. - (1. - armF) * pow(max(.02, 1. - armDeep), .55) * (1. - .02 / max(.1, armC)) * (1. - .72 * armRim); vec3 armSpec = totalSpecular * (gl_FrontFacing ? 1. : .3); vec3 armThrough = vec3(0.);
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
  // Through a lump: in at the front, across, and out at the back as out of a ball, so that the room stands on its head in it and its edges are dark.
  vec3 armN = normalize(geometryNormal), armI = -geometryViewDir, armD = refract(armI, armN, .66), armE2 = normalize(armN + armD * 2. * max(0., dot(armD, -armN))), armO = refract(armD, -armE2, 1.5); if (dot(armO, armO) < .01) armO = reflect(armD, -armE2);
  vec3 armW = transformDirectionByInverseViewMatrix(normalize(mix(armD, armO, uG.y)), viewMatrix); armThrough = textureLod(envMap, envMapRotation * armW, roughnessToMip(mix(.05, .6, max(uG.x, 1. - uG.y)))).rgb * envMapIntensity * mix(1., mix(1., .3, smoothstep(.2, .85, 1. - armC)), uG.y);
#endif
  float armTint = max(uG.y, smoothstep(.02, .3, armDeep) * (1. - uG.z)); vec3 armGlow = armT * (armThrough * (.35 + .65 * uG.y) + totalDiffuse / max(armT, vec3(.02)) * .22 * (1. - uG.y)) * armTint;
  armA = mix(armA, mix(armA, 1., .94), uG.y); vec3 armRgb = armSpec + armGlow * (armA - armF * .5) * mix(1., .92, uG.y);
  if (uG.w > 0.) { armA = 1. - (1. - armF) * (1. - uG.w); armRgb = armSpec + armT * .012; }
  float armFr = uG.x; armRgb = mix(armRgb, armSpec + totalDiffuse * 1.05 + armGlow * .35, armFr); armA = mix(armA, mix(.72, .97, armFr), armFr);
  gl_FragColor = vec4(armRgb + totalEmissiveRadiance, saturate(armA));`).replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.customProgramCacheKey = () => 'armature-glass'; m.name = key; m.userData.armatureLiving = key; once.set(key, m); return m;
}
/** Something that gives light: a bulb, a flame, a lit dial. */
export function glow(color: THREE.Color, strength: number): THREE.MeshStandardMaterial { const key = `glow|${color.getHexString()}|${strength.toFixed(2)}`, had = once.get(key) as THREE.MeshStandardMaterial | undefined; if (had) return had; const m = new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(0.4), emissive: color, emissiveIntensity: strength, roughness: 0.4 }); m.name = key; once.set(key, m); return m; }
