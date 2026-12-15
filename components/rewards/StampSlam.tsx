import React, { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { PAL_SQUAD_IMAGES, type CharacterId } from '../../assets/rewards/cast';
import { useReduceMotion } from '../../utils/reduceMotion';

interface StampSlamProps {
  character: CharacterId;
  size?: number;
}

/** Big stamp-slam when a Pal is awarded from a Party Present. */
export function StampSlam({ character, size = 140 }: StampSlamProps) {
  const reduceMotion = useReduceMotion();
  const scale = useSharedValue(2.4);
  const opacity = useSharedValue(0);
  const rot = useSharedValue(-18);
  const source = PAL_SQUAD_IMAGES[character].cheer ?? PAL_SQUAD_IMAGES.zoom.cheer!;

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 60 });
    if (reduceMotion) {
      scale.value = withTiming(1, { duration: 160 });
      rot.value = withTiming(0, { duration: 160 });
      return;
    }
    scale.value = withSequence(
      withTiming(1.15, { duration: 140 }),
      withSpring(0.92, { damping: 8, stiffness: 200 }),
      withSpring(1, { damping: 10, stiffness: 160 })
    );
    rot.value = withSequence(
      withTiming(6, { duration: 120 }),
      withSpring(0, { damping: 9, stiffness: 160 })
    );
  }, [character, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }, { rotate: `${rot.value}deg` }],
  }));

  return (
    <Animated.View style={[styles.wrap, { width: size, height: size }, style]}>
      <View style={styles.badge}>
        <Image source={source} style={{ width: size * 0.78, height: size * 0.78 }} />
        <Text style={styles.label}>NEW!</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 12,
  },
  badge: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
    backgroundColor: 'rgba(255,253,249,0.95)',
    borderWidth: 4,
    borderColor: '#E76F51',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    position: 'absolute',
    bottom: 6,
    fontWeight: '900',
    color: '#E76F51',
    fontSize: 14,
  },
});
