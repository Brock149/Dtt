import React, { useEffect, useRef } from 'react';
import { Image, StyleSheet, View, type View as RNView } from 'react-native';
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
import {
  setStampSlotRect,
  STAMP_ROW_HEIGHT,
  STAMP_SLOT_GAP,
  STAMP_SLOT_SIZE,
} from '../../utils/stampSlotLayout';
import { useReduceMotion } from '../../utils/reduceMotion';

export { STAMP_ROW_HEIGHT, STAMP_SLOT_SIZE, STAMP_SLOT_GAP };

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
  const ref = useRef<RNView | null>(null);
  const source = PAL_SQUAD_IMAGES[id].cheer ?? PAL_SQUAD_IMAGES.zoom.cheer!;

  const publishLayout = () => {
    ref.current?.measureInWindow((x, y, w, h) => {
      if (w > 0 && h > 0) setStampSlotRect(id, { x, y, width: w, height: h });
    });
  };

  useEffect(() => {
    // Overlay / rotation can leave a stale measure; keep slots fresh.
    const t = setInterval(publishLayout, 400);
    return () => clearInterval(t);
  }, [id]);

  useEffect(() => {
    publishLayout();
  }, [id, got]);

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
    <View
      ref={ref}
      collapsable={false}
      style={[styles.slot, { width: size, height: size }]}
      onLayout={publishLayout}
    >
      <Animated.View style={[{ width: size, height: size }, anim]}>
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
    </View>
  );
}

/**
 * Jetpack Joyride–style stamp album: 5 empty Pal silhouettes.
 * Party Presents fill one slot; full row resets after the big payoff.
 * Sits in a thin bottom strip — does not cover cards.
 */
export function StampRow({ filled, slamId = null }: StampRowProps) {
  const size = STAMP_SLOT_SIZE;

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
    gap: STAMP_SLOT_GAP,
    paddingHorizontal: 10,
    paddingVertical: 2,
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
