/**
 * __DEV__ only — landscape reward moments with real EdgeFire + Pal Squad.
 * Open: dtt-match://reward-preview?streak=5
 */
import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, Redirect } from 'expo-router';
import { ZOOM_FACE } from '../assets/rewards/cast';
import { EdgeFire } from '../components/rewards/EdgeFire';
import { PartyMeter } from '../components/rewards/PartyMeter';
import { FeedbackOverlay } from '../components/FeedbackOverlay';
import { planReward, PARTY_METER_CAPACITY } from '../utils/rewardEngine';
import { COLORS } from '../constants/theme';

export default function RewardPreviewScreen() {
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ streak?: string }>();
  const streak = Math.max(1, parseInt(String(params.streak ?? '5'), 10) || 5);
  const fireLevel: 0 | 1 | 2 | 3 =
    streak >= 10 ? 3 : streak >= 5 ? 2 : streak >= 3 ? 1 : 0;

  const plan = useMemo(
    () =>
      planReward({
        outcome: 'independent_correct',
        streakAfter: streak,
        tokensBefore: Math.min(streak - 1, PARTY_METER_CAPACITY - 2),
        lastTwo: [],
        random: () => 0.35,
      }),
    [streak]
  );

  const holdPlan = useMemo(
    () => ({
      ...plan,
      durationMs: 120_000,
      edgeFire: fireLevel > 0,
      edgeFireLevel: fireLevel,
    }),
    [plan, fireLevel]
  );

  if (!__DEV__) {
    return <Redirect href="/" />;
  }

  const hudTop = 8;
  const hudHeight = 52;
  const playTop = hudTop + hudHeight;

  return (
    <View style={styles.root}>
      <View style={[styles.hud, { top: hudTop, height: hudHeight }]} pointerEvents="none">
        <View>
          <Text style={styles.hudLabel}>⭐ Party meter</Text>
          <PartyMeter filled={Math.min(streak, 9)} trackWidth={Math.min(width * 0.38, 260)} />
        </View>
        <View style={styles.hudRight}>
          {streak >= 3 && (
            <View style={styles.streakPill}>
              <Image source={ZOOM_FACE} style={styles.face} />
              <Text style={styles.streakText}>x{streak}</Text>
            </View>
          )}
          <Text style={styles.count}>{Math.min(streak, 9)} of 10</Text>
        </View>
      </View>

      <EdgeFire level={fireLevel} topInset={playTop} />

      <View style={[styles.play, { marginTop: playTop, height: height - playTop - 8 }]}>
        <View style={[styles.deck, { width: width * 0.22 }]}>
          <Text style={styles.deckLabel}>Draw Pile</Text>
          <View style={styles.drawCard}>
            <Text style={{ fontSize: 28 }}>🍎</Text>
          </View>
        </View>
        <View style={styles.grid}>
          {Array.from({ length: 6 }).map((_, i) => (
            <View key={i} style={styles.card} />
          ))}
        </View>
      </View>

      <FeedbackOverlay plan={holdPlan} onDismiss={() => {}} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  hud: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255,243,224,0.96)',
    borderBottomWidth: 2,
    borderBottomColor: '#ccc',
  },
  hudLabel: {
    fontSize: 11,
    fontWeight: '900',
    color: '#1B4332',
    marginBottom: 2,
  },
  hudRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E76F51',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FFF',
  },
  face: { width: 22, height: 22, borderRadius: 11 },
  streakText: { color: '#FFF', fontWeight: '900', fontSize: 14 },
  count: { fontWeight: '800', color: '#1B4332' },
  play: {
    flexDirection: 'row',
  },
  deck: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFE0B2',
  },
  deckLabel: {
    fontWeight: '800',
    color: '#1B4332',
    marginBottom: 8,
  },
  drawCard: {
    width: 90,
    height: 117,
    backgroundColor: '#fff',
    borderWidth: 3,
    borderColor: '#E76F51',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 8,
  },
  card: {
    width: 72,
    height: 94,
    backgroundColor: '#fff',
    borderWidth: 3,
    borderColor: '#E76F51',
    borderRadius: 10,
  },
});
