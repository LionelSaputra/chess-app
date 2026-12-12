import { Chess, type PieceSymbol } from 'chess.js';
import type {
  EngineScore,
  GameReviewData,
  MoveClassification,
  PieceColor,
  PlyAnalysis,
  SavedGame,
} from '../types/chess';
import { detectGameOpening, matchOpeningBook } from '../data/ecoBook';
import { explainMove, isTacticalSacrifice, uciToSan } from './coachEngine';
import {
  classifyMove,
  computeGameAccuracy,
  createEmptyCounts,
  estimatePerformanceElo,
  scoreToWinPercentForColor,
} from './moveClassifier';
import { stockfishService } from './stockfishWorker';

export interface ReviewProgress {
  current: number;
  total: number;
  phase: 'evaluating' | 'refining' | 'done';
}

/**
 * Runs full-game Stockfish analysis using Selective MultiPV:
 * - Pass 1 evaluates every position with MultiPV 1 (capped movetime) so a 40-move game finishes in ~12-25s.
 * - Pass 2 refines up to 10 critical plies with MultiPV 2 to detect true "Great" only-moves accurately.
 */
export async function reviewSavedGame(
  game: SavedGame,
  onProgress?: (p: ReviewProgress) => void,
  signal?: AbortSignal,
): Promise<GameReviewData> {
  const chess = new Chess();
  const totalPlies = game.movesUci.length;

  interface PositionStep {
    ply: number;
    fenBefore: string;
    fenAfter: string;
    uci: string;
    san: string;
    color: PieceColor;
    isBook: boolean;
  }

  const steps: PositionStep[] = [];
  const prefix: string[] = [];
  for (let i = 0; i < totalPlies; i++) {
    const uci = game.movesUci[i];
    const fenBefore = chess.fen();
    const m = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4] as PieceSymbol | undefined,
    });
    if (!m) break;
    prefix.push(uci);
    steps.push({
      ply: i + 1,
      fenBefore,
      fenAfter: chess.fen(),
      uci,
      san: m.san,
      color: m.color,
      isBook: i < 10 && matchOpeningBook(prefix) !== null,
    });
  }

  const opening = detectGameOpening(game.movesUci);

  // Pass 1: evaluate every position once (positions 0 .. steps.length)
  interface PosEval {
    score: EngineScore;
    bestMove: string;
    pvUci: string[];
  }
  const posEvals: PosEval[] = [];
  const totalPositions = steps.length + 1;

  for (let idx = 0; idx < totalPositions; idx++) {
    if (signal?.aborted) throw new DOMException('Review dibatalkan', 'AbortError');
    onProgress?.({ current: idx, total: totalPositions, phase: 'evaluating' });

    const fen = idx === 0 ? new Chess().fen() : steps[idx - 1].fenAfter;
    const temp = new Chess(fen);

    if (temp.isCheckmate()) {
      const winnerSign = temp.turn() === 'w' ? -1 : 1;
      posEvals.push({
        score: { type: 'mate', value: winnerSign, delivered: true },
        bestMove: '',
        pvUci: [],
      });
      continue;
    }
    if (temp.isDraw()) {
      posEvals.push({ score: { type: 'cp', value: 0 }, bestMove: '', pvUci: [] });
      continue;
    }

    // Slight adaptive movetime so longer games stay snappy
    const movetimeMs = totalPlies > 70 ? 130 : 185;
    const res = await stockfishService.analyzePosition(fen, {
      depth: 13,
      movetimeMs,
      multiPv: 1,
      skillLevel: 20,
      signal,
    });

    posEvals.push({
      score: res.topScore,
      bestMove: res.bestMove,
      pvUci: res.lines[0]?.uciMoves ?? (res.bestMove ? [res.bestMove] : []),
    });
  }

  // Pass 2: Selective MultiPV 2 on up to 8 candidate critical plies (non-book engine-best moves in sharp positions)
  const secondBestGaps = new Map<number, number>();
  const criticalIndices: number[] = [];
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    if (st.isBook) continue;
    const before = posEvals[i];
    const after = posEvals[i + 1];
    const isBest = before.bestMove === st.uci;
    const winBefore = scoreToWinPercentForColor(before.score, st.color);
    const winAfter = scoreToWinPercentForColor(after.score, st.color);
    const winLoss = Math.max(0, winBefore - winAfter);
    if (isBest && winLoss <= 2 && winAfter >= 35 && winAfter <= 92) {
      criticalIndices.push(i);
    }
  }

  const refineList = criticalIndices.slice(0, 8);
  for (let k = 0; k < refineList.length; k++) {
    if (signal?.aborted) throw new DOMException('Review dibatalkan', 'AbortError');
    onProgress?.({ current: k + 1, total: refineList.length, phase: 'refining' });
    const idx = refineList[k];
    const st = steps[idx];
    const res = await stockfishService.analyzePosition(st.fenBefore, {
      depth: 12,
      movetimeMs: 180,
      multiPv: 2,
      skillLevel: 20,
      signal,
    });
    if (res.lines.length >= 2) {
      const w1 = scoreToWinPercentForColor(res.lines[0].score, st.color);
      const w2 = scoreToWinPercentForColor(res.lines[1].score, st.color);
      secondBestGaps.set(idx, Math.max(0, w1 - w2));
    }
  }

  // Build final PlyAnalysis list
  const plies: PlyAnalysis[] = [];
  const counts: Record<PieceColor, Record<MoveClassification, number>> = {
    w: createEmptyCounts(),
    b: createEmptyCounts(),
  };

  let prevWinLoss = 0;
  const whiteAccs: number[] = [];
  const blackAccs: number[] = [];

  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    const evalBefore = posEvals[i].score;
    const evalAfter = posEvals[i + 1].score;
    const bestMoveUci = posEvals[i].bestMove;
    const pvUci = posEvals[i].pvUci;
    const isEngineBest = bestMoveUci === st.uci;
    const isSac = !st.isBook && isTacticalSacrifice(st.fenBefore, st.uci);

    const { classification, accuracy, winLoss } = classifyMove({
      color: st.color,
      evalBefore,
      evalAfter,
      isBook: st.isBook,
      isEngineBest,
      secondBestGap: secondBestGaps.get(i),
      isSacrifice: isSac,
      opponentJustBlundered: prevWinLoss >= 15,
    });

    counts[st.color][classification] += 1;
    // Exclude opening book moves from game accuracy average so memorized openings don't inflate blundered games
    if (classification !== 'book') {
      if (st.color === 'w') whiteAccs.push(accuracy);
      else blackAccs.push(accuracy);
    }

    const coach = explainMove({
      ply: st.ply,
      fenBefore: st.fenBefore,
      fenAfter: st.fenAfter,
      playedUci: st.uci,
      playedSan: st.san,
      color: st.color,
      classification,
      evalBefore,
      evalAfter,
      bestMoveUci,
      pvUci,
      refutationPvUci: posEvals[i + 1].pvUci,
      openingName: opening?.name,
    });

    plies.push({
      ply: st.ply,
      fenBefore: st.fenBefore,
      fenAfter: st.fenAfter,
      san: st.san,
      uci: st.uci,
      color: st.color,
      evalBefore,
      evalAfter,
      bestMoveUci,
      bestMoveSan: uciToSan(st.fenBefore, bestMoveUci),
      pvUci,
      secondBestGap: secondBestGaps.get(i),
      classification,
      accuracy,
      coach,
    });

    prevWinLoss = winLoss;
  }

  const whiteAccuracy = computeGameAccuracy(whiteAccs);
  const blackAccuracy = computeGameAccuracy(blackAccs);
  const userAccuracy = game.userColor === 'w' ? whiteAccuracy : blackAccuracy;

  onProgress?.({ current: totalPositions, total: totalPositions, phase: 'done' });

  return {
    whiteAccuracy,
    blackAccuracy,
    estimatedElo: estimatePerformanceElo(userAccuracy, game.botElo, game.result),
    counts,
    plies,
    analyzedAt: Date.now(),
  };
}
