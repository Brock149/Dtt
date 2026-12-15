/**
 * Pure interaction state for reward overlays vs gameplay gestures.
 * Keeps the full-screen exchange celebration from leaving drag broken.
 */

export type OverlayPhase =
  | 'none'
  | 'juice'
  | 'exchange_locked'
  | 'exchange_skippable';

export interface InteractionState {
  phase: OverlayPhase;
  /** Remount key for DraggableCard after overlay clears. */
  dragEpoch: number;
  /** Parent dragging flag must be cleared whenever overlay ends. */
  dragging: boolean;
}

export function initialInteractionState(): InteractionState {
  return { phase: 'none', dragEpoch: 0, dragging: false };
}

/** Start a celebration overlay. Exchange uses skippable phase after delay. */
export function beginOverlay(
  state: InteractionState,
  opts: { tokenExchange: boolean }
): InteractionState {
  return {
    ...state,
    phase: opts.tokenExchange ? 'exchange_locked' : 'juice',
    dragging: false,
  };
}

/** After EXCHANGE_SKIP_AFTER_MS — therapist may tap the skip control. */
export function markExchangeSkippable(state: InteractionState): InteractionState {
  if (state.phase !== 'exchange_locked') return state;
  return { ...state, phase: 'exchange_skippable' };
}

/**
 * End overlay (timeout, skip, or reduce-motion short path).
 * Bumps dragEpoch so the draw card remounts with a fresh PanResponder.
 */
export function endOverlay(state: InteractionState): InteractionState {
  if (state.phase === 'none') {
    return { ...state, dragging: false };
  }
  return {
    phase: 'none',
    dragEpoch: state.dragEpoch + 1,
    dragging: false,
  };
}

export function setDragging(
  state: InteractionState,
  dragging: boolean
): InteractionState {
  // Never allow dragging while an exchange overlay is up.
  if (state.phase === 'exchange_locked' || state.phase === 'exchange_skippable') {
    return { ...state, dragging: false };
  }
  return { ...state, dragging };
}

/** Gameplay pans must not start while exchange is covering the board. */
export function canStartDrag(state: InteractionState): boolean {
  return state.phase === 'none' || state.phase === 'juice';
}

/** Skip control is only the small button — never a full-screen Pressable. */
export function shouldUseFullscreenGestureBlocker(state: InteractionState): boolean {
  return false;
}

export function showSkipControl(state: InteractionState): boolean {
  return state.phase === 'exchange_skippable';
}
