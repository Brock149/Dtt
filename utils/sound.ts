import { Audio } from 'expo-av';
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

let rewardSound: Audio.Sound | null = null;
let currentSoundId: SoundId = 'correct';
/** Last applied rate — avoid awaiting setRateAsync on every correct (Android jank). */
let appliedRate = 1;
/** True while unload/replace is in flight — ignore play attempts. */
let soundBusy = false;
/** Bumped on every unload so in-flight play ops can bail. */
let soundEpoch = 0;

export async function loadSounds(soundId: SoundId = 'correct') {
  try {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
    });

    if (rewardSound && currentSoundId === soundId) return;
    soundBusy = true;
    const epoch = ++soundEpoch;
    if (rewardSound) {
      try {
        await rewardSound.stopAsync();
      } catch {
        /* already stopped */
      }
      try {
        await rewardSound.unloadAsync();
      } catch {
        /* already unloaded */
      }
      rewardSound = null;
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
      try {
        await sound.unloadAsync();
      } catch {
        /* ignore */
      }
      soundBusy = false;
      return;
    }
    rewardSound = sound;
    currentSoundId = soundId;
    appliedRate = 1;
    soundBusy = false;
  } catch {
    soundBusy = false;
  }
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
    // Fire volume without awaiting — catch unload races (promise + sync).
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

export async function unloadSounds() {
  soundBusy = true;
  soundEpoch += 1;
  const sound = rewardSound;
  rewardSound = null;
  appliedRate = 1;
  try {
    if (sound) {
      try {
        await sound.stopAsync();
      } catch {
        /* ignore */
      }
      await sound.unloadAsync();
    }
  } catch {
    // Ignore unload errors
  } finally {
    soundBusy = false;
  }
}
