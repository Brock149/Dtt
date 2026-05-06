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
import { useAuthStore } from '../stores/authStore';
import { useProfileStore } from '../stores/profileStore';
import { supabase } from '../utils/supabase';

interface Clinic {
  id: string;
  name: string;
  code: string;
  owner_id: string;
}

interface LinkedProfile {
  id: string;
  name: string;
  role: string;
}

export default function ClinicScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { activeProfile } = useProfileStore();

  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [patients, setPatients] = useState<LinkedProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [clinicName, setClinicName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);

  const fadeIn = useRef(new Animated.Value(0)).current;

  const isTherapist = activeProfile?.role === 'therapist';

  useEffect(() => {
    Animated.spring(fadeIn, { toValue: 1, useNativeDriver: true }).start();
    loadClinic();
  }, [activeProfile?.id]);

  const loadClinic = async () => {
    if (!user?.id || !activeProfile) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data } = await supabase.rpc('get_my_clinic');
      if (data) {
        setClinic(data as Clinic);
        if (isTherapist) {
          const { data: profileData } = await supabase.rpc('get_my_profiles');
          if (Array.isArray(profileData)) {
            setPatients(
              (profileData as LinkedProfile[]).filter((p) => p.role !== 'therapist')
            );
          }
        }
      }
    } catch {
      // non-fatal
    } finally {
      setLoading(false);
    }
  };

  const handleCreateClinic = async () => {
    if (!clinicName.trim()) return;
    setCreating(true);
    try {
      const { data, error } = await supabase.rpc('create_clinic', { p_name: clinicName.trim() });
      if (error) throw new Error(error.message);
      setClinic(data as Clinic);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      Alert.alert('Error', `Could not create clinic: ${msg}`);
    }
    setCreating(false);
  };

  const handleJoinClinic = async () => {
    if (!joinCode.trim() || !activeProfile) return;
    setJoining(true);
    try {
      const { data, error } = await supabase.rpc('join_clinic', {
        p_code: joinCode.trim(),
        p_profile_id: activeProfile.id,
      });
      if (error) throw new Error(error.message);
      setClinic(data as Clinic);
      Alert.alert('Joined!', 'You are now linked to the clinic.');
      setJoinCode('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      if (msg.includes('not found')) {
        Alert.alert('Invalid Code', 'No clinic found with that code.');
      } else {
        Alert.alert('Error', msg);
      }
    }
    setJoining(false);
  };

  return (
    <Animated.View style={[styles.container, { opacity: fadeIn }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.heading}>Clinic</Text>
        <View style={{ width: 50 }} />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.orange} style={{ marginTop: SPACING.xl }} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {clinic ? (
            <>
              <View style={styles.clinicCard}>
                <Text style={styles.clinicName}>{clinic.name}</Text>
                <View style={styles.codeRow}>
                  <Text style={styles.codeLabel}>Clinic Code:</Text>
                  <Text style={styles.codeValue}>{clinic.code}</Text>
                </View>
                <Text style={styles.codeHint}>
                  Share this code with parents to link their child's profile
                </Text>
              </View>

              {isTherapist && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Linked Patients</Text>
                  {patients.length === 0 ? (
                    <Text style={styles.emptyText}>
                      No patients linked yet. Share your clinic code.
                    </Text>
                  ) : (
                    patients.map((p) => (
                      <View key={p.id} style={styles.patientRow}>
                        <Text style={styles.patientEmoji}>
                          {p.role === 'patient' ? '👶' : '👨‍👩‍👧'}
                        </Text>
                        <View style={styles.patientInfo}>
                          <Text style={styles.patientName}>{p.name}</Text>
                          <Text style={styles.patientRole}>{p.role}</Text>
                        </View>
                        <Pressable
                          onPress={() => router.push(`/reports?profileId=${p.id}`)}
                        >
                          <Text style={styles.viewReport}>📊</Text>
                        </Pressable>
                      </View>
                    ))
                  )}
                </View>
              )}
            </>
          ) : isTherapist ? (
            <View style={styles.createSection}>
              <Text style={styles.sectionTitle}>Create Your Clinic</Text>
              <TextInput
                style={styles.input}
                value={clinicName}
                onChangeText={setClinicName}
                placeholder="Clinic name"
                placeholderTextColor={COLORS.textLight}
              />
              <Pressable
                style={[styles.btn, { backgroundColor: COLORS.green }]}
                onPress={handleCreateClinic}
                disabled={creating}
              >
                {creating ? (
                  <ActivityIndicator color={COLORS.textInverse} size="small" />
                ) : (
                  <Text style={styles.btnText}>Create Clinic</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <View style={styles.createSection}>
              <Text style={styles.sectionTitle}>Join a Clinic</Text>
              <Text style={styles.joinHint}>
                Enter the clinic code provided by your therapist
              </Text>
              <TextInput
                style={[styles.input, styles.codeInput]}
                value={joinCode}
                onChangeText={setJoinCode}
                placeholder="XXXXXX"
                placeholderTextColor={COLORS.textLight}
                autoCapitalize="characters"
                maxLength={6}
              />
              <Pressable
                style={[styles.btn, { backgroundColor: COLORS.blue }]}
                onPress={handleJoinClinic}
                disabled={joining}
              >
                {joining ? (
                  <ActivityIndicator color={COLORS.textInverse} size="small" />
                ) : (
                  <Text style={styles.btnText}>Join Clinic</Text>
                )}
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
  content: {
    gap: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  clinicCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 2,
    borderColor: COLORS.blue,
    gap: SPACING.sm,
  },
  clinicName: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '900',
    color: COLORS.text,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  codeLabel: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textLight,
    fontWeight: '600',
  },
  codeValue: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '900',
    color: COLORS.orange,
    letterSpacing: 4,
  },
  codeHint: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textLight,
    fontStyle: 'italic',
  },
  section: {
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: FONT_SIZE.md,
    fontWeight: '800',
    color: COLORS.text,
  },
  emptyText: {
    color: COLORS.textLight,
    fontSize: FONT_SIZE.sm,
  },
  patientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
    gap: SPACING.md,
  },
  patientEmoji: {
    fontSize: 28,
  },
  patientInfo: {
    flex: 1,
  },
  patientName: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '800',
    color: COLORS.text,
  },
  patientRole: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textLight,
    textTransform: 'uppercase',
  },
  viewReport: {
    fontSize: 24,
  },
  createSection: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
    gap: SPACING.md,
  },
  joinHint: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textLight,
  },
  input: {
    backgroundColor: COLORS.backgroundAlt,
    borderRadius: BORDER_RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    fontSize: FONT_SIZE.sm,
    color: COLORS.text,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
  },
  codeInput: {
    textAlign: 'center',
    fontSize: FONT_SIZE.xl,
    fontWeight: '900',
    letterSpacing: 8,
  },
  btn: {
    paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: FONT_SIZE.md,
    fontWeight: '900',
    color: COLORS.textInverse,
  },
});
