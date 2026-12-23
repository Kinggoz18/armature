// What a deep build costs beside an ordinary one, in one place: the switch in the app, the command line and the
// tools all say it from here, and warn before a run that the user's own limit is too small for one. Measured on 2026-12-22, not guessed:
// fourteen briefs with Haiku 5.5, the middle of three runs on five of them and one run on the rest. 713,000 tokens against 337,000 on average; the
// largest scenes took 1.2 million and 90 turns, and those are what the warning is for. A larger model writes longer programs: Sonnet's largest took twice that.
export const DEEP_COST = { tokensTimes: 2.1, minutesTimes: 1.7, tokens: 1_200_000, turns: 90 };
const times = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)}x`;
/** In plain words, for beside the switch. */
export const deepCost = (): string => `about ${times(DEEP_COST.tokensTimes)} the tokens, ${times(DEEP_COST.minutesTimes)} the time`;
export const COST = `deep: true makes it a deep build: five first versions in place of three with the best one built on, and more than twice the rounds of bettering it, each part looked at large (${deepCost()}). It is off unless the user asks for it.`;
/** What to say before a deep build that the limits would cut short; '' when they are enough. The limit itself stays the user's to change. */
export function tooSmall(maxTokens: number, maxTurns: number): string {
  const m = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)} million` : `${Math.round(n / 1000)},000`);
  const low = [maxTokens < DEEP_COST.tokens ? `${m(DEEP_COST.tokens)} tokens and this run may use ${m(maxTokens)}` : '', maxTurns < DEEP_COST.turns ? `${DEEP_COST.turns} turns and this run may take ${maxTurns}` : ''].filter(Boolean);
  return low.length ? `A deep build of a large scene takes about ${low.join(', and ')}. It will stop there with the best picture it has by then.` : '';
}
