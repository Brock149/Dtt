import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useReduceMotion } from '../../utils/reduceMotion';

interface EdgeFireProps {
  level: 0 | 1 | 2 | 3;
  /** Keep glow below the HUD so it never covers the Party meter. */
  topInset?: number;
}

/**
 * Persistent streak “on fire” edge glow — abstract frame only.
 * Corner emoji flames removed (they collided with the HUD).
 * Steady pulse ≤ ~1 Hz; no red strobe. Reduce Motion → static soft frame.
 */
export function EdgeFire({ level, topInset = 0 }: EdgeFireProps) {
  const reduceMotion = useReduceMotion();
  const pulse = useSharedValue(0.45);

  useEffect(() => {
    if (level <= 0) {
      pulse.value = withTiming(0, { duration: 400 });
      return;
    }
    if (reduceMotion) {
      pulse.value = withTiming(0.4, { duration: 200 });
      return;
    }
    pulse.value = withRepeat(
      withTiming(level >= 3 ? 0.9 : level >= 2 ? 0.72 : 0.55, {
        duration: 900,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true
    );
  }, [level, reduceMotion]);

  const frameStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
    borderWidth: level >= 3 ? 10 : level >= 2 ? 8 : 6,
    borderColor:
      level >= 3
        ? 'rgba(255, 209, 102, 0.95)'
        : level >= 2
          ? 'rgba(231, 111, 81, 0.9)'
          : 'rgba(255, 159, 67, 0.85)',
  }));

  const rainbowStyle = useAnimatedStyle(() => ({
    opacity: level >= 3 ? pulse.value * 0.55 : 0,
  }));

  const emberStyle = useAnimatedStyle(() => ({
    opacity: pulse.value * 0.7,
  }));

  if (level <= 0) return null;

  return (
    <View style={[styles.wrap, { top: topInset }]} pointerEvents="none">
      <Animated.View style={[styles.frame, frameStyle]} />
      {level >= 3 && <Animated.View style={[styles.rainbow, rainbowStyle]} />}
      {/* Soft ember blobs along the edges — abstract, not character art */}
      <Animated.View style={[styles.ember, styles.emberTL, emberStyle]} />
      <Animated.View style={[styles.ember, styles.emberTR, emberStyle]} />
      <Animated.View style={[styles.ember, styles.emberBL, emberStyle]} />
      <Animated.View style={[styles.ember, styles.emberBR, emberStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 40,
  },
  frame: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 8,
  },
  rainbow: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 4,
    borderRadius: 10,
    borderTopColor: '#FF6B6B',
    borderRightColor: '#FFD166',
    borderBottomColor: '#06D6A0',
    borderLeftColor: '#118AB2',
  },
  ember: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 159, 67, 0.55)',
  },
  emberTL: { left: 6, top: 6 },
  emberTR: { right: 6, top: 6 },
  emberBL: { left: 6, bottom: 6 },
  emberBR: { right: 6, bottom: 6 },
});
