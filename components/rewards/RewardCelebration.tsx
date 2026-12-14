import React, { useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import LottieView from 'lottie-react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  REWARD_LOTTIE,
  TIER_VISUALS,
  type RewardTier,
} from '../../assets/rewards/config';
import { BORDER_RADIUS, COLORS, FONT_SIZE, SPACING } from '../../constants/theme';
import { ConfettiBurst } from './ConfettiBurst';

interface RewardCelebrationProps {
  tier: RewardTier;
  onDismiss: () => void;
}

export function RewardCelebration({ tier, onDismiss }: RewardCelebrationProps) {
  const { width, height } = useWindowDimensions();
  const visual = TIER_VISUALS[tier];
  const shortest = Math.min(width, height);
  const lottieSize = Math.round(shortest * visual.lottieScale);

  const badgeScale = useSharedValue(0.35);
  const badgeOpacity = useSharedValue(0);
  const flashOpacity = useSharedValue(0);

  useEffect(() => {
    flashOpacity.value = withSequence(
      withTiming(tier === 'match' ? 0.12 : 0.22, { duration: 120 }),
      withTiming(0, { duration: 420 })
    );
    badgeOpacity.value = withSequence(
      withTiming(1, { duration: 120 }),
      withTiming(1, { duration: visual.durationMs - 320 }),
      withTiming(0, { duration: 200 })
    );
    badgeScale.value = withSequence(
      withSpring(1.12, { damping: 8, stiffness: 180 }),
      withSpring(1, { damping: 12, stiffness: 160 })
    );

    const t = setTimeout(onDismiss, visual.durationMs);
    return () => clearTimeout(t);
  }, [tier]);

  const badgeStyle = useAnimatedStyle(() => ({
    opacity: badgeOpacity.value,
    transform: [{ scale: badgeScale.value }],
  }));

  const flashStyle = useAnimatedStyle(() => ({
    opacity: flashOpacity.value,
  }));

  return (
    <View style={styles.overlay} pointerEvents="none">
      <Animated.View
        style={[
          styles.flash,
          {
            backgroundColor:
              tier === 'finale' || tier === 'streak10'
                ? COLORS.yellow
                : COLORS.green,
          },
          flashStyle,
        ]}
      />

      <ConfettiBurst
        count={visual.particleCount}
        durationMs={visual.durationMs}
      />

      <View style={styles.lottieWrap}>
        <LottieView
          source={REWARD_LOTTIE[visual.lottie]}
          autoPlay
          loop={false}
          style={{ width: lottieSize, height: lottieSize }}
        />
      </View>

      <Animated.View style={[styles.badge, badgeStyle]}>
        <Text style={styles.badgeEmoji}>{visual.badgeEmoji}</Text>
        <Text style={styles.badgeText}>{visual.badgeText}</Text>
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
  flash: {
    ...StyleSheet.absoluteFillObject,
  },
  lottieWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  badge: {
    zIndex: 3,
    marginTop: SPACING.xl * 2,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.xl,
    backgroundColor: COLORS.yellow,
    borderWidth: 3,
    borderColor: COLORS.surface,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  badgeEmoji: {
    fontSize: 40,
    marginBottom: 2,
  },
  badgeText: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '900',
    color: COLORS.text,
  },
});
