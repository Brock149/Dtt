import { AccessibilityInfo } from 'react-native';
import { useEffect, useState } from 'react';

let cached = false;
let listenersAttached = false;
const subs = new Set<(v: boolean) => void>();

async function refresh(): Promise<boolean> {
  try {
    cached = await AccessibilityInfo.isReduceMotionEnabled();
  } catch {
    cached = false;
  }
  return cached;
}

function ensureListeners() {
  if (listenersAttached) return;
  listenersAttached = true;
  void refresh();
  const handler = (enabled: boolean) => {
    cached = enabled;
    subs.forEach((fn) => fn(enabled));
  };
  // RN API: addEventListener returns subscription with remove()
  const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', handler);
  // Keep subscription alive for app lifetime (module-level).
  void sub;
}

/** Current Reduce Motion flag (sync cache; call refreshReduceMotion on boot). */
export function getReduceMotion(): boolean {
  ensureListeners();
  return cached;
}

export async function refreshReduceMotion(): Promise<boolean> {
  ensureListeners();
  return refresh();
}

/** React hook that tracks OS Reduce Motion. */
export function useReduceMotion(): boolean {
  const [enabled, setEnabled] = useState(cached);
  useEffect(() => {
    ensureListeners();
    void refresh().then(setEnabled);
    const fn = (v: boolean) => setEnabled(v);
    subs.add(fn);
    return () => {
      subs.delete(fn);
    };
  }, []);
  return enabled;
}
