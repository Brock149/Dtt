import 'react-native-reanimated';
import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import * as ScreenOrientation from 'expo-screen-orientation';
import { COLORS } from '../constants/theme';
import { useAuthStore } from '../stores/authStore';
import { useProfileStore } from '../stores/profileStore';
import { startMetricsSyncListener } from '../utils/sync';

function isRewardPreviewUrl(url: string | null): boolean {
  return !!url && url.includes('reward-preview');
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { session, loading, initialized, initialize, isGuest } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();
  const [devPreviewUrl, setDevPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized]);

  useEffect(() => {
    if (!__DEV__) return;
    let alive = true;
    Linking.getInitialURL().then((url) => {
      if (alive && isRewardPreviewUrl(url)) setDevPreviewUrl(url);
    });
    const sub = Linking.addEventListener('url', ({ url }) => {
      if (isRewardPreviewUrl(url)) setDevPreviewUrl(url);
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!initialized) return;
    const inAuth = segments[0] === 'auth';
    const inDevPreview =
      __DEV__ && (segments[0] === 'reward-preview' || isRewardPreviewUrl(devPreviewUrl));
    if (inDevPreview && segments[0] !== 'reward-preview' && devPreviewUrl) {
      const q = devPreviewUrl.includes('streak=')
        ? `?streak=${devPreviewUrl.split('streak=')[1]?.split(/[&#]/)[0] ?? '5'}`
        : '?streak=5';
      router.replace(`/reward-preview${q}` as never);
      return;
    }
    // Guest marketing play may use home / game / results without a session.
    if (!session && !isGuest && !inAuth && !inDevPreview) {
      router.replace('/auth/login');
    } else if (session && inAuth) {
      router.replace('/');
    }
  }, [session, isGuest, initialized, segments, devPreviewUrl]);

  const ensureProfile = useProfileStore((s) => s.ensureProfile);

  useEffect(() => {
    if (session?.user?.id) {
      ensureProfile(session.user.email);
    }
  }, [session?.user?.id]);

  if (!initialized || loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={COLORS.orange} />
      </View>
    );
  }

  return <>{children}</>;
}

export default function RootLayout() {
  useEffect(() => {
    ScreenOrientation.lockAsync(
      ScreenOrientation.OrientationLock.LANDSCAPE
    );
  }, []);

  useEffect(() => startMetricsSyncListener(), []);

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style="dark" hidden />
      <AuthGate>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: COLORS.background },
            animation: 'slide_from_right',
          }}
        />
      </AuthGate>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
});
