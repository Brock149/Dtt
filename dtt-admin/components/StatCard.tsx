import { View, Text, StyleSheet } from 'react-native';
import { colors, spacing, radius, typography, shadow } from '../constants/theme';

interface Props {
  label: string;
  value: string;
  icon?: string;
  color?: string;
}

export function StatCard({ label, value, icon, color = colors.primary }: Props) {
  return (
    <View style={styles.card}>
      {icon && <Text style={styles.icon}>{icon}</Text>}
      <Text style={[styles.value, { color }]}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
    ...shadow.sm,
  },
  icon: { fontSize: 22 },
  value: { fontSize: 26, fontWeight: '700' },
  label: { ...typography.caption, textAlign: 'center' },
});
