// What hangs on what in a body, and what its parts are called: for a figure that somebody put together, whether its parts are objects of a program (acted.ts) or parts of a thing (things/figures.ts).
const SIDES = ['right', 'left'] as const;

/** What a part is, from what somebody calls it: 'rightUpperArm', 'left thigh', 'front left shin', 'torso'. */
export function partOf(name: string, four: boolean): string | null {
  const t = name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z]+/g, ' ').trim(), side = /\b(right|r)\b/.test(t) ? 'right' : /\b(left|l)\b/.test(t) ? 'left' : null, has = (r: RegExp): boolean => r.test(t);
  if (four) {
    if (has(/\btail\b/)) return 'tail'; if (has(/\b(head|skull|muzzle)\b/)) return 'head'; if (has(/\bneck\b/)) return 'neck'; const end = has(/\b(fore|front)\b/) || has(/\b(shoulder|elbow|arm)\b/) ? 'fore' : has(/\b(hind|rear|back)\b/) || has(/\bhip\b|\bthigh\b/) ? 'hind' : null; if (side && end) { const seg = has(/\b(foot|paw|hoof|toe)\b/) ? 'foot' : has(/\b(lower|shin|calf|forearm)\b/) ? 'lower' : 'upper'; return `${end}-${seg}-${side}`; }
    if (has(/\b(hips?|pelvis|rump|hindquarters|rear)\b/)) return 'hips'; return has(/\b(chest|ribs|torso|trunk|body|spine|front|withers)\b/) ? 'chest' : null;
  }
  if (has(/\b(head|skull)\b/)) return 'head'; if (has(/\bneck\b/)) return 'neck'; if (side) { if (has(/\b(hand|wrist|palm|fist|claw|gripper)\b/)) return `hand-${side}`; if (has(/\b(fore ?arm|lower arm|elbow)\b/)) return `fore-${side}`; if (has(/\b(foot|ankle|shoe|boot|toe)\b/)) return `foot-${side}`; if (has(/\b(shin|calf|lower leg|knee)\b/)) return `shin-${side}`; if (has(/\b(thigh|upper leg|leg|hip)\b/)) return `thigh-${side}`; if (has(/\b(upper arm|arm|shoulder|bicep)\b/)) return `upper-${side}`; }
  if (has(/\b(hips?|pelvis|waist)\b/)) return 'hips'; return has(/\b(chest|torso|trunk|body|spine|ribs)\b/) ? 'chest' : null;
}
/** What each part hangs on, the nearest of these that is there. */
export const HANGS: Record<string, string[]> = { chest: ['hips'], neck: ['chest', 'hips'], head: ['neck', 'chest', 'hips'], tail: ['hips', 'chest'], ...Object.fromEntries(SIDES.flatMap(s => [[`upper-${s}`, ['chest', 'hips']], [`fore-${s}`, [`upper-${s}`, 'chest', 'hips']], [`hand-${s}`, [`fore-${s}`, `upper-${s}`]], [`thigh-${s}`, ['hips', 'chest']], [`shin-${s}`, [`thigh-${s}`, 'hips']], [`foot-${s}`, [`shin-${s}`, `thigh-${s}`]], ...(['fore', 'hind'] as const).flatMap(e => [[`${e}-upper-${s}`, e === 'fore' ? ['chest', 'hips'] : ['hips', 'chest']], [`${e}-lower-${s}`, [`${e}-upper-${s}`]], [`${e}-foot-${s}`, [`${e}-lower-${s}`, `${e}-upper-${s}`]]])])) };
export const NEXT: Record<string, string[]> = Object.fromEntries(SIDES.flatMap(s => [[`upper-${s}`, [`fore-${s}`, `hand-${s}`]], [`fore-${s}`, [`hand-${s}`]], [`thigh-${s}`, [`shin-${s}`, `foot-${s}`]], [`shin-${s}`, [`foot-${s}`]], ...(['fore', 'hind'] as const).flatMap(e => [[`${e}-upper-${s}`, [`${e}-lower-${s}`, `${e}-foot-${s}`]], [`${e}-lower-${s}`, [`${e}-foot-${s}`]]])]));
export const ORDER = ['hips', 'chest', 'neck', 'head', 'tail', ...SIDES.flatMap(s => [`upper-${s}`, `fore-${s}`, `hand-${s}`, `thigh-${s}`, `shin-${s}`, `foot-${s}`, ...(['fore', 'hind'] as const).flatMap(e => [`${e}-upper-${s}`, `${e}-lower-${s}`, `${e}-foot-${s}`])])];

