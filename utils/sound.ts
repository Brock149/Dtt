import { Audio } from 'expo-av';
import {
  INDEPENDENT_VOLUME,
  PROMPTED_VOLUME,
  semitoneRate,
} from './soundMath';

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
  } catch {
    // Degrade gracefully
  }
}

export interface PlaySoundOpts {
  volume?: number;
  /** +semitones relative to base (cap 0–5). Raises playback rate so pitch climbs. */
  pitchSemitones?: number;
}

export async function playRewardSound(opts: PlaySoundOpts = {}) {
  try {
    if (!rewardSound) return;
    const volume = opts.volume ?? INDEPENDENT_VOLUME;
    const rate = semitoneRate(opts.pitchSemitones ?? 0);
    await rewardSound.setVolumeAsync(volume);
    // shouldCorrectPitch false → rate change also shifts pitch (streak climb).
    await rewardSound.setRateAsync(rate, false);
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
  } catch {
    // Ignore unload errors
  }
}
