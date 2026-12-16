import React, { useEffect } from 'react';
import { Image, PixelRatio, Platform, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  PAL_SQUAD_IMAGES,
  PAL_SPRITE_SHEETS,
  SPRITE_FPS,
  SPRITE_FRAME_COUNT,
  SPRITE_TILE,
  type CharacterId,
  type PoseId,
  type SpriteActionId,
} from '../../assets/rewards/cast';
import { useReduceMotion } from '../../utils/reduceMotion';

interface PalSquadActorProps {
  character: CharacterId;
  size: number;
  /** Looping sprite action. Defaults to bounce-wiggle. */
  action?: SpriteActionId;
  /** Still-image fallback (e.g. good_try) — skips sprite loop. */
  fixedPose?: PoseId;
  /** Prefer cheer-jump when no action passed and celebration. */
  celebration?: boolean;
  /** Stop looping and hold the current frame. */
  frozen?: boolean;
  /** Parent already animates entrance — skip internal pop/fade. */
  embedded?: boolean;
  reduceMotionOverride?: boolean;
}

const androidImgProps =
  Platform.OS === 'android'
    ? ({ resizeMethod: 'scale' as const, fadeDuration: 0 } as const)
    : null;

/**
 * Pal Squad actor — one 512px sheet Image + Reanimated translateX crop.
 * Source never changes after mount (no per-frame native Image load callbacks).
 * Still PNGs only for fixedPose (good_try) or reduce-motion.
 */
export function PalSquadActor({
  character,
  size,
  action,
  fixedPose,
  celebration = false,
  frozen = false,
  embedded = false,
  reduceMotionOverride,
}: PalSquadActorProps) {
  const reduceMotionHook = useReduceMotion();
  const reduceMotion = reduceMotionOverride ?? reduceMotionHook;
  const resolvedAction: SpriteActionId =
    action ?? (celebration ? 'cheer-jump' : 'bounce-wiggle');
  const sheet = PAL_SPRITE_SHEETS[character][resolvedAction];
  const still =
    fixedPose != null
      ? PAL_SQUAD_IMAGES[character][fixedPose] ??
        PAL_SQUAD_IMAGES[character].cheer ??
        PAL_SQUAD_IMAGES.zoom.cheer!
      : null;

  const scaleX = useSharedValue(embedded ? 1 : 0.35);
  const scaleY = useSharedValue(embedded ? 1 : 0.35);
  const rot = useSharedValue(0);
  const opacity = useSharedValue(embedded ? 1 : 0);
  /** 0 .. FRAME_COUNT — UI-thread scrubber; floor → frame index. */
  const progress = useSharedValue(0);

  const drawSize = PixelRatio.roundToNearestPixel(size);
  const sheetW = PixelRatio.roundToNearestPixel(drawSize * SPRITE_FRAME_COUNT);

  useEffect(() => {
    if (embedded) {
      opacity.value = 1;
      scaleX.value = 1;
      scaleY.value = 1;
      rot.value = 0;
      return;
    }
    opacity.value = withTiming(1, { duration: 90 });
    if (reduceMotion) {
      scaleX.value = withTiming(1, { duration: 160 });
      scaleY.value = withTiming(1, { duration: 160 });
      return;
    }
    scaleX.value = withSequence(
      withSpring(1.12, { damping: 7, stiffness: 160 }),
      withTiming(0.96, { duration: 60 }),
      withSpring(1, { damping: 10, stiffness: 150 })
    );
    scaleY.value = withSequence(
      withSpring(0.92, { damping: 7, stiffness: 160 }),
      withTiming(1.06, { duration: 60 }),
      withSpring(1, { damping: 10, stiffness: 150 })
    );
    rot.value = withRepeat(
      withSequence(
        withTiming(-3, { duration: 160, easing: Easing.inOut(Easing.sin) }),
        withTiming(3, { duration: 160, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 140 })
      ),
      -1,
      false
    );
  }, [character, resolvedAction, reduceMotion, embedded]);

  useEffect(() => {
    if (still || reduceMotion) {
      cancelAnimation(progress);
      progress.value = 0;
      return;
    }
    if (frozen) {
      // Hold current frame on the UI thread — do not restart or change source.
      cancelAnimation(progress);
      return;
    }
    progress.value = 0;
    const durationMs = Math.round((SPRITE_FRAME_COUNT / SPRITE_FPS) * 1000);
    progress.value = withRepeat(
      withTiming(SPRITE_FRAME_COUNT, {
        duration: durationMs,
        easing: Easing.linear,
      }),
      -1,
      false
    );
  }, [still, reduceMotion, frozen, character, resolvedAction, sheet]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { scaleX: scaleX.value },
      { scaleY: scaleY.value },
      { rotate: `${rot.value}deg` },
    ],
  }));

  const sheetStyle = useAnimatedStyle(() => {
    const i = Math.floor(progress.value) % SPRITE_FRAME_COUNT;
    return {
      transform: [{ translateX: -i * drawSize }],
    };
  });

  if (still) {
    return (
      <Animated.View style={[styles.wrap, { width: drawSize, height: drawSize }, animStyle]}>
        <View style={[styles.shadow, { width: drawSize * 0.55, bottom: drawSize * 0.04 }]} />
        <Image
          source={still}
          style={{ width: drawSize, height: drawSize }}
          resizeMode="contain"
          {...androidImgProps}
        />
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[styles.wrap, { width: drawSize, height: drawSize }, animStyle]}>
      <View style={[styles.shadow, { width: drawSize * 0.55, bottom: drawSize * 0.04 }]} />
      <View style={[styles.clip, { width: drawSize, height: drawSize }]}>
        <Animated.Image
          source={sheet}
          style={[{ width: sheetW, height: drawSize }, sheetStyle]}
          resizeMode="stretch"
          {...androidImgProps}
          accessibilityLabel={`${character} ${resolvedAction} sprite sheet (${SPRITE_TILE}px)`}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  clip: {
    overflow: 'hidden',
  },
  shadow: {
    position: 'absolute',
    height: 14,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.18)',
    alignSelf: 'center',
  },
});
