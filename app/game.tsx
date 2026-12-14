import React, { useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  Animated,
  useWindowDimensions,
  findNodeHandle,
  UIManager,
  AppState,
  type AppStateStatus,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { COLORS, SPACING, FONT_SIZE, BORDER_RADIUS } from '../constants/theme';
import { useGameStore } from '../stores/gameStore';
import { Card } from '../components/Card';
import { DraggableCard } from '../components/DraggableCard';
import { FeedbackOverlay } from '../components/FeedbackOverlay';
import { loadSounds, unloadSounds, SoundId } from '../utils/sound';
import { playRewardFeedback, resolveRewardTier } from '../utils/rewards';
import { useSettingsStore } from '../stores/settingsStore';

interface AbsoluteRect { x: number; y: number; width: number; height: number; }

export default function GameScreen() {
  const router = useRouter();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const {
    exampleCards, drawPile, currentDrawIndex, matchedIds, fadedCardIds,
    lastResult, gameComplete, numberOfPairs, gameMode,
    totalCorrect, totalIncorrect, currentStreak, infiniteConfig, showLabels,
    isShuffling, attemptMatch, advanceToNextCard, completeShuffle, endShuffle,
    clearResult, resetGame,
  } = useGameStore();

  const cardRefs   = useRef<Record<string, React.Component | null>>({});
  const cardRects  = useRef<Record<string, AbsoluteRect>>({});

  // ONE animation pair for the entire grid. No per-card values =
  // no race conditions, no native-driver lag, no surprises.
  const gridOpacity = useRef(new Animated.Value(1)).current;
  const gridScale   = useRef(new Animated.Value(1)).current;

  const shuffleAnimLock = useRef(false);

  const soundPref = useSettingsStore((s) => s.getSetting<SoundId>('rewardSound', 'correct'));

  useEffect(() => {
    if (!useGameStore.getState().gameStarted) router.replace('/setup');
    loadSounds(soundPref);
    return () => { unloadSounds(); };
  }, [soundPref]);

  // Finalize the session whenever the player leaves mid-game (quit, home button, swipe away, etc.)
  // so every answer is captured even from partial plays. The natural game-end flow already calls
  // finalizeSession before setting gameComplete, so this only fires on early exits.
  useEffect(() => {
    return () => {
      const state = useGameStore.getState();
      if (state.gameStarted && !state.gameComplete) {
        state.finalizeSession();
      }
    };
  }, []);

  // Live progress never sets ended_at — only finalize does. Backgrounding used to leave
  // open sessions with totals but duration "—". Finalize on background (not brief inactive).
  useEffect(() => {
    const onChange = (next: AppStateStatus) => {
      if (next !== 'background') return;
      const state = useGameStore.getState();
      if (state.gameStarted && !state.gameComplete) {
        state.finalizeSession();
      }
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, []);

  useEffect(() => { if (gameComplete) router.replace('/results'); }, [gameComplete]);

  const measureAllCards = useCallback(() => {
    for (const card of exampleCards) {
      const ref = cardRefs.current[card.definition.id];
      if (!ref) continue;
      const handle = findNodeHandle(ref);
      if (handle) {
        UIManager.measureInWindow(handle, (x, y, width, height) => {
          cardRects.current[card.definition.id] = { x, y, width, height };
        });
      }
    }
  }, [exampleCards]);

  useEffect(() => {
    const t = setTimeout(measureAllCards, 500);
    return () => clearTimeout(t);
  }, [measureAllCards, matchedIds]);

  // ── Layout ─────────────────────────────────────────────────────────────────
  const compact  = screenH < 500;
  const deckWidth = Math.floor(screenW * 0.22);
  const gridWidth = screenW - deckWidth;
  const cols = numberOfPairs <= 3 ? 1 : numberOfPairs <= 6 ? 2 : numberOfPairs <= 8 ? 3 : 4;
  const rows = Math.ceil(numberOfPairs / cols);
  const cardPadding = compact ? SPACING.xs : SPACING.sm;
  // Conservative cardW/cardH: extra cardPadding buffer + Math.floor prevents
  // sub-pixel rounding from causing flex-wrap to drop a card to a new row,
  // which would force the grid to overflow vertically.
  const cardW = Math.floor(Math.min(
    (gridWidth - cardPadding * (cols + 2) - SPACING.md * 2) / cols,
    180
  ));
  const cardH = Math.floor(Math.min(
    (screenH - cardPadding * (rows + 2) - SPACING.md * 2) / rows,
    cardW * 1.25
  ));
  const drawCardW = Math.min(deckWidth * 0.7, compact ? 100 : 140);
  const drawCardH = drawCardW * 1.3;

  // ── Shuffle animation ──────────────────────────────────────────────────────
  // Dead-simple fade-out → reorder → fade-in on the WHOLE GRID at once.
  // One opacity value, one scale value. No per-card animation, no ghost
  // cards, no coordinate math. Reorder happens while invisible so users
  // see a clean "blink → cards in new spots" effect.
  useEffect(() => {
    if (!isShuffling) return;
    if (shuffleAnimLock.current) return;
    shuffleAnimLock.current = true;

    const FADE_OUT_MS = 140;
    const FADE_IN_MS  = 180;

    Animated.parallel([
      Animated.timing(gridOpacity, { toValue: 0,    duration: FADE_OUT_MS, useNativeDriver: true }),
      Animated.timing(gridScale,   { toValue: 0.92, duration: FADE_OUT_MS, useNativeDriver: true }),
    ]).start(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      // Reorder while invisible. React will commit new positions before next paint.
      completeShuffle();

      // One frame buffer so the new layout is committed at opacity=0
      // before we start animating back up.
      requestAnimationFrame(() => {
        Animated.parallel([
          Animated.timing(gridOpacity, { toValue: 1, duration: FADE_IN_MS, useNativeDriver: true }),
          Animated.timing(gridScale,   { toValue: 1, duration: FADE_IN_MS, useNativeDriver: true }),
        ]).start(() => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          shuffleAnimLock.current = false;
          endShuffle();
        });
      });
    });
  }, [isShuffling]);
  // ──────────────────────────────────────────────────────────────────────────

  const currentCard = currentDrawIndex < drawPile.length ? drawPile[currentDrawIndex] : null;
  const remaining   = drawPile.length - currentDrawIndex;

  const handleDrop = useCallback(
    (dropX: number, dropY: number): boolean => {
      measureAllCards();
      let hitCard: string | null = null;
      let bestDist = Infinity;
      for (const card of exampleCards) {
        if (matchedIds.includes(card.definition.id)) continue;
        if (fadedCardIds.includes(card.definition.id)) continue;
        const rect = cardRects.current[card.definition.id];
        if (!rect) continue;
        const cx   = rect.x + rect.width  / 2;
        const cy   = rect.y + rect.height / 2;
        const dist = Math.sqrt((dropX - cx) ** 2 + (dropY - cy) ** 2);
        if (dist < Math.max(rect.width, rect.height) * 0.75 && dist < bestDist) {
          bestDist = dist;
          hitCard  = card.definition.id;
        }
      }
      if (hitCard) {
        const result = attemptMatch(hitCard);
        if (result === 'correct') {
          setTimeout(() => advanceToNextCard(), 1200);
          return true;
        }
      }
      return false;
    },
    [exampleCards, matchedIds, fadedCardIds, attemptMatch, advanceToNextCard, measureAllCards]
  );

  const rewardTier = resolveRewardTier({ streak: currentStreak });
  const soundEnabled = useSettingsStore((s) => s.getSetting<boolean>('soundEnabled', true));
  const hapticsEnabled = useSettingsStore((s) => s.getSetting<boolean>('hapticsEnabled', true));

  useEffect(() => {
    if (lastResult === 'incorrect') {
      clearResult();
    } else if (lastResult === 'correct') {
      playRewardFeedback(rewardTier, { soundEnabled, hapticsEnabled });
    }
  }, [lastResult]);

  // Finalize before resetGame clears sessionId / gameStarted — otherwise unmount
  // cleanup sees nothing to finalize and ended_at / avg ms never land.
  const handleExit = () => {
    const state = useGameStore.getState();
    if (state.gameStarted && !state.gameComplete) {
      state.finalizeSession();
    }
    resetGame();
    router.replace('/');
  };

  return (
    <View style={styles.container}>
      {/* ── Deck ── */}
      <View style={[styles.deckArea, { width: deckWidth }]}>
        <Pressable onPress={handleExit} style={styles.exitButton}>
          <Text style={styles.exitText}>✕</Text>
        </Pressable>
        <Text style={styles.deckLabel}>Draw Pile</Text>
        <View style={styles.deckStack}>
          {remaining > 2 && (
            <View style={[styles.stackShadow, { width: drawCardW, height: drawCardH, borderRadius: BORDER_RADIUS.card, top: 8, left: 8 }]} />
          )}
          {remaining > 1 && (
            <View style={[styles.stackShadow, { width: drawCardW, height: drawCardH, borderRadius: BORDER_RADIUS.card, top: 4, left: 4 }]} />
          )}
          {currentCard ? (
            <DraggableCard
              key={`${currentCard.definition.id}-${currentDrawIndex}`}
              emoji={currentCard.definition.emoji}
              imageUri={currentCard.definition.imageUri}
              label={currentCard.definition.label}
              showLabel={showLabels}
              rotation={0}
              cardWidth={drawCardW}
              cardHeight={drawCardH}
              onDropped={handleDrop}
            />
          ) : (
            <View style={[styles.emptyDeck, { width: drawCardW, height: drawCardH, borderRadius: BORDER_RADIUS.card }]}>
              <Text style={styles.emptyEmoji}>✨</Text>
              <Text style={styles.emptyText}>Done!</Text>
            </View>
          )}
        </View>
        <View style={styles.counter}>
          {gameMode === 'infinite' ? (
            <>
              <Text style={styles.counterText}>{totalCorrect}/{infiniteConfig.targetCorrect}</Text>
              <Text style={styles.counterLabel}>correct</Text>
            </>
          ) : (
            <>
              <Text style={styles.counterText}>{matchedIds.length}/{numberOfPairs}</Text>
              <Text style={styles.counterLabel}>matched</Text>
            </>
          )}
        </View>
        {currentStreak >= 3 && (
          <View style={[styles.counter, { backgroundColor: COLORS.orange, marginTop: SPACING.xs }]}>
            <Text style={styles.counterText}>🔥 {currentStreak}</Text>
            <Text style={styles.counterLabel}>streak</Text>
          </View>
        )}
        {gameMode === 'infinite' && totalIncorrect > 0 && (
          <View style={[styles.counter, { backgroundColor: COLORS.coral, marginTop: SPACING.xs }]}>
            <Text style={styles.counterText}>{totalIncorrect}/{infiniteConfig.maxIncorrect}</Text>
            <Text style={styles.counterLabel}>misses</Text>
          </View>
        )}
      </View>

      {/* ── Grid ── */}
      <View
        style={[styles.gridArea, { width: gridWidth }]}
        onLayout={() => setTimeout(measureAllCards, 100)}
      >
        <Animated.View
          style={[
            styles.grid,
            {
              maxWidth: gridWidth - SPACING.md,
              maxHeight: screenH - SPACING.md,
              opacity: gridOpacity,
              transform: [{ scale: gridScale }],
            },
          ]}
        >
          {exampleCards.map((card) => (
            <View
              key={card.definition.id}
              ref={(r) => { cardRefs.current[card.definition.id] = r as React.Component | null; }}
              onLayout={() => {
                const ref = cardRefs.current[card.definition.id];
                if (!ref) return;
                const handle = findNodeHandle(ref);
                if (handle) {
                  UIManager.measureInWindow(handle, (x, y, w, h) => {
                    cardRects.current[card.definition.id] = { x, y, width: w, height: h };
                  });
                }
              }}
              style={{ margin: cardPadding / 2 }}
            >
              <Card
                emoji={card.definition.emoji}
                imageUri={card.definition.imageUri}
                label={card.definition.label}
                showLabel={showLabels}
                rotation={card.rotation}
                cardWidth={cardW}
                cardHeight={cardH}
                isMatched={matchedIds.includes(card.definition.id)}
                isFaded={fadedCardIds.includes(card.definition.id)}
                onPress={() => {
                  if (matchedIds.includes(card.definition.id)) return;
                  if (fadedCardIds.includes(card.definition.id)) return;
                  const result = attemptMatch(card.definition.id);
                  if (result === 'correct') setTimeout(() => advanceToNextCard(), 1200);
                }}
              />
            </View>
          ))}
        </Animated.View>
      </View>

      {lastResult === 'correct' && (
        <FeedbackOverlay tier={rewardTier} onDismiss={clearResult} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.background,
  },
  deckArea: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xs,
    backgroundColor: COLORS.backgroundAlt,
    borderRightWidth: 3,
    borderRightColor: COLORS.cardBorder,
  },
  exitButton: {
    position: 'absolute',
    top: SPACING.xs, left: SPACING.xs,
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: COLORS.coral,
    alignItems: 'center', justifyContent: 'center',
    elevation: 3,
  },
  exitText: { fontSize: 16, color: COLORS.textInverse, fontWeight: 'bold' },
  deckLabel: {
    fontSize: FONT_SIZE.sm, fontWeight: '800', color: COLORS.orange,
    marginBottom: SPACING.sm, textTransform: 'uppercase', letterSpacing: 1,
  },
  deckStack: { alignItems: 'center', justifyContent: 'center' },
  stackShadow: {
    position: 'absolute',
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 2, borderColor: COLORS.cardBorder,
  },
  emptyDeck: {
    borderWidth: 3, borderColor: COLORS.green,
    borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.greenLight,
  },
  emptyEmoji: { fontSize: 32 },
  emptyText: { fontSize: FONT_SIZE.sm, fontWeight: '800', color: COLORS.green, marginTop: SPACING.xs },
  counter: {
    marginTop: SPACING.md, alignItems: 'center',
    backgroundColor: COLORS.blue,
    paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs,
    borderRadius: BORDER_RADIUS.round,
  },
  counterText: { fontSize: FONT_SIZE.md, fontWeight: '900', color: COLORS.textInverse },
  counterLabel: { fontSize: FONT_SIZE.xs, color: COLORS.textInverse, fontWeight: '600', textTransform: 'uppercase' },
  gridArea: {
    flex: 1, justifyContent: 'center', alignItems: 'center', padding: SPACING.sm,
  },
  grid: {
    flexDirection: 'row', flexWrap: 'wrap',
    justifyContent: 'center', alignItems: 'center', alignContent: 'center',
  },
});
