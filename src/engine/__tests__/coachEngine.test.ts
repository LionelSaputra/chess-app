import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { analyzeMoveMotifs, explainMove, findHangingPieces, isTacticalSacrifice } from '../coachEngine';

describe('DeterministicCoachEngine', () => {
  it('detects a Knight Fork attacking Queen and Rook', () => {
    // White knight jumps from e5 to f7 forking Black Queen on d8 and Rook on h8
    const fen = 'r2qk2r/ppp2ppp/8/4N3/8/8/PPP2PPP/R3K2R w KQkq - 0 1';
    const motif = analyzeMoveMotifs(fen, 'e5f7', 12);
    expect(motif.tags).toContain('Fork');
    expect(motif.descriptions.join(' ')).toMatch(/Fork/i);
    expect(motif.arrows.length).toBeGreaterThanOrEqual(2);
  });

  it('detects a Bishop Pin against Queen/King', () => {
    // White bishop moves c1->g5 pinning Black knight on f6 to Queen on d8
    const fen = 'rnbqkb1r/ppp2ppp/4pn2/3p4/3P4/2N5/PPP1PPPP/R1BQKBNR w KQkq - 0 4';
    const motif = analyzeMoveMotifs(fen, 'c1g5', 7);
    expect(motif.tags).toContain('Pin');
  });

  it('detects a hanging piece and explains blunder with best-move recommendation', () => {
    // White blunders Knight on e5 where Black pawn on d6 captures it cleanly
    const hangFen = 'r1bqkbnr/ppp2ppp/2np4/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4';
    const c4 = new Chess(hangFen);
    c4.move('Nxe5');
    const hanging = findHangingPieces(c4, 'w');
    expect(hanging.some((h) => h.square === 'e5' && h.piece === 'n')).toBe(true);

    const feedback = explainMove({
      ply: 7,
      fenBefore: hangFen,
      fenAfter: c4.fen(),
      playedUci: 'f3e5',
      playedSan: 'Nxe5',
      color: 'w',
      classification: 'blunder',
      evalBefore: { type: 'cp', value: 40 },
      evalAfter: { type: 'cp', value: -280 },
      bestMoveUci: 'e1g1',
      pvUci: ['e1g1', 'g8f6'],
    });

    expect(feedback.headline).toContain('Blunder');
    expect(feedback.motifTags).toContain('Hanging Piece');
    expect(feedback.bestIdea).toContain('O-O');
    expect(feedback.arrows.some((a) => a.color === 'green' && a.from === 'e1' && a.to === 'g1')).toBe(true);
  });

  it('detects tactical sacrifice when sacrificing a Bishop on f7', () => {
    const fen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5';
    expect(isTacticalSacrifice(fen, 'c4f7')).toBe(true);
  });
});
