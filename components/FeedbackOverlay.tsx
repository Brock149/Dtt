import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View, Animated, Dimensions } from 'react-native';
import { COLORS, FONT_SIZE, SPACING, BORDER_RADIUS } from '../constants/theme';

interface FeedbackOverlayProps {
  onDismiss: () => void;
}

const PARTICLE_COUNT = 18;
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

function ConfettiParticle({ delay, color }: { delay: number; color: string }) {
  const translateY = useRef(new Animated.Value(0)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const rotate = useRef(new Animated.Value(0)).current;

  const startX = (Math.random() - 0.5) * SCREEN_W * 0.6;
  const endX = startX + (Math.random() - 0.5) * 120;
  const size = 8 + Math.random() * 10;

  useEffect(() => {
    Animated.sequence([
      Animated.delay(delay),
      Animated.parallel([
        Animated.timing(translateY, { toValue: -(80 + Math.random() * 160), duration: 600, useNativeDriver: true }),
        Animated.timing(translateX, { toValue: endX - startX, duration: 600, useNativeDriver: true }),
        Animated.sequence([
          Animated.timing(opacity, { toValue: 1, duration: 100, useNativeDriver: true }),
          Animated.delay(300),
          Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }),
        ]),
        Animated.timing(rotate, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity,
        transform: [
          { translateX: Animated.add(new Animated.Value(startX), translateX) },
          { translateY },
          { rotate: rotate.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${Math.random() > 0.5 ? 360 : -360}deg`] }) },
        ],
      }}
    />
  );
}

const CONFETTI_COLORS = [COLORS.yellow, COLORS.orange, COLORS.green, COLORS.blue, COLORS.purple, COLORS.coral];

export function FeedbackOverlay({ onDismiss }: FeedbackOverlayProps) {
  const scale = useRef(new Animated.Value(0.3)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.sequence([
        Animated.spring(scale, { toValue: 1.15, useNativeDriver: true, friction: 4 }),
        Animated.spring(scale, { toValue: 1, useNativeDriver: true }),
        Animated.delay(500),
        Animated.timing(scale, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
        Animated.delay(700),
        Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]),
    ]).start();

    const timeout = setTimeout(onDismiss, 1100);
    return () => clearTimeout(timeout);
  }, []);

  return (
    <Animated.View style={[styles.overlay, { opacity }]} pointerEvents="none">
      <View style={styles.confettiContainer}>
        {Array.from({ length: PARTICLE_COUNT }).map((_, i) => (
          <ConfettiParticle
            key={i}
            delay={i * 40}
            color={CONFETTI_COLORS[i % CONFETTI_COLORS.length]}
          />
        ))}
      </View>
      <Animated.View
        style={[
          styles.badge,
          {
            backgroundColor: COLORS.yellow,
            transform: [{ scale }],
          },
        ]}
      >
        <Text style={styles.badgeEmoji}>🌟</Text>
        <Text style={[styles.badgeText, { color: COLORS.text }]}>
          Great Job!
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  confettiContainer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    borderRadius: BORDER_RADIUS.xl,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 10,
    borderWidth: 3,
    borderColor: COLORS.surface,
  },
  badgeEmoji: {
    fontSize: 56,
    marginBottom: SPACING.xs,
  },
  badgeText: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '900',
  },
});
