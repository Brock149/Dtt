import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import LottieView from 'lottie-react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { CHARACTER_LOTTIE } from '../../assets/rewards/cast';
import { playPresentPop, playPresentShake } from '../../utils/sound';
import { useReduceMotion } from '../../utils/reduceMotion';

/** Research (Dec 2026): one tap anywhere opens the present. No skip. */
export const PRESENT_OPEN_TAPS = 1;

const GIFT_CLOSED = require('../../assets/rewards/present/gift-closed.png');
const GIFT_BODY = require('../../assets/rewards/present/gift-body.png');
const GIFT_LID = require('../../assets/rewards/present/gift-lid.png');

/** Shake build-up, then lid pop, before the pal prize appears. */
export const PRESENT_SHAKE_MS = 900;
export const PRESENT_POP_MS = 420;

interface PartyPresentProps {
  /** Called after the shake and lid pop finish. */
  onOpened: (opts: { taps: number; skipped: boolean }) => void;
}

/**
 * Always-a-prize Party Present — wiggles on its own, then one tap anywhere
 * shakes it, pops the lid, and only then reveals the prize. Later taps do nothing.
 */
export function PartyPresent({ onOpened }: PartyPresentProps) {
  const reduceMotion = useReduceMotion();
  const opened = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [burst, setBurst] = useState(false);
  const [tapped, setTapped] = useState(false);
  const scale = useSharedValue(0.4);
  const rot = useSharedValue(0);
  const glow = useSharedValue(0.4);
  const shakeX = useSharedValue(0);
  const lidY = useSharedValue(0);
  const lidRot = useSharedValue(0);
  const lidOpacity = useSharedValue(1);
  const bodyScale = useSharedValue(1);
  const closedOpacity = useSharedValue(1);
  const openOpacity = useSharedValue(0);
  const boxFade = useSharedValue(1);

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
    return () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
  }, [reduceMotion]);

  const handleTap = () => {
    if (opened.current) return;
    opened.current = true;
    setTapped(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    void playPresentShake();
    rot.value = 0;
    const shakeMs = reduceMotion ? 280 : PRESENT_SHAKE_MS;
    const popMs = reduceMotion ? 160 : PRESENT_POP_MS;
    shakeX.value = withRepeat(
      withSequence(
        withTiming(-44, { duration: 48 }),
        withTiming(44, { duration: 48 }),
        withTiming(-36, { duration: 46 }),
        withTiming(36, { duration: 46 }),
        withTiming(-22, { duration: 42 }),
        withTiming(22, { duration: 42 }),
        withTiming(0, { duration: 40 })
      ),
      Math.max(1, Math.round(shakeMs / 312)),
      false
    );
    scale.value = withSequence(
      withTiming(1.12, { duration: Math.round(shakeMs * 0.45) }),
      withTiming(1.2, { duration: Math.round(shakeMs * 0.55) }),
      withSpring(1.28, { damping: 7, stiffness: 190 })
    );

    timers.current.push(
      setTimeout(() => {
        void playPresentPop();
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setBurst(true);
        closedOpacity.value = 0;
        openOpacity.value = 1;
        lidY.value = withTiming(reduceMotion ? -48 : -190, { duration: popMs });
        lidRot.value = withTiming(reduceMotion ? -10 : -36, { duration: popMs });
        lidOpacity.value = withTiming(0, { duration: popMs });
        bodyScale.value = withSequence(
          withTiming(1.18, { duration: Math.round(popMs * 0.4) }),
          withTiming(0.92, { duration: Math.round(popMs * 0.6) })
        );
        // Lid flies first. The prize is told to start with the pop.
        onOpened({ taps: PRESENT_OPEN_TAPS, skipped: false });
      }, shakeMs)
    );
    // After the lid has flown, fade the open box so a closed gift cannot sit
    // back on top of the prize.
    timers.current.push(
      setTimeout(() => {
        boxFade.value = withTiming(0, { duration: 180 });
      }, shakeMs + popMs)
    );
  };

  const boxStyle = useAnimatedStyle(() => ({
    opacity: boxFade.value,
    transform: [
      { translateX: shakeX.value },
      { scale: scale.value },
      { rotate: `${rot.value}deg` },
    ],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.value * 0.7,
  }));

  const closedStyle = useAnimatedStyle(() => ({
    opacity: closedOpacity.value,
  }));

  const openStyle = useAnimatedStyle(() => ({
    opacity: openOpacity.value,
  }));

  const lidStyle = useAnimatedStyle(() => ({
    opacity: lidOpacity.value,
    transform: [{ translateY: lidY.value }, { rotate: `${lidRot.value}deg` }],
  }));

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [{ scale: bodyScale.value }],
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
          <Animated.View style={[styles.layer, closedStyle]}>
            <Image source={GIFT_CLOSED} style={styles.gift} resizeMode="contain" />
          </Animated.View>
          <Animated.View style={[styles.layer, openStyle]}>
            <Animated.View style={bodyStyle}>
              <Image source={GIFT_BODY} style={styles.gift} resizeMode="contain" />
            </Animated.View>
            <Animated.View style={[styles.layer, lidStyle]}>
              <Image source={GIFT_LID} style={styles.gift} resizeMode="contain" />
            </Animated.View>
          </Animated.View>
          {burst && !reduceMotion && (
            <LottieView
              source={CHARACTER_LOTTIE.party_popper}
              autoPlay
              loop={false}
              style={styles.burst}
            />
          )}
          {!tapped && <Text style={styles.hint}>Tap!</Text>}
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
    zIndex: 6,
    elevation: 6,
    paddingBottom: 72,
  },
  glow: {
    position: 'absolute',
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: '#FFE66D',
  },
  hit: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  box: {
    width: 300,
    height: 340,
    alignItems: 'center',
    justifyContent: 'center',
  },
  layer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gift: {
    width: 280,
    height: 300,
  },
  burst: {
    position: 'absolute',
    width: 280,
    height: 280,
    top: 10,
  },
  hint: {
    position: 'absolute',
    bottom: 8,
    fontWeight: '900',
    color: '#1B4332',
    fontSize: 22,
  },
});
