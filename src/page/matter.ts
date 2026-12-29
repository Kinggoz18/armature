// What a thing is made of, as far as it matters to how it moves, and how hard the ground pulls. Used by the engine (bake.ts) and by the words that move a thing (things/tumbles.ts).

/** kg per cubic metre; friction on a rough floor; the share of its speed it keeps when it rebounds. */
export interface Matter { name: string; density: number; friction: number; bounce: number }
const M = (name: string, density: number, friction: number, bounce: number): Matter => ({ name, density, friction, bounce });
// The first that is named counts: a "rubber-tyred steel cart" is judged by the rubber that touches the ground.
const KINDS: [RegExp, Matter][] = [
  [/rubber|tyre|tire|superball|bouncy|basket-?ball|tennis|foot-?ball|soccer/, M('rubber', 1100, 1, 0.8)],
  [/\bice\b|\bicy\b|frozen/, M('ice', 917, 0.03, 0.15)],
  [/sponge|foam|pillow|cushion/, M('foam', 40, 0.8, 0.2)],
  [/cloth|fabric|wool|felt|cotton|velvet|plush|linen|canvas/, M('cloth', 250, 0.8, 0.05)],
  [/snow/, M('snow', 300, 0.1, 0.05)],
  [/cork/, M('cork', 240, 0.6, 0.5)],
  [/leather/, M('leather', 850, 0.6, 0.35)],
  [/plastic|nylon|acrylic|vinyl/, M('plastic', 950, 0.35, 0.45)],
  [/glass|crystal|marble\b/, M('glass', 2500, 0.4, 0.55)],
  [/ceramic|porcelain|china\b|clay|terracotta|stoneware|earthenware/, M('ceramic', 2000, 0.5, 0.3)],
  [/steel|iron|metal|brass|bronze|copper|alumin|chrome|\btin\b|\blead\b|gold|silver|pewter/, M('steel', 7800, 0.4, 0.55)],
  [/stone|brick|concrete|granite|rock|slate/, M('stone', 2400, 0.7, 0.15)],
  [/wood|oak|pine\b|walnut|birch|teak|mahogany|maple|beech|ash\b|bamboo|timber|plank|plywood/, M('wood', 600, 0.5, 0.4)],
  [/paper|cardboard|card\b/, M('paper', 500, 0.6, 0.15)],
];
export const MATTERS = KINDS.map(([, m]) => m.name);
export const matterOf = (words: unknown): Matter | null => { const w = String(words ?? '').toLowerCase().replace(/[_-]+/g, ' '); return w ? KINDS.find(([r]) => r.test(w))?.[1] ?? null : null; };

export const EARTH = 9.81;
const PULLS: Record<string, number> = { earth: EARTH, moon: 1.62, mars: 3.72 };
/** Metres per second squared, from a number or a name; null where neither was said. */
export const pullOf = (said: unknown): number | null => (typeof said === 'number' && Number.isFinite(said) && said >= 0 ? said : typeof said === 'string' ? PULLS[said.toLowerCase().replace(/^the /, '')] ?? null : null);
/** The pull where the request puts its scene. A moonlit garden is on Earth. */
export const pullIn = (request: string): number => (/\b(?:on|upon) (?:the )?moon\b|\blunar\b|\bmoon ?(?:base|surface|landing)\b|\bmoon'?s (?:surface|gravity)\b/i.test(request) ? PULLS.moon : /\b(?:on|upon) mars\b|\bmartian\b|\bmars (?:base|surface|colony)\b/i.test(request) ? PULLS.mars : EARTH);
