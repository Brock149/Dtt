import {
  planReward,
  type CelebrationVariant,
  type RewardOutcome,
  type RewardPlan,
  PARTY_METER_CAPACITY,
  normalizeCorrectsToGift,
} from './rewardEngine';

let tokens = 0;
let lastTwo: CelebrationVariant[] = [];
/** Persistent edge-fire level across trials until streak breaks. */
let edgeFireLevel: 0 | 1 | 2 | 3 = 0;
/** Active preset: first-try corrects to open the gift / fill a silhouette. */
let capacity = PARTY_METER_CAPACITY;

export function resetRewardSession(): void {
  tokens = 0;
  lastTwo = [];
  edgeFireLevel = 0;
}

export function setTokenCapacity(next: number): void {
  capacity = normalizeCorrectsToGift(next);
  if (tokens >= capacity) tokens = 0;
}

export function getRewardTokens(): number {
  return tokens;
}

export function getTokenCapacity(): number {
  return capacity;
}

export function getEdgeFireLevel(): 0 | 1 | 2 | 3 {
  return edgeFireLevel;
}

export function consumeRewardPlan(opts: {
  outcome: RewardOutcome;
  streakAfter: number;
}): RewardPlan {
  const plan = planReward({
    outcome: opts.outcome,
    streakAfter: opts.streakAfter,
    tokensBefore: tokens,
    lastTwo,
    capacity,
  });
  tokens = plan.tokensAfter;
  lastTwo = plan.nextLastTwo;
  if (opts.outcome === 'independent_correct') {
    edgeFireLevel = plan.edgeFireLevel;
  } else {
    // Miss or after-error: soft extinguish
    edgeFireLevel = 0;
  }
  return plan;
}
