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
    // Prefer impact + notification for a stronger Taptic pulse on iPhone.
    // (notificationAsync alone can feel faint; both are no-ops if System Haptics is off.)
    switch (level) {
      case 'light':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'medium':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'heavy':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        break;
      case 'success':
      default:
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
    }
  } catch (err) {
    // Unsupported device / simulator — log so silent System Haptics isn't confused with a crash.
    console.warn('[haptics]', err);
  }
}

/** Sound + haptics for a correct answer. Never call on incorrect. */
export async function playRewardFeedback(
  tier: RewardTier,
  opts: { soundEnabled?: boolean; hapticsEnabled?: boolean } = {}
): Promise<void> {
  const { soundEnabled = true, hapticsEnabled = true } = opts;
  const visual = TIER_VISUALS[tier];
  // Fire haptics immediately — don't wait on sound load/replay.
  const hapticPromise = playRewardHaptics(visual.haptic, hapticsEnabled);
  if (soundEnabled) {
    await Promise.all([hapticPromise, playRewardSound()]);
  } else {
    await hapticPromise;
  }
}
