// Two people with one another: a handshake, an embrace, a dance, a child on the hip or on the back, somebody run to with open arms. It is said of one of them,
// with the other by name; how far apart they stand, which way they are turned and what the arms of both do follows from how tall and how deep they are.
// The other one, who was made before, is made again to answer it. No pair is kept here ready made: whatever else is said of either of them stays.
import type * as THREE from 'three';
import { add3, clamp, cross3, dot3, len3, sub3, unit3, type Turn, type V3 } from './field.ts';

/** A hand laid somewhere: the middle of its palm, the way its fingers go and the way the palm looks, all in the scene; and which way the elbow goes, from the chest: out, up, ahead. */
export interface Laid { at: V3; fingers: V3; palm: V3; elbow?: V3 }
/** What is known of somebody who is there: the ground under them, the way they face, how tall they are and where the parts of them are. */
export interface Body { o: THREE.Object3D | null; at: V3; facing: number; H: number; places: Record<string, V3> | null; /** They sit or lie, and stay where they are. */ rests: boolean }
/** What is changed of a description. */
export type Change = Record<string, unknown>;
export interface Together { mine: Change; theirs: Change | null }

const R = Math.PI / 180, Y: V3 = [0, 1, 0], wrap = (a: number): number => ((((a + 180) % 360) + 360) % 360) - 180, neg = (v: V3): V3 => [-v[0], -v[1], -v[2]];
const ahead = (f: number): V3 => [Math.sin(f * R), 0, Math.cos(f * R)], leftOf = (f: number): V3 => [Math.cos(f * R), 0, -Math.sin(f * R)], sum = (...l: [V3, number][]): V3 => l.reduce<V3>((a, [v, k]) => add3(a, v, k), [0, 0, 0]);
/** The frame of a hand from its fingers and its palm: y runs back up the hand, x is where its palm or its back is, as the bones have it. */
export function turnOf(e: 1 | -1, fingers: V3, palm: V3): { hand: Turn; palm: V3; fingers: V3 } { const f = unit3(fingers), n = unit3(add3(palm, f, -dot3(palm, f))), t = e > 0 ? cross3(n, f) : cross3(f, n), y = neg(f); return { hand: [cross3(y, t), y, t], palm: n, fingers: f }; }

const KINDS: [string, RegExp][] = [
  ['hands', /\bhigh.?five|\bfist.?bump/], ['shake', /\bshak\w*\b.*\bhands?\b|\bhand.?shak|\bgreet\w*\b.*\bhand|\bmeet\w*\b.*\bhand/], ['shoulders', /\bshoulders?\b.*\b(rid|sit|carr|up)|\b(rid|sit|carr|up)\w*\b.*\bshoulders\b/], ['back', /piggy|\b(carr|rid|on|climb)\w*\b.*\bback\b/],
  ['run', /\b(run|walk|rush|toddl|hurr|leap|jump|dash|totter|wander|waddl|steps?|stepping|comes?|coming|goes|going|mov)\w*\b.*\b(to|into|towards?|arms)\b/], ['around', /\barms?\b.*\b(a?round|over)\b/], ['hug', /\bkiss|\bhug(s|ged|ging)?\b|\bembrac|\bcuddl|\bsnuggl|\bhold\w*\b.*\b(close|tight)|\bcling/], ['dance', /\bdanc|\bwaltz|\btango|\btwirl|\bballroom/],
  ['teach', /\bteach|\btaught\b|\binstruct|\btutor|\bshow\w*\b.*\bhow\b|\bhelp\w*\b.*\b(with|to|learn|knit|sew|write|read|draw|paint)\b|\bguid\w*\b.*\bhands?\b|\blearn\w*\b.*\b(from|with)\b/], ['open', /\bopen\w*\b.*\barms\b|\barms\b.*\b(open|wide|out)|\bwelcom|\breach\w*\b.*\b(out|for)\b/], ['carry', /\bcarr(y|ies|ied|ying)|\bcradl|\brock(s|ing)?\b|\blift|\bhold\w*\b.*\b(arms?|hip|baby|child|son|daughter|toddler|up)\b|\b(in|on)\b.*\b(arms?|hip)\b/],
  ['whisper', /\bwhisper|\bmurmur|\bsecret\b/], ['give', /\bgiv(e|es|ing)\b|\bhand(s|ing)\b (?!in\b|over\b.*\bhand)|\boffer|\bpresent(s|ing)?\b|\bpass(es|ing)?\b/], ['talk', /\btalk|\bchat|\bspeak|\bargu|\bgossip|\bconvers|\bdiscuss|\btell|\bsay|\bquarrel|\bjok/],
  // Against each other, or only turned to each other: a duel, a match over a net, two who bow. What each does in it is in the words.
  ['face', /\b(each other|one another|face.to.face|facing off|head to head|nose to nose|eye to eye)\b|\b(duel|wrestl|spar|fenc|joust|grappl|box|fight|clash|compet|battl|play)\w*\b.*\b(with|against|versus|vs)\b(?! (?:the|a|an|his|her|their)? ?(?:sword|bat|racket|ball|toys?|dolls?|blocks?|wall|wind|gloves|puppy|dog|cat|kitten|hands?|glass|time)\b)|\bbeat(s|ing)?\b.*\bat\b(?! (?:the|a|his|her) )|\babout to clash/],
];
/** How far apart the feet of two are who do this against each other, in heights of the two; null where any distance will do. */
export const reachOf = (t: string): number | null => (/\b(sumo|wrestl|grappl|judo)/.test(t) && /about to|ready to|before the|face.to.face|crouch|squat|wait/.test(t) ? 1.16 /* they have not met yet, and there is air between their brows */ : /\b(sumo|wrestl|grappl|clash|head to head|nose to nose|judo)/.test(t) ? 0.6 : /\b(fenc|sword|duel|rapier|foils?\b|sabre|epee|spear|joust|lung)/.test(t) ? 1.12 : /\b(box|spar|punch|karate|fight|martial|brawl|kick)/.test(t) ? 0.46 : null);
/** What kind of being together a few words mean; null when it is something else, a work done to somebody or none at all. */
export const kindOf = (text: string): string | null => KINDS.find(([, re]) => re.test(text.toLowerCase()))?.[0] ?? null;

/** What somebody is taught or helped to do: "how to knit" is "knit"; with homework they write. Null when it is not said. */
export function workIn(text: string): string | null { const t = text.toLowerCase(), m = /\b(?:how\s+)?to\s+(\w.*)$/.exec(t.replace(/\bto\s+(?:the|a|an|his|her|their)\b/g, ' ')) ?? /\bhelp\w*\s+(?:\S+\s+){1,3}?(knit|sew|write|read|draw|paint)\b/.exec(t); return m ? m[1].trim() : /homework|letters|alphabet|spelling|sums|maths/.test(t) ? 'write' : /\bread/.test(t) ? 'read' : null; }
/** How far the back is bent, in degrees, until a hand comes to a place this far before the feet and this high: no further than it has to be. */
function bendTo(H: number, before: number, high: number): number { const arm = 0.93 * 0.318 * H + 0.05 * H; for (let t = 0; t < 58; t += 2) { const y = 0.53 * H + 0.285 * H * Math.cos(t * R), z = 0.285 * H * Math.sin(t * R); if (Math.hypot(before - z, high - y) < arm) return t; } return 58; }
/** Half as deep as their trunk is, with what they wear. */
const deepOf = (b: Body): number => { const c = b.places?.chest, k = b.places?.back; return c && k ? clamp(len3(sub3(c, k)) / 2, 0.05 * b.H, 0.13 * b.H) : 0.08 * b.H; };
const eyes = (b: Body, at: V3 = b.at): V3 => (b.places?.eyes && at === b.at ? b.places.eyes : [at[0], at[1] + 0.935 * b.H, at[2]]);

/** Two who are close, breast to breast or hand in hand, are seen from beside and not one behind the other: the line between them runs across the picture. */
const across = (kind: string, far: number, still: boolean, d: V3): V3 => { if (still || far > (kind === 'face' ? 4 : 1.5) || !/^(dance|hug|shake|hands|face)$/.test(kind) || Math.abs(d[0]) > 0.86) return d; const s = d[0] < 0 ? -1 : 1; return [s * 0.927, 0, d[2] < 0 ? -0.375 : 0.375]; };
/** Where somebody is put who does this with another, and what the arms of both do. Null when it cannot be worked out. */
export function together(kind: string, text: string, me: Body, other: Body): Together | null {
  const t = text.toLowerCase(), H = me.H, h = other.H, both = (H + h) / 2, hand = (e: 1 | -1, at: V3, fingers: V3, palm: V3, shape = 'relaxed', elbow?: V3): [string, Change] => [e > 0 ? 'left' : 'right', { lies: { at, fingers, palm, ...(elbow ? { elbow } : {}) } satisfies Laid, hand: shape }], arms = (...l: [string, Change][]): Change => Object.fromEntries(l);
  // From the other one to this one: from the side where they were put, else from the front.
  const dx = me.at[0] - other.at[0], dz = me.at[2] - other.at[2], far = Math.hypot(dx, dz), front = ahead(other.facing), apart: V3 = across(kind, far, me.rests || other.rests, far > 0.12 && far < 6 ? [dx / far, 0, dz / far] : front), to = wrap(Math.atan2(-apart[0], -apart[2]) / R), back = wrap(to + 180), L = leftOf(to), low = other.at[1], stand = (d: number, aside = 0): V3 => { const p = sum([other.at, 1], [apart, d], [L, aside]); return [p[0], low, p[2]]; };
  const face = { pose: undefined, spine: undefined, head: undefined, legs: undefined } satisfies Change, still = me.rests || other.rests, up = (p: V3, y: number): V3 => [p[0], low + y, p[2]];
  if (kind === 'talk') { if (still) return { mine: { look: eyes(other) }, theirs: null }; const at = far > 0.5 && far < 1.6 ? me.at : stand(0.56 * both); return { mine: { at, facing: far > 0.5 && far < 1.6 ? me.facing : wrap(to + 12), look: eyes(other), arms: { right: { reach: 'forward', bend: 98, palm: 'up', hand: 'open' } } }, theirs: { look: eyes(me, at) } }; }
  if (kind === 'face') {
    const each = /each other|one another|face.to.face|facing off|head to head|nose to nose|eye to eye|about to clash/.test(t), k = reachOf(t); if (still) return { mine: { look: eyes(other) }, theirs: { look: eyes(me) } };
    const at = stand(k !== null ? k * both : clamp(far, 0.42 * both, 4.2)); return { mine: { at, facing: to, look: eyes(other), head: undefined }, theirs: { facing: back, look: eyes(me, at), head: undefined, ...(each ? { alike: true } : {}) } };
  }
  if (kind === 'teach') {
    // Beside who learns it, close, both with their eyes on the work, the near hand laid on theirs.
    const l2 = leftOf(other.facing), F = ahead(other.facing), e = far > 0.05 && dx * l2[0] + dz * l2[2] < 0 ? -1 : 1, nearHand = other.places?.[e > 0 ? 'left-hand' : 'right-hand'], farHand = other.places?.[e > 0 ? 'right-hand' : 'left-hand']; if (!nearHand || !farHand) return null; const W = sum([nearHand, 0.5], [farHand, 0.5]), wide = 0.118 * (H + h) + 0.05, own = (e > 0 ? -1 : 1) as 1 | -1, on: V3 = [nearHand[0], nearHand[1] + 0.035 * h, nearHand[2]];
    const at: V3 = me.rests && other.rests ? sum([[other.at[0], me.at[1], other.at[2]], 1], [l2, e * wide]) : up(sum([other.at, 1], [l2, e * (wide + (other.rests ? 0.07 : 0))], [F, other.rests ? 0.06 * H : -0.03 * H]), 0), turn = me.rests ? 0 : 30, f = wrap(other.facing - e * turn), away = Math.hypot(on[0] - at[0], on[2] - at[2]), A = sum([sum([on, 1], [at, -1]), 1]), way = unit3([A[0], 0, A[2]]);
    return { mine: { at, facing: f, arms: arms(hand(own, on, sum([way, 0.85], [Y, -0.3]), sum([Y, -1], [way, 0.1]), 'relaxed', [0.5, -0.8, -0.2])), ...(me.rests ? { spine: { bend: 11, side: e * 3 } } : { spine: { bend: bendTo(H, away, on[1] - low) } }), head: undefined, look: W, expression: 'smile' }, theirs: null };
  }
  if (kind === 'whisper') {
    // The lips are at the other one's ear, on the side where this one was put, a hand held beside them; whoever is taller bends down to it, or goes down on a knee.
    if (still && me.rests) return { mine: { look: eyes(other) }, theirs: null }; const e = far > 0.05 && dx * leftOf(other.facing)[0] + dz * leftOf(other.facing)[2] < 0 ? -1 : 1, ear = other.places?.[e > 0 ? 'ear-left' : 'ear-right'] ?? up(sum([other.at, 1], [leftOf(other.facing), e * 0.045 * h]), 0.925 * h), D = unit3(sum([leftOf(other.facing), e], [ahead(other.facing), 0.34])), M = sum([ear, 1], [D, 0.035 + 0.012 * H]), high = (M[1] - low) / H, down = high < 0.66, top = down ? 0.645 : 0.895, tip = Math.min(52, Math.sqrt(Math.max(0, top - high) / 3.31e-5)), left = top - 3.31e-5 * tip * tip - high, knee = down || left < 0.004 ? 0 : (2 * Math.acos(clamp(1 - left / 0.49, 0.5, 1))) / R /* how far the lips come down and forward with the hips tipped, as people of their height are made */;
    const at = sum([M, 1], [D, (0.067 + 0.0061 * tip - 1e-5 * tip * tip) * H]), f = wrap(Math.atan2(-D[0], -D[2]) / R), l = leftOf(f), near = (e > 0 ? -1 : 1) as 1 | -1, A = ahead(f), side = sum([M, 1], [l, near * 0.052 * H], [A, 0.02 * H]);
    return { mine: { at: up(at, 0), facing: f, pose: down ? 'one knee' : high > 0.91 ? 'on tiptoe' : undefined, feat: { carriage: { tip, knee } }, spine: { bend: 8 }, head: { nod: -0.5 * tip }, arms: arms(hand(near, up(side, (high - 0.008) * H), sum([Y, 0.8], [A, 0.45]), sum([l, -near], [A, 0.25]), 'flat', [0.6, -0.8, 0.1])), look: ear, expression: 'smile' }, theirs: { expression: 'smile' } };
  }
  if (kind === 'give') {
    // What is given is between them, nearer to who gives it; the other one's hand comes for it.
    const at = still ? me.at : far > 0.6 && far < 1.35 ? me.at : stand(0.29 * (H + h)), d = Math.hypot(at[0] - other.at[0], at[2] - other.at[2]); if (d > 1.7) return null; const y = 0.6 * Math.min(H, h) + 0.12 * Math.abs(H - h), M = up(sum([at, 1], [apart, -Math.min(0.29 * H, 0.45 * d)]), y), G = up(sum([M, 1], [apart, -Math.min(0.075 * h, 0.3 * d)]), y - 0.05 * h), A = ahead(back), l = leftOf(back), bend = (X: Body, p: V3, a: V3): number => bendTo(X.H, Math.hypot(p[0] - a[0], p[2] - a[2]), y);
    return { mine: { ...(still ? {} : { at }), facing: to, arms: { right: { to: M } }, spine: { bend: Math.max(3, bend(me, M, at)) }, look: eyes(other), expression: 'smile', gives: true }, theirs: { ...(still ? {} : { facing: back }), arms: arms(...([-1, 1] as const).map(e => hand(e, sum([G, 1], [l, e * 0.045 * h]), sum([A, 0.95], [l, -e * 0.2]), sum([Y, 0.95], [l, -e * 0.3]), 'cup', [0.45, -0.9, -0.2]))), spine: { bend: Math.max(3, bend(other, G, other.at)) }, look: M, expression: 'smile' } };
  }
  if (kind === 'shake' || kind === 'hands') {
    if (still && far > 1.15 * both) return null; const five = kind === 'hands' && !/fist/.test(t), d = still && far > 0.3 ? far : (five ? 0.36 : 0.4) * both, at = still ? me.at : stand(d), y = five ? Math.min(0.98 * Math.min(H, h), 0.86 * Math.max(H, h)) : 0.56 * Math.min(H, h) + 0.2 * Math.abs(H - h), M = up(sum([other.at, 1], [apart, (d * h) / (H + h)]), y);
    const side = (f: number, b: Body, away: number): Change => { const A = ahead(f), l = leftOf(f), bend = bendTo(b.H, away, y); return { arms: arms(five ? hand(-1, add3(M, l, -0.004), sum([Y, 1], [A, 0.12]), A, 'flat') : hand(-1, M, sum([A, 0.96], [l, 0.2]), l, /fist/.test(t) ? 'fist' : 'cup', [0.32, -0.9, -0.3])), spine: { bend: Math.max(3, bend) }, facing: f }; };
    return { mine: { ...(still ? {} : { at }), ...side(to, me, (d * H) / (H + h)), look: eyes(other), expression: 'smile' }, theirs: { ...side(back, other, (d * h) / (H + h)), look: eyes(me, at) } };
  }
  if (kind === 'hug') {
    // Breast to breast, each a little to their own right, so that the heads are side by side; the arms of the taller over, those of the other under them and round the back.
    if (still) return null; const a = deepOf(me), b = deepOf(other), d = a + b + 0.004, s = 0.05 * both, at = stand(d, -s), side = (f: number, X: Body, O: Body, xo: V3, deep: number, over: boolean): Change => {
      const A = ahead(f), l = leftOf(f), small = X.H < 0.8 * O.H, yr = over ? 0.79 * O.H : small ? clamp(0.8 * X.H, 0.44 * O.H, 0.66 * O.H) : 0.63 * O.H, yl = over ? 0.71 * O.H : small ? yr - 0.03 * O.H : 0.67 * O.H, on = (e: number, y: number): V3 => up(sum([xo, 1], [A, deep + 0.01], [l, e * 0.05 * O.H]), y), bend = bendTo(X.H, d + deep, Math.min(yr, yl));
      return { facing: f, arms: arms(hand(-1, on(-1, yr), sum([l, 1], [Y, over ? 0.3 : 0.12]), neg(A), 'relaxed', over ? [0.9, 0.1, 0.1] : [0.85, -0.5, 0]), hand(1, on(1, yl), sum([l, -1], [Y, over ? 0.12 : 0.25]), neg(A), 'relaxed', over ? [0.9, -0.1, 0.1] : [0.85, -0.5, 0])), spine: { bend }, head: { tilt: -7, turn: -6, nod: 6 }, expression: 'smile' };
    }; const tall = H > h * 1.02; return { mine: { ...face, at, ...side(to, me, other, other.at, b, tall) }, theirs: { ...side(back, other, me, at, a, !tall) } };
  }
  if (kind === 'dance') {
    // One hand of each joined at the side, the other on the partner's back and on the partner's shoulder. The taller one leads.
    if (still) return null; const a = deepOf(me), b = deepOf(other), d = a + b + 0.075 * both, at = stand(d, 0.02 * both), lead = H >= h, side = (f: number, X: Body, O: Body, xo: V3, xa: V3, deep: number, leads: boolean): Change => {
      const A = ahead(f), l = leftOf(f), y = 0.8 * Math.min(H, h), j = leads ? 1 : -1, J = up(sum([xa, 0.5], [xo, 0.5], [l, j * 0.29 * both]), y), away: V3 = [l[0] * j, 0, l[2] * j];
      return { facing: f, arms: leads ? arms(hand(1, add3(J, A, -0.006), sum([away, 0.8], [Y, 0.42], [A, 0.2]), sum([A, 0.9], [Y, 0.3]), 'cup', [0.5, -0.8, 0]), hand(-1, up(sum([xo, 1], [A, deep + 0.01], [l, -0.045 * O.H]), 0.735 * O.H), sum([l, 1], [Y, 0.2]), neg(A), 'flat', [0.95, 0.05, 0.05]))
        : arms(hand(-1, add3(J, A, -0.006), sum([away, 0.85], [Y, 0.3], [A, 0.1]), sum([A, 0.9], [Y, -0.25]), 'cup', [0.5, -0.8, 0]), hand(1, up(sum([xo, 1], [l, 0.108 * O.H]), 0.835 * O.H), sum([A, 0.9], [l, 0.15], [Y, -0.18]), neg(Y), 'relaxed', [0.75, -0.5, 0.1])), spine: { bend: 1 }, look: eyes(O, xo), legs: { [leads ? 'left' : 'right']: { raise: leads ? 'forward' : 'back', by: 13 } }, expression: 'smile' };
    }; return { mine: { ...face, at, ...side(to, me, other, other.at, at, b, lead) }, theirs: side(back, other, me, at, other.at, a, !lead) };
  }
  if (kind === 'around') {
    // Side by side, the near arm behind the other's back, the hand on their far shoulder.
    if (me.rests !== other.rests) return null; const l2 = leftOf(other.facing), e = far > 0.12 ? (dx * l2[0] + dz * l2[2] < 0 ? -1 : 1) : 1, w = 0.125 * (H + h) + 0.004, at: V3 = me.rests ? me.at : up(sum([other.at, 1], [l2, e * w]), 0), near = (e > 0 ? -1 : 1) as 1 | -1, F = ahead(other.facing), seat = other.places?.['left-shoulder'] ? (other.places['left-shoulder'][1] - low) / h : 0.815, on = up(sum([other.at, 1], [l2, -e * 0.128 * h], [F, -0.012 * h]), (seat - 0.03) * h);
    return { mine: { at, facing: other.facing, arms: arms(hand(near, on, sum([F, 0.6], [Y, -0.62], [l2, -e * 0.2]), sum([l2, e], [Y, -0.1]), 'relaxed', [0.6, -0.3, -0.75])), expression: 'smile' }, theirs: { expression: 'smile' } };
  }
  if (kind === 'run' || kind === 'open') {
    // Whoever is run to has the arms open, and goes down to a child; whoever runs has theirs out before them.
    const runs = kind === 'run', gap = far > 0.7 && far < 3 ? far : 0.66 * both + 0.15, at = still ? me.at : stand(gap), opens = (f: number, X: Body, O: Body, xa: V3, xo: V3): Change => { const A = ahead(f), l = leftOf(f), down = O.H < 0.8 * X.H && !X.rests, y = down ? clamp(0.88 * O.H, 0.35 * X.H, 0.52 * X.H) : 0.74 * X.H, z = down ? 0.36 : 0.3; return { facing: f, ...(down ? { pose: 'one knee' } : {}), arms: arms(...([-1, 1] as const).map(e => hand(e, up(sum([xa, 1], [A, z * X.H], [l, e * 0.25 * X.H]), y), sum([A, 0.86], [l, e * 0.42], [Y, 0.16]), sum([l, -e * 0.8], [Y, 0.5], [A, 0.15]), 'open', [0.6, -0.8, -0.1]))), spine: { bend: down ? clamp(12 + 90 * (0.52 - y / X.H), 12, 27) : 6 }, look: [xo[0], xo[1] + 0.9 * O.H, xo[2]], expression: 'laughing' }; };
    const small = me.H < 1.02 || /first|tentativ|totter|toddl|waddl|unstead|wobbl/.test(t), first = (f: number, X: Body, xa: V3, xo: V3, O: Body, down: boolean): Change => { /* a small child's first steps: the feet apart, the arms up and out for balance, the eyes on whom it goes to */ const A = ahead(f), l = leftOf(f); return { facing: f, pose: 'walk', arms: arms(...([-1, 1] as const).map(e => hand(e, up(sum([xa, 1], [A, 0.13 * X.H], [l, e * 0.27 * X.H]), 0.83 * X.H), sum([Y, 0.8], [l, e * 0.45], [A, 0.3]), sum([A, 0.9], [Y, -0.35], [l, -e * 0.15]), 'open', [0.85, -0.3, 0.05]))), legs: { both: { apart: 0.11 * X.H } }, spine: { bend: 5, side: 3 }, look: [xo[0], xo[1] + (down ? 0.6 : 0.92) * O.H, xo[2]], expression: 'smile' }; };
    const comes = (f: number, X: Body, O: Body, xo: V3, down: boolean, xa: V3): Change => small && !/\brun|rush|dash|hurr|leap|jump/.test(t) ? first(f, X, xa, xo, O, down) : ({ facing: f, pose: /walk|toddl|com|step|totter|wander|waddl|\bgo|mov/.test(t) ? 'walk' : 'run', arms: { both: { reach: 'forward-up', bend: 14, hand: 'open', palm: 'in' } }, look: [xo[0], xo[1] + (down ? 0.6 : 0.92) * O.H, xo[2]], expression: 'laughing' });
    return runs ? { mine: { ...face, at, ...comes(to, me, other, other.at, H < 0.8 * h, at) }, theirs: other.rests ? { look: eyes(me, at) } : opens(back, other, me, other.at, at) } : { mine: { ...face, at, ...opens(to, me, other, at, other.at) }, theirs: { look: eyes(me, at) } };
  }
  if (kind === 'carry' || kind === 'back' || kind === 'shoulders') {
    // Which of the two is carried: the one who is so much smaller, unless the words say it.
    const mineUp = /\b(is|gets|being) (carried|held|lifted)|\bcarried\b|\brid(es|ing)\b|\bsits?\b|\bclimb/.test(t) ? true : /\bcarr(y|ies|ying)|\bhold|\blift|\bcradl|\brock|\bgiv/.test(t) ? false : H < h, big = mineUp ? other : me, kid = mineUp ? me : other; if (kid.H > 0.86 * big.H) return null;
    const style = kind === 'carry' ? (kid.H < 0.78 && !/\bhip\b/.test(t) ? 'arms' : 'hip') : kind, B = big.H, C = kid.H, F = ahead(big.facing), l = leftOf(big.facing), g0 = big.at[1], deep = deepOf(big), P = (x: number, y: number, z: number): V3 => sum([big.at, 1], [l, x], [Y, y], [F, z]), thick = 0.075 * C;
    if (style === 'arms') {
      // A baby lies along the forearm: its head in the crook of the left elbow, its feet to the right.
      const y = 0.635 * B, z = deep + 0.055 * B, head = 0.115 * B, feet = head - C; void g0;
      const up2: Change = { pose: 'lying', on: undefined, seat: 0, at: P(head - 0.53 * C, y, z), facing: wrap(big.facing - 90), look: undefined, arms: { both: { to: 'chest', hand: 'relaxed' } }, spine: undefined, head: undefined, legs: 'knees up', held: true }, holds: Change = { arms: arms(hand(1, P(-0.02 * B, y - 0.012, z), sum([l, -1], [F, 0.12]), sum([Y, 1], [F, -0.1]), 'cup', [0.55, -0.85, -0.05]), hand(-1, P(feet * 0.45 - 0.03 * B, y + 0.02, z + 0.075), sum([l, 0.9], [Y, 0.1], [F, 0.1]), sum([F, -1], [Y, 0.35]), 'relaxed', [0.6, -0.8, 0.05])), look: P(head - 0.02, y + 0.09, z), expression: 'smile', head: undefined };
      return mineUp ? { mine: up2, theirs: holds } : { mine: holds, theirs: up2 };
    }
    // Astride the hip, the back or the neck: legs to both sides of what bears them, hanging from the knee.
    const hip = style === 'hip', neck = style === 'shoulders', seat = hip ? 0.565 * B : neck ? 0.845 * B : 0.53 * B, x = hip ? 0.098 * B + 0.055 * C : 0, z = hip ? 0.012 * B : neck ? -0.045 * B - 0.02 * C : -(deep + 0.052 * C + 0.006), f = hip ? wrap(big.facing - 78) : big.facing, KF = ahead(f), kl = leftOf(f), S = P(x, seat, z), out = hip ? deep + 0.055 * C : neck ? 0.062 * B : 0.112 * B, foot = (e: number): V3 => add3(sum([S, 1], [kl, e * (out + (hip ? 0.01 : neck ? -0.012 : 0.02)) ], [KF, neck ? 0.155 * C + 0.035 * B : hip ? 0.2 * C : 0.19 * C]), Y, neck ? -0.235 * C : -0.2 * C);
    const kneeWay = (e: number): V3 => [e * (neck ? 0.35 : 0.75), neck ? 0.6 : 0.45, 1], legs2 = { left: { to: foot(1), knee: kneeWay(1), turn: 6 }, right: { to: foot(-1), knee: kneeWay(-1), turn: 6 } };
    const kidArms = hip ? arms(hand(-1, P(-0.055 * B, 0.845 * B, -0.045 * B), sum([l, -1], [Y, -0.15], [F, 0.1]), sum([F, 0.6], [Y, -0.8]), 'relaxed', [0.8, 0.2, 0]), hand(1, P(0.03 * B, 0.735 * B, deep + 0.012), sum([l, -0.6], [Y, 0.7]), neg(F), 'relaxed', [0.6, -0.6, 0.2])) : neck ? arms(...([-1, 1] as const).map(e => hand(e, P(e * 0.036 * B, 0.985 * B, 0.03 * B), sum([F, 0.8], [l, -e * 0.4], [Y, -0.2]), neg(Y), 'relaxed', [0.8, -0.5, 0.1]))) : arms(...([-1, 1] as const).map(e => hand(e, P(e * 0.03 * B, 0.735 * B, deep + 0.014), sum([l, -e * 0.7], [Y, -0.65]), neg(F), 'relaxed', [0.6, -0.4, 0.3])));
    const up2: Change = { pose: 'sit', on: undefined, at: P(x, seat - 0.6 * C, z), seat: 0.6 * C, seatFront: 0.02 * C, facing: f, legs: legs2, arms: kidArms, spine: { bend: neck ? 6 : hip ? 4 : 14 }, head: undefined, look: undefined, expression: 'smile', held: true };
    const bigArms = hip ? arms(hand(1, add3(S, sum([l, 0.2], [F, 1]), 0.03 * C), sum([F, 0.85], [l, -0.5]), Y, 'cup', [0.75, -0.6, -0.4]), hand(-1, sum([S, 1], [Y, 0.2 * C], [KF, -0.075 * C - 0.012], [F, 0.03 * C]), sum([l, 1], [Y, 0.25]), KF, 'relaxed', [0.35, -0.9, 0.3])) : neck ? arms(...([-1, 1] as const).map(e => hand(e, add3(add3(foot(e), KF, 0.02), Y, 0.075 * C), sum([Y, 0.75], [l, -e * 0.5]), neg(KF), 'cup', [0.7, -0.7, 0.2]))) : arms(...([-1, 1] as const).map(e => hand(e, add3(add3(S, l, e * (out + 0.02)), sum([KF, 0.1 * C], [Y, -0.035 * C])), sum([F, 0.9], [l, -e * 0.3], [Y, 0.12]), sum([Y, 0.9], [l, -e * 0.5]), 'cup', [0.8, -0.5, -0.5])));
    const holds: Change = { arms: bigArms, spine: { bend: hip ? -3 : neck ? 2 : 11, ...(hip ? { side: -4 } : {}) }, look: hip ? add3(S, Y, 0.36 * C) : undefined, expression: 'smile' }; void thick;
    return mineUp ? { mine: up2, theirs: holds } : { mine: holds, theirs: up2 };
  }
  return null;
}
