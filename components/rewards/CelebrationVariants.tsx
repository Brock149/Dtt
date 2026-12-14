import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { REWARD_PALETTE } from '../../assets/rewards/palette';
import type { CelebrationVariant } from '../../utils/rewardEngine';

const PASTELS = [
  REWARD_PALETTE.pastelYellow,
  REWARD_PALETTE.pastelBlue,
  REWARD_PALETTE.pastelPink,
  REWARD_PALETTE.pastelLilac,
  REWARD_PALETTE.success,
  REWARD_PALETTE.teal,
];

/** Soft particles — fade/scale only; no luminance blink >3 Hz (WCAG). */
function SoftParticle({
  delay,
  color,
  size,
  endX,
  endY,
  duration,
  round,
}: {
  delay: number;
  color: string;
  size: number;
  endX: number;
  endY: number;
  duration: number;
  round: boolean;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(
      delay,
      withTiming(1, { duration, easing: Easing.out(Easing.cubic) })
    );
  }, []);

  const style = useAnimatedStyle(() => ({
    opacity: 1 - t.value,
    transform: [
      { translateX: endX * t.value },
      { translateY: endY * t.value + 20 * t.value * t.value },
      { scale: 1 - 0.3 * t.value },
    ],
  }));

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          width: size,
          height: round ? size : size * 0.5,
          borderRadius: round ? size / 2 : 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

function CheckSparkle() {
  const scale = useSharedValue(0.4);
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withTiming(1, { duration: 100 });
    scale.value = withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) });
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));
  return (
    <Animated.View style={style}>
      <Svg width={72} height={72} viewBox="0 0 72 72">
        <Path
          d="M18 38 L30 50 L54 22"
          stroke={REWARD_PALETTE.teal}
          strokeWidth={6}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Animated.View>
  );
}

function HighFiveCards() {
  const rotL = useSharedValue(-18);
  const rotR = useSharedValue(18);
  useEffect(() => {
    rotL.value = withTiming(-6, { duration: 280 });
    rotR.value = withTiming(6, { duration: 280 });
  }, []);
  const left = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotL.value}deg` }, { translateX: -18 }],
  }));
  const right = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotR.value}deg` }, { translateX: 18 }],
  }));
  return (
    <View style={styles.row}>
      <Animated.View style={[styles.card, left]} />
      <Animated.View style={[styles.card, right]} />
    </View>
  );
}

interface CelebrationVariantsProps {
  variant: CelebrationVariant;
  particleCount: number;
  durationMs: number;
}

export function CelebrationVariants({
  variant,
  particleCount,
  durationMs,
}: CelebrationVariantsProps) {
  const count = Math.min(12, Math.max(4, particleCount));
  const particles = useMemo(() => {
    const list = [];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const dist = 50 + (i % 3) * 18;
      list.push({
        id: i,
        color: PASTELS[i % PASTELS.length],
        size: 6 + (i % 4),
        endX: Math.cos(angle) * dist,
        endY: Math.sin(angle) * dist - 20,
        delay: Math.min(80, i * 18),
        duration: Math.max(400, durationMs * 0.55),
        round: i % 2 === 0,
      });
    }
    return list;
  }, [count, durationMs]);

  if (variant === 'check_sparkle') {
    return (
      <View style={styles.center} pointerEvents="none">
        <CheckSparkle />
      </View>
    );
  }

  if (variant === 'high_five') {
    return (
      <View style={styles.center} pointerEvents="none">
        <HighFiveCards />
        {particles.slice(0, 6).map((p) => (
          <SoftParticle key={p.id} {...p} />
        ))}
      </View>
    );
  }

  // star_burst | confetti_lite | firework_arcs | dot_clap (particles + Dot elsewhere)
  return (
    <View style={styles.center} pointerEvents="none">
      {particles.map((p) => (
        <SoftParticle key={p.id} {...p} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  card: {
    width: 44,
    height: 56,
    borderRadius: 8,
    backgroundColor: REWARD_PALETTE.cardWhite,
    borderWidth: 3,
    borderColor: REWARD_PALETTE.teal,
  },
});
