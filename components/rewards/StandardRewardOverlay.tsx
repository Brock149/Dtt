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
import type { CharacterId } from '../../assets/rewards/castMeta';
import { TIMING, type RewardPlan } from '../../utils/rewardEngine';
import { useReduceMotion } from '../../utils/reduceMotion';
import { ConfettiCannons } from './ConfettiCannons';
import { PalSquadActor } from './PalSquadActor';
import { PartyPresent, PRESENT_SKIP_AFTER_MS } from './PartyPresent';
import { StampSlam } from './StampSlam';

export const EXCHANGE_SKIP_AFTER_MS = PRESENT_SKIP_AFTER_MS;

interface StandardRewardOverlayProps {
  plan: RewardPlan;
  onDismiss: () => void;
  onSkip?: () => void;
  /** Stamp awarded when Party Present opens (adds to celebration). */
  stampAward?: CharacterId | null;
  /** This Present fills the last empty silhouette — bigger squad + confetti. */
  stampRowComplete?: boolean;
  onPresentOpened?: (opts: { taps: number; skipped: boolean }) => void;
}

/** Party Arcade — Pal Squad stills + Party Present. Never blocks drag (box-none). */
export function StandardRewardOverlay({
  plan,
  onDismiss,
  onSkip,
  stampAward = null,
  stampRowComplete = false,
  onPresentOpened,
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
  const [presentPhase, setPresentPhase] = useState<'box' | 'celebrate' | 'done'>(
    plan.showPresent ? 'box' : 'celebrate'
  );
  const dismissed = useRef(false);
  const isExchange = plan.tokenExchange === true;
  const isGoodTry = plan.outcome === 'prompted_or_after_error_correct';
  const isPresent = plan.showPresent === true;
  const showCelebrate = !isPresent || presentPhase === 'celebrate';

  const dismiss = () => {
    if (dismissed.current) return;
    dismissed.current = true;
    onDismiss();
  };

  useEffect(() => {
    dismissed.current = false;
    setCanSkip(false);
    setPresentPhase(plan.showPresent ? 'box' : 'celebrate');

    const intensity =
      plan.outcome === 'incorrect'
        ? 0
        : reduceMotion
          ? 0.08
          : plan.showPresent
            ? 0.22
            : plan.centerMilestoneBurst
              ? 0.16
              : isGoodTry
                ? 0.1
                : 0.18;

    if (intensity > 0 && (!isPresent || presentPhase === 'celebrate')) {
      vignette.value = withSequence(
        withTiming(intensity, { duration: 120 }),
        withTiming(0, {
          duration: Math.min(700, (plan.centerMilestoneBurst ? 500 : plan.durationMs) * 0.5),
        })
      );
    }

    // Auto-dismiss only for non-present juice (present waits for open).
    if (isPresent) return;

    if (plan.wordPop) {
      const hold = plan.centerMilestoneBurst
        ? Math.max(280, TIMING.milestoneBurstMs - 350)
        : Math.max(400, plan.durationMs - 450);
      wordOpacity.value = withSequence(
        withTiming(1, { duration: 80 }),
        withTiming(1, { duration: hold }),
        withTiming(0, { duration: 160 })
      );
      wordScale.value = withSequence(
        withSpring(reduceMotion ? 1.04 : 1.15, { damping: 8, stiffness: 160 }),
        withSpring(1, { damping: 10, stiffness: 140 })
      );
    }

    const t = setTimeout(dismiss, plan.durationMs);
    return () => clearTimeout(t);
  }, [plan, reduceMotion]);

  // After present opens → celebrate then dismiss (longer when stamp row completes)
  useEffect(() => {
    if (!isPresent || presentPhase !== 'celebrate') return;

    const celebrateMs = stampRowComplete
      ? TIMING.albumCompleteCelebrateMs
      : TIMING.presentCelebrateMs;

    if (plan.wordPop || stampRowComplete) {
      wordOpacity.value = withSequence(
        withTiming(1, { duration: 80 }),
        withTiming(1, { duration: celebrateMs - 400 }),
        withTiming(0, { duration: 160 })
      );
      wordScale.value = withSequence(
        withSpring(reduceMotion ? 1.04 : stampRowComplete ? 1.22 : 1.18, {
          damping: 8,
          stiffness: 160,
        }),
        withSpring(1, { damping: 10, stiffness: 140 })
      );
    }
    vignette.value = withSequence(
      withTiming(stampRowComplete ? 0.34 : 0.28, { duration: 100 }),
      withTiming(0, { duration: stampRowComplete ? 700 : 500 })
    );

    const t = setTimeout(dismiss, celebrateMs);
    return () => clearTimeout(t);
  }, [presentPhase, isPresent, reduceMotion, stampRowComplete]);

  const handlePresentOpened = (opts: { taps: number; skipped: boolean }) => {
    onPresentOpened?.(opts);
    if (opts.skipped) {
      dismiss();
      onSkip?.();
      return;
    }
    setPresentPhase('celebrate');
  };

  const handleSkip = () => {
    if (!canSkip || dismissed.current) return;
    if (isPresent && presentPhase === 'box') {
      handlePresentOpened({ taps: 0, skipped: true });
      return;
    }
    dismiss();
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

  const burstSize = short * (reduceMotion ? 0.4 : plan.centerMilestoneBurst ? 0.7 : 0.85);
  const showHeavyFx = !reduceMotion && showCelebrate;
  const confettiMs = plan.centerMilestoneBurst
    ? TIMING.milestoneBurstMs
    : isPresent
      ? stampRowComplete
        ? TIMING.albumCompleteCelebrateMs
        : TIMING.presentCelebrateMs
      : plan.durationMs;

  return (
    <View style={styles.overlay} pointerEvents="box-none">
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Animated.View
          style={[
            styles.vignette,
            {
              backgroundColor: isPresent
                ? REWARD_PALETTE.pastelYellow
                : REWARD_PALETTE.teal,
            },
            vignetteStyle,
          ]}
        />

        {showHeavyFx && (plan.showConfettiCannons || stampRowComplete) && (
          <ConfettiCannons
            count={stampRowComplete ? Math.max(plan.particleCount, 28) : plan.particleCount}
            durationMs={confettiMs}
          />
        )}

        {showCelebrate && plan.showStarburst && (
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
                width: width * 0.5,
                height: width * 0.5,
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
                width: width * 0.45,
                height: width * 0.45,
                right: width * 0.05,
                top: height * 0.1,
              }}
            />
          </>
        )}

        {showHeavyFx && isPresent && (
          <LottieView
            source={FX_LOTTIE.finale_confetti}
            autoPlay
            loop={false}
            style={{ position: 'absolute', width, height }}
          />
        )}

        {showCelebrate && (
          <View
            style={[
              styles.centerColumn,
              { paddingLeft: Math.round(width * 0.22), paddingRight: 8 },
            ]}
          >
            {plan.showSquad || isPresent ? (
              <View style={styles.squadRow}>
                {SQUAD.map((id) => (
                  <PalSquadActor
                    key={id}
                    character={id}
                    size={stampRowComplete ? Math.round(squadSize * 1.08) : squadSize}
                    celebration={stampRowComplete || id === 'zoom'}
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
                    celebration={!!plan.centerMilestoneBurst}
                  />
                )}
                {plan.variant && !isGoodTry && (
                  <PalSquadActor character={plan.variant} size={buddySize} />
                )}
              </View>
            )}

            {stampAward && isPresent && (
              <StampSlam character={stampAward} size={Math.round(short * 0.28)} />
            )}

            {(plan.wordPop || stampRowComplete) && (
              <Animated.View style={[styles.wordWrap, wordStyle]}>
                <Text
                  style={[
                    styles.word,
                    {
                      fontSize: Math.min(
                        stampRowComplete
                          ? 48
                          : plan.centerMilestoneBurst
                            ? 44
                            : 52,
                        Math.round(width * 0.09)
                      ),
                    },
                    isGoodTry && !stampRowComplete && styles.wordSoft,
                  ]}
                >
                  {stampRowComplete ? 'Squad complete!' : plan.wordPop}
                </Text>
              </Animated.View>
            )}
          </View>
        )}
      </View>

      {isPresent && presentPhase === 'box' && (
        <PartyPresent
          onOpened={handlePresentOpened}
          onSkipReady={() => setCanSkip(true)}
          canSkip={canSkip}
          onSkip={handleSkip}
        />
      )}

      {isExchange && !isPresent && onSkip && canSkip && (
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
