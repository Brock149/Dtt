import React, { useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  ScrollView,
  Animated,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { useRouter } from 'expo-router';
import { COLORS, SPACING, FONT_SIZE, BORDER_RADIUS } from '../constants/theme';
import { DTT_ADMIN_WEB_URL } from '../constants/adminLinks';
import { useAuthStore } from '../stores/authStore';
import { useProfileStore } from '../stores/profileStore';

function openDttAdmin() {
  void Linking.openURL(DTT_ADMIN_WEB_URL);
}

export default function ProfilesScreen() {
  const router = useRouter();
  const { user, signOut } = useAuthStore();
  const { profiles, activeProfile, loading, loadProfiles, setActiveProfile } = useProfileStore();

  const fadeIn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadProfiles();
    Animated.spring(fadeIn, { toValue: 1, useNativeDriver: true }).start();
  }, [user?.id]);

  // Only show patient profiles in the game app
  const patientProfiles = profiles.filter((p) => p.role === 'patient');

  const handleSelect = (profile: (typeof profiles)[0]) => {
    setActiveProfile(profile);
    router.back();
  };

  return (
    <Animated.View style={[styles.container, { opacity: fadeIn }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.heading}>Select Player</Text>
        <Pressable onPress={signOut}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.orange} style={{ marginTop: SPACING.xl }} />
      ) : patientProfiles.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>👶</Text>
          <Text style={styles.emptyTitle}>No Players Found</Text>
          <Text style={styles.emptyDesc}>
            Create child profiles in{' '}
            <Text
              style={{ fontWeight: '900', color: COLORS.blue, textDecorationLine: 'underline' }}
              onPress={openDttAdmin}
              accessibilityRole="link"
              accessibilityLabel="Open DTT Admin in browser"
            >
              DTT Admin
            </Text>
            , then sign in here with the same account. Clinic therapists also see kids shared with
            their organization.
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {patientProfiles.map((profile) => {
            const isActive = activeProfile?.id === profile.id;
            return (
              <Pressable
                key={profile.id}
                style={[styles.profileCard, isActive && styles.profileCardActive]}
                onPress={() => handleSelect(profile)}
              >
                <Text style={styles.profileEmoji}>👤</Text>
                <View style={styles.profileInfo}>
                  <Text style={styles.profileName}>{profile.name}</Text>
                  <Text style={styles.profileRole}>Player</Text>
                </View>
                {isActive && <Text style={styles.activeBadge}>Active</Text>}
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <View style={styles.adminNote}>
        <Text style={styles.adminNoteText}>
          Manage profiles in{' '}
          <Text
            style={{ fontWeight: '900', color: COLORS.blue, textDecorationLine: 'underline' }}
            onPress={openDttAdmin}
            accessibilityRole="link"
            accessibilityLabel="Open DTT Admin in browser"
          >
            DTT Admin
          </Text>
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  backText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.blue,
    fontWeight: '700',
  },
  heading: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '900',
    color: COLORS.text,
  },
  signOutText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.coral,
    fontWeight: '700',
  },
  list: {
    gap: SPACING.sm,
    paddingBottom: SPACING.xl,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
    gap: SPACING.md,
  },
  profileCardActive: {
    borderColor: COLORS.orange,
    backgroundColor: COLORS.orangeLight,
  },
  profileEmoji: {
    fontSize: 32,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: FONT_SIZE.md,
    fontWeight: '800',
    color: COLORS.text,
  },
  profileRole: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textLight,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  activeBadge: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '800',
    color: COLORS.orange,
    backgroundColor: COLORS.yellowLight,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: BORDER_RADIUS.round,
    overflow: 'hidden',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
  },
  emptyEmoji: {
    fontSize: 64,
  },
  emptyTitle: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '900',
    color: COLORS.text,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textLight,
    textAlign: 'center',
    lineHeight: FONT_SIZE.sm * 1.6,
  },
  adminNote: {
    alignItems: 'center',
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.cardBorder,
    marginTop: SPACING.sm,
  },
  adminNoteText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textLight,
  },
});
