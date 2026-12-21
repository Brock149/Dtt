/**
 * Live window positions for Pal stamp silhouettes (measured by StampRow).
 * Used so Present reveal flies to THAT Pal's stamp, not the row center
 * and not a full-screen left/right guess.
 */
import type { CharacterId } from '../assets/rewards/castMeta';
import { SQUAD } from '../assets/rewards/castMeta';

export type SlotRect = { x: number; y: number; width: number; height: number };

/** Keep in sync with StampRow layout constants. */
export const STAMP_SLOT_SIZE = 40;
export const STAMP_SLOT_GAP = 8;
export const STAMP_ROW_HEIGHT = 46;
export const STAMP_ROW_PAD_X = 10;

const slots: Partial<Record<CharacterId, SlotRect>> = {};
const listeners = new Set<() => void>();

export function setStampSlotRect(id: CharacterId, rect: SlotRect): void {
  slots[id] = rect;
  listeners.forEach((l) => l());
}

export function getStampSlotRect(id: CharacterId): SlotRect | null {
  return slots[id] ?? null;
}

/** Center of a slot in window coords, or null if not measured yet. */
export function getStampSlotCenter(id: CharacterId): { x: number; y: number } | null {
  const r = slots[id];
  if (!r) return null;
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

export function getStampSlotIndex(id: CharacterId): number {
  return SQUAD.indexOf(id);
}

/**
 * Centered stamp-row geometry when a live measure is missing.
 * Old fallback spread pals across the full screen width, so Zoom flew
 * toward the bottom-left instead of its silhouette.
 */
export function fallbackStampSlotCenter(
  id: CharacterId,
  screenWidth: number,
  screenHeight: number
): { x: number; y: number } {
  const idx = Math.max(0, SQUAD.indexOf(id));
  const rowWidth =
    SQUAD.length * STAMP_SLOT_SIZE + (SQUAD.length - 1) * STAMP_SLOT_GAP;
  const startX = (screenWidth - rowWidth) / 2;
  return {
    x: startX + idx * (STAMP_SLOT_SIZE + STAMP_SLOT_GAP) + STAMP_SLOT_SIZE / 2,
    y: screenHeight - STAMP_ROW_HEIGHT / 2,
  };
}

export function subscribeStampSlots(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
