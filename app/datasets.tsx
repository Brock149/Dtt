import React, { useEffect, useState, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  TextInput,
  ScrollView,
  Animated,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { COLORS, SPACING, FONT_SIZE, BORDER_RADIUS } from '../constants/theme';
import { useProfileStore } from '../stores/profileStore';
import { supabase } from '../utils/supabase';

interface Dataset {
  id: string;
  owner_id: string;
  clinic_id: string | null;
  name: string;
  is_builtin: boolean;
  card_count?: number;
}

export default function DatasetsScreen() {
  const router = useRouter();
  const { activeProfile } = useProfileStore();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  const fadeIn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(fadeIn, { toValue: 1, useNativeDriver: true }).start();
    loadDatasets();
  }, [activeProfile?.id]);

  const loadDatasets = async () => {
    if (!activeProfile) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('get_my_datasets', { p_profile_id: activeProfile.id });
      if (!error && Array.isArray(data)) {
        setDatasets(data as Dataset[]);
      }
    } catch {
      // non-fatal
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!activeProfile || !newName.trim()) return;
    setCreating(true);
    try {
      const { data, error } = await supabase.rpc('create_dataset', {
        p_name: newName.trim(),
        p_profile_id: activeProfile.id,
      });
      if (error) throw new Error(error.message);
      const ds = data as Dataset;
      setDatasets((prev) => [...prev, { ...ds, card_count: 0 }]);
      setShowCreate(false);
      setNewName('');
      router.push(`/dataset-editor?id=${ds.id}&name=${encodeURIComponent(ds.name)}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      Alert.alert('Error', `Could not create dataset: ${msg}`);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = (ds: Dataset) => {
    Alert.alert('Delete Dataset', `Delete "${ds.name}" and all its cards?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await supabase.rpc('delete_dataset', { p_id: ds.id });
          setDatasets((prev) => prev.filter((d) => d.id !== ds.id));
        },
      },
    ]);
  };

  return (
    <Animated.View style={[styles.container, { opacity: fadeIn }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.heading}>Custom Datasets</Text>
        <View style={{ width: 60 }} />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.orange} style={{ marginTop: SPACING.xl }} />
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {datasets.map((ds) => (
            <Pressable
              key={ds.id}
              style={styles.datasetCard}
              onPress={() => router.push(`/dataset-editor?id=${ds.id}&name=${encodeURIComponent(ds.name)}`)}
              onLongPress={() => handleDelete(ds)}
            >
              <Text style={styles.datasetEmoji}>📷</Text>
              <View style={styles.datasetInfo}>
                <Text style={styles.datasetName}>{ds.name}</Text>
                <Text style={styles.datasetMeta}>{ds.card_count ?? 0} cards</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ))}

          {datasets.length === 0 && (
            <Text style={styles.emptyText}>
              No custom datasets yet. Create one to get started!
            </Text>
          )}

          {!showCreate ? (
            <Pressable style={styles.addBtn} onPress={() => setShowCreate(true)}>
              <Text style={styles.addText}>+ New Dataset</Text>
            </Pressable>
          ) : (
            <View style={styles.createRow}>
              <TextInput
                style={styles.input}
                value={newName}
                onChangeText={setNewName}
                placeholder="Dataset name"
                placeholderTextColor={COLORS.textLight}
                autoFocus
              />
              <Pressable
                style={[styles.createBtn, { backgroundColor: COLORS.green }]}
                onPress={handleCreate}
                disabled={creating}
              >
                {creating ? (
                  <ActivityIndicator color={COLORS.textInverse} size="small" />
                ) : (
                  <Text style={styles.createBtnText}>Create</Text>
                )}
              </Pressable>
              <Pressable
                style={[styles.createBtn, { backgroundColor: COLORS.cardBorder }]}
                onPress={() => setShowCreate(false)}
              >
                <Text style={[styles.createBtnText, { color: COLORS.text }]}>Cancel</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      )}
    </Animated.View>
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
  list: {
    gap: SPACING.sm,
    paddingBottom: SPACING.xl,
  },
  datasetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
    gap: SPACING.md,
  },
  datasetEmoji: {
    fontSize: 28,
  },
  datasetInfo: {
    flex: 1,
  },
  datasetName: {
    fontSize: FONT_SIZE.md,
    fontWeight: '800',
    color: COLORS.text,
  },
  datasetMeta: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textLight,
    fontWeight: '600',
  },
  chevron: {
    fontSize: 24,
    color: COLORS.textLight,
    fontWeight: '300',
  },
  emptyText: {
    textAlign: 'center',
    color: COLORS.textLight,
    fontSize: FONT_SIZE.sm,
    marginVertical: SPACING.xl,
  },
  addBtn: {
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
    borderStyle: 'dashed',
  },
  addText: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    color: COLORS.blue,
  },
  createRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.blue,
    borderRadius: BORDER_RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: FONT_SIZE.sm,
    color: COLORS.text,
  },
  createBtn: {
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    alignItems: 'center',
  },
  createBtnText: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '800',
    color: COLORS.textInverse,
  },
});
