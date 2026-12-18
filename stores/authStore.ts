import { create } from 'zustand';
import { Session, User } from '@supabase/supabase-js';
import {
  clearLocalAuthSession,
  isStaleRefreshTokenError,
  supabase,
} from '../utils/supabase';

interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
  initialized: boolean;
  /** Local-only marketing play — no Supabase session. */
  isGuest: boolean;

  initialize: () => Promise<void>;
  enterGuest: () => void;
  exitGuest: () => void;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

function signedOutState(
  extras: Partial<Pick<AuthState, 'loading' | 'initialized' | 'isGuest'>> = {},
) {
  return {
    user: null as User | null,
    session: null as Session | null,
    isGuest: false,
    ...extras,
  };
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  session: null,
  loading: true,
  initialized: false,
  isGuest: false,

  initialize: async () => {
    try {
      const {
        data: { session },
        error,
      } = await supabase.auth.getSession();

      if (error && isStaleRefreshTokenError(error)) {
        await clearLocalAuthSession();
        set(signedOutState({ loading: false, initialized: true }));
      } else {
        set({
          session,
          user: session?.user ?? null,
          isGuest: false,
          loading: false,
          initialized: true,
        });
      }

      supabase.auth.onAuthStateChange((_event, nextSession) => {
        set({
          session: nextSession,
          user: nextSession?.user ?? null,
          // Real auth always clears guest marketing mode.
          ...(nextSession ? { isGuest: false } : {}),
        });
      });
    } catch (err) {
      if (isStaleRefreshTokenError(err)) {
        await clearLocalAuthSession();
      }
      set(signedOutState({ loading: false, initialized: true }));
    }
  },

  enterGuest: () => set({ isGuest: true }),
  exitGuest: () => set({ isGuest: false }),

  signIn: async (email, password) => {
    set({ loading: true });
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    set({ loading: false, ...(error ? {} : { isGuest: false }) });
    return { error: error?.message ?? null };
  },

  signUp: async (email, password) => {
    set({ loading: true });
    const { error } = await supabase.auth.signUp({ email, password });
    set({ loading: false });
    return { error: error?.message ?? null };
  },

  signOut: async () => {
    await supabase.auth.signOut();
    set(signedOutState());
  },
}));
