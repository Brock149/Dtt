/**
 * Pack example cards into the play area under the HUD.
 * Pure helpers — unit-testable.
 */

export interface CardLayoutInput {
  count: number;
  areaWidth: number;
  areaHeight: number;
  /** Prefer looser spacing when true (iPad / large). */
  roomy?: boolean;
}

export interface CardLayout {
  cols: number;
  rows: number;
  cardWidth: number;
  cardHeight: number;
  gap: number;
}

const ASPECT = 1.22; // height / width target
const MIN_GAP = 4;
const MAX_GAP = 12;

/** Choose columns so cards fit without overflowing the play area. */
export function computeCardLayout(input: CardLayoutInput): CardLayout {
  const count = Math.max(1, input.count);
  const W = Math.max(80, input.areaWidth);
  const H = Math.max(80, input.areaHeight);
  const roomy = input.roomy ?? false;

  // Candidate column counts: denser for more cards / smaller phones.
  const candidates: number[] = [];
  if (count <= 3) candidates.push(1, 2);
  else if (count <= 4) candidates.push(2, 1);
  else if (count <= 6) candidates.push(3, 2, 4);
  else if (count <= 8) candidates.push(4, 3, 5);
  else candidates.push(5, 4, 3, 6);

  let best: CardLayout | null = null;
  let bestScore = -Infinity;

  for (const cols of candidates) {
    const rows = Math.ceil(count / cols);
    for (const gap of roomy ? [10, 8, 6] : [8, 6, 4]) {
      const cellW = (W - gap * (cols + 1)) / cols;
      const cellH = (H - gap * (rows + 1)) / rows;
      if (cellW < 36 || cellH < 40) continue;

      // Fit card into cell preserving aspect, with a soft max so iPad doesn't get huge.
      const maxW = roomy ? 200 : 160;
      let cardWidth = Math.min(cellW, maxW);
      let cardHeight = cardWidth * ASPECT;
      if (cardHeight > cellH) {
        cardHeight = cellH;
        cardWidth = cardHeight / ASPECT;
      }
      if (cardWidth < 36 || cardHeight < 40) continue;

      const usedW = cols * cardWidth + (cols + 1) * gap;
      const usedH = rows * cardHeight + (rows + 1) * gap;
      if (usedW > W + 0.5 || usedH > H + 0.5) continue;

      // Prefer larger cards; slight preference for fewer columns when sizes tie.
      const area = cardWidth * cardHeight;
      const marginSlack = (W - usedW) + (H - usedH);
      const score = area * 10 + marginSlack - cols * 2;
      if (score > bestScore) {
        bestScore = score;
        best = {
          cols,
          rows,
          cardWidth: Math.floor(cardWidth),
          cardHeight: Math.floor(cardHeight),
          gap: Math.max(MIN_GAP, Math.min(MAX_GAP, gap)),
        };
      }
    }
  }

  if (best) return best;

  // Fallback: squeeze everything into a dense grid.
  const cols = Math.min(count, Math.max(2, Math.ceil(Math.sqrt(count * (W / H)))));
  const rows = Math.ceil(count / cols);
  const gap = MIN_GAP;
  const cardWidth = Math.max(32, Math.floor((W - gap * (cols + 1)) / cols));
  const cardHeight = Math.max(
    36,
    Math.floor(Math.min((H - gap * (rows + 1)) / rows, cardWidth * ASPECT))
  );
  return { cols, rows, cardWidth, cardHeight, gap };
}
