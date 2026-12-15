/**
 * Light persistence for Pal stamps via SecureStore (already native).
 */
import * as SecureStore from 'expo-secure-store';
import type { CharacterId } from '../assets/rewards/castMeta';
import { ALL_PAL_STAMPS, stampStorageKey } from './palStamps';

export async function loadPalStamps(
  profileId: string | null | undefined
): Promise<CharacterId[]> {
  try {
    const raw = await SecureStore.getItemAsync(stampStorageKey(profileId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (id): id is CharacterId =>
        typeof id === 'string' && (ALL_PAL_STAMPS as readonly string[]).includes(id)
    );
  } catch {
    return [];
  }
}

export async function savePalStamps(
  profileId: string | null | undefined,
  unlocked: readonly CharacterId[]
): Promise<void> {
  try {
    await SecureStore.setItemAsync(
      stampStorageKey(profileId),
      JSON.stringify([...unlocked])
    );
  } catch {
    /* ignore persistence failures — session album still works */
  }
}
