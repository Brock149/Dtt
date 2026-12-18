import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions, type View as RNView } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { JUMP_JOY_BODY_SCALE_MAX, JUMP_JOY_DRAW_SCALE, jumpJoyBodyScale, type CharacterId } from '../../assets/rewards/cast';
import { SQUAD } from '../../assets/rewards/castMeta';
import { getStampSlotCenter } from '../../utils/stampSlotLayout';
import { ConfettiCannons } from './ConfettiCannons';
import { PalSquadActor } from './PalSquadActor';
import { STAMP_ROW_HEIGHT, STAMP_SLOT_SIZE } from './StampRow';
import { useReduceMotion } from '../../utils/reduceMotion';

const PAL_LABEL: Record<CharacterId, string> = {
  zoom: 'Zoom',
  pop: 'Pop',
  gigi: 'Gigi',
  boba: 'Boba',
  wiggle: 'Wiggle',
};

interface PalStampRevealProps {
  character: CharacterId;
  /** Longer, calmer hold when the row is about to complete. */
  rowComplete?: boolean;
  /** Mini all-5 jump after the last stamp. Off when the session finale plays next. */
  playSquadOnComplete?: boolean;
  /** Fired when the Pal lands in its silhouette slot. */
  onLanded?: () => void;
  /** Fired when the full reveal (and optional squad-complete beat) is done. */
  onDone?: () => void;
}

/**
 * Party Present reveal: LARGE cheer-jump / jump-joy loop, freeze, then shrink-fly
 * into THAT Pal's stamp silhouette.
 */
export function PalStampReveal({
  character,
  rowComplete = false,
  playSquadOnComplete = true,
  onLanded,
  onDone,
}: PalStampRevealProps) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const short = Math.min(width, height);
  // Same ballpark as StandardRewardOverlay lead (~0.38); stay clearly huge vs stamp.
  const size = Math.round(short * 0.42);
  const jumpDrawSize = Math.round(size * JUMP_JOY_DRAW_SCALE * jumpJoyBodyScale(character));
  const rootRef = useRef<RNView | null>(null);
  const [frozen, setFrozen] = useState(false);

  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.35);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(-height * 0.04);
  const labelOpacity = useSharedValue(0);
  const completeOpacity = useSharedValue(0);
  const squadOpacity = useSharedValue(0);
  const [showSquad, setShowSquad] = useState(false);
  const landed = useRef(false);
  const finished = useRef(false);

  const markLanded = () => {
    if (landed.current) return;
    landed.current = true;
    onLanded?.();
  };

  const markDone = () => {
    if (finished.current) return;
    finished.current = true;
    onDone?.();
  };

  useEffect(() => {
    landed.current = false;
    finished.current = false;
    setFrozen(false);

    const appearMs = reduceMotion ? 100 : 220;
    const holdMs = reduceMotion ? 400 : rowComplete ? 1200 : 1000;
    const flyMs = reduceMotion ? 180 : 640;
    const settleMs = reduceMotion ? 100 : 380;
    /** Full squad jump + confetti beat after the last stamp lands. */
    const showSquadBeat = rowComplete && playSquadOnComplete;
    const squadHoldMs = showSquadBeat ? (reduceMotion ? 700 : 2200) : 0;
    const completeHoldMs = showSquadBeat ? (reduceMotion ? 400 : 900) : 0;
    const landScale = Math.max(0.18, STAMP_SLOT_SIZE / jumpDrawSize);

    let landTimer: ReturnType<typeof setTimeout> | null = null;
    let doneTimer: ReturnType<typeof setTimeout> | null = null;
    let flyScaleTimer: ReturnType<typeof setTimeout> | null = null;
    let freezeTimer: ReturnType<typeof setTimeout> | null = null;
    let squadTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;
    setShowSquad(false);
    squadOpacity.value = 0;

    const runFly = (originX: number, originY: number) => {
      if (cancelled) return;
      const slot = getStampSlotCenter(character);
      const idx = Math.max(0, SQUAD.indexOf(character));
      const fallbackX = width * ((idx + 0.5) / SQUAD.length);
      const targetX = slot?.x ?? fallbackX;
      const targetY = slot?.y ?? height - STAMP_ROW_HEIGHT / 2;
      const dx = targetX - originX;
      const dy = targetY - originY;

      opacity.value = withTiming(1, { duration: appearMs });
      // Entrance only — do NOT overwrite with a delayed landScale (that froze scale ~0.35).
      scale.value = withSequence(
        withSpring(reduceMotion ? 1 : 1.16, { damping: 7, stiffness: 130 }),
        withSpring(1, { damping: 10, stiffness: 140 })
      );
      translateX.value = 0;
      translateY.value = withSpring(0, { damping: 12, stiffness: 120 });
      labelOpacity.value = withDelay(appearMs, withTiming(1, { duration: 180 }));

      const flyStart = appearMs + holdMs;
      // Freeze cheer-jump on the hold frame before the fly shrinks to the slot.
      freezeTimer = setTimeout(() => {
        if (!cancelled) setFrozen(true);
      }, Math.max(0, flyStart - 40));

      translateX.value = withDelay(
        flyStart,
        withTiming(dx, { duration: flyMs, easing: Easing.inOut(Easing.cubic) })
      );
      translateY.value = withDelay(
        flyStart,
        withTiming(dy, { duration: flyMs, easing: Easing.inOut(Easing.cubic) })
      );
      labelOpacity.value = withDelay(
        flyStart,
        withTiming(0, { duration: Math.min(200, flyMs / 2) })
      );

      // Shrink starts at fly time via timeout so entrance scale isn't cancelled.
      flyScaleTimer = setTimeout(() => {
        if (cancelled) return;
        scale.value = withSequence(
          withTiming(landScale * 1.12, { duration: flyMs * 0.7 }),
          withSpring(landScale, { damping: 8, stiffness: 200 })
        );
      }, flyStart);

      const landAt = flyStart + flyMs;
      landTimer = setTimeout(() => {
        markLanded();
        if (showSquadBeat) {
          // Hide the tiny landed stamp; bring the full jumping squad on.
          opacity.value = withTiming(0, { duration: 160 });
          labelOpacity.value = withTiming(0, { duration: 120 });
          squadTimer = setTimeout(() => {
            if (cancelled) return;
            setShowSquad(true);
            squadOpacity.value = withTiming(1, { duration: 200 });
            completeOpacity.value = withSequence(
              withTiming(1, { duration: 160 }),
              withTiming(1, { duration: completeHoldMs + squadHoldMs }),
              withTiming(0, { duration: 180 })
            );
          }, 120);
        }
      }, landAt);

      const doneAt =
        landAt +
        settleMs +
        completeHoldMs +
        squadHoldMs +
        (showSquadBeat ? 280 : 60);
      doneTimer = setTimeout(markDone, doneAt);
    };

    const measureAndFly = () => {
      rootRef.current?.measureInWindow((x, y, w, h) => {
        if (cancelled) return;
        if (w > 0 && h > 0) {
          runFly(x + w / 2, y + h / 2);
        } else {
          runFly(width / 2, height / 2);
        }
      });
    };

    const kick = requestAnimationFrame(measureAndFly);

    return () => {
      cancelled = true;
      cancelAnimationFrame(kick);
      if (landTimer) clearTimeout(landTimer);
      if (doneTimer) clearTimeout(doneTimer);
      if (flyScaleTimer) clearTimeout(flyScaleTimer);
      if (freezeTimer) clearTimeout(freezeTimer);
      if (squadTimer) clearTimeout(squadTimer);
    };
  }, [character, rowComplete, playSquadOnComplete, reduceMotion, height, width, size, jumpDrawSize]);

  const palStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  const labelStyle = useAnimatedStyle(() => ({
    opacity: labelOpacity.value,
    transform: [{ scale: 0.92 + labelOpacity.value * 0.1 }],
  }));

  const completeStyle = useAnimatedStyle(() => ({
    opacity: completeOpacity.value,
    transform: [{ scale: 0.9 + completeOpacity.value * 0.1 }],
  }));

  const squadStyle = useAnimatedStyle(() => ({
    opacity: squadOpacity.value,
    transform: [{ scale: 0.88 + squadOpacity.value * 0.12 }],
  }));

  const squadPalSize = Math.min(
    Math.round(short * (reduceMotion ? 0.18 : 0.2)),
    Math.max(40, Math.floor((height - STAMP_ROW_HEIGHT - 120) / JUMP_JOY_DRAW_SCALE))
  );
  const squadDraw = Math.round(
    squadPalSize * JUMP_JOY_DRAW_SCALE * JUMP_JOY_BODY_SCALE_MAX
  );
  const squadOverlap = Math.max(
    0,
    Math.ceil((SQUAD.length * squadDraw - (width - 8)) / (SQUAD.length - 1))
  );

  return (
    <View ref={rootRef} style={styles.root} pointerEvents="none" collapsable={false}>
      {!reduceMotion && (
        <ConfettiCannons
          count={rowComplete ? (showSquad ? 36 : 22) : 18}
          durationMs={rowComplete ? 4200 : 2400}
        />
      )}

      {!showSquad && (
        <Animated.View style={[styles.palWrap, { width: jumpDrawSize, height: jumpDrawSize }, palStyle]}>
          <PalSquadActor
            character={character}
            size={size}
            action="cheer-jump"
            frozen={frozen}
            embedded
            reduceMotionOverride={reduceMotion}
          />
        </Animated.View>
      )}

      {!showSquad && (
        <Animated.View style={[styles.labelWrap, labelStyle]}>
          <Text style={styles.newTag}>NEW!</Text>
          <Text style={styles.name}>{PAL_LABEL[character]}</Text>
        </Animated.View>
      )}

      {showSquad && playSquadOnComplete && (
        <Animated.View style={[styles.squadWrap, squadStyle]}>
          <View style={styles.squadRow}>
            {SQUAD.map((id, index) => (
              <View
                key={id}
                style={index === 0 ? undefined : { marginLeft: -squadOverlap }}
              >
                <PalSquadActor
                  character={id}
                  size={squadPalSize}
                  action="cheer-jump"
                  embedded
                  reduceMotionOverride={reduceMotion}
                />
              </View>
            ))}
          </View>
          {rowComplete && (
            <Animated.View style={[styles.completeWrap, completeStyle]}>
              <Text style={styles.completeText}>Squad complete!</Text>
            </Animated.View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 12,
  },
  palWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  labelWrap: {
    position: 'absolute',
    top: '14%',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: 'rgba(255,253,249,0.95)',
    borderWidth: 3,
    borderColor: '#1B4332',
  },
  newTag: {
    fontWeight: '900',
    fontSize: 20,
    color: '#E76F51',
    letterSpacing: 0.5,
  },
  name: {
    fontWeight: '800',
    fontSize: 14,
    color: '#1B4332',
    marginTop: 2,
  },
  squadWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: STAMP_ROW_HEIGHT + 8,
    gap: 18,
    overflow: 'visible',
  },
  squadRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 4,
    zIndex: 4,
    paddingBottom: 8,
    overflow: 'visible',
  },
  completeWrap: {
    zIndex: 2,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: 'rgba(255,253,249,0.96)',
    borderWidth: 3,
    borderColor: '#1B4332',
  },
  completeText: {
    fontWeight: '900',
    fontSize: 20,
    color: '#E76F51',
    letterSpacing: 0.5,
  },
});
