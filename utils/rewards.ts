import * as Haptics from 'expo-haptics';
import { playRewardSound } from './sound';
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

/** Layered sound + haptics. Never celebrate incorrect with juice SFX. */
export async function playRewardFeedback(plan: RewardPlan): Promise<void> {
  const hapticPromise = playPlanHaptics(plan);
  if (plan.outcome === 'incorrect') {
    await hapticPromise;
    return;
  }
  // Layered + loud from arm’s length; escalate with streak / party fill.
  await Promise.all([hapticPromise, playRewardSound()]);
  if (plan.outcome === 'independent_correct') {
    setTimeout(() => {
      void playRewardSound();
    }, 90);
    if (plan.milestone != null || plan.tokenExchange || plan.edgeFireLevel >= 2) {
      setTimeout(() => {
        void playRewardSound();
      }, 180);
    }
  }
}
