import { describe, expect, it } from 'vitest';
import { computePersonalInsights } from '../coachInsights';
import { createEmptyCounts } from '../moveClassifier';
import type { SavedGame } from '../../types/chess';

describe('Personal Coach Insights', () => {
  it('returns null when no games have been reviewed yet', () => {
    expect(computePersonalInsights([])).toBeNull();
  });

  it('aggregates accuracy, weakest phase, and top mistake motifs across reviewed games', () => {
    const countsW = createEmptyCounts();
    countsW.blunder = 2;
    countsW.mistake = 1;
    countsW.best = 5;

    const sample: SavedGame = {
      id: 'g1',
      createdAt: Date.now(),
      botId: 'raka-1100',
      botName: 'Raka',
      botElo: 1100,
      userColor: 'w',
      mode: 'challenge',
      result: 'loss',
      termination: 'Skakmat',
      movesUci: ['e2e4', 'e7e5'],
      movesSan: ['e4', 'e5'],
      finalFen: '8/8/8/8/8/8/8/8 w - - 0 1',
      review: {
        whiteAccuracy: 74.5,
        blackAccuracy: 88.0,
        estimatedElo: 1050,
        counts: { w: countsW, b: createEmptyCounts() },
        analyzedAt: Date.now(),
        plies: [
          {
            ply: 1,
            fenBefore: '',
            fenAfter: '',
            san: 'e4',
            uci: 'e2e4',
            color: 'w',
            evalBefore: { type: 'cp', value: 20 },
            evalAfter: { type: 'cp', value: 20 },
            bestMoveUci: 'e2e4',
            pvUci: ['e2e4'],
            classification: 'book',
            accuracy: 100,
            coach: { headline: 'Book', explanation: 'Book', arrows: [], motifTags: ['Book'] },
          },
          {
            ply: 21,
            fenBefore: '',
            fenAfter: '',
            san: 'Nxe5',
            uci: 'f3e5',
            color: 'w',
            evalBefore: { type: 'cp', value: 40 },
            evalAfter: { type: 'cp', value: -320 },
            bestMoveUci: 'e1g1',
            pvUci: ['e1g1'],
            classification: 'blunder',
            accuracy: 18,
            coach: {
              headline: 'Blunder',
              explanation: 'Hanging',
              arrows: [],
              motifTags: ['Hanging Piece'],
            },
          },
          {
            ply: 25,
            fenBefore: '',
            fenAfter: '',
            san: 'Qe2',
            uci: 'd1e2',
            color: 'w',
            evalBefore: { type: 'cp', value: -100 },
            evalAfter: { type: 'cp', value: -500 },
            bestMoveUci: 'd1d2',
            pvUci: ['d1d2'],
            classification: 'blunder',
            accuracy: 12,
            coach: {
              headline: 'Blunder',
              explanation: 'Hanging',
              arrows: [],
              motifTags: ['Hanging Piece', 'Fork'],
            },
          },
        ],
      },
    };

    const insights = computePersonalInsights([sample]);
    expect(insights).not.toBeNull();
    expect(insights!.reviewedGamesCount).toBe(1);
    expect(insights!.avgAccuracy).toBe(74.5);
    expect(insights!.totalBlunders).toBe(2);
    expect(insights!.topWeakMotifs[0]).toEqual({ tag: 'Hanging Piece', count: 2 });
    expect(insights!.weakestPhase?.phase).toBe('middlegame');
    expect(insights!.recommendation.targetTab).toBe('puzzles');
  });
});
