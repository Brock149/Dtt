import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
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

const CROSSFADE_MS = 160;

/**
 * Still PNG character — Reanimated spring + pose crossfade + wiggle.
 * Overlap outgoing/incoming poses so swaps never blank-flash.
 * Bottom-aligned so feet stay put across pose swaps.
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

  const [outgoing, setOutgoing] = useState<{
    source: NonNullable<typeof source>;
    key: number;
  } | null>(null);
  const prevSourceRef = useRef(source);
  const fadeKeyRef = useRef(0);

  const scaleX = useSharedValue(0.35);
  const scaleY = useSharedValue(0.35);
  const rot = useSharedValue(0);
  const opacity = useSharedValue(0);
  const incomingOpacity = useSharedValue(1);
  const outgoingOpacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 90 });
    if (reduceMotion) {
      scaleX.value = withTiming(1, { duration: 160 });
      scaleY.value = withTiming(1, { duration: 160 });
      return;
    }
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
    }, 350);
    return () => clearInterval(t);
  }, [character, reduceMotion, cycle.length]);

  // Crossfade when the pose image changes — keep previous frame until new is opaque.
  useEffect(() => {
    const prev = prevSourceRef.current;
    prevSourceRef.current = source;
    if (prev === source || reduceMotion) {
      incomingOpacity.value = 1;
      outgoingOpacity.value = 0;
      setOutgoing(null);
      return;
    }
    fadeKeyRef.current += 1;
    const key = fadeKeyRef.current;
    setOutgoing({ source: prev, key });
    incomingOpacity.value = 0;
    outgoingOpacity.value = 1;
    incomingOpacity.value = withTiming(1, { duration: CROSSFADE_MS });
    outgoingOpacity.value = withTiming(0, { duration: CROSSFADE_MS });
    const clear = setTimeout(() => {
      setOutgoing((cur) => (cur?.key === key ? null : cur));
    }, CROSSFADE_MS + 40);
    return () => clearTimeout(clear);
  }, [source, reduceMotion]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { scaleX: scaleX.value },
      { scaleY: scaleY.value },
      { rotate: `${rot.value}deg` },
    ],
  }));

  const incomingStyle = useAnimatedStyle(() => ({
    opacity: incomingOpacity.value,
  }));

  const outgoingStyle = useAnimatedStyle(() => ({
    opacity: outgoingOpacity.value,
  }));

  return (
    <Animated.View style={[styles.wrap, { width: size, height: size }, animStyle]}>
      <View style={[styles.shadow, { width: size * 0.55, bottom: size * 0.04 }]} />
      {outgoing && (
        <Animated.Image
          source={outgoing.source}
          style={[styles.poseLayer, { width: size, height: size }, outgoingStyle]}
          resizeMode="contain"
        />
      )}
      <Animated.Image
        source={source}
        style={[styles.poseLayer, { width: size, height: size }, incomingStyle]}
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
  poseLayer: {
    position: 'absolute',
    left: 0,
    bottom: 0,
  },
  shadow: {
    position: 'absolute',
    height: 14,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.18)',
    alignSelf: 'center',
  },
});
