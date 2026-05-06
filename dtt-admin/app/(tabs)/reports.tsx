import { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path, Line, Text as SvgText, Circle, G } from 'react-native-svg';
import { useAuthStore } from '../../stores/authStore';
import {
  useAdminStore,
  ClientProfile,
  SessionSeriesItem,
  CardAccuracyItem,
} from '../../stores/adminStore';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function msToSec(ms: number | null | undefined): string {
  if (!ms) return '—';
  return `${(ms / 1000).toFixed(2)}s`;
}

function secToMin(sec: number | null | undefined): string {
  if (!sec) return '—';
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  const mo = d.getMonth() + 1;
  const dy = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${mo}/${dy} ${hh}:${mm}`;
}

function fmtDateShort(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

// ─── SVG Line Chart ───────────────────────────────────────────────────────────

const CHART_H = 190;
const M = { top: 20, right: 20, bottom: 38, left: 48 };

interface ChartPoint {
  x: number;
  y: number;
  label?: string;
}

interface ChartSeries {
  points: ChartPoint[];
  color: string;
  dashed?: boolean;
}

function LineChart({
  series,
  chartWidth,
  yMax = 100,
  yMin = 0,
  formatY = (v: number) => `${v}`,
  gridCount = 5,
}: {
  series: ChartSeries[];
  chartWidth: number;
  yMax?: number;
  yMin?: number;
  formatY?: (v: number) => string;
  gridCount?: number;
}) {
  const innerW = chartWidth - M.left - M.right;
  const innerH = CHART_H - M.top - M.bottom;
  const hasData = series.some((s) => s.points.length > 0);

  if (!hasData) {
    return <Text style={chartStyles.noData}>Insufficient data to plot.</Text>;
  }

  // Use the maximum x VALUE (not array length) so filtered series with gaps
  // in session indices still plot at the correct proportional position.
  const allX = series.flatMap((s) => s.points.map((p) => p.x));
  const maxX = allX.length > 0 ? Math.max(...allX) : 0;
  const xScale = (x: number) => (maxX === 0 ? innerW / 2 : (x / maxX) * innerW);

  const yRange = yMax - yMin || 1;
  const yScale = (v: number) => innerH - ((v - yMin) / yRange) * innerH;

  const gridVals = Array.from(
    { length: gridCount },
    (_, i) => yMin + (yRange / (gridCount - 1)) * i,
  );

  const firstSeries = series.find((s) => s.points.length > 0);
  const pts0 = firstSeries?.points ?? [];
  const n = pts0.length;
  const labelIdxs =
    n <= 5
      ? pts0.map((_, i) => i)
      : [0, Math.floor(n / 4), Math.floor(n / 2), Math.floor((3 * n) / 4), n - 1];

  return (
    <Svg width={chartWidth} height={CHART_H}>
      <G x={M.left} y={M.top}>
        {/* Grid lines */}
        {gridVals.map((v, gi) => {
          const y = yScale(v);
          return (
            <G key={gi}>
              <Line
                x1={0}
                y1={y}
                x2={innerW}
                y2={y}
                stroke="#CBD5E1"
                strokeWidth={0.5}
                strokeDasharray={gi === 0 ? undefined : '4,3'}
              />
              <SvgText x={-6} y={y + 4} textAnchor="end" fontSize={9} fill="#94A3B8">
                {formatY(v)}
              </SvgText>
            </G>
          );
        })}

        {/* Axes */}
        <Line x1={0} y1={0} x2={0} y2={innerH} stroke="#94A3B8" strokeWidth={1} />
        <Line x1={0} y1={innerH} x2={innerW} y2={innerH} stroke="#94A3B8" strokeWidth={1} />

        {/* Series */}
        {series.map((s, si) => {
          if (!s.points.length) return null;
          const mapped = s.points.map((p) => ({ px: xScale(p.x), py: yScale(p.y) }));
          const pathD = mapped
            .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.px.toFixed(1)},${p.py.toFixed(1)}`)
            .join(' ');
          return (
            <G key={si}>
              <Path
                d={pathD}
                fill="none"
                stroke={s.color}
                strokeWidth={1.5}
                strokeDasharray={s.dashed ? '5,3' : undefined}
              />
              {mapped.map((p, i) => (
                <Circle key={i} cx={p.px} cy={p.py} r={2.5} fill={s.color} />
              ))}
            </G>
          );
        })}

        {/* X-axis labels — positioned by the point's actual x value, not array index */}
        {labelIdxs.map((i) => (
          <SvgText
            key={i}
            x={xScale(pts0[i]?.x ?? i)}
            y={innerH + 14}
            textAnchor="middle"
            fontSize={9}
            fill="#64748B"
          >
            {pts0[i]?.label ?? `S${i + 1}`}
          </SvgText>
        ))}
      </G>
    </Svg>
  );
}

const chartStyles = StyleSheet.create({
  noData: { fontSize: 11, color: '#94A3B8', fontStyle: 'italic', paddingVertical: 8 },
});

// ─── Report Section ───────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={secStyles.wrap}>
      <View style={secStyles.header}>
        <Text style={secStyles.title}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

const secStyles = StyleSheet.create({
  wrap: { gap: 6 },
  header: {
    borderBottomWidth: 1.5,
    borderBottomColor: '#1E293B',
    paddingBottom: 3,
  },
  title: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1E293B',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
});

// ─── Key-Value Row ────────────────────────────────────────────────────────────

function KVRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={kvStyles.row}>
      <Text style={kvStyles.label}>{label}</Text>
      <Text style={kvStyles.value}>{value}</Text>
    </View>
  );
}

const kvStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  label: { fontSize: 12, color: '#64748B', flex: 1 },
  value: { fontSize: 12, fontWeight: '600', color: '#1E293B', textAlign: 'right' },
});

// ─── Table Helpers ────────────────────────────────────────────────────────────

const T = StyleSheet.create({
  table: { borderWidth: 1, borderColor: '#CBD5E1' },
  head: { backgroundColor: '#F8FAFC' },
  row: {
    flexDirection: 'row',
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  alt: { backgroundColor: '#F8FAFC' },
  cell: { flex: 1, fontSize: 11, color: '#1E293B' },
  cellHead: {
    flex: 1,
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  cellBold: { fontWeight: '700' },
  cellMuted: { color: '#94A3B8' },
});

// ─── Session Log Row ──────────────────────────────────────────────────────────

function SessionLogRow({ s, idx }: { s: SessionSeriesItem; idx: number }) {
  const modLabel = `${s.num_pairs}p${s.messy ? ' M' : ''}${s.shuffle_mode ? ' Sh' : ''}`;
  return (
    <View style={[T.row, idx % 2 === 1 && T.alt]}>
      <Text style={[T.cell, { flex: 2, fontSize: 10 }]}>{fmtDate(s.started_at)}</Text>
      <Text style={[T.cell, { fontSize: 10 }]}>{modLabel}</Text>
      <Text style={[T.cell, T.cellBold, { fontSize: 10 }]}>{s.accuracy}%</Text>
      <Text style={[T.cell, { fontSize: 10 }]}>
        {s.correct_first_try}/{s.total_correct}
      </Text>
      <Text style={[T.cell, { fontSize: 10 }]}>{secToMin(s.duration_seconds)}</Text>
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

const DAY_OPTIONS = [7, 30, 90];

export default function ReportsScreen() {
  const { profile } = useAuthStore();
  const {
    clients,
    fetchClients,
    clientReport,
    sessionSeries,
    cardAccuracy,
    arrayBreakdown,
    messyBreakdown,
    fetchClientReport,
    loadingReport,
  } = useAdminStore();

  const [selectedClient, setSelectedClient] = useState<ClientProfile | null>(null);
  const [days, setDays] = useState(30);
  const [refreshing, setRefreshing] = useState(false);
  const { width } = useWindowDimensions();
  const chartWidth = width - 32;

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    if (profile?.id) await fetchClients(profile.id);
    if (selectedClient) await fetchClientReport(selectedClient.id, days);
    setRefreshing(false);
  }, [profile?.id, selectedClient?.id, days]);

  useEffect(() => {
    if (profile?.id) fetchClients(profile.id);
  }, [profile?.id]);

  useEffect(() => {
    if (selectedClient) fetchClientReport(selectedClient.id, days);
  }, [selectedClient?.id, days]);

  const report = clientReport;

  // Chart data: accuracy series
  const accPoints: ChartPoint[] = sessionSeries.map((s, i) => ({
    x: i,
    y: s.accuracy,
    label: fmtDateShort(s.started_at),
  }));

  // Chart data: response times (seconds)
  const correctRespPts: ChartPoint[] = sessionSeries
    .map((s, i) => ({
      x: i,
      y: (s.avg_response_correct_ms ?? 0) / 1000,
      label: `S${i + 1}`,
    }))
    .filter((p) => p.y > 0);

  const incorrectRespPts: ChartPoint[] = sessionSeries
    .map((s, i) => ({
      x: i,
      y: (s.avg_response_incorrect_ms ?? 0) / 1000,
      label: `S${i + 1}`,
    }))
    .filter((p) => p.y > 0);

  const maxResp = Math.max(
    ...correctRespPts.map((p) => p.y),
    ...incorrectRespPts.map((p) => p.y),
    1,
  );

  const generatedAt = new Date().toLocaleString();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
    >
      {/* ── Client selector ──────────────────────────────────── */}
      <View style={styles.controlRow}>
        <Text style={styles.controlLabel}>CLIENT</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
          {clients.map((c) => (
            <TouchableOpacity
              key={c.id}
              style={[styles.tab, selectedClient?.id === c.id && styles.tabActive]}
              onPress={() => setSelectedClient(c)}
            >
              <Text
                style={[styles.tabText, selectedClient?.id === c.id && styles.tabTextActive]}
              >
                {c.name}
              </Text>
            </TouchableOpacity>
          ))}
          {clients.length === 0 && <Text style={styles.muted}>No clients.</Text>}
        </ScrollView>
      </View>

      {/* ── Period selector ──────────────────────────────────── */}
      {selectedClient && (
        <View style={styles.controlRow}>
          <Text style={styles.controlLabel}>PERIOD</Text>
          {DAY_OPTIONS.map((d) => (
            <TouchableOpacity
              key={d}
              style={[styles.tab, days === d && styles.tabActive]}
              onPress={() => setDays(d)}
            >
              <Text style={[styles.tabText, days === d && styles.tabTextActive]}>
                {d}d
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {!selectedClient && clients.length > 0 && (
        <Text style={styles.muted}>Select a client to generate report.</Text>
      )}

      {selectedClient && loadingReport && (
        <ActivityIndicator style={{ marginTop: 32 }} color="#1E293B" />
      )}

      {selectedClient && !loadingReport && (
        <>
          {/* ── Report header ─────────────────────────────────── */}
          <View style={styles.reportHeader}>
            <Text style={styles.reportTitle}>CLINICAL DATA REPORT</Text>
            <Text style={styles.reportMeta}>Client: {selectedClient.name}</Text>
            <Text style={styles.reportMeta}>
              Period: Last {days} days{'\u2003'}|{'\u2003'}Generated: {generatedAt}
            </Text>
            <Text style={styles.reportNote}>
              Accuracy definition (ABA DTT standard): correct on the first press only. A card
              is scored as incorrect if any retry was required, even if the correct match was
              eventually made.
            </Text>
          </View>

          {!report || report.sessions === 0 ? (
            <Text style={styles.muted}>No sessions recorded in the selected period.</Text>
          ) : (
            <>
              {/* ── 1. Summary ──────────────────────────────────── */}
              <Section title="1. Summary Statistics">
                <KVRow label="Total Sessions" value={String(report.sessions)} />
                <KVRow label="Total Cards Played" value={String(report.totalCardsPlayed)} />
                <KVRow
                  label="First-Try Correct"
                  value={`${report.correctFirstTry}  (${report.accuracy}%)`}
                />
                <KVRow
                  label="Error Trials (retry required)"
                  value={`${report.incorrectTrials}  (${report.errorRate}%)`}
                />
                <KVRow
                  label="Raw Incorrect Presses"
                  value={String(report.totalIncorrectPresses)}
                />
                <KVRow label="Best Streak" value={String(report.bestStreak)} />
                <KVRow label="Avg Streak" value={String(report.avgStreak)} />
                <KVRow
                  label="Avg Correct Response Time"
                  value={msToSec(report.avgCorrectResponseMs)}
                />
                <KVRow
                  label="Avg Incorrect Response Time"
                  value={msToSec(report.avgIncorrectResponseMs)}
                />
                <KVRow label="Avg Session Duration" value={secToMin(report.avgSessionDurationSec)} />
                <KVRow
                  label="Sessions w/ Messy Mode"
                  value={`${report.messySessions} / ${report.sessions}`}
                />
                <KVRow
                  label="Sessions w/ Shuffle"
                  value={`${report.shuffleSessions} / ${report.sessions}`}
                />
              </Section>

              {/* ── 2. Accuracy trend ────────────────────────────── */}
              <Section title="2. Accuracy Over Time (%) — chronological by session">
                {accPoints.length < 2 ? (
                  <Text style={chartStyles.noData}>
                    Need at least 2 sessions to plot trend.
                  </Text>
                ) : (
                  <LineChart
                    series={[{ points: accPoints, color: '#1E293B' }]}
                    chartWidth={chartWidth}
                    yMax={100}
                    yMin={0}
                    formatY={(v) => `${v}%`}
                  />
                )}
              </Section>

              {/* ── 3. Response time trend ───────────────────────── */}
              <Section title="3. Response Time (s) — correct vs. incorrect per session">
                {correctRespPts.length < 2 && incorrectRespPts.length < 2 ? (
                  <Text style={chartStyles.noData}>
                    Insufficient response time data to plot.
                  </Text>
                ) : (
                  <>
                    <View style={styles.legendRow}>
                      <View style={[styles.legendSwatch, { backgroundColor: '#1E293B' }]} />
                      <Text style={styles.legendLabel}>Correct response</Text>
                      <View style={[styles.legendSwatch, { backgroundColor: '#94A3B8' }]} />
                      <Text style={styles.legendLabel}>Incorrect response (dashed)</Text>
                    </View>
                    <LineChart
                      series={[
                        { points: correctRespPts, color: '#1E293B' },
                        { points: incorrectRespPts, color: '#94A3B8', dashed: true },
                      ]}
                      chartWidth={chartWidth}
                      yMax={Math.ceil(maxResp * 1.1) || 5}
                      yMin={0}
                      formatY={(v) => `${v.toFixed(1)}s`}
                    />
                  </>
                )}
              </Section>

              {/* ── 4. Array size breakdown ──────────────────────── */}
              <Section title="4. Breakdown by Array Size (# stimulus pairs)">
                {arrayBreakdown.length === 0 ? (
                  <Text style={chartStyles.noData}>No breakdown data available.</Text>
                ) : (
                  <View style={T.table}>
                    <View style={[T.row, T.head]}>
                      <Text style={T.cellHead}>Pairs</Text>
                      <Text style={T.cellHead}>N sessions</Text>
                      <Text style={T.cellHead}>Accuracy%</Text>
                      <Text style={T.cellHead}>Avg Resp</Text>
                      <Text style={T.cellHead}>Avg Streak</Text>
                    </View>
                    {arrayBreakdown.map((r, i) => (
                      <View key={r.num_pairs} style={[T.row, i % 2 === 1 && T.alt]}>
                        <Text style={T.cell}>{r.num_pairs}</Text>
                        <Text style={T.cell}>{r.sessions}</Text>
                        <Text style={[T.cell, T.cellBold]}>{r.avg_accuracy ?? '—'}%</Text>
                        <Text style={T.cell}>{msToSec(r.avg_correct_ms)}</Text>
                        <Text style={T.cell}>{r.avg_streak}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </Section>

              {/* ── 5. Display condition breakdown ───────────────── */}
              <Section title="5. Breakdown by Display Condition">
                {messyBreakdown.length === 0 ? (
                  <Text style={chartStyles.noData}>No breakdown data available.</Text>
                ) : (
                  <View style={T.table}>
                    <View style={[T.row, T.head]}>
                      <Text style={[T.cellHead, { flex: 2 }]}>Condition</Text>
                      <Text style={T.cellHead}>N sessions</Text>
                      <Text style={T.cellHead}>Accuracy%</Text>
                      <Text style={T.cellHead}>Avg Resp</Text>
                    </View>
                    {messyBreakdown.map((r, i) => (
                      <View key={i} style={[T.row, i % 2 === 1 && T.alt]}>
                        <Text style={[T.cell, { flex: 2 }]}>{r.messy ? 'Messy' : 'Normal'}</Text>
                        <Text style={T.cell}>{r.sessions}</Text>
                        <Text style={[T.cell, T.cellBold]}>{r.avg_accuracy ?? '—'}%</Text>
                        <Text style={T.cell}>{msToSec(r.avg_correct_ms)}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </Section>

              {/* ── 6. Card-level accuracy: worst first ──────────── */}
              <Section title="6. Struggling With — Worst to Best">
                {cardAccuracy.length === 0 ? (
                  <Text style={chartStyles.noData}>
                    No card data. Sessions must use a custom dataset.
                  </Text>
                ) : (
                  <View style={T.table}>
                    <View style={[T.row, T.head]}>
                      <Text style={[T.cellHead, { width: 22, flex: 0 }]}>#</Text>
                      <Text style={[T.cellHead, { flex: 2 }]}>Card</Text>
                      <Text style={T.cellHead}>Trials</Text>
                      <Text style={T.cellHead}>✓ 1st</Text>
                      <Text style={T.cellHead}>Errors</Text>
                      <Text style={T.cellHead}>Acc%</Text>
                      <Text style={T.cellHead}>Avg Resp</Text>
                    </View>
                    {cardAccuracy.slice(0, 15).map((r, i) => (
                      <View key={r.card_id ?? i} style={[T.row, i % 2 === 1 && T.alt]}>
                        <Text style={[T.cell, T.cellMuted, { width: 22, flex: 0, fontSize: 10 }]}>
                          {i + 1}
                        </Text>
                        <Text style={[T.cell, { flex: 2, fontSize: 11 }]} numberOfLines={1}>
                          {r.card_label ?? '—'}
                        </Text>
                        <Text style={T.cell}>{r.total_shown}</Text>
                        <Text style={T.cell}>{r.correct}</Text>
                        <Text style={T.cell}>{r.incorrect}</Text>
                        <Text style={[T.cell, T.cellBold, { color: r.accuracy < 50 ? '#EF4444' : r.accuracy < 80 ? '#F59E0B' : '#10B981' }]}>
                          {r.accuracy}%
                        </Text>
                        <Text style={T.cell}>{msToSec(r.avg_response_ms)}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </Section>

              {/* ── 7. Card-level accuracy: best first ───────────── */}
              <Section title="7. Strongest Cards — Best to Worst">
                {cardAccuracy.length === 0 ? (
                  <Text style={chartStyles.noData}>
                    No card data. Sessions must use a custom dataset.
                  </Text>
                ) : (
                  <View style={T.table}>
                    <View style={[T.row, T.head]}>
                      <Text style={[T.cellHead, { width: 22, flex: 0 }]}>#</Text>
                      <Text style={[T.cellHead, { flex: 2 }]}>Card</Text>
                      <Text style={T.cellHead}>Trials</Text>
                      <Text style={T.cellHead}>✓ 1st</Text>
                      <Text style={T.cellHead}>Errors</Text>
                      <Text style={T.cellHead}>Acc%</Text>
                      <Text style={T.cellHead}>Avg Resp</Text>
                    </View>
                    {[...cardAccuracy].reverse().slice(0, 15).map((r, i) => (
                      <View key={r.card_id ?? i} style={[T.row, i % 2 === 1 && T.alt]}>
                        <Text style={[T.cell, T.cellMuted, { width: 22, flex: 0, fontSize: 10 }]}>
                          {i + 1}
                        </Text>
                        <Text style={[T.cell, { flex: 2, fontSize: 11 }]} numberOfLines={1}>
                          {r.card_label ?? '—'}
                        </Text>
                        <Text style={T.cell}>{r.total_shown}</Text>
                        <Text style={T.cell}>{r.correct}</Text>
                        <Text style={T.cell}>{r.incorrect}</Text>
                        <Text style={[T.cell, T.cellBold, { color: r.accuracy < 50 ? '#EF4444' : r.accuracy < 80 ? '#F59E0B' : '#10B981' }]}>
                          {r.accuracy}%
                        </Text>
                        <Text style={T.cell}>{msToSec(r.avg_response_ms)}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </Section>

              {/* ── 8. Session log ───────────────────────────────── */}
              <Section title={`8. Session Log — ${sessionSeries.length} total (most recent first)`}>
                <Text style={styles.tableNote}>
                  Config: [pairs]p  M=Messy  Sh=Shuffle  |  1st/Total = first-try correct /
                  cards played
                </Text>
                {sessionSeries.length === 0 ? (
                  <Text style={chartStyles.noData}>No sessions in this period.</Text>
                ) : (
                  <View style={T.table}>
                    <View style={[T.row, T.head]}>
                      <Text style={[T.cellHead, { flex: 2, fontSize: 10 }]}>Date/Time</Text>
                      <Text style={[T.cellHead, { fontSize: 10 }]}>Config</Text>
                      <Text style={[T.cellHead, { fontSize: 10 }]}>Acc%</Text>
                      <Text style={[T.cellHead, { fontSize: 10 }]}>1st/Total</Text>
                      <Text style={[T.cellHead, { fontSize: 10 }]}>Duration</Text>
                    </View>
                    {[...sessionSeries].reverse().map((s, i) => (
                      <SessionLogRow key={s.id} s={s} idx={i} />
                    ))}
                  </View>
                )}
              </Section>
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 16, gap: 20, paddingBottom: 64 },

  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  controlLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.8,
    minWidth: 50,
  },
  tab: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 3,
    marginRight: 4,
  },
  tabActive: { borderColor: '#1E293B', backgroundColor: '#1E293B' },
  tabText: { fontSize: 12, color: '#64748B' },
  tabTextActive: { color: '#FFFFFF', fontWeight: '600' },

  muted: { fontSize: 12, color: '#94A3B8', fontStyle: 'italic' },

  reportHeader: {
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 12,
    gap: 4,
  },
  reportTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E293B',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  reportMeta: { fontSize: 11, color: '#1E293B' },
  reportNote: {
    fontSize: 10,
    color: '#64748B',
    fontStyle: 'italic',
    marginTop: 4,
    lineHeight: 15,
  },

  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  legendSwatch: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { fontSize: 10, color: '#64748B', marginRight: 10 },

  tableNote: {
    fontSize: 10,
    color: '#94A3B8',
    fontStyle: 'italic',
    marginBottom: 4,
  },
});
