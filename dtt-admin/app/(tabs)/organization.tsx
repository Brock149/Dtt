import { useCallback, useEffect, useState } from 'react';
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
import { type Clinic, useAdminStore } from '../../stores/adminStore';
import { supabase } from '../../utils/supabase';
import { colors, spacing, radius, typography, shadow } from '../../constants/theme';

export default function OrganizationScreen() {
  const { profile, fetchProfile, user } = useAuthStore();
  const { clinic, organizations, fetchClinic, fetchMyOrganizations } = useAdminStore();
  const [creating, setCreating] = useState(false);
  const [clinicName, setClinicName] = useState('');
  const [joiningCode, setJoiningCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);

  const activeOrg: Clinic | null =
    organizations.find((o) => o.id === selectedOrgId) ??
    organizations.find((o) => o.is_primary) ??
    clinic ??
    organizations[0] ??
    null;

  const refreshOrgs = useCallback(async () => {
    if (!profile?.id) return;
    const list = await fetchMyOrganizations(profile.id);
    if (list.length > 0) {
      const next =
        list.find((o) => o.id === selectedOrgId) ??
        list.find((o) => o.is_primary) ??
        list[0]!;
      setSelectedOrgId(next.id);
      fetchClinic(next.id);
    } else {
      setSelectedOrgId(null);
    }
  }, [profile?.id, selectedOrgId, fetchMyOrganizations, fetchClinic]);

  useEffect(() => {
    void refreshOrgs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  const handleCreateOrg = async () => {
    if (!clinicName.trim() || !profile?.id || !user) return;
    setCreating(true);

    const { data, error } = await supabase.rpc('create_clinic', { p_name: clinicName.trim() });

    if (error || !data) {
      Alert.alert('Error', error?.message ?? 'Could not create organization.');
      setCreating(false);
      return;
    }

    await supabase.from('profiles').update({ clinic_id: data.id }).eq('id', profile.id);
    await fetchProfile(user.id);
    await useAuthStore.getState().refreshOrgGate();
    setCreating(false);
    setClinicName('');
    setSelectedOrgId(data.id);
    void refreshOrgs();
  };

  const handleJoinOrg = async () => {
    if (!joiningCode.trim() || !profile?.id) return;
    setJoining(true);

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
    await useAuthStore.getState().refreshOrgGate();
    setJoining(false);
    setJoiningCode('');
    setSelectedOrgId(foundClinic.id);
    Alert.alert(
      'Joined!',
      profile.role === 'parent'
        ? `You joined ${foundClinic.name}. Your children stay home-only until you share each one.`
        : `You are now part of ${foundClinic.name}.`,
    );
    void refreshOrgs();
  };

  const handleLeaveOrg = (org: Clinic) => {
    Alert.alert(
      `Leave ${org.name}?`,
      'Your child’s play history stays on your account. Sharing with this organization stops.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: async () => {
            if (!profile?.id) return;
            const { error } = await useAdminStore.getState().leaveOrganization(profile.id, org.id);
            if (error) {
              Alert.alert('Could not leave', error);
              return;
            }
            if (user) await fetchProfile(user.id);
            await useAuthStore.getState().refreshOrgGate();
            void refreshOrgs();
          },
        },
      ],
    );
  };

  const hasOrgs = organizations.length > 0;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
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

      {hasOrgs && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Your organizations ({organizations.length})</Text>
          <Text style={styles.cardDesc}>
            You can belong to school, clinic, and tutor at the same time. Parents: joining does not
            auto-add your children — share each child from their presets screen. Clinics transfer
            ownership; parents never self-claim.
          </Text>
          {organizations.map((org) => (
            <View key={org.id} style={styles.orgRow}>
              <TouchableOpacity
                onPress={() => {
                  setSelectedOrgId(org.id);
                  fetchClinic(org.id);
                }}
                activeOpacity={0.7}
                style={{ flex: 1 }}
              >
                <Text style={styles.infoValue}>
                  {org.name}
                  {org.id === activeOrg?.id ? ' · Viewing' : ''}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleLeaveOrg(org)} activeOpacity={0.7}>
                <Text style={styles.leaveBtnText}>Leave</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      {activeOrg ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{activeOrg.name}</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Invite Code</Text>
            <View style={styles.codeBox}>
              <Text style={styles.codeText}>{activeOrg.code}</Text>
            </View>
          </View>
          <Text style={styles.codeHint}>
            Share this code with parents or colleagues so they can join. Each staff person should
            use their own login. Parents choose what this org can see on each child’s Sharing
            settings.
          </Text>
          <TouchableOpacity
            style={styles.leaveBtn}
            onPress={() => handleLeaveOrg(activeOrg)}
            activeOpacity={0.7}
          >
            <Text style={styles.leaveBtnText}>Leave {activeOrg.name}</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {hasOrgs ? 'Create another organization' : 'Create Organization'}
        </Text>
        <Text style={styles.cardDesc}>
          Clinics and schools use the same Organization. You can join several at once. Give each
          staff person their own login.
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

      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {hasOrgs ? 'Join another organization' : 'Join Organization'}
        </Text>
        <Text style={styles.cardDesc}>
          Have an invite code?
          {profile?.role === 'parent'
            ? ' Joining does not auto-add your children.'
            : ' Enter it below.'}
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
  orgRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingVertical: 4 },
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
