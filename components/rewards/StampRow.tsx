import React, { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  PAL_SQUAD_IMAGES,
  SQUAD,
  type CharacterId,
} from '../../assets/rewards/cast';
import { useReduceMotion } from '../../utils/reduceMotion';

export const STAMP_ROW_HEIGHT = 54;

interface StampRowProps {
  /** Pals whose silhouettes are filled this cycle. */
  filled: readonly CharacterId[];
  /** Just-awarded Pal — brief slam sparkle on that slot. */
  slamId?: CharacterId | null;
}

function Slot({
  id,
  got,
  slam,
  size,
}: {
  id: CharacterId;
  got: boolean;
  slam: boolean;
  size: number;
}) {
  const reduceMotion = useReduceMotion();
  const scale = useSharedValue(1);
  const spark = useSharedValue(0);
  const source = PAL_SQUAD_IMAGES[id].cheer ?? PAL_SQUAD_IMAGES.zoom.cheer!;

  useEffect(() => {
    if (!slam) return;
    if (reduceMotion) {
      scale.value = withSequence(withTiming(1.08, { duration: 80 }), withTiming(1, { duration: 80 }));
      return;
    }
    scale.value = withSequence(
      withTiming(1.35, { duration: 90 }),
      withSpring(1, { damping: 8, stiffness: 180 })
    );
    spark.value = withSequence(
      withTiming(1, { duration: 80 }),
      withTiming(0, { duration: 420 })
    );
  }, [slam, reduceMotion]);

  const anim = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const sparkStyle = useAnimatedStyle(() => ({
    opacity: spark.value,
    transform: [{ scale: 0.8 + spark.value * 0.6 }],
  }));

  return (
    <Animated.View style={[styles.slot, { width: size, height: size }, anim]}>
      {got ? (
        <Image source={source} style={{ width: size, height: size }} resizeMode="contain" />
      ) : (
        <View style={[styles.silhouette, { width: size, height: size }]}>
          <Image
            source={source}
            style={{ width: size, height: size, opacity: 0.22, tintColor: '#1B4332' }}
            resizeMode="contain"
          />
        </View>
      )}
      <Animated.View
        pointerEvents="none"
        style={[styles.spark, sparkStyle, { width: size * 1.35, height: size * 1.35 }]}
      />
    </Animated.View>
  );
}

/**
 * Jetpack Joyride–style stamp album: 5 empty Pal silhouettes.
 * Party Presents fill one slot; full row resets after the big payoff.
 * Sits in a thin bottom strip — does not cover cards.
 */
export function StampRow({ filled, slamId = null }: StampRowProps) {
  const size = 44;

  return (
    <View style={styles.row} pointerEvents="none">
      {SQUAD.map((id) => (
        <Slot
          key={id}
          id={id}
          got={filled.includes(id)}
          slam={slamId === id}
          size={size}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: STAMP_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255,243,224,0.92)',
    borderTopWidth: 2,
    borderTopColor: 'rgba(27,67,50,0.2)',
  },
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  silhouette: {
    borderRadius: 10,
    backgroundColor: 'rgba(27,67,50,0.08)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spark: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 3,
    borderColor: '#FFD166',
    backgroundColor: 'rgba(255,230,109,0.35)',
  },
});
