import { View, Text, StyleSheet } from 'react-native';
import { GameSession } from '../stores/adminStore';
import { colors, spacing, radius, typography } from '../constants/theme';

interface Props {
  session: GameSession;
}

export function SessionRow({ session }: Props) {
  const total = session.total_correct + session.total_incorrect;
  const accuracy = total > 0 ? Math.round((session.total_correct / total) * 100) : 0;
  const duration =
    session.ended_at
      ? Math.round(
          (new Date(session.ended_at).getTime() - new Date(session.started_at).getTime()) / 60000,
        )
      : null;

  const accuracyColor =
    accuracy >= 80 ? colors.success : accuracy >= 60 ? colors.warning : colors.error;

  return (
    <View style={styles.row}>
      <View style={styles.left}>
        <Text style={styles.date}>
          {new Date(session.started_at).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
          })}
        </Text>
        <Text style={styles.time}>
          {new Date(session.started_at).toLocaleTimeString(undefined, {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Text>
      </View>

      <View style={styles.tags}>
        <View style={styles.tag}>
          <Text style={styles.tagText}>{session.game_mode}</Text>
        </View>
        <View style={styles.tag}>
          <Text style={styles.tagText}>{session.num_pairs} pairs</Text>
        </View>
        {session.messy && (
          <View style={[styles.tag, styles.tagWarning]}>
            <Text style={[styles.tagText, styles.tagTextWarning]}>messy</Text>
          </View>
        )}
      </View>

      <View style={styles.right}>
        <Text style={[styles.accuracy, { color: accuracyColor }]}>{accuracy}%</Text>
        <Text style={styles.trials}>
          {session.total_correct}/{total}
          {duration !== null ? ` · ${duration}m` : ''}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  left: { width: 52 },
  date: { ...typography.caption, fontWeight: '600', color: colors.text },
  time: { ...typography.caption, marginTop: 1 },
  tags: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  tag: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
  },
  tagWarning: { backgroundColor: colors.warningLight },
  tagText: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
  tagTextWarning: { color: colors.warning },
  right: { alignItems: 'flex-end' },
  accuracy: { fontSize: 16, fontWeight: '700' },
  trials: { ...typography.caption, marginTop: 1 },
});
