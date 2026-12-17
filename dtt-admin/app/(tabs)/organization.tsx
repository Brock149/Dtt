import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useAuthStore } from '../../stores/authStore';
import { useAdminStore } from '../../stores/adminStore';
import { supabase } from '../../utils/supabase';
import { colors, spacing, radius, typography, shadow } from '../../constants/theme';

export default function OrganizationScreen() {
  const { profile, fetchProfile, user } = useAuthStore();
  const { clinic, fetchClinic } = useAdminStore();
  const [creating, setCreating] = useState(false);
  const [clinicName, setClinicName] = useState('');
  const [joiningCode, setJoiningCode] = useState('');
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (profile?.clinic_id) fetchClinic(profile.clinic_id);
  }, [profile?.clinic_id]);

  const handleCreateOrg = async () => {
    if (!clinicName.trim() || !profile?.id || !user) return;
    setCreating(true);

    // Uses the existing create_clinic RPC (already in 002 migration)
    const { data, error } = await supabase.rpc('create_clinic', { p_name: clinicName.trim() });

    if (error || !data) {
      Alert.alert('Error', error?.message ?? 'Could not create organization.');
      setCreating(false);
      return;
    }

    // Link admin profile to the new clinic
    await supabase.from('profiles').update({ clinic_id: data.id }).eq('id', profile.id);
    await fetchProfile(user.id);
    fetchClinic(data.id);
    setCreating(false);
    setClinicName('');
  };

  const handleJoinOrg = async () => {
    if (!joiningCode.trim() || !profile?.id) return;
    setJoining(true);

    // Uses the existing join_clinic RPC (already in 002 migration)
    const { data: foundClinic, error } = await supabase.rpc('join_clinic', {
      p_code: joiningCode.trim().toUpperCase(),
      p_profile_id: profile.id,
    });

    if (error || !foundClinic) {
      Alert.alert('Not found', error?.message ?? 'No organization found with that code.');
      setJoining(false);
      return;
    }

    if (user) await fetchProfile(user.id);
    fetchClinic(foundClinic.id);
    setJoining(false);
    setJoiningCode('');
    Alert.alert('Joined!', `You are now part of ${foundClinic.name}.`);
  };

  const handleLeaveOrg = () => {
    Alert.alert(
      'Leave organization?',
      'Your child’s play history stays on your account. The organization loses access to kids you manage, and you lose access to shared photo sets.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: async () => {
            if (!profile?.id) return;
            const { error } = await useAdminStore.getState().leaveOrganization(profile.id);
            if (error) {
              Alert.alert('Could not leave', error);
              return;
            }
            if (user) await fetchProfile(user.id);
          },
        },
      ],
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Profile card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Your Account</Text>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Name</Text>
          <Text style={styles.infoValue}>{profile?.name ?? '—'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Role</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {profile?.role === 'therapist' ? 'Therapist / BCBA' : 'Parent / Guardian'}
            </Text>
          </View>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Email</Text>
          <Text style={styles.infoValue}>{user?.email ?? '—'}</Text>
        </View>
      </View>

      {/* Organization section */}
      {clinic ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Organization</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Name</Text>
            <Text style={styles.infoValue}>{clinic.name}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Invite Code</Text>
            <View style={styles.codeBox}>
              <Text style={styles.codeText}>{clinic.code}</Text>
            </View>
          </View>
          <Text style={styles.codeHint}>
            Share this code with parents or colleagues so they can join. Each staff person should
            use their own login. Parents choose what this org can see on each child’s Sharing
            settings. School and clinic use the same Organization — you can only be in one at a
            time for now.
          </Text>
          <TouchableOpacity style={styles.leaveBtn} onPress={handleLeaveOrg} activeOpacity={0.7}>
            <Text style={styles.leaveBtnText}>Leave Organization</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          {/* Create org */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Create Organization</Text>
            <Text style={styles.cardDesc}>
              Clinics and schools use the same Organization. You can only be in one at a time for
              now. Give each staff person their own login.
            </Text>
            <TextInput
              style={styles.input}
              value={clinicName}
              onChangeText={setClinicName}
              placeholder="Organization name"
              placeholderTextColor={colors.textLight}
            />
            <TouchableOpacity
              style={[styles.btn, (!clinicName.trim() || creating) && styles.btnDisabled]}
              onPress={handleCreateOrg}
              disabled={!clinicName.trim() || creating}
              activeOpacity={0.8}
            >
              {creating ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.btnText}>Create</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Join org */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Join Organization</Text>
            <Text style={styles.cardDesc}>
              Have an invite code from your clinic or school? Enter it below.
            </Text>
            <TextInput
              style={styles.input}
              value={joiningCode}
              onChangeText={setJoiningCode}
              placeholder="6-character code (e.g. AB12CD)"
              placeholderTextColor={colors.textLight}
              autoCapitalize="characters"
              maxLength={6}
            />
            <TouchableOpacity
              style={[styles.btn, (!joiningCode.trim() || joining) && styles.btnDisabled]}
              onPress={handleJoinOrg}
              disabled={!joiningCode.trim() || joining}
              activeOpacity={0.8}
            >
              {joining ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.btnText}>Join</Text>
              )}
            </TouchableOpacity>
          </View>
        </>
      )}

      {/* Sign out */}
      <TouchableOpacity
        style={styles.signOut}
        onPress={() => useAuthStore.getState().signOut()}
        activeOpacity={0.7}
      >
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    ...shadow.sm,
    gap: spacing.sm,
  },
  cardTitle: { ...typography.h3, marginBottom: spacing.xs },
  cardDesc: { ...typography.body, color: colors.textMuted, lineHeight: 22 },
  infoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  infoLabel: { ...typography.caption, flexShrink: 0 },
  infoValue: { ...typography.bodyMed, flexShrink: 1, textAlign: 'right' },
  badge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  badgeText: { ...typography.caption, color: colors.primary, fontWeight: '600' },
  codeBox: {
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  codeText: { fontFamily: 'monospace', fontSize: 16, fontWeight: '700', color: colors.primary, letterSpacing: 4 },
  codeHint: { ...typography.caption, lineHeight: 18 },
  leaveBtn: { marginTop: spacing.xs, alignSelf: 'flex-start' },
  leaveBtnText: { ...typography.bodyMed, color: colors.error },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.surfaceAlt,
  },
  btn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  signOut: {
    padding: spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  signOutText: { ...typography.bodyMed, color: colors.error },
});
