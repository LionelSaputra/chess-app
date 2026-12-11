import { Chess, type PieceSymbol } from 'chess.js';
import { describe, expect, it, vi } from 'vitest';
import { LESSONS } from '../lessons';
import { LOCAL_PUZZLES } from '../puzzles';
import { OPENINGS } from '../openings';
import { ENDGAMES } from '../endgames';
import { ECO_BOOK } from '../ecoBook';
import { fetchDailyPuzzle } from '../../services/lichessPuzzle';

describe('Mechanical Chess Content Validation', () => {
  it('verifies all 24 curriculum lessons have valid FENs and legal accepted moves', () => {
    expect(LESSONS.length).toBe(24);
    for (const lesson of LESSONS) {
      expect(lesson.steps.length).toBeGreaterThan(0);
      for (const step of lesson.steps) {
        for (const uci of step.acceptedMoves) {
          const c = new Chess(step.fen);
          const m = c.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci[4] as PieceSymbol | undefined,
          });
          expect(m, `Lesson ${lesson.id} step ${step.id} move ${uci}`).toBeTruthy();
        }
      }
    }
  });

  it('verifies all 80 local puzzles have legal move sequences and mate puzzles truly end in checkmate', () => {
    expect(LOCAL_PUZZLES.length).toBe(80);
    for (const pz of LOCAL_PUZZLES) {
      const c = new Chess(pz.fen);
      expect(pz.movesUci.length, `Puzzle ${pz.id} has moves`).toBeGreaterThan(0);
      for (const uci of pz.movesUci) {
        const m = c.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci[4] as PieceSymbol | undefined,
        });
        expect(m, `Puzzle ${pz.id} illegal move ${uci}`).toBeTruthy();
      }
      if (pz.themes.includes('mate1') || pz.themes.includes('mate2')) {
        expect(c.isCheckmate(), `Mate puzzle ${pz.id} must end in checkmate`).toBe(true);
      }
    }
  });

  it('verifies all 16 openings have legal UCI lines matching their documented SAN labels', () => {
    expect(OPENINGS.length).toBe(16);
    for (const op of OPENINGS) {
      const c = new Chess();
      for (const node of op.line) {
        const m = c.move({
          from: node.uci.slice(0, 2),
          to: node.uci.slice(2, 4),
          promotion: node.uci[4] as PieceSymbol | undefined,
        });
        expect(m, `Opening ${op.id} illegal move ${node.uci}`).toBeTruthy();
        expect(m?.san, `Opening ${op.id} SAN mismatch`).toBe(node.san);
      }
    }
  });

  it('verifies all 14 endgames have valid FENs matching userColor to move', () => {
    expect(ENDGAMES.length).toBe(14);
    for (const eg of ENDGAMES) {
      const c = new Chess(eg.fen);
      expect(c.turn(), `Endgame ${eg.id} turn mismatch`).toBe(eg.userColor);
      expect(c.isGameOver(), `Endgame ${eg.id} already over`).toBe(false);
    }
  });

  it('verifies all ECO_BOOK sequences are legal', () => {
    for (const entry of ECO_BOOK) {
      const c = new Chess();
      for (const uci of entry.uci) {
        const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
        expect(m, `ECO ${entry.eco} illegal move ${uci}`).toBeTruthy();
      }
    }
  });

  it('falls back gracefully to a local puzzle when Lichess Daily Puzzle fetch fails offline', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network offline'));
    const res = await fetchDailyPuzzle();
    spy.mockRestore();
    expect(res.online).toBe(false);
    expect(res.puzzle.source).toBe('local');
    expect(res.notice).toBeTruthy();
  });
});
