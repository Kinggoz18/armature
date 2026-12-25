// A movement that was read from a clip: how a body went, without the body. Angles and shares of its height, never metres, so that it can be given to a body of any size and build.
// Two kinds: `ways` for whoever goes on two legs, any movement at all, as the way each bone points at even moments; `gait` for whoever goes on four, one stride that comes round.

/** A constant, then cosine and sine of once, twice and three times round. */
export type Curve = readonly number[];
/** A moment of one foot: when, as a share of the stride from the middle of its step; how far ahead of the joint its leg hangs on and how far under it, in heights; and which way its last bone and its toes go, in degrees up from straight ahead. */
export type Step = readonly [when: number, ahead: number, up: number, last: number, toes: number];
export interface Seen {
  /** How the back is turned from how it stands, in degrees nose up: from the root of the tail to the croup, to the loin, to the middle of the back, to the withers. */ back: readonly [Curve, Curve, Curve, Curve];
  /** How the neck and the face go up and down about how they are carried, in degrees. */ neck: Curve; face: Curve; /** How far the tail hangs under level at its root, its middle and its end, in degrees. */ tail: readonly [Curve, Curve, Curve];
  /** How the hips and the shoulders rise and fall, and how the body comes and goes ahead of where it would be if it went evenly, in heights. */ hip: Curve; shoulder: Curve; ahead: Curve;
  /** In degrees: the left hip and the right shoulder forward; the left side up, at the hips and at the chest. */ aside: Curve; lean: readonly [Curve, Curve];
  feet: { fore: readonly Step[]; hind: readonly Step[] };
  /** When each foot is in the middle of its step, as a share of the stride: its left ones first. */ middle: { fore: readonly [number, number]; hind: readonly [number, number] };
  /** How long its legs were and the last bone of each, in heights; the share of its stride a foot was on the ground; how long the stride was, in heights. */ leg: { fore: number; hind: number }; last: { fore: number; hind: number }; held: { fore: number; hind: number }; stride: number;
  /** How much of the rise of its neck it keeps, and how much of how the tail hangs is taken over by how it was seen to go: 0 none, 1 all. */ carried: number; streams: number;
  /** How far it goes down on its legs, as a share of how high it stands; how far the blades swing, in degrees; how far from the middle the feet come down, as a share of its breadth. */ sinks: number; slides: number; /** How far elbow and knee fold at the most, in degrees between their two bones. */ folds: { fore: number; hind: number }; /** How high the joints hung that the feet were told from, where a foot just clears the ground and is told from there. */ low?: { fore: number; hind: number }; apart: { fore: number; hind: number };
}

/** The joints marked in a picture of somebody on two legs. */
export const TWO = ['top', 'nose', 'neck', 'shoulder-right', 'elbow-right', 'wrist-right', 'shoulder-left', 'elbow-left', 'wrist-left', 'hip-right', 'knee-right', 'ankle-right', 'toe-right', 'hip-left', 'knee-left', 'ankle-left', 'toe-left'] as const;
export type TwoJoint = (typeof TWO)[number];
/** And of an animal on four, seen from the side: the line of its back from the nose to the tip of the tail, then its legs, those on the side of the camera first. */
export const FOUR = ['nose', 'skull', 'withers', 'back', 'loin', 'croup', 'tail0', 'tail1', 'tail2', 'tail3', ...['near', 'far'].flatMap(s => ['shoulder', 'elbow', 'wrist', 'paw', 'toe'].map(j => `fore-${s}-${j}` as const)), ...['near', 'far'].flatMap(s => ['hip', 'knee', 'heel', 'paw', 'toe'].map(j => `hind-${s}-${j}` as const))] as const;
export type FourJoint = (typeof FOUR)[number];

/** Which way the bones point and how pelvis, chest and head are turned: x to their left, y up, z the way they faced in the beginning. */
export const WAYS = ['pelvis-left', 'chest-left', 'trunk', 'head-up', 'head-front', 'upper-right', 'fore-right', 'upper-left', 'fore-left', 'thigh-right', 'shin-right', 'foot-right', 'thigh-left', 'shin-left', 'foot-left'] as const;
export type WayName = (typeof WAYS)[number];
export interface Movement {
  armature: 'movement'; version: 1; name: string;
  /** What moves and how, in a few words. */ what: string;
  body: 'two' | 'four'; /** How long it is, or once round of it. */ seconds: number; loops: boolean;
  /** How many moments `ways` and `hips` hold: even ones, with the last at the end, or one step before it where it comes round. */ moments: number;
  /** Three numbers for each moment. */ ways?: Record<WayName, number[]>;
  /** Where the middle of the hips is over the ground at each moment, in shares of the height: aside to their left, up, and ahead. */ hips?: number[];
  /** How far everything is off the ground at each moment, in shares of the height: nothing while anything stands. */ lift?: number[];
  /** When each foot stands: from, to, in shares of the whole. One that stands over the end goes on past 1. */ stands?: { right: [number, number][]; left: [number, number][] };
  gait?: Seen; /** How large the one was that it was read from, where that is known: a stride takes a large animal longer. */ height?: number;
  /** How it was read: for whoever wants to know how far to trust it. */ read: { /** How many times slower than life the clip shows it, where it does; `seconds` are those of life. */ slowed?: number; moments: number; /** How far the marks lie from the movement in the middle, in hundredths of the height. */ off: number; /** Marks that did not go with the others and were left out. */ dropped: number; /** From where it was filmed, in degrees round them: 0 from the front, 90 from their left, -90 from their right. */ from?: number; by?: string };
}
export const isMovement = (m: unknown): m is Movement => { const q = m as Movement; return !!q && q.armature === 'movement' && q.version === 1 && (q.body === 'two' || q.body === 'four') && Number.isFinite(q.seconds) && q.seconds > 0 && (q.body === 'two' ? !!q.ways && WAYS.every(w => Array.isArray(q.ways![w]) && q.ways![w].length === 3 * q.moments && q.ways![w].every(Number.isFinite)) && q.hips?.length === 3 * q.moments : !!q.gait); };
