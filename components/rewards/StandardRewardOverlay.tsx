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
import { FX_LOTTIE } from '../../assets/rewards/cast';
import { REWARD_PALETTE } from '../../assets/rewards/palette';
import type { CharacterId } from '../../assets/rewards/castMeta';
import { TIMING, type RewardPlan } from '../../utils/rewardEngine';
import { useReduceMotion } from '../../utils/reduceMotion';
import { ConfettiCannons } from './ConfettiCannons';
import { PalSquadActor } from './PalSquadActor';
import { PalStampReveal } from './PalStampReveal';
import { PartyPresent, PRESENT_SKIP_AFTER_MS } from './PartyPresent';

export const EXCHANGE_SKIP_AFTER_MS = PRESENT_SKIP_AFTER_MS;

interface StandardRewardOverlayProps {
  plan: RewardPlan;
  onDismiss: () => void;
  onSkip?: () => void;
  /** Stamp awarded when Party Present opens (adds to celebration). */
  stampAward?: CharacterId | null;
  /** This Present fills the last empty silhouette — bigger but calm payoff. */
  stampRowComplete?: boolean;
  onPresentOpened?: (opts: { taps: number; skipped: boolean }) => void;
  /** Fired when the revealed Pal lands in its silhouette slot. */
  onStampLanded?: (character: CharacterId) => void;
}

/** Party Arcade — Pal Squad stills + Party Present. Never blocks drag (box-none). */
export function StandardRewardOverlay({
  plan,
  onDismiss,
  onSkip,
  stampAward = null,
  stampRowComplete = false,
  onPresentOpened,
  onStampLanded,
}: StandardRewardOverlayProps) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const short = Math.min(width, height);
  const leadSize = Math.round(short * (plan.characterScale || 0.38));
  const buddySize = Math.round(leadSize * 0.72);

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
            ? 0.12
            : plan.centerMilestoneBurst
              ? 0.14
              : isGoodTry
                ? 0.1
                : 0.16;

    if (intensity > 0 && !isPresent) {
      vignette.value = withSequence(
        withTiming(intensity, { duration: 180 }),
        withTiming(0, {
          duration: Math.min(1100, (plan.centerMilestoneBurst ? 900 : plan.durationMs) * 0.55),
        })
      );
    }

    // Auto-dismiss only for non-present juice (present waits for open + reveal).
    if (isPresent) return;

    if (plan.wordPop) {
      const hold = plan.centerMilestoneBurst
        ? Math.max(600, TIMING.milestoneBurstMs - 500)
        : Math.max(700, plan.durationMs - 700);
      wordOpacity.value = withSequence(
        withTiming(1, { duration: 140 }),
        withTiming(1, { duration: hold }),
        withTiming(0, { duration: 220 })
      );
      wordScale.value = withSequence(
        withSpring(reduceMotion ? 1.04 : 1.12, { damping: 9, stiffness: 120 }),
        withSpring(1, { damping: 11, stiffness: 110 })
      );
    }

    const t = setTimeout(dismiss, plan.durationMs);
    return () => clearTimeout(t);
  }, [plan, reduceMotion]);

  // Soft vignette when present reveal starts (no explosion FX).
  useEffect(() => {
    if (!isPresent || presentPhase !== 'celebrate') return;
    vignette.value = withSequence(
      withTiming(stampRowComplete ? 0.16 : 0.1, { duration: 160 }),
      withTiming(0, { duration: stampRowComplete ? 900 : 700 })
    );
  }, [presentPhase, isPresent, stampRowComplete]);

  const handlePresentOpened = (opts: { taps: number; skipped: boolean }) => {
    onPresentOpened?.(opts);
    if (opts.skipped) {
      dismiss();
      onSkip?.();
      return;
    }
    setCanSkip(true);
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

  const burstSize = short * (reduceMotion ? 0.35 : plan.centerMilestoneBurst ? 0.55 : 0.7);
  // Present path: calm single-Pal only — no cannons / boom / horn pile.
  const showMatchFx = !isPresent && showCelebrate && !reduceMotion;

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

        {showMatchFx && plan.showConfettiCannons && (
          <ConfettiCannons count={plan.particleCount} durationMs={plan.durationMs} />
        )}

        {showMatchFx && plan.showStarburst && (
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

        {/* Non-present celebrations keep duo / word pop (slowed via TIMING). */}
        {showCelebrate && !isPresent && (
          <View
            style={[
              styles.centerColumn,
              { paddingLeft: Math.round(width * 0.22), paddingRight: 8 },
            ]}
          >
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

            {plan.wordPop && (
              <Animated.View style={[styles.wordWrap, wordStyle]}>
                <Text
                  style={[
                    styles.word,
                    {
                      fontSize: Math.min(
                        plan.centerMilestoneBurst ? 40 : 48,
                        Math.round(width * 0.085)
                      ),
                    },
                    isGoodTry && styles.wordSoft,
                  ]}
                >
                  {plan.wordPop}
                </Text>
              </Animated.View>
            )}
          </View>
        )}

        {/* Present: calm single-Pal reveal → fly into silhouette. */}
        {isPresent && presentPhase === 'celebrate' && stampAward && (
          <PalStampReveal
            character={stampAward}
            rowComplete={stampRowComplete}
            onLanded={() => onStampLanded?.(stampAward)}
            onDone={dismiss}
          />
        )}

        {/* Soft confetti only for full-row payoff — still readable. */}
        {isPresent &&
          presentPhase === 'celebrate' &&
          stampRowComplete &&
          !reduceMotion && (
            <ConfettiCannons count={16} durationMs={TIMING.albumCompleteCelebrateMs} />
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

      {/* Tap-to-skip during present reveal */}
      {isPresent && presentPhase === 'celebrate' && canSkip && (
        <Pressable
          style={styles.skipButton}
          onPress={handleSkip}
          accessibilityRole="button"
          accessibilityLabel="Skip party celebration"
        >
          <Text style={styles.skipHint}>Tap to continue</Text>
        </Pressable>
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
