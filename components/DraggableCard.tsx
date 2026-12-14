import React, { useRef } from 'react';
import { Animated, PanResponder, StyleSheet, Text, Image, View } from 'react-native';
import { COLORS, BORDER_RADIUS, SPACING } from '../constants/theme';

interface DraggableCardProps {
  emoji?: string;
  imageUri?: string;
  label: string;
  showLabel?: boolean;
  rotation: number;
  cardWidth: number;
  cardHeight: number;
  /** Return true if the drop was a correct match, false otherwise. */
  onDropped: (dropX: number, dropY: number) => boolean;
}

export function DraggableCard({
  emoji,
  imageUri,
  label,
  showLabel = true,
  rotation,
  cardWidth,
  cardHeight,
  onDropped,
}: DraggableCardProps) {
  const pan = useRef(new Animated.ValueXY()).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;
  const locked = useRef(false);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !locked.current,
      onMoveShouldSetPanResponder: () => !locked.current,

      onPanResponderGrant: () => {
        Animated.spring(scaleAnim, {
          toValue: 1.1,
          useNativeDriver: false,
        }).start();
      },

      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
        useNativeDriver: false,
      }),

      onPanResponderRelease: (_, gesture) => {
        Animated.spring(scaleAnim, {
          toValue: 1,
          useNativeDriver: false,
        }).start();

        const wasCorrect = onDropped(gesture.moveX, gesture.moveY);

        if (wasCorrect) {
          locked.current = true;
          Animated.parallel([
            Animated.timing(opacityAnim, {
              toValue: 0,
              duration: 400,
              delay: 300,
              useNativeDriver: false,
            }),
            Animated.spring(scaleAnim, {
              toValue: 0.6,
              useNativeDriver: false,
            }),
          ]).start();
        } else {
          Animated.spring(pan, {
            toValue: { x: 0, y: 0 },
            useNativeDriver: false,
          }).start();
        }
      },
    })
  ).current;

  const emojiSize = Math.min(cardWidth, cardHeight) * 0.45;
  const labelSize = Math.max(10, cardWidth * 0.1);

  return (
    <Animated.View
      style={[
        styles.card,
        {
          width: cardWidth,
          height: cardHeight,
          borderRadius: BORDER_RADIUS.card,
          opacity: opacityAnim,
          transform: [
            { translateX: pan.x },
            { translateY: pan.y },
            { scale: scaleAnim },
            { rotate: `${rotation}deg` },
          ],
        },
      ]}
      {...panResponder.panHandlers}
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
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 3,
    borderColor: COLORS.orange,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: COLORS.orange,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 999,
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
});
