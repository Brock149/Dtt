import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { REWARD_PALETTE } from '../../assets/rewards/palette';
import { BORDER_RADIUS, FONT_SIZE, SPACING } from '../../constants/theme';
import type { RewardPlan } from '../../utils/rewardEngine';
import { CelebrationVariants } from './CelebrationVariants';
import { DotMascot } from './DotMascot';

interface StandardRewardOverlayProps {
  plan: RewardPlan;
  onDismiss: () => void;
}

/**
 * FINAL v1 Standard celebration overlay.
 * Soft teal vignette only (never red flash, never >3 Hz blink).
 */
export function StandardRewardOverlay({ plan, onDismiss }: StandardRewardOverlayProps) {
  const badgeScale = useSharedValue(0.4);
  const badgeOpacity = useSharedValue(0);
  const vignette = useSharedValue(0);

  useEffect(() => {
    const intensity =
      plan.outcome === 'incorrect'
        ? 0
        : plan.tokenExchange
          ? 0.18
          : plan.outcome === 'prompted_or_after_error_correct'
            ? 0.08
            : 0.14;

    if (intensity > 0) {
      vignette.value = withSequence(
        withTiming(intensity, { duration: 100 }),
        withTiming(0, { duration: Math.min(500, plan.durationMs * 0.45) })
      );
    }

    if (plan.outcome !== 'incorrect') {
      badgeOpacity.value = withSequence(
        withTiming(1, { duration: 90 }),
        withTiming(1, { duration: Math.max(120, plan.durationMs - 280) }),
        withTiming(0, { duration: 160 })
      );
      badgeScale.value = withSequence(
        withSpring(1.08, { damping: 9, stiffness: 170 }),
        withSpring(1, { damping: 12, stiffness: 150 })
      );
    }

    const t = setTimeout(onDismiss, plan.durationMs);
    return () => clearTimeout(t);
  }, [plan]);

  const badgeStyle = useAnimatedStyle(() => ({
    opacity: badgeOpacity.value,
    transform: [{ scale: badgeScale.value }],
  }));

  const vignetteStyle = useAnimatedStyle(() => ({
    opacity: vignette.value,
  }));

  if (plan.outcome === 'incorrect') {
    return (
      <View style={styles.overlay} pointerEvents="none">
        <Text style={styles.tryAgain}>Try again</Text>
      </View>
    );
  }

  const label =
    plan.tokenExchange
      ? 'Token party!'
      : plan.milestone === 10
        ? 'Amazing streak!'
        : plan.milestone === 5 || plan.milestone === 'plus5'
          ? 'Nice streak!'
          : plan.milestone === 3
            ? '3 in a row!'
            : plan.outcome === 'prompted_or_after_error_correct'
              ? 'Good!'
              : plan.vocal ?? 'Great match!';

  return (
    <View style={styles.overlay} pointerEvents="none">
      <Animated.View
        style={[styles.vignette, { backgroundColor: REWARD_PALETTE.teal }, vignetteStyle]}
      />

      {plan.variant && plan.showParticles && (
        <CelebrationVariants
          variant={plan.variant}
          particleCount={plan.particleCount}
          durationMs={plan.durationMs}
        />
      )}

      <View style={plan.tokenExchange ? styles.dotCenter : styles.dotCorner}>
        <DotMascot
          action={plan.dotAction}
          size={plan.tokenExchange ? 120 : 64}
          fullScreen={plan.tokenExchange}
        />
      </View>

      <Animated.View
        style={[
          styles.badge,
          plan.outcome === 'prompted_or_after_error_correct' && styles.badgeLight,
          badgeStyle,
        ]}
      >
        <Text style={styles.badgeText}>{label}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  vignette: {
    ...StyleSheet.absoluteFillObject,
  },
  badge: {
    zIndex: 4,
    marginTop: SPACING.xl * 2.2,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.xl,
    backgroundColor: REWARD_PALETTE.pastelYellow,
    borderWidth: 3,
    borderColor: REWARD_PALETTE.cardWhite,
    alignItems: 'center',
  },
  badgeLight: {
    backgroundColor: REWARD_PALETTE.cardWhite,
    borderColor: REWARD_PALETTE.teal,
  },
  badgeText: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '900',
    color: '#1B4332',
  },
  tryAgain: {
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
    color: REWARD_PALETTE.softGray,
    opacity: 0.85,
  },
  dotCorner: {
    position: 'absolute',
    right: 24,
    bottom: 28,
    zIndex: 3,
  },
  dotCenter: {
    zIndex: 3,
    marginBottom: SPACING.md,
  },
});
