import { afterEach, describe, expect, it, vi } from 'vitest';
import { Chess } from 'chess.js';
import { fetchDailyPuzzle } from '../lichessPuzzle';

describe('lichessPuzzle daily fetcher', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses a realistic Lichess daily puzzle payload and aligns initialPly + 1 with the solution', async () => {
    // 1. f3 e5 2. g4 — initialPly 2 means replay 3 plies (f3, e5, g4), then Black's solution is d8h4#
    const payload = {
      game: {
        pgn: '1. f3 e5 2. g4 Qh4#',
      },
      puzzle: {
        id: 'abc123',
        rating: 1120,
        initialPly: 2,
        solution: ['d8h4'],
        themes: ['mateIn1', 'short'],
      },
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const result = await fetchDailyPuzzle();
    expect(result.online).toBe(true);
    expect(result.puzzle.id).toBe('lichess-daily-abc123');
    expect(result.puzzle.source).toBe('lichess');
    expect(result.puzzle.rating).toBe(1120);
    expect(result.puzzle.themes).toEqual(['mate1']);

    const board = new Chess(result.puzzle.fen);
    expect(board.turn()).toBe('b');
    const move = board.move({ from: 'd8', to: 'h4' });
    expect(move).not.toBeNull();
    expect(board.isCheckmate()).toBe(true);
  });

  it('falls back cleanly to a local puzzle when Lichess is unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network down'));

    const result = await fetchDailyPuzzle();
    expect(result.online).toBe(false);
    expect(result.puzzle.source).toBe('local');
    expect(result.notice).toBeTruthy();
  });
});
