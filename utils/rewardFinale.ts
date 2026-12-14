import type { RewardPlan } from './rewardEngine';

/** Session-complete celebration plan (results screen). */
export function makeSessionFinalePlan(): RewardPlan {
  return {
    outcome: 'independent_correct',
    durationMs: 2000,
    variant: 'firework_arcs',
    milestone: 10,
    pitchSemitones: 3,
    addToken: false,
    tokenExchange: true,
    tokensAfter: 0,
    vocal: 'Yes!',
    haptic: 'medium_triple',
    showParticles: true,
    particleCount: 12,
    dotAction: 'dance',
    nextLastTwo: ['firework_arcs'],
  };
}
