/**
 * Party Arcade cast — bundled Lottie requires (offline).
 * Noto Animated Emoji: Google, CC BY 4.0
 * FX: abstract-only LottieFiles Simple License (see ASSETS.md)
 * No scene / person / desk background Lotties.
 */

export type CharacterId =
  | 'party_face'
  | 'star_struck'
  | 'party_popper'
  | 'fire'
  | 'rocket'
  | 'star'
  | 'sunglasses'
  | 'unicorn'
  | 'trophy'
  | 'heart_eyes'
  | 'collision'
  | 'confetti_ball';

export type FxId =
  | 'confetti_cannon'
  | 'starburst'
  | 'finale_confetti';

export const CHARACTER_LOTTIE: Record<CharacterId, ReturnType<typeof require>> = {
  party_face: require('./lottie/noto/party-face.json'),
  star_struck: require('./lottie/noto/star-struck.json'),
  party_popper: require('./lottie/noto/party-popper.json'),
  fire: require('./lottie/noto/fire.json'),
  rocket: require('./lottie/noto/rocket.json'),
  star: require('./lottie/noto/star.json'),
  sunglasses: require('./lottie/noto/sunglasses.json'),
  unicorn: require('./lottie/noto/unicorn.json'),
  trophy: require('./lottie/noto/trophy.json'),
  heart_eyes: require('./lottie/noto/heart-eyes.json'),
  collision: require('./lottie/noto/collision.json'),
  confetti_ball: require('./lottie/noto/confetti-ball.json'),
};

/** Abstract FX only — never ship scene/person Lotties here. */
export const FX_LOTTIE: Record<FxId, ReturnType<typeof require>> = {
  confetti_cannon: require('./lottie/fx/confetti-cannon.json'),
  starburst: require('./lottie/match-sparkle.json'),
  finale_confetti: require('./lottie/finale-confetti.json'),
};

/** Cast rotation pool (no therapy jargon). */
export const CHARACTER_POOL: readonly CharacterId[] = [
  'party_face',
  'star_struck',
  'party_popper',
  'fire',
  'rocket',
  'star',
  'sunglasses',
  'unicorn',
  'trophy',
  'heart_eyes',
  'collision',
  'confetti_ball',
] as const;

export const WORD_POOL = [
  'AWESOME!',
  'WOW!',
  'YES!',
  'SUPER!',
  'NICE ONE!',
  'BOOM!',
  'LET’S GO!',
] as const;
