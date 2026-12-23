// How high what people name grows, and how large its flower is. A program that says heather and gives it a metre and a half has a picture of shrubs beside
// its deer: the word is right and the number is not. What is named gets a height it can have; what is not named keeps the one it was given.
import { mended } from '../mend.ts';
import type { V2 } from './tools.ts';

/** Metres: from the smallest to the highest one meets; then how wide a head is, where it has one. */
const FACTS: [names: string, low: number, high: number, head?: V2][] = [
  // Of meadows, moors and woods.
  ['heather heath ling', 0.15, 0.6], ['bracken', 0.6, 1.6], ['fern ferns', 0.25, 1.3], ['moss', 0.005, 0.06], ['clover', 0.08, 0.35, [0.012, 0.03]], ['daisy daisies', 0.08, 0.7, [0.018, 0.07]], ['buttercup buttercups', 0.15, 0.7, [0.015, 0.03]], ['dandelion dandelions', 0.08, 0.4, [0.03, 0.06]], ['poppy poppies', 0.25, 0.9, [0.04, 0.12]], ['cornflower cornflowers', 0.3, 0.9, [0.025, 0.05]], ['bluebell bluebells', 0.18, 0.5], ['snowdrop snowdrops', 0.07, 0.22, [0.015, 0.03]], ['crocus crocuses', 0.06, 0.16, [0.02, 0.05]], ['primrose primroses', 0.08, 0.22, [0.02, 0.04]], ['violet violets pansy pansies', 0.06, 0.25, [0.015, 0.07]], ['thistle thistles', 0.4, 1.7, [0.025, 0.08]], ['foxglove foxgloves', 0.7, 1.9], ['nettle nettles', 0.4, 1.5], ['cow-parsley', 0.5, 1.4], ['mushroom mushrooms toadstool toadstools', 0.02, 0.28], ['strawberry strawberries', 0.08, 0.32], ['gorse broom', 0.6, 2.2], ['bramble brambles', 0.5, 2.2], ['ivy', 0.05, 30],
  // By the water and on the dunes.
  ['water-lily water-lilies waterlily waterlilies lotus', 0.005, 0.5, [0.06, 0.26]], ['reed reeds', 0.8, 3.2], ['bulrush bulrushes cattail cattails', 1, 2.7], ['rush rushes sedge sedges', 0.25, 1.3], ['marram', 0.4, 1.2],
  // Of the field and the kitchen garden.
  ['wheat', 0.5, 1.2], ['barley oats rye', 0.5, 1.6], ['maize corn sweetcorn', 1.4, 3.2], ['rice', 0.25, 1.2], ['rapeseed rape', 0.7, 1.7], ['cabbage cabbages cauliflower', 0.2, 0.55], ['lettuce lettuces', 0.1, 0.35], ['carrot carrots', 0.15, 0.5], ['leek leeks onion onions', 0.3, 0.9], ['pumpkin pumpkins squash', 0.25, 0.8], ['tomato tomatoes', 0.5, 2.3], ['bean beans', 0.4, 2.6], ['grape grapes vine vines vineyard', 0.8, 3.5],
  // Of the garden.
  ['lavender', 0.25, 0.95], ['tulip tulips', 0.2, 0.7, [0.035, 0.1]], ['daffodil daffodils narcissus', 0.15, 0.55, [0.03, 0.11]], ['rose roses', 0.2, 1.6, [0.03, 0.14]], ['peony peonies', 0.4, 1.1, [0.08, 0.2]], ['sunflower sunflowers', 0.7, 3.4, [0.1, 0.4]], ['lily lilies', 0.005, 1.6, [0.07, 0.25]], ['iris irises', 0.3, 1.2, [0.06, 0.16]], ['hydrangea hydrangeas', 0.5, 2.2, [0.1, 0.3]], ['allium alliums', 0.3, 1.3, [0.05, 0.22]], ['hollyhock hollyhocks', 1, 2.8], ['delphinium delphiniums larkspur lupin lupins', 0.5, 2.1], ['orchid orchids', 0.15, 0.95], ['geranium geraniums', 0.15, 0.6], ['chrysanthemum chrysanthemums aster asters', 0.25, 1.2, [0.03, 0.15]], ['marigold marigolds', 0.12, 0.5, [0.03, 0.09]], ['pampas', 1.2, 3.2], ['hosta', 0.2, 0.9], ['bamboo', 1.2, 22], ['banana', 1.2, 7], ['agave aloe', 0.1, 1.9],
  // Trees: a young one may be of any size, none is higher than this.
  ['oak oaks', 0, 34], ['birch birches', 0, 25], ['beech beeches', 0, 40], ['maple maples', 0, 28], ['willow willows', 0, 22], ['poplar poplars', 0, 34], ['cypress cypresses', 0, 28], ['pine pines', 0, 42], ['spruce spruces fir firs', 0, 48], ['palm palms', 0, 26], ['olive olives', 0, 12], ['apple apples', 0, 9], ['pear pears plum plums', 0, 11], ['cherry cherries', 0, 13], ['orange oranges lemon lemons', 0, 8], ['acacia acacias', 0, 17], ['holly', 0, 14], ['juniper', 0, 9], ['bonsai', 0.1, 1],
];
const BY = new Map(FACTS.flatMap(([names, low, high, head]) => names.split(' ').map(n => [n, { low, high, head }] as const)));
/** Said on purpose to be of another size than it is. */
const TALE = /giant|huge|enormous|colossal|magic|fairy|fantasy|alien|mini|tiny|dwarf|toy|model|young|seedling|sapling|statue/i;
/** What is known of a thing by the words of its name, or by the word its form was said with. */
export function factsOf(...said: unknown[]): { word: string; low: number; high: number; head?: V2 } | null {
  const all = said.filter(s => typeof s === 'string').join(' ').toLowerCase(); if (TALE.test(all)) return null; const words = all.split(/[^a-z]+/).filter(Boolean); for (let i = 0; i < words.length; i++) { const two = BY.get(`${words[i]}-${words[i + 1] ?? ''}`), one = BY.get(words[i]); if (two) return { word: `${words[i]} ${words[i + 1]}`, ...two }; if (one && !/^(tree|bush|wood)s?$/.test(words[i])) return { word: words[i], ...one }; } return null;
}
/** A height it can have, for one it cannot: a little more or less than one meets is left alone. */
export function grown(where: string, tall: V2, ...said: unknown[]): V2 {
  const f = factsOf(...said); if (!f) return tall; const top = f.high * 1.25, foot = f.low * 0.6; if (tall[1] <= top && tall[0] >= foot) return tall; const out: V2 = tall[1] > top ? [Math.min(tall[0], f.high) * (tall[0] >= f.high ? 0.72 : 1), f.high] : [Math.max(tall[0], f.low), Math.max(tall[1], f.low * 1.4)]; if (out[0] > out[1]) out[0] = out[1];
  const n = (v: number): string => String(+v.toPrecision(2)); mended(`${where}: ${f.word} grows ${f.low ? `${n(f.low)} to ` : 'up to '}${n(f.high)} m high, and ${n(tall[1])} was given; it is ${n(out[1])} (call it giant or tiny if that is meant)`); return out;
}
/** The same for the width of its flower. */
export function headed(where: string, size: number, ...said: unknown[]): number {
  const f = factsOf(...said); if (!f?.head || (size <= f.head[1] * 1.3 && size >= f.head[0] * 0.6)) return size; const out = size > f.head[1] ? f.head[1] : f.head[0], n = (v: number): string => String(+(v * 100).toPrecision(2)); mended(`${where}: the flower of a ${f.word} is ${n(f.head[0])} to ${n(f.head[1])} cm wide, and ${n(size)} was given; it is ${n(out)}`); return out;
}
