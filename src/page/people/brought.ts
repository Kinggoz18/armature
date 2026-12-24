// What is brought to the face or stands on it: eaten, drunk, blown into, smoked, listened to, looked through, balanced on the chin. A sentence says it with a
// verb and a thing; where the thing goes, which hands have it there and how the head goes along follow from the place.
import * as THREE from 'three';
import type { V3 } from './field.ts';

export interface Brought { what: string; /** The thing by its words. */ thing: string; to: 'mouth' | 'ear' | 'eye' }
const WIND = '(?:[\\w-]+\\s+)?(?:pan.?pipes?|pipes|flutes?|recorder|harmonica|mouth.?organ|whistle|horn|trumpet|trombone|tuba|cornet|clarinet|oboe|saxophone|sax|bagpipes|didgeridoo|bugle|conch|shell|kazoo|ocarina|shofar|vuvuzela)', OPEN = '(?:a|an|the|his|her|their|its|some|one|two|another|from|out of|at|into|on|of|up|down|off|away)';
const cut = (s: string): string => s.trim().replace(new RegExp(`^(?:${OPEN}\\s+)+(?=\\S)`, 'i'), '').replace(/[.;:!?,].*$/, '').replace(/\s+(?:while|as|with|and|who|which|that|before|after|for|so|than|until|bigger|larger|taller|longer|wider|beside|behind|under|over|by|near|next to|outside|inside|in|on|at|from|to)\b.*$/i, '').replace(/\s+\w+ly$/i, '').trim();
/** What no hand can hold and bring to the mouth as it is: it is eaten with something, or it is no food. */
const NOT_HELD = /^(?:soup|noodles?|rice|spaghetti|pasta|porridge|stew|salad|cereal|breakfast|lunch|dinner|supper|tea|meal|meals|food|together|alone|happily|slowly|grass|leaves|it|them|words|dust|air|music|songs?|tunes?|melod\w*|games?|fun)$/i;
/** What a sentence brings to somebody's face, or null. */
export function brought(all: string): Brought | null {
  const t = all.replace(/\s+/g, ' ').trim(), g = (m: RegExpExecArray | null, what: string, to: Brought['to'], keep: RegExp | null = null): Brought | null => { if (!m) return null; const thing = cut(m[1]); return thing && thing.split(' ').length < 5 && !NOT_HELD.test(thing) && !NOT_HELD.test(thing.split(' ').at(-1)!) && (!keep || keep.test(thing)) ? { what, thing, to } : null; };
  return g(/\b(?:eat(?:s|ing)?|munch\w*|chew\w*|nibbl\w*|lick\w*|devour\w*|gobbl\w*|gnaw\w*|tast(?:es|ing))\s+(.+)$/i.exec(t), 'eats', 'mouth') ?? g(/\bbit(?:es?|ing)\s+(.+)$/i.exec(t), 'eats', 'mouth')
    ?? g(/\b(?:drink(?:s|ing)?|gulp\w*|sip\w*|swig\w*|guzzl\w*|swallow(?:s|ing)?)\s+(.+)$/i.exec(t), 'drinks', 'mouth') ?? g(new RegExp(`\\b(?:blow\\w*|play\\w*|toot\\w*)\\s+(?:\\w+ly\\s+)?(?:(?:${OPEN}|set of|pair of|set|pair|of)\\s+)*(${WIND})\\b`, 'i').exec(t), 'plays', 'mouth')
    ?? g(/\b(?:smok(?:es|ing)|puff(?:s|ing))\b(?:.*?\b((?:\w+\s+)?(?:pipe|cigar|cigarette|cheroot|hookah)))\b/i.exec(t), 'smokes', 'mouth')
    ?? g(/\blisten\w*\s+to\s+(.+)$/i.exec(t), 'listens', 'ear', /shell|conch|phone|receiver|watch|clock|\bcan\b|\btin\b|glass|walkie|earpiece|headset|stethoscope/i)
    ?? g(/\b(?:look|peer|squint|gaz|star|spy|watch|observ|inspect|examin|stud)\w*\s+(?:[\w-]+\s+){0,5}?(?:through|with|down)\s+(.+)$/i.exec(t), 'looks through', 'eye', /telescope|spyglass|binocular|magnif|\blens|loupe|camera|opera glass|monocle|kaleidoscope/i);
}

/** Where on the body something is balanced that a sentence has standing there, or null: what it is, and the place. */
export function balanced(all: string): { thing: string; on: 'chin' | 'nose' | 'forehead' | 'head' | 'finger' | 'palm' } | null {
  const m = /\bbalanc\w*\s+(.+?)\s+(?:up\s+)?(?:on|upon|atop)\s+(?:top\s+of\s+)?(?:(?:the|his|her|their|its|one|a)\s+)?(?:tip\s+of\s+(?:his|her|their)\s+)?(?:own\s+|outstretched\s+|raised\s+|index\s+)?(chin|nose|forehead|brow|head|finger(?:tip)?|palm|hand)\b/i.exec(all.replace(/\s+/g, ' ')); if (!m) return null; const on = m[2].toLowerCase(), thing = cut(m[1].replace(/^(?:an?|the|his|her|their)\s+(?:[\w-]+\s+){0,2}?(?:pile|stack|tower|column|heap)\s+of\s+/i, '')); return thing ? { thing, on: /^brow/.test(on) ? 'forehead' : /^finger/.test(on) ? 'finger' : on === 'hand' ? 'palm' : on as 'chin' } : null;
}
/** The size of a thing, its greatest measure first. */
export const sizes = (o: THREE.Object3D): V3 => { o.updateMatrixWorld(true); const s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); return [s.x, s.y, s.z].sort((a, b) => b - a) as V3; };
/** Whether what is brought to the mouth takes both hands: a slice as wide as the face, a big sandwich, a set of pipes, a bowl; not a cup, a bottle, an apple, a flute. */
export const takesTwo = (o: THREE.Object3D, what: string): boolean => { const [a, b] = sizes(o); return /drink|sip|gulp/i.test(what) ? b > 0.13 : /play|blow/i.test(what) ? a < 0.5 && b > 0.09 && a < 2.2 * b : a > 0.13 && b > 0.075; };

/** What one does to one's own head with a tool in the hand: which tool where nobody names one, and where on the head it works. Null when nothing is needed for it, or when it is done to somebody else. */
export function toolOnSelf(text: string): { tool: string; to: 'mouth' | 'ear' | 'cheek'; /** Which way it points from the hand. */ points?: string; mouth?: string } | null {
  const t = text.toLowerCase(), mine = !/\b(?:\w+'s|another|each other|one another|horse|dog|cat|camel|client|customer|patient|doll|shoes?|boots?|tiles?|floor|grout|silver|jewel\w*|coins?)\b/.test(t.replace(/\b(?:his|her|their|one's) own\b/g, '')); if (!mine) return null;
  if (/\b(?:brush|clean|scrub|polish)\w*\b.*\bteeth\b|\bteeth\b.*\bbrush|\btooth.?brush/.test(t)) return { tool: 'toothbrush', to: 'mouth', mouth: 'open' };
  if (/\b(?:comb|brush|groom|twirl|wax|smooth)\w*\b.*\b(?:moustache|mustache|beard|whiskers)\b/.test(t)) return { tool: 'comb', to: 'mouth', points: 'in' };
  if (/\bshav\w*\b|\brazor\b/.test(t) && !/\b(?:wood|plank|ice|head of)\b/.test(t)) return { tool: 'razor', to: 'cheek' };
  if (/\b(?:comb|brush)\w*\b.*\bhair\b|\b(?:groom|comb|tidy|brush)\w*\b.*\b(?:comb|hair.?brush)\b/.test(t)) return { tool: /comb/.test(t) ? 'comb' : 'hairbrush', to: 'ear' };
  if (/\b(?:lip.?stick|paint\w*\b.*\blips?)\b/.test(t)) return { tool: 'lipstick', to: 'mouth' };
  return null;
}
