// What is said of a movement that was read from a clip: to somebody, and to a model that is to use it.
import type { Movement } from './movement.ts';

/** What a model has to be told of a movement that is there to be used. */
export const toldOf = (m: Movement): string => `'${m.name}': ${m.what || (m.body === 'four' ? 'an animal on four legs' : 'a person')}, ${m.loops ? `over and over, once round in ${m.seconds.toFixed(2)} s` : `once, ${m.seconds.toFixed(1)} s`}${m.body === 'four' ? `, a stride of ${m.gait!.stride.toFixed(1)} heights` : m.loops && Math.abs(m.hips![3 * (m.moments - 1) + 2] - m.hips![2]) > 0.16 ? ', going ahead' : ''}`;

/** The same for whoever builds a scene with it: how the movement is put on something. */
export const asking = (m: Movement): string => {
  const goes = m.body === 'four' || (m.loops && Math.abs(m.hips![3 * (m.moments - 1) + 2] - m.hips![2]) > 0.16);
  return `\n\nTHEIR CLIP: with the request came a clip, and the movement in it was read: ${toldOf(m)}. Whoever is to move so gets it by its name, and nothing else has to be said of how they move or stand: ${m.body === 'four' ? `body('...', { ..., move: { like: '${m.name}'` : `human('...', { ..., move: { like: '${m.name}'`}${goes ? ', along: [[x, z], [x, z]]' : ''} } }).${goes ? ' With along it goes that way over the ground, without it on the spot.' : ''} pace: 0.5 is half as fast as in the clip. A figure of your own parts, such as a robot or a puppet, takes it with arm.sdk.movement('${m.name}').drive({ ${m.body === 'four' ? 'hips, chest, neck, head, tail, frontRightUpper, frontRightLower, frontRightFoot, hindRightUpper, ...' : 'hips, chest, head, rightUpperArm, rightForearm, rightHand, rightThigh, rightShin, rightFoot, leftUpperArm, ...'} }): each part is an object whose origin is its joint, built ${m.body === 'four' ? 'standing' : 'standing upright with the arms hanging'} and looking towards +Z. The camera sees all of whoever moves, ${m.body === 'four' ? 'from the side' : 'with room round them'}.`;
};
