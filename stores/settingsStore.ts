import { create } from 'zustand';
import { supabase } from '../utils/supabase';

export interface ProfileSetting {
  key: string;
  value: unknown;
  locked_by_clinic: boolean;
}

interface SettingsState {
  settings: Record<string, ProfileSetting>;
  loading: boolean;

  loadSettings: (profileId: string) => Promise<void>;
  getSetting: <T>(key: string, fallback: T) => T;
  isLocked: (key: string) => boolean;
  updateSetting: (profileId: string, key: string, value: unknown) => Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: {},
  loading: false,

  loadSettings: async (profileId: string) => {
    set({ loading: true });
    try {
      const { data, error } = await supabase.rpc('get_profile_settings', {
        p_profile_id: profileId,
      });

      if (!error && Array.isArray(data)) {
        const settingsMap: Record<string, ProfileSetting> = {};
        for (const row of data as ProfileSetting[]) {
          settingsMap[row.key] = {
            key: row.key,
            value: row.value,
            locked_by_clinic: row.locked_by_clinic,
          };
        }
        set({ settings: settingsMap });
      }
    } catch {
      // non-fatal
    } finally {
      set({ loading: false });
    }
  },

  getSetting: <T,>(key: string, fallback: T): T => {
    const s = get().settings[key];
    return s ? (s.value as T) : fallback;
  },

  isLocked: (key: string): boolean => {
    return get().settings[key]?.locked_by_clinic ?? false;
  },

  updateSetting: async (profileId: string, key: string, value: unknown) => {
    const current = get().settings[key];
    if (current?.locked_by_clinic) return;

    set((state) => ({
      settings: {
        ...state.settings,
        [key]: { key, value, locked_by_clinic: false },
      },
    }));

    try {
      await supabase.rpc('upsert_profile_setting', {
        p_profile_id: profileId,
        p_key: key,
        p_value: value,
      });
    } catch {
      // non-fatal
    }
  },
}));
