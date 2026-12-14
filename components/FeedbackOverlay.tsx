import React from 'react';
import { StandardRewardOverlay } from './rewards/StandardRewardOverlay';
import type { RewardPlan } from '../utils/rewardEngine';

interface FeedbackOverlayProps {
  plan: RewardPlan;
  onDismiss: () => void;
}

/** Correct / differential / incorrect consequence overlay (FINAL v1). */
export function FeedbackOverlay({ plan, onDismiss }: FeedbackOverlayProps) {
  return <StandardRewardOverlay plan={plan} onDismiss={onDismiss} />;
}
