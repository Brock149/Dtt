import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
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
  POSE_CYCLE,
  type CharacterId,
  type PoseId,
} from '../../assets/rewards/cast';
import { useReduceMotion } from '../../utils/reduceMotion';

interface PalSquadActorProps {
  character: CharacterId;
  /** Override pose cycle (e.g. good_try / celebration only). */
  fixedPose?: PoseId;
  size: number;
  /** Prefer celebration pose as first frame when true. */
  celebration?: boolean;
  reduceMotionOverride?: boolean;
}

/**
 * Still PNG character — Reanimated spring + pose swap (~250ms) + wiggle.
 * Bottom-aligned so feet stay put across pose swaps (36px anchor).
 */
export function PalSquadActor({
  character,
  fixedPose,
  size,
  celebration = false,
  reduceMotionOverride,
}: PalSquadActorProps) {
  const reduceMotionHook = useReduceMotion();
  const reduceMotion = reduceMotionOverride ?? reduceMotionHook;
  const images = PAL_SQUAD_IMAGES[character];
  const cycle: PoseId[] = fixedPose
    ? [fixedPose]
    : celebration && images.celebration
      ? ['celebration', 'dance', 'jump', 'cheer']
      : [...POSE_CYCLE];

  const [poseIndex, setPoseIndex] = useState(0);
  const pose = cycle[poseIndex % cycle.length];
  const source = images[pose] ?? images.cheer!;

  const scaleX = useSharedValue(0.35);
  const scaleY = useSharedValue(0.35);
  const rot = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 90 });
    if (reduceMotion) {
      scaleX.value = withTiming(1, { duration: 160 });
      scaleY.value = withTiming(1, { duration: 160 });
      return;
    }
    // Spring pop + squash-and-stretch
    scaleX.value = withSequence(
      withSpring(1.18, { damping: 6, stiffness: 170 }),
      withTiming(0.92, { duration: 70 }),
      withSpring(1, { damping: 9, stiffness: 150 })
    );
    scaleY.value = withSequence(
      withSpring(0.88, { damping: 6, stiffness: 170 }),
      withTiming(1.12, { duration: 70 }),
      withSpring(1, { damping: 9, stiffness: 150 })
    );
    rot.value = withRepeat(
      withSequence(
        withTiming(-5, { duration: 140, easing: Easing.inOut(Easing.sin) }),
        withTiming(5, { duration: 140, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 120 })
      ),
      -1,
      false
    );
  }, [character, reduceMotion]);

  useEffect(() => {
    if (reduceMotion || cycle.length <= 1) return;
    const t = setInterval(() => {
      setPoseIndex((i) => (i + 1) % cycle.length);
    }, 420);
    return () => clearInterval(t);
  }, [character, reduceMotion, cycle.length]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { scaleX: scaleX.value },
      { scaleY: scaleY.value },
      { rotate: `${rot.value}deg` },
    ],
  }));

  return (
    <Animated.View style={[styles.wrap, { width: size, height: size }, animStyle]}>
      <View style={[styles.shadow, { width: size * 0.55, bottom: size * 0.04 }]} />
      <Image
        source={source}
        style={{ width: size, height: size }}
        resizeMode="contain"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  shadow: {
    position: 'absolute',
    height: 14,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.18)',
    alignSelf: 'center',
  },
});
