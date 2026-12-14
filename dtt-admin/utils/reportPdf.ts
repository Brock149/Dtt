import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  ArraySizeBreakdown,
  CardAccuracyItem,
  ClientReportSummary,
  MessyBreakdown,
  SessionSeriesItem,
} from '../stores/adminStore';

function esc(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function ms(value: number | null | undefined): string {
  if (!value) return '—';
  return `${(value / 1000).toFixed(2)}s`;
}

export interface ReportPdfInput {
  clientName: string;
  programName: string;
  days: number;
  generatedAt: string;
  report: ClientReportSummary;
  series: SessionSeriesItem[];
  arrayBreakdown: ArraySizeBreakdown[];
  messyBreakdown: MessyBreakdown[];
  cards: CardAccuracyItem[];
}

export async function exportReportPdf(input: ReportPdfInput): Promise<{ error: string | null }> {
  try {
    const { uri } = await Print.printToFileAsync({ html: buildHtml(input) });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: `${input.clientName} report`,
        UTI: 'com.adobe.pdf',
      });
    }
    return { error: null };
  } catch (err) {
    return { error: (err as Error).message };
  }
}

function buildHtml(input: ReportPdfInput): string {
  const r = input.report;
  const sizes = input.arrayBreakdown
    .map((row) => `<tr><td>${esc(row.num_pairs)} cards</td><td>${esc(row.sessions)}</td><td>${esc(row.avg_accuracy)}%</td><td>${esc(ms(row.avg_correct_ms))}</td><td>${esc(row.avg_streak)}</td></tr>`)
    .join('');
  const messy = input.messyBreakdown
    .map((row) => `<tr><td>${row.messy ? 'Messy' : 'Normal'}</td><td>${esc(row.sessions)}</td><td>${esc(row.avg_accuracy)}%</td><td>${esc(ms(row.avg_correct_ms))}</td></tr>`)
    .join('');
  const cards = input.cards
    .slice(0, 15)
    .map((row) => `<tr><td>${esc(row.card_label)}</td><td>${esc(row.total_shown)}</td><td>${esc(row.correct)}</td><td>${esc(row.incorrect)}</td><td>${esc(row.accuracy)}%</td><td>${esc(ms(row.avg_response_ms))}</td></tr>`)
    .join('');
  const sessions = [...input.series].reverse().map((row) => {
    const when = new Date(row.started_at).toLocaleString();
    return `<tr><td>${esc(when)}</td><td>${esc(row.preset_name ?? '')}</td><td>${esc(row.num_pairs)} cards</td><td>${esc(row.accuracy)}%</td><td>${esc(row.correct_first_try)}/${esc(row.total_correct)}</td></tr>`;
  }).join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, sans-serif; color: #1E293B; padding: 28px; font-size: 12px; }
    h1 { font-size: 18px; letter-spacing: 1px; margin-bottom: 4px; }
    h2 { font-size: 13px; margin: 22px 0 8px; border-bottom: 1px solid #1E293B; padding-bottom: 4px; }
    p { margin: 2px 0; }
    .note { color: #64748B; font-style: italic; margin-top: 8px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th, td { border-bottom: 1px solid #E2E8F0; text-align: left; padding: 5px 6px; }
    th { color: #64748B; font-size: 10px; text-transform: uppercase; }
  </style>
</head>
<body>
  <h1>CLINICAL DATA REPORT</h1>
  <p><strong>Client:</strong> ${esc(input.clientName)}</p>
  <p><strong>Program:</strong> ${esc(input.programName)}</p>
  <p><strong>Period:</strong> Last ${esc(input.days)} days</p>
  <p><strong>Generated:</strong> ${esc(input.generatedAt)}</p>
  <p class="note">Accuracy is first-try correct divided by finished cards. A wrong press is counted beside that, not inside the percentage. Each array size stays in its own row.</p>

  <h2>1. Summary</h2>
  <table>
    <tr><td>Sessions</td><td>${esc(r.sessions)}</td></tr>
    <tr><td>Cards played</td><td>${esc(r.totalCardsPlayed)}</td></tr>
    <tr><td>First-try correct</td><td>${esc(r.correctFirstTry)} (${esc(r.accuracy)}%)</td></tr>
    <tr><td>Trials that needed a retry</td><td>${esc(r.incorrectTrials)} (${esc(r.errorRate)}%)</td></tr>
    <tr><td>Wrong presses</td><td>${esc(r.totalIncorrectPresses)}</td></tr>
    <tr><td>Best streak</td><td>${esc(r.bestStreak)}</td></tr>
    <tr><td>Average correct response</td><td>${esc(ms(r.avgCorrectResponseMs))}</td></tr>
    <tr><td>Average incorrect response</td><td>${esc(ms(r.avgIncorrectResponseMs))}</td></tr>
  </table>

  <h2>2. Array size</h2>
  <table>
    <tr><th>Size</th><th>Sessions</th><th>Accuracy</th><th>Avg response</th><th>Avg streak</th></tr>
    ${sizes || '<tr><td colspan="5">No sessions</td></tr>'}
  </table>

  <h2>3. Display</h2>
  <table>
    <tr><th>Condition</th><th>Sessions</th><th>Accuracy</th><th>Avg response</th></tr>
    ${messy || '<tr><td colspan="4">No sessions</td></tr>'}
  </table>

  <h2>4. Cards, hardest first</h2>
  <table>
    <tr><th>Card</th><th>Trials</th><th>First try</th><th>Retries</th><th>Accuracy</th><th>Avg response</th></tr>
    ${cards || '<tr><td colspan="6">No card data</td></tr>'}
  </table>

  <h2>5. Sessions</h2>
  <table>
    <tr><th>When</th><th>Preset</th><th>Array</th><th>Accuracy</th><th>First try / cards</th></tr>
    ${sessions || '<tr><td colspan="5">No sessions</td></tr>'}
  </table>
</body>
</html>`;
}
