/**
 * Shown when a signed-in user has no therapist/parent admin profile yet.
 * This happens when someone created their account in the DTT game app
 * (which auto-creates a 'patient' role profile) and is now opening the
 * admin app for the first time.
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
import { colors, spacing, radius, typography, shadow } from '../constants/theme';

type Role = 'therapist' | 'parent';

export default function SetupProfileScreen() {
  const { user, createAdminProfile, signOut, loading } = useAuthStore();
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('parent');
  const [saving, setSaving] = useState(false);
  const { width } = useWindowDimensions();

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Name required', 'Please enter your name.');
      return;
    }
    setSaving(true);
    const { error } = await createAdminProfile(name.trim(), role);
    setSaving(false);
    if (error) Alert.alert('Error', error);
    // On success the auth guard in _layout.tsx will re-evaluate and
    // redirect to /(tabs)/clients automatically.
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
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.logoBox}>
            <Text style={styles.logoText}>DTT</Text>
            <Text style={styles.logoSub}>Admin</Text>
          </View>
          <Text style={styles.title}>One more step</Text>
          <Text style={styles.subtitle}>
            You're signed in as {user?.email}.{'\n'}
            Tell us who you are to set up your admin profile.
          </Text>
        </View>

        <View style={styles.card}>
          {/* Role picker */}
          <View style={styles.field}>
            <Text style={styles.label}>I am a...</Text>
            <View style={styles.roleRow}>
              {(['parent', 'therapist'] as Role[]).map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[styles.roleChip, role === r && styles.roleChipActive]}
                  onPress={() => setRole(r)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.roleEmoji}>
                    {r === 'parent' ? '👨‍👩‍👧' : '🩺'}
                  </Text>
                  <Text style={[styles.roleChipTitle, role === r && styles.roleChipTitleActive]}>
                    {r === 'parent' ? 'Parent / Guardian' : 'Therapist / BCBA'}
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

          {/* Name */}
          <View style={styles.field}>
            <Text style={styles.label}>Your Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder={role === 'parent' ? 'e.g. Sarah Johnson' : 'e.g. Dr. Maria Torres'}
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
  roleEmoji: { fontSize: 28 },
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
