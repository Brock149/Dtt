import type { LockedAdminConfig } from '../stores/gameStore';

/**
 * Brock guest / marketing play — no account, no Admin preset.
 * Built-in food theme when dataset_id is null.
 *
 * - 8-card array, infinite board refresh
 * - messy + shuffle on
 * - 1st miss leaves 2 choices; next miss steps down to 1
 * - Party gift every 5 first-try corrects
 * - no incorrect-fail limit (max_incorrect: 0)
 * - no correct-count win (infinite_goal: 0)
 * - session ends when the 5 Pal stamp patches fill
 */
export const GUEST_LOCKED_CONFIG: LockedAdminConfig = {
  game_mode: 'infinite',
  num_pairs: 8,
  messy: true,
  messy_tilt: true,
  messy_rotation: true,
  messy_flip: true,
  shuffle: true,
  dataset_id: null,
  cards_left_after_incorrect: 2,
  step_down_on_repeat_miss: true,
  infinite_goal: 0,
  max_incorrect: 0,
  corrects_to_gift: 5,
  end_on_stamp_row: true,
};

export const GUEST_PRESET_NAME = 'Try DTT Match';

/** Same marketing-pack default applied to a new signed-in player so they can track data. */
export const MARKETING_PACK_DEFAULT_CONFIG = GUEST_LOCKED_CONFIG;
export const MARKETING_PACK_PRESET_NAME = GUEST_PRESET_NAME;
