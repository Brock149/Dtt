/**
 * Live window positions for Pal stamp silhouettes (measured by StampRow).
 * Used so Present reveal flies to THAT Pal's slot, not the row center.
 */
import type { CharacterId } from '../assets/rewards/castMeta';
import { SQUAD } from '../assets/rewards/castMeta';

export type SlotRect = { x: number; y: number; width: number; height: number };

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

export function subscribeStampSlots(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
