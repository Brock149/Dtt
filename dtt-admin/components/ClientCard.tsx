import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ClientProfile } from '../stores/adminStore';
import { colors, spacing, radius, typography, shadow } from '../constants/theme';

interface Props {
  client: ClientProfile;
  onPress: () => void;
  claimHint?: boolean;
}

export function ClientCard({ client, onPress, claimHint }: Props) {
  const initial = client.name.charAt(0).toUpperCase();

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.75}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initial}</Text>
      </View>
      <View style={styles.info}>
        <Text style={styles.name}>{client.name}</Text>
        <Text style={styles.meta}>
          Joined {new Date(client.created_at).toLocaleDateString()}
          {claimHint ? ' · Clinic-owned — open to take ownership' : ''}
        </Text>
      </View>
      <Text style={styles.arrow}>›</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadow.sm,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.white, fontSize: 18, fontWeight: '700' },
  info: { flex: 1 },
  name: { ...typography.bodyMed },
  meta: { ...typography.caption, marginTop: 2 },
  arrow: { fontSize: 20, color: colors.textLight },
});
