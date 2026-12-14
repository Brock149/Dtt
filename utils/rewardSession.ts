import {
  planReward,
  type CelebrationVariant,
  type RewardOutcome,
  type RewardPlan,
  TOKEN_CAPACITY,
} from './rewardEngine';

/** Ephemeral session reward UI state (not persisted / not Chunk A metrics). */
let tokens = 0;
let lastTwo: CelebrationVariant[] = [];

export function resetRewardSession(): void {
  tokens = 0;
  lastTwo = [];
}

export function getRewardTokens(): number {
  return tokens;
}

export function getTokenCapacity(): number {
  return TOKEN_CAPACITY;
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
  });
  tokens = plan.tokensAfter;
  lastTwo = plan.nextLastTwo;
  return plan;
}
