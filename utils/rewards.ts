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
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        await delay(40);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'soft_triple':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
        await delay(40);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        await delay(40);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
        break;
      case 'medium_triple':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        await delay(45);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        await delay(45);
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

/** Sound + haptics for a planned consequence. Never celebrate incorrect with juice SFX. */
export async function playRewardFeedback(plan: RewardPlan): Promise<void> {
  const hapticPromise = playPlanHaptics(plan);
  if (plan.outcome === 'incorrect') {
    await hapticPromise;
    return;
  }
  // Softer path still plays reward SFX (existing WAV pool); volume differential is perceptual via shorter window.
  await Promise.all([hapticPromise, playRewardSound()]);
}
