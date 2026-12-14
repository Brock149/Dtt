import * as Haptics from 'expo-haptics';
import { TIER_VISUALS, type HapticLevel, type RewardTier } from '../assets/rewards/config';
import { playRewardSound } from './sound';

export {
  resolveRewardTier,
  STREAK_MILESTONES,
  TIER_VISUALS,
  type RewardTier,
} from './rewardTier';

export async function playRewardHaptics(
  level: HapticLevel,
  enabled = true
): Promise<void> {
  if (!enabled) return;
  try {
    switch (level) {
      case 'light':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'medium':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'heavy':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        break;
      case 'success':
      default:
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
    }
  } catch {
    // Devices without haptics — ignore
  }
}

/** Sound + haptics for a correct answer. Never call on incorrect. */
export async function playRewardFeedback(
  tier: RewardTier,
  opts: { soundEnabled?: boolean; hapticsEnabled?: boolean } = {}
): Promise<void> {
  const { soundEnabled = true, hapticsEnabled = true } = opts;
  const visual = TIER_VISUALS[tier];
  if (soundEnabled) {
    await playRewardSound();
  }
  await playRewardHaptics(visual.haptic, hapticsEnabled);
}
