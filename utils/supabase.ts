import { createClient, SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { LogBox } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

/** Matches GoTrue "Invalid Refresh Token: Refresh Token Not Found" (and code). */
const STALE_REFRESH_PATTERN =
  /Invalid Refresh Token|Refresh Token Not Found|refresh_token_not_found/i;

export function isStaleRefreshTokenError(error: unknown): boolean {
  if (error == null) return false;
  if (typeof error === 'string') return STALE_REFRESH_PATTERN.test(error);
  if (typeof error !== 'object') return false;
  const maybe = error as { message?: unknown; code?: unknown };
  const message = typeof maybe.message === 'string' ? maybe.message : '';
  const code = typeof maybe.code === 'string' ? maybe.code : '';
  return STALE_REFRESH_PATTERN.test(message) || STALE_REFRESH_PATTERN.test(code);
}

function isStaleRefreshConsoleArg(arg: unknown): boolean {
  if (isStaleRefreshTokenError(arg)) return true;
  return typeof arg === 'string' && STALE_REFRESH_PATTERN.test(arg);
}

// auth-js console.error()s stale refresh during _recoverAndRefresh → red LogBox.
// Guest / signed-out login must still load; real auth failures stay visible.
LogBox.ignoreLogs([
  'Invalid Refresh Token',
  'Refresh Token Not Found',
  /AuthApiError:.*Refresh Token/i,
]);

const originalConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  if (args.some(isStaleRefreshConsoleArg)) {
    return;
  }
  originalConsoleError(...args);
};

const ExpoSecureStoreAdapter = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

function authStorageKeyForUrl(url: string): string {
  try {
    return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
  } catch {
    return 'sb-placeholder-auth-token';
  }
}

const authStorageKey = authStorageKeyForUrl(
  supabaseUrl || 'https://placeholder.supabase.co',
);

function buildClient(): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn(
      'Supabase credentials missing — EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY must be set.',
    );
  }

  return createClient(supabaseUrl || 'https://placeholder.supabase.co', supabaseAnonKey || 'placeholder', {
    auth: {
      storage: ExpoSecureStoreAdapter,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      storageKey: authStorageKey,
    },
  });
}

export const supabase = buildClient();

/**
 * Drop a broken local session (stale refresh token) without needing the server.
 * Treat as signed-out so guest play / login can proceed.
 */
export async function clearLocalAuthSession(): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // signOut can fail when getSession itself errors on a stale token — wipe storage.
  }

  await Promise.allSettled([
    ExpoSecureStoreAdapter.removeItem(authStorageKey),
    ExpoSecureStoreAdapter.removeItem(`${authStorageKey}-user`),
    ExpoSecureStoreAdapter.removeItem(`${authStorageKey}-code-verifier`),
  ]);
}
