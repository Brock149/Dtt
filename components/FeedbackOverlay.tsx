import React from 'react';
import { RewardCelebration } from './rewards/RewardCelebration';
import type { RewardTier } from '../assets/rewards/config';

interface FeedbackOverlayProps {
  tier?: RewardTier;
  onDismiss: () => void;
}

/** Correct-answer celebration overlay (replaces the old orange-border / badge-only UI). */
export function FeedbackOverlay({ tier = 'match', onDismiss }: FeedbackOverlayProps) {
  return <RewardCelebration tier={tier} onDismiss={onDismiss} />;
}
