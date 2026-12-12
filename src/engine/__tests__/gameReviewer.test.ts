import { afterEach, describe, expect, it, vi } from 'vitest';
import { Chess } from 'chess.js';
import { reviewSavedGame } from '../gameReviewer';
import { parseInfoLine, stockfishService } from '../stockfishWorker';
import type { SavedGame } from '../../types/chess';

describe('gameReviewer & stockfishWorker UCI parsing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses UCI info lines and normalizes cp and mate scores to White perspective', () => {
    const wCp = parseInfoLine('info depth 14 multipv 1 score cp 85 pv e2e4 e7e5', 1);
    expect(wCp).toEqual({
      multipv: 1,
      depth: 14,
      score: { type: 'cp', value: 85 },
      uciMoves: ['e2e4', 'e7e5'],
    });

    const bCp = parseInfoLine('info depth 12 multipv 2 score cp 120 pv d7d5 d2d4', -1);
    expect(bCp?.score).toEqual({ type: 'cp', value: -120 });
    expect(bCp?.multipv).toBe(2);

    const wMate = parseInfoLine('info depth 18 score mate 2 pv d1h5 g7g6 h5e5', 1);
    expect(wMate?.score).toEqual({ type: 'mate', value: 2 });

    const bMate = parseInfoLine('info depth 18 score mate 1 pv d8h4', -1);
    expect(bMate?.score).toEqual({ type: 'mate', value: -1 });

    expect(parseInfoLine('info depth 10 seldepth 12 nodes 5000', 1)).toBeNull();
  });

  it('scores the checkmating move in Fool’s Mate as best with 100% accuracy', async () => {
    const ucis = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
    const c = new Chess();
    const sans: string[] = [];
    for (const u of ucis) {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4) });
      if (m) sans.push(m.san);
    }

    const game: SavedGame = {
      id: 'fools-mate',
      createdAt: Date.now(),
      botId: 'budi-400',
      botName: 'Budi',
      botElo: 400,
      userColor: 'b',
      mode: 'challenge',
      result: 'win',
      termination: 'Skakmat',
      movesUci: ucis,
      movesSan: sans,
      finalFen: c.fen(),
    };

    const mockByFen = new Map<string, { bestMove: string; score: { type: 'cp' | 'mate'; value: number } }>([
      // Start position
      ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { bestMove: 'e2e4', score: { type: 'cp', value: 20 } }],
      // After 1. f3
      ['rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 1', { bestMove: 'e7e5', score: { type: 'cp', value: -50 } }],
      // After 1... e5
      ['rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', { bestMove: 'e2e4', score: { type: 'cp', value: -45 } }],
      // After 2. g4 (blunder into mate in 1)
      ['rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', { bestMove: 'd8h4', score: { type: 'mate', value: -1 } }],
    ]);

    vi.spyOn(stockfishService, 'analyzePosition').mockImplementation(async (fen) => {
      const hit = mockByFen.get(fen) ?? { bestMove: 'e2e4', score: { type: 'cp' as const, value: 0 } };
      return {
        bestMove: hit.bestMove,
        topScore: hit.score,
        lines: [{ multipv: 1, depth: 13, score: hit.score, uciMoves: [hit.bestMove] }],
      };
    });

    const review = await reviewSavedGame(game);
    const matePly = review.plies[3];

    expect(matePly.san).toBe('Qh4#');
    expect(matePly.evalAfter).toEqual({ type: 'mate', value: -1, delivered: true });
    expect(matePly.classification).toBe('best');
    expect(matePly.accuracy).toBe(100);
    expect(review.blackAccuracy).toBeGreaterThanOrEqual(95);
    expect(review.plies[2].classification).toBe('blunder');
  });

  it('returns exact mate/draw scores directly from stockfishService.analyzePosition on terminal FENs', async () => {
    // Fool's mate delivered by Black (White to move, in checkmate -> Black won -> -1 delivered)
    const mateBlackWon = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
    const mateRes = await stockfishService.analyzePosition(mateBlackWon);
    expect(mateRes.topScore).toEqual({ type: 'mate', value: -1, delivered: true });

    // Stalemate -> exact 0.0 draw
    const stalemateFen = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';
    const drawRes = await stockfishService.analyzePosition(stalemateFen);
    expect(drawRes.topScore).toEqual({ type: 'cp', value: 0 });
  });
});
