import React from 'react';
import { StandardRewardOverlay } from './rewards/StandardRewardOverlay';
import type { CharacterId } from '../assets/rewards/castMeta';
import type { RewardPlan } from '../utils/rewardEngine';

interface FeedbackOverlayProps {
  plan: RewardPlan;
  onDismiss: () => void;
  /** Stamp reveal finished. Falls back to onDismiss when omitted. */
  onStampRevealDone?: () => void;
  onSkip?: () => void;
  stampAward?: CharacterId | null;
  /** True when this Present fills the last empty Pal silhouette. */
  stampRowComplete?: boolean;
  playSquadOnComplete?: boolean;
  omitSquadActors?: boolean;
  hideStampReveal?: boolean;
  onPresentOpened?: (opts: { taps: number; skipped: boolean }) => void;
  onStampLanded?: (character: CharacterId) => void;
}

/** Correct / differential / incorrect consequence overlay (FINAL v1). */
export function FeedbackOverlay({
  plan,
  onDismiss,
  onStampRevealDone,
  onSkip,
  stampAward,
  stampRowComplete,
  playSquadOnComplete,
  omitSquadActors,
  hideStampReveal,
  onPresentOpened,
  onStampLanded,
}: FeedbackOverlayProps) {
  return (
    <StandardRewardOverlay
      plan={plan}
      onDismiss={onDismiss}
      onStampRevealDone={onStampRevealDone}
      onSkip={onSkip}
      stampAward={stampAward}
      stampRowComplete={stampRowComplete}
      playSquadOnComplete={playSquadOnComplete}
      omitSquadActors={omitSquadActors}
      hideStampReveal={hideStampReveal}
      onPresentOpened={onPresentOpened}
      onStampLanded={onStampLanded}
    />
  );
}
