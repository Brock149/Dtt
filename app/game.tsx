import React, { useEffect, useRef, useCallback, useState } from 'react';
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
import { PartyMeter } from '../components/rewards/PartyMeter';
import { EdgeFire } from '../components/rewards/EdgeFire';
import { loadSounds, unloadSounds, SoundId } from '../utils/sound';
import { playRewardFeedback } from '../utils/rewards';
import { classifyOutcome, type RewardPlan } from '../utils/rewardEngine';
import {
  consumeRewardPlan,
  getEdgeFireLevel,
  getRewardTokens,
} from '../utils/rewardSession';
import { useSettingsStore } from '../stores/settingsStore';

interface AbsoluteRect { x: number; y: number; width: number; height: number; }

export default function GameScreen() {
  const router = useRouter();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const {
    exampleCards, drawPile, currentDrawIndex, matchedIds, fadedCardIds,
    gameComplete, numberOfPairs, gameMode,
    totalCorrect, totalIncorrect, currentStreak, infiniteConfig, showLabels,
    isShuffling, attemptMatch, advanceToNextCard, completeShuffle, endShuffle,
    clearResult, resetGame,
  } = useGameStore();

  const cardRefs   = useRef<Record<string, React.Component | null>>({});
  const cardRects  = useRef<Record<string, AbsoluteRect>>({});
  const gridOpacity = useRef(new Animated.Value(1)).current;
  const gridScale   = useRef(new Animated.Value(1)).current;
  const shuffleAnimLock = useRef(false);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [activePlan, setActivePlan] = useState<RewardPlan | null>(null);
  const [tokenCount, setTokenCount] = useState(getRewardTokens());
  const [meterPop, setMeterPop] = useState(false);
  const [edgeFire, setEdgeFire] = useState(getEdgeFireLevel());

  const soundPref = useSettingsStore((s) => s.getSetting<SoundId>('rewardSound', 'correct'));

  useEffect(() => {
    if (!useGameStore.getState().gameStarted) router.replace('/setup');
    loadSounds(soundPref);
    return () => {
      unloadSounds();
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
    };
  }, [soundPref]);

  useEffect(() => {
    return () => {
      const state = useGameStore.getState();
      if (state.gameStarted && !state.gameComplete) {
        state.finalizeSession();
      }
    };
  }, []);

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

  const compact  = screenH < 500;
  const deckWidth = Math.floor(screenW * 0.22);
  const gridWidth = screenW - deckWidth;
  const cols = numberOfPairs <= 3 ? 1 : numberOfPairs <= 6 ? 2 : numberOfPairs <= 8 ? 3 : 4;
  const rows = Math.ceil(numberOfPairs / cols);
  const cardPadding = compact ? SPACING.xs : SPACING.sm;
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
      completeShuffle();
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

  const currentCard = currentDrawIndex < drawPile.length ? drawPile[currentDrawIndex] : null;
  const remaining   = drawPile.length - currentDrawIndex;

  const runConsequence = useCallback((result: 'correct' | 'incorrect', wrongsBefore: number) => {
    const state = useGameStore.getState();
    const outcome = classifyOutcome({
      isCorrect: result === 'correct',
      wrongsOnCurrentCard: wrongsBefore,
    });
    const plan = consumeRewardPlan({
      outcome,
      streakAfter: state.currentStreak,
    });
    setActivePlan(plan);
    setTokenCount(getRewardTokens());
    setMeterPop(plan.addToken || plan.tokenExchange);
    setEdgeFire(getEdgeFireLevel());
    void playRewardFeedback(plan);

    if (advanceTimer.current) clearTimeout(advanceTimer.current);

    // Non-blocking for independent corrects: next trial unlocks early; juice keeps overlaying.
    const advanceAt =
      plan.outcome === 'independent_correct'
        ? Math.min(550, plan.durationMs)
        : plan.durationMs;

    advanceTimer.current = setTimeout(() => {
      clearResult();
      if (result === 'correct') {
        advanceToNextCard();
      }
    }, advanceAt);

    setTimeout(() => {
      setActivePlan(null);
      setMeterPop(false);
    }, plan.durationMs);
  }, [advanceToNextCard, clearResult]);

  const onSelectTarget = useCallback((targetId: string): 'correct' | 'incorrect' | null => {
    // Independent juice is non-blocking; only lock during short incorrect/prompted windows.
    if (activePlan && activePlan.outcome !== 'independent_correct') return null;
    const wrongsBefore = useGameStore.getState().wrongsOnCurrentCard;
    const result = attemptMatch(targetId);
    runConsequence(result, wrongsBefore);
    return result;
  }, [activePlan, attemptMatch, runConsequence]);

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
        const result = onSelectTarget(hitCard);
        return result === 'correct';
      }
      return false;
    },
    [exampleCards, matchedIds, fadedCardIds, measureAllCards, onSelectTarget]
  );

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
      <View style={styles.topChrome} pointerEvents="box-none">
        <PartyMeter filled={tokenCount} pop={meterPop} />
        {currentStreak >= 3 && (
          <View style={styles.streakPill}>
            <Text style={styles.streakPillText}>🔥 x{currentStreak}</Text>
          </View>
        )}
      </View>
      <EdgeFire level={edgeFire} />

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
        {gameMode === 'infinite' && totalIncorrect > 0 && (
          <View style={[styles.counter, { backgroundColor: COLORS.coral, marginTop: SPACING.xs }]}>
            <Text style={styles.counterText}>{totalIncorrect}/{infiniteConfig.maxIncorrect}</Text>
            <Text style={styles.counterLabel}>misses</Text>
          </View>
        )}
      </View>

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
                  onSelectTarget(card.definition.id);
                }}
              />
            </View>
          ))}
        </Animated.View>
      </View>

      {activePlan && (
        <FeedbackOverlay
          plan={activePlan}
          onDismiss={() => {
            /* duration timer owns clear + advance */
          }}
        />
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
  topChrome: {
    position: 'absolute',
    top: 4,
    left: 0,
    right: 0,
    zIndex: 70,
    alignItems: 'center',
  },
  streakPill: {
    marginTop: 4,
    backgroundColor: '#E76F51',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: '#FFF',
  },
  streakPillText: {
    color: '#FFF',
    fontWeight: '900',
    fontSize: FONT_SIZE.md,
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
