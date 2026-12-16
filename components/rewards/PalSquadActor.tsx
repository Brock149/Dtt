import React, { useEffect, useRef, useState } from 'react';
import { Image, PixelRatio, Platform, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  PAL_SQUAD_IMAGES,
  PAL_SPRITE_FRAMES,
  SPRITE_FPS,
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

type FrameMod = (typeof PAL_SPRITE_FRAMES)[CharacterId][SpriteActionId][number];

const androidImgProps =
  Platform.OS === 'android'
    ? ({ resizeMethod: 'scale' as const, fadeDuration: 0 } as const)
    : null;

/**
 * Dual-buffer frame flip — two Images stay mounted so the next frame is
 * already decoded under the visible one. Flip opacity only; never unmount or
 * replace the visible source (that caused blank flashes on Android).
 */
function DualBufferLoop({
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
  /** Visible buffer is A when true. */
  const [showA, setShowA] = useState(true);
  const [idxA, setIdxA] = useState(0);
  const [idxB, setIdxB] = useState(() => (count > 1 ? 1 : 0));
  const visibleRef = useRef(0);
  const showARef = useRef(true);

  useEffect(() => {
    visibleRef.current = 0;
    showARef.current = true;
    setShowA(true);
    setIdxA(0);
    setIdxB(count > 1 ? 1 : 0);
    for (const mod of frames) {
      if (typeof mod !== 'number') continue;
      const resolved = Image.resolveAssetSource(mod);
      if (resolved?.uri) {
        void Image.prefetch(resolved.uri).catch(() => undefined);
      }
    }
  }, [frames, count]);

  useEffect(() => {
    if (reduceMotion || frozen || count < 2) return;
    const ms = Math.round(1000 / SPRITE_FPS);
    const t = setInterval(() => {
      const cur = visibleRef.current;
      const next = (cur + 1) % count;
      const after = (next + 1) % count;
      const wasA = showARef.current;
      // Reveal the back buffer (already decoded as `next`), restock the hidden one.
      if (wasA) setIdxA(after);
      else setIdxB(after);
      showARef.current = !wasA;
      setShowA(!wasA);
      visibleRef.current = next;
    }, ms);
    return () => clearInterval(t);
  }, [reduceMotion, frozen, count]);

  if (reduceMotion || count < 2) {
    return (
      <Image
        source={frames[0]}
        style={{ width: drawSize, height: drawSize }}
        resizeMode="contain"
        {...androidImgProps}
        accessibilityLabel={label}
      />
    );
  }

  return (
    <View style={{ width: drawSize, height: drawSize }}>
      <Image
        source={frames[idxA] ?? frames[0]}
        style={[
          styles.buf,
          { width: drawSize, height: drawSize, opacity: showA ? 1 : 0 },
        ]}
        resizeMode="contain"
        {...androidImgProps}
        accessibilityElementsHidden={!showA}
        importantForAccessibility={showA ? 'yes' : 'no-hide-descendants'}
      />
      <Image
        source={frames[idxB] ?? frames[0]}
        style={[
          styles.buf,
          { width: drawSize, height: drawSize, opacity: showA ? 0 : 1 },
        ]}
        resizeMode="contain"
        {...androidImgProps}
        accessibilityElementsHidden={showA}
        importantForAccessibility={showA ? 'no-hide-descendants' : 'yes'}
        accessibilityLabel={label}
      />
    </View>
  );
}

/**
 * Pal Squad actor — discrete 512px frames (~12 fps) with spring pop.
 * Dual-buffer Image flip avoids blank flashes between frames.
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
  const frames = PAL_SPRITE_FRAMES[character][resolvedAction];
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

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { scaleX: scaleX.value },
      { scaleY: scaleY.value },
      { rotate: `${rot.value}deg` },
    ],
  }));

  const drawSize = PixelRatio.roundToNearestPixel(size);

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
      <DualBufferLoop
        frames={frames}
        drawSize={drawSize}
        frozen={frozen}
        reduceMotion={reduceMotion}
        label={`${character} ${resolvedAction} sprite (${SPRITE_TILE}px)`}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'flex-end',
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
