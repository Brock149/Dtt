import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { useAdminStore } from '../../stores/adminStore';
import { supabase } from '../../utils/supabase';
import { colors, spacing, radius, typography } from '../../constants/theme';

interface CardItem {
  id: string;
  dataset_id: string;
  label: string;
  image_path: string | null;
  emoji: string | null;
  public_url?: string;
}

function decode(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const CARD_SIZE = 110;

export default function DatasetEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const { selectedDataset } = useAdminStore();

  const [cards, setCards] = useState<CardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (selectedDataset) navigation.setOptions({ title: selectedDataset.name });
  }, [selectedDataset?.name]);

  useEffect(() => {
    if (id) loadCards();
  }, [id]);

  const loadCards = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('get_dataset_cards', { p_dataset_id: id });
      if (error) throw error;
      const withUrls = (Array.isArray(data) ? data as CardItem[] : []).map((card) => ({
        ...card,
        public_url: card.image_path
          ? supabase.storage.from('card-images').getPublicUrl(card.image_path).data.publicUrl
          : undefined,
      }));
      setCards(withUrls);
    } catch (err: unknown) {
      Alert.alert('Error loading cards', err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const pickAndUpload = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Please allow access to your photo library.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.4,
      allowsMultipleSelection: false,
    });
    if (result.canceled || !result.assets[0]) return;

    setUploading(true);
    try {
      // Center-crop to a square, then shrink. Cards are square, so a wide
      // photo was letterboxing or getting sliced unevenly on the game board.
      const asset = result.assets[0];
      let chain = ImageManipulator.manipulate(asset.uri);
      if (asset.width && asset.height) {
        const side = Math.min(asset.width, asset.height);
        chain = chain.crop({
          originX: Math.floor((asset.width - side) / 2),
          originY: Math.floor((asset.height - side) / 2),
          width: side,
          height: side,
        });
      }
      const ref = await chain.resize({ width: 400 }).renderAsync();
      const manipulated = await ref.saveAsync({ compress: 0.6, format: SaveFormat.JPEG });

      // Create the card record first (SECURITY DEFINER RPC bypasses RLS)
      const { data: cardData, error: cardError } = await supabase.rpc('create_card', {
        p_dataset_id: id,
        p_label: '',
        p_sort_order: cards.length,
      });
      if (cardError) throw new Error(cardError.message);
      const card = cardData as CardItem;

      // Read as base64 — Hermes (React Native) doesn't support blob.arrayBuffer()
      const storagePath = `${card.id}.jpg`;
      const base64 = await FileSystem.readAsStringAsync(manipulated.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const { error: uploadError } = await supabase.storage
        .from('card-images')
        .upload(storagePath, decode(base64), { contentType: 'image/jpeg', upsert: true });
      if (uploadError) throw new Error(uploadError.message);

      // Save the storage path on the card record
      await supabase.rpc('update_card_image', { p_id: card.id, p_image_path: storagePath });

      const publicUrl = supabase.storage.from('card-images').getPublicUrl(storagePath).data.publicUrl;

      setCards((prev) => [
        ...prev,
        { ...card, image_path: storagePath, public_url: publicUrl },
      ]);
    } catch (err: unknown) {
      Alert.alert('Upload failed', err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
    }
  };

  const updateLabel = async (cardId: string, label: string) => {
    // Optimistic update
    setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, label } : c)));
    try {
      await supabase.rpc('update_card_label', { p_id: cardId, p_label: label });
    } catch { /* non-fatal */ }
  };

  const deleteCard = (card: CardItem) => {
    Alert.alert('Delete card?', `Remove "${card.label || 'this card'}" from the dataset?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setCards((prev) => prev.filter((c) => c.id !== card.id));
          try {
            if (card.image_path) {
              await supabase.storage.from('card-images').remove([card.image_path]);
            }
            await supabase.rpc('delete_card', { p_id: card.id });
          } catch { /* non-fatal */ }
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      {/* Card count header */}
      <View style={styles.bar}>
        <Text style={styles.barText}>{cards.length} card{cards.length !== 1 ? 's' : ''}</Text>
        <Text style={styles.barHint}>Tap a label to edit · Long-press to delete</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <ScrollView contentContainerStyle={styles.grid}>
          {/* Existing cards */}
          {cards.map((card) => (
            <Pressable
              key={card.id}
              style={styles.cardItem}
              onLongPress={() => deleteCard(card)}
              delayLongPress={500}
            >
              {/* Image */}
              <View style={styles.imageWrap}>
                {card.public_url ? (
                  <Image source={{ uri: card.public_url }} style={styles.cardImage} />
                ) : (
                  <View style={styles.imagePlaceholder}>
                    <Text style={styles.imagePlaceholderText}>📷</Text>
                  </View>
                )}
              </View>

              {/* Editable label */}
              <TextInput
                style={styles.labelInput}
                value={card.label}
                onChangeText={(text) =>
                  setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, label: text } : c)))
                }
                onBlur={() => updateLabel(card.id, card.label)}
                placeholder="Label"
                placeholderTextColor={colors.textLight}
                returnKeyType="done"
              />
            </Pressable>
          ))}

          {/* Add photo button */}
          <Pressable
            style={[styles.addCard, uploading && styles.addCardUploading]}
            onPress={pickAndUpload}
            disabled={uploading}
          >
            {uploading ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <>
                <Text style={styles.addIcon}>+</Text>
                <Text style={styles.addLabel}>Add Photo</Text>
              </>
            )}
          </Pressable>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  barText: { ...typography.bodyMed },
  barHint: { ...typography.caption },
  loader: { marginTop: spacing.xxl },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: spacing.md,
    gap: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  cardItem: {
    width: CARD_SIZE,
    alignItems: 'center',
    gap: spacing.xs,
  },
  imageWrap: {
    width: CARD_SIZE,
    height: CARD_SIZE,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  imagePlaceholderText: { fontSize: 32 },
  labelInput: {
    width: CARD_SIZE,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: colors.text,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingVertical: 3,
    paddingHorizontal: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
  },
  addCard: {
    width: CARD_SIZE,
    height: CARD_SIZE,
    borderRadius: radius.md,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
    gap: spacing.xs,
  },
  addCardUploading: { opacity: 0.6 },
  addIcon: { fontSize: 28, color: colors.primary, fontWeight: '300', lineHeight: 32 },
  addLabel: { ...typography.caption, color: colors.primary, fontWeight: '700' },
});
