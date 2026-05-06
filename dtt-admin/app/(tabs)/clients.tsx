import { useEffect, useCallback, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../stores/authStore';
import { useAdminStore } from '../../stores/adminStore';
import { ClientCard } from '../../components/ClientCard';
import { AddClientModal } from '../../components/AddClientModal';
import { colors, spacing, radius, typography, shadow } from '../../constants/theme';

export default function ClientsScreen() {
  const router = useRouter();
  const { profile } = useAuthStore();
  const { clients, loadingClients, fetchClients, createClient, selectClient } = useAdminStore();
  const [modalVisible, setModalVisible] = useState(false);

  const load = useCallback(() => {
    if (profile?.id) fetchClients(profile.id);
  }, [profile?.id]);

  useEffect(() => { load(); }, [load]);

  const handleAddClient = async (name: string) => {
    if (!profile?.id) return;
    const { data, error } = await createClient(name, profile.id);
    if (error) {
      Alert.alert('Error', error);
    } else if (data) {
      setModalVisible(false);
      load();
      selectClient(data);
      router.push(`/clients/${data.id}`);
    }
  };

  const handleSelect = (client: typeof clients[0]) => {
    selectClient(client);
    router.push(`/clients/${client.id}`);
  };

  if (loadingClients && clients.length === 0) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Summary bar */}
      <View style={styles.summaryBar}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNum}>{clients.length}</Text>
          <Text style={styles.summaryLabel}>Clients</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNum}>—</Text>
          <Text style={styles.summaryLabel}>Active Today</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNum}>—</Text>
          <Text style={styles.summaryLabel}>Sessions Week</Text>
        </View>
      </View>

      <FlatList
        data={clients}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={loadingClients} onRefresh={load} tintColor={colors.primary} />
        }
        renderItem={({ item }) => (
          <ClientCard client={item} onPress={() => handleSelect(item)} />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>👶</Text>
            <Text style={styles.emptyTitle}>No clients yet</Text>
            <Text style={styles.emptyBody}>
              Tap the button below to add your first client.{'\n'}
              Each client gets their own profile, session history, and game settings.
            </Text>
            <TouchableOpacity
              style={styles.emptyBtn}
              onPress={() => setModalVisible(true)}
              activeOpacity={0.8}
            >
              <Text style={styles.emptyBtnText}>+ Add Your First Client</Text>
            </TouchableOpacity>
          </View>
        }
      />

      {/* FAB - only show when there are already clients */}
      {clients.length > 0 && (
        <TouchableOpacity
          style={styles.fab}
          activeOpacity={0.85}
          onPress={() => setModalVisible(true)}
        >
          <Text style={styles.fabText}>+ Add Client</Text>
        </TouchableOpacity>
      )}

      <AddClientModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onSubmit={handleAddClient}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  summaryBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryNum: { ...typography.h2, color: colors.primary },
  summaryLabel: { ...typography.caption },
  divider: { width: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
  list: { padding: spacing.md, gap: spacing.sm, paddingBottom: 100, flexGrow: 1 },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
    marginTop: spacing.xxl,
  },
  emptyIcon: { fontSize: 56 },
  emptyTitle: { ...typography.h3 },
  emptyBody: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 22,
  },
  emptyBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
  },
  emptyBtnText: { color: colors.white, fontWeight: '700', fontSize: 15 },
  fab: {
    position: 'absolute',
    bottom: spacing.xl,
    right: spacing.lg,
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    ...shadow.md,
  },
  fabText: { color: colors.white, fontWeight: '700', fontSize: 15 },
});
