import { describe, expect, it } from 'vitest';
import {
  accuracyFromWinLoss,
  classifyMove,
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
});
