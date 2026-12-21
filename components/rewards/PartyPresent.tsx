import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useReduceMotion } from '../../utils/reduceMotion';

/** Research (Dec 2026): one tap anywhere opens the present. No skip. */
export const PRESENT_OPEN_TAPS = 1;

interface PartyPresentProps {
  /** Called after one tap anywhere opens the present. */
  onOpened: (opts: { taps: number; skipped: boolean }) => void;
}

/**
 * Always-a-prize Party Present — wiggles on its own, then one tap anywhere
 * opens it. Later taps do nothing. No skip.
 */
export function PartyPresent({ onOpened }: PartyPresentProps) {
  const reduceMotion = useReduceMotion();
  const opened = useRef(false);
  const scale = useSharedValue(0.4);
  const rot = useSharedValue(0);
  const glow = useSharedValue(0.4);
  const fade = useSharedValue(1);

  useEffect(() => {
    scale.value = withSpring(1, { damping: 8, stiffness: 140 });
    if (!reduceMotion) {
      glow.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 560 }),
          withTiming(0.45, { duration: 560 })
        ),
        -1,
        false
      );
      rot.value = withRepeat(
        withSequence(
          withTiming(-7, { duration: 280 }),
          withTiming(7, { duration: 280 }),
          withTiming(-5, { duration: 240 }),
          withTiming(5, { duration: 240 }),
          withTiming(0, { duration: 220 })
        ),
        -1,
        false
      );
    }
  }, [reduceMotion]);

  const handleTap = () => {
    if (opened.current) return;
    opened.current = true;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    scale.value = withSpring(1.12, { damping: 9, stiffness: 160 });
    fade.value = withTiming(0, { duration: reduceMotion ? 80 : 140 });
    onOpened({ taps: PRESENT_OPEN_TAPS, skipped: false });
  };

  const boxStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ scale: scale.value }, { rotate: `${rot.value}deg` }],
    shadowOpacity: 0.25 + glow.value * 0.35,
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.value * 0.55 * fade.value,
  }));

  return (
    <Pressable
      style={styles.wrap}
      onPress={handleTap}
      accessibilityRole="button"
      accessibilityLabel="Open party present"
    >
      <Animated.View style={[styles.glow, glowStyle]} pointerEvents="none" />
      <View style={styles.hit} pointerEvents="none">
        <Animated.View style={[styles.box, boxStyle]}>
          <Text style={styles.bow}>🎀</Text>
          <Text style={styles.gift}>🎁</Text>
          <Text style={styles.hint}>Tap!</Text>
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 8,
  },
  glow: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: '#FFE66D',
  },
  hit: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  box: {
    width: 160,
    height: 160,
    borderRadius: 24,
    backgroundColor: '#E76F51',
    borderWidth: 5,
    borderColor: '#1B4332',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#E76F51',
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 16,
    elevation: 12,
  },
  bow: {
    position: 'absolute',
    top: -18,
    fontSize: 42,
  },
  gift: {
    fontSize: 72,
  },
  hint: {
    marginTop: 4,
    fontWeight: '900',
    color: '#FFF',
    fontSize: 16,
  },
});
