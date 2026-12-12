import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import {
  getPremoveTargets,
  resolveQueuedPremove,
  toggleBoardArrow,
  toggleSquareHighlight,
} from '../premove';

describe('premove & arrow helpers', () => {
  it('computes pawn, knight, slider (blocker-blind), and king/castling premove targets', () => {
    const start = new Chess();
    // White pawn on e2 can premove e3, e4, d3, f3
    expect(getPremoveTargets(start, 'e2', 'w').sort()).toEqual(['d3', 'e3', 'e4', 'f3']);
    // Black pawn on d7 can premove d6, d5, c6, e6
    expect(getPremoveTargets(start, 'd7', 'b').sort()).toEqual(['c6', 'd5', 'd6', 'e6']);
    // White knight on g1 can premove e2, f3, h3 (even though e2 is currently occupied by own pawn!)
    expect(getPremoveTargets(start, 'g1', 'w').sort()).toEqual(['e2', 'f3', 'h3']);
    // White rook on a1 can premove along entire a-file & 1st rank ignoring blockers
    const rookTargets = getPremoveTargets(start, 'a1', 'w');
    expect(rookTargets).toContain('a8');
    expect(rookTargets).toContain('h1');
    expect(rookTargets).toHaveLength(14);
    // White king on e1 includes g1 and c1 when KQ castling rights exist
    const kingCastle = getPremoveTargets(start, 'e1', 'w');
    expect(kingCastle).toContain('g1');
    expect(kingCastle).toContain('c1');

    // Without castling rights, g1/c1 are NOT included
    const noCastle = new Chess('4k3/8/8/8/8/8/8/4K3 b - - 0 1');
    const kingNoCastle = getPremoveTargets(noCastle, 'e1', 'w');
    expect(kingNoCastle).not.toContain('g1');
    expect(kingNoCastle).not.toContain('c1');
    expect(kingNoCastle).toHaveLength(5);
  });

  it('toggles and updates user-drawn arrows and square highlights cleanly', () => {
    const a1 = toggleBoardArrow([], { from: 'e2', to: 'e4', color: 'yellow' });
    expect(a1).toEqual([{ from: 'e2', to: 'e4', color: 'yellow' }]);
    // Same color toggles off
    expect(toggleBoardArrow(a1, { from: 'e2', to: 'e4', color: 'yellow' })).toEqual([]);
    // Reverse direction also removes the existing arrow
    expect(toggleBoardArrow(a1, { from: 'e4', to: 'e2', color: 'yellow' })).toEqual([]);
    // Different color replaces in place
    expect(toggleBoardArrow(a1, { from: 'e2', to: 'e4', color: 'green' })).toEqual([
      { from: 'e2', to: 'e4', color: 'green' },
    ]);

    const h1 = toggleSquareHighlight([], 'd4', 'yellow');
    expect(h1).toEqual([{ square: 'd4', color: 'yellow' }]);
    expect(toggleSquareHighlight(h1, 'd4', 'yellow')).toEqual([]);
    expect(toggleSquareHighlight(h1, 'd4', 'red')).toEqual([{ square: 'd4', color: 'red' }]);
  });

  it('resolves queued premoves on exact opponent ply and cancels on reset or illegal state', () => {
    // White armed Nf3 on Black's turn of move 1; after 1...e5 (move 2, White to move), premove executes
    const afterBlack = new Chess('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2');
    const armed = {
      from: 'g1' as const,
      to: 'f3' as const,
      armedFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      armedFullMove: 1,
    };
    expect(resolveQueuedPremove(afterBlack, armed, 'w')).toEqual({
      from: 'g1',
      to: 'f3',
      promotion: undefined,
    });

    // If board was reset back to move 1 (White to move, fullmove 1 != 2), stale premove MUST cancel
    const resetStart = new Chess();
    expect(resolveQueuedPremove(resetStart, armed, 'w')).toBeNull();

    // Pawn premove promotion automatically chooses Queen
    const promoBoard = new Chess('4k3/1P6/8/8/8/8/8/4K3 w - - 0 12');
    const promoArmed = {
      from: 'b7' as const,
      to: 'b8' as const,
      armedFen: '3k4/1P6/8/8/8/8/8/4K3 b - - 0 11',
      armedFullMove: 11,
    };
    expect(resolveQueuedPremove(promoBoard, promoArmed, 'w')).toEqual({
      from: 'b7',
      to: 'b8',
      promotion: 'q',
    });

    // Illegal premove cancels cleanly
    const illegalBoard = new Chess('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 2');
    expect(resolveQueuedPremove(illegalBoard, armed, 'w')).toBeNull();
  });
});
