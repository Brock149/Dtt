import { Audio } from 'expo-av';
import { InteractionManager, Platform } from 'react-native';
import { INDEPENDENT_VOLUME, PROMPTED_VOLUME } from './soundMath';

export { INDEPENDENT_VOLUME, PROMPTED_VOLUME, semitoneRate } from './soundMath';

export const SOUND_OPTIONS = [
  { id: 'correct', label: 'Ding', emoji: '🔔' },
  { id: 'chime', label: 'Chime', emoji: '🎵' },
  { id: 'bell', label: 'Bell', emoji: '🔔' },
  { id: 'sparkle', label: 'Sparkle', emoji: '✨' },
  { id: 'pop', label: 'Pop', emoji: '💥' },
] as const;

export type SoundId = (typeof SOUND_OPTIONS)[number]['id'];

const SOUND_FILES: Record<SoundId, ReturnType<typeof require>> = {
  correct: require('../assets/sounds/correct.wav'),
  chime: require('../assets/sounds/chime.wav'),
  bell: require('../assets/sounds/bell.wav'),
  sparkle: require('../assets/sounds/sparkle.wav'),
  pop: require('../assets/sounds/pop.wav'),
};

const PRESENT_YAY_FILE = require('../assets/sounds/present-yay.wav');
const PRESENT_SHAKE_FILE = require('../assets/sounds/present-shake.wav');
const PRESENT_POP_FILE = require('../assets/sounds/present-pop.wav');
const FINALE_PARTY_FILE = require('../assets/sounds/finale-party.wav');

let rewardSound: Audio.Sound | null = null;
let presentYay: Audio.Sound | null = null;
let presentShake: Audio.Sound | null = null;
let presentPop: Audio.Sound | null = null;
let finaleParty: Audio.Sound | null = null;
let currentSoundId: SoundId = 'correct';
/** Last applied rate — avoid awaiting setRateAsync on every correct (Android jank). */
let appliedRate = 1;
/** True while unload/replace is in flight — ignore play attempts. */
let soundBusy = false;
/** Bumped on every unload so in-flight play ops can bail. */
let soundEpoch = 0;
/** Serialize release so we never double-unload the same instance. */
let releaseChain: Promise<void> = Promise.resolve();

/**
 * Release an Expo AV Sound without throwing across HostDestroy / wrong-thread.
 * ExoPlayer must be touched on the main thread; during Metro reload, JS cleanup
 * can race HostDestroy on mqt_native_modules — swallow those errors.
 */
function releaseSoundSafe(sound: Audio.Sound | null): Promise<void> {
  if (!sound) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const finish = () => resolve();
    const run = async () => {
      try {
        sound.setOnPlaybackStatusUpdate(null);
      } catch {
        /* ignore */
      }
      try {
        const status = await sound.getStatusAsync();
        if (!status.isLoaded) {
          finish();
          return;
        }
      } catch {
        finish();
        return;
      }
      try {
        await sound.stopAsync();
      } catch {
        /* already stopped / wrong thread */
      }
      try {
        await sound.unloadAsync();
      } catch {
        /* HostDestroy / IllegalStateException wrong-thread */
      }
      finish();
    };

    // Defer past the current native HostDestroy tick when possible.
    const schedule =
      Platform.OS === 'android'
        ? (fn: () => void) => {
            InteractionManager.runAfterInteractions(() => {
              setTimeout(fn, 0);
            });
          }
        : (fn: () => void) => setTimeout(fn, 0);

    schedule(() => {
      void run().catch(() => finish());
    });
  });
}

export async function loadSounds(soundId: SoundId = 'correct') {
  try {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
    });

    if (rewardSound && currentSoundId === soundId) {
      void loadRewardExtras();
      return;
    }
    soundBusy = true;
    const epoch = ++soundEpoch;
    const prev = rewardSound;
    rewardSound = null;
    if (prev) {
      releaseChain = releaseChain
        .then(() => releaseSoundSafe(prev))
        .catch(() => undefined);
      await releaseChain;
    }
    if (epoch !== soundEpoch) {
      soundBusy = false;
      return;
    }

    const { sound } = await Audio.Sound.createAsync(
      SOUND_FILES[soundId],
      { shouldPlay: false, volume: INDEPENDENT_VOLUME, rate: 1.0, shouldCorrectPitch: false }
    );
    if (epoch !== soundEpoch) {
      releaseChain = releaseChain
        .then(() => releaseSoundSafe(sound))
        .catch(() => undefined);
      soundBusy = false;
      return;
    }
    rewardSound = sound;
    currentSoundId = soundId;
    appliedRate = 1;
    soundBusy = false;
    void loadRewardExtras();
  } catch {
    soundBusy = false;
  }
}

async function loadClip(
  current: Audio.Sound | null,
  file: ReturnType<typeof require>,
  volume: number
): Promise<Audio.Sound | null> {
  if (current) return current;
  try {
    const { sound } = await Audio.Sound.createAsync(file, {
      shouldPlay: false,
      volume,
    });
    return sound;
  } catch {
    return null;
  }
}

async function loadRewardExtras() {
  presentYay = await loadClip(presentYay, PRESENT_YAY_FILE, 0.95);
  presentShake = await loadClip(presentShake, PRESENT_SHAKE_FILE, 0.9);
  presentPop = await loadClip(presentPop, PRESENT_POP_FILE, 1);
  finaleParty = await loadClip(finaleParty, FINALE_PARTY_FILE, 0.9);
}

async function playClip(
  get: () => Audio.Sound | null,
  set: (sound: Audio.Sound | null) => void,
  file: ReturnType<typeof require>,
  volume: number
) {
  try {
    let sound = get();
    if (!sound) {
      sound = await loadClip(null, file, volume);
      set(sound);
    }
    if (!sound) return;
    await sound.setVolumeAsync(volume);
    await sound.replayAsync();
  } catch {
    // Ignore playback / unload races
  }
}

/** Kid-group cheer when the Party Present prize appears. */
export async function playPresentYay() {
  await playClip(() => presentYay, (sound) => { presentYay = sound; }, PRESENT_YAY_FILE, 0.95);
}

/** Rattle while the closed present shakes. */
export async function playPresentShake() {
  await playClip(() => presentShake, (sound) => { presentShake = sound; }, PRESENT_SHAKE_FILE, 0.9);
}

/** Lid pop / burst when the present opens. */
export async function playPresentPop() {
  await playClip(() => presentPop, (sound) => { presentPop = sound; }, PRESENT_POP_FILE, 1);
}

/** Dance-party sting for the all-5 stamp finale. */
export async function playFinaleParty() {
  await playClip(() => finaleParty, (sound) => { finaleParty = sound; }, FINALE_PARTY_FILE, 0.9);
}

export interface PlaySoundOpts {
  volume?: number;
  /** Unused for streak climb (disabled); kept for API compat. Always plays at default pitch. */
  pitchSemitones?: number;
}

/**
 * Play reward SFX ASAP. Guards against unload races (navigate mid-celebration).
 */
export async function playRewardSound(opts: PlaySoundOpts = {}) {
  const epoch = soundEpoch;
  const sound = rewardSound;
  if (!sound || soundBusy) return;
  try {
    const status = await sound.getStatusAsync();
    if (epoch !== soundEpoch || rewardSound !== sound) return;
    if (!status.isLoaded) return;

    const volume = opts.volume ?? INDEPENDENT_VOLUME;
    const rate = 1;
    void sound.setVolumeAsync(volume).catch(() => undefined);
    if (appliedRate !== rate) {
      appliedRate = rate;
      void sound.setRateAsync(rate, false).catch(() => undefined);
    }
    if (epoch !== soundEpoch || rewardSound !== sound) return;
    const again = await sound.getStatusAsync();
    if (epoch !== soundEpoch || rewardSound !== sound || !again.isLoaded) return;
    await sound.replayAsync();
  } catch {
    // Ignore playback / unload races
  }
}

/**
 * Safe unload for unmount / Metro reload. Never rejects — HostDestroy can hit
 * ExoPlayer on the wrong thread; we null the ref first and release best-effort.
 */
export async function unloadSounds() {
  soundBusy = true;
  soundEpoch += 1;
  const sound = rewardSound;
  const yay = presentYay;
  const shake = presentShake;
  const pop = presentPop;
  const party = finaleParty;
  rewardSound = null;
  presentYay = null;
  presentShake = null;
  presentPop = null;
  finaleParty = null;
  appliedRate = 1;
  releaseChain = releaseChain
    .then(() => releaseSoundSafe(sound))
    .then(() => releaseSoundSafe(yay))
    .then(() => releaseSoundSafe(shake))
    .then(() => releaseSoundSafe(pop))
    .then(() => releaseSoundSafe(party))
    .catch(() => undefined)
    .finally(() => {
      soundBusy = false;
    });
  try {
    await releaseChain;
  } catch {
    soundBusy = false;
  }
}
