/**
 * Therapists without an organization must create (owner) or join (employee)
 * before Add first client.
 */
import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useAuthStore } from '../stores/authStore';
import { supabase } from '../utils/supabase';
import { colors, spacing, radius, typography, shadow } from '../constants/theme';

type Path = 'choose' | 'owner' | 'employee';

export default function SetupOrganizationScreen() {
  const { profile, user, fetchProfile, refreshOrgGate, signOut } = useAuthStore();
  const [path, setPath] = useState<Path>('choose');
  const [orgName, setOrgName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [saving, setSaving] = useState(false);
  const { width } = useWindowDimensions();

  const afterOrgReady = async () => {
    if (user) await fetchProfile(user.id);
    else await refreshOrgGate();
  };

  const handleCreate = async () => {
    if (!orgName.trim() || !profile?.id || !user) return;
    setSaving(true);
    const { data, error } = await supabase.rpc('create_clinic', { p_name: orgName.trim() });
    if (error || !data) {
      Alert.alert('Error', error?.message ?? 'Could not create organization.');
      setSaving(false);
      return;
    }
    await supabase.from('profiles').update({ clinic_id: data.id }).eq('id', profile.id);
    await afterOrgReady();
    setSaving(false);
  };

  const handleJoin = async () => {
    if (!inviteCode.trim() || !profile?.id) return;
    setSaving(true);
    const { data: foundClinic, error } = await supabase.rpc('join_clinic', {
      p_code: inviteCode.trim().toUpperCase(),
      p_profile_id: profile.id,
    });
    if (error || !foundClinic) {
      Alert.alert('Not found', error?.message ?? 'No organization found with that code.');
      setSaving(false);
      return;
    }
    await afterOrgReady();
    setSaving(false);
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { width }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.logoBox}>
            <Text style={styles.logoText}>DTT</Text>
            <Text style={styles.logoSub}>Admin</Text>
          </View>
          <Text style={styles.title}>Your workplace</Text>
          <Text style={styles.subtitle}>
            Therapists need an organization before adding clients. Are you the owner of this
            clinic or school, or an employee joining with a code?
          </Text>
        </View>

        <View style={styles.card}>
          {path === 'choose' && (
            <View style={styles.roleRow}>
              <TouchableOpacity
                style={styles.roleChip}
                onPress={() => setPath('owner')}
                activeOpacity={0.7}
              >
                <Text style={styles.roleChipTitle}>I own this place</Text>
                <Text style={styles.roleChipDesc}>
                  Create a new organization and get an invite code for staff
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.roleChip}
                onPress={() => setPath('employee')}
                activeOpacity={0.7}
              >
                <Text style={styles.roleChipTitle}>I work here</Text>
                <Text style={styles.roleChipDesc}>
                  Enter the invite code from your clinic or school
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {path === 'owner' && (
            <View style={styles.field}>
              <TouchableOpacity
                onPress={() => setPath('choose')}
                style={styles.backLink}
                activeOpacity={0.7}
              >
                <Text style={styles.backText}>← Back</Text>
              </TouchableOpacity>
              <Text style={styles.label}>Organization name</Text>
              <TextInput
                style={styles.input}
                value={orgName}
                onChangeText={setOrgName}
                placeholder="e.g. Sunshine ABA Clinic"
                placeholderTextColor={colors.textLight}
                autoCapitalize="words"
              />
              <TouchableOpacity
                style={[styles.button, (saving || !orgName.trim()) && styles.buttonDisabled]}
                onPress={handleCreate}
                disabled={saving || !orgName.trim()}
                activeOpacity={0.85}
              >
                {saving ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.buttonText}>Create organization</Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          {path === 'employee' && (
            <View style={styles.field}>
              <TouchableOpacity
                onPress={() => setPath('choose')}
                style={styles.backLink}
                activeOpacity={0.7}
              >
                <Text style={styles.backText}>← Back</Text>
              </TouchableOpacity>
              <Text style={styles.label}>Invite code</Text>
              <TextInput
                style={styles.input}
                value={inviteCode}
                onChangeText={(t) => setInviteCode(t.toUpperCase())}
                placeholder="6-character code"
                placeholderTextColor={colors.textLight}
                autoCapitalize="characters"
              />
              <TouchableOpacity
                style={[styles.button, (saving || !inviteCode.trim()) && styles.buttonDisabled]}
                onPress={handleJoin}
                disabled={saving || !inviteCode.trim()}
                activeOpacity={0.85}
              >
                {saving ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.buttonText}>Join organization</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>

        <TouchableOpacity style={styles.signOutLink} onPress={signOut} activeOpacity={0.7}>
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, width: '100%', backgroundColor: colors.background, overflow: 'hidden' },
  scroll: { flex: 1, width: '100%' },
  container: {
    flexGrow: 1,
    width: '100%',
    maxWidth: '100%',
    padding: spacing.lg,
    paddingVertical: spacing.xxl,
    gap: spacing.xl,
  },
  header: { alignItems: 'center', gap: spacing.sm },
  logoBox: {
    width: 80,
    height: 80,
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  logoText: { fontSize: 22, fontWeight: '800', color: colors.white },
  logoSub: { fontSize: 11, fontWeight: '600', color: colors.primaryLight, letterSpacing: 1.5 },
  title: { ...typography.h1 },
  subtitle: { ...typography.body, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.lg,
    ...shadow.md,
  },
  field: { gap: spacing.sm },
  label: { ...typography.label, textTransform: 'uppercase', letterSpacing: 0.8 },
  roleRow: { gap: spacing.sm },
  roleChip: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    gap: spacing.xs,
  },
  roleChipTitle: { ...typography.bodyMed, color: colors.text },
  roleChipDesc: { ...typography.caption, lineHeight: 18 },
  backLink: { marginBottom: spacing.xs },
  backText: { ...typography.bodyMed, color: colors.primary },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.surfaceAlt,
  },
  button: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: colors.white, fontSize: 16, fontWeight: '600' },
  signOutLink: { alignItems: 'center' },
  signOutText: { ...typography.caption, color: colors.textMuted },
});
