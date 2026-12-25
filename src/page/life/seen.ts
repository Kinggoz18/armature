// How animals really go. A racing hound was read off twelve pictures that Eadweard Muybridge took of one in the 1880s (Animal Locomotion, 1887, plate 710, long in the public domain): its back, neck, head
// and tail as curves that come round, its feet as the way each swings from its shoulder or its hip, from one step to the next. Which moment of the stride a picture shows was told by the feet that stand,
// since a foot that stands goes back exactly as fast as the ground. Worked out from sines, a gait has every part go to and fro by itself, and it shows: here the head comes down as the back stretches, the
// shoulders slide, and the tail answers the hips, because in life they did. The other gaits are set by hand in the same terms, after his plates of a dog at a walk and what is known of the footfalls of
// dogs, horses and cattle, and are not measured.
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
/** A hound flat out, round in a ring as dogs run: the far hind foot, the near one, the near fore foot and then the far one, and twice in a stride nothing on the ground. */
export const HOUND: Seen = {
  back: [[9.2, 20, -19.3, 0.8, -2.6, -1, 2.8], [0.6, 8.8, -3.8, -3.8, -3.9, -0.8, 0.6], [-7.9, -0.3, 7.3, -4.3, 0, -0.2, -0.1], [-8.4, -0.9, 14.6, -2.2, 0.3, 0.9, -0.1]],
  neck: [0, 16.1, 0.4, 4.2, -0.4, -2.4, 0.2], face: [0, 6.6, -1, 2.4, 0.6, -0.1, 0.9], tail: [[17.5, 2.5, -6.1, 5, 4.3, -4.9, 3.6], [25.9, 1.1, -9.5, 2.3, -2.4, 1.3, -3.5], [-21, -3.4, 7.9, -5.9, -4.7, 2.1, -1.3]],
  hip: [0, -0.035, -0.034, 0.007, 0.006, -0.002, 0.005], shoulder: [0, -0.02, 0.049, -0.006, -0.014, 0.022, -0.009], ahead: [0, 0.015, 0.018, 0.002, -0.016, 0.004, -0.002], aside: [0, -0.8, 2.5], lean: [[0, 1.6, 1.2], [0, -1.6, -1.2]],
  feet: {
    fore: [[-0.065, 0.42, -0.74, -34, 0], [0, 0.01, -0.73, -52, -10], [0.03, -0.19, -0.73, -66, -18], [0.065, -0.41, -0.72, -100, -45], [0.155, -0.66, -0.53, -150, -150], [0.29, -0.46, -0.43, -166, -152], [0.37, -0.18, -0.41, -128, -146], [0.455, 0.1, -0.4, -68, -134], [0.53, 0.24, -0.34, -46, -112], [0.605, 0.33, -0.29, -54, -88], [0.727, 0.5, -0.32, -41, -58], [0.811, 0.6, -0.44, -28, -12], [0.865, 0.55, -0.55, -29, -2]],
    hind: [[-0.07, 0.44, -0.74, -33, -8], [0, 0.05, -0.73, -37, -6], [0.034, -0.14, -0.74, -46, -14], [0.07, -0.38, -0.74, -68, -34], [0.145, -0.74, -0.48, -136, -146], [0.226, -0.8, -0.35, -161, -162], [0.3, -0.72, -0.29, -152, -158], [0.414, -0.42, -0.44, -110, -117], [0.57, -0.05, -0.53, -64, -74], [0.7, 0.14, -0.52, -37, -32], [0.84, 0.47, -0.6, -26, -4], [0.888, 0.5, -0.65, -29, -8]],
  },
  middle: { fore: [0.71, 0.555], hind: [0.005, 0.14] }, leg: { fore: 0.8, hind: 0.95 }, last: { fore: 0.145, hind: 0.24 }, held: { fore: 0.13, hind: 0.14 }, stride: 6.5, carried: 0.4, streams: 0.95, sinks: 0.03, slides: 17, folds: { fore: 42, hind: 52 }, apart: { fore: 0.22, hind: 0.36 },
};
/** On hooves: both hind feet, one after the other, then both fore ones; the back all but straight, and one leap in a stride, with all four gathered under the body. */
export const RUN: Seen = {
  back: [[2, 7.3, -5.3], [1, 5.6, -2.2], [0, 4.6, -0.3], [0, 5.1, 1]],
  neck: [0, 7.9, -1], face: [0, -1.2, 3.8], tail: [[26, -8.6, -2.8], [32, -6.5, -8.9], [12, 0, -12]],
  hip: [0, -0.034, 0.004], shoulder: [0, 0.029, -0.014], ahead: [0, 0.006, -0.019], aside: [0, -0.5, 1.5], lean: [[0, 1.3, 0.9], [0, -1.5, 0.6]],
  feet: {
    fore: [[-0.11, 0.41, -0.72, -62, 0], [0, 0, -0.72, -84, 0], [0.07, -0.24, -0.72, -106, -14], [0.11, -0.42, -0.72, -131, -58], [0.18, -0.56, -0.52, -164, -130], [0.28, -0.39, -0.39, -184, -164], [0.38, -0.1, -0.36, -186, -168], [0.48, 0.15, -0.36, -160, -154], [0.58, 0.36, -0.37, -112, -124], [0.68, 0.52, -0.44, -72, -80], [0.78, 0.56, -0.58, -53, -26], [0.85, 0.48, -0.685, -57, -4]],
    hind: [[-0.11, 0.42, -0.8, -48, 0], [0, 0, -0.8, -71, 0], [0.07, -0.24, -0.8, -92, -10], [0.11, -0.41, -0.8, -114, -48], [0.2, -0.63, -0.62, -149, -118], [0.32, -0.64, -0.52, -163, -140], [0.45, -0.4, -0.55, -160, -136], [0.57, -0.09, -0.61, -144, -116], [0.68, 0.22, -0.66, -108, -78], [0.75, 0.4, -0.69, -74, -40], [0.81, 0.5, -0.725, -50, -14], [0.855, 0.5, -0.77, -43, -2]],
  },
  middle: { fore: [0.44, 0.32], hind: [0.11, 0] }, leg: { fore: 0.8, hind: 0.95 }, last: { fore: 0.17, hind: 0.28 }, held: { fore: 0.22, hind: 0.22 }, stride: 3.4, carried: 0.85, streams: 0.8, sinks: 0.03, slides: 10, folds: { fore: 44, hind: 66 }, apart: { fore: 0.24, hind: 0.32 },
};
/** Two feet at a time, across from one another. */
export const TROT: Seen = {
  back: [[1, 0, 0, -1.4, 1.7], [0, 0, 0, -0.8, 0.9], [0, 0, 0, 0.6, -0.8], [0, 0, 0, 0.9, -1.1]],
  neck: [0, 0, 0, -1.8, 1.3], face: [0, 0, 0, 1.1, -0.8], tail: [[16, 0, 0, -4, -2.9], [20, 0, 0, 0.4, -7], [8, 0, 0, 7, -3.9]],
  hip: [0, 0, 0, -0.02, -0.003], shoulder: [0, 0, 0, -0.021, 0], ahead: [0, 0, 0, 0.002, 0.006], aside: [0, -0.8, 3.1], lean: [[0, -1.6, 0], [0, 1.4, 0]],
  feet: {
    fore: [[-0.21, 0.37, -0.72, -60, 0], [0, 0, -0.72, -83, 0], [0.12, -0.21, -0.72, -102, -10], [0.21, -0.41, -0.72, -130, -54], [0.28, -0.47, -0.59, -163, -122], [0.38, -0.31, -0.5, -176, -150], [0.48, -0.02, -0.46, -150, -140], [0.57, 0.22, -0.49, -104, -106], [0.66, 0.4, -0.57, -66, -55], [0.74, 0.44, -0.67, -56, -9]],
    hind: [[-0.21, 0.36, -0.8, -50, 0], [0, 0, -0.8, -76, 0], [0.12, -0.21, -0.8, -97, -8], [0.21, -0.42, -0.8, -124, -46], [0.3, -0.53, -0.7, -151, -106], [0.42, -0.41, -0.66, -158, -124], [0.54, -0.12, -0.675, -141, -108], [0.62, 0.13, -0.71, -107, -70], [0.68, 0.29, -0.738, -73, -32], [0.74, 0.38, -0.77, -53, -6]],
  },
  middle: { fore: [0, 0.5], hind: [0.49, 0.99] }, leg: { fore: 0.8, hind: 0.95 }, last: { fore: 0.17, hind: 0.28 }, held: { fore: 0.42, hind: 0.42 }, stride: 1.85, carried: 0.88, streams: 0.5, sinks: 0.015, slides: 11, folds: { fore: 62, hind: 86 }, low: { fore: 0.72, hind: 0.8 }, apart: { fore: 0.24, hind: 0.25 },
};
/** One foot after the other, the hind one of a side before the fore one, and never fewer than two on the ground. */
export const WALK: Seen = {
  back: [[0, 0, 0, -1.1, 0.7], [0, 0, 0, -1.3, 0.3], [0, 0, 0, -2, -0.6], [0, 0, 0, -2.1, -1]],
  neck: [0, 0, 0, -1.3, 2.7], face: [0, 0, 0, 0.6, -1.9], tail: [[10, 0, 0, 0.6, 1.9], [14, 0, 0, -2.4, 1.8], [4, 0, 0, -3.2, -2.4]],
  hip: [0, 0, 0, 0.012, 0], shoulder: [0, 0, 0, -0.012, -0.005], ahead: [0, 0, 0, -0.003, 0.002], aside: [0, -1.8, -4.6], lean: [[0, 2.4, 0], [0, -0.4, 2]],
  feet: {
    fore: [[-0.31, 0.38, -0.72, -66, 0], [-0.1, 0.12, -0.72, -78, 0], [0, 0, -0.72, -83, 0], [0.1, -0.12, -0.72, -90, -2], [0.22, -0.27, -0.72, -105, -10], [0.31, -0.4, -0.72, -128, -46], [0.37, -0.41, -0.65, -153, -102], [0.45, -0.21, -0.595, -158, -124], [0.53, 0.08, -0.6, -120, -96], [0.6, 0.31, -0.64, -82, -52], [0.655, 0.41, -0.69, -64, -10]],
    hind: [[-0.31, 0.37, -0.8, -56, 0], [-0.15, 0.18, -0.8, -68, 0], [0, 0, -0.8, -79, 0], [0.15, -0.18, -0.8, -94, -3], [0.24, -0.29, -0.8, -107, -14], [0.31, -0.41, -0.8, -124, -42], [0.38, -0.45, -0.755, -142, -86], [0.47, -0.28, -0.734, -145, -96], [0.56, 0, -0.742, -126, -72], [0.62, 0.24, -0.764, -90, -34], [0.665, 0.36, -0.786, -62, -8]],
  },
  middle: { fore: [0.28, 0.78], hind: [0, 0.5] }, leg: { fore: 0.8, hind: 0.95 }, last: { fore: 0.17, hind: 0.28 }, held: { fore: 0.62, hind: 0.62 }, stride: 1.3, carried: 0.95, streams: 0.12, sinks: 0.012, slides: 9, folds: { fore: 84, hind: 98 }, low: { fore: 0.72, hind: 0.8 }, apart: { fore: 0.3, hind: 0.3 },
};
/** What a curve is at a share of the stride. */
export const along = (k: Curve, phase: number): number => { let v = k[0]; for (let m = 1; 2 * m < k.length; m++) v += k[2 * m - 1] * Math.cos(2 * Math.PI * m * phase) + k[2 * m] * Math.sin(2 * Math.PI * m * phase); return v; };
