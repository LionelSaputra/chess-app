import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { extractPersonalPuzzles } from '../personalPuzzles';
import { createEmptyCounts } from '../moveClassifier';
import type { SavedGame } from '../../types/chess';

describe('extractPersonalPuzzles', () => {
  it('extracts legal personal puzzles only from user blunders, mistakes, and misses', () => {
    const startFen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
    const game: SavedGame = {
      id: 'g-pers',
      createdAt: Date.now(),
      botId: 'raka-1100',
      botName: 'Raka',
      botElo: 1100,
      userColor: 'w',
      mode: 'challenge',
      result: 'loss',
      termination: 'Skakmat',
      movesUci: ['e2e4'],
      movesSan: ['e4'],
      finalFen: startFen,
      review: {
        whiteAccuracy: 60,
        blackAccuracy: 80,
        estimatedElo: 950,
        counts: { w: createEmptyCounts(), b: createEmptyCounts() },
        analyzedAt: Date.now(),
        plies: [
          {
            ply: 7,
            fenBefore: startFen,
            fenAfter: startFen,
            san: 'Qe2',
            uci: 'h5e2',
            color: 'w',
            evalBefore: { type: 'mate', value: 1 },
            evalAfter: { type: 'cp', value: 0 },
            bestMoveUci: 'h5f7',
            bestMoveSan: 'Qxf7#',
            pvUci: ['h5f7'],
            classification: 'miss',
            accuracy: 15,
            coach: {
              headline: 'Miss — Qe2',
              explanation: 'Melewatkan skakmat di f7.',
              bestIdea: 'Mainkan Qxf7# untuk skakmat langsung.',
              arrows: [],
              motifTags: ['Missed Mate'],
            },
          },
          {
            // Opponent blunder -> must NOT be included
            ply: 8,
            fenBefore: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
            fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
            san: 'a6',
            uci: 'a7a6',
            color: 'b',
            evalBefore: { type: 'cp', value: 20 },
            evalAfter: { type: 'cp', value: 250 },
            bestMoveUci: 'e7e5',
            pvUci: ['e7e5'],
            classification: 'blunder',
            accuracy: 20,
            coach: { headline: 'Blunder', explanation: 'Bad', arrows: [], motifTags: [] },
          },
          {
            // User's best move -> must NOT be included
            ply: 1,
            fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
            fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
            san: 'e4',
            uci: 'e2e4',
            color: 'w',
            evalBefore: { type: 'cp', value: 20 },
            evalAfter: { type: 'cp', value: 20 },
            bestMoveUci: 'e2e4',
            pvUci: ['e2e4'],
            classification: 'best',
            accuracy: 100,
            coach: { headline: 'Best', explanation: 'Good', arrows: [], motifTags: [] },
          },
        ],
      },
    };

    const puzzles = extractPersonalPuzzles([game]);
    expect(puzzles).toHaveLength(1);
    expect(puzzles[0].source).toBe('personal');
    expect(puzzles[0].movesUci).toEqual(['h5f7']);
    expect(puzzles[0].themes).toContain('mate2');

    const c = new Chess(puzzles[0].fen);
    expect(c.move({ from: 'h5', to: 'f7' })).not.toBeNull();
    expect(c.isCheckmate()).toBe(true);
  });

  it('keeps odd-length 3-ply legal PV lines and trims 2-ply PVs to 1-ply player moves', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const baseGame = (pvUci: string[]): SavedGame => ({
      id: `g-${pvUci.length}`,
      createdAt: Date.now(),
      botId: 'budi-400',
      botName: 'Budi',
      botElo: 800,
      userColor: 'w',
      mode: 'challenge',
      result: 'loss',
      termination: 'Skakmat',
      movesUci: ['a2a3'],
      movesSan: ['a3'],
      finalFen: fen,
      review: {
        whiteAccuracy: 50,
        blackAccuracy: 80,
        estimatedElo: 700,
        counts: { w: createEmptyCounts(), b: createEmptyCounts() },
        analyzedAt: Date.now(),
        plies: [
          {
            ply: 1,
            fenBefore: fen,
            fenAfter: fen,
            san: 'a3',
            uci: 'a2a3',
            color: 'w',
            evalBefore: { type: 'cp', value: 20 },
            evalAfter: { type: 'cp', value: -200 },
            bestMoveUci: 'e2e4',
            bestMoveSan: 'e4',
            pvUci,
            classification: 'blunder',
            accuracy: 10,
            coach: { headline: 'Blunder', explanation: 'Bad', arrows: [], motifTags: [] },
          },
        ],
      },
    });

    // 2-ply PV trimmed to 1-ply so puzzle ends on player's move
    expect(extractPersonalPuzzles([baseGame(['e2e4', 'e7e5'])])[0].movesUci).toEqual(['e2e4']);
    // 3-ply PV kept intact
    expect(extractPersonalPuzzles([baseGame(['e2e4', 'e7e5', 'g1f3'])])[0].movesUci).toEqual([
      'e2e4',
      'e7e5',
      'g1f3',
    ]);
  });
});
