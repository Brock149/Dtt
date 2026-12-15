import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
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

type Edge = 'top' | 'bottom' | 'left' | 'right';

interface FlameSpot {
  id: string;
  edge: Edge;
  along: number;
  size: number;
  speed: number;
  delayMs: number;
  inset: number;
}

/** Flame counts — size is larger than spacing so cores overlap into a band. */
function edgeCounts(level: 1 | 2 | 3, reduceMotion: boolean) {
  if (reduceMotion) {
    return { long: level >= 3 ? 10 : 7, short: level >= 3 ? 6 : 5, rows: 1 as const };
  }
  if (level >= 3) return { long: 22, short: 13, rows: 2 as const };
  if (level >= 2) return { long: 18, short: 11, rows: 2 as const };
  return { long: 15, short: 9, rows: 2 as const };
}

function baseSize(level: 1 | 2 | 3, reduceMotion: boolean) {
  if (reduceMotion) return level >= 3 ? 48 : 40;
  // Large vs spacing so Noto fire’s transparent padding still reads continuous
  if (level >= 3) return 72;
  if (level >= 2) return 64;
  return 56;
}

function buildFlames(
  level: 1 | 2 | 3,
  width: number,
  height: number,
  reduceMotion: boolean
): FlameSpot[] {
  const { long, short, rows } = edgeCounts(level, reduceMotion);
  const base = baseSize(level, reduceMotion);
  const spots: FlameSpot[] = [];
  let n = 0;

  const pushEdge = (edge: Edge, length: number, count: number) => {
    const span = Math.max(1, length - base * 0.5);
    for (let row = 0; row < rows; row++) {
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0.5 : i / (count - 1);
        // Overlap neighbors: place by fraction, size is large vs spacing
        const along = t * span + (row === 1 ? span / (count * 2) : 0);
        const jitter = 0.78 + ((i * 17 + row * 11 + level * 5) % 13) / 25;
        const size = Math.round(base * jitter * (row === 1 ? 0.78 : 1));
        const speed = reduceMotion ? 0.35 : 0.62 + ((i * 13 + row * 7) % 12) / 14;
        const delayMs = reduceMotion ? 0 : (i * 53 + row * 97 + level * 19) % 1000;
        spots.push({
          id: `${edge}-r${row}-i${i}-${n++}`,
          edge,
          along: Math.min(Math.max(0, along), Math.max(0, length - size)),
          size,
          speed,
          delayMs,
          inset: row === 0 ? 0 : Math.round(base * 0.32),
        });
      }
    }
  };

  pushEdge('top', width, long);
  pushEdge('bottom', width, long);
  pushEdge('left', height, short);
  pushEdge('right', height, short);
  return spots;
}

function spotStyle(spot: FlameSpot) {
  const { edge, along, size, inset } = spot;
  // Sit mostly on the rim; slight overhang for a continuous band look
  const overhang = Math.round(size * 0.22);
  switch (edge) {
    case 'top':
      return { left: along, top: -overhang + inset, width: size, height: size };
    case 'bottom':
      return { left: along, bottom: -overhang + inset, width: size, height: size };
    case 'left':
      return { top: along, left: -overhang + inset, width: size, height: size };
    case 'right':
      return { top: along, right: -overhang + inset, width: size, height: size };
    default:
      return { width: size, height: size };
  }
}

function StaggeredFlame({
  spot,
  loop,
}: {
  spot: FlameSpot;
  loop: boolean;
}) {
  const ref = useRef<LottieView>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      ref.current?.play();
    }, spot.delayMs);
    return () => clearTimeout(t);
  }, [spot.delayMs, spot.id]);

  return (
    <LottieView
      ref={ref}
      source={CHARACTER_LOTTIE.fire}
      autoPlay={false}
      loop={loop}
      speed={spot.speed}
      style={[styles.flame, spotStyle(spot), { transform: [{ scale: 1.25 }] }]}
    />
  );
}

/**
 * Continuous “edges on fire” — dense overlapping Noto fire Lotties + soft glow.
 * No solid orange border. pointerEvents none; stays under HUD via topInset.
 */
export function EdgeFire({ level, topInset = 0 }: EdgeFireProps) {
  const reduceMotion = useReduceMotion();
  const { width, height: winH } = useWindowDimensions();
  const glow = useSharedValue(0.4);
  const height = Math.max(120, winH - topInset);

  useEffect(() => {
    if (level <= 0) {
      glow.value = withTiming(0, { duration: 350 });
      return;
    }
    if (reduceMotion) {
      glow.value = withTiming(level >= 3 ? 0.5 : 0.35, { duration: 200 });
      return;
    }
    glow.value = withRepeat(
      withTiming(level >= 3 ? 0.88 : level >= 2 ? 0.72 : 0.58, {
        duration: 1100,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true
    );
  }, [level, reduceMotion]);

  const flames = useMemo(() => {
    if (level <= 0) return [];
    return buildFlames(level as 1 | 2 | 3, width, height, reduceMotion);
  }, [level, width, height, reduceMotion]);

  const glowAnim = useAnimatedStyle(() => ({
    opacity: glow.value,
  }));
  const powerAnim = useAnimatedStyle(() => ({
    opacity: level >= 3 ? glow.value * 0.55 : 0,
  }));

  if (level <= 0) return null;

  const band = level >= 3 ? 52 : level >= 2 ? 42 : 32;
  const warmOuter =
    level >= 3 ? 'rgba(100, 190, 255, 0.38)' : 'rgba(255, 120, 40, 0.42)';
  const warmInner =
    level >= 3 ? 'rgba(230, 250, 255, 0.55)' : 'rgba(255, 190, 70, 0.5)';

  return (
    <View style={[styles.wrap, { top: topInset }]} pointerEvents="none">
      {/* Soft underglow only — no solid border stroke */}
      <Animated.View
        style={[
          styles.glowStrip,
          { top: 0, left: 0, right: 0, height: band, backgroundColor: warmOuter },
          glowAnim,
        ]}
      />
      <Animated.View
        style={[
          styles.glowStrip,
          {
            top: 0,
            left: 0,
            right: 0,
            height: Math.round(band * 0.4),
            backgroundColor: warmInner,
          },
          glowAnim,
        ]}
      />
      <Animated.View
        style={[
          styles.glowStrip,
          { bottom: 0, left: 0, right: 0, height: band, backgroundColor: warmOuter },
          glowAnim,
        ]}
      />
      <Animated.View
        style={[
          styles.glowStrip,
          {
            bottom: 0,
            left: 0,
            right: 0,
            height: Math.round(band * 0.4),
            backgroundColor: warmInner,
          },
          glowAnim,
        ]}
      />
      <Animated.View
        style={[
          styles.glowStrip,
          { top: 0, bottom: 0, left: 0, width: band, backgroundColor: warmOuter },
          glowAnim,
        ]}
      />
      <Animated.View
        style={[
          styles.glowStrip,
          { top: 0, bottom: 0, right: 0, width: band, backgroundColor: warmOuter },
          glowAnim,
        ]}
      />

      {/* Streak 10: cool blue-white / rainbow power wash (not a hard border) */}
      {level >= 3 && (
        <>
          <Animated.View style={[styles.powerWash, styles.powerTop, powerAnim]} />
          <Animated.View style={[styles.powerWash, styles.powerBottom, powerAnim]} />
          <Animated.View style={[styles.powerWash, styles.powerLeft, powerAnim]} />
          <Animated.View style={[styles.powerWash, styles.powerRight, powerAnim]} />
        </>
      )}

      {flames.map((spot) => (
        <StaggeredFlame key={spot.id} spot={spot} loop={!reduceMotion} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 40,
    overflow: 'hidden',
  },
  glowStrip: {
    position: 'absolute',
  },
  flame: {
    position: 'absolute',
  },
  powerWash: {
    position: 'absolute',
  },
  powerTop: {
    top: 0,
    left: 0,
    right: 0,
    height: 18,
    backgroundColor: 'rgba(160, 220, 255, 0.35)',
  },
  powerBottom: {
    bottom: 0,
    left: 0,
    right: 0,
    height: 18,
    backgroundColor: 'rgba(255, 209, 102, 0.3)',
  },
  powerLeft: {
    top: 0,
    bottom: 0,
    left: 0,
    width: 18,
    backgroundColor: 'rgba(155, 93, 229, 0.28)',
  },
  powerRight: {
    top: 0,
    bottom: 0,
    right: 0,
    width: 18,
    backgroundColor: 'rgba(6, 214, 160, 0.28)',
  },
});
