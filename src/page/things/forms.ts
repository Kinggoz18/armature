// The outline a vessel has when none was told: a mug is straight, a cup opens upwards, a bottle has shoulders and a neck. By the kind of vessel people name,
// never by a make; where the name says nothing it stays the vase it has always been. All of it is shares: [half its width, its height], from foot to lip.
import type { V2 } from './mesh.ts';

const FORMS: [RegExp, V2[]][] = [
  [/wine-?glass|goblet|chalice|champagne-?coupe|stem-?glass|cocktail-?glass/, [[0.78, 0], [0.72, 0.025], [0.12, 0.06], [0.085, 0.42], [0.5, 0.5], [0.95, 0.68], [1, 0.8], [0.88, 1]]],
  [/champagne|flute-?glass/, [[0.8, 0], [0.7, 0.02], [0.12, 0.05], [0.1, 0.36], [0.7, 0.46], [1, 0.7], [0.88, 1]]],
  [/tea-?pot|kettle/, [[0.56, 0], [0.62, 0.02], [0.88, 0.14], [1, 0.42], [0.92, 0.7], [0.62, 0.92], [0.52, 1]]],
  [/tea-?cup|coffee-?cup|(^|-)cup/, [[0.5, 0], [0.54, 0.05], [0.8, 0.24], [0.93, 0.56], [1, 1]]],
  [/mug|tankard|stein|tumbler|beaker|pint|highball|water-?glass|drinking-?glass|(^|-)glass(-|$)/, [[0.86, 0], [0.93, 0.02], [0.97, 0.07], [0.98, 0.5], [1, 1]]],
  [/bottle|flagon|flask/, [[0.94, 0], [1, 0.025], [1, 0.56], [0.92, 0.65], [0.46, 0.77], [0.36, 0.85], [0.35, 0.955], [0.42, 0.965], [0.42, 1]]],
  [/jam-?jar|(^|-)jar(-|$)|preserv|pickle/, [[0.92, 0], [1, 0.05], [1, 0.76], [0.94, 0.84], [0.84, 0.88], [0.84, 1]]],
  [/plant-?pot|flower-?pot/, [[0.68, 0], [0.71, 0.02], [0.89, 0.8], [0.9, 0.81], [1, 0.82], [1, 1]]],
  [/bucket|pail|dust-?bin|waste-?(paper-?)?(bin|basket)|planter/, [[0.72, 0], [0.75, 0.02], [1, 1]]],
  [/sauce-?pan|stew-?pot|stock-?pot|cooking-?pot|casserole|(^|-)pan(-|$)|dutch-?oven/, [[0.88, 0], [0.96, 0.03], [1, 0.1], [1, 1]]],
  [/frying|fry-?pan|skillet|baking-?tin|cake-?tin|pie-?dish/, [[0.8, 0], [0.85, 0.05], [1, 1]]],
  [/cauldron|crucible/, [[0.42, 0], [0.75, 0.08], [0.98, 0.32], [1, 0.5], [0.9, 0.76], [0.8, 0.88], [0.86, 1]]],
  [/saucer|plate|platter|(^|-)dish(-|$)/, [[0.52, 0], [0.56, 0.12], [0.62, 0.24], [0.8, 0.52], [1, 1]]],
  [/bowl|basin|sink|font/, [[0.38, 0], [0.42, 0.06], [0.72, 0.28], [0.93, 0.62], [1, 1]]],
  [/bath|tub|trough|vat/, [[0.84, 0], [0.92, 0.05], [1, 1]]],
  [/funnel/, [[0.1, 0], [0.13, 0.42], [1, 0.9], [1, 1]]],
  [/jug|pitcher|ewer|carafe|decanter/, [[0.62, 0], [0.7, 0.03], [0.96, 0.22], [1, 0.36], [0.88, 0.58], [0.56, 0.8], [0.52, 0.88], [0.64, 1]]],
];
/** The outline by what it is called, first by its own name, then by the name of the whole thing; null where neither says one. */
export function formOf(id: string, whole: string): V2[] | null { for (const n of [id, whole]) { const w = n.toLowerCase().replace(/[^a-z]+/g, '-'); for (const [r, line] of FORMS) if (r.test(w)) return line; } return null; }

/** Fruits and roots are round and shut at both ends: what a program turns by a few points is cut off flat at its top. */
export const ROUND_FOOD = /(^|-)(onion|shallot|garlic|beet(root)?|turnip|radish|swede|pumpkin|squash|gourd|tomato|apple|pear|plum|peach|apricot|orange|lemon|lime|melon|aubergine|eggplant|bell-pepper|fig|pomegranate|potato|coconut|avocado|mango|kiwi|cherry|bulb-of|sprout|cabbage|lettuce|artichoke)(e?s)?(-|$)/;
export function shutRound(line: V2[], of: string): V2[] {
  const top = Math.max(...line.map(p => p[1])), y = (v: number): number => v / (top || 1), /* told by a few points it is a drum with its corners cut: no further out than something round is */ most = (v: number): number => (1 - Math.min(1, Math.abs(2 * y(v) - 1)) ** 2.4) ** (1 / 2.4), shut = line[line.length - 1][0] < 0.16, l = line.map(p => (shut ? [...p] : [p[1] <= 0 ? p[0] : Math.min(p[0], Math.max(most(p[1]), 0.42)), p[1]]) as V2), n = l.length; if (n < 3 || l[n - 1][0] < 0.16) return l; const neck = /onion|shallot|garlic|beet|turnip|radish|fig|bulb/.test(of), cut = l[n - 1][0], k = neck ? 0.8 : 0.93, body = l.map(p => [p[0], y(p[1]) * k] as V2), at = body[n - 1];
  return [...(l[0][0] > 0.2 ? [[0.12, 0] as V2, [Math.min(l[0][0], 0.42), 0.03] as V2, ...body.slice(1)] : body), ...(neck ? [[cut * 0.55, at[1] + 0.05] as V2, [cut * 0.26, at[1] + 0.11] as V2, [0.1, 0.97] as V2, [0.06, 1] as V2] : [[cut * 0.62, 0.985] as V2, [0.14, 1] as V2])];
}
