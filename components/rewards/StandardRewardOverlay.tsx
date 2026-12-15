import React, { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import LottieView from 'lottie-react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { CHARACTER_LOTTIE, FX_LOTTIE } from '../../assets/rewards/cast';
import { REWARD_PALETTE } from '../../assets/rewards/palette';
import type { RewardPlan } from '../../utils/rewardEngine';
import { useReduceMotion } from '../../utils/reduceMotion';
import { ConfettiCannons } from './ConfettiCannons';

/** Spec: therapist tap-through after 800 ms on exchange. */
export const EXCHANGE_SKIP_AFTER_MS = 800;

interface StandardRewardOverlayProps {
  plan: RewardPlan;
  onDismiss: () => void;
  /** Called when therapist taps to skip a meter-full exchange. */
  onSkip?: () => void;
}

/**
 * Party Arcade celebration — visuals never steal the pan responder.
 * Skip is a small button only (full-screen Pressable broke Android drag after meter-full).
 */
export function StandardRewardOverlay({
  plan,
  onDismiss,
  onSkip,
}: StandardRewardOverlayProps) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const charSize = Math.round(
    Math.min(width, height) * (plan.characterScale || 0.38) * (reduceMotion ? 0.85 : 1)
  );
  const wordScale = useSharedValue(0.2);
  const wordOpacity = useSharedValue(0);
  const charScale = useSharedValue(0.35);
  const charOpacity = useSharedValue(0);
  const vignette = useSharedValue(0);
  const [canSkip, setCanSkip] = useState(false);
  const dismissed = useRef(false);

  const isExchange = plan.tokenExchange === true;

  useEffect(() => {
    dismissed.current = false;
    setCanSkip(false);

    const intensity =
      plan.outcome === 'incorrect'
        ? 0
        : reduceMotion
          ? 0.08
          : plan.tokenExchange
            ? 0.28
            : plan.outcome === 'prompted_or_after_error_correct'
              ? 0.1
              : 0.2;

    if (intensity > 0) {
      vignette.value = withSequence(
        withTiming(intensity, { duration: 120 }),
        withTiming(0, { duration: Math.min(700, plan.durationMs * 0.5) })
      );
    }

    if (plan.outcome !== 'incorrect') {
      charOpacity.value = withTiming(1, { duration: 100 });
      if (reduceMotion) {
        charScale.value = withSequence(
          withTiming(1.04, { duration: 120 }),
          withTiming(1, { duration: 180 })
        );
      } else {
        charScale.value = withSequence(
          withSpring(1.12, { damping: 7, stiffness: 160 }),
          withSpring(1, { damping: 10, stiffness: 140 })
        );
      }
      if (plan.wordPop) {
        wordOpacity.value = withSequence(
          withTiming(1, { duration: 80 }),
          withTiming(1, { duration: Math.max(400, plan.durationMs - 450) }),
          withTiming(0, { duration: 180 })
        );
        wordScale.value = withSequence(
          withSpring(reduceMotion ? 1.04 : 1.15, { damping: 8, stiffness: 160 }),
          withSpring(1, { damping: 10, stiffness: 140 })
        );
      }
    }

    let skipTimer: ReturnType<typeof setTimeout> | undefined;
    if (isExchange && onSkip) {
      skipTimer = setTimeout(() => setCanSkip(true), EXCHANGE_SKIP_AFTER_MS);
    }

    const t = setTimeout(() => {
      if (!dismissed.current) {
        dismissed.current = true;
        onDismiss();
      }
    }, plan.durationMs);

    return () => {
      clearTimeout(t);
      if (skipTimer) clearTimeout(skipTimer);
    };
  }, [plan, reduceMotion]);

  const handleSkip = () => {
    if (!canSkip || dismissed.current) return;
    dismissed.current = true;
    onSkip?.();
  };

  const charStyle = useAnimatedStyle(() => ({
    opacity: charOpacity.value,
    transform: [{ scale: charScale.value }],
  }));

  const wordStyle = useAnimatedStyle(() => ({
    opacity: wordOpacity.value,
    transform: [{ scale: wordScale.value }],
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

  const characterSource =
    plan.variant != null ? CHARACTER_LOTTIE[plan.variant] : CHARACTER_LOTTIE.party_face;

  const burstSize = Math.min(width, height) * (reduceMotion ? 0.45 : 0.85);
  const showHeavyFx = !reduceMotion;

  return (
    <View style={styles.overlay} pointerEvents="box-none">
      {/* Visuals never capture touches — keeps PanResponder alive after meter-full. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Animated.View
          style={[
            styles.vignette,
            {
              backgroundColor: plan.tokenExchange
                ? REWARD_PALETTE.pastelYellow
                : REWARD_PALETTE.teal,
            },
            vignetteStyle,
          ]}
        />

        {showHeavyFx && plan.showConfettiCannons && (
          <ConfettiCannons count={plan.particleCount} durationMs={plan.durationMs} />
        )}

        {plan.showStarburst && (
          <LottieView
            source={FX_LOTTIE.starburst}
            autoPlay
            loop={false}
            style={{
              position: 'absolute',
              width: burstSize,
              height: burstSize,
              alignSelf: 'center',
              top: (height - burstSize) / 2,
            }}
          />
        )}

        {showHeavyFx && plan.showFireworks && (
          <>
            <LottieView
              source={CHARACTER_LOTTIE.collision}
              autoPlay
              loop={false}
              style={{
                position: 'absolute',
                width: width * 0.55,
                height: width * 0.55,
                left: width * 0.05,
                top: height * 0.08,
              }}
            />
            <LottieView
              source={CHARACTER_LOTTIE.party_popper}
              autoPlay
              loop={false}
              style={{
                position: 'absolute',
                width: width * 0.5,
                height: width * 0.5,
                right: width * 0.05,
                top: height * 0.1,
              }}
            />
            <LottieView
              source={FX_LOTTIE.confetti_cannon}
              autoPlay
              loop={false}
              style={{
                position: 'absolute',
                width: width * 0.7,
                height: height * 0.7,
                top: height * 0.05,
              }}
            />
          </>
        )}

        {showHeavyFx && plan.tokenExchange && (
          <LottieView
            source={FX_LOTTIE.finale_confetti}
            autoPlay
            loop={false}
            style={{
              position: 'absolute',
              width: width,
              height: height,
            }}
          />
        )}

        <View style={styles.centerColumn}>
          <Animated.View style={[styles.characterWrap, charStyle]}>
            <LottieView
              source={characterSource}
              autoPlay
              loop={!reduceMotion}
              style={{ width: charSize, height: charSize }}
            />
          </Animated.View>

          {plan.wordPop && (
            <Animated.View style={[styles.wordWrap, wordStyle]}>
              <Text
                style={[
                  styles.word,
                  {
                    fontSize: Math.min(52, Math.round(width * 0.09)),
                  },
                  plan.outcome === 'prompted_or_after_error_correct' && styles.wordSoft,
                ]}
              >
                {plan.wordPop}
              </Text>
            </Animated.View>
          )}
        </View>
      </View>

      {isExchange && onSkip && canSkip && (
        <Pressable
          style={styles.skipButton}
          onPress={handleSkip}
          accessibilityRole="button"
          accessibilityLabel="Skip party celebration"
        >
          <Text style={styles.skipHint}>Tap to continue</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
  },
  vignette: {
    ...StyleSheet.absoluteFillObject,
  },
  centerColumn: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  characterWrap: {
    zIndex: 5,
    marginBottom: 8,
  },
  wordWrap: {
    zIndex: 6,
    marginTop: 4,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: 'rgba(255,253,249,0.92)',
    borderWidth: 4,
    borderColor: '#1B4332',
  },
  word: {
    fontWeight: '900',
    color: '#E76F51',
    textAlign: 'center',
    letterSpacing: 1,
    textShadowColor: '#1B4332',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 0,
  },
  wordSoft: {
    color: '#2A9D8F',
    fontSize: 28,
  },
  tryAgain: {
    fontSize: 22,
    fontWeight: '700',
    color: REWARD_PALETTE.softGray,
    textAlign: 'center',
    marginTop: '40%',
  },
  skipButton: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    zIndex: 20,
  },
  skipHint: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1B4332',
    backgroundColor: 'rgba(255,253,249,0.95)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#1B4332',
  },
});
