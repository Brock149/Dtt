import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { REWARD_PALETTE } from '../../assets/rewards/palette';
import type { RewardPlan } from '../../utils/rewardEngine';

type DotAction = RewardPlan['dotAction'];

interface DotMascotProps {
  action: DotAction;
  size?: number;
  fullScreen?: boolean;
}

/** Code-drawn Dot mascot (original SVG — see assets/rewards/ASSETS.md). */
export function DotMascot({ action, size = 72, fullScreen = false }: DotMascotProps) {
  const translateY = useSharedValue(0);
  const rotate = useSharedValue(0);
  const scale = useSharedValue(1);
  const opacity = useSharedValue(action === 'hidden' ? 0 : 1);

  useEffect(() => {
    if (action === 'hidden') {
      opacity.value = withTiming(0, { duration: 120 });
      return;
    }
    opacity.value = withTiming(1, { duration: 100 });
    translateY.value = 0;
    rotate.value = 0;
    scale.value = 1;

    switch (action) {
      case 'peek':
        translateY.value = withSequence(
          withTiming(8, { duration: 120 }),
          withTiming(0, { duration: 180 })
        );
        break;
      case 'nod':
        translateY.value = withSequence(
          withTiming(6, { duration: 100 }),
          withTiming(0, { duration: 140 })
        );
        break;
      case 'clap':
        scale.value = withSequence(
          withTiming(1.12, { duration: 120 }),
          withTiming(1, { duration: 160 })
        );
        break;
      case 'hop':
        translateY.value = withSequence(
          withTiming(-18, { duration: 160 }),
          withTiming(0, { duration: 180 })
        );
        break;
      case 'spin':
        rotate.value = withTiming(360, { duration: 700 });
        break;
      case 'dance':
        translateY.value = withRepeat(
          withSequence(
            withTiming(-14, { duration: 180 }),
            withTiming(0, { duration: 180 })
          ),
          4,
          false
        );
        rotate.value = withRepeat(
          withSequence(
            withTiming(-12, { duration: 160 }),
            withTiming(12, { duration: 160 })
          ),
          4,
          true
        );
        break;
      default:
        break;
    }
  }, [action]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateY: translateY.value },
      { rotate: `${rotate.value}deg` },
      { scale: scale.value },
    ],
  }));

  if (action === 'hidden') return null;

  const s = fullScreen ? size * 1.6 : size;

  return (
    <Animated.View style={[styles.wrap, style]} pointerEvents="none">
      <View style={{ width: s, height: s }}>
        <Svg width={s} height={s} viewBox="0 0 100 100">
          <Circle cx="50" cy="52" r="36" fill={REWARD_PALETTE.teal} />
          <Circle cx="50" cy="48" r="30" fill={REWARD_PALETTE.success} />
          <Circle cx="38" cy="46" r="5" fill="#1B4332" />
          <Circle cx="62" cy="46" r="5" fill="#1B4332" />
          <Circle cx="39.5" cy="44.5" r="1.6" fill="#FFF" />
          <Circle cx="63.5" cy="44.5" r="1.6" fill="#FFF" />
          <Ellipse cx="36" cy="56" rx="6" ry="4" fill={REWARD_PALETTE.coral} opacity={0.85} />
          <Ellipse cx="64" cy="56" rx="6" ry="4" fill={REWARD_PALETTE.coral} opacity={0.85} />
          <Path
            d="M40 60 Q50 70 60 60"
            stroke="#1B4332"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
        </Svg>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
