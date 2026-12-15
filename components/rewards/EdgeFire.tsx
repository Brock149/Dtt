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
import { FIRE_LOTTIE } from '../../assets/rewards/cast';
import { rewardConfig, type EdgeFireMode } from '../../assets/rewards/config';
import { useReduceMotion } from '../../utils/reduceMotion';

/** Keep panel chrome / card labels clear of the flame rim (px). */
export const EDGE_FIRE_SAFE_INSET = 34;

interface EdgeFireProps {
  level: 0 | 1 | 2 | 3;
  /** Keep flames in the play area under the HUD band. */
  topInset?: number;
  /** Override rewardConfig.edgeFire for previews. */
  mode?: EdgeFireMode;
}

type Edge = 'top' | 'bottom' | 'left' | 'right';

interface FlameSpot {
  id: string;
  edge: Edge;
  along: number;
  size: number;
  speed: number;
  delayMs: number;
  /** Distance from the outer rim inward (0 = flush to edge). */
  inset: number;
}

function edgeCounts(
  level: 1 | 2 | 3,
  reduceMotion: boolean,
  mode: Exclude<EdgeFireMode, 'off'>
) {
  const subtle = mode === 'subtle';
  if (reduceMotion || subtle) {
    return {
      long: level >= 3 ? (subtle ? 10 : 10) : subtle ? 7 : 7,
      short: level >= 3 ? (subtle ? 6 : 6) : subtle ? 5 : 5,
      rows: 1 as const,
    };
  }
  if (level >= 3) return { long: 22, short: 13, rows: 2 as const };
  if (level >= 2) return { long: 18, short: 11, rows: 2 as const };
  return { long: 15, short: 9, rows: 2 as const };
}

function baseSize(
  level: 1 | 2 | 3,
  reduceMotion: boolean,
  mode: Exclude<EdgeFireMode, 'off'>
) {
  const subtle = mode === 'subtle';
  if (reduceMotion || subtle) return level >= 3 ? 40 : 34;
  if (level >= 3) return 64;
  if (level >= 2) return 56;
  return 48;
}

function buildFlames(
  level: 1 | 2 | 3,
  width: number,
  height: number,
  reduceMotion: boolean,
  mode: Exclude<EdgeFireMode, 'off'>
): FlameSpot[] {
  const { long, short, rows } = edgeCounts(level, reduceMotion, mode);
  const base = baseSize(level, reduceMotion, mode);
  const spots: FlameSpot[] = [];
  let n = 0;

  const pushEdge = (edge: Edge, length: number, count: number) => {
    const span = Math.max(1, length - base * 0.5);
    for (let row = 0; row < rows; row++) {
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0.5 : i / (count - 1);
        const along = t * span + (row === 1 ? span / (count * 2) : 0);
        const jitter = 0.78 + ((i * 17 + row * 11 + level * 5) % 13) / 25;
        const size = Math.round(base * jitter * (row === 1 ? 0.78 : 1));
        const speed = reduceMotion ? 0.35 : 0.62 + ((i * 13 + row * 7) % 12) / 14;
        const delayMs = reduceMotion ? 0 : (i * 53 + row * 97 + level * 19) % 1000;
        // Stay on the rim so card labels / draw-pile text stay readable.
        const inset = row === 0 ? 0 : Math.min(10, Math.round(base * 0.12));
        spots.push({
          id: `${edge}-r${row}-i${i}-${n++}`,
          edge,
          along: Math.min(Math.max(0, along), Math.max(0, length - size)),
          size,
          speed,
          delayMs,
          inset,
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
  // Hang mostly outside the content; only a thin lick into the playfield.
  const overhang = Math.round(size * 0.42);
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
      source={FIRE_LOTTIE}
      autoPlay={false}
      loop={loop}
      speed={spot.speed}
      style={[styles.flame, spotStyle(spot), { transform: [{ scale: 1.15 }] }]}
    />
  );
}

/**
 * Continuous “edges on fire” — dense overlapping Noto fire Lotties + soft glow.
 * Placeholder art. pointerEvents none. Stable across drag (does not remount).
 * zIndex sits above panel chrome but below a dragging card (see game.tsx).
 */
export function EdgeFire({ level, topInset = 0, mode }: EdgeFireProps) {
  const reduceMotion = useReduceMotion();
  const resolvedMode = mode ?? rewardConfig.edgeFire;
  const { width, height: winH } = useWindowDimensions();
  const glow = useSharedValue(0.4);
  const height = Math.max(120, winH - topInset);
  const active = level > 0 && resolvedMode !== 'off';
  const visualMode: Exclude<EdgeFireMode, 'off'> =
    resolvedMode === 'subtle' ? 'subtle' : 'full';

  useEffect(() => {
    if (!active) {
      glow.value = withTiming(0, { duration: 350 });
      return;
    }
    const peak =
      visualMode === 'subtle'
        ? level >= 3
          ? 0.45
          : 0.32
        : level >= 3
          ? 0.88
          : level >= 2
            ? 0.72
            : 0.58;
    if (reduceMotion) {
      glow.value = withTiming(peak * 0.7, { duration: 200 });
      return;
    }
    glow.value = withRepeat(
      withTiming(peak, {
        duration: 1100,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true
    );
  }, [active, level, reduceMotion, visualMode]);

  const flames = useMemo(() => {
    if (!active) return [];
    return buildFlames(level as 1 | 2 | 3, width, height, reduceMotion, visualMode);
  }, [active, level, width, height, reduceMotion, visualMode]);

  const glowAnim = useAnimatedStyle(() => ({
    opacity: glow.value,
  }));
  const powerAnim = useAnimatedStyle(() => ({
    opacity: active && level >= 3 && visualMode === 'full' ? glow.value * 0.55 : 0,
  }));

  if (!active) return null;

  const band =
    visualMode === 'subtle'
      ? level >= 3
        ? 28
        : 22
      : level >= 3
        ? 44
        : level >= 2
          ? 36
          : 28;
  const warmOuter =
    level >= 3 ? 'rgba(100, 190, 255, 0.38)' : 'rgba(255, 120, 40, 0.42)';
  const warmInner =
    level >= 3 ? 'rgba(230, 250, 255, 0.55)' : 'rgba(255, 190, 70, 0.5)';

  return (
    <View style={[styles.wrap, { top: topInset }]} pointerEvents="none">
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

      {level >= 3 && visualMode === 'full' && (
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
    // Above panel chrome (deck ~20), below dragging card (~10000) and HUD (80).
    // Drag no longer elevates the opaque deck panel over this layer’s left rim
    // because the panel fill is inset (EDGE_FIRE_SAFE_INSET) in game.tsx.
    zIndex: 60,
    overflow: 'hidden',
    pointerEvents: 'none',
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
    height: 14,
    backgroundColor: 'rgba(160, 220, 255, 0.35)',
  },
  powerBottom: {
    bottom: 0,
    left: 0,
    right: 0,
    height: 14,
    backgroundColor: 'rgba(255, 209, 102, 0.3)',
  },
  powerLeft: {
    top: 0,
    bottom: 0,
    left: 0,
    width: 14,
    backgroundColor: 'rgba(155, 93, 229, 0.28)',
  },
  powerRight: {
    top: 0,
    bottom: 0,
    right: 0,
    width: 14,
    backgroundColor: 'rgba(6, 214, 160, 0.28)',
  },
});
