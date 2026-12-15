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
import { CHARACTER_LOTTIE, FX_LOTTIE, SQUAD } from '../../assets/rewards/cast';
import { REWARD_PALETTE } from '../../assets/rewards/palette';
import type { RewardPlan } from '../../utils/rewardEngine';
import { useReduceMotion } from '../../utils/reduceMotion';
import { ConfettiCannons } from './ConfettiCannons';
import { PalSquadActor } from './PalSquadActor';

export const EXCHANGE_SKIP_AFTER_MS = 800;

interface StandardRewardOverlayProps {
  plan: RewardPlan;
  onDismiss: () => void;
  onSkip?: () => void;
}

/** Party Arcade — Pal Squad stills + abstract FX. Never blocks drag (box-none). */
export function StandardRewardOverlay({
  plan,
  onDismiss,
  onSkip,
}: StandardRewardOverlayProps) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const short = Math.min(width, height);
  const leadSize = Math.round(short * (plan.characterScale || 0.38));
  const buddySize = Math.round(leadSize * 0.72);
  const squadSize = Math.round(short * 0.28);

  const wordScale = useSharedValue(0.2);
  const wordOpacity = useSharedValue(0);
  const vignette = useSharedValue(0);
  const [canSkip, setCanSkip] = useState(false);
  const dismissed = useRef(false);
  const isExchange = plan.tokenExchange === true;
  const isGoodTry = plan.outcome === 'prompted_or_after_error_correct';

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
            : isGoodTry
              ? 0.1
              : 0.2;

    if (intensity > 0) {
      vignette.value = withSequence(
        withTiming(intensity, { duration: 120 }),
        withTiming(0, { duration: Math.min(700, plan.durationMs * 0.5) })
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

  const burstSize = short * (reduceMotion ? 0.45 : 0.85);
  const showHeavyFx = !reduceMotion;

  return (
    <View style={styles.overlay} pointerEvents="box-none">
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
            style={{ position: 'absolute', width, height }}
          />
        )}

        {/* Keep cast in the example-card area — never over the draw pile (~22% left). */}
        <View
          style={[
            styles.centerColumn,
            { paddingLeft: Math.round(width * 0.22), paddingRight: 8 },
          ]}
        >
          {plan.showSquad ? (
            <View style={styles.squadRow}>
              {SQUAD.map((id) => (
                <PalSquadActor
                  key={id}
                  character={id}
                  size={squadSize}
                  celebration={id === 'zoom'}
                />
              ))}
            </View>
          ) : (
            <View style={styles.duoRow}>
              {plan.lead && (
                <PalSquadActor
                  character={plan.lead}
                  size={leadSize}
                  fixedPose={isGoodTry ? 'good_try' : undefined}
                  celebration={!!plan.milestone || plan.tokenExchange}
                />
              )}
              {plan.variant && !isGoodTry && (
                <PalSquadActor character={plan.variant} size={buddySize} />
              )}
            </View>
          )}

          {plan.wordPop && (
            <Animated.View style={[styles.wordWrap, wordStyle]}>
              <Text
                style={[
                  styles.word,
                  { fontSize: Math.min(52, Math.round(width * 0.09)) },
                  isGoodTry && styles.wordSoft,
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
    paddingBottom: 8,
  },
  duoRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 8,
  },
  squadRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 4,
    flexWrap: 'nowrap',
  },
  wordWrap: {
    zIndex: 6,
    marginTop: 6,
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
