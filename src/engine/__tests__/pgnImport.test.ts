import { describe, expect, it } from 'vitest';
import { parsePgnToSavedGame } from '../pgnImport';

describe('parsePgnToSavedGame', () => {
  const samplePgn = `[Event "Live Chess"]
[White "Andi"]
[Black "RivalChess"]
[WhiteElo "1250"]
[BlackElo "1380"]
[Result "1-0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;

  it('parses Chess.com/Lichess PGN headers, moves, and perspective accurately', () => {
    const asWhite = parsePgnToSavedGame(samplePgn, 'w');
    expect(asWhite.botName).toBe('RivalChess');
    expect(asWhite.botElo).toBe(1380);
    expect(asWhite.result).toBe('win');
    expect(asWhite.movesSan).toEqual(['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#']);
    expect(asWhite.movesUci[0]).toBe('e2e4');
    expect(asWhite.movesUci[6]).toBe('h5f7');

    const asBlack = parsePgnToSavedGame(samplePgn, 'b');
    expect(asBlack.botName).toBe('Andi');
    expect(asBlack.botElo).toBe(1250);
    expect(asBlack.result).toBe('loss');
  });

  it('throws clear errors on empty, invalid, or custom-FEN PGN input', () => {
    expect(() => parsePgnToSavedGame('   ', 'w')).toThrow();
    expect(() => parsePgnToSavedGame('1. Zz9 notamove', 'w')).toThrow();
    const customFenPgn = `[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1"]

1. Rd8# 1-0`;
    expect(() => parsePgnToSavedGame(customFenPgn, 'w')).toThrow(/Analisis Bebas/);
  });
});
