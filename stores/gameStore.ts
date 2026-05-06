import { create } from 'zustand';
import { CardDefinition, THEMES } from '../constants/cards';
import { shuffle, getMessyRotation, MessyOptions } from '../utils/shuffle';
import { getDatabase } from '../utils/database';
import { uuid } from '../utils/uuid';
import { supabase } from '../utils/supabase';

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
  cards_left_after_incorrect: 1 | 2 | 3;
  infinite_goal: number;
}

interface GameState {
  themeId: string;
  customDatasetId: string | null;
  customCards: CardDefinition[];
  numberOfPairs: number;
  messy: MessyOptions;
  fadePercentage: number;
  cardsLeftAfterIncorrect: number;
  showLabels: boolean;
  profileId: string | null;
  gameMode: GameMode;
  infiniteConfig: InfiniteConfig;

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

  sessionId: string | null;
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
  setGameMode: (mode: GameMode) => void;
  setInfiniteConfig: (config: Partial<InfiniteConfig>) => void;
  setShuffleMode: (v: boolean) => void;
  completeShuffle: () => void;
  endShuffle: () => void;
  applyLockedConfig: (config: LockedAdminConfig, customCards?: CardDefinition[]) => void;
  startGame: () => void;
  selectDrawCard: () => void;
  attemptMatch: (targetCardId: string) => 'correct' | 'incorrect';
  advanceToNextCard: () => void;
  clearResult: () => void;
  resetGame: () => void;
  finalizeSession: () => void;
  replaceMatchedCard: (matchedCardId: string) => void;
}

async function recordEvent(
  sessionId: string | null,
  eventType: string,
  cardId: string | null,
  responseTimeMs: number | null,
  streakCount: number,
  cardLabel: string | null = null,
) {
  if (!sessionId) return;
  try {
    await supabase.rpc('record_session_event', {
      p_session_id: sessionId,
      p_event_type: eventType,
      p_card_id: cardId,
      p_response_time_ms: responseTimeMs,
      p_streak_count: streakCount,
      p_timestamp_ms: Date.now(),
      p_card_label: cardLabel,
    });
  } catch {
    // Non-fatal -- also save locally as backup
    try {
      const db = await getDatabase();
      await db.runAsync(
        `INSERT INTO session_events (id, session_id, event_type, card_id, response_time_ms, streak_count, timestamp_ms, synced)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
        [uuid(), sessionId, eventType, cardId, responseTimeMs, streakCount, Date.now()]
      );
    } catch { /* non-fatal */ }
  }
}

// Push running totals to game_sessions after every answer so the admin report
// reflects current progress without waiting for the session to be finalized.
// Debounced to avoid firing on every individual keypress during fast play.
let _syncTimer: ReturnType<typeof setTimeout> | null = null;
function syncProgress(
  sessionId: string | null,
  totalCorrect: number,
  totalIncorrect: number,
  correctFirstTry: number,
  longestStreak: number,
  effectiveDeckSize: number,
) {
  if (!sessionId) return;
  if (_syncTimer) clearTimeout(_syncTimer);
  _syncTimer = setTimeout(async () => {
    _syncTimer = null;
    try {
      await supabase.rpc('update_session_progress', {
        p_session_id:          sessionId,
        p_total_correct:       totalCorrect,
        p_total_incorrect:     totalIncorrect,
        p_correct_first_try:   correctFirstTry,
        p_longest_streak:      longestStreak,
        p_effective_deck_size: effectiveDeckSize,
      });
    } catch { /* non-fatal */ }
  }, 10000);
}

export const useGameStore = create<GameState>((set, get) => ({
  themeId: 'food',
  customDatasetId: null,
  customCards: [],
  numberOfPairs: 2,
  messy: { enabled: false, slightTilt: true, sideways: false },
  fadePercentage: 50,
  cardsLeftAfterIncorrect: 1,
  showLabels: true,
  shuffleMode: false,
  isShuffling: false,
  pendingShuffleOrder: [],
  profileId: null,
  gameMode: 'standard' as GameMode,
  infiniteConfig: { targetCorrect: 20, maxIncorrect: 5 },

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

  sessionId: null,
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
  setGameMode: (mode) => set({ gameMode: mode }),
  setInfiniteConfig: (config) =>
    set((state) => ({ infiniteConfig: { ...state.infiniteConfig, ...config } })),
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
    set({
      gameMode: config.game_mode ?? 'standard',
      numberOfPairs: config.num_pairs ?? 2,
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
      infiniteConfig: {
        targetCorrect: config.infinite_goal ?? 20,
        maxIncorrect: 5,
      },
    });
  },

  startGame: () => {
    const { themeId, customDatasetId, customCards, numberOfPairs, messy, fadePercentage, profileId, gameMode, shuffleMode } = get();

    let allAvailable: CardDefinition[];
    if (customDatasetId && customCards.length > 0) {
      allAvailable = customCards;
    } else {
      const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];
      allAvailable = theme.cards;
    }

    const maxPairs = gameMode === 'infinite' ? Math.min(numberOfPairs, allAvailable.length) : numberOfPairs;
    const capped = Math.min(maxPairs, allAvailable.length);
    const selected = shuffle(allAvailable).slice(0, capped);

    const exampleCards: ExampleCard[] = shuffle(
      selected.map((card) => ({
        definition: card,
        rotation: getMessyRotation(messy),
      }))
    );

    const drawPile: DrawCard[] = gameMode === 'infinite'
      ? [{ definition: exampleCards[Math.floor(Math.random() * exampleCards.length)].definition }]
      : shuffle(selected.map((card) => ({ definition: card })));

    const cardPool = gameMode === 'infinite'
      ? shuffle(allAvailable)
      : shuffle(allAvailable).filter((c) => !selected.find((s) => s.id === c.id));

    // Reset game state immediately — sessionId stays null until the DB row is confirmed.
    // recordEvent and finalizeSession both guard on sessionId, so nothing fires until
    // we have a real DB-backed ID. This eliminates the race where early events used a
    // local UUID that didn't exist in game_sessions and silently failed.
    set({
      exampleCards,
      drawPile,
      cardPool,
      poolIndex: 0,
      currentDrawIndex: 0,
      matchedIds: [],
      fadedCardIds: [],
      effectiveDeckSize: numberOfPairs,
      attempts: 0,
      correctFirstTry: 0,
      totalCorrect: 0,
      totalIncorrect: 0,
      currentStreak: 0,
      longestStreak: 0,
      selectedDrawCard: false,
      currentCardHadError: false,
      lastResult: null,
      gameStarted: true,
      gameComplete: false,
      sessionId: null,
      cardShownAt: Date.now(),
      correctRespSum: 0,
      correctRespCount: 0,
      incorrectRespSum: 0,
      incorrectRespCount: 0,
    });

    (async () => {
      if (!profileId) return;
      try {
        const { data, error } = await supabase.rpc('create_game_session', {
          p_profile_id:     profileId,
          p_dataset_id:     customDatasetId,
          p_game_mode:      gameMode,
          p_num_pairs:      capped,
          p_messy:          messy.enabled,
          p_messy_tilt:     messy.slightTilt,
          p_messy_sideways: messy.sideways,
          p_shuffle_mode:   shuffleMode,
          p_fade_percentage: fadePercentage,
        });
        if (!error && data) {
          set({ sessionId: (data as { id: string }).id });
        }
      } catch {
        // Non-fatal — session events won't be recorded but the game continues
      }
    })();
  },

  selectDrawCard: () => set({ selectedDrawCard: true }),

  attemptMatch: (targetCardId) => {
    const {
      drawPile, currentDrawIndex, matchedIds, fadedCardIds,
      attempts, correctFirstTry, exampleCards, fadePercentage, cardsLeftAfterIncorrect,
      currentStreak, longestStreak, sessionId, cardShownAt,
      totalCorrect, totalIncorrect, currentCardHadError,
      gameMode, infiniteConfig, effectiveDeckSize,
      correctRespSum, correctRespCount, incorrectRespSum, incorrectRespCount,
    } = get();
    const currentCard = drawPile[currentDrawIndex];
    const isCorrect = currentCard.definition.id === targetCardId;
    const responseTime = cardShownAt ? Date.now() - cardShownAt : null;
    // All events are recorded against the STIMULUS card (the draw-pile card being matched),
    // not the response card. This is standard ABA DTT: track which stimuli cause errors.
    const stimulusId    = currentCard.definition.id;
    const stimulusLabel = currentCard.definition.label;

    if (isCorrect) {
      // A trial is first-try correct only if NO wrong press happened on this card.
      const isFirstAttempt = !currentCardHadError;
      const newStreak = currentStreak + 1;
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

      if (gameMode === 'infinite' && newTotalCorrect >= infiniteConfig.targetCorrect) {
        get().finalizeSession();
        set({ gameComplete: true });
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
        incorrectRespSum: newIncorrectRespSum,
        incorrectRespCount: newIncorrectRespCount,
      });
      // Record against the STIMULUS (draw card), not the wrong card that was pressed.
      recordEvent(sessionId, 'incorrect', stimulusId, responseTime, 0, stimulusLabel);
      syncProgress(sessionId, totalCorrect, newTotalIncorrect, correctFirstTry, longestStreak, effectiveDeckSize);

      if (gameMode === 'infinite' && newTotalIncorrect >= infiniteConfig.maxIncorrect) {
        get().finalizeSession();
        set({ gameComplete: true, lastResult: 'incorrect' });
        return 'incorrect';
      }

      // Fade wrong choices but never the correct card.
      // cardsLeftAfterIncorrect = how many total choices should remain (including the correct card).
      // So wrong choices to keep = cardsLeftAfterIncorrect - 1.
      // Formula: fade all activeIds except (cardsLeftAfterIncorrect - 1) of them.
      const activeIds = exampleCards
        .map((c) => c.definition.id)
        .filter((id) => !matchedIds.includes(id) && !fadedCardIds.includes(id) && id !== currentCard.definition.id);

      const wrongCardsToKeep = Math.max(0, cardsLeftAfterIncorrect - 1);
      const numToFade = Math.max(0, activeIds.length - wrongCardsToKeep);
      const shuffled = shuffle(activeIds);
      const newFaded = shuffled.slice(0, numToFade);
      const updatedFaded = [...fadedCardIds, ...newFaded];

      for (const fadedId of newFaded) {
        recordEvent(sessionId, 'fade', fadedId, null, 0);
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
      const { matchedIds, exampleCards, drawPile, currentDrawIndex } = get();
      const lastMatchedId = matchedIds[matchedIds.length - 1];
      if (lastMatchedId) {
        get().replaceMatchedCard(lastMatchedId);
      }

      // Pick the next draw card fresh from the CURRENT grid state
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
          cardShownAt: Date.now(),
        });
      }
    } else {
      const { numberOfPairs, currentDrawIndex, drawPile } = get();
      const nextIndex = currentDrawIndex + 1;
      if (nextIndex >= drawPile.length) {
        get().finalizeSession();
        set({ gameComplete: true, lastResult: null, fadedCardIds: [], currentCardHadError: false, effectiveDeckSize: numberOfPairs });
      } else {
        set({ currentDrawIndex: nextIndex, lastResult: null, fadedCardIds: [], currentCardHadError: false, effectiveDeckSize: numberOfPairs, cardShownAt: Date.now() });
      }
    }

    // Trigger shuffle animation if enabled — game.tsx drives the actual reorder.
    // Skip if an animation is already in flight to avoid race conditions
    // (phantom second-redistribution glitch).
    if (get().shuffleMode && !get().gameComplete && !get().isShuffling) {
      const shuffled = shuffle([...get().exampleCards]);
      set({ isShuffling: true, pendingShuffleOrder: shuffled });
    }
  },

  replaceMatchedCard: (matchedCardId: string) => {
    const { exampleCards, cardPool, poolIndex, messy, matchedIds } = get();

    if (cardPool.length === 0) return;

    const currentGridIds = new Set(
      exampleCards
        .filter((c) => c.definition.id !== matchedCardId)
        .map((c) => c.definition.id)
    );

    // Find a pool card that isn't already on the grid
    let nextCard: CardDefinition | null = null;
    for (let i = 0; i < cardPool.length; i++) {
      const candidate = cardPool[(poolIndex + i) % cardPool.length];
      if (!currentGridIds.has(candidate.id)) {
        nextCard = candidate;
        break;
      }
    }

    // If every pool card is already on the grid, just use the next one (unavoidable with small themes)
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
      matchedIds: matchedIds.filter((id) => id !== matchedCardId),
    });
  },

  clearResult: () => set({ lastResult: null }),

  finalizeSession: () => {
    const {
      sessionId, totalCorrect, totalIncorrect, correctFirstTry, longestStreak, effectiveDeckSize,
      correctRespSum, correctRespCount, incorrectRespSum, incorrectRespCount,
    } = get();
    if (!sessionId) return;

    // Compute averages client-side to avoid the race condition where finalize_game_session
    // queries session_events before the last recordEvent RPCs have committed to the DB.
    const avgCorrectMs   = correctRespCount   > 0 ? Math.round(correctRespSum   / correctRespCount)   : null;
    const avgIncorrectMs = incorrectRespCount > 0 ? Math.round(incorrectRespSum / incorrectRespCount) : null;

    (async () => {
      try {
        await supabase.rpc('finalize_game_session', {
          p_session_id:          sessionId,
          p_total_correct:       totalCorrect,
          p_total_incorrect:     totalIncorrect,
          p_correct_first_try:   correctFirstTry,
          p_longest_streak:      longestStreak,
          p_effective_deck_size: effectiveDeckSize,
          p_avg_correct_ms:      avgCorrectMs,
          p_avg_incorrect_ms:    avgIncorrectMs,
        });
      } catch {
        // Non-fatal
      }
    })();
  },

  resetGame: () =>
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
      lastResult: null,
      isShuffling: false,
      pendingShuffleOrder: [],
      gameStarted: false,
      gameComplete: false,
      sessionId: null,
      cardShownAt: 0,
      correctRespSum: 0,
      correctRespCount: 0,
      incorrectRespSum: 0,
      incorrectRespCount: 0,
      customDatasetId: null,
      customCards: [],
    }),
}));
