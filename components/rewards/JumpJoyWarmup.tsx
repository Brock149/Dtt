/**
 * Mount jump-joy frames on-screen behind the opaque game board so Android
 * actually draws and decodes them before the first correct-card jump.
 * Off-screen banks were skipped, so the first jump stalled.
 * Each Pal warms at its own body-matched draw size.
 * Android resizeMethod "scale" decodes to the Image view size, so every
 * live duo scale is warmed: 0.38 typical, 0.40 gift/streak, 0.44 milestone 10.
 *
 * After a short warm window we unmount — keeping ~255 Images all session
 * competed with live celebration banks and let Android free opacity-0
 * textures (pals vanishing mid-jump in long sessions).
 */
import React, { useEffect, useState } from 'react';
import {
  Image,
  PixelRatio,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { PAL_SPRITE_FRAMES } from '../../assets/rewards/cast';
import {
  JUMP_JOY_DRAW_SCALE,
  SQUAD,
  jumpJoyBodyScale,
} from '../../assets/rewards/castMeta';

const androidImgProps =
  Platform.OS === 'android'
    ? ({ resizeMethod: 'scale' as const, fadeDuration: 0 } as const)
    : null;

/** Live duo characterScale values from rewardEngine. */
const DUO_CHARACTER_SCALES = [0.38, 0.4, 0.44] as const;

/** Long enough for Android to decode the banks; then free the warm copies. */
const WARM_HOLD_MS = 2800;

export const JumpJoyWarmup = React.memo(function JumpJoyWarmup() {
  const { width, height } = useWindowDimensions();
  const short = Math.min(width, height);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDone(true), WARM_HOLD_MS);
    return () => clearTimeout(t);
  }, []);

  if (done) return null;

  return (
    <View
      pointerEvents="none"
      collapsable={false}
      style={styles.wrap}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {DUO_CHARACTER_SCALES.map((scale, scaleIndex) => {
        const duoPal = Math.round(short * scale);
        return SQUAD.map((character, index) => {
          const warmSize = PixelRatio.roundToNearestPixel(
            duoPal * JUMP_JOY_DRAW_SCALE * jumpJoyBodyScale(character)
          );
          const frames = PAL_SPRITE_FRAMES[character]['cheer-jump'];
          return (
            <View
              key={`${scale}-${character}`}
              collapsable={false}
              style={{
                position: 'absolute',
                width: warmSize,
                height: warmSize,
                left: scaleIndex * 8 + index * 2,
                top: scaleIndex * 4,
                overflow: 'hidden',
              }}
            >
              {frames.map((src, i) => (
                <Image
                  key={`${scale}-${character}-${i}`}
                  source={src}
                  collapsable={false}
                  style={{
                    position: 'absolute',
                    width: warmSize,
                    height: warmSize,
                  }}
                  resizeMode="contain"
                  {...androidImgProps}
                />
              ))}
            </View>
          );
        });
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    // Behind the board. Low opacity keeps the frames drawing without showing.
    zIndex: 0,
    opacity: 0.02,
  },
});
