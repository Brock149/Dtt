import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { FX_LOTTIE, JUMP_JOY_BODY_SCALE_MAX, JUMP_JOY_DRAW_SCALE, pickSpriteAction } from '../../assets/rewards/cast';
import { REWARD_PALETTE } from '../../assets/rewards/palette';
import { COLORS } from '../../constants/theme';
import { SQUAD, type CharacterId } from '../../assets/rewards/castMeta';
import { TIMING, type RewardPlan } from '../../utils/rewardEngine';
import { playPresentYay } from '../../utils/sound';
import { useReduceMotion } from '../../utils/reduceMotion';
import { ConfettiCannons } from './ConfettiCannons';
import { PalSquadActor } from './PalSquadActor';
import { PalStampReveal } from './PalStampReveal';
import { PartyPresent, PRESENT_POP_MS } from './PartyPresent';
import { STAMP_ROW_HEIGHT } from './StampRow';

/** Present no longer skips; leftover constant kept for older exchange juice. */
export const EXCHANGE_SKIP_AFTER_MS = 800;

type PresentPhase = 'match' | 'box' | 'reveal' | 'done';

interface StandardRewardOverlayProps {
  plan: RewardPlan;
  onDismiss: () => void;
  onStampRevealDone?: () => void;
  onSkip?: () => void;
  /** Stamp awarded when Party Present opens. */
  stampAward?: CharacterId | null;
  /** This Present fills the last empty silhouette. */
  stampRowComplete?: boolean;
  /** When false, last-stamp reveal skips the mini all-5 beat (session finale follows). */
  playSquadOnComplete?: boolean;
  /** Game screen already has the five jumping pals mounted. */
  omitSquadActors?: boolean;
  /** Hide the landed stamp pal once the all-5 stage is already up. */
  hideStampReveal?: boolean;
  onPresentOpened?: (opts: { taps: number; skipped: boolean }) => void;
  onStampLanded?: (character: CharacterId) => void;
}

/** Party Arcade — match juice, then optional Party Present bonus. Never blocks drag. */
export function StandardRewardOverlay({
  plan,
  onDismiss,
  onStampRevealDone,
  onSkip,
  stampAward = null,
  stampRowComplete = false,
  playSquadOnComplete = true,
  omitSquadActors = false,
  hideStampReveal = false,
  onPresentOpened,
  onStampLanded,
}: StandardRewardOverlayProps) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const short = Math.min(width, height);
  const leadSize = Math.round(short * (plan.characterScale || 0.38));
  // Both duo Pals use the same intended jump size. Pairing only picks who appears.
  const duoPalSize = leadSize;
  // Sprite boxes include transparent side padding, so a small overlap brings the bodies closer.
  const duoOverlap = Math.round(duoPalSize * 0.42);
  const squadPalSize = Math.min(
    Math.round(leadSize * 0.62),
    // Leave room under the row so the word banner sits below feet/shadows.
    Math.max(48, Math.floor((height - 168) / JUMP_JOY_DRAW_SCALE))
  );
  const squadDraw = Math.round(
    squadPalSize * JUMP_JOY_DRAW_SCALE * JUMP_JOY_BODY_SCALE_MAX
  );
  // Sprites have wide transparent side padding, so boxes can overlap a little
  // and still keep every Pal fully on screen at the larger zoom.
  const squadOverlap = Math.max(
    0,
    Math.ceil((SQUAD.length * squadDraw - (width - 8)) / (SQUAD.length - 1))
  );
  const isSquadFinale = plan.showSquad === true;

  // Jump-joy only for now (other dances parked).
  const { leadAction, buddyAction } = useMemo(() => {
    const jump = pickSpriteAction();
    return { leadAction: jump, buddyAction: jump };
  }, [plan]);

  const wordScale = useSharedValue(0.2);
  const wordOpacity = useSharedValue(0);
  const vignette = useSharedValue(0);
  const [canSkip, setCanSkip] = useState(false);
  const [presentPhase, setPresentPhase] = useState<PresentPhase>(
    plan.showPresent ? 'match' : 'match'
  );
  const [holdPresent, setHoldPresent] = useState(false);
  const dismissed = useRef(false);
  const isExchange = plan.tokenExchange === true;
  const isGoodTry = plan.outcome === 'prompted_or_after_error_correct';
  const isPresent = plan.showPresent === true;
  const showMatchJuice = !isPresent || presentPhase === 'match';
  const showPresentBox = isPresent && (presentPhase === 'box' || holdPresent);
  const showPresentReveal = isPresent && presentPhase === 'reveal';

  const dismiss = () => {
    if (dismissed.current) return;
    dismissed.current = true;
    onDismiss();
  };

  useEffect(() => {
    dismissed.current = false;
    setCanSkip(false);
    setPresentPhase(plan.showPresent ? 'match' : 'match');
    setHoldPresent(false);

    const intensity =
      plan.outcome === 'incorrect'
        ? 0
        : reduceMotion
          ? 0.08
          : plan.centerMilestoneBurst
            ? 0.14
            : isGoodTry
              ? 0.1
              : 0.16;

    if (intensity > 0 && showMatchJuice && !plan.showSquad) {
      vignette.value = withSequence(
        withTiming(intensity, { duration: 140 }),
        withTiming(0, {
          duration: Math.min(900, (plan.centerMilestoneBurst ? 700 : plan.durationMs) * 0.5),
        })
      );
    } else if (plan.showSquad) {
      vignette.value = 0;
    }

    if (plan.outcome === 'incorrect') {
      const t = setTimeout(dismiss, plan.durationMs);
      return () => clearTimeout(t);
    }

    if (plan.wordPop && showMatchJuice) {
      const hold = plan.centerMilestoneBurst
        ? Math.max(500, TIMING.milestoneBurstMs - 450)
        : Math.max(560, plan.durationMs - 600);
      // Squad finale word must be visible on the first party frame.
      if (plan.showSquad) wordOpacity.value = 1;
      wordOpacity.value = withSequence(
        withTiming(1, { duration: plan.showSquad ? 0 : 120 }),
        withTiming(1, { duration: hold }),
        withTiming(0, { duration: 180 })
      );
      wordScale.value = withSequence(
        withSpring(reduceMotion ? 1.04 : 1.12, { damping: 9, stiffness: 130 }),
        withSpring(1, { damping: 11, stiffness: 120 })
      );
    }

    // Meter-full: normal match juice first, then Party Present box.
    if (isPresent) {
      const t = setTimeout(() => {
        setPresentPhase('box');
        setCanSkip(false);
      }, TIMING.presentMatchFirstMs);
      return () => clearTimeout(t);
    }

    const t = setTimeout(dismiss, plan.durationMs);
    return () => clearTimeout(t);
  }, [plan, reduceMotion]);

  useEffect(() => {
    if (!showPresentReveal) return;
    vignette.value = withSequence(
      withTiming(stampRowComplete ? 0.14 : 0.1, { duration: 140 }),
      withTiming(0, { duration: stampRowComplete ? 800 : 600 })
    );
  }, [showPresentReveal, stampRowComplete]);

  const handlePresentOpened = (opts: { taps: number; skipped: boolean }) => {
    onPresentOpened?.(opts);
    setHoldPresent(true);
    // Let the lid fly before the Pal jumps out of the open box.
    setTimeout(() => {
      setPresentPhase('reveal');
      void playPresentYay();
    }, reduceMotion ? 80 : 200);
    setTimeout(() => setHoldPresent(false), PRESENT_POP_MS + 280);
  };

  const handleSkip = () => {
    if (!canSkip || dismissed.current) return;
    if (isPresent) return;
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
  const showMatchFx = showMatchJuice && !reduceMotion;

  // Full-screen overlay (no draw-pile padding). Mounted at game root.
  return (
    <View
      style={[
        styles.overlay,
        isSquadFinale && styles.squadStage,
        isSquadFinale && omitSquadActors && styles.squadStageClear,
      ]}
      pointerEvents="box-none"
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Animated.View
          style={[
            styles.vignette,
            {
              backgroundColor:
                showPresentBox || showPresentReveal
                  ? REWARD_PALETTE.pastelYellow
                  : REWARD_PALETTE.teal,
            },
            vignetteStyle,
          ]}
        />

        {showMatchFx && plan.showConfettiCannons && !(isSquadFinale && omitSquadActors) && (
          <ConfettiCannons count={plan.particleCount} durationMs={plan.durationMs} />
        )}

        {showMatchFx && plan.showStarburst && !(isSquadFinale && omitSquadActors) && (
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

        {showMatchJuice && (
          <View
            style={[
              styles.centerColumn,
              styles.rewardColumn,
              // Keep the word banner above the silhouette strip and fully on screen.
              { paddingBottom: STAMP_ROW_HEIGHT + 12 },
              isSquadFinale && styles.squadColumn,
              isSquadFinale && omitSquadActors && styles.squadWordOnly,
            ]}
          >
            <View style={[styles.duoRow, styles.palRow, isSquadFinale && styles.squadRow]}>
              {plan.showSquad
                ? omitSquadActors
                  ? null
                  : SQUAD.map((id, index) => (
                    <View
                      key={id}
                      style={
                        index === 0
                          ? undefined
                          : { marginLeft: -squadOverlap }
                      }
                    >
                      <PalSquadActor
                        character={id}
                        size={squadPalSize}
                        action={leadAction}
                        celebration
                        embedded
                      />
                    </View>
                  ))
                : (
                  <>
                    {plan.lead && (
                      <PalSquadActor
                        key={`lead-${plan.lead}`}
                        character={plan.lead}
                        size={duoPalSize}
                        action={isGoodTry ? undefined : leadAction}
                        fixedPose={isGoodTry ? 'good_try' : undefined}
                        // Opaque entrance for every correct juice — remounts
                        // must not fade pals out mid-celebration.
                        celebration
                      />
                    )}
                    {plan.variant && !isGoodTry && (
                      <View
                        key={`buddy-${plan.variant}`}
                        style={{ marginLeft: -duoOverlap }}
                      >
                        <PalSquadActor
                          character={plan.variant}
                          size={duoPalSize}
                          action={buddyAction}
                          celebration
                        />
                      </View>
                    )}
                  </>
                )}
            </View>

            {plan.wordPop && !(isSquadFinale && omitSquadActors) && (
              <Animated.View
                style={[
                  styles.wordWrap,
                  isSquadFinale && styles.squadWordWrap,
                  wordStyle,
                ]}
              >
                <Text
                  style={[
                    styles.word,
                    {
                      fontSize: Math.min(
                        plan.centerMilestoneBurst ? 30 : 36,
                        Math.round(width * 0.064)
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

      </View>

      {showPresentBox && <PartyPresent onOpened={handlePresentOpened} />}

      {showPresentReveal && stampAward && (
        <View
          style={[styles.revealWrap, hideStampReveal && styles.hiddenReveal]}
          pointerEvents={hideStampReveal ? 'none' : 'auto'}
        >
          <PalStampReveal
            character={stampAward}
            rowComplete={stampRowComplete}
            playSquadOnComplete={playSquadOnComplete}
            onLanded={() => onStampLanded?.(stampAward)}
            onDone={onStampRevealDone ?? dismiss}
          />
        </View>
      )}

      {/* Present reveal swallows later taps so they cannot cancel the Pal fly. */}
      {showPresentReveal && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => undefined}
          accessibilityRole="button"
          accessibilityLabel="Party present reward"
        />
      )}

      {isExchange && !isPresent && onSkip && canSkip && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleSkip}
          accessibilityRole="button"
          accessibilityLabel="Skip party celebration"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2000,
    elevation: 40,
    overflow: 'visible',
  },
  squadStageClear: {
    backgroundColor: 'transparent',
  },
  revealWrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
    elevation: 20,
  },
  hiddenReveal: {
    opacity: 0,
  },
  squadStage: {
    backgroundColor: COLORS.background,
  },
  vignette: {
    ...StyleSheet.absoluteFillObject,
  },
  centerColumn: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 8,
    overflow: 'visible',
  },
  rewardColumn: {
    gap: 8,
  },
  duoRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    overflow: 'visible',
  },
  palRow: {
    zIndex: 4,
  },
  squadColumn: {
    paddingBottom: 20,
    gap: 22,
  },
  squadWordOnly: {
    justifyContent: 'flex-end',
    paddingBottom: 48,
  },
  squadRow: {
    zIndex: 4,
    paddingBottom: 10,
  },
  wordWrap: {
    zIndex: 2,
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(255,253,249,0.92)',
    borderWidth: 3,
    borderColor: '#1B4332',
  },
  squadWordWrap: {
    zIndex: 2,
    marginTop: 0,
  },
  word: {
    fontWeight: '900',
    color: '#E76F51',
    textAlign: 'center',
    letterSpacing: 0.5,
    textShadowColor: '#1B4332',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 0,
  },
  wordSoft: {
    color: '#2A9D8F',
    fontSize: 21,
  },
  tryAgain: {
    fontSize: 18,
    fontWeight: '700',
    color: REWARD_PALETTE.softGray,
    textAlign: 'center',
    marginTop: '40%',
  },
});
