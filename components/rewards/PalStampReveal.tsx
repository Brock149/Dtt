import React, { useEffect, useRef } from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { PAL_SQUAD_IMAGES, type CharacterId } from '../../assets/rewards/cast';
import { ConfettiCannons } from './ConfettiCannons';
import { STAMP_ROW_HEIGHT } from './StampRow';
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
  /** Fired when the Pal lands in its silhouette slot. */
  onLanded?: () => void;
  /** Fired when the full reveal (and optional squad-complete beat) is done. */
  onDone?: () => void;
}

/**
 * Party Present reveal: LARGE single Pal + NEW!, confetti, bounce/slam into stamp slot.
 * No 5-character BOOM / horn / explosion pile — readable for kids.
 */
export function PalStampReveal({
  character,
  rowComplete = false,
  onLanded,
  onDone,
}: PalStampRevealProps) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const short = Math.min(width, height);
  const size = Math.round(short * 0.52);
  const source = PAL_SQUAD_IMAGES[character].cheer ?? PAL_SQUAD_IMAGES.zoom.cheer!;

  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.35);
  const translateY = useSharedValue(-height * 0.06);
  const labelOpacity = useSharedValue(0);
  const completeOpacity = useSharedValue(0);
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

    const appearMs = reduceMotion ? 100 : 220;
    const holdMs = reduceMotion ? 350 : rowComplete ? 1100 : 900;
    const flyMs = reduceMotion ? 180 : 620;
    const settleMs = reduceMotion ? 100 : 380;
    const completeHoldMs = rowComplete ? (reduceMotion ? 400 : 1200) : 0;

    const flyDistance = height * 0.48 - STAMP_ROW_HEIGHT * 0.55;
    const landScale = Math.max(0.26, 52 / size);

    opacity.value = withTiming(1, { duration: appearMs });
    // Big entrance bounce
    scale.value = withSequence(
      withSpring(reduceMotion ? 1 : 1.18, { damping: 7, stiffness: 130 }),
      withSpring(1, { damping: 10, stiffness: 140 })
    );
    translateY.value = withSpring(0, { damping: 12, stiffness: 120 });
    labelOpacity.value = withDelay(
      appearMs,
      withTiming(1, { duration: 180 })
    );

    const flyStart = appearMs + holdMs;
    translateY.value = withDelay(
      flyStart,
      withTiming(flyDistance, {
        duration: flyMs,
        easing: Easing.inOut(Easing.cubic),
      })
    );
    scale.value = withDelay(
      flyStart,
      withSequence(
        withTiming(landScale * 1.15, { duration: flyMs * 0.7 }),
        withSpring(landScale, { damping: 8, stiffness: 200 })
      )
    );
    labelOpacity.value = withDelay(
      flyStart,
      withTiming(0, { duration: Math.min(200, flyMs / 2) })
    );

    const landAt = flyStart + flyMs;
    const landTimer = setTimeout(() => {
      markLanded();
      if (rowComplete) {
        completeOpacity.value = withSequence(
          withTiming(1, { duration: 160 }),
          withTiming(1, { duration: completeHoldMs }),
          withTiming(0, { duration: 180 })
        );
      }
    }, landAt);

    const doneAt = landAt + settleMs + completeHoldMs + (rowComplete ? 180 : 60);
    const doneTimer = setTimeout(markDone, doneAt);

    return () => {
      clearTimeout(landTimer);
      clearTimeout(doneTimer);
    };
  }, [character, rowComplete, reduceMotion, height, size]);

  const palStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  const labelStyle = useAnimatedStyle(() => ({
    opacity: labelOpacity.value,
    transform: [{ scale: 0.92 + labelOpacity.value * 0.1 }],
  }));

  const completeStyle = useAnimatedStyle(() => ({
    opacity: completeOpacity.value,
    transform: [{ scale: 0.9 + completeOpacity.value * 0.1 }],
  }));

  return (
    <View style={styles.root} pointerEvents="none">
      {!reduceMotion && (
        <ConfettiCannons
          count={rowComplete ? 22 : 18}
          durationMs={rowComplete ? 3600 : 2400}
        />
      )}

      <Animated.View style={[styles.palWrap, { width: size, height: size }, palStyle]}>
        <Image source={source} style={{ width: size, height: size }} resizeMode="contain" />
      </Animated.View>

      <Animated.View style={[styles.labelWrap, labelStyle]}>
        <Text style={styles.newTag}>NEW!</Text>
        <Text style={styles.name}>{PAL_LABEL[character]}</Text>
      </Animated.View>

      {rowComplete && (
        <Animated.View style={[styles.completeWrap, completeStyle]}>
          <Text style={styles.completeText}>Squad complete!</Text>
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
  },
  labelWrap: {
    position: 'absolute',
    top: '14%',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(255,253,249,0.95)',
    borderWidth: 4,
    borderColor: '#1B4332',
  },
  newTag: {
    fontWeight: '900',
    fontSize: 28,
    color: '#E76F51',
    letterSpacing: 1,
  },
  name: {
    fontWeight: '800',
    fontSize: 18,
    color: '#1B4332',
    marginTop: 2,
  },
  completeWrap: {
    position: 'absolute',
    bottom: STAMP_ROW_HEIGHT + 28,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,253,249,0.96)',
    borderWidth: 3,
    borderColor: '#1B4332',
  },
  completeText: {
    fontWeight: '900',
    fontSize: 28,
    color: '#E76F51',
    letterSpacing: 0.5,
  },
});
