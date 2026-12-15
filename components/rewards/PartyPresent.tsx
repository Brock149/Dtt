import React, { useEffect, useRef, useState } from 'react';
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

/** Silent skip ready after this (no on-screen “Tap to continue” label). */
export const PRESENT_SKIP_AFTER_MS = 800;

interface PartyPresentProps {
  /** Called after 2 taps open the present (or skip). */
  onOpened: (opts: { taps: number; skipped: boolean }) => void;
  onSkipReady?: () => void;
  /** Therapist skip once ready — silent full-screen tap, no text. */
  canSkip?: boolean;
  onSkip?: () => void;
}

/**
 * Always-a-prize Party Present — 2 taps (shake → open). No rarity / near-miss.
 * Tap 2 hands off immediately (no shrink-to-nothing hitch before reveal).
 */
export function PartyPresent({
  onOpened,
  onSkipReady,
  canSkip = false,
  onSkip,
}: PartyPresentProps) {
  const reduceMotion = useReduceMotion();
  const [taps, setTaps] = useState(0);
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
    }
    const t = setTimeout(() => onSkipReady?.(), PRESENT_SKIP_AFTER_MS);
    return () => clearTimeout(t);
  }, [reduceMotion]);

  const finish = (skipped: boolean, tapCount: number) => {
    if (opened.current) return;
    opened.current = true;
    onOpened({ taps: tapCount, skipped });
  };

  const handleTap = () => {
    if (opened.current) return;
    const next = taps + 1;
    setTaps(next);
    void Haptics.impactAsync(
      next >= 2
        ? Haptics.ImpactFeedbackStyle.Medium
        : Haptics.ImpactFeedbackStyle.Light
    );
    if (next === 1) {
      if (!reduceMotion) {
        rot.value = withSequence(
          withTiming(-10, { duration: 90 }),
          withTiming(10, { duration: 90 }),
          withTiming(-8, { duration: 80 }),
          withTiming(8, { duration: 80 }),
          withTiming(0, { duration: 80 })
        );
        scale.value = withSequence(
          withSpring(1.08, { damping: 6, stiffness: 160 }),
          withSpring(1, { damping: 10, stiffness: 140 })
        );
      }
      return;
    }
    // Tap 2 — seamless handoff into reveal.
    scale.value = withSpring(1.12, { damping: 9, stiffness: 160 });
    fade.value = withTiming(0, { duration: reduceMotion ? 80 : 140 });
    finish(false, next);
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
    <View style={styles.wrap} pointerEvents="box-none">
      {/* Silent skip layer — no text eating space */}
      {canSkip && onSkip && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            finish(true, taps);
            onSkip();
          }}
          accessibilityRole="button"
          accessibilityLabel="Skip party present"
        />
      )}
      <Animated.View style={[styles.glow, glowStyle]} pointerEvents="none" />
      <Pressable
        onPress={handleTap}
        accessibilityRole="button"
        accessibilityLabel="Open party present"
        style={styles.hit}
      >
        <Animated.View style={[styles.box, boxStyle]}>
          <Text style={styles.bow}>🎀</Text>
          <Text style={styles.gift}>🎁</Text>
          <Text style={styles.hint}>
            {taps === 0 ? 'Tap!' : taps === 1 ? 'Again!' : '…'}
          </Text>
        </Animated.View>
      </Pressable>
    </View>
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
