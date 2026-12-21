import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, Pressable, Animated, ViewStyle, Image, View } from 'react-native';
import { COLORS, BORDER_RADIUS, SPACING } from '../constants/theme';

interface CardProps {
  emoji?: string;
  imageUri?: string;
  label: string;
  showLabel?: boolean;
  cardWidth: number;
  cardHeight: number;
  rotation?: number;
  isMatched?: boolean;
  isFaded?: boolean;
  isHighlighted?: boolean;
  onPress?: () => void;
  onLayout?: (event: { nativeEvent: { layout: { x: number; y: number; width: number; height: number } } }) => void;
  style?: ViewStyle;
}

export function Card({
  emoji,
  imageUri,
  label,
  showLabel = true,
  cardWidth,
  cardHeight,
  rotation = 0,
  isMatched = false,
  isFaded = false,
  isHighlighted = false,
  onPress,
  onLayout,
  style,
}: CardProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const snapScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!isHighlighted) {
      snapScale.setValue(1);
      return;
    }
    // Spec: matched cards scale to ~1.08 with soft teal outline snap.
    Animated.sequence([
      Animated.spring(snapScale, { toValue: 1.08, friction: 5, useNativeDriver: true }),
      Animated.spring(snapScale, { toValue: 1, friction: 7, useNativeDriver: true }),
    ]).start();
  }, [isHighlighted]);

  const handlePressIn = () => {
    if (isFaded) return;
    Animated.spring(scale, { toValue: 0.95, useNativeDriver: true }).start();
  };

  const handlePressOut = () => {
    if (isFaded) return;
    Animated.spring(scale, { toValue: 1, useNativeDriver: true }).start();
  };

  const borderColor = isFaded
    ? COLORS.cardBorder
    : isHighlighted
      ? '#2A9D8F'
      : isMatched
        ? COLORS.success
        : COLORS.blueLight;

  const borderWidth = isHighlighted ? 5 : isMatched ? 4 : 3;
  const bgColor = isFaded
    ? COLORS.backgroundAlt
    : isMatched
      ? COLORS.greenLight
      : COLORS.surface;

  const emojiSize = Math.min(cardWidth, cardHeight) * 0.42;
  const labelSize = Math.max(10, cardWidth * 0.1);

  return (
    <Animated.View
      onLayout={onLayout}
      style={[
        styles.card,
        {
          width: cardWidth,
          height: cardHeight,
          borderColor,
          borderWidth,
          backgroundColor: bgColor,
          borderRadius: BORDER_RADIUS.card,
          transform: [
            { scale: Animated.multiply(scale, snapScale) },
            { rotate: `${rotation}deg` },
          ],
        },
        style,
      ]}
    >
      <Pressable
        onPress={onPress}
        onPressIn={onPress ? handlePressIn : undefined}
        onPressOut={onPress ? handlePressOut : undefined}
        disabled={!onPress || isMatched || isFaded}
        style={[styles.inner, isFaded && { opacity: 0.3 }]}
      >
        {imageUri ? (
          <View style={styles.photo}>
            <Image
              source={{ uri: imageUri }}
              style={styles.photoImage}
              resizeMode="cover"
            />
          </View>
        ) : (
          <Text style={[styles.emoji, { fontSize: emojiSize }]}>{emoji}</Text>
        )}
        {showLabel && label.length > 0 && (
          <Text style={[styles.label, { fontSize: labelSize }]} numberOfLines={1}>
            {label}
          </Text>
        )}
        {isMatched && (
          <Animated.View style={[styles.matchedOverlay, { borderRadius: BORDER_RADIUS.card }]}>
            <Text style={styles.checkmark}>✓</Text>
          </Animated.View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    shadowColor: COLORS.blue,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  inner: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: BORDER_RADIUS.card,
  },
  photo: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  emoji: {
    textAlign: 'center',
  },
  label: {
    color: COLORS.text,
    marginTop: SPACING.xs,
    fontWeight: '700',
    textAlign: 'center',
  },
  matchedOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(38, 222, 129, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkmark: {
    fontSize: 36,
    color: COLORS.success,
    fontWeight: 'bold',
  },
});
