import { create } from 'zustand';
import { supabase } from '../utils/supabase';
import { getDatabase } from '../utils/database';

export interface Profile {
  id: string;
  user_id: string;
  clinic_id: string | null;
  name: string;
  role: 'patient' | 'therapist' | 'parent';
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

interface ProfileState {
  profiles: Profile[];
  activeProfile: Profile | null;
  loading: boolean;

  loadProfiles: () => Promise<void>;
  ensureProfile: (email?: string) => Promise<void>;
  setActiveProfile: (profile: Profile) => void;
  createProfile: (name: string, role: Profile['role']) => Promise<Profile | null>;
  deleteProfile: (profileId: string) => Promise<void>;
}

async function ensureMarketingDefault(profileId: string) {
  try {
    await supabase.rpc('ensure_default_preset', { p_profile_id: profileId });
  } catch {
    // Older database without migration 028 — home still tries get_presets.
  }
}

function cacheProfile(db: Awaited<ReturnType<typeof getDatabase>>, p: Profile) {
  return db.runAsync(
    `INSERT OR REPLACE INTO profiles (id, user_id, clinic_id, name, role, avatar_url, created_at, updated_at, synced)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [p.id, p.user_id, p.clinic_id, p.name, p.role, p.avatar_url, p.created_at, p.updated_at]
  );
}

export const useProfileStore = create<ProfileState>((set, get) => ({
  profiles: [],
  activeProfile: null,
  loading: false,

  loadProfiles: async () => {
    set({ loading: true });
    try {
      const { data, error } = await supabase.rpc('get_my_profiles');
      if (!error && Array.isArray(data) && data.length > 0) {
        let profiles = data as Profile[];
        // Until SQL 027 is pasted, still pull clinic/shared kids the same way Admin does.
        const therapist = profiles.find((p) => p.role === 'therapist');
        if (therapist) {
          try {
            const { data: clinicKids } = await supabase.rpc(
              'get_clinic_and_handler_patients',
              { p_handler_id: therapist.id }
            );
            if (Array.isArray(clinicKids)) {
              const seen = new Set(profiles.map((p) => p.id));
              for (const kid of clinicKids as Profile[]) {
                if (kid?.id && !seen.has(kid.id)) {
                  profiles = [...profiles, kid];
                  seen.add(kid.id);
                }
              }
            }
          } catch {
            // Admin RPC may be missing on an old database; own kids still list.
          }
        }
        for (const p of profiles) {
          if (p.role === 'patient') await ensureMarketingDefault(p.id);
        }
        try {
          const db = await getDatabase();
          for (const p of profiles) await cacheProfile(db, p);
        } catch (dbError) {
          console.warn('Local DB cache failed:', dbError);
        }
        set({ profiles });
        const current = get().activeProfile;
        const stillThere = current && profiles.some((p) => p.id === current.id);
        if (!stillThere) {
          const firstPatient = profiles.find((p) => p.role === 'patient') ?? profiles[0];
          set({ activeProfile: firstPatient });
        }
      }
    } catch {
      // Fall back to local
      try {
        const db = await getDatabase();
        const local = await db.getAllAsync<Profile>('SELECT * FROM profiles ORDER BY created_at');
        if (local.length > 0) {
          set({ profiles: local });
          if (!get().activeProfile) set({ activeProfile: local[0] });
        }
      } catch (dbError) {
        console.warn('Local DB fallback failed:', dbError);
      }
    } finally {
      set({ loading: false });
    }
  },

  ensureProfile: async (email?: string) => {
    try {
      const name = email?.split('@')[0] ?? 'Player';
      const { data, error } = await supabase.rpc('ensure_profile', { p_name: name, p_role: 'patient' });
      if (!error && data) {
        const profile = data as Profile;
        if (profile.role === 'patient') {
          await ensureMarketingDefault(profile.id);
        }
        try {
          const db = await getDatabase();
          await cacheProfile(db, profile);
        } catch (dbError) {
          console.warn('Local DB cache failed:', dbError);
        }
        const existing = get().profiles;
        if (!existing.find((p) => p.id === profile.id)) {
          set({ profiles: [...existing, profile] });
        }
        if (!get().activeProfile) set({ activeProfile: profile });
      }
    } catch {
      // non-fatal
    }
    await get().loadProfiles();
  },

  setActiveProfile: (profile) => set({ activeProfile: profile }),

  createProfile: async (name, role) => {
    try {
      const { data, error } = await supabase.rpc('create_profile', { p_name: name, p_role: role });
      if (!error && data) {
        const profile = data as Profile;
        try {
          const db = await getDatabase();
          await cacheProfile(db, profile);
        } catch (dbError) {
          console.warn('Local DB cache failed:', dbError);
        }
        set((state) => ({ profiles: [...state.profiles, profile] }));
        return profile;
      }
    } catch {
      // non-fatal
    }
    return null;
  },

  deleteProfile: async (profileId) => {
    try {
      await supabase.rpc('delete_profile', { p_id: profileId });
    } catch { /* non-fatal */ }
    try {
      const db = await getDatabase();
      await db.runAsync('DELETE FROM profiles WHERE id = ?', [profileId]);
    } catch (dbError) {
      console.warn('Local DB delete failed:', dbError);
    }
    set((state) => {
      const profiles = state.profiles.filter((p) => p.id !== profileId);
      const activeProfile =
        state.activeProfile?.id === profileId ? profiles[0] ?? null : state.activeProfile;
      return { profiles, activeProfile };
    });
  },
}));
