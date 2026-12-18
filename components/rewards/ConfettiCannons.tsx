import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import LottieView from 'lottie-react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { FX_LOTTIE } from '../../assets/rewards/cast';
import { REWARD_PALETTE } from '../../assets/rewards/palette';

const COLORS = [
  REWARD_PALETTE.pastelYellow,
  REWARD_PALETTE.pastelBlue,
  REWARD_PALETTE.pastelPink,
  REWARD_PALETTE.pastelLilac,
  REWARD_PALETTE.success,
  REWARD_PALETTE.teal,
  REWARD_PALETTE.coral,
  '#FFD166',
  '#06D6A0',
  '#118AB2',
];

function Piece({
  delay,
  color,
  size,
  startX,
  startY,
  endX,
  endY,
  duration,
  round,
  active,
}: {
  delay: number;
  color: string;
  size: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  duration: number;
  round: boolean;
  active: boolean;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      t.value = 0;
      return;
    }
    t.value = withDelay(
      delay,
      withTiming(1, { duration, easing: Easing.out(Easing.cubic) })
    );
  }, [active, delay, duration, t]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - t.value * 1.05),
    transform: [
      { translateX: startX + (endX - startX) * t.value },
      { translateY: startY + (endY - startY) * t.value + 90 * t.value * t.value },
      { rotate: `${t.value * 420}deg` },
      { scale: 1.15 - 0.4 * t.value },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: 0,
          bottom: 0,
          width: size,
          height: round ? size : size * 0.45,
          borderRadius: round ? size / 2 : 3,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

interface ConfettiCannonsProps {
  count: number;
  durationMs: number;
  showLottieCannons?: boolean;
  /** Mount pieces early, but hold the burst until the party is on screen. */
  active?: boolean;
}

/** Full-width confetti from both bottom corners + optional Lottie cannons. */
export function ConfettiCannons({
  count,
  durationMs,
  showLottieCannons = true,
  active = true,
}: ConfettiCannonsProps) {
  const { width, height } = useWindowDimensions();
  const n = Math.min(90, Math.max(40, count));
  const pieces = useMemo(() => {
    const list = [];
    for (let i = 0; i < n; i++) {
      const fromLeft = i % 2 === 0;
      const angle = fromLeft
        ? -Math.PI / 2 + (Math.random() * 1.1 - 0.15)
        : -Math.PI / 2 - (Math.random() * 1.1 - 0.15);
      const dist = height * (0.35 + Math.random() * 0.45);
      list.push({
        id: i,
        color: COLORS[i % COLORS.length],
        size: 8 + Math.random() * 14,
        startX: fromLeft ? width * 0.02 : width * 0.92,
        startY: 0,
        endX: fromLeft
          ? width * 0.02 + Math.cos(angle) * dist
          : width * 0.92 + Math.cos(angle) * dist,
        endY: Math.sin(angle) * dist,
        delay: Math.floor(Math.random() * 120),
        duration: durationMs * (0.65 + Math.random() * 0.35),
        round: Math.random() > 0.4,
      });
    }
    return list;
  }, [n, durationMs, width, height]);

  const cannonSize = Math.min(width * 0.55, 320);
  const leftCannon = useRef<LottieView>(null);
  const rightCannon = useRef<LottieView>(null);

  useEffect(() => {
    if (!showLottieCannons) return;
    if (!active) {
      leftCannon.current?.reset();
      rightCannon.current?.reset();
      return;
    }
    leftCannon.current?.play();
    rightCannon.current?.play();
  }, [active, showLottieCannons]);

  return (
    <View style={styles.wrap} pointerEvents="none">
      {showLottieCannons && (
        <>
          <LottieView
            ref={leftCannon}
            source={FX_LOTTIE.confetti_cannon}
            autoPlay={active}
            loop={false}
            style={[
              styles.cannon,
              {
                width: cannonSize,
                height: cannonSize,
                left: -40,
                bottom: -20,
                opacity: active ? 1 : 0,
              },
            ]}
          />
          <LottieView
            ref={rightCannon}
            source={FX_LOTTIE.confetti_cannon}
            autoPlay={active}
            loop={false}
            style={[
              styles.cannon,
              {
                width: cannonSize,
                height: cannonSize,
                right: -40,
                bottom: -20,
                opacity: active ? 1 : 0,
                transform: [{ scaleX: -1 }],
              },
            ]}
          />
        </>
      )}
      {pieces.map((p) => (
        <Piece key={p.id} {...p} active={active} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
  },
  cannon: {
    position: 'absolute',
  },
});
