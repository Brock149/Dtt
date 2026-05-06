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
import { useAdminStore, Dataset } from '../../stores/adminStore';
import { supabase } from '../../utils/supabase';
import { AddDatasetModal } from '../../components/AddDatasetModal';
import { colors, spacing, radius, typography, shadow } from '../../constants/theme';

export default function DatasetsScreen() {
  const router = useRouter();
  const { profile } = useAuthStore();
  const { datasets, loadingDatasets, fetchDatasets, selectDataset } = useAdminStore();
  const [modalVisible, setModalVisible] = useState(false);

  const load = useCallback(() => {
    if (profile?.id) fetchDatasets(profile.id, profile.clinic_id);
  }, [profile?.id, profile?.clinic_id]);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (name: string) => {
    if (!profile?.id) return;

    // Use the create_dataset RPC (SECURITY DEFINER, bypasses RLS)
    const { data, error } = await supabase.rpc('create_dataset', {
      p_name: name,
      p_profile_id: profile.id,
    });

    if (error) {
      Alert.alert('Error', error.message);
    } else if (data) {
      setModalVisible(false);
      load();
      selectDataset(data as Dataset);
      router.push(`/datasets/${data.id}`);
    }
  };

  const renderItem = ({ item }: { item: Dataset }) => (
    <TouchableOpacity
      style={styles.row}
      onPress={() => {
        selectDataset(item);
        router.push(`/datasets/${item.id}`);
      }}
      activeOpacity={0.7}
    >
      <View style={styles.rowLeft}>
        <Text style={styles.rowIcon}>{item.is_builtin ? '📦' : '🗂️'}</Text>
        <View>
          <Text style={styles.rowName}>{item.name}</Text>
          <Text style={styles.rowMeta}>
            {item.is_builtin ? 'Built-in' : 'Custom'} ·{' '}
            {new Date(item.created_at).toLocaleDateString()}
            {(item as Dataset & { card_count?: number }).card_count != null
              ? ` · ${(item as Dataset & { card_count?: number }).card_count} cards`
              : ''}
          </Text>
        </View>
      </View>
      <Text style={styles.arrow}>›</Text>
    </TouchableOpacity>
  );

  if (loadingDatasets && datasets.length === 0) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={datasets}
        keyExtractor={(d) => d.id}
        contentContainerStyle={[styles.list, datasets.length === 0 && styles.listFlex]}
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        refreshControl={
          <RefreshControl
            refreshing={loadingDatasets}
            onRefresh={load}
            tintColor={colors.primary}
          />
        }
        renderItem={renderItem}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>🗂️</Text>
            <Text style={styles.emptyTitle}>No datasets yet</Text>
            <Text style={styles.emptyBody}>
              Create a custom dataset and add photo cards for your clients. Datasets are shared
              across all clients you manage.
            </Text>
            <TouchableOpacity
              style={styles.emptyBtn}
              onPress={() => setModalVisible(true)}
              activeOpacity={0.8}
            >
              <Text style={styles.emptyBtnText}>+ Create First Dataset</Text>
            </TouchableOpacity>
          </View>
        }
      />

      {datasets.length > 0 && (
        <TouchableOpacity
          style={styles.fab}
          onPress={() => setModalVisible(true)}
          activeOpacity={0.85}
        >
          <Text style={styles.fabText}>+ New Dataset</Text>
        </TouchableOpacity>
      )}

      <AddDatasetModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onSubmit={handleCreate}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingBottom: 100 },
  listFlex: { flexGrow: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowIcon: { fontSize: 28 },
  rowName: { ...typography.bodyMed },
  rowMeta: { ...typography.caption, marginTop: 2 },
  arrow: { fontSize: 20, color: colors.textMuted },
  sep: { height: 1, backgroundColor: colors.border, marginLeft: spacing.lg + 28 + spacing.md },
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
  emptyBody: { ...typography.body, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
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
