import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { REWARD_PALETTE } from '../../assets/rewards/palette';
import { FONT_SIZE, SPACING } from '../../constants/theme';
import { TOKEN_CAPACITY } from '../../utils/rewardEngine';

interface TokenBarProps {
  tokens: number;
  capacity?: number;
  glow?: boolean;
}

export function TokenBar({
  tokens,
  capacity = TOKEN_CAPACITY,
  glow = false,
}: TokenBarProps) {
  const glowOpacity = useSharedValue(0);

  useEffect(() => {
    if (!glow) return;
    glowOpacity.value = withSequence(
      withTiming(0.7, { duration: 120 }),
      withTiming(0, { duration: 280 })
    );
  }, [glow, tokens]);

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
  }));

  return (
    <View style={styles.wrap} pointerEvents="none">
      <Text style={styles.label}>Tokens</Text>
      <View style={styles.track}>
        <Animated.View style={[styles.glow, glowStyle]} />
        {Array.from({ length: capacity }).map((_, i) => (
          <View
            key={i}
            style={[
              styles.slot,
              i < tokens ? styles.slotFilled : styles.slotEmpty,
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  label: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '800',
    color: REWARD_PALETTE.softGray,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  track: {
    flexDirection: 'row',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: REWARD_PALETTE.cardWhite,
    borderWidth: 2,
    borderColor: REWARD_PALETTE.tealSoft,
    overflow: 'hidden',
  },
  glow: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: REWARD_PALETTE.pastelYellow,
  },
  slot: {
    width: 10,
    height: 14,
    borderRadius: 3,
  },
  slotFilled: {
    backgroundColor: REWARD_PALETTE.teal,
  },
  slotEmpty: {
    backgroundColor: 'rgba(108, 117, 125, 0.18)',
  },
});
