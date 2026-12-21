import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  Animated,
  ActivityIndicator,
  ScrollView,
  Modal,
  useWindowDimensions,
  Linking,
} from 'react-native';
import { useRouter } from 'expo-router';
import { COLORS, SPACING, FONT_SIZE, BORDER_RADIUS } from '../constants/theme';
import { DTT_ADMIN_WEB_URL } from '../constants/adminLinks';
import { useAuthStore } from '../stores/authStore';
import { useProfileStore } from '../stores/profileStore';
import { useGameStore, LockedAdminConfig } from '../stores/gameStore';
import { supabase } from '../utils/supabase';
import { CardDefinition } from '../constants/cards';
import { GUEST_LOCKED_CONFIG, GUEST_PRESET_NAME } from '../constants/guestPlay';

function openDttAdmin() {
  void Linking.openURL(DTT_ADMIN_WEB_URL);
}

interface Preset {
  id: string;
  name: string;
  config: LockedAdminConfig;
  created_by_role: 'parent' | 'clinic';
  is_active: boolean;
  created_at: string;
}

export default function HomeScreen() {
  const router = useRouter();
  const { height: screenH, width: screenW } = useWindowDimensions();
  const { user, signOut, isGuest } = useAuthStore();
  const { profiles, activeProfile, loadProfiles, setActiveProfile } = useProfileStore();
  // Landscape phone short side is often ~360–420 after safe area — must fit, no scroll.
  const stack = screenW < 700;
  const tight = screenH < 460;
  const compact = screenH < 520 || stack;

  const logoAnim = useRef(new Animated.Value(0)).current;
  const btnAnim  = useRef(new Animated.Value(0)).current;

  const [launching, setLaunching]               = useState(false);
  const [presets, setPresets]                   = useState<Preset[]>([]);
  const [showPresetPicker, setShowPresetPicker] = useState(false);

  const patientProfiles = profiles.filter((p) => p.role === 'patient');
  const activePreset    = presets.find((p) => p.is_active) ?? presets[0] ?? null;

  useEffect(() => {
    if (user?.id) loadProfiles();
  }, [user?.id]);

  useEffect(() => {
    if (!activeProfile && patientProfiles.length > 0) {
      setActiveProfile(patientProfiles[0]);
    }
  }, [patientProfiles.length]);

  useEffect(() => {
    Animated.stagger(250, [
      Animated.spring(logoAnim, { toValue: 1, useNativeDriver: true, friction: 4 }),
      Animated.spring(btnAnim,  { toValue: 1, useNativeDriver: true }),
    ]).start();
  }, []);

  useEffect(() => {
    if (activeProfile?.id) {
      loadPresets(activeProfile.id);
    } else {
      setPresets([]);
    }
  }, [activeProfile?.id]);

  const loadPresets = async (profileId: string) => {
    try {
      const { data } = await supabase.rpc('get_presets', { p_profile_id: profileId });
      setPresets(Array.isArray(data) ? (data as Preset[]) : []);
    } catch {
      setPresets([]);
    }
  };

  const handlePresetSwitch = async (preset: Preset) => {
    if (!activeProfile) return;
    setShowPresetPicker(false);
    // Optimistic update
    setPresets((prev) => prev.map((p) => ({ ...p, is_active: p.id === preset.id })));
    try {
      await supabase.rpc('set_active_preset_id', {
        p_profile_id: activeProfile.id,
        p_preset_id:  preset.id,
      });
    } catch {
      // Revert on failure
      setPresets((prev) => prev.map((p) => ({ ...p, is_active: p.id === activePreset?.id })));
    }
  };

  const launchGuestPlay = useCallback(() => {
    setLaunching(true);
    try {
      useGameStore.getState().applyLockedConfig(GUEST_LOCKED_CONFIG);
      useGameStore.getState().setProfileId(null);
      useGameStore.getState().setActivePreset(null, GUEST_PRESET_NAME);
      useGameStore.getState().startGame();
      router.push('/game');
    } finally {
      setLaunching(false);
    }
  }, [router]);

  const handlePlay = useCallback(async () => {
    if (isGuest) {
      launchGuestPlay();
      return;
    }
    if (!activeProfile || presets.length === 0) return;
    setLaunching(true);
    try {
      const { data: config } = await supabase.rpc('get_active_preset_config', {
        p_profile_id: activeProfile.id,
      });
      if (!config) return;

      let customCards: CardDefinition[] = [];
      if ((config as LockedAdminConfig).dataset_id) {
        const { data: cardsData } = await supabase.rpc('get_dataset_cards', {
          p_dataset_id: (config as LockedAdminConfig).dataset_id,
        });
        if (Array.isArray(cardsData)) {
          customCards = (
            cardsData as { id: string; label: string; emoji: string | null; image_path: string | null }[]
          ).map((r) => ({
            id: r.id,
            label: r.label ?? '',
            emoji: r.emoji ?? '📷',
            imageUri: r.image_path
              ? supabase.storage.from('card-images').getPublicUrl(r.image_path).data.publicUrl
              : undefined,
          }));
        }
      }

      useGameStore.getState().applyLockedConfig(config as LockedAdminConfig, customCards);
      useGameStore.getState().setProfileId(activeProfile.id);
      useGameStore.getState().setActivePreset(activePreset?.id ?? null, activePreset?.name ?? null);
      useGameStore.getState().startGame();
      router.push('/game');
    } catch {
      // non-fatal
    } finally {
      setLaunching(false);
    }
  }, [isGuest, launchGuestPlay, activeProfile, presets, activePreset, router]);

  // Keep isGuest until a real session lands — avoids AuthGate racing to /login
  // before /auth/register when leaving the guest home CTAs.
  const goSignIn = () => {
    router.push('/auth/login');
  };

  const goSignUp = () => {
    router.push('/auth/register');
  };

  const activePatient  = activeProfile?.role === 'patient' ? activeProfile : null;
  const hasAnyPreset   = presets.length > 0;
  const hasMultiple    = presets.length > 1;
  const presetEmoji    = activePreset?.created_by_role === 'clinic' ? '🏥' : '🏠';

  const logoSize = tight ? 36 : compact ? 48 : 72;
  const titleSize = tight ? FONT_SIZE.lg : compact ? FONT_SIZE.xl : FONT_SIZE.xxl;
  const gapMain = tight ? SPACING.xs : compact ? SPACING.sm : SPACING.md;

  return (
    <View
      style={[
        styles.page,
        {
          flexDirection: stack ? 'column' : 'row',
          paddingHorizontal: compact ? SPACING.md : SPACING.lg,
          paddingVertical: tight ? SPACING.xs : SPACING.sm,
          gap: gapMain,
        },
      ]}
    >
      {/* ── LEFT: branding ──────────────────────────────────── */}
      <Animated.View
        style={[
          styles.left,
          stack && styles.leftStack,
          {
            opacity: logoAnim,
            transform: [{ scale: logoAnim.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
          },
        ]}
      >
        <Text style={[styles.logoEmoji, { fontSize: logoSize, marginBottom: tight ? 0 : SPACING.xs }]}>
          🃏
        </Text>
        <Text style={[styles.title, { fontSize: titleSize }]}>DTT Match</Text>
        {!tight && (
          <Text style={styles.subtitle}>
            {isGuest ? 'Try a free round' : 'Discrete Trial Training'}
          </Text>
        )}
        {isGuest ? (
          <View style={[styles.authCtaRow, tight && { marginTop: SPACING.xs }]}>
            <Pressable style={[styles.signOutBtn, styles.authCtaBtn]} onPress={goSignIn}>
              <Text style={styles.signOutText}>Sign In</Text>
            </Pressable>
            <Pressable
              style={[styles.signOutBtn, styles.authCtaBtn, styles.signUpBtn]}
              onPress={goSignUp}
            >
              <Text style={[styles.signOutText, styles.signUpText]}>Sign Up</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            style={[styles.signOutBtn, tight && { marginTop: SPACING.xs }]}
            onPress={signOut}
          >
            <Text style={styles.signOutText}>Sign Out</Text>
          </Pressable>
        )}
      </Animated.View>

      {/* ── RIGHT: player select + play ─────────────────────── */}
      <Animated.View
        style={[
          styles.right,
          stack && styles.rightStack,
          { gap: tight ? SPACING.xs : compact ? SPACING.sm : SPACING.md },
          {
            opacity: btnAnim,
            transform: [{
              translateX: btnAnim.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }),
            }],
          },
        ]}
      >
        {isGuest ? (
          <>
            <Text style={[styles.sectionLabel, compact && { fontSize: FONT_SIZE.xs - 1 }]}>
              Marketing demo deck
            </Text>
            <Text style={styles.guestBlurb}>
              8 cards · messy + shuffle · fill all Pal patches to finish
            </Text>
            <Pressable
              style={({ pressed }) => [
                styles.playBtn,
                (compact || tight) && {
                  paddingVertical: tight ? SPACING.xs + 2 : SPACING.sm,
                  paddingHorizontal: SPACING.md,
                },
                launching && styles.playBtnDisabled,
                pressed && styles.pressed,
              ]}
              onPress={handlePlay}
              disabled={launching}
            >
              {launching ? (
                <ActivityIndicator color={COLORS.textInverse} />
              ) : (
                <>
                  <Text style={[styles.playEmoji, compact && { fontSize: 20 }]}>🚀</Text>
                  <Text style={[styles.playText, compact && { fontSize: FONT_SIZE.md }]}>
                    Play now
                  </Text>
                </>
              )}
            </Pressable>
            <Text style={styles.guestCtaHint}>
              Sign up or sign in to track data or add custom cards
            </Text>
          </>
        ) : patientProfiles.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={[styles.emptyEmoji, tight && { fontSize: 36 }]}>👶</Text>
            <Text style={[styles.emptyTitle, compact && { fontSize: FONT_SIZE.md }]}>No Players Yet</Text>
            <Text style={styles.emptyDesc}>
              Open{' '}
              <Text
                style={{ fontWeight: '900', color: COLORS.blue, textDecorationLine: 'underline' }}
                onPress={openDttAdmin}
                accessibilityRole="link"
                accessibilityLabel="Open DTT Admin in browser"
              >
                DTT Admin
              </Text>{' '}
              to create child profiles and configure their presets. Clinic therapists can play as
              kids shared with their organization.
            </Text>
          </View>
        ) : (
          <>
            <Text style={[styles.sectionLabel, compact && { fontSize: FONT_SIZE.xs - 1 }]}>
              Who's playing today?
            </Text>

            {/* Player chips — horizontal only; never grow the page height */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={[styles.profileScroll, tight && { height: 44 }]}
              contentContainerStyle={styles.profileRow}
            >
              {patientProfiles.map((p) => {
                const active = activePatient?.id === p.id;
                return (
                  <Pressable
                    key={p.id}
                    style={[
                      styles.profileChip,
                      tight && { height: 36, paddingHorizontal: SPACING.sm },
                      active && styles.profileChipActive,
                    ]}
                    onPress={() => setActiveProfile(p)}
                  >
                    <Text style={styles.profileEmoji}>👤</Text>
                    <Text style={[styles.profileName, active && styles.profileNameActive]}>
                      {p.name}
                    </Text>
                    {active && <Text style={styles.activeDot}>●</Text>}
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Play button */}
            <Pressable
              style={({ pressed }) => [
                styles.playBtn,
                (compact || tight) && {
                  paddingVertical: tight ? SPACING.xs + 2 : SPACING.sm,
                  paddingHorizontal: SPACING.md,
                },
                (!activePatient || launching || !hasAnyPreset) && styles.playBtnDisabled,
                pressed && styles.pressed,
              ]}
              onPress={handlePlay}
              disabled={!activePatient || launching || !hasAnyPreset}
            >
              {launching ? (
                <ActivityIndicator color={COLORS.textInverse} />
              ) : (
                <>
                  <Text style={[styles.playEmoji, compact && { fontSize: 20 }]}>🚀</Text>
                  <Text style={[styles.playText, compact && { fontSize: FONT_SIZE.md }]}>
                    {activePatient ? `Play as ${activePatient.name}` : 'Select a Player'}
                  </Text>
                </>
              )}
            </Pressable>

            {activePatient && !hasAnyPreset && (
              <Text style={styles.noPresetHint}>
                No preset configured — set one up in{' '}
                <Text
                  style={{ fontWeight: '900', color: COLORS.blue, textDecorationLine: 'underline' }}
                  onPress={openDttAdmin}
                  accessibilityRole="link"
                  accessibilityLabel="Open DTT Admin in browser"
                >
                  DTT Admin
                </Text>
              </Text>
            )}
          </>
        )}
      </Animated.View>

      {/* Preset pill — absolutely pinned to the true screen top-right corner */}
      {activePatient && hasAnyPreset && (
        <Pressable
          style={styles.presetPill}
          onPress={() => hasMultiple && setShowPresetPicker(true)}
          hitSlop={8}
        >
          <Text style={styles.presetEmoji}>{presetEmoji}</Text>
          <Text style={styles.presetPillText} numberOfLines={1}>
            {activePreset?.name ?? 'No Preset'}
          </Text>
          {hasMultiple && <Text style={styles.presetChevron}>▾</Text>}
        </Pressable>
      )}

      {/* Preset switcher modal */}
      <Modal
        visible={showPresetPicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPresetPicker(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setShowPresetPicker(false)}>
          <View style={styles.presetModal}>
            <Text style={styles.presetModalTitle}>Choose Preset</Text>
            {presets.map((p) => (
              <Pressable
                key={p.id}
                style={[styles.presetModalOption, p.is_active && styles.presetModalOptionActive]}
                onPress={() => handlePresetSwitch(p)}
              >
                <Text style={styles.presetModalEmoji}>
                  {p.created_by_role === 'clinic' ? '🏥' : '🏠'}
                </Text>
                <View style={styles.presetModalTextGroup}>
                  <Text style={[styles.presetModalLabel, p.is_active && styles.presetModalLabelActive]}>
                    {p.name}
                  </Text>
                  <Text style={styles.presetModalSub}>
                    {p.created_by_role === 'clinic' ? 'Clinic' : 'Parent'}
                  </Text>
                </View>
                {p.is_active && <Text style={styles.presetModalCheck}>✓</Text>}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    width: '100%',
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  left: {
    flex: 1,
    minWidth: 0,
    maxWidth: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  leftStack: {
    flexGrow: 0,
    flexShrink: 1,
  },
  logoEmoji: {
    fontSize: 72,
  },
  title: {
    fontSize: FONT_SIZE.xxl,
    fontWeight: '900',
    color: COLORS.blue,
    letterSpacing: 1,
  },
  subtitle: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.orange,
    fontWeight: '700',
    marginTop: 2,
  },
  authCtaRow: {
    marginTop: SPACING.md,
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  authCtaBtn: {
    marginTop: 0,
  },
  signOutBtn: {
    marginTop: SPACING.md,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.round,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
  },
  signUpBtn: {
    borderColor: COLORS.blue,
    backgroundColor: COLORS.blueLight,
  },
  signOutText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    color: COLORS.textLight,
  },
  signUpText: {
    color: COLORS.blue,
  },
  guestBlurb: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textLight,
    textAlign: 'center',
    fontWeight: '600',
  },
  guestCtaHint: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textLight,
    textAlign: 'center',
    fontStyle: 'italic',
    maxWidth: 280,
  },
  right: {
    flex: 1,
    minWidth: 0,
    maxWidth: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  rightStack: {
    width: '100%',
    flexGrow: 0,
    flexShrink: 1,
  },
  // ── Preset pill — floats in the top-right corner ──────────
  presetPill: {
    position: 'absolute',
    top: SPACING.sm,
    right: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.round,
    borderWidth: 1.5,
    borderColor: COLORS.cardBorder,
    paddingVertical: 5,
    paddingHorizontal: SPACING.sm,
    maxWidth: 180,
    zIndex: 10,
  },
  presetEmoji: {
    fontSize: 13,
  },
  presetPillText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    color: COLORS.textLight,
    flexShrink: 1,
  },
  presetChevron: {
    fontSize: 10,
    color: COLORS.textLight,
  },
  // ── Player chips ──────────────────────────────────────────
  sectionLabel: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '800',
    color: COLORS.textLight,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  profileScroll: {
    height: 52,
    flexGrow: 0,
    flexShrink: 0,
    alignSelf: 'stretch',
    width: '100%',
    maxWidth: '100%',
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xs,
  },
  profileChip: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.round,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
  },
  profileChipActive: {
    borderColor: COLORS.orange,
    backgroundColor: COLORS.orangeLight,
  },
  profileEmoji: { fontSize: 18 },
  profileName: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    color: COLORS.text,
  },
  profileNameActive: { color: COLORS.orange },
  activeDot: { fontSize: 8, color: COLORS.orange },
  // ── Play button ───────────────────────────────────────────
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    maxWidth: '100%',
    alignSelf: 'stretch',
    borderRadius: BORDER_RADIUS.xl,
    backgroundColor: COLORS.orange,
    shadowColor: COLORS.orange,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  playBtnDisabled: {
    backgroundColor: COLORS.cardBorder,
    shadowOpacity: 0,
    elevation: 0,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
  playEmoji: { fontSize: 28, marginRight: SPACING.sm },
  playText: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '900',
    color: COLORS.textInverse,
  },
  noPresetHint: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textLight,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  // ── Empty state ───────────────────────────────────────────
  emptyState: {
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
  },
  emptyEmoji: { fontSize: 56 },
  emptyTitle: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '900',
    color: COLORS.text,
  },
  emptyDesc: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textLight,
    textAlign: 'center',
    lineHeight: FONT_SIZE.sm * 1.5,
  },
  // ── Preset modal ──────────────────────────────────────────
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetModal: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.xl,
    padding: SPACING.lg,
    width: 280,
    gap: SPACING.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 16,
  },
  presetModalTitle: {
    fontSize: FONT_SIZE.md,
    fontWeight: '900',
    color: COLORS.text,
    marginBottom: SPACING.xs,
    textAlign: 'center',
  },
  presetModalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.background,
  },
  presetModalOptionActive: {
    borderColor: COLORS.orange,
    backgroundColor: COLORS.orangeLight,
  },
  presetModalEmoji: {
    fontSize: 24,
  },
  presetModalTextGroup: {
    flex: 1,
  },
  presetModalLabel: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '800',
    color: COLORS.text,
  },
  presetModalLabelActive: {
    color: COLORS.orange,
  },
  presetModalSub: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textLight,
    marginTop: 1,
  },
  presetModalCheck: {
    fontSize: FONT_SIZE.md,
    fontWeight: '900',
    color: COLORS.orange,
  },
});
