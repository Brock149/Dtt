import type { RewardPlan } from './rewardEngine';
import { LEAD_CHARACTER } from '../assets/rewards/castMeta';

/** Session-complete celebration plan (results screen). */
export function makeSessionFinalePlan(): RewardPlan {
  return {
    outcome: 'independent_correct',
    durationMs: 3000,
    variant: 'pop',
    lead: LEAD_CHARACTER,
    showSquad: true,
    showPresent: false,
    centerMilestoneBurst: true,
    characterScale: 0.48,
    milestone: 10,
    pitchSemitones: 0,
    addToken: false,
    tokenExchange: false,
    tokensAfter: 0,
    vocal: 'AWESOME!',
    haptic: 'medium_triple',
    showParticles: true,
    particleCount: 80,
    showConfettiCannons: true,
    showStarburst: true,
    showFireworks: true,
    edgeFire: false,
    edgeFireLevel: 0,
    wordPop: 'AWESOME!',
    nextLastTwo: ['pop'],
  };
}
