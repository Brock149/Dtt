/**
 * Shown when a signed-in user has no therapist/parent admin profile yet.
 * This happens when someone created their account in the DTT game app
 * (which auto-creates a 'patient' role profile) and is now opening the
 * admin app for the first time — or when signup stored role in metadata
 * but could not create the profile yet (email confirm).
 */
import { useMemo, useState } from 'react';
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
import { useAuthStore, type AdminRole } from '../stores/authStore';
import { colors, spacing, radius, typography, shadow } from '../constants/theme';

export default function SetupProfileScreen() {
  const { user, createAdminProfile, signOut, getPendingRole, getPendingName } = useAuthStore();
  const pendingRole = useMemo(() => getPendingRole(), [user, getPendingRole]);
  const pendingName = useMemo(() => getPendingName(), [user, getPendingName]);
  const roleLocked = pendingRole !== null;

  const [name, setName] = useState(pendingName ?? '');
  const [role, setRole] = useState<AdminRole>(pendingRole ?? 'parent');
  const [saving, setSaving] = useState(false);
  const { width } = useWindowDimensions();

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Name required', 'Please enter your name.');
      return;
    }
    setSaving(true);
    const chosenRole = pendingRole ?? role;
    const { error } = await createAdminProfile(name.trim(), chosenRole);
    setSaving(false);
    if (error) Alert.alert('Error', error);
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
          <Text style={styles.title}>One more step</Text>
          <Text style={styles.subtitle}>
            You're signed in as {user?.email}.{'\n'}
            {roleLocked
              ? 'Confirm your name to finish setting up your admin profile.'
              : 'Tell us who you are to set up your admin profile.'}
          </Text>
        </View>

        <View style={styles.card}>
          {roleLocked ? (
            <View style={styles.field}>
              <Text style={styles.label}>Account type</Text>
              <Text style={styles.lockedRole}>
                {pendingRole === 'therapist' ? 'Therapist / BCBA (ABA)' : 'Parent / Guardian'}
              </Text>
              <Text style={styles.roleChipDesc}>
                Chosen when you created this account — we won't ask again.
              </Text>
            </View>
          ) : (
            <View style={styles.field}>
              <Text style={styles.label}>I am a...</Text>
              <View style={styles.roleRow}>
                {(['parent', 'therapist'] as AdminRole[]).map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[styles.roleChip, role === r && styles.roleChipActive]}
                    onPress={() => setRole(r)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.roleChipTitle, role === r && styles.roleChipTitleActive]}>
                      {r === 'parent' ? 'Parent / Guardian' : 'Therapist / BCBA (ABA)'}
                    </Text>
                    <Text style={styles.roleChipDesc}>
                      {r === 'parent'
                        ? 'Manage your children at home'
                        : 'Manage clients at a clinic or school'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>Your Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder={
                (pendingRole ?? role) === 'parent'
                  ? 'e.g. Sarah Johnson'
                  : 'e.g. Dr. Maria Torres'
              }
              placeholderTextColor={colors.textLight}
              autoCapitalize="words"
            />
          </View>

          <TouchableOpacity
            style={[styles.button, (saving || !name.trim()) && styles.buttonDisabled]}
            onPress={handleSave}
            disabled={saving || !name.trim()}
            activeOpacity={0.85}
          >
            {saving ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.buttonText}>Set Up My Account</Text>
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.signOutLink} onPress={signOut} activeOpacity={0.7}>
          <Text style={styles.signOutText}>Sign out and use a different account</Text>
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
  lockedRole: { ...typography.bodyMed, color: colors.text },
  roleRow: { gap: spacing.sm },
  roleChip: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    gap: spacing.xs,
  },
  roleChipActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  roleChipTitle: { ...typography.bodyMed, color: colors.textMuted },
  roleChipTitleActive: { color: colors.primary },
  roleChipDesc: { ...typography.caption, lineHeight: 18 },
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
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: colors.white, fontSize: 16, fontWeight: '600' },
  signOutLink: { alignItems: 'center' },
  signOutText: { ...typography.caption, color: colors.textMuted },
});
