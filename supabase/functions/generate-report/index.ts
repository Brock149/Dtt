// Supabase Edge Function: generate-report
// Deploy with: supabase functions deploy generate-report
// Invoke: POST /functions/v1/generate-report { profile_id, start_date, end_date }

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    const { profile_id, start_date, end_date } = await req.json();

    if (!profile_id) {
      return new Response(JSON.stringify({ error: 'profile_id required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const dateFrom = start_date || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const dateTo = end_date || new Date().toISOString();

    // Fetch profile
    const { data: profile } = await supabase
      .from('profiles')
      .select('name, role')
      .eq('id', profile_id)
      .single();

    // Fetch sessions
    const { data: sessions } = await supabase
      .from('game_sessions')
      .select('*')
      .eq('profile_id', profile_id)
      .gte('started_at', dateFrom)
      .lte('started_at', dateTo)
      .order('started_at');

    // Fetch events
    const sessionIds = (sessions ?? []).map((s: Record<string, unknown>) => s.id);
    let events: Record<string, unknown>[] = [];
    if (sessionIds.length > 0) {
      const { data } = await supabase
        .from('session_events')
        .select('*')
        .in('session_id', sessionIds)
        .order('timestamp_ms');
      events = data ?? [];
    }

    // Compute stats
    const totalSessions = sessions?.length ?? 0;
    const totalCorrect = events.filter((e) => e.event_type === 'correct').length;
    const totalIncorrect = events.filter((e) => e.event_type === 'incorrect').length;
    const totalAttempts = totalCorrect + totalIncorrect;
    const accuracy = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

    const responseTimes = events
      .filter((e) => e.response_time_ms && (e.response_time_ms as number) > 0)
      .map((e) => e.response_time_ms as number);
    const avgResponseMs = responseTimes.length > 0
      ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
      : 0;

    const longestStreak = Math.max(0, ...(sessions ?? []).map((s: Record<string, unknown>) => (s.longest_streak as number) ?? 0));

    // Build HTML
    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>DTT Match Progress Report</title>
  <style>
    body { font-family: -apple-system, system-ui, sans-serif; padding: 40px; color: #2D3436; max-width: 800px; margin: auto; }
    h1 { color: #42BFDD; border-bottom: 3px solid #FFE0B2; padding-bottom: 10px; }
    h2 { color: #FF9F43; margin-top: 30px; }
    .stats { display: flex; gap: 20px; margin: 20px 0; }
    .stat { flex: 1; background: #FFF3E0; border-radius: 12px; padding: 16px; text-align: center; }
    .stat-value { font-size: 28px; font-weight: 900; color: #42BFDD; }
    .stat-label { font-size: 11px; color: #636E72; text-transform: uppercase; letter-spacing: 1px; }
    table { width: 100%; border-collapse: collapse; margin: 15px 0; }
    th { background: #FFF3E0; padding: 8px 12px; text-align: left; font-size: 12px; text-transform: uppercase; color: #636E72; }
    td { padding: 8px 12px; border-bottom: 1px solid #FFE0B2; font-size: 14px; }
    .footer { margin-top: 40px; padding-top: 20px; border-top: 2px solid #FFE0B2; font-size: 12px; color: #636E72; }
  </style>
</head>
<body>
  <h1>DTT Match Progress Report</h1>
  <p><strong>Patient:</strong> ${profile?.name ?? 'Unknown'}</p>
  <p><strong>Period:</strong> ${new Date(dateFrom).toLocaleDateString()} - ${new Date(dateTo).toLocaleDateString()}</p>

  <h2>Overview</h2>
  <div class="stats">
    <div class="stat"><div class="stat-value">${totalSessions}</div><div class="stat-label">Sessions</div></div>
    <div class="stat"><div class="stat-value">${accuracy}%</div><div class="stat-label">Accuracy</div></div>
    <div class="stat"><div class="stat-value">${(avgResponseMs / 1000).toFixed(1)}s</div><div class="stat-label">Avg Response</div></div>
    <div class="stat"><div class="stat-value">${longestStreak}</div><div class="stat-label">Best Streak</div></div>
  </div>

  <h2>Session History</h2>
  <table>
    <tr><th>Date</th><th>Cards</th><th>Mode</th><th>Score</th><th>Streak</th></tr>
    ${(sessions ?? []).map((s: Record<string, unknown>) => `
    <tr>
      <td>${new Date(s.started_at as string).toLocaleDateString()}</td>
      <td>${s.num_pairs}</td>
      <td>${s.game_mode}${s.messy ? ' 🌀' : ''}</td>
      <td>${s.correct_first_try}/${s.effective_deck_size}</td>
      <td>${s.longest_streak}</td>
    </tr>`).join('')}
  </table>

  <div class="footer">
    Generated by DTT Match on ${new Date().toLocaleDateString()} at ${new Date().toLocaleTimeString()}
  </div>
</body>
</html>`;

    return new Response(JSON.stringify({ html, stats: { totalSessions, accuracy, avgResponseMs, longestStreak } }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
