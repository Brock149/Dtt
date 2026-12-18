import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuthStore } from '../stores/authStore';
import { colors } from '../constants/theme';

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { initialized, session, profile, needsOrgSetup } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!initialized) return;

    const inAuthGroup = segments[0] === 'auth';
    const inSetup = segments[0] === 'setup-profile';
    const inOrgSetup = segments[0] === 'setup-organization';

    if (!session) {
      if (!inAuthGroup) router.replace('/auth/login');
    } else if (!profile) {
      if (!inSetup) router.replace('/setup-profile');
    } else if (needsOrgSetup) {
      if (!inOrgSetup) router.replace('/setup-organization');
    } else if (inAuthGroup || inSetup || inOrgSetup) {
      router.replace('/(tabs)/clients');
    }
  }, [session, profile, needsOrgSetup, initialized, segments]);

  return <>{children}</>;
}

export default function RootLayout() {
  const initialize = useAuthStore((s) => s.initialize);

  useEffect(() => {
    initialize();
  }, []);

  return (
    <AuthGuard>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text, fontWeight: '600' },
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen name="setup-profile" options={{ headerShown: false }} />
        <Stack.Screen name="setup-organization" options={{ headerShown: false }} />
        <Stack.Screen
          name="clients/[id]"
          options={{ title: 'Client Detail', headerBackTitle: 'Clients' }}
        />
        <Stack.Screen
          name="clients/configure/[id]"
          options={{ title: 'Presets', headerBackTitle: 'Clients' }}
        />
        <Stack.Screen
          name="datasets/[id]"
          options={{ title: 'Edit Dataset', headerBackTitle: 'Datasets' }}
        />
      </Stack>
    </AuthGuard>
  );
}
