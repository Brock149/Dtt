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

export async function loadSounds(soundId: SoundId = 'correct') {
  try {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
    });

    if (rewardSound && currentSoundId === soundId) return;
    if (rewardSound) await rewardSound.unloadAsync();

    const { sound } = await Audio.Sound.createAsync(
      SOUND_FILES[soundId],
      { shouldPlay: false, volume: INDEPENDENT_VOLUME, rate: 1.0, shouldCorrectPitch: false }
    );
    rewardSound = sound;
    currentSoundId = soundId;
    appliedRate = 1;
  } catch {
    // Degrade gracefully
  }
}

export interface PlaySoundOpts {
  volume?: number;
  /** Unused for streak climb (disabled); kept for API compat. Always plays at default pitch. */
  pitchSemitones?: number;
}

/**
 * Play reward SFX ASAP — do not await volume/rate before starting playback.
 * Pitch climb is disabled; rate stays at 1.
 */
export async function playRewardSound(opts: PlaySoundOpts = {}) {
  try {
    if (!rewardSound) return;
    const volume = opts.volume ?? INDEPENDENT_VOLUME;
    // Pitch climb off — never shift rate for streak.
    const rate = 1;
    // Fire volume (and rate only if drifted) without blocking replay.
    void rewardSound.setVolumeAsync(volume);
    if (appliedRate !== rate) {
      appliedRate = rate;
      void rewardSound.setRateAsync(rate, false);
    }
    await rewardSound.replayAsync();
  } catch {
    // Ignore playback errors
  }
}

export async function unloadSounds() {
  try {
    if (rewardSound) {
      await rewardSound.unloadAsync();
    }
    rewardSound = null;
    appliedRate = 1;
  } catch {
    // Ignore unload errors
  }
}
