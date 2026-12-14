import React, { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { COLORS } from '../../constants/theme';

const PALETTE = [
  COLORS.yellow,
  COLORS.orange,
  COLORS.green,
  COLORS.blue,
  COLORS.purple,
  COLORS.coral,
];

interface ParticleSpec {
  id: number;
  color: string;
  size: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  rotate: number;
  delay: number;
  duration: number;
  round: boolean;
}

function Particle({ spec }: { spec: ParticleSpec }) {
  const progress = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withDelay(
      spec.delay,
      withSequence(
        withTiming(1, { duration: 80 }),
        withTiming(1, { duration: Math.max(120, spec.duration * 0.55) }),
        withTiming(0, { duration: Math.max(100, spec.duration * 0.35) })
      )
    );
    progress.value = withDelay(
      spec.delay,
      withTiming(1, {
        duration: spec.duration,
        easing: Easing.out(Easing.cubic),
      })
    );
  }, []);

  const style = useAnimatedStyle(() => {
    const t = progress.value;
    return {
      opacity: opacity.value,
      transform: [
        { translateX: spec.startX + (spec.endX - spec.startX) * t },
        {
          translateY:
            spec.startY +
            (spec.endY - spec.startY) * t +
            40 * t * t,
        },
        { rotate: `${spec.rotate * t}deg` },
        { scale: 1 - 0.35 * t },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: '50%',
          top: '45%',
          width: spec.size,
          height: spec.round ? spec.size : spec.size * 0.55,
          borderRadius: spec.round ? spec.size / 2 : 3,
          backgroundColor: spec.color,
          marginLeft: -spec.size / 2,
          marginTop: -spec.size / 2,
        },
        style,
      ]}
    />
  );
}

interface ConfettiBurstProps {
  count: number;
  durationMs: number;
}

/** Lightweight Reanimated particle burst — no layout shift (absolute overlay). */
export function ConfettiBurst({ count, durationMs }: ConfettiBurstProps) {
  const { width, height } = useWindowDimensions();
  const particles = useMemo(() => {
    const n = Math.max(8, Math.min(count, 64));
    const list: ParticleSpec[] = [];
    for (let i = 0; i < n; i++) {
      const angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.4;
      const dist = 60 + Math.random() * Math.min(width, height) * 0.35;
      list.push({
        id: i,
        color: PALETTE[i % PALETTE.length],
        size: 7 + Math.random() * 9,
        startX: (Math.random() - 0.5) * 24,
        startY: (Math.random() - 0.5) * 16,
        endX: Math.cos(angle) * dist,
        endY: Math.sin(angle) * dist - 40,
        rotate: (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 360),
        delay: Math.floor(Math.random() * 90),
        duration: durationMs * (0.7 + Math.random() * 0.3),
        round: Math.random() > 0.45,
      });
    }
    return list;
  }, [count, durationMs, width, height]);

  return (
    <View style={styles.wrap} pointerEvents="none">
      {particles.map((p) => (
        <Particle key={p.id} spec={p} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
});
