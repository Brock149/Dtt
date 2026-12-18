/**
 * Pal Squad cast — still PNGs (stamps/HUD) + discrete 512px frame bank (juice).
 * Sheets remain on disk for tooling; runtime uses fixed-source frames.
 * FX remain abstract Lottie (offline). Noto fire kept for EdgeFire only.
 */

export type {
  CharacterId,
  PoseId,
  SpriteActionId,
  FxId,
} from './castMeta';

export {
  LEAD_CHARACTER,
  CHEERLEADER_POOL,
  CHARACTER_POOL,
  SQUAD,
  POSE_CYCLE,
  SPRITE_ACTIONS,
  PARKED_SPRITE_ACTIONS,
  SPRITE_TILE,
  SPRITE_FRAME_COUNT,
  SPRITE_FPS,
  JUMP_JOY_DRAW_SCALE,
  JUMP_JOY_BODY_SCALE,
  JUMP_JOY_BODY_SCALE_MAX,
  jumpJoyBodyScale,
  WORD_POOL,
  pickSpriteAction,
  pickJumpDuo,
  hasBakedShadow,
} from './castMeta';

export { PAL_SPRITE_FRAMES, allSpriteFrameModules } from './spriteFrames';
export { PAL_SPRITE_SHEETS, allSpriteSheetModules } from './spriteSheets';

import type { CharacterId, PoseId, FxId } from './castMeta';

export const PAL_SQUAD_IMAGES: Record<
  CharacterId,
  Partial<Record<PoseId, ReturnType<typeof require>>>
> = {
  zoom: {
    cheer: require('./pal-squad/zoom-cheer.png'),
    jump: require('./pal-squad/zoom-jump.png'),
    dance: require('./pal-squad/zoom-dance.png'),
    wow: require('./pal-squad/zoom-wow.png'),
    celebration: require('./pal-squad/zoom-celebration.png'),
    good_try: require('./pal-squad/zoom-good-try.png'),
  },
  pop: {
    cheer: require('./pal-squad/pop-cheer.png'),
    jump: require('./pal-squad/pop-jump.png'),
    dance: require('./pal-squad/pop-dance.png'),
    wow: require('./pal-squad/pop-wow.png'),
  },
  gigi: {
    cheer: require('./pal-squad/gigi-cheer.png'),
    jump: require('./pal-squad/gigi-jump.png'),
    dance: require('./pal-squad/gigi-dance.png'),
    wow: require('./pal-squad/gigi-wow.png'),
  },
  boba: {
    cheer: require('./pal-squad/boba-cheer.png'),
    jump: require('./pal-squad/boba-jump.png'),
    dance: require('./pal-squad/boba-dance.png'),
    wow: require('./pal-squad/boba-wow.png'),
  },
  wiggle: {
    cheer: require('./pal-squad/wiggle-cheer.png'),
    jump: require('./pal-squad/wiggle-jump.png'),
    dance: require('./pal-squad/wiggle-dance.png'),
    wow: require('./pal-squad/wiggle-wow.png'),
  },
};

export const ZOOM_FACE = require('./pal-squad/zoom-face.png');

/** Kept for EdgeFire continuous flame band only. */
export const FIRE_LOTTIE = require('./lottie/noto/fire.json');

export const FX_LOTTIE: Record<FxId, ReturnType<typeof require>> = {
  confetti_cannon: require('./lottie/fx/confetti-cannon.json'),
  starburst: require('./lottie/match-sparkle.json'),
  finale_confetti: require('./lottie/finale-confetti.json'),
};

/** @deprecated — EdgeFire / fireworks still need collision/popper FX */
export const CHARACTER_LOTTIE = {
  fire: FIRE_LOTTIE,
  collision: require('./lottie/noto/collision.json'),
  party_popper: require('./lottie/noto/party-popper.json'),
} as const;
