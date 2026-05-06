import { supabase } from './supabase';

export interface SessionSummary {
  id: string;
  started_at: string;
  ended_at: string | null;
  game_mode: string;
  num_pairs: number;
  messy: boolean;
  fade_percentage: number;
  total_correct: number;
  total_incorrect: number;
  correct_first_try: number;
  longest_streak: number;
  effective_deck_size: number;
}

export interface CardAccuracy {
  card_id: string;
  total: number;
  correct: number;
  incorrect: number;
  accuracy: number;
  avg_response_ms: number;
}

export interface DailyAccuracy {
  date: string;
  total: number;
  correct: number;
  accuracy: number;
}

export async function getSessionHistory(
  profileId: string,
  limit = 50,
): Promise<SessionSummary[]> {
  const { data, error } = await supabase.rpc('get_session_history', {
    p_profile_id: profileId,
    p_limit: limit,
  });
  if (error || !Array.isArray(data)) return [];
  return data as SessionSummary[];
}

export async function getDailyAccuracy(
  profileId: string,
  days = 30,
): Promise<DailyAccuracy[]> {
  const { data, error } = await supabase.rpc('get_daily_accuracy', {
    p_profile_id: profileId,
    p_days: days,
  });
  if (error || !Array.isArray(data)) return [];
  return data as DailyAccuracy[];
}

export async function getCardAccuracies(
  profileId: string,
): Promise<CardAccuracy[]> {
  const { data, error } = await supabase.rpc('get_card_accuracies', {
    p_profile_id: profileId,
  });
  if (error || !Array.isArray(data)) return [];
  return data as CardAccuracy[];
}

export async function getOverallStats(profileId: string): Promise<{
  totalSessions: number;
  totalCorrect: number;
  totalIncorrect: number;
  avgAccuracy: number;
  avgResponseMs: number;
  avgStreak: number;
  bounceBackRate: number;
}> {
  const { data, error } = await supabase.rpc('get_overall_stats', {
    p_profile_id: profileId,
  });

  if (error || !data) {
    return {
      totalSessions: 0,
      totalCorrect: 0,
      totalIncorrect: 0,
      avgAccuracy: 0,
      avgResponseMs: 0,
      avgStreak: 0,
      bounceBackRate: 0,
    };
  }

  const stats = data as {
    totalSessions: number;
    totalCorrect: number;
    totalIncorrect: number;
    avgAccuracy: number;
    avgResponseMs: number;
    avgStreak: number;
  };

  return { ...stats, bounceBackRate: 0 };
}
