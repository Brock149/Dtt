import * as Haptics from 'expo-haptics';
import {
  playRewardSound,
  PROMPTED_VOLUME,
  INDEPENDENT_VOLUME,
} from './sound';
import type { RewardPlan } from './rewardEngine';

export {
  resolveRewardTier,
  STREAK_MILESTONES,
  TIER_VISUALS,
  type RewardTier,
} from './rewardTier';

export async function playPlanHaptics(plan: RewardPlan): Promise<void> {
  if (plan.haptic === 'none') return;
  try {
    switch (plan.haptic) {
      case 'light_single':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'light_double':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        await delay(45);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'soft_triple':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        await delay(40);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        await delay(40);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'medium_triple':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        await delay(50);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        await delay(50);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      default:
        break;
    }
  } catch (err) {
    console.warn('[haptics]', err);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Layered sound + haptics. Sound starts immediately (not gated on haptic chain).
 * Pitch climb disabled — always default pitch.
 */
export async function playRewardFeedback(plan: RewardPlan): Promise<void> {
  if (plan.outcome === 'incorrect') {
    void playPlanHaptics(plan);
    return;
  }

  const prompted = plan.outcome === 'prompted_or_after_error_correct';
  const volume = prompted ? PROMPTED_VOLUME : INDEPENDENT_VOLUME;

  // One ding per correct answer. Extra delayed replays sounded like a second ding.
  void playRewardSound({ volume, pitchSemitones: 0 });
  void playPlanHaptics(plan);
}
