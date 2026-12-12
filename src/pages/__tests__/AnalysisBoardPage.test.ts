import { describe, expect, it } from 'vitest';
import { formatPvToSan, validateAndNormalizeFen } from '../AnalysisBoardPage';

describe('AnalysisBoardPage helpers', () => {
  it('validates and normalizes valid FENs and rejects invalid or empty FENs', () => {
    const valid = validateAndNormalizeFen(
      '  rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1  ',
    );
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.fen).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
    }

    expect(validateAndNormalizeFen('   ').ok).toBe(false);
    expect(validateAndNormalizeFen('not a fen string').ok).toBe(false);
  });

  it('converts UCI PV lines into readable SAN including captures, checks, and promotions', () => {
    const startFen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
    expect(formatPvToSan(startFen, ['h5f7'])).toEqual(['Qxf7#']);

    const promoFen = '4k3/1P6/8/8/8/8/8/4K3 w - - 0 1';
    expect(formatPvToSan(promoFen, ['b7b8q', 'e8d7', 'illegal'])).toEqual(['b8=Q+', 'Kd7']);
  });
});
