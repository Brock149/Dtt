import React, { useEffect, useState, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  ScrollView,
  Animated,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import Svg, { Rect, Line, Circle, Text as SvgText, G } from 'react-native-svg';
import { useRouter } from 'expo-router';
import { COLORS, SPACING, FONT_SIZE, BORDER_RADIUS } from '../constants/theme';
import { useProfileStore } from '../stores/profileStore';
import {
  getOverallStats,
  getDailyAccuracy,
  getCardAccuracies,
  getSessionHistory,
  DailyAccuracy,
  CardAccuracy,
  SessionSummary,
} from '../utils/reportQueries';
import { generateAndShareReport } from '../utils/reportGenerator';

type DateFilter = '7' | '14' | '30' | '90';

export default function ReportsScreen() {
  const router = useRouter();
  const { width: screenW } = useWindowDimensions();
  const { activeProfile } = useProfileStore();
  const fadeIn = useRef(new Animated.Value(0)).current;

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [dateFilter, setDateFilter] = useState<DateFilter>('30');
  const [stats, setStats] = useState<Awaited<ReturnType<typeof getOverallStats>> | null>(null);
  const [dailyData, setDailyData] = useState<DailyAccuracy[]>([]);
  const [cardData, setCardData] = useState<CardAccuracy[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);

  useEffect(() => {
    Animated.spring(fadeIn, { toValue: 1, useNativeDriver: true }).start();
  }, []);

  useEffect(() => {
    loadData();
  }, [activeProfile?.id, dateFilter]);

  const loadData = async () => {
    if (!activeProfile?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [s, d, c, h] = await Promise.all([
        getOverallStats(activeProfile.id),
        getDailyAccuracy(activeProfile.id, parseInt(dateFilter)),
        getCardAccuracies(activeProfile.id),
        getSessionHistory(activeProfile.id),
      ]);
      setStats(s);
      setDailyData(d);
      setCardData(c);
      setSessions(h);
    } catch {
      // Non-fatal
    } finally {
      setLoading(false);
    }
  };

  const chartWidth = Math.min(screenW * 0.85, 600);
  const chartHeight = 160;

  return (
    <Animated.View style={[styles.container, { opacity: fadeIn }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.heading}>
          {activeProfile?.name ? `${activeProfile.name}'s Progress` : 'Reports'}
        </Text>
        <Pressable
          onPress={async () => {
            if (!activeProfile) return;
            setExporting(true);
            await generateAndShareReport(activeProfile.id, activeProfile.name);
            setExporting(false);
          }}
          disabled={exporting}
        >
          <Text style={styles.exportText}>{exporting ? '...' : '📄 Export'}</Text>
        </Pressable>
      </View>

      {/* Date Filter */}
      <View style={styles.filterRow}>
        {(['7', '14', '30', '90'] as DateFilter[]).map((d) => (
          <Pressable
            key={d}
            style={[styles.filterChip, dateFilter === d && styles.filterActive]}
            onPress={() => setDateFilter(d)}
          >
            <Text style={[styles.filterText, dateFilter === d && styles.filterTextActive]}>
              {d}d
            </Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.orange} style={{ marginTop: SPACING.xl }} />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Overview Stats */}
          {stats && (
            <View style={styles.statsRow}>
              <StatCard label="Sessions" value={`${stats.totalSessions}`} color={COLORS.blue} />
              <StatCard label="Accuracy" value={`${stats.avgAccuracy}%`} color={COLORS.green} />
              <StatCard label="Avg Response" value={`${(stats.avgResponseMs / 1000).toFixed(1)}s`} color={COLORS.orange} />
              <StatCard label="Avg Streak" value={`${stats.avgStreak}`} color={COLORS.purple} />
            </View>
          )}

          {/* Accuracy Line Chart */}
          {dailyData.length > 0 && (
            <View style={styles.chartCard}>
              <Text style={styles.chartTitle}>Accuracy Over Time</Text>
              <AccuracyChart data={dailyData} width={chartWidth} height={chartHeight} />
            </View>
          )}

          {/* Card Mastery */}
          {cardData.length > 0 && (
            <View style={styles.chartCard}>
              <Text style={styles.chartTitle}>Card Mastery</Text>
              <View style={styles.masteryGrid}>
                {cardData.map((card) => (
                  <View key={card.card_id} style={styles.masteryItem}>
                    <View
                      style={[
                        styles.masteryDot,
                        {
                          backgroundColor:
                            card.accuracy >= 80
                              ? COLORS.green
                              : card.accuracy >= 50
                                ? COLORS.yellow
                                : COLORS.coral,
                        },
                      ]}
                    />
                    <Text style={styles.masteryId} numberOfLines={1}>
                      {card.card_id}
                    </Text>
                    <Text style={styles.masteryPct}>{card.accuracy}%</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Session History */}
          {sessions.length > 0 && (
            <View style={styles.chartCard}>
              <Text style={styles.chartTitle}>Recent Sessions</Text>
              {sessions.slice(0, 10).map((s) => (
                <View key={s.id} style={styles.sessionRow}>
                  <Text style={styles.sessionDate}>
                    {new Date(s.started_at).toLocaleDateString()}
                  </Text>
                  <Text style={styles.sessionMeta}>
                    {s.num_pairs} cards {s.messy ? '🌀' : ''} {s.game_mode === 'infinite' ? '∞' : ''}
                  </Text>
                  <Text
                    style={[
                      styles.sessionScore,
                      {
                        color:
                          s.total_correct / Math.max(1, s.total_correct + s.total_incorrect) >= 0.8
                            ? COLORS.green
                            : COLORS.orange,
                      },
                    ]}
                  >
                    {s.correct_first_try}/{s.effective_deck_size}
                  </Text>
                  <Text style={styles.sessionStreak}>🔥 {s.longest_streak}</Text>
                </View>
              ))}
            </View>
          )}

          {!stats?.totalSessions && (
            <Text style={styles.emptyText}>
              No data yet. Play some games and come back to see progress!
            </Text>
          )}
        </ScrollView>
      )}
    </Animated.View>
  );
}

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={[styles.statCard, { borderTopColor: color }]}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function AccuracyChart({
  data,
  width,
  height,
}: {
  data: DailyAccuracy[];
  width: number;
  height: number;
}) {
  if (data.length === 0) return null;

  const padding = { top: 10, bottom: 25, left: 35, right: 10 };
  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;

  const maxVal = 100;
  const points = data.map((d, i) => ({
    x: padding.left + (i / Math.max(1, data.length - 1)) * plotW,
    y: padding.top + plotH - (d.accuracy / maxVal) * plotH,
    label: d.date.slice(5),
    value: d.accuracy,
  }));

  return (
    <Svg width={width} height={height}>
      {[0, 25, 50, 75, 100].map((tick) => {
        const y = padding.top + plotH - (tick / maxVal) * plotH;
        return (
          <G key={tick}>
            <Line x1={padding.left} y1={y} x2={width - padding.right} y2={y} stroke={COLORS.cardBorder} strokeWidth={1} />
            <SvgText x={padding.left - 5} y={y + 4} fontSize={9} fill={COLORS.textLight} textAnchor="end">
              {tick}%
            </SvgText>
          </G>
        );
      })}
      {points.map((p, i) => {
        if (i === 0) return null;
        const prev = points[i - 1];
        return (
          <Line
            key={`l${i}`}
            x1={prev.x}
            y1={prev.y}
            x2={p.x}
            y2={p.y}
            stroke={COLORS.green}
            strokeWidth={2}
          />
        );
      })}
      {points.map((p, i) => (
        <G key={`p${i}`}>
          <Circle cx={p.x} cy={p.y} r={4} fill={COLORS.green} />
          {data.length <= 14 && (
            <SvgText x={p.x} y={height - 5} fontSize={8} fill={COLORS.textLight} textAnchor="middle">
              {p.label}
            </SvgText>
          )}
        </G>
      ))}
    </Svg>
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
  exportText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.orange,
    fontWeight: '700',
  },
  filterRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
    marginBottom: SPACING.md,
    justifyContent: 'center',
  },
  filterChip: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.round,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
  },
  filterActive: {
    borderColor: COLORS.blue,
    backgroundColor: COLORS.blue,
  },
  filterText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    color: COLORS.textLight,
  },
  filterTextActive: {
    color: COLORS.textInverse,
  },
  content: {
    gap: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  statsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.md,
    padding: SPACING.sm,
    alignItems: 'center',
    borderTopWidth: 3,
  },
  statValue: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: FONT_SIZE.xs - 1,
    color: COLORS.textLight,
    fontWeight: '600',
    textTransform: 'uppercase',
    marginTop: 2,
  },
  chartCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
  },
  chartTitle: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  masteryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  masteryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.backgroundAlt,
    paddingVertical: 4,
    paddingHorizontal: SPACING.sm,
    borderRadius: BORDER_RADIUS.sm,
  },
  masteryDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  masteryId: {
    fontSize: FONT_SIZE.xs - 1,
    color: COLORS.text,
    fontWeight: '600',
    maxWidth: 60,
  },
  masteryPct: {
    fontSize: FONT_SIZE.xs - 1,
    fontWeight: '800',
    color: COLORS.textLight,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.xs + 2,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.backgroundAlt,
    gap: SPACING.sm,
  },
  sessionDate: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textLight,
    fontWeight: '600',
    width: 75,
  },
  sessionMeta: {
    flex: 1,
    fontSize: FONT_SIZE.xs,
    color: COLORS.text,
    fontWeight: '600',
  },
  sessionScore: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '900',
  },
  sessionStreak: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    color: COLORS.orange,
  },
  emptyText: {
    textAlign: 'center',
    color: COLORS.textLight,
    fontSize: FONT_SIZE.sm,
    marginTop: SPACING.xl,
  },
});
