import { useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter, useNavigation } from 'expo-router';
import { useAdminStore } from '../../stores/adminStore';

export default function ClientDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const { clients, clientSessions, loadingSessions, fetchClientSessions } = useAdminStore();

  const client = clients.find((c) => c.id === id);

  useEffect(() => {
    if (id) fetchClientSessions(id, 100);
  }, [id]);

  useEffect(() => {
    if (client) navigation.setOptions({ title: client.name });
  }, [client?.name]);

  if (!client) {
    return (
      <View style={styles.centered}>
        <Text style={styles.notFound}>Client not found.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{client.name.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{client.name}</Text>
          <Text style={styles.meta}>
            Since {new Date(client.created_at).toLocaleDateString()}
          </Text>
          {loadingSessions ? (
            <ActivityIndicator size="small" color="#64748B" style={{ marginTop: 4 }} />
          ) : (
            <Text style={styles.meta}>{clientSessions.length} sessions recorded</Text>
          )}
        </View>
        <TouchableOpacity
          style={styles.configBtn}
          onPress={() => router.push(`/clients/configure/${client.id}`)}
          activeOpacity={0.8}
        >
          <Text style={styles.configBtnText}>Configure</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.reportHint}>
        View full session data and charts in the Reports tab.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 16, gap: 16, paddingBottom: 48 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFound: { fontSize: 14, color: '#94A3B8' },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 16,
    borderRadius: 8,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  name: { fontSize: 16, fontWeight: '700', color: '#1E293B' },
  meta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  configBtn: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 4,
  },
  configBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  reportHint: {
    fontSize: 12,
    color: '#94A3B8',
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 8,
  },
});
