/**
 * Light persistence for home session-length picker (20 / 100 / Endless).
 */
import * as SecureStore from 'expo-secure-store';
import type { SessionLengthGoal } from '../stores/gameStore';

const KEY = 'dtt-session-length-goal';

export async function loadSessionLengthGoal(): Promise<SessionLengthGoal> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (raw === '100') return 100;
    if (raw === 'endless') return 'endless';
    return 20;
  } catch {
    return 20;
  }
}

export async function saveSessionLengthGoal(goal: SessionLengthGoal): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY, String(goal));
  } catch {
    /* ignore */
  }
}
