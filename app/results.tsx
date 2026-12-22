import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { COLORS, SPACING, FONT_SIZE, BORDER_RADIUS } from '../constants/theme';
import { useAuthStore } from '../stores/authStore';
import { useGameStore } from '../stores/gameStore';
import { GUEST_LOCKED_CONFIG, GUEST_PRESET_NAME } from '../constants/guestPlay';
import { StandardRewardOverlay } from '../components/rewards/StandardRewardOverlay';
import { JumpJoyWarmup } from '../components/rewards/JumpJoyWarmup';
import { playRewardFeedback } from '../utils/rewards';
import { playFinaleParty } from '../utils/sound';
import { makeSessionFinalePlan } from '../utils/rewardFinale';

function getStars(correctFirstTry: number, total: number): number {
  const ratio = correctFirstTry / total;
  if (ratio >= 0.9) return 3;
  if (ratio >= 0.6) return 2;
  return 1;
}

export default function ResultsScreen() {
  const router = useRouter();
  const { height: screenH } = useWindowDimensions();
  const { isGuest } = useAuthStore();
  const {
    numberOfPairs, effectiveDeckSize, attempts, correctFirstTry,
    totalCorrect, totalIncorrect, longestStreak, gameMode,
    startGame, resetGame, applyLockedConfig, setProfileId, setActivePreset,
    sessionFinalePlayed,
  } = useGameStore();
  const [showFinale, setShowFinale] = useState(
    () => !useGameStore.getState().sessionFinalePlayed
  );
  const finalePlanRef = useRef(makeSessionFinalePlan());
  const finalePlan = finalePlanRef.current;

  const deckSize = gameMode === 'infinite' ? totalCorrect + totalIncorrect : (effectiveDeckSize || numberOfPairs);
  const stars = gameMode === 'infinite'
    ? getStars(totalCorrect, totalCorrect + totalIncorrect)
    : getStars(correctFirstTry, deckSize);
  const compact = screenH < 500;

  useEffect(() => {
    if (sessionFinalePlayed) return;
    void playRewardFeedback(finalePlan);
    void playFinaleParty();
  }, [finalePlan, sessionFinalePlayed]);

  const handlePlayAgain = () => {
    if (isGuest) {
      applyLockedConfig(GUEST_LOCKED_CONFIG);
      setProfileId(null);
      setActivePreset(null, GUEST_PRESET_NAME);
    }
    startGame();
    router.replace('/game');
  };

  const handleHome = () => {
    resetGame();
    router.replace('/');
  };

  const goSignIn = () => {
    resetGame();
    router.push('/auth/login');
  };

  const goSignUp = () => {
    resetGame();
    router.push('/auth/register');
  };

  return (
    <View style={styles.root}>
    {!sessionFinalePlayed && <JumpJoyWarmup />}
    {showFinale && !sessionFinalePlayed ? (
      <StandardRewardOverlay
        plan={finalePlan}
        onDismiss={() => setShowFinale(false)}
        onSkip={() => setShowFinale(false)}
      />
    ) : (
    <ScrollView
      contentContainerStyle={[styles.container, { minHeight: screenH }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Left: celebration */}
      <View style={styles.left}>
        <View style={styles.starsRow}>
          {[1, 2, 3].map((i) => (
            <Text
              key={i}
              style={[
                styles.star,
                { fontSize: compact ? 32 : 52 },
                i <= stars ? styles.starEarned : styles.starEmpty,
              ]}
            >
              ⭐
            </Text>
          ))}
        </View>

        <Text style={[styles.title, compact && { fontSize: FONT_SIZE.lg }]}>
          {stars === 3 ? 'Amazing!' : stars === 2 ? 'Great Job!' : 'Good Try!'}
        </Text>
        <Text style={[styles.subtitle, compact && { fontSize: FONT_SIZE.sm }]}>Round Complete 🎉</Text>
      </View>

      {/* Right: stats + buttons */}
      <View style={styles.right}>
        <View style={[styles.statsCard, compact && { paddingVertical: SPACING.xs, paddingHorizontal: SPACING.md }]}>
          {gameMode === 'infinite' ? (
            <>
              <StatRow label="Correct" value={`${totalCorrect}`} color={COLORS.green} />
              <View style={styles.divider} />
              <StatRow label="Incorrect" value={`${totalIncorrect}`} color={COLORS.coral} />
              <View style={styles.divider} />
              <StatRow label="Best Streak" value={`🔥 ${longestStreak}`} color={COLORS.orange} />
            </>
          ) : (
            <>
              <StatRow label="Pairs Matched" value={`${deckSize}`} />
              <View style={styles.divider} />
              <StatRow label="Total Attempts" value={`${attempts}`} />
              <View style={styles.divider} />
              <StatRow label="First Try" value={`${correctFirstTry}/${deckSize}`} color={COLORS.green} />
            </>
          )}
        </View>

        <View style={[styles.buttons, compact && { gap: SPACING.xs }]}>
          <Pressable
            style={({ pressed }) => [styles.btn, compact && { paddingVertical: SPACING.sm - 2 }, { backgroundColor: COLORS.orange }, pressed && styles.btnPressed]}
            onPress={handlePlayAgain}
          >
            <Text style={styles.btnText}>🔄 Play Again</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.btn, compact && { paddingVertical: SPACING.sm - 2 }, { backgroundColor: COLORS.purple }, pressed && styles.btnPressed]}
            onPress={handleHome}
          >
            <Text style={styles.btnText}>🏠 Home</Text>
          </Pressable>
          {isGuest && (
            <>
              <Text style={styles.guestPitch}>
                Sign up or sign in to track data or add custom cards
              </Text>
              <View style={styles.btnRow}>
                <Pressable
                  style={({ pressed }) => [
                    styles.btn,
                    styles.btnHalf,
                    compact && { paddingVertical: SPACING.sm - 2 },
                    { backgroundColor: COLORS.blue },
                    pressed && styles.btnPressed,
                  ]}
                  onPress={goSignUp}
                >
                  <Text style={styles.btnText}>Sign Up</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [
                    styles.btn,
                    styles.btnHalf,
                    compact && { paddingVertical: SPACING.sm - 2 },
                    { backgroundColor: COLORS.blueDark },
                    pressed && styles.btnPressed,
                  ]}
                  onPress={goSignIn}
                >
                  <Text style={styles.btnText}>Sign In</Text>
                </Pressable>
              </View>
            </>
          )}
          <Text style={styles.credits}>
            Party Arcade: Pal Squad (AI concept art, illustrator TBD). FX: Noto Animated Emoji © Google (CC BY 4.0) + LottieFiles Simple License.
          </Text>
        </View>
      </View>
    </ScrollView>
    )}
    </View>
  );
}

function StatRow({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={statStyles.row}>
      <Text style={statStyles.label}>{label}</Text>
      <Text style={[statStyles.value, color ? { color } : undefined]}>{value}</Text>
    </View>
  );
}

const statStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.xs + 2,
  },
  label: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textLight,
    fontWeight: '600',
  },
  value: {
    fontSize: FONT_SIZE.md,
    fontWeight: '900',
    color: COLORS.text,
  },
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  container: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.background,
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  left: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starsRow: {
    flexDirection: 'row',
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  star: {},
  starEarned: { opacity: 1 },
  starEmpty: { opacity: 0.2 },
  title: {
    fontSize: FONT_SIZE.xxl,
    fontWeight: '900',
    color: COLORS.orange,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textLight,
    textAlign: 'center',
    marginTop: SPACING.xs,
    fontWeight: '700',
  },
  right: {
    flex: 1,
    justifyContent: 'center',
    paddingLeft: SPACING.lg,
    gap: SPACING.md,
  },
  statsCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderWidth: 2,
    borderColor: COLORS.yellowLight,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.backgroundAlt,
  },
  buttons: {
    gap: SPACING.sm,
  },
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.sm + 2,
    borderRadius: BORDER_RADIUS.lg,
    elevation: 3,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  btnHalf: {
    flex: 1,
  },
  btnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  btnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  btnText: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '800',
    color: COLORS.textInverse,
  },
  guestPitch: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textLight,
    textAlign: 'center',
    fontWeight: '600',
    marginTop: SPACING.xs,
  },
  credits: {
    fontSize: 10,
    color: COLORS.textLight,
    textAlign: 'center',
    marginTop: SPACING.xs,
    lineHeight: 14,
  },
});
