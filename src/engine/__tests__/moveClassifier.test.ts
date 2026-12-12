import { describe, expect, it } from 'vitest';
import {
  accuracyFromWinLoss,
  classifyMove,
  computeGameAccuracy,
  estimatePerformanceElo,
  formatScore,
  scoreToWinPercent,
} from '../moveClassifier';

describe('moveClassifier', () => {
  it('converts equal, winning, and mate scores into White win percentages', () => {
    expect(scoreToWinPercent({ type: 'cp', value: 0 })).toBeCloseTo(50, 1);
    expect(scoreToWinPercent({ type: 'cp', value: 300 })).toBeGreaterThan(70);
    expect(scoreToWinPercent({ type: 'cp', value: -300 })).toBeLessThan(30);
    expect(scoreToWinPercent({ type: 'mate', value: 2 })).toBe(100);
    expect(scoreToWinPercent({ type: 'mate', value: -3 })).toBe(0);
  });

  it('formats engine scores cleanly', () => {
    expect(formatScore({ type: 'cp', value: 145 })).toBe('+1.5');
    expect(formatScore({ type: 'cp', value: -80 })).toBe('-0.8');
    expect(formatScore({ type: 'cp', value: 2 })).toBe('0.0');
    expect(formatScore({ type: 'mate', value: 3 })).toBe('M3');
    expect(formatScore({ type: 'mate', value: -2 })).toBe('-M2');
  });

  it('classifies book, brilliant, great, best, mistake, miss, and blunder accurately', () => {
    expect(
      classifyMove({
        color: 'w',
        evalBefore: { type: 'cp', value: 20 },
        evalAfter: { type: 'cp', value: 15 },
        isBook: true,
        isEngineBest: false,
      }).classification,
    ).toBe('book');

    expect(
      classifyMove({
        color: 'w',
        evalBefore: { type: 'cp', value: 250 },
        evalAfter: { type: 'cp', value: 260 },
        isBook: false,
        isEngineBest: true,
        isSacrifice: true,
      }).classification,
    ).toBe('brilliant');

    expect(
      classifyMove({
        color: 'w',
        evalBefore: { type: 'cp', value: 150 },
        evalAfter: { type: 'cp', value: 150 },
        isBook: false,
        isEngineBest: true,
        secondBestGap: 25,
      }).classification,
    ).toBe('great');

    expect(
      classifyMove({
        color: 'w',
        evalBefore: { type: 'cp', value: 50 },
        evalAfter: { type: 'cp', value: -350 },
        isBook: false,
        isEngineBest: false,
      }).classification,
    ).toBe('blunder');

    expect(
      classifyMove({
        color: 'w',
        evalBefore: { type: 'cp', value: 320 },
        evalAfter: { type: 'cp', value: 10 },
        isBook: false,
        isEngineBest: false,
        opponentJustBlundered: true,
      }).classification,
    ).toBe('miss');
  });

  it('keeps accuracy clamped between 0 and 100', () => {
    expect(accuracyFromWinLoss(0)).toBe(100);
    expect(accuracyFromWinLoss(50)).toBeLessThan(20);
    expect(accuracyFromWinLoss(200)).toBe(0);
  });

  it('scores and formats delivered checkmate as 100% best instead of draw/blunder', () => {
    const whiteMate = { type: 'mate' as const, value: 1, delivered: true };
    const blackMate = { type: 'mate' as const, value: -1, delivered: true };

    expect(scoreToWinPercent(whiteMate)).toBe(100);
    expect(scoreToWinPercent(blackMate)).toBe(0);
    expect(formatScore(whiteMate)).toBe('#');
    expect(formatScore(blackMate)).toBe('#');

    const resW = classifyMove({
      color: 'w',
      evalBefore: { type: 'mate', value: 1 },
      evalAfter: whiteMate,
      isBook: false,
      isEngineBest: true,
    });
    expect(resW.classification).toBe('best');
    expect(resW.accuracy).toBe(100);

    const resB = classifyMove({
      color: 'b',
      evalBefore: { type: 'mate', value: -1 },
      evalAfter: blackMate,
      isBook: false,
      isEngineBest: true,
    });
    expect(resB.classification).toBe('best');
    expect(resB.accuracy).toBe(100);
  });

  it('enforces Chess.com-like strictness: penalizes blunders in game accuracy, rejects trivial Brilliant, and separates non-best moves from Best', () => {
    // Non-engine-best move losing ~1.2% win probability should be Excellent, not Best
    const nonBest = classifyMove({
      color: 'w',
      evalBefore: { type: 'cp', value: 50 },
      evalAfter: { type: 'cp', value: 35 }, // ~1.4% winLoss
      isBook: false,
      isEngineBest: false,
    });
    expect(nonBest.classification).toBe('excellent');

    // Sacrifice when ALREADY completely winning (+8.0 -> winBefore > 90%) is NOT Brilliant
    const alreadyWinningSac = classifyMove({
      color: 'w',
      evalBefore: { type: 'cp', value: 850 },
      evalAfter: { type: 'cp', value: 850 },
      isBook: false,
      isEngineBest: true,
      isSacrifice: true,
    });
    expect(alreadyWinningSac.classification).toBe('best');

    // Blended game accuracy pulls down noticeably when a game contains a big blunder
    const blended = computeGameAccuracy([98, 95, 92, 85, 15]);
    expect(blended).toBeLessThan(65);
    expect(blended).toBeGreaterThan(50);

    // Losing to an 1100 bot cannot estimate 1850 ELO
    expect(estimatePerformanceElo(85, 1100, 'loss')).toBeLessThanOrEqual(1400);
  });
});
