import type { EngineScore, MoveClassification, PieceColor } from '../types/chess';

export interface ClassificationMeta {
  id: MoveClassification;
  label: string;
  symbol: string;
  colorHex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    id: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    colorHex: '#26c2a3',
    bgClass: 'bg-[#26c2a3]/20',
    textClass: 'text-[#26c2a3]',
    borderClass: 'border-[#26c2a3]/50',
  },
  great: {
    id: 'great',
    label: 'Great',
    symbol: '!',
    colorHex: '#5c8bb0',
    bgClass: 'bg-[#5c8bb0]/20',
    textClass: 'text-[#74a9d8]',
    borderClass: 'border-[#5c8bb0]/50',
  },
  best: {
    id: 'best',
    label: 'Best',
    symbol: '★',
    colorHex: '#81b64c',
    bgClass: 'bg-[#81b64c]/20',
    textClass: 'text-[#95c95e]',
    borderClass: 'border-[#81b64c]/50',
  },
  excellent: {
    id: 'excellent',
    label: 'Excellent',
    symbol: '✓',
    colorHex: '#96bc4b',
    bgClass: 'bg-[#96bc4b]/15',
    textClass: 'text-[#a7cf5c]',
    borderClass: 'border-[#96bc4b]/40',
  },
  good: {
    id: 'good',
    label: 'Good',
    symbol: '•',
    colorHex: '#95b776',
    bgClass: 'bg-[#95b776]/15',
    textClass: 'text-[#a8c78b]',
    borderClass: 'border-[#95b776]/35',
  },
  book: {
    id: 'book',
    label: 'Book',
    symbol: 'B',
    colorHex: '#c8a97e',
    bgClass: 'bg-[#c8a97e]/20',
    textClass: 'text-[#d8be98]',
    borderClass: 'border-[#c8a97e]/45',
  },
  inaccuracy: {
    id: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    colorHex: '#f0c15c',
    bgClass: 'bg-[#f0c15c]/20',
    textClass: 'text-[#f5cd75]',
    borderClass: 'border-[#f0c15c]/50',
  },
  mistake: {
    id: 'mistake',
    label: 'Mistake',
    symbol: '?',
    colorHex: '#e6912c',
    bgClass: 'bg-[#e6912c]/20',
    textClass: 'text-[#f0a448]',
    borderClass: 'border-[#e6912c]/50',
  },
  miss: {
    id: 'miss',
    label: 'Miss',
    symbol: '✕',
    colorHex: '#e06c55',
    bgClass: 'bg-[#e06c55]/20',
    textClass: 'text-[#ee836e]',
    borderClass: 'border-[#e06c55]/50',
  },
  blunder: {
    id: 'blunder',
    label: 'Blunder',
    symbol: '??',
    colorHex: '#ca3431',
    bgClass: 'bg-[#ca3431]/20',
    textClass: 'text-[#ef5350]',
    borderClass: 'border-[#ca3431]/55',
  },
};

/** Converts White-perspective EngineScore to White's winning probability [0, 100]. */
export function scoreToWinPercent(score: EngineScore): number {
  if (score.type === 'mate') {
    if (score.value > 0) return 100;
    if (score.value < 0) return 0;
    return 50;
  }
  const clampedCp = Math.max(-2000, Math.min(2000, score.value));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clampedCp)) - 1);
}

export function scoreToWinPercentForColor(score: EngineScore, color: PieceColor): number {
  const whiteWin = scoreToWinPercent(score);
  return color === 'w' ? whiteWin : 100 - whiteWin;
}

export function formatScore(score: EngineScore): string {
  if (score.type === 'mate') {
    if (score.delivered || score.value === 0) return '#';
    return score.value > 0 ? `M${score.value}` : `-M${Math.abs(score.value)}`;
  }
  const pawns = Math.round(score.value / 10) / 10;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

export function accuracyFromWinLoss(winLoss: number): number {
  const loss = Math.max(0, winLoss);
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, Math.round(raw * 10) / 10));
}

export interface ClassifyMoveInput {
  color: PieceColor;
  evalBefore: EngineScore;
  evalAfter: EngineScore;
  isBook: boolean;
  isEngineBest: boolean;
  /** Win% gap between best move and 2nd best move from MultiPV (player perspective). */
  secondBestGap?: number;
  /** True when move sacrifices material (leaves a piece of >= minor value exposed) while keeping strong eval. */
  isSacrifice?: boolean;
  /** True when opponent just blundered on the previous ply. */
  opponentJustBlundered?: boolean;
}

export interface ClassifyMoveResult {
  classification: MoveClassification;
  accuracy: number;
  winLoss: number;
}

export function classifyMove(input: ClassifyMoveInput): ClassifyMoveResult {
  if (input.isBook) {
    return { classification: 'book', accuracy: 100, winLoss: 0 };
  }

  const winBefore = scoreToWinPercentForColor(input.evalBefore, input.color);
  const winAfter = scoreToWinPercentForColor(input.evalAfter, input.color);
  const winLoss = Math.max(0, winBefore - winAfter);
  const accuracy = accuracyFromWinLoss(winLoss);

  // Forced mate checks from player's perspective
  const playerHadMate =
    input.evalBefore.type === 'mate' &&
    ((input.color === 'w' && input.evalBefore.value > 0) ||
      (input.color === 'b' && input.evalBefore.value < 0));
  const playerStillHasMate =
    input.evalAfter.type === 'mate' &&
    ((input.color === 'w' && input.evalAfter.value > 0) ||
      (input.color === 'b' && input.evalAfter.value < 0));
  const opponentGotMate =
    input.evalAfter.type === 'mate' &&
    ((input.color === 'w' && input.evalAfter.value < 0) ||
      (input.color === 'b' && input.evalAfter.value > 0));
  const opponentHadMate =
    input.evalBefore.type === 'mate' &&
    ((input.color === 'w' && input.evalBefore.value < 0) ||
      (input.color === 'b' && input.evalBefore.value > 0));

  // Walked directly into forced mate -> always Blunder
  if (opponentGotMate && !opponentHadMate) {
    return { classification: 'blunder', accuracy, winLoss };
  }

  // Miss: missed a forced mate or missed punishing a big opponent blunder while still not losing
  if (
    (playerHadMate && !playerStillHasMate && winAfter >= 42 && winAfter < 85) ||
    (input.opponentJustBlundered && winBefore >= 68 && winLoss > 10 && winAfter >= 42)
  ) {
    return { classification: 'miss', accuracy, winLoss };
  }

  // Blunder: massive win% drop (or throwing away mate into a losing position)
  if ((playerHadMate && !playerStillHasMate && winAfter < 42) || winLoss > 22) {
    return { classification: 'blunder', accuracy, winLoss };
  }

  if (winLoss > 12) {
    return { classification: 'mistake', accuracy, winLoss };
  }

  if (winLoss > 6) {
    return { classification: 'inaccuracy', accuracy, winLoss };
  }

  // Brilliant: genuine sacrifice that keeps or creates a winning/strong position
  if (input.isSacrifice && winLoss <= 2.5 && winAfter >= 55) {
    return { classification: 'brilliant', accuracy: Math.max(accuracy, 98), winLoss };
  }

  // Great: only-move saving or winning the game
  if (winLoss <= 1.5 && (input.secondBestGap ?? 0) >= 15) {
    return { classification: 'great', accuracy: Math.max(accuracy, 97), winLoss };
  }

  if (input.isEngineBest || winLoss <= 1.0) {
    return { classification: 'best', accuracy: Math.max(accuracy, 96), winLoss };
  }

  if (winLoss <= 3.0) {
    return { classification: 'excellent', accuracy, winLoss };
  }

  return { classification: 'good', accuracy, winLoss };
}

export function createEmptyCounts(): Record<MoveClassification, number> {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

export function estimatePerformanceElo(
  accuracy: number,
  botElo: number,
  result: 'win' | 'loss' | 'draw',
): number {
  const accBase = 400 + Math.pow(Math.max(0, Math.min(100, accuracy)) / 100, 1.8) * 2100;
  const resultAdj = result === 'win' ? 120 : result === 'loss' ? -120 : 0;
  const blended = accBase * 0.65 + (botElo + resultAdj) * 0.35;
  return Math.max(300, Math.min(2800, Math.round(blended / 25) * 25));
}
