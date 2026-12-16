/**
 * Pal Squad cast — still PNGs (stamps/HUD) + looping WebP sprite sheets (juice).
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
  SPRITE_TILE,
  SPRITE_FRAME_COUNT,
  SPRITE_FPS,
  WORD_POOL,
  pickSpriteAction,
} from './castMeta';

import type { CharacterId, PoseId, SpriteActionId, FxId } from './castMeta';
import { SPRITE_ACTIONS, SQUAD } from './castMeta';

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

/** 20-frame horizontal sheets (512px tiles, high-quality WebP). Slice via translateX. */
export const PAL_SPRITE_SHEETS: Record<
  CharacterId,
  Record<SpriteActionId, ReturnType<typeof require>>
> = {
  zoom: {
    'cheer-jump': require('./pal-squad-sprites/zoom/zoom-cheer-jump-sheet.webp'),
    dance: require('./pal-squad-sprites/zoom/zoom-dance-sheet.webp'),
    clap: require('./pal-squad-sprites/zoom/zoom-clap-sheet.webp'),
    'spin-wave': require('./pal-squad-sprites/zoom/zoom-spin-wave-sheet.webp'),
    'bounce-wiggle': require('./pal-squad-sprites/zoom/zoom-bounce-wiggle-sheet.webp'),
  },
  pop: {
    'cheer-jump': require('./pal-squad-sprites/pop/pop-cheer-jump-sheet.webp'),
    dance: require('./pal-squad-sprites/pop/pop-dance-sheet.webp'),
    clap: require('./pal-squad-sprites/pop/pop-clap-sheet.webp'),
    'spin-wave': require('./pal-squad-sprites/pop/pop-spin-wave-sheet.webp'),
    'bounce-wiggle': require('./pal-squad-sprites/pop/pop-bounce-wiggle-sheet.webp'),
  },
  gigi: {
    'cheer-jump': require('./pal-squad-sprites/gigi/gigi-cheer-jump-sheet.webp'),
    dance: require('./pal-squad-sprites/gigi/gigi-dance-sheet.webp'),
    clap: require('./pal-squad-sprites/gigi/gigi-clap-sheet.webp'),
    'spin-wave': require('./pal-squad-sprites/gigi/gigi-spin-wave-sheet.webp'),
    'bounce-wiggle': require('./pal-squad-sprites/gigi/gigi-bounce-wiggle-sheet.webp'),
  },
  boba: {
    'cheer-jump': require('./pal-squad-sprites/boba/boba-cheer-jump-sheet.webp'),
    dance: require('./pal-squad-sprites/boba/boba-dance-sheet.webp'),
    clap: require('./pal-squad-sprites/boba/boba-clap-sheet.webp'),
    'spin-wave': require('./pal-squad-sprites/boba/boba-spin-wave-sheet.webp'),
    'bounce-wiggle': require('./pal-squad-sprites/boba/boba-bounce-wiggle-sheet.webp'),
  },
  wiggle: {
    'cheer-jump': require('./pal-squad-sprites/wiggle/wiggle-cheer-jump-sheet.webp'),
    dance: require('./pal-squad-sprites/wiggle/wiggle-dance-sheet.webp'),
    clap: require('./pal-squad-sprites/wiggle/wiggle-clap-sheet.webp'),
    'spin-wave': require('./pal-squad-sprites/wiggle/wiggle-spin-wave-sheet.webp'),
    'bounce-wiggle': require('./pal-squad-sprites/wiggle/wiggle-bounce-wiggle-sheet.webp'),
  },
};

/** Flat list of sheet modules for prefetch. */
export function allSpriteSheetModules(): number[] {
  const out: number[] = [];
  for (const id of SQUAD) {
    for (const action of SPRITE_ACTIONS) {
      const mod = PAL_SPRITE_SHEETS[id][action];
      if (typeof mod === 'number') out.push(mod);
    }
  }
  return out;
}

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
