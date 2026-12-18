import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import {
  useAdminStore,
  DEFAULT_CLIENT_SETTINGS,
  ClientSettings,
  Dataset,
  OrgParentOption,
  PatientOrgShare,
  Preset,
  ShareScope,
} from '../../../stores/adminStore';
import { useAuthStore } from '../../../stores/authStore';
import { colors, spacing, radius, typography, shadow } from '../../../constants/theme';

function presetGroupKey(preset: Preset): string {
  if (preset.created_by_role === 'parent') return 'home';
  return preset.clinic_id ?? `unnamed:${preset.clinic_name ?? 'org'}`;
}

function presetGroupLabel(preset: Preset): string {
  if (preset.created_by_role === 'parent') return 'Home presets';
  return preset.clinic_name?.trim() || 'Organization presets';
}

const SHARE_OPTIONS: { value: ShareScope; label: string; hint: string }[] = [
  {
    value: 'all',
    label: 'See all play history',
    hint: 'Everything this child has played, including home.',
  },
  {
    value: 'org_only',
    label: 'Only sessions from this organization’s presets',
    hint: 'Home play stays private to you.',
  },
  {
    value: 'none',
    label: 'See nothing',
    hint: 'Hide this child from the organization’s lists and reports.',
  },
];

const PAIR_OPTIONS       = [2, 3, 4, 5, 6, 8, 10] as const;
const CARDS_LEFT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const INFINITE_GOALS     = [5, 10, 15, 20, 25, 30] as const;
const CORRECTS_TO_GIFT   = [3, 5, 8, 10, 15, 20] as const;

function maxAllowedPairs(cardCount: number): number {
  const allowed = PAIR_OPTIONS.filter((n) => n <= cardCount);
  return allowed.length > 0 ? allowed[allowed.length - 1] : PAIR_OPTIONS[0];
}

function clampPairs(
  settings: ClientSettings,
  datasets: { id: string; card_count?: number }[],
): ClientSettings {
  if (!settings.dataset_id) return settings;
  const count = datasets.find((d) => d.id === settings.dataset_id)?.card_count;
  if (count == null) return settings;
  const max = maxAllowedPairs(count);
  if (settings.num_pairs <= max && count >= 2) return settings;
  return { ...settings, num_pairs: max };
}

type Mode = 'list' | 'create' | 'edit';

// ─── Settings form (shared between create and edit) ───────────────────────────

function SettingsForm({
  settings,
  datasets,
  onChange,
}: {
  settings: ClientSettings;
  datasets: Dataset[];
  onChange: <K extends keyof ClientSettings>(key: K, value: ClientSettings[K]) => void;
}) {
  const selectedCardCount = settings.dataset_id
    ? (datasets.find((d) => d.id === settings.dataset_id)?.card_count ?? 10)
    : 10;

  const handleSelectDataset = (id: string | null) => {
    onChange('dataset_id', id);
    if (id) {
      const count = datasets.find((d) => d.id === id)?.card_count ?? 10;
      const max = maxAllowedPairs(count);
      if (settings.num_pairs > max) onChange('num_pairs', max);
    }
  };

  return (
    <>
      {/* Game Mode */}
      <View style={fs.section}>
        <Text style={fs.label}>Game Mode</Text>
        <View style={fs.segmented}>
          {(['standard', 'infinite'] as const).map((m) => (
            <TouchableOpacity
              key={m}
              style={[fs.segment, settings.game_mode === m && fs.segmentOn]}
              onPress={() => onChange('game_mode', m)}
              activeOpacity={0.7}
            >
              <Text style={[fs.segmentText, settings.game_mode === m && fs.segmentTextOn]}>
                {m === 'standard' ? 'Standard' : 'Infinite Loop'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Array size */}
      <View style={fs.section}>
        <Text style={fs.label}>Array Size (Pairs)</Text>
        {settings.dataset_id && (
          <Text style={fs.hint}>Limited to {selectedCardCount} cards in selected dataset.</Text>
        )}
        <View style={fs.chips}>
          {PAIR_OPTIONS.map((n) => {
            const disabled = n > selectedCardCount;
            return (
              <TouchableOpacity
                key={n}
                style={[fs.chip, settings.num_pairs === n && !disabled && fs.chipOn, disabled && fs.chipOff]}
                onPress={() => !disabled && onChange('num_pairs', n)}
                activeOpacity={disabled ? 1 : 0.7}
                disabled={disabled}
              >
                <Text style={[fs.chipText, settings.num_pairs === n && !disabled && fs.chipTextOn, disabled && fs.chipTextOff]}>
                  {n}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Infinite goal */}
      {settings.game_mode === 'infinite' && (
        <View style={fs.section}>
          <Text style={fs.label}>Correct Answer Goal</Text>
          <View style={fs.chips}>
            {INFINITE_GOALS.map((n) => (
              <TouchableOpacity
                key={n}
                style={[fs.chip, settings.infinite_goal === n && fs.chipOn]}
                onPress={() => onChange('infinite_goal', n)}
                activeOpacity={0.7}
              >
                <Text style={[fs.chipText, settings.infinite_goal === n && fs.chipTextOn]}>{n}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Gift / silhouette fill */}
      <View style={fs.section}>
        <Text style={fs.label}>Corrects Before Gift</Text>
        <Text style={fs.hint}>
          How many first-try correct answers fill the Party meter and open the gift box (fills one Pal silhouette). Default is 10.
        </Text>
        <View style={fs.chips}>
          {CORRECTS_TO_GIFT.map((n) => (
            <TouchableOpacity
              key={n}
              style={[fs.chip, (settings.corrects_to_gift ?? 10) === n && fs.chipOn]}
              onPress={() => onChange('corrects_to_gift', n)}
              activeOpacity={0.7}
            >
              <Text style={[fs.chipText, (settings.corrects_to_gift ?? 10) === n && fs.chipTextOn]}>
                {n}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Cards left */}
      <View style={fs.section}>
        <Text style={fs.label}>Cards Left After Incorrect</Text>
        <Text style={fs.hint}>
          How many choices stay up after the first wrong answer. 1 leaves only the correct card. A higher number leaves more wrong choices. If the board is smaller than the number, every card stays.
        </Text>
        <View style={fs.chips}>
          {CARDS_LEFT_OPTIONS.map((n) => (
            <TouchableOpacity
              key={n}
              style={[fs.chip, settings.cards_left_after_incorrect === n && fs.chipOn]}
              onPress={() => onChange('cards_left_after_incorrect', n)}
              activeOpacity={0.7}
            >
              <Text style={[fs.chipText, settings.cards_left_after_incorrect === n && fs.chipTextOn]}>
                {n}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={fs.section}>
        <View style={fs.switchRow}>
          <View style={fs.switchCopy}>
            <Text style={fs.switchLabel}>Step down after another miss</Text>
            <Text style={fs.hint}>
              The first miss uses the number above. Each later miss on that same card removes one more choice, until only the correct card is left.
            </Text>
          </View>
          <Switch
            value={settings.step_down_on_repeat_miss !== false}
            onValueChange={(v) => onChange('step_down_on_repeat_miss', v)}
            trackColor={{ true: colors.primary, false: colors.border }}
          />
        </View>
      </View>

      {/* Dataset */}
      <View style={fs.section}>
        <Text style={fs.label}>Dataset</Text>
        <View style={fs.datasetList}>
          <TouchableOpacity
            style={[fs.datasetRow, settings.dataset_id === null && fs.datasetRowOn]}
            onPress={() => handleSelectDataset(null)}
            activeOpacity={0.7}
          >
            <Text style={[fs.datasetName, settings.dataset_id === null && fs.datasetNameOn]}>
              📦 Default (Built-in Cards)
            </Text>
          </TouchableOpacity>
          {datasets.map((d) => (
            <TouchableOpacity
              key={d.id}
              style={[fs.datasetRow, settings.dataset_id === d.id && fs.datasetRowOn]}
              onPress={() => handleSelectDataset(d.id)}
              activeOpacity={0.7}
            >
              <View style={fs.datasetRowInner}>
                <Text style={[fs.datasetName, settings.dataset_id === d.id && fs.datasetNameOn]}>
                  🗂️ {d.name}
                </Text>
                {d.card_count != null && (
                  <Text style={fs.datasetCount}>{d.card_count} cards</Text>
                )}
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Messy */}
      <View style={fs.section}>
        <View style={fs.switchRow}>
          <View style={fs.switchCopy}>
            <Text style={fs.switchLabel}>Messy Mode</Text>
            <Text style={fs.hint}>Cards appear rotated or tilted</Text>
          </View>
          <Switch
            value={settings.messy}
            onValueChange={(v) => onChange('messy', v)}
            trackColor={{ true: colors.primary, false: colors.border }}
          />
        </View>
        {settings.messy && (
          <View style={fs.subToggles}>
            {([
              ['messy_rotation', 'Rotate 180°'],
              ['messy_flip', 'Rotate 90° (sideways)'],
              ['messy_tilt', 'Slight tilt (15–30°)'],
            ] as [keyof ClientSettings, string][]).map(([key, label]) => (
              <View key={key} style={fs.switchRow}>
                <Text style={[fs.subLabel, fs.switchCopy]}>{label}</Text>
                <Switch
                  value={settings[key] as boolean}
                  onValueChange={(v) => onChange(key, v)}
                  trackColor={{ true: colors.primary, false: colors.border }}
                />
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Shuffle */}
      <View style={fs.section}>
        <View style={fs.switchRow}>
          <View style={fs.switchCopy}>
            <Text style={fs.switchLabel}>Shuffle Cards</Text>
            <Text style={fs.hint}>Randomize card order each session</Text>
          </View>
          <Switch
            value={settings.shuffle}
            onValueChange={(v) => onChange('shuffle', v)}
            trackColor={{ true: colors.primary, false: colors.border }}
          />
        </View>
      </View>
    </>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function ConfigureScreen() {
  const { id }      = useLocalSearchParams<{ id: string }>();
  const navigation  = useNavigation();
  const { profile } = useAuthStore();
  const {
    clients,
    datasets,
    presets,
    loadingPresets,
    organizations,
    fetchDatasets,
    fetchPresets,
    fetchMyOrganizations,
    createPreset,
    updatePreset,
    deletePreset,
    setActivePreset,
    fetchPatientOrgShares,
    setPatientOrgShare,
    grantPatientOwnership,
    listOrgParentsForTransfer,
  } = useAdminStore();

  const isParent = profile?.role === 'parent';
  const myRole: 'parent' | 'clinic' = isParent ? 'parent' : 'clinic';

  const client = clients.find((c) => c.id === id);
  const ownsClient = !!client && client.handler_id === profile?.id;
  const canGrant = !isParent && !!client && ownsClient;

  const [mode,           setMode]           = useState<Mode>('list');
  const [editingPreset,  setEditingPreset]  = useState<Preset | null>(null);
  const [presetName,     setPresetName]     = useState('');
  const [settings,       setSettings]       = useState<ClientSettings>(DEFAULT_CLIENT_SETTINGS);
  const [saving,         setSaving]         = useState(false);
  const [parentOptions,  setParentOptions]  = useState<OrgParentOption[]>([]);
  const [selectedParentId, setSelectedParentId] = useState('');
  const [granting,       setGranting]       = useState(false);
  const [switchingId,    setSwitchingId]    = useState<string | null>(null);
  const [deletingId,     setDeletingId]     = useState<string | null>(null);
  const [shares,         setShares]         = useState<PatientOrgShare[]>([]);
  const [shareReady,     setShareReady]     = useState(true);
  const [savingShare,    setSavingShare]    = useState(false);

  useEffect(() => {
    if (client) navigation.setOptions({ title: client.name });
  }, [client?.name]);

  const load = useCallback(async () => {
    if (!id || !profile?.id) return;
    const orgs = await fetchMyOrganizations(profile.id);
    await Promise.all([
      fetchPresets(id),
      fetchDatasets(profile.id, profile.clinic_id),
    ]);
    if (isParent) {
      const { data, error } = await fetchPatientOrgShares(id);
      if (error && /could not find the function|schema cache/i.test(error)) {
        setShareReady(false);
        setShares([]);
      } else {
        setShareReady(true);
        setShares(data);
      }
    }
    if (!isParent && ownsClient) {
      const { data } = await listOrgParentsForTransfer(id);
      setParentOptions(data);
    }
    void orgs;
  }, [id, profile?.id, profile?.clinic_id, isParent, ownsClient]);

  useEffect(() => { load(); }, [load]);

  const shareTargets = organizations.map((org) => {
    const existing = shares.find((s) => s.clinic_id === org.id);
    return {
      clinic_id: org.id,
      clinic_name: org.name,
      share_scope: (existing?.share_scope ?? null) as ShareScope | null,
    };
  });

  const onShareChange = async (clinicId: string, scope: ShareScope, clinicName?: string) => {
    if (!id || !ownsClient) return;
    setSavingShare(true);
    const { error } = await setPatientOrgShare(id, clinicId, scope);
    setSavingShare(false);
    if (error) {
      Alert.alert('Could not save', error);
      return;
    }
    setShares((prev) => {
      const rest = prev.filter((s) => s.clinic_id !== clinicId);
      return [
        ...rest,
        {
          patient_id: id,
          clinic_id: clinicId,
          share_scope: scope,
          clinic_name: clinicName,
        },
      ];
    });
  };

  const onGrant = () => {
    if (!canGrant || !id || !selectedParentId) return;
    const parent = parentOptions.find((p) => p.id === selectedParentId);
    Alert.alert(
      'Transfer ownership?',
      `Move ${client?.name ?? 'this child'} to ${parent?.name ?? 'this parent'}? Play history stays. They become the lasting home account.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Transfer',
          onPress: async () => {
            setGranting(true);
            const { error } = await grantPatientOwnership(id, selectedParentId);
            setGranting(false);
            if (error) {
              Alert.alert('Could not transfer', error);
              return;
            }
            Alert.alert('Done', `Ownership moved to ${parent?.name ?? 'the parent'}.`);
            setSelectedParentId('');
            load();
          },
        },
      ],
    );
  };

  const onChange = <K extends keyof ClientSettings>(key: K, value: ClientSettings[K]) =>
    setSettings((prev) => ({ ...prev, [key]: value }));

  const openCreate = () => {
    setEditingPreset(null);
    setPresetName('');
    setSettings(DEFAULT_CLIENT_SETTINGS);
    setMode('create');
  };

  const openEdit = (preset: Preset) => {
    setEditingPreset(preset);
    setPresetName(preset.name);
    setSettings(clampPairs({ ...DEFAULT_CLIENT_SETTINGS, ...preset.config }, datasets));
    setMode('edit');
  };

  const handleSave = async () => {
    if (!id || !presetName.trim()) {
      Alert.alert('Name required', 'Please give this preset a name.');
      return;
    }
    const next = clampPairs(settings, datasets);
    setSettings(next);
    setSaving(true);
    let result: { error: string | null };
    if (mode === 'create') {
      const { error } = await createPreset(id, presetName.trim(), next);
      result = { error };
    } else {
      result = await updatePreset(editingPreset!.id, presetName.trim(), next);
    }
    setSaving(false);
    if (result.error) {
      Alert.alert('Error', result.error);
    } else {
      setMode('list');
    }
  };

  const handleSetActive = async (preset: Preset) => {
    if (!id) return;
    setSwitchingId(preset.id);
    const { error } = await setActivePreset(id, preset.id);
    setSwitchingId(null);
    if (error) Alert.alert('Error', error);
  };

  const handleDelete = (preset: Preset) => {
    Alert.alert(
      'Delete Preset',
      `Delete "${preset.name}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeletingId(preset.id);
            const { error } = await deletePreset(preset.id);
            setDeletingId(null);
            if (error) Alert.alert('Error', error);
          },
        },
      ]
    );
  };

  // ── Form mode (create / edit) ────────────────────────────

  if (mode === 'create' || mode === 'edit') {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Header */}
        <View style={styles.formHeader}>
          <TouchableOpacity onPress={() => setMode('list')} activeOpacity={0.7}>
            <Text style={styles.backLink}>← Back to Presets</Text>
          </TouchableOpacity>
          <Text style={styles.formTitle}>
            {mode === 'create' ? `New ${isParent ? 'Home' : 'Organization'} Preset` : `Edit: ${editingPreset?.name}`}
          </Text>
        </View>

        {/* Preset name */}
        <View style={styles.nameSection}>
          <Text style={styles.nameLabel}>Preset Name</Text>
          <TextInput
            style={styles.nameInput}
            value={presetName}
            onChangeText={setPresetName}
            placeholder={isParent ? 'e.g. Home — Easy' : 'e.g. Clinic session'}
            placeholderTextColor={colors.textMuted}
            maxLength={60}
            returnKeyType="done"
            autoFocus={mode === 'create'}
          />
        </View>

        <SettingsForm settings={settings} datasets={datasets} onChange={onChange} />

        <TouchableOpacity
          style={[styles.saveBtn, saving && styles.saveBtnOff]}
          onPress={handleSave}
          disabled={saving}
          activeOpacity={0.85}
        >
          {saving ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.saveBtnText}>
              {mode === 'create' ? 'Create Preset' : 'Save Changes'}
            </Text>
          )}
        </TouchableOpacity>

        <View style={{ height: spacing.xxl }} />
      </ScrollView>
    );
  }

  // ── List mode ────────────────────────────────────────────

  // A therapist who created the child is stored as the handler. Older saves
  // tagged those presets "parent" even though this account is the clinic.
  const ownsAsClinic = !isParent && !!client?.handler_id && client.handler_id === profile?.id;
  const filedRole = (role: Preset['created_by_role']) =>
    ownsAsClinic && role === 'parent' ? 'clinic' : role;
  const myPresets    = presets.filter((p) => filedRole(p.created_by_role) === myRole);
  const otherPresets = presets.filter((p) => filedRole(p.created_by_role) !== myRole);
  const groupedOther = (() => {
    const map = new Map<string, { label: string; presets: Preset[] }>();
    for (const preset of otherPresets) {
      const key = presetGroupKey(preset);
      const existing = map.get(key);
      if (existing) existing.presets.push(preset);
      else map.set(key, { label: presetGroupLabel(preset), presets: [preset] });
    }
    return [...map.values()];
  })();
  const mySectionTitle = isParent
    ? 'Home presets'
    : organizations.find((o) => o.is_primary)?.name
      ? `${organizations.find((o) => o.is_primary)!.name} presets`
      : organizations[0]?.name
        ? `${organizations[0].name} presets`
        : 'Organization presets';

  if (loadingPresets) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.screenHint}>
        {isParent
          ? 'Home presets are yours. Each organization has its own section by name. New children stay home-only until you share them. Play uses the Active preset.'
          : 'Your organization’s presets sit under its name. Home presets belong to the parent. Play uses the Active preset.'}
      </Text>

      {canGrant && (
        <View style={styles.claimCard}>
          <Text style={styles.claimTitle}>Transfer ownership to a parent</Text>
          <Text style={styles.claimBody}>
            Parents cannot claim a child themselves. When the parent has joined this organization,
            transfer ownership here. Play history is kept.
          </Text>
          {parentOptions.length === 0 ? (
            <Text style={styles.claimBody}>
              No parent accounts in your organization yet. Ask them to join with the invite code
              first.
            </Text>
          ) : (
            <>
              {parentOptions.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.shareOption, selectedParentId === p.id && styles.shareOptionOn]}
                  onPress={() => setSelectedParentId(p.id)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.shareCheck, selectedParentId === p.id && styles.shareCheckOn]}>
                    {selectedParentId === p.id ? <Text style={styles.shareCheckMark}>✓</Text> : null}
                  </View>
                  <Text style={styles.shareOptionLabel}>{p.name}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={[styles.claimBtn, (!selectedParentId || granting) && styles.claimBtnOff]}
                onPress={onGrant}
                disabled={!selectedParentId || granting}
                activeOpacity={0.85}
              >
                {granting ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.claimBtnText}>Transfer ownership</Text>
                )}
              </TouchableOpacity>
            </>
          )}
        </View>
      )}

      {isParent && ownsClient && shareReady && (
        <View style={styles.shareCard}>
          <Text style={styles.shareTitle}>Sharing with organizations</Text>
          <Text style={styles.shareBody}>
            This child starts home only. Join school, clinic, or tutor orgs, then choose what each
            one can see. You can belong to more than one organization.
          </Text>
          {shareTargets.length === 0 ? (
            <Text style={styles.shareBody}>
              You are not in an organization yet. Open Organization, join with an invite code, then
              come back to share this child.
            </Text>
          ) : (
            shareTargets.map((target) => (
              <View key={target.clinic_id} style={{ marginBottom: spacing.md }}>
                <Text style={styles.shareOptionLabel}>
                  {target.clinic_name}
                  {!target.share_scope ? ' · not shared yet' : ''}
                </Text>
                {SHARE_OPTIONS.map((opt) => {
                  const on = target.share_scope === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.shareOption, on && styles.shareOptionOn]}
                      onPress={() => onShareChange(target.clinic_id, opt.value, target.clinic_name)}
                      disabled={savingShare}
                      activeOpacity={0.8}
                    >
                      <View style={[styles.shareCheck, on && styles.shareCheckOn]}>
                        {on ? <Text style={styles.shareCheckMark}>✓</Text> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.shareOptionLabel}>{opt.label}</Text>
                        <Text style={styles.shareOptionHint}>{opt.hint}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))
          )}
        </View>
      )}

      {isParent && ownsClient && !shareReady && (
        <Text style={styles.shareBody}>
          Sharing controls need a database update (migrations 023 and 025). Ask Brock to run them,
          then refresh.
        </Text>
      )}

      <View style={styles.groupHeader}>
        <Text style={styles.groupTitle}>{mySectionTitle}</Text>
        <TouchableOpacity style={styles.newBtn} onPress={openCreate} activeOpacity={0.8}>
          <Text style={styles.newBtnText}>+ New</Text>
        </TouchableOpacity>
      </View>

      {myPresets.length === 0 ? (
        <View style={styles.emptyGroup}>
          <Text style={styles.emptyText}>No presets yet — tap + New to create one.</Text>
        </View>
      ) : (
        myPresets.map((preset) => (
          <PresetCard
            key={preset.id}
            preset={preset}
            canEdit
            onEdit={() => openEdit(preset)}
            onDelete={() => handleDelete(preset)}
            onSetActive={() => handleSetActive(preset)}
            switching={switchingId === preset.id}
            deleting={deletingId === preset.id}
          />
        ))
      )}

      {groupedOther.map((group) => (
        <View key={group.label}>
          <View style={[styles.groupHeader, { marginTop: spacing.lg }]}>
            <Text style={styles.groupTitle}>{group.label}</Text>
          </View>
          {group.presets.map((preset) => (
            <PresetCard
              key={preset.id}
              preset={preset}
              canEdit={false}
              onSetActive={() => handleSetActive(preset)}
              switching={switchingId === preset.id}
            />
          ))}
        </View>
      ))}

      <View style={{ height: spacing.xxl }} />
    </ScrollView>
  );
}

// ─── Preset card component ────────────────────────────────────────────────────

function PresetCard({
  preset,
  canEdit,
  onEdit,
  onDelete,
  onSetActive,
  switching,
  deleting,
}: {
  preset: Preset;
  canEdit: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  onSetActive: () => void;
  switching: boolean;
  deleting?: boolean;
}) {
  const cfg = preset.config;

  return (
    <View style={[card.container, preset.is_active && card.containerActive]}>
      <View style={card.row}>
        <View style={card.info}>
          <View style={card.nameRow}>
            <Text style={card.name} numberOfLines={1}>{preset.name}</Text>
            {preset.is_active && (
              <View style={card.activeBadge}>
                <Text style={card.activeBadgeText}>Active</Text>
              </View>
            )}
          </View>
          <Text style={card.meta}>
            {cfg.game_mode === 'infinite' ? '∞ Infinite' : '▶ Standard'}
            {'  ·  '}{cfg.num_pairs} pairs
            {'  ·  '}gift @{cfg.corrects_to_gift ?? 10}
            {cfg.messy ? '  ·  🌀 Messy' : ''}
            {cfg.shuffle ? '  ·  🔀 Shuffle' : ''}
            {cfg.dataset_id ? '  ·  🗂️ Custom set' : ''}
          </Text>
        </View>
        <View style={card.actions}>
          {!preset.is_active && (
            <TouchableOpacity
              style={card.setActiveBtn}
              onPress={onSetActive}
              disabled={switching}
              activeOpacity={0.8}
            >
              {switching ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Text style={card.setActiveBtnText}>Set Active</Text>
              )}
            </TouchableOpacity>
          )}
          {canEdit && (
            <>
              <TouchableOpacity style={card.editBtn} onPress={onEdit} activeOpacity={0.8}>
                <Text style={card.editBtnText}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={card.deleteBtn}
                onPress={onDelete}
                disabled={deleting}
                activeOpacity={0.8}
              >
                {deleting ? (
                  <ActivityIndicator size="small" color={colors.error} />
                ) : (
                  <Text style={card.deleteBtnText}>✕</Text>
                )}
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content:   { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  centered:  { flex: 1, alignItems: 'center', justifyContent: 'center' },
  screenHint: { ...typography.caption, color: colors.textMuted, lineHeight: 18 },

  claimCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.warning,
    ...shadow.sm,
  },
  claimTitle: { fontSize: 15, fontWeight: '800' as const, color: colors.text },
  claimBody: { ...typography.caption, color: colors.textMuted, lineHeight: 18 },
  claimBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center' as const,
  },
  claimBtnOff: { opacity: 0.6 },
  claimBtnText: { color: colors.white, fontWeight: '700' as const, fontSize: 15 },

  shareCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadow.sm,
  },
  shareTitle: { fontSize: 15, fontWeight: '800' as const, color: colors.text },
  shareBody: { ...typography.caption, color: colors.textMuted, lineHeight: 18 },
  shareOption: {
    flexDirection: 'row' as const,
    gap: spacing.sm,
    alignItems: 'flex-start' as const,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  shareOptionOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  shareCheck: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginTop: 2,
    backgroundColor: colors.surface,
  },
  shareCheckOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  shareCheckMark: { color: colors.white, fontWeight: '800' as const, fontSize: 12 },
  shareOptionLabel: { ...typography.bodyMed, color: colors.text },
  shareOptionHint: { ...typography.caption, color: colors.textMuted, marginTop: 2 },

  groupHeader: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const },
  groupTitle:  { flex: 1, minWidth: 0, fontSize: 15, fontWeight: '800' as const, color: colors.text },
  newBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radius.md,
  },
  newBtnText: { color: colors.white, fontWeight: '700' as const, fontSize: 13 },
  emptyGroup: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed' as const,
    alignItems: 'center' as const,
  },
  emptyText: { ...typography.caption, color: colors.textMuted },

  // Form
  formHeader: { gap: spacing.xs },
  backLink:   { ...typography.caption, color: colors.primary, fontWeight: '700' as const },
  formTitle:  { fontSize: 16, fontWeight: '800' as const, color: colors.text },
  nameSection: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
    ...shadow.sm,
  },
  nameLabel: { ...typography.label, textTransform: 'uppercase' as const, letterSpacing: 0.8 },
  nameInput: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    fontSize: 15,
    fontWeight: '700' as const,
    color: colors.text,
    backgroundColor: colors.surfaceAlt,
  },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    padding: spacing.md + 2,
    alignItems: 'center' as const,
    ...shadow.md,
  },
  saveBtnOff:  { opacity: 0.6 },
  saveBtnText: { color: colors.white, fontSize: 16, fontWeight: '700' as const },
});

const card = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    ...shadow.sm,
  },
  containerActive: { borderColor: colors.primary },
  row:    { flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.sm },
  info:   { flex: 1, minWidth: 0, gap: 3 },
  nameRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.xs, flexWrap: 'wrap' as const },
  name:   { fontSize: 14, fontWeight: '800' as const, color: colors.text, flexShrink: 1 },
  activeBadge: {
    backgroundColor: colors.primaryLight,
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  activeBadgeText: { fontSize: 11, fontWeight: '700' as const, color: colors.primary },
  meta:   { ...typography.caption, color: colors.textMuted },
  actions: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.xs },
  setActiveBtn: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    minWidth: 78,
    alignItems: 'center' as const,
  },
  setActiveBtnText: { color: colors.primary, fontWeight: '700' as const, fontSize: 12 },
  editBtn: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: colors.border,
  },
  editBtnText: { color: colors.text, fontWeight: '600' as const, fontSize: 12 },
  deleteBtn: {
    width: 30,
    height: 30,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.error,
  },
  deleteBtnText: { color: colors.error, fontWeight: '700' as const, fontSize: 13 },
});

// ─── Form section styles ──────────────────────────────────────────────────────

const fs = StyleSheet.create({
  section: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadow.sm,
  },
  label:    { ...typography.label, textTransform: 'uppercase' as const, letterSpacing: 0.8 },
  hint:     { ...typography.caption, lineHeight: 18 },
  segmented: {
    flexDirection: 'row' as const,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden' as const,
  },
  segment:      { flex: 1, padding: spacing.sm, alignItems: 'center' as const, backgroundColor: colors.surfaceAlt },
  segmentOn:    { backgroundColor: colors.primary },
  segmentText:  { ...typography.bodyMed, color: colors.textMuted },
  segmentTextOn:{ color: colors.white },
  chips:     { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: spacing.sm },
  chip:      { width: 44, height: 44, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: colors.surfaceAlt },
  chipWide:  { width: 'auto' as const, paddingHorizontal: spacing.md },
  chipOn:    { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  chipOff:   { opacity: 0.3, borderStyle: 'dashed' as const },
  chipText:    { ...typography.bodyMed, color: colors.textMuted },
  chipTextOn:  { color: colors.primary },
  chipTextOff: { color: colors.textMuted },
  datasetList: { gap: spacing.xs },
  datasetRow:  { padding: spacing.sm, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border },
  datasetRowOn:{ borderColor: colors.primary, backgroundColor: colors.primaryLight },
  datasetRowInner: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const },
  datasetName:    { ...typography.bodyMed, color: colors.textMuted },
  datasetNameOn:  { color: colors.primary },
  datasetCount:   { ...typography.caption, color: colors.textMuted },
  switchRow:   { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: spacing.sm },
  switchCopy:  { flex: 1, minWidth: 0 },
  switchLabel: { ...typography.bodyMed },
  subLabel:    { ...typography.body, color: colors.textMuted },
  subToggles:  { gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
});
