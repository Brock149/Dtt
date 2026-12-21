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
  type SharedValue,
} from 'react-native-reanimated';
import {
  JUMP_JOY_DRAW_SCALE,
  jumpJoyBodyScale,
  PAL_SQUAD_IMAGES,
  PAL_SPRITE_FRAMES,
  SPRITE_FPS,
  SPRITE_TILE,
  hasBakedShadow,
  type CharacterId,
  type PoseId,
  type SpriteActionId,
} from '../../assets/rewards/cast';
import { useReduceMotion } from '../../utils/reduceMotion';

interface PalSquadActorProps {
  character: CharacterId;
  size: number;
  /** Looping sprite action. Defaults to cheer-jump (jump-joy). */
  action?: SpriteActionId;
  /** Still-image fallback (e.g. good_try) — skips sprite loop. */
  fixedPose?: PoseId;
  /** Kept for callers; live pool is jump-joy only. */
  celebration?: boolean;
  /** Stop looping and hold the current frame. */
  frozen?: boolean;
  /** Parent already animates entrance — skip internal pop/fade. */
  embedded?: boolean;
  reduceMotionOverride?: boolean;
}

type FrameMod = (typeof PAL_SPRITE_FRAMES)[CharacterId][SpriteActionId][number];

const androidImgProps =
  Platform.OS === 'android'
    ? ({ resizeMethod: 'scale' as const, fadeDuration: 0 } as const)
    : null;

const AnimatedImage = Animated.createAnimatedComponent(Image);

/**
 * One mounted frame. Opacity is driven on the UI thread so the 18 fps loop
 * does not wait on a React setState for every picture.
 */
const FrameLayer = React.memo(function FrameLayer({
  src,
  index,
  count,
  progress,
  drawSize,
  reduceMotion,
}: {
  src: FrameMod;
  index: number;
  count: number;
  progress: SharedValue<number>;
  drawSize: number;
  reduceMotion: boolean;
}) {
  const style = useAnimatedStyle(() => {
    if (reduceMotion || count < 2) {
      return { opacity: index === 0 ? 1 : 0 };
    }
    // Keep every bank Image slightly visible so Android does not free the
    // decoded bitmap while opacity is 0. Under long-session memory pressure,
    // opacity-0 frames were recycled and came back blank for hundreds of ms
    // (celebration Pals vanishing mid-jump). Warm opacity stays below notice.
    const safeCount = Math.max(1, count);
    const raw = Math.floor(progress.value);
    const current = Number.isFinite(raw) ? ((raw % safeCount) + safeCount) % safeCount : 0;
    const next = (current + 1) % safeCount;
    if (index === current) return { opacity: 1 };
    if (index === next || index === 0) return { opacity: 0.02 };
    return { opacity: 0.01 };
  }, [count, index, reduceMotion]);

  return (
    <AnimatedImage
      source={src}
      collapsable={false}
      style={[
        styles.buf,
        {
          width: drawSize,
          height: drawSize,
        },
        style,
      ]}
      resizeMode="contain"
      {...androidImgProps}
      accessibilityElementsHidden={index !== 0}
      importantForAccessibility={index === 0 ? 'yes' : 'no-hide-descendants'}
    />
  );
});

/**
 * Fixed-source frame bank: every frame Image mounts once with stable `require()`
 * sources. Only opacity flips — no remount, no source swap, no per-frame
 * native load callbacks. Sharpness matches build 31 discrete frames.
 * Frames play in list order at SPRITE_FPS and loop; banks may have any length.
 */
const FixedSourceFrameBank = React.memo(function FixedSourceFrameBank({
  frames,
  drawSize,
  frozen,
  reduceMotion,
  label,
}: {
  frames: FrameMod[];
  drawSize: number;
  frozen: boolean;
  reduceMotion: boolean;
  label: string;
}) {
  const count = frames.length;
  const progress = useSharedValue(0);

  // Warm-decode every frame once up front (not on the animation tick).
  useEffect(() => {
    for (const mod of frames) {
      if (typeof mod !== 'number') continue;
      const resolved = Image.resolveAssetSource(mod);
      if (resolved?.uri) {
        void Image.prefetch(resolved.uri).catch(() => undefined);
      }
    }
  }, [frames]);

  useEffect(() => {
    if (reduceMotion || count < 2) {
      cancelAnimation(progress);
      progress.value = 0;
      return;
    }
    if (frozen) {
      cancelAnimation(progress);
      return;
    }
    progress.value = 0;
    const durationMs = Math.round((count / SPRITE_FPS) * 1000);
    progress.value = withRepeat(
      withTiming(count, {
        duration: durationMs,
        easing: Easing.linear,
      }),
      -1,
      false
    );
  }, [reduceMotion, frozen, count, progress, frames]);

  return (
    <View
      collapsable={false}
      style={{ width: drawSize, height: drawSize, overflow: 'visible' }}
      accessibilityLabel={label}
    >
      {frames.map((src, i) => (
        <FrameLayer
          key={i}
          src={src}
          index={i}
          count={count}
          progress={progress}
          drawSize={drawSize}
          reduceMotion={reduceMotion}
        />
      ))}
    </View>
  );
});

/**
 * Pal Squad actor — fixed-source 512px frame bank (SPRITE_FPS).
 * Jump-joy draws at JUMP_JOY_DRAW_SCALE from the feet so pals read larger
 * without moving the baked shadow. Still PNGs only for fixedPose (good_try).
 */
export const PalSquadActor = React.memo(function PalSquadActor({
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
  const resolvedAction: SpriteActionId = action ?? 'cheer-jump';
  const frames = PAL_SPRITE_FRAMES[character][resolvedAction];
  const still =
    fixedPose != null
      ? PAL_SQUAD_IMAGES[character][fixedPose] ??
        PAL_SQUAD_IMAGES[character].cheer ??
        PAL_SQUAD_IMAGES.zoom.cheer!
      : null;

  // Celebration / embedded: stay opaque. A 0→1 entrance on remount looked like
  // pals vanishing mid-session when the reward tree re-rendered.
  const skipFadeIn = embedded || celebration;
  const scaleX = useSharedValue(skipFadeIn ? 1 : 0.35);
  const scaleY = useSharedValue(skipFadeIn ? 1 : 0.35);
  const rot = useSharedValue(0);
  const opacity = useSharedValue(skipFadeIn ? 1 : 0);

  useEffect(() => {
    if (skipFadeIn) {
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
  }, [character, resolvedAction, reduceMotion, skipFadeIn]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { scaleX: scaleX.value },
      { scaleY: scaleY.value },
      { rotate: `${rot.value}deg` },
    ],
  }));

  const drawSize = PixelRatio.roundToNearestPixel(size);
  const jumpZoom = resolvedAction === 'cheer-jump' && still == null;
  // Grow the layout box with the sprite. Android clips children that paint
  // outside their parent, which cut off feet/shadows when the sprite overflowed.
  const spriteDraw = jumpZoom
    ? PixelRatio.roundToNearestPixel(
        size * JUMP_JOY_DRAW_SCALE * jumpJoyBodyScale(character)
      )
    : drawSize;
  const boxSize = spriteDraw;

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
    <Animated.View style={[styles.wrap, { width: boxSize, height: boxSize }, animStyle]}>
      {!hasBakedShadow(character, resolvedAction) && (
        <View
          style={[
            styles.shadow,
            {
              width: spriteDraw * 0.55,
              bottom: boxSize * 0.04,
            },
          ]}
        />
      )}
      <FixedSourceFrameBank
        frames={frames}
        drawSize={spriteDraw}
        frozen={frozen}
        reduceMotion={reduceMotion}
        label={`${character} ${resolvedAction} frame-bank (${SPRITE_TILE}px)`}
      />
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'visible',
  },
  buf: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  shadow: {
    position: 'absolute',
    height: 14,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.18)',
    alignSelf: 'center',
  },
});
