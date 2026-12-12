import { Chess, type PieceSymbol } from 'chess.js';
import { describe, expect, it, vi } from 'vitest';
import { LESSONS } from '../lessons';
import { LOCAL_PUZZLES, PUZZLE_THEME_LABELS } from '../puzzles';
import { OPENINGS } from '../openings';
import { ENDGAMES } from '../endgames';
import { ECO_BOOK } from '../ecoBook';
import { isFenLegallyPlayable } from '../../engine/stockfishWorker';
import { fetchDailyPuzzle } from '../../services/lichessPuzzle';

describe('Mechanical Chess Content Validation', () => {
  it('verifies all 24 curriculum lessons have valid FENs and legal accepted moves', () => {
    expect(LESSONS.length).toBe(24);
    for (const lesson of LESSONS) {
      expect(lesson.steps.length).toBeGreaterThan(0);
      for (const step of lesson.steps) {
        expect(isFenLegallyPlayable(step.fen), `Lesson ${lesson.id} step ${step.id} illegal check FEN`).toBe(true);
        for (const uci of step.acceptedMoves) {
          const c = new Chess(step.fen);
          const m = c.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci[4] as PieceSymbol | undefined,
          });
          expect(m, `Lesson ${lesson.id} step ${step.id} move ${uci}`).toBeTruthy();
          if (step.followUpUci && uci === step.acceptedMoves[0]) {
            for (const fu of step.followUpUci) {
              const fm = c.move({
                from: fu.slice(0, 2),
                to: fu.slice(2, 4),
                promotion: fu[4] as PieceSymbol | undefined,
              });
              expect(fm, `Lesson ${lesson.id} step ${step.id} followUp ${fu}`).toBeTruthy();
            }
          }
        }
      }
    }
  });

  it('verifies all Lichess CC0 local puzzles have unique IDs/FENs, balanced themes, legal moves, and valid checkmates', () => {
    expect(LOCAL_PUZZLES.length).toBeGreaterThanOrEqual(280);
    const ids = new Set<string>();
    const fens = new Set<string>();
    const themeCounts: Record<string, number> = {};
    for (const pz of LOCAL_PUZZLES) {
      expect(ids.has(pz.id), `Duplicate puzzle ID ${pz.id}`).toBe(false);
      expect(fens.has(pz.fen), `Duplicate puzzle FEN ${pz.id}`).toBe(false);
      ids.add(pz.id);
      fens.add(pz.fen);
      for (const t of pz.themes) {
        themeCounts[t] = (themeCounts[t] ?? 0) + 1;
      }
      const c = new Chess(pz.fen);
      expect(isFenLegallyPlayable(pz.fen), `Puzzle ${pz.id} illegal check FEN`).toBe(true);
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
    for (const theme of Object.keys(PUZZLE_THEME_LABELS)) {
      expect(themeCounts[theme] ?? 0, `Theme ${theme} must have >= 25 puzzles`).toBeGreaterThanOrEqual(25);
    }
  });

  it('verifies all 16 openings and all named variations have legal UCI lines matching their documented SAN labels', () => {
    expect(OPENINGS.length).toBe(16);
    let totalLines = 0;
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
      totalLines += 1;

      const varIds = new Set<string>();
      for (const v of op.variations ?? []) {
        expect(varIds.has(v.id), `Duplicate variation ${op.id}:${v.id}`).toBe(false);
        varIds.add(v.id);
        expect(v.line.length, `Variation ${op.id}:${v.id} must have >= 6 plies`).toBeGreaterThanOrEqual(6);
        const vc = new Chess();
        for (const node of v.line) {
          const vm = vc.move({
            from: node.uci.slice(0, 2),
            to: node.uci.slice(2, 4),
            promotion: node.uci[4] as PieceSymbol | undefined,
          });
          expect(vm, `Variation ${op.id}:${v.id} illegal move ${node.uci}`).toBeTruthy();
          expect(vm?.san, `Variation ${op.id}:${v.id} SAN mismatch`).toBe(node.san);
        }
        totalLines += 1;
      }
    }
    expect(totalLines).toBeGreaterThanOrEqual(40);
  });

  it('verifies all 14 endgames have valid FENs matching userColor to move', () => {
    expect(ENDGAMES.length).toBe(14);
    for (const eg of ENDGAMES) {
      expect(isFenLegallyPlayable(eg.fen), `Endgame ${eg.id} illegal check FEN`).toBe(true);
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
