/**
 * __DEV__ only — landscape reward moments (milestone / Party Present).
 * Open: dtt-match://reward-preview?streak=5
 * Present: dtt-match://reward-preview?present=1
 */
import React, { useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, Redirect } from 'expo-router';
import { ZOOM_FACE } from '../assets/rewards/cast';
import type { CharacterId } from '../assets/rewards/castMeta';
import { rewardConfig } from '../assets/rewards/config';
import { EdgeFire } from '../components/rewards/EdgeFire';
import { PartyMeter } from '../components/rewards/PartyMeter';
import { StampRow, STAMP_ROW_HEIGHT } from '../components/rewards/StampRow';
import { FeedbackOverlay } from '../components/FeedbackOverlay';
import { planReward, PARTY_METER_CAPACITY } from '../utils/rewardEngine';
import { isStampRowComplete, mergeStamp } from '../utils/palStamps';
import { COLORS } from '../constants/theme';

export default function RewardPreviewScreen() {
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ streak?: string; present?: string }>();
  const wantPresent = params.present === '1' || params.present === 'true';
  const streak = Math.max(1, parseInt(String(params.streak ?? (wantPresent ? '2' : '5')), 10) || 5);
  /** Start with 3 unlocked so reveal is calm (not squad-complete chaos). */
  const [stamps, setStamps] = useState<CharacterId[]>(['zoom', 'pop', 'gigi']);
  const [stampAward] = useState<CharacterId>('boba');
  const [slamId, setSlamId] = useState<CharacterId | null>(null);

  const plan = useMemo(() => {
    const base = planReward({
      outcome: 'independent_correct',
      streakAfter: wantPresent ? 2 : streak,
      tokensBefore: wantPresent ? PARTY_METER_CAPACITY - 1 : Math.min(streak - 1, 4),
      lastTwo: [],
      random: () => 0.35,
    });
    return {
      ...base,
      durationMs: wantPresent ? 120_000 : 120_000,
    };
  }, [streak, wantPresent]);

  if (!__DEV__) {
    return <Redirect href="/" />;
  }

  const hudTop = 8;
  const hudHeight = 52;
  const playTop = hudTop + hudHeight;
  const playHeight = height - playTop - STAMP_ROW_HEIGHT - 4;
  const fireLevel =
    rewardConfig.edgeFire === 'off'
      ? 0
      : streak >= 10
        ? 3
        : streak >= 5
          ? 2
          : streak >= 3
            ? 1
            : 0;
  const rowComplete = wantPresent
    ? isStampRowComplete(mergeStamp(stamps, stampAward))
    : false;

  return (
    <View style={styles.root}>
      <View style={[styles.hud, { top: hudTop, height: hudHeight }]} pointerEvents="box-none">
        <View>
          <Text style={styles.hudLabel}>⭐ Party meter</Text>
          <PartyMeter
            filled={wantPresent ? 0 : Math.min(streak, 9)}
            trackWidth={Math.min(width * 0.38, 260)}
          />
        </View>
        <View style={styles.hudRight}>
          {streak >= 3 && !wantPresent && (
            <View style={styles.streakPill}>
              <Image source={ZOOM_FACE} style={styles.face} />
              <Text style={styles.streakText}>x{streak}</Text>
            </View>
          )}
          <Text style={styles.count}>
            {wantPresent ? 0 : Math.min(streak, 9)} of 10
          </Text>
        </View>
      </View>

      <EdgeFire level={fireLevel} topInset={playTop} mode={rewardConfig.edgeFire} />

      <View style={[styles.play, { marginTop: playTop, height: playHeight }]}>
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

      <View style={styles.stampDock} pointerEvents="none">
        <StampRow filled={stamps} slamId={slamId} />
      </View>

      <FeedbackOverlay
        plan={plan}
        onDismiss={() => {}}
        stampAward={wantPresent ? stampAward : null}
        stampRowComplete={rowComplete}
        onPresentOpened={() => {}}
        onStampLanded={(id) => {
          setStamps((s) => mergeStamp(s, id));
          setSlamId(id);
        }}
      />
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
  stampDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
  },
});
