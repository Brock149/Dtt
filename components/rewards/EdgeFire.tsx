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
import { useReduceMotion } from '../../utils/reduceMotion';

interface EdgeFireProps {
  level: 0 | 1 | 2 | 3;
  /** Keep flames in the play area under the HUD band. */
  topInset?: number;
}

function flameSize(level: 1 | 2 | 3, reduceMotion: boolean): number {
  if (reduceMotion) return level >= 3 ? 56 : 44;
  if (level >= 3) return 96;
  if (level >= 2) return 78;
  return 64;
}

/**
 * Streak “on fire” — looping Noto fire Lotties at corners + mid-edges.
 * Code regression (plain ember circles) replaced; works on Android + iOS.
 * WCAG: looped flame animation, pulse ≤ ~1 Hz, no red strobe.
 */
export function EdgeFire({ level, topInset = 0 }: EdgeFireProps) {
  const reduceMotion = useReduceMotion();
  const pulse = useSharedValue(0.5);

  useEffect(() => {
    if (level <= 0) {
      pulse.value = withTiming(0, { duration: 400 });
      return;
    }
    if (reduceMotion) {
      pulse.value = withTiming(0.55, { duration: 200 });
      return;
    }
    pulse.value = withRepeat(
      withTiming(level >= 3 ? 0.95 : level >= 2 ? 0.8 : 0.65, {
        duration: 900,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true
    );
  }, [level, reduceMotion]);

  const frameStyle = useAnimatedStyle(() => ({
    opacity: pulse.value * 0.85,
    borderWidth: level >= 3 ? 8 : level >= 2 ? 6 : 5,
    borderColor:
      level >= 3
        ? 'rgba(255, 209, 102, 0.9)'
        : level >= 2
          ? 'rgba(255, 140, 66, 0.85)'
          : 'rgba(255, 159, 67, 0.8)',
  }));

  const rainbowStyle = useAnimatedStyle(() => ({
    opacity: level >= 3 ? pulse.value * 0.5 : 0,
  }));

  if (level <= 0) return null;

  const lv = level as 1 | 2 | 3;
  const size = flameSize(lv, reduceMotion);
  const mid = Math.round(size * 0.85);
  const loop = !reduceMotion;

  const fire = (style: object, s: number = size) => (
    <LottieView
      source={CHARACTER_LOTTIE.fire}
      autoPlay
      loop={loop}
      style={[{ width: s, height: s, position: 'absolute' }, style]}
    />
  );

  return (
    <View style={[styles.wrap, { top: topInset }]} pointerEvents="none">
      <Animated.View style={[styles.frame, frameStyle]} />
      {level >= 3 && <Animated.View style={[styles.rainbow, rainbowStyle]} />}

      {/* Corners */}
      {fire({ left: 2, top: 2 })}
      {fire({ right: 2, top: 2 })}
      {fire({ left: 2, bottom: 2 })}
      {fire({ right: 2, bottom: 2 })}

      {/* Mid-edges — denser at higher streaks */}
      {fire({ left: 2, top: '42%' }, mid)}
      {fire({ right: 2, top: '42%' }, mid)}
      {fire({ bottom: 2, left: '46%' }, mid)}
      {level >= 2 && fire({ top: 2, left: '46%' }, mid)}
      {level >= 3 && (
        <>
          {fire({ left: 2, top: '22%' }, Math.round(mid * 0.9))}
          {fire({ right: 2, top: '22%' }, Math.round(mid * 0.9))}
          {fire({ left: 2, top: '62%' }, Math.round(mid * 0.9))}
          {fire({ right: 2, top: '62%' }, Math.round(mid * 0.9))}
        </>
      )}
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
});
