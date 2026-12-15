import React, { useEffect } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { ZOOM_FACE } from '../../assets/rewards/cast';
import { PARTY_METER_CAPACITY } from '../../utils/rewardEngine';

interface PartyMeterProps {
  filled: number;
  capacity?: number;
  pop?: boolean;
  /** Explicit track width; defaults to a slim fraction of screen. */
  trackWidth?: number;
}

/** Slim Candy Crush–style rainbow fill for the HUD band. */
export function PartyMeter({
  filled,
  capacity = PARTY_METER_CAPACITY,
  pop = false,
  trackWidth,
}: PartyMeterProps) {
  const { width } = useWindowDimensions();
  const scale = useSharedValue(1);
  const fillAnim = useSharedValue(filled / capacity);
  const shimmer = useSharedValue(0);

  const barInner = trackWidth ?? Math.max(160, Math.min(width * 0.42, 320));

  useEffect(() => {
    fillAnim.value = withTiming(Math.max(0, Math.min(1, filled / capacity)), {
      duration: 280,
    });
  }, [filled, capacity]);

  useEffect(() => {
    shimmer.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.linear }),
      -1,
      false
    );
  }, []);

  useEffect(() => {
    if (!pop) return;
    scale.value = withSequence(
      withTiming(1.06, { duration: 80 }),
      withTiming(1, { duration: 140 })
    );
  }, [pop, filled]);

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const fillStyle = useAnimatedStyle(() => ({
    width: Math.max(0, barInner * fillAnim.value),
  }));

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -28 + shimmer.value * (barInner + 28) }],
  }));

  return (
    <Animated.View
      style={[styles.wrap, { width: barInner + 36 }, barStyle]}
      pointerEvents="none"
    >
      <Image source={ZOOM_FACE} style={styles.face} />
      <View style={[styles.track, { width: barInner }]}>
        <Animated.View style={[styles.fillClip, fillStyle]}>
          <View style={[styles.rainbow, { width: barInner }]}>
            <View style={[styles.seg, { backgroundColor: '#FF6B6B' }]} />
            <View style={[styles.seg, { backgroundColor: '#FF9F43' }]} />
            <View style={[styles.seg, { backgroundColor: '#FFD166' }]} />
            <View style={[styles.seg, { backgroundColor: '#06D6A0' }]} />
            <View style={[styles.seg, { backgroundColor: '#118AB2' }]} />
            <View style={[styles.seg, { backgroundColor: '#9B5DE5' }]} />
          </View>
          <Animated.View style={[styles.shimmer, shimmerStyle]} />
          <View style={styles.spark} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  face: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  track: {
    height: 14,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.14)',
    borderWidth: 2,
    borderColor: '#FFF',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  fillClip: {
    height: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  rainbow: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
  },
  seg: {
    flex: 1,
    height: '100%',
  },
  shimmer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 24,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  spark: {
    position: 'absolute',
    right: 0,
    top: 1,
    bottom: 1,
    width: 6,
    borderRadius: 3,
    backgroundColor: '#FFF',
    opacity: 0.95,
  },
});
