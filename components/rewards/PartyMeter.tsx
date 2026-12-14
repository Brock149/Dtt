import React, { useEffect } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { FONT_SIZE } from '../../constants/theme';
import { PARTY_METER_CAPACITY } from '../../utils/rewardEngine';

interface PartyMeterProps {
  filled: number;
  capacity?: number;
  pop?: boolean;
}

/** Big Candy Crush / Guitar Hero–style Party meter across the top. */
export function PartyMeter({
  filled,
  capacity = PARTY_METER_CAPACITY,
  pop = false,
}: PartyMeterProps) {
  const { width } = useWindowDimensions();
  const scale = useSharedValue(1);
  const fillAnim = useSharedValue(filled / capacity);
  const shimmer = useSharedValue(0);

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
      withTiming(1.1, { duration: 90 }),
      withTiming(1, { duration: 160 })
    );
  }, [pop, filled]);

  const barInner = Math.max(280, width - 48);

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const fillStyle = useAnimatedStyle(() => ({
    width: Math.max(0, barInner * fillAnim.value),
  }));

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -40 + shimmer.value * (barInner + 40) }],
  }));

  return (
    <Animated.View style={[styles.wrap, { width: barInner + 8 }, barStyle]} pointerEvents="none">
      <Text style={styles.label}>⭐ Party meter</Text>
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
      <Text style={styles.count}>
        {filled}/{capacity} stars
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'center',
    alignItems: 'center',
    zIndex: 60,
    marginTop: 2,
  },
  label: {
    fontSize: FONT_SIZE.md,
    fontWeight: '900',
    color: '#1B4332',
    marginBottom: 4,
  },
  track: {
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.16)',
    borderWidth: 3,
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
    width: 36,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  spark: {
    position: 'absolute',
    right: 0,
    top: 3,
    bottom: 3,
    width: 10,
    borderRadius: 5,
    backgroundColor: '#FFF',
    opacity: 0.95,
  },
  count: {
    marginTop: 3,
    fontSize: FONT_SIZE.sm,
    fontWeight: '800',
    color: '#1B4332',
  },
});
