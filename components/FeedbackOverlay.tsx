import React from 'react';
import { StandardRewardOverlay } from './rewards/StandardRewardOverlay';
import type { CharacterId } from '../assets/rewards/castMeta';
import type { RewardPlan } from '../utils/rewardEngine';

interface FeedbackOverlayProps {
  plan: RewardPlan;
  onDismiss: () => void;
  onSkip?: () => void;
  stampAward?: CharacterId | null;
  /** True when this Present fills the last empty Pal silhouette. */
  stampRowComplete?: boolean;
  onPresentOpened?: (opts: { taps: number; skipped: boolean }) => void;
  onStampLanded?: (character: CharacterId) => void;
}

/** Correct / differential / incorrect consequence overlay (FINAL v1). */
export function FeedbackOverlay({
  plan,
  onDismiss,
  onSkip,
  stampAward,
  stampRowComplete,
  onPresentOpened,
  onStampLanded,
}: FeedbackOverlayProps) {
  return (
    <StandardRewardOverlay
      plan={plan}
      onDismiss={onDismiss}
      onSkip={onSkip}
      stampAward={stampAward}
      stampRowComplete={stampRowComplete}
      onPresentOpened={onPresentOpened}
      onStampLanded={onStampLanded}
    />
  );
}
