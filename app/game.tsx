import React, { useEffect, useRef, useCallback, useState, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  Image,
  Animated,
  useWindowDimensions,
  findNodeHandle,
  UIManager,
  AppState,
  unstable_batchedUpdates,
  type AppStateStatus,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { COLORS, SPACING, FONT_SIZE, BORDER_RADIUS } from '../constants/theme';
import { ZOOM_FACE } from '../assets/rewards/cast';
import { useGameStore } from '../stores/gameStore';
import { Card } from '../components/Card';
import { DraggableCard } from '../components/DraggableCard';
import { FeedbackOverlay } from '../components/FeedbackOverlay';
import { PartyMeter } from '../components/rewards/PartyMeter';
import { EdgeFire, EDGE_FIRE_SAFE_INSET } from '../components/rewards/EdgeFire';
import { StampRow, STAMP_ROW_HEIGHT } from '../components/rewards/StampRow';
import { JumpJoyWarmup } from '../components/rewards/JumpJoyWarmup';
import { PalSquadActor } from '../components/rewards/PalSquadActor';
import { ConfettiCannons } from '../components/rewards/ConfettiCannons';
import LottieView from 'lottie-react-native';
import { FX_LOTTIE } from '../assets/rewards/cast';
import { rewardConfig } from '../assets/rewards/config';
import { JUMP_JOY_BODY_SCALE_MAX, JUMP_JOY_DRAW_SCALE, SQUAD, type CharacterId } from '../assets/rewards/castMeta';
import { useReduceMotion } from '../utils/reduceMotion';
import { loadSounds, unloadSounds, SoundId } from '../utils/sound';
import { prefetchRewardAssets } from '../utils/prefetchRewards';
import { playRewardFeedback } from '../utils/rewards';
import { classifyOutcome, type RewardPlan } from '../utils/rewardEngine';
import { makeSessionFinalePlan } from '../utils/rewardFinale';
import {
  consumeRewardPlan,
  getTokenCapacity,
  getEdgeFireLevel,
  getRewardTokens,
} from '../utils/rewardSession';
import {
  isStampRowComplete,
  mergeStamp,
  pickStampToAward,
  resetStampRow,
} from '../utils/palStamps';
import { loadPalStamps, savePalStamps } from '../utils/palStampStore';
import { computeCardLayout } from '../utils/cardLayout';
import { refreshReduceMotion } from '../utils/reduceMotion';
import {
  beginOverlay,
  endOverlay,
  initialInteractionState,
  setDragging as setInteractionDragging,
  type InteractionState,
} from '../utils/rewardInteraction';
import { useSettingsStore } from '../stores/settingsStore';

interface AbsoluteRect { x: number; y: number; width: number; height: number; }

/** Fixed top HUD height (below safe-area inset). */
const HUD_BAND = 52;

export default function GameScreen() {
  const router = useRouter();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const {
    exampleCards, drawPile, currentDrawIndex, matchedIds, fadedCardIds,
    gameComplete, numberOfPairs, gameMode,
    totalCorrect, totalIncorrect, currentStreak, infiniteConfig, showLabels,
    partyMeterCapacity,
    isShuffling, attemptMatch, advanceToNextCard, completeShuffle, endShuffle,
    clearResult, resetGame, profileId, logPresentOpen, completePendingSession,
    endOnStampRowComplete, markSessionFinalePlayed,
  } = useGameStore();
  const meterCapacity = partyMeterCapacity || getTokenCapacity();

  const cardRefs   = useRef<Record<string, React.Component | null>>({});
  const cardRects  = useRef<Record<string, AbsoluteRect>>({});
  const gridOpacity = useRef(new Animated.Value(1)).current;
  const gridScale   = useRef(new Animated.Value(1)).current;
  const shuffleAnimLock = useRef(false);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastStampRef = useRef<CharacterId | null>(null);
  /** Ref so dismiss/skip sees the latest row-complete flag (avoids stale closure). */
  const pendingRowCompleteRef = useRef(false);
  /** Defer next-trial card swap until celebration ends (avoid mid-juice shuffle). */
  const pendingAdvanceRef = useRef(false);
  const clearRewardOverlayRef = useRef<() => void>(() => undefined);
  const finaleNavDoneRef = useRef(false);

  const [activePlan, setActivePlan] = useState<RewardPlan | null>(null);
  const activePlanRef = useRef<RewardPlan | null>(null);
  activePlanRef.current = activePlan;
  const [tokenCount, setTokenCount] = useState(getRewardTokens());
  const [meterPop, setMeterPop] = useState(false);
  const [edgeFire, setEdgeFire] = useState(getEdgeFireLevel());
  const [interaction, setInteraction] = useState<InteractionState>(initialInteractionState);
  const [snapCardId, setSnapCardId] = useState<string | null>(null);
  const [unlockedStamps, setUnlockedStamps] = useState<CharacterId[]>([]);
  const [pendingStamp, setPendingStamp] = useState<CharacterId | null>(null);
  /** True when the open Present fills the last empty Pal silhouette. */
  const [pendingRowComplete, setPendingRowComplete] = useState(false);
  /** Brief slam sparkle on the slot that just filled. */
  const [slamStampId, setSlamStampId] = useState<CharacterId | null>(null);
  /** Last stamp landed: put the five pals on stage before the stamp overlay leaves. */
  const [finaleStageReady, setFinaleStageReady] = useState(false);
  /** Confetti waits one frame so the five pals can paint first. */
  const [finaleFxReady, setFinaleFxReady] = useState(false);
  /** Cream cover after the dance so results does not slide over jumping pals. */
  const [finaleHold, setFinaleHold] = useState(false);
  const finaleStageReadyRef = useRef(false);
  const finaleStartedRef = useRef(false);
  const finaleEndingRef = useRef(false);
  const finaleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finaleNavTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reduceMotion = useReduceMotion();
  const dragging = interaction.dragging;
  const dragEpoch = interaction.dragEpoch;

  const soundPref = useSettingsStore((s) => s.getSetting<SoundId>('rewardSound', 'correct'));

  // Root SafeAreaView already clears the notch; keep a small HUD margin inside that.
  const hudTop = 8;
  const hudHeight = HUD_BAND;
  const playTop = hudTop + hudHeight + 4;

  useEffect(() => {
    if (!useGameStore.getState().gameStarted) router.replace('/setup');
    void loadSounds(soundPref);
    void prefetchRewardAssets();
    void refreshReduceMotion();
    return () => {
      // Fire-and-forget — never let HostDestroy / wrong-thread AV errors escape.
      void unloadSounds().catch(() => undefined);
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      if (dismissTimer.current) clearTimeout(dismissTimer.current);
      if (snapTimer.current) clearTimeout(snapTimer.current);
      if (finaleTimer.current) clearTimeout(finaleTimer.current);
      if (finaleNavTimer.current) clearTimeout(finaleNavTimer.current);
    };
  }, [soundPref]);

  useEffect(() => {
    let alive = true;
    void loadPalStamps(profileId).then((stamps) => {
      if (alive) setUnlockedStamps(stamps);
    });
    return () => {
      alive = false;
    };
  }, [profileId]);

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
  }, [measureAllCards, matchedIds, playTop]);

  const compact = screenH < 500;
  const roomy = Math.min(screenW, screenH) >= 700;
  const deckWidth = Math.floor(screenW * (compact ? 0.2 : 0.22));
  const gridWidth = screenW - deckWidth;
  const playHeight = Math.max(120, screenH - playTop - STAMP_ROW_HEIGHT - 4);

  const layout = useMemo(
    () =>
      computeCardLayout({
        count: numberOfPairs,
        areaWidth: gridWidth - SPACING.md,
        areaHeight: playHeight - SPACING.sm,
        roomy,
      }),
    [numberOfPairs, gridWidth, playHeight, roomy]
  );

  const { cardWidth: cardW, cardHeight: cardH, gap: cardPadding } = layout;
  const drawCardW = Math.min(deckWidth * 0.7, compact ? 90 : 130);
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

  const markRowComplete = useCallback((next: boolean) => {
    pendingRowCompleteRef.current = next;
    setPendingRowComplete(next);
  }, []);

  const flushPendingAdvance = useCallback(() => {
    clearResult();
    const state = useGameStore.getState();
    const endPending = state.pendingSessionEnd;
    // Last trial of the session: finish celebration first, then go to results.
    // Never advance / navigate while juice (or Present) is still up.
    if (endPending) {
      pendingAdvanceRef.current = false;
      completePendingSession();
      return;
    }
    // Recover from skipped celebration races: if a card is still marked matched in
    // infinite/refresh mode, we must advance even if pendingAdvanceRef was cleared.
    const needsAdvance =
      pendingAdvanceRef.current ||
      (state.gameMode === 'infinite' && state.matchedIds.length > 0);
    if (!needsAdvance) return;
    pendingAdvanceRef.current = false;
    advanceToNextCard();
    // Standard mode may set pendingSessionEnd inside advanceToNextCard.
    if (useGameStore.getState().pendingSessionEnd) {
      completePendingSession();
    }
  }, [advanceToNextCard, clearResult, completePendingSession]);

  const beginSessionFinale = useCallback(() => {
    if (finaleStartedRef.current || activePlanRef.current?.showSquad === true) {
      return;
    }
    finaleStartedRef.current = true;
    finaleStageReadyRef.current = true;
    const finale = makeSessionFinalePlan();
    // Pals and AWESOME are already mounted. Reveal them first.
    // Do not unmount the stamp overlay or start confetti on this turn.
    unstable_batchedUpdates(() => {
      setFinaleStageReady(true);
      setFinaleFxReady(false);
      setFinaleHold(false);
      setSlamStampId(null);
    });
    void playRewardFeedback(finale);
    requestAnimationFrame(() => {
      setFinaleFxReady(true);
      requestAnimationFrame(() => {
        if (finaleTimer.current) clearTimeout(finaleTimer.current);
        finaleTimer.current = setTimeout(() => {
          clearRewardOverlayRef.current();
        }, finale.durationMs);
      });
    });
  }, []);

  const clearRewardOverlay = useCallback(() => {
    const plan = activePlanRef.current;
    const rowDone = pendingRowCompleteRef.current;
    const endOnStamps = useGameStore.getState().endOnStampRowComplete;
    // Once the one all-5 party has started, the next dismiss ends it.
    // Do not treat that as a leftover stamp callback.
    if (finaleStartedRef.current) {
      if (finaleEndingRef.current) return;
      finaleEndingRef.current = true;
      if (finaleTimer.current) {
        clearTimeout(finaleTimer.current);
        finaleTimer.current = null;
      }
      finaleStageReadyRef.current = false;
      unstable_batchedUpdates(() => {
        setFinaleStageReady(false);
        setFinaleFxReady(false);
        setFinaleHold(true);
        setActivePlan(null);
      });
      const finish = () => {
        if (finaleNavDoneRef.current) return;
        finaleNavDoneRef.current = true;
        if (finaleNavTimer.current) {
          clearTimeout(finaleNavTimer.current);
          finaleNavTimer.current = null;
        }
        const state = useGameStore.getState();
        if (!state.sessionFinalized) state.finalizeSession();
        markSessionFinalePlayed();
        useGameStore.setState({ pendingSessionEnd: true });
        const empty = resetStampRow();
        setUnlockedStamps(empty);
        void savePalStamps(profileId, empty);
        markRowComplete(false);
        clearResult();
        completePendingSession();
      };
      // Let cream paint, then leave. A lone rAF sometimes waited seconds.
      requestAnimationFrame(finish);
      finaleNavTimer.current = setTimeout(finish, 48);
      return;
    }

    // Stamp row just filled and this session ends on stamps: play the one
    // all-5 finale here, then go to results. Do not flash a mini squad first.
    if (rowDone && endOnStamps && plan?.showSquad !== true) {
      beginSessionFinale();
      return;
    }

    // Full Pokedex row → bigger payoff already played; reset silhouettes for next cycle
    // (or end the session when guest / preset asks to finish on all patches filled).
    if (rowDone) {
      if (endOnStamps) {
        beginSessionFinale();
        return;
      }
      const empty = resetStampRow();
      setUnlockedStamps(empty);
      void savePalStamps(profileId, empty);
      markRowComplete(false);
    }
    setActivePlan(null);
    setMeterPop(false);
    setPendingStamp(null);
    setSlamStampId(null);
    // Critical: bump dragEpoch + clear dragging so PanResponder remounts after meter-full.
    setInteraction((s) => endOverlay(s));
    // Card swap / results waited through the whole reward (incl. Present bonus).
    flushPendingAdvance();
  }, [beginSessionFinale, markRowComplete, profileId, flushPendingAdvance, markSessionFinalePlayed, clearResult, completePendingSession]);
  clearRewardOverlayRef.current = clearRewardOverlay;

  const onStampRevealDone = useCallback(() => {
    // Last stamp starts the one finale. The reveal's own done timer must not
    // dismiss that party or the dance ends a moment after it appears.
    if (finaleStartedRef.current) return;
    clearRewardOverlay();
  }, [clearRewardOverlay]);

  const onDraggingChange = useCallback((next: boolean) => {
    setInteraction((s) => setInteractionDragging(s, next));
  }, []);

  const onPresentOpened = useCallback(
    (opts: { taps: number; skipped: boolean }) => {
      const stamp = pendingStamp;
      if (stamp) {
        logPresentOpen({ stampId: stamp, taps: opts.taps, skipped: opts.skipped });
      }
      if (opts.skipped) {
        markRowComplete(false);
      }
    },
    [pendingStamp, logPresentOpen, markRowComplete]
  );

  /** Fill silhouette when the revealed Pal lands in its slot. */
  const onStampLanded = useCallback(
    (stamp: CharacterId) => {
      setUnlockedStamps((prev) => {
        const next = mergeStamp(prev, stamp);
        void savePalStamps(profileId, next);
        return next;
      });
      lastStampRef.current = stamp;
      if (
        pendingRowCompleteRef.current &&
        useGameStore.getState().endOnStampRowComplete
      ) {
        // Start the one all-5 party as soon as the last stamp lands.
        beginSessionFinale();
        return;
      }
      setSlamStampId(stamp);
      setTimeout(() => setSlamStampId((cur) => (cur === stamp ? null : cur)), 900);
    },
    [profileId, beginSessionFinale]
  );

  const runConsequence = useCallback((
    result: 'correct' | 'incorrect',
    wrongsBefore: number,
    targetId?: string
  ) => {
    const state = useGameStore.getState();
    const outcome = classifyOutcome({
      isCorrect: result === 'correct',
      wrongsOnCurrentCard: wrongsBefore,
    });
    const plan = consumeRewardPlan({
      outcome,
      streakAfter: state.currentStreak,
    });

    // Juice FIRST — SFX before React state / overlay mount / any settle animation.
    void playRewardFeedback(plan);

    setActivePlan(plan);
    setTokenCount(getRewardTokens());
    setMeterPop(plan.addToken || plan.tokenExchange);
    setEdgeFire(getEdgeFireLevel());
    setInteraction((s) =>
      beginOverlay(s, { tokenExchange: plan.tokenExchange })
    );

    if (plan.showPresent) {
      const stamp = pickStampToAward(unlockedStamps, lastStampRef.current);
      setPendingStamp(stamp);
      markRowComplete(isStampRowComplete(mergeStamp(unlockedStamps, stamp)));
    } else {
      setPendingStamp(null);
      markRowComplete(false);
    }

    if (result === 'correct' && targetId) {
      setSnapCardId(targetId);
      if (snapTimer.current) clearTimeout(snapTimer.current);
      snapTimer.current = setTimeout(() => setSnapCardId(null), 480);
    }

    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    if (dismissTimer.current) clearTimeout(dismissTimer.current);

    // Hold next-trial card swap until celebration ends (no mid-juice shuffle/swap).
    // Flushed in clearRewardOverlay — covers normal juice and Present bonus.
    pendingAdvanceRef.current = result === 'correct';

    if (plan.showPresent) {
      // Overlay dismisses itself after match juice + Present; then flush advance.
      return;
    }

    dismissTimer.current = setTimeout(() => {
      clearRewardOverlay();
    }, plan.durationMs);
  }, [clearRewardOverlay, unlockedStamps, markRowComplete]);

  const skipExchange = useCallback(() => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    clearRewardOverlay();
  }, [clearRewardOverlay]);

  const onSelectTarget = useCallback((targetId: string): 'correct' | 'incorrect' | null => {
    // Never start a new trial while celebration/Present is up. Allowing taps during
    // independent_correct juice cleared pendingAdvanceRef on a mid-overlay miss and
    // left the matched draw card green-checked (Cupcake-on-Cupcake → wrong hit).
    if (activePlan) return null;
    const wrongsBefore = useGameStore.getState().wrongsOnCurrentCard;
    const result = attemptMatch(targetId);
    if (result === null) return null;
    runConsequence(result, wrongsBefore, targetId);
    return result;
  }, [activePlan, attemptMatch, runConsequence]);

  const handleDrop = useCallback(
    (dropX: number, dropY: number): boolean => {
      // Use cached rects — don't block juice on a fresh measure pass.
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
        // Refresh hit targets after the trial, not before juice.
        requestAnimationFrame(() => measureAllCards());
        return result === 'correct';
      }
      requestAnimationFrame(() => measureAllCards());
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

  const meterTrackW = Math.max(140, Math.min(screenW * 0.38, 280));
  const finaleOnStage =
    finaleStageReadyRef.current ||
    finaleStageReady ||
    activePlan?.showSquad === true;
  const finaleCover = finaleOnStage || finaleHold;
  const shortSide = Math.min(screenW, screenH);
  const finaleLeadSize = Math.round(shortSide * 0.42);
  const finalePalSize = Math.min(
    Math.round(finaleLeadSize * 0.62),
    Math.max(48, Math.floor((screenH - 168) / JUMP_JOY_DRAW_SCALE))
  );
  const finaleDrawSize = Math.round(
    finalePalSize * JUMP_JOY_DRAW_SCALE * JUMP_JOY_BODY_SCALE_MAX
  );
  const finaleOverlap = Math.max(
    0,
    Math.ceil((SQUAD.length * finaleDrawSize - (screenW - 8)) / (SQUAD.length - 1))
  );
  // Mount the five finale pals when the last Present opens so Android can
  // decode them behind the board before the stamp lands.
  const finalePalsMounted =
    endOnStampRowComplete && (pendingRowComplete || finaleOnStage);

  return (
    <View style={styles.container}>
      <JumpJoyWarmup />
      {finaleCover && !finaleOnStage && (
        <View pointerEvents="none" style={styles.finaleHold} />
      )}
      {finalePalsMounted && (
        <View
          key="finale-pals"
          pointerEvents="none"
          // Same size and layout before and after the stamp lands. Only the
          // board cover changes, so Android does not re-decode the five pals.
          style={[styles.finaleStage, finaleOnStage && styles.finaleStageOn]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {SQUAD.map((id, index) => (
            <View
              key={id}
              style={index > 0 ? { marginLeft: -finaleOverlap } : undefined}
            >
              <PalSquadActor
                character={id}
                size={finalePalSize}
                action="cheer-jump"
                embedded
                frozen={false}
              />
            </View>
          ))}
          {!reduceMotion && (
            <View
              style={[StyleSheet.absoluteFill, { opacity: finaleOnStage ? 1 : 0 }]}
              pointerEvents="none"
            >
              <ConfettiCannons
                count={96}
                durationMs={3400}
                active={finaleOnStage && finaleFxReady}
              />
              <LottieView
                source={FX_LOTTIE.starburst}
                autoPlay={finaleOnStage && finaleFxReady}
                loop={false}
                style={{
                  position: 'absolute',
                  width: shortSide * 0.55,
                  height: shortSide * 0.55,
                  alignSelf: 'center',
                  top: (screenH - shortSide * 0.55) / 2,
                  opacity: finaleOnStage && finaleFxReady ? 1 : 0,
                }}
              />
            </View>
          )}
          <View
            style={[styles.finaleWord, { opacity: finaleOnStage ? 1 : 0 }]}
            pointerEvents="none"
          >
            <Text style={styles.finaleWordText}>AWESOME!</Text>
          </View>
        </View>
      )}
      {finalePalsMounted && !finaleOnStage && (
        <View pointerEvents="none" style={styles.finalePrepCover} />
      )}
      <View
        key="game-board"
        style={[
          styles.container,
          styles.boardLayer,
          finalePalsMounted && !finaleOnStage && styles.boardOverPrep,
          finaleCover && styles.boardHidden,
        ]}
        pointerEvents={finaleCover ? 'none' : 'auto'}
        collapsable={false}
      >
      {/* Fixed HUD band — never overlaps cards or edge glow */}
      <View
        style={[
          styles.hudBand,
          {
            top: hudTop,
            height: hudHeight,
            paddingLeft: 10,
            paddingRight: 10,
          },
        ]}
        pointerEvents="box-none"
      >
        <View style={styles.hudLeft}>
          <Text style={styles.hudLabel}>⭐ Party meter</Text>
          <PartyMeter
            filled={tokenCount}
            capacity={meterCapacity}
            pop={meterPop}
            trackWidth={meterTrackW}
          />
        </View>
        <View style={styles.hudRight}>
          {currentStreak >= 3 && (
            <View style={styles.streakPill}>
              <Image source={ZOOM_FACE} style={styles.streakFace} />
              <Text style={styles.streakPillText}>x{currentStreak}</Text>
            </View>
          )}
          <Text style={styles.starsCount}>
            {tokenCount} of {meterCapacity}
          </Text>
        </View>
      </View>

      {/* Edge fire off by default (FT-7); config keeps A/B path. */}
      <EdgeFire
        level={rewardConfig.edgeFire === 'off' ? 0 : edgeFire}
        topInset={playTop}
        mode={rewardConfig.edgeFire}
      />

      <View
        style={[
          styles.playRow,
          {
            marginTop: playTop,
            height: playHeight,
          },
        ]}
        pointerEvents="box-none"
      >
        <View
          style={[
            styles.deckArea,
            {
              width: deckWidth,
              // Keep panel stacking stable during drag so the left flame rim
              // is never covered by an elevated opaque deck chrome.
              zIndex: 20,
              elevation: 2,
            },
          ]}
          pointerEvents="box-none"
        >
          {/* Opaque fill inset from the left rim so EdgeFire stays visible. */}
          <View
            style={[
              styles.deckPanelFill,
              { left: EDGE_FIRE_SAFE_INSET },
            ]}
            pointerEvents="none"
          />
          <Pressable onPress={handleExit} style={styles.exitButton}>
            <Text style={styles.exitText}>✕</Text>
          </Pressable>
          <Text style={styles.deckLabel}>Draw Pile</Text>
          <View
            style={[styles.deckStack, dragging && styles.deckStackDragging]}
            pointerEvents="box-none"
          >
            {remaining > 2 && (
              <View style={[styles.stackShadow, { width: drawCardW, height: drawCardH, borderRadius: BORDER_RADIUS.card, top: 8, left: 8 }]} />
            )}
            {remaining > 1 && (
              <View style={[styles.stackShadow, { width: drawCardW, height: drawCardH, borderRadius: BORDER_RADIUS.card, top: 4, left: 4 }]} />
            )}
            {currentCard ? (
              <DraggableCard
                key={`${currentCard.definition.id}-${currentDrawIndex}-${dragEpoch}`}
                emoji={currentCard.definition.emoji}
                imageUri={currentCard.definition.imageUri}
                label={currentCard.definition.label}
                showLabel={showLabels}
                rotation={0}
                cardWidth={drawCardW}
                cardHeight={drawCardH}
                onDropped={handleDrop}
                onDraggingChange={onDraggingChange}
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
                <Text style={styles.counterText}>
                  {infiniteConfig.targetCorrect > 0
                    ? `${totalCorrect}/${infiniteConfig.targetCorrect}`
                    : `${totalCorrect}`}
                </Text>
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
              <Text style={styles.counterText}>
                {infiniteConfig.maxIncorrect > 0
                  ? `${totalIncorrect}/${infiniteConfig.maxIncorrect}`
                  : `${totalIncorrect}`}
              </Text>
              <Text style={styles.counterLabel}>misses</Text>
            </View>
          )}
        </View>

        <View
          style={[styles.gridArea, { width: gridWidth, zIndex: 1 }]}
          onLayout={() => setTimeout(measureAllCards, 100)}
          pointerEvents="box-none"
        >
          <Animated.View
            style={[
              styles.grid,
              {
                maxWidth: gridWidth - SPACING.sm,
                maxHeight: playHeight - SPACING.xs,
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
                style={{ margin: cardPadding / 2, zIndex: 1 }}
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
                  isHighlighted={snapCardId === card.definition.id}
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
      </View>

      {/* Pokedex stamp album — bottom strip, never covers cards */}
      <View style={styles.stampRowDock} pointerEvents="none">
        <StampRow filled={unlockedStamps} slamId={slamStampId} />
      </View>
      </View>

      {activePlan && (
        <View
          pointerEvents={finaleStageReady || finaleStageReadyRef.current ? 'none' : 'box-none'}
          style={
            finaleStageReady || finaleStageReadyRef.current
              ? styles.overlayHidden
              : styles.overlayShown
          }
        >
        <FeedbackOverlay
          key="reward-overlay"
          plan={activePlan}
          onDismiss={clearRewardOverlay}
          onStampRevealDone={onStampRevealDone}
          onSkip={
            activePlan.tokenExchange && !activePlan.showPresent
              ? skipExchange
              : undefined
          }
          stampAward={activePlan.showPresent ? pendingStamp : null}
          stampRowComplete={
            activePlan.showPresent ? pendingRowComplete : false
          }
          playSquadOnComplete={
            !(pendingRowComplete && endOnStampRowComplete)
          }
          omitSquadActors={activePlan.showSquad === true}
          hideStampReveal={finaleStageReady || finaleStageReadyRef.current}
          onPresentOpened={activePlan.showPresent ? onPresentOpened : undefined}
          onStampLanded={activePlan.showPresent ? onStampLanded : undefined}
        />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    overflow: 'visible',
  },
  stampRowDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 70,
  },
  hudBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 80,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 243, 224, 0.96)',
    borderBottomWidth: 2,
    borderBottomColor: COLORS.cardBorder,
    paddingHorizontal: 10,
  },
  hudLeft: {
    flex: 1,
    justifyContent: 'center',
    paddingRight: 8,
  },
  hudLabel: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '900',
    color: '#1B4332',
    marginBottom: 2,
  },
  hudRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E76F51',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FFF',
  },
  streakFace: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  streakPillText: {
    color: '#FFF',
    fontWeight: '900',
    fontSize: FONT_SIZE.sm,
  },
  starsCount: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '800',
    color: '#1B4332',
    minWidth: 56,
    textAlign: 'right',
  },
  playRow: {
    flexDirection: 'row',
    overflow: 'visible',
  },
  deckArea: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xs,
    // Transparent — opaque fill is deckPanelFill, inset for the flame rim.
    backgroundColor: 'transparent',
    borderRightWidth: 3,
    borderRightColor: COLORS.cardBorder,
    overflow: 'visible',
  },
  deckPanelFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.backgroundAlt,
    zIndex: 0,
  },
  exitButton: {
    position: 'absolute',
    top: SPACING.xs, left: SPACING.xs + EDGE_FIRE_SAFE_INSET * 0.35,
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: COLORS.coral,
    alignItems: 'center', justifyContent: 'center',
    elevation: 3,
    zIndex: 30,
  },
  exitText: { fontSize: 16, color: COLORS.textInverse, fontWeight: 'bold' },
  deckLabel: {
    fontSize: FONT_SIZE.sm, fontWeight: '800', color: COLORS.orange,
    marginBottom: SPACING.sm, textTransform: 'uppercase', letterSpacing: 1,
    zIndex: 2,
  },
  deckStack: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
    zIndex: 100,
  },
  deckStackDragging: {
    // Card floats above EdgeFire (60) and grid; panel fill stays put.
    zIndex: 10000,
    elevation: 50,
  },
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
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xs,
    overflow: 'visible',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    alignContent: 'center',
  },
  boardLayer: {
    zIndex: 2,
    elevation: 4,
    backgroundColor: COLORS.background,
  },
  boardHidden: {
    opacity: 0,
  },
  boardOverPrep: {
    zIndex: 70,
    elevation: 12,
  },
  finaleHold: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.background,
    zIndex: 1900,
    elevation: 36,
  },
  finalePrepCover: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.background,
    zIndex: 60,
    elevation: 9,
  },
  overlayShown: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2000,
  },
  overlayHidden: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2000,
    opacity: 0,
  },
  finaleStage: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    // Full opacity during the last Present so Android paints the five pals
    // before the stamp lands. A cream cover hides them until the party.
    zIndex: 50,
    elevation: 8,
  },
  finaleStageOn: {
    // Above the fading board once the party starts.
    zIndex: 90,
    elevation: 20,
  },
  finaleWord: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 36,
    alignItems: 'center',
  },
  finaleWordText: {
    fontWeight: '900',
    fontSize: 32,
    color: '#E76F51',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(255,253,249,0.92)',
    borderWidth: 3,
    borderColor: '#1B4332',
    overflow: 'hidden',
  },
});
