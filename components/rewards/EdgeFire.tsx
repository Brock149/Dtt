import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import LottieView from 'lottie-react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { CHARACTER_LOTTIE } from '../../assets/rewards/cast';

interface EdgeFireProps {
  level: 0 | 1 | 2 | 3;
}

/**
 * Persistent streak “on fire” frame.
 * Steady animated glow + corner fire Lotties — no >3 Hz flash, no red strobe.
 */
export function EdgeFire({ level }: EdgeFireProps) {
  const pulse = useSharedValue(0.45);

  useEffect(() => {
    if (level <= 0) {
      pulse.value = withTiming(0, { duration: 400 });
      return;
    }
    pulse.value = withRepeat(
      withTiming(level >= 3 ? 0.85 : level >= 2 ? 0.7 : 0.55, {
        duration: 900,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true
    );
  }, [level]);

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

  if (level <= 0) return null;

  const fireSize = level >= 3 ? 110 : level >= 2 ? 90 : 72;

  return (
    <View style={styles.wrap} pointerEvents="none">
      <Animated.View style={[styles.frame, frameStyle]} />
      {level >= 3 && <Animated.View style={[styles.rainbow, rainbowStyle]} />}
      <LottieView
        source={CHARACTER_LOTTIE.fire}
        autoPlay
        loop
        style={[styles.fire, { width: fireSize, height: fireSize, left: 4, top: 4 }]}
      />
      <LottieView
        source={CHARACTER_LOTTIE.fire}
        autoPlay
        loop
        style={[styles.fire, { width: fireSize, height: fireSize, right: 4, top: 4 }]}
      />
      <LottieView
        source={CHARACTER_LOTTIE.fire}
        autoPlay
        loop
        style={[styles.fire, { width: fireSize, height: fireSize, left: 4, bottom: 4 }]}
      />
      <LottieView
        source={CHARACTER_LOTTIE.fire}
        autoPlay
        loop
        style={[styles.fire, { width: fireSize, height: fireSize, right: 4, bottom: 4 }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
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
  fire: {
    position: 'absolute',
  },
});
