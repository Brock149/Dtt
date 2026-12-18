import { create } from 'zustand';
import { CardDefinition, THEMES } from '../constants/cards';
import { shuffle, getMessyRotation, MessyOptions } from '../utils/shuffle';
import { uuid } from '../utils/uuid';
import { supabase } from '../utils/supabase';
import {
  flushUnsyncedMetrics,
  markFinalizeSynced,
  persistPendingFinalize,
  persistUnsyncedEvent,
} from '../utils/sync';
import { resetRewardSession, setTokenCapacity } from '../utils/rewardSession';
import { normalizeCorrectsToGift, PARTY_METER_CAPACITY } from '../utils/rewardEngine';

export interface ExampleCard {
  definition: CardDefinition;
  rotation: number;
}

export interface DrawCard {
  definition: CardDefinition;
}

export const FADE_OPTIONS = [25, 50, 75] as const;
export type GameMode = 'standard' | 'infinite';

export interface InfiniteConfig {
  targetCorrect: number;
  maxIncorrect: number;
}

export interface LockedAdminConfig {
  game_mode: 'standard' | 'infinite';
  num_pairs: number;
  messy: boolean;
  messy_tilt: boolean;
  messy_rotation: boolean;
  messy_flip: boolean;
  shuffle: boolean;
  dataset_id: string | null;
  cards_left_after_incorrect: number;
  step_down_on_repeat_miss?: boolean;
  /**
   * Infinite mode: first-try corrects to win.
   * `0` = no correct-count win (play until another end condition).
   */
  infinite_goal: number;
  /**
   * Infinite mode: incorrects that end the session.
   * Omit → default 5. `0` = unlimited (guest marketing play).
   */
  max_incorrect?: number;
  /** First-try corrects that fill the Party meter / open the gift. Default 10. */
  corrects_to_gift?: number;
  /** End the session after the Pal stamp row (patches) fills — guest default. */
  end_on_stamp_row?: boolean;
}

interface GameState {
  themeId: string;
  customDatasetId: string | null;
  customCards: CardDefinition[];
  numberOfPairs: number;
  messy: MessyOptions;
  fadePercentage: number;
  cardsLeftAfterIncorrect: number;
  stepDownOnRepeatMiss: boolean;
  wrongsOnCurrentCard: number;
  showLabels: boolean;
  profileId: string | null;
  activePresetId: string | null;
  activePresetName: string | null;
  gameMode: GameMode;
  infiniteConfig: InfiniteConfig;
  /** First-try corrects to open gift / fill silhouette (from preset). */
  partyMeterCapacity: number;
  /** When true, completing the 5-Pal stamp row ends the session. */
  endOnStampRowComplete: boolean;

  exampleCards: ExampleCard[];
  drawPile: DrawCard[];
  cardPool: CardDefinition[];
  poolIndex: number;
  currentDrawIndex: number;
  matchedIds: string[];
  fadedCardIds: string[];
  effectiveDeckSize: number;
  attempts: number;
  correctFirstTry: number;
  totalCorrect: number;
  totalIncorrect: number;
  currentStreak: number;
  longestStreak: number;
  selectedDrawCard: boolean;
  currentCardHadError: boolean;
  lastResult: 'correct' | 'incorrect' | null;
  gameStarted: boolean;
  gameComplete: boolean;
  /**
   * Session should end after the current celebration (incl. Present) finishes.
   * Prevents navigating to results / unloading audio mid-juice.
   */
  pendingSessionEnd: boolean;
  /** True after the all-5 session finale already played on the game screen. */
  sessionFinalePlayed: boolean;

  sessionId: string | null;
  /** True after finalize was queued/sent — blocks duplicate finalize spam. */
  sessionFinalized: boolean;
  cardShownAt: number;
  correctRespSum: number;
  correctRespCount: number;
  incorrectRespSum: number;
  incorrectRespCount: number;

  shuffleMode: boolean;
  isShuffling: boolean;
  pendingShuffleOrder: ExampleCard[];

  setTheme: (id: string) => void;
  setCustomDataset: (datasetId: string | null, cards: CardDefinition[]) => void;
  setNumberOfPairs: (n: number) => void;
  setMessy: (messy: Partial<MessyOptions>) => void;
  setFadePercentage: (n: number) => void;
  setCardsLeftAfterIncorrect: (n: number) => void;
  setShowLabels: (v: boolean) => void;
  setProfileId: (id: string | null) => void;
  setActivePreset: (id: string | null, name: string | null) => void;
  setGameMode: (mode: GameMode) => void;
  setInfiniteConfig: (config: Partial<InfiniteConfig>) => void;
  /** Mark round complete after celebration — navigates to results. */
  completePendingSession: () => void;
  markSessionFinalePlayed: () => void;
  setShuffleMode: (v: boolean) => void;
  completeShuffle: () => void;
  endShuffle: () => void;
  applyLockedConfig: (config: LockedAdminConfig, customCards?: CardDefinition[]) => void;
  startGame: () => void;
  selectDrawCard: () => void;
  attemptMatch: (targetCardId: string) => 'correct' | 'incorrect' | null;
  advanceToNextCard: () => void;
  clearResult: () => void;
  resetGame: () => void;
  finalizeSession: () => void;
  replaceMatchedCard: (matchedCardId: string) => void;
  /** Log Party Present open (FT-7) — does not affect Chunk A accuracy. */
  logPresentOpen: (opts: {
    stampId: string;
    taps: number;
    skipped: boolean;
  }) => void;
}

type QueuedEvent = {
  clientEventId: string;
  eventType: string;
  cardId: string | null;
  responseTimeMs: number | null;
  streakCount: number;
  cardLabel: string | null;
  /** Wall-clock ms when the tap/fade happened — not when the RPC runs. */
  timestampMs: number;
  /**
   * Fade events are UI/prompt telemetry only (not ABA accuracy).
   * Queue them locally and upload later to avoid mid-miss RPC storms.
   */
  deferNetwork?: boolean;
};

type QueuedProgress = {
  totalCorrect: number;
  totalIncorrect: number;
  correctFirstTry: number;
  longestStreak: number;
  effectiveDeckSize: number;
};

const pendingEvents: QueuedEvent[] = [];
let pendingProgress: QueuedProgress | null = null;

function clearPendingSync() {
  pendingEvents.length = 0;
  pendingProgress = null;
}

function logMetrics(message: string, detail?: unknown) {
  if (detail !== undefined) {
    console.warn(`[metrics] ${message}`, detail);
  } else {
    console.warn(`[metrics] ${message}`);
  }
}

async function persistEventLocally(sessionId: string, event: QueuedEvent) {
  await persistUnsyncedEvent({
    id: event.clientEventId,
    session_id: sessionId,
    event_type: event.eventType,
    card_id: event.cardId,
    response_time_ms: event.responseTimeMs,
    streak_count: event.streakCount,
    timestamp_ms: event.timestampMs,
    card_label: event.cardLabel,
  });
}

async function sendEvent(sessionId: string, event: QueuedEvent) {
  if (event.deferNetwork) {
    try {
      await persistEventLocally(sessionId, event);
    } catch (err) {
      logMetrics('local fade persist failed', err);
    }
    return;
  }

  try {
    const { error } = await supabase.rpc('record_session_event', {
      p_session_id: sessionId,
      p_event_type: event.eventType,
      p_card_id: event.cardId,
      p_response_time_ms: event.responseTimeMs,
      p_streak_count: event.streakCount,
      p_timestamp_ms: event.timestampMs,
      p_card_label: event.cardLabel,
    });
    if (error) throw error;
  } catch (err) {
    logMetrics('record_session_event failed; queuing locally', err);
    try {
      await persistEventLocally(sessionId, event);
    } catch (persistErr) {
      logMetrics('local event persist failed', persistErr);
    }
  }
}

async function sendProgress(sessionId: string, progress: QueuedProgress) {
  try {
    const { error } = await supabase.rpc('update_session_progress', {
      p_session_id:          sessionId,
      p_total_correct:       progress.totalCorrect,
      p_total_incorrect:     progress.totalIncorrect,
      p_correct_first_try:   progress.correctFirstTry,
      p_longest_streak:      progress.longestStreak,
      p_effective_deck_size: progress.effectiveDeckSize,
    });
    if (error) throw error;
  } catch (err) {
    logMetrics('update_session_progress failed', err);
  }
}

function recordEvent(
  sessionId: string | null,
  eventType: import('../utils/sessionEventTypes').SessionEventType | string,
  cardId: string | null,
  responseTimeMs: number | null,
  streakCount: number,
  cardLabel: string | null = null,
  options: { deferNetwork?: boolean; timestampMs?: number } = {},
) {
  const event: QueuedEvent = {
    clientEventId: uuid(),
    eventType,
    cardId,
    responseTimeMs,
    streakCount,
    cardLabel,
    timestampMs: options.timestampMs ?? Date.now(),
    deferNetwork: options.deferNetwork,
  };
  if (!sessionId) {
    pendingEvents.push(event);
    return;
  }
  void sendEvent(sessionId, event);
}

// Admin reads game_sessions, so each answer updates that row immediately.
function syncProgress(
  sessionId: string | null,
  totalCorrect: number,
  totalIncorrect: number,
  correctFirstTry: number,
  longestStreak: number,
  effectiveDeckSize: number,
) {
  const progress = { totalCorrect, totalIncorrect, correctFirstTry, longestStreak, effectiveDeckSize };
  if (!sessionId) {
    pendingProgress = progress;
    return;
  }
  void sendProgress(sessionId, progress);
}

function flushPending(sessionId: string) {
  const events = pendingEvents.splice(0);
  const progress = pendingProgress;
  pendingProgress = null;
  for (const event of events) void sendEvent(sessionId, event);
  if (progress) void sendProgress(sessionId, progress);
  void flushUnsyncedMetrics();
}

export const useGameStore = create<GameState>((set, get) => ({
  themeId: 'food',
  customDatasetId: null,
  customCards: [],
  numberOfPairs: 2,
  messy: { enabled: false, slightTilt: true, sideways: false },
  fadePercentage: 50,
  cardsLeftAfterIncorrect: 1,
  stepDownOnRepeatMiss: true,
  wrongsOnCurrentCard: 0,
  showLabels: true,
  shuffleMode: false,
  isShuffling: false,
  pendingShuffleOrder: [],
  profileId: null,
  activePresetId: null,
  activePresetName: null,
  gameMode: 'standard' as GameMode,
  infiniteConfig: { targetCorrect: 20, maxIncorrect: 5 },
  partyMeterCapacity: PARTY_METER_CAPACITY,
  endOnStampRowComplete: false,

  exampleCards: [],
  drawPile: [],
  cardPool: [],
  poolIndex: 0,
  currentDrawIndex: 0,
  matchedIds: [],
  fadedCardIds: [],
  effectiveDeckSize: 0,
  attempts: 0,
  correctFirstTry: 0,
  totalCorrect: 0,
  totalIncorrect: 0,
  currentStreak: 0,
  longestStreak: 0,
  selectedDrawCard: false,
  currentCardHadError: false,
  lastResult: null,
  gameStarted: false,
  gameComplete: false,
  pendingSessionEnd: false,
  sessionFinalePlayed: false,

  sessionId: null,
  sessionFinalized: false,
  cardShownAt: 0,
  correctRespSum: 0,
  correctRespCount: 0,
  incorrectRespSum: 0,
  incorrectRespCount: 0,

  setTheme: (id) => set({ themeId: id, customDatasetId: null, customCards: [] }),
  setCustomDataset: (datasetId, cards) => set({ customDatasetId: datasetId, customCards: cards, themeId: '' }),
  setNumberOfPairs: (n) => set({ numberOfPairs: n }),
  setMessy: (partial) =>
    set((state) => ({ messy: { ...state.messy, ...partial } })),
  setFadePercentage: (n) => set({ fadePercentage: n }),
  setCardsLeftAfterIncorrect: (n) => set({ cardsLeftAfterIncorrect: n }),
  setShowLabels: (v) => set({ showLabels: v }),
  setProfileId: (id) => set({ profileId: id }),
  setActivePreset: (id, name) => set({ activePresetId: id, activePresetName: name }),
  setGameMode: (mode) => set({ gameMode: mode }),
  setInfiniteConfig: (config) =>
    set((state) => ({ infiniteConfig: { ...state.infiniteConfig, ...config } })),
  completePendingSession: () => {
    const { pendingSessionEnd, sessionFinalized } = get();
    if (!pendingSessionEnd) return;
    if (!sessionFinalized) get().finalizeSession();
    set({ gameComplete: true, pendingSessionEnd: false, lastResult: null });
  },
  markSessionFinalePlayed: () => set({ sessionFinalePlayed: true }),
  setShuffleMode: (v) => set({ shuffleMode: v }),
  completeShuffle: () => {
    // Commit the new card order but keep isShuffling=true until the
    // visual animation fully ends (game.tsx calls endShuffle for that).
    // This prevents new shuffles from being queued mid-animation,
    // which caused phantom "second redistribution" glitches.
    const { pendingShuffleOrder } = get();
    set({ exampleCards: pendingShuffleOrder, pendingShuffleOrder: [] });
  },
  endShuffle: () => set({ isShuffling: false }),

  applyLockedConfig: (config, customCards = []) => {
    const requestedPairs = config.num_pairs ?? 2;
    const numberOfPairs = customCards.length > 0
      ? Math.min(requestedPairs, customCards.length)
      : requestedPairs;
    const partyMeterCapacity = normalizeCorrectsToGift(
      config.corrects_to_gift ?? PARTY_METER_CAPACITY
    );
    // Session length comes from DTT Admin preset only (infinite_goal / game_mode).
    setTokenCapacity(partyMeterCapacity);
    // max_incorrect: omit → 5; explicit 0 → unlimited (no fail-out).
    const maxIncorrect =
      config.max_incorrect === undefined ? 5 : Math.max(0, config.max_incorrect);
    // infinite_goal: 0 → no correct-count win.
    const targetCorrect = Math.max(0, config.infinite_goal ?? 20);
    set({
      gameMode: config.game_mode ?? 'standard',
      numberOfPairs,
      messy: {
        enabled: config.messy ?? false,
        slightTilt: config.messy_tilt ?? true,
        sideways: (config.messy_rotation || config.messy_flip) ?? false,
      },
      shuffleMode: config.shuffle ?? false,
      customDatasetId: config.dataset_id ?? null,
      customCards: customCards.length > 0 ? customCards : [],
      themeId: config.dataset_id ? '' : 'food',
      cardsLeftAfterIncorrect: config.cards_left_after_incorrect ?? 1,
      stepDownOnRepeatMiss: config.step_down_on_repeat_miss !== false,
      infiniteConfig: {
        targetCorrect,
        maxIncorrect,
      },
      partyMeterCapacity,
      endOnStampRowComplete: config.end_on_stamp_row === true,
    });
  },

  startGame: () => {
    clearPendingSync();
    const {
      themeId, customDatasetId, customCards, numberOfPairs, messy, fadePercentage,
      profileId, gameMode, shuffleMode, activePresetId, activePresetName,
      partyMeterCapacity,
    } = get();
    setTokenCapacity(partyMeterCapacity);

    const mode = gameMode;

    let allAvailable: CardDefinition[];
    if (customDatasetId && customCards.length > 0) {
      allAvailable = customCards;
    } else {
      const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];
      allAvailable = theme.cards;
    }

    const maxPairs = mode === 'infinite' ? Math.min(numberOfPairs, allAvailable.length) : numberOfPairs;
    const capped = Math.min(maxPairs, allAvailable.length);
    const selected = shuffle(allAvailable).slice(0, capped);

    const exampleCards: ExampleCard[] = shuffle(
      selected.map((card) => ({
        definition: card,
        rotation: getMessyRotation(messy),
      }))
    );

    const drawPile: DrawCard[] = mode === 'infinite'
      ? [{ definition: exampleCards[Math.floor(Math.random() * exampleCards.length)].definition }]
      : shuffle(selected.map((card) => ({ definition: card })));

    const cardPool = mode === 'infinite'
      ? shuffle(allAvailable)
      : shuffle(allAvailable).filter((c) => !selected.find((s) => s.id === c.id));

    // Reset game state immediately — sessionId stays null until the DB row is confirmed.
    // recordEvent and finalizeSession both guard on sessionId, so nothing fires until
    // we have a real DB-backed ID. This eliminates the race where early events used a
    // local UUID that didn't exist in game_sessions and silently failed.
    resetRewardSession();
    set({
      gameMode: mode,
      exampleCards,
      drawPile,
      cardPool,
      poolIndex: 0,
      currentDrawIndex: 0,
      matchedIds: [],
      fadedCardIds: [],
      effectiveDeckSize: numberOfPairs,
      pendingSessionEnd: false,
      sessionFinalePlayed: false,
      attempts: 0,
      correctFirstTry: 0,
      totalCorrect: 0,
      totalIncorrect: 0,
      currentStreak: 0,
      longestStreak: 0,
      selectedDrawCard: false,
      currentCardHadError: false,
      wrongsOnCurrentCard: 0,
      lastResult: null,
      gameStarted: true,
      gameComplete: false,
      sessionId: null,
      sessionFinalized: false,
      cardShownAt: Date.now(),
      correctRespSum: 0,
      correctRespCount: 0,
      incorrectRespSum: 0,
      incorrectRespCount: 0,
    });

    (async () => {
      if (!profileId) return;
      try {
        const sessionArgs = {
          p_profile_id:     profileId,
          p_dataset_id:     customDatasetId,
          p_game_mode:      mode,
          p_num_pairs:      capped,
          p_messy:          messy.enabled,
          p_messy_tilt:     messy.slightTilt,
          p_messy_sideways: messy.sideways,
          p_shuffle_mode:   shuffleMode,
          p_fade_percentage: fadePercentage,
          p_preset_id:      activePresetId,
          p_preset_name:    activePresetName,
        };
        let { data, error } = await supabase.rpc('create_game_session', sessionArgs);
        if (error && /preset|schema cache|could not find the function/i.test(error.message)) {
          const { p_preset_id: _id, p_preset_name: _name, ...withoutPreset } = sessionArgs;
          ({ data, error } = await supabase.rpc('create_game_session', withoutPreset));
        }
        if (error) {
          logMetrics('create_game_session failed', error.message);
          return;
        }
        if (data) {
          const id = (data as { id: string }).id;
          set({ sessionId: id });
          flushPending(id);
        }
      } catch (err) {
        // Game continues; pending events stay in memory until a later session create succeeds.
        logMetrics('create_game_session threw', err);
      }
    })();
  },

  selectDrawCard: () => set({ selectedDrawCard: true }),

  attemptMatch: (targetCardId) => {
    const {
      drawPile, currentDrawIndex, matchedIds, fadedCardIds,
      attempts, correctFirstTry, exampleCards, fadePercentage, cardsLeftAfterIncorrect,
      stepDownOnRepeatMiss, wrongsOnCurrentCard,
      currentStreak, longestStreak, sessionId, cardShownAt,
      totalCorrect, totalIncorrect,
      gameMode, infiniteConfig, effectiveDeckSize,
      correctRespSum, correctRespCount, incorrectRespSum, incorrectRespCount,
    } = get();
    const currentCard = drawPile[currentDrawIndex];
    if (!currentCard) return null;
    // Stale trial after skipped celebration: draw target already completed — ignore.
    if (matchedIds.includes(currentCard.definition.id)) return null;
    if (matchedIds.includes(targetCardId)) return null;
    if (fadedCardIds.includes(targetCardId)) return null;
    const isCorrect = currentCard.definition.id === targetCardId;
    const responseTime = cardShownAt ? Date.now() - cardShownAt : null;
    // All events are recorded against the STIMULUS card (the draw-pile card being matched),
    // not the response card. This is standard ABA DTT: track which stimuli cause errors.
    const stimulusId    = currentCard.definition.id;
    const stimulusLabel = currentCard.definition.label;

    if (isCorrect) {
      // A trial is first-try correct only if NO wrong press happened on this card.
      // Streak (UI rewards + longest_streak) advances only on first-try correct;
      // correct-after-error still counts as a finished trial but keeps streak at 0.
      const isFirstAttempt = wrongsOnCurrentCard === 0;
      const newStreak = isFirstAttempt ? currentStreak + 1 : 0;
      const newLongest = Math.max(longestStreak, newStreak);
      const newTotalCorrect = totalCorrect + 1;
      const newCorrectFirstTry = correctFirstTry + (isFirstAttempt ? 1 : 0);
      const newCorrectRespSum   = responseTime && responseTime > 0 ? correctRespSum   + responseTime : correctRespSum;
      const newCorrectRespCount = responseTime && responseTime > 0 ? correctRespCount + 1            : correctRespCount;
      set({
        matchedIds: [...matchedIds, targetCardId],
        attempts: attempts + 1,
        correctFirstTry: newCorrectFirstTry,
        currentStreak: newStreak,
        longestStreak: newLongest,
        totalCorrect: newTotalCorrect,
        lastResult: 'correct',
        selectedDrawCard: false,
        correctRespSum: newCorrectRespSum,
        correctRespCount: newCorrectRespCount,
      });
      recordEvent(sessionId, isFirstAttempt ? 'correct' : 'correct_after_error', stimulusId, responseTime, newStreak, stimulusLabel);
      syncProgress(sessionId, newTotalCorrect, totalIncorrect, newCorrectFirstTry, newLongest, effectiveDeckSize);

      // Defer results navigation until celebration (and Present) finish.
      // targetCorrect <= 0 means no correct-count win (e.g. guest ends on stamps).
      if (
        gameMode === 'infinite' &&
        infiniteConfig.targetCorrect > 0 &&
        newTotalCorrect >= infiniteConfig.targetCorrect
      ) {
        get().finalizeSession();
        set({ pendingSessionEnd: true });
      }
    } else {
      const newTotalIncorrect    = totalIncorrect + 1;
      const newIncorrectRespSum   = responseTime && responseTime > 0 ? incorrectRespSum   + responseTime : incorrectRespSum;
      const newIncorrectRespCount = responseTime && responseTime > 0 ? incorrectRespCount + 1            : incorrectRespCount;
      // Mark this card as having had an error — persists through clearResult() so the
      // subsequent forced-correct is NOT counted as first-try correct.
      set({
        currentStreak: 0,
        totalIncorrect: newTotalIncorrect,
        currentCardHadError: true,
        wrongsOnCurrentCard: wrongsOnCurrentCard + 1,
        incorrectRespSum: newIncorrectRespSum,
        incorrectRespCount: newIncorrectRespCount,
      });
      // Record against the STIMULUS (draw card), not the wrong card that was pressed.
      const missNumber = wrongsOnCurrentCard + 1;
      recordEvent(sessionId, 'incorrect', stimulusId, responseTime, missNumber, stimulusLabel);
      syncProgress(sessionId, totalCorrect, newTotalIncorrect, correctFirstTry, longestStreak, effectiveDeckSize);

      // maxIncorrect <= 0 means unlimited fails (guest marketing play).
      if (
        gameMode === 'infinite' &&
        infiniteConfig.maxIncorrect > 0 &&
        newTotalIncorrect >= infiniteConfig.maxIncorrect
      ) {
        get().finalizeSession();
        set({ pendingSessionEnd: true, lastResult: 'incorrect' });
        return 'incorrect';
      }

      // Fade wrong choices but never the correct card.
      // cardsLeftAfterIncorrect = how many total choices should remain (including the correct card).
      // So wrong choices to keep = cardsLeftAfterIncorrect - 1.
      // Formula: fade all activeIds except (cardsLeftAfterIncorrect - 1) of them.
      const activeIds = exampleCards
        .map((c) => c.definition.id)
        .filter((id) => !matchedIds.includes(id) && !fadedCardIds.includes(id) && id !== currentCard.definition.id);

      const boardSize = Math.max(1, exampleCards.length);
      const firstLeave = Math.min(Math.max(1, cardsLeftAfterIncorrect), boardSize);
      const steppedDown = stepDownOnRepeatMiss
        ? Math.max(1, firstLeave - (missNumber - 1))
        : firstLeave;
      const wrongCardsToKeep = Math.max(0, steppedDown - 1);
      const numToFade = Math.max(0, activeIds.length - wrongCardsToKeep);
      const shuffled = shuffle(activeIds);
      const newFaded = shuffled.slice(0, numToFade);
      const updatedFaded = [...fadedCardIds, ...newFaded];

      // Fade telemetry is deferred (local queue only) to avoid RPC storms on large arrays.
      const fadeAt = Date.now();
      for (const fadedId of newFaded) {
        recordEvent(sessionId, 'fade', fadedId, null, 0, null, {
          deferNetwork: true,
          timestampMs: fadeAt,
        });
      }

      set({
        fadedCardIds: updatedFaded,
        attempts: attempts + 1,
        lastResult: 'incorrect',
        selectedDrawCard: false,
      });
    }

    return isCorrect ? 'correct' : 'incorrect';
  },

  advanceToNextCard: () => {
    const { gameMode } = get();

    if (gameMode === 'infinite') {
      const { matchedIds, drawPile, currentDrawIndex } = get();
      // Refresh every completed slot — never leave a green-checked card as a live target.
      const toReplace = [...matchedIds];
      for (const id of toReplace) {
        get().replaceMatchedCard(id);
      }

      // Pick the next draw card fresh from the CURRENT grid state (unmatched only).
      const updated = get();
      const activeExamples = updated.exampleCards.filter(
        (c) => !updated.matchedIds.includes(c.definition.id)
      );

      if (activeExamples.length > 0) {
        const nextDraw = activeExamples[Math.floor(Math.random() * activeExamples.length)];
        const newDrawPile = [...drawPile];
        newDrawPile[currentDrawIndex + 1] = { definition: nextDraw.definition };
        set({
          drawPile: newDrawPile,
          currentDrawIndex: currentDrawIndex + 1,
          lastResult: null,
          fadedCardIds: [],
          currentCardHadError: false,
          wrongsOnCurrentCard: 0,
          cardShownAt: Date.now(),
        });
      }
    } else {
      const { numberOfPairs, currentDrawIndex, drawPile } = get();
      const nextIndex = currentDrawIndex + 1;
      if (nextIndex >= drawPile.length) {
        get().finalizeSession();
        set({
          pendingSessionEnd: true,
          lastResult: null,
          fadedCardIds: [],
          currentCardHadError: false,
          wrongsOnCurrentCard: 0,
          effectiveDeckSize: numberOfPairs,
        });
      } else {
        set({ currentDrawIndex: nextIndex, lastResult: null, fadedCardIds: [], currentCardHadError: false, wrongsOnCurrentCard: 0, effectiveDeckSize: numberOfPairs, cardShownAt: Date.now() });
      }
    }

    // Trigger shuffle animation if enabled — game.tsx drives the actual reorder.
    // Skip if an animation is already in flight to avoid race conditions
    // (phantom second-redistribution glitch).
    if (get().shuffleMode && !get().gameComplete && !get().pendingSessionEnd && !get().isShuffling) {
      const shuffled = shuffle([...get().exampleCards]);
      set({ isShuffling: true, pendingShuffleOrder: shuffled });
    }
  },

  replaceMatchedCard: (matchedCardId: string) => {
    const { exampleCards, cardPool, poolIndex, messy, matchedIds } = get();

    // Always clear the completed id so it can't stay green-checked as a live target.
    const clearedMatched = matchedIds.filter((id) => id !== matchedCardId);

    if (cardPool.length === 0) {
      set({ matchedIds: clearedMatched });
      return;
    }

    const currentGridIds = new Set(
      exampleCards
        .filter((c) => c.definition.id !== matchedCardId)
        .map((c) => c.definition.id)
    );

    // Prefer a pool card that isn't already on the grid and isn't the one we just matched.
    let nextCard: CardDefinition | null = null;
    for (let i = 0; i < cardPool.length; i++) {
      const candidate = cardPool[(poolIndex + i) % cardPool.length];
      if (candidate.id === matchedCardId) continue;
      if (!currentGridIds.has(candidate.id)) {
        nextCard = candidate;
        break;
      }
    }

    // Small themes: any different card, else unavoidable repeat.
    if (!nextCard) {
      for (let i = 0; i < cardPool.length; i++) {
        const candidate = cardPool[(poolIndex + i) % cardPool.length];
        if (candidate.id !== matchedCardId) {
          nextCard = candidate;
          break;
        }
      }
    }
    if (!nextCard) {
      nextCard = cardPool[poolIndex % cardPool.length];
    }

    const newExamples = exampleCards.map((c) =>
      c.definition.id === matchedCardId
        ? { definition: nextCard!, rotation: getMessyRotation(messy) }
        : c
    );

    set({
      exampleCards: newExamples,
      poolIndex: poolIndex + 1,
      matchedIds: clearedMatched,
    });
  },

  clearResult: () => set({ lastResult: null }),

  logPresentOpen: ({ stampId, taps, skipped }) => {
    const { sessionId } = get();
    // cardId = stamp Pal; streakCount = taps; label encodes skip for therapists.
    // Requires DB migration 022 (present_open in session_events_event_type_check).
    // Fire-and-forget — never blocks UI; retries via local queue after migration.
    recordEvent(
      sessionId,
      'present_open',
      stampId,
      null,
      taps,
      skipped ? 'skipped' : 'opened'
    );
  },

  finalizeSession: () => {
    const {
      sessionId, sessionFinalized, totalCorrect, totalIncorrect, correctFirstTry, longestStreak,
      effectiveDeckSize, correctRespSum, correctRespCount, incorrectRespSum, incorrectRespCount,
    } = get();
    if (!sessionId || sessionFinalized) return;

    // Compute averages client-side to avoid the race condition where finalize_game_session
    // queries session_events before the last recordEvent RPCs have committed to the DB.
    const avgCorrectMs   = correctRespCount   > 0 ? Math.round(correctRespSum   / correctRespCount)   : null;
    const avgIncorrectMs = incorrectRespCount > 0 ? Math.round(incorrectRespSum / incorrectRespCount) : null;
    const payload = {
      session_id: sessionId,
      total_correct: totalCorrect,
      total_incorrect: totalIncorrect,
      correct_first_try: correctFirstTry,
      longest_streak: longestStreak,
      effective_deck_size: effectiveDeckSize,
      avg_correct_ms: avgCorrectMs,
      avg_incorrect_ms: avgIncorrectMs,
    };

    // Mark finalized immediately so ✕ / background / unmount don't triple-fire.
    set({ sessionFinalized: true });

    (async () => {
      // Persist FIRST so a kill mid-RPC still leaves a retryable finalize.
      try {
        await persistPendingFinalize(payload);
      } catch (persistErr) {
        logMetrics('local finalize persist failed', persistErr);
      }

      try {
        const { error } = await supabase.rpc('finalize_game_session', {
          p_session_id:          payload.session_id,
          p_total_correct:       payload.total_correct,
          p_total_incorrect:     payload.total_incorrect,
          p_correct_first_try:   payload.correct_first_try,
          p_longest_streak:      payload.longest_streak,
          p_effective_deck_size: payload.effective_deck_size,
          p_avg_correct_ms:      payload.avg_correct_ms,
          p_avg_incorrect_ms:    payload.avg_incorrect_ms,
        });
        if (error) throw error;
        try {
          await markFinalizeSynced(payload.session_id);
        } catch {
          /* non-fatal — row may still retry harmlessly */
        }
        void flushUnsyncedMetrics();
      } catch (err) {
        logMetrics('finalize_game_session failed; will retry from local queue', err);
        void flushUnsyncedMetrics();
      }
    })();
  },

  resetGame: () => {
    resetRewardSession();
    set({
      exampleCards: [],
      drawPile: [],
      cardPool: [],
      poolIndex: 0,
      currentDrawIndex: 0,
      matchedIds: [],
      fadedCardIds: [],
      effectiveDeckSize: 0,
      attempts: 0,
      correctFirstTry: 0,
      totalCorrect: 0,
      totalIncorrect: 0,
      currentStreak: 0,
      longestStreak: 0,
      selectedDrawCard: false,
      currentCardHadError: false,
      wrongsOnCurrentCard: 0,
      lastResult: null,
      isShuffling: false,
      pendingShuffleOrder: [],
      gameStarted: false,
      gameComplete: false,
      pendingSessionEnd: false,
      sessionFinalePlayed: false,
      sessionId: null,
      sessionFinalized: false,
      cardShownAt: 0,
      correctRespSum: 0,
      correctRespCount: 0,
      incorrectRespSum: 0,
      incorrectRespCount: 0,
      customDatasetId: null,
      customCards: [],
    });
  },
}));
