import React, { useEffect, useState, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  TextInput,
  ScrollView,
  Image,
  Animated,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { COLORS, SPACING, FONT_SIZE, BORDER_RADIUS } from '../constants/theme';
import { supabase } from '../utils/supabase';
import { useProfileStore } from '../stores/profileStore';

interface CardItem {
  id: string;
  dataset_id: string;
  label: string;
  image_path: string | null;
  emoji: string | null;
  local_uri?: string;
}

export default function DatasetEditorScreen() {
  const router = useRouter();
  const { id: datasetId, name: datasetName } = useLocalSearchParams<{ id: string; name: string }>();
  const { activeProfile } = useProfileStore();

  const [cards, setCards] = useState<CardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const fadeIn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(fadeIn, { toValue: 1, useNativeDriver: true }).start();
    loadCards();
  }, [datasetId]);

  const loadCards = async () => {
    if (!datasetId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('get_dataset_cards', { p_dataset_id: datasetId });
      if (!error && Array.isArray(data)) {
        const withLocalUri = await Promise.all(
          (data as CardItem[]).map(async (card) => {
            let local_uri: string | undefined;
            if (card.image_path) {
              const cached = `${FileSystem.cacheDirectory}cards/${card.id}.jpg`;
              const info = await FileSystem.getInfoAsync(cached);
              if (info.exists) {
                local_uri = cached;
              } else if (!card.image_path.startsWith('file://')) {
                try {
                  const { data: urlData } = supabase.storage
                    .from('card-images')
                    .getPublicUrl(card.image_path);
                  if (urlData?.publicUrl) {
                    await FileSystem.makeDirectoryAsync(`${FileSystem.cacheDirectory}cards/`, { intermediates: true });
                    await FileSystem.downloadAsync(urlData.publicUrl, cached);
                    local_uri = cached;
                  }
                } catch { /* non-fatal */ }
              }
            }
            return { ...card, local_uri };
          })
        );
        setCards(withLocalUri);
      }
    } catch {
      // non-fatal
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
      quality: 0.3,
    });

    if (result.canceled || !result.assets[0]) return;

    setUploading(true);
    try {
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
      const manipulated = await ref.saveAsync({ compress: 0.5, format: SaveFormat.JPEG });

      // Create card record via RPC
      const { data: cardData, error: cardError } = await supabase.rpc('create_card', {
        p_dataset_id: datasetId,
        p_label: '',
        p_sort_order: cards.length,
      });
      if (cardError) throw new Error(cardError.message);
      const card = cardData as CardItem;

      // Upload image to Supabase Storage
      const storagePath = `${activeProfile?.id}/${card.id}.jpg`;
      const fileContent = await FileSystem.readAsStringAsync(manipulated.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const { error: uploadError } = await supabase.storage
        .from('card-images')
        .upload(storagePath, decode(fileContent), { contentType: 'image/jpeg' });

      if (uploadError) throw new Error(uploadError.message);

      // Update card with the storage path
      await supabase.rpc('update_card_image', { p_id: card.id, p_image_path: storagePath });

      // Cache locally
      const cardsDir = `${FileSystem.cacheDirectory}cards/`;
      await FileSystem.makeDirectoryAsync(cardsDir, { intermediates: true });
      const localCachePath = `${cardsDir}${card.id}.jpg`;
      await FileSystem.copyAsync({ from: manipulated.uri, to: localCachePath });

      setCards((prev) => [
        ...prev,
        { ...card, image_path: storagePath, local_uri: localCachePath },
      ]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('Error', `Could not add image: ${msg}`);
    } finally {
      setUploading(false);
    }
  };

  const updateLabel = async (cardId: string, label: string) => {
    setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, label } : c)));
    try {
      await supabase.rpc('update_card_label', { p_id: cardId, p_label: label });
    } catch { /* non-fatal */ }
  };

  const deleteCard = (card: CardItem) => {
    Alert.alert('Delete Card', 'Remove this card?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setCards((prev) => prev.filter((c) => c.id !== card.id));
          try {
            if (card.image_path && !card.image_path.startsWith('file://')) {
              await supabase.storage.from('card-images').remove([card.image_path]);
            }
            await supabase.rpc('delete_card', { p_id: card.id });
          } catch { /* non-fatal */ }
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
        <Text style={styles.heading} numberOfLines={1}>
          {decodeURIComponent(datasetName ?? 'Dataset')}
        </Text>
        <Text style={styles.countText}>{cards.length} cards</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.orange} style={{ marginTop: SPACING.xl }} />
      ) : (
        <ScrollView contentContainerStyle={styles.grid}>
          {cards.map((card) => (
            <View key={card.id} style={styles.cardItem}>
              <Pressable onLongPress={() => deleteCard(card)}>
                {card.local_uri || card.image_path ? (
                  <Image
                    source={{ uri: card.local_uri ?? card.image_path ?? undefined }}
                    style={styles.cardImage}
                  />
                ) : card.emoji ? (
                  <View style={styles.cardEmojiWrap}>
                    <Text style={styles.cardEmoji}>{card.emoji}</Text>
                  </View>
                ) : (
                  <View style={[styles.cardEmojiWrap, { backgroundColor: COLORS.backgroundAlt }]}>
                    <Text style={styles.cardEmoji}>📷</Text>
                  </View>
                )}
              </Pressable>
              <TextInput
                style={styles.labelInput}
                value={card.label}
                onChangeText={(text) =>
                  setCards((prev) =>
                    prev.map((c) => (c.id === card.id ? { ...c, label: text } : c))
                  )
                }
                onBlur={() => updateLabel(card.id, card.label)}
                placeholder="Label"
                placeholderTextColor={COLORS.textLight}
              />
            </View>
          ))}

          <Pressable style={styles.addCard} onPress={pickAndUpload} disabled={uploading}>
            {uploading ? (
              <ActivityIndicator color={COLORS.blue} />
            ) : (
              <>
                <Text style={styles.addEmoji}>+</Text>
                <Text style={styles.addLabel}>Add Photo</Text>
              </>
            )}
          </Pressable>
        </ScrollView>
      )}
    </Animated.View>
  );
}

function decode(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const CARD_SIZE = 120;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: SPACING.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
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
    flex: 1,
    textAlign: 'center',
    marginHorizontal: SPACING.sm,
  },
  countText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textLight,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    paddingBottom: SPACING.xl,
  },
  cardItem: {
    width: CARD_SIZE,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  cardImage: {
    width: CARD_SIZE,
    height: CARD_SIZE,
    borderRadius: BORDER_RADIUS.md,
    backgroundColor: COLORS.surface,
  },
  cardEmojiWrap: {
    width: CARD_SIZE,
    height: CARD_SIZE,
    borderRadius: BORDER_RADIUS.md,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
  },
  cardEmoji: {
    fontSize: 40,
  },
  labelInput: {
    width: CARD_SIZE,
    textAlign: 'center',
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    color: COLORS.text,
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.sm,
    paddingVertical: 2,
    paddingHorizontal: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
  },
  addCard: {
    width: CARD_SIZE,
    height: CARD_SIZE,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
  },
  addEmoji: {
    fontSize: 28,
    color: COLORS.blue,
    fontWeight: '300',
  },
  addLabel: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.blue,
    fontWeight: '700',
    marginTop: 2,
  },
});
