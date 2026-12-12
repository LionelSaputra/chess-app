import { describe, expect, it } from 'vitest';
import { explainPuzzleSolution, getPuzzleProgressiveHint } from '../puzzleCoach';
import { LOCAL_PUZZLES } from '../../data/puzzles';

describe('puzzleCoach progressive hints & dynamic explanations', () => {
  it('keeps Level 1 hint spoiler-free and progressively reveals piece at Level 2 and arrow at Level 3', () => {
    const forkPuzzle = LOCAL_PUZZLES.find((p) => p.themes.includes('fork'))!;
    const expected = forkPuzzle.movesUci[0];
    const fromSq = expected.slice(0, 2);
    const toSq = expected.slice(2, 4);

    const h1 = getPuzzleProgressiveHint(forkPuzzle.fen, expected, forkPuzzle.themes, 1);
    const h2 = getPuzzleProgressiveHint(forkPuzzle.fen, expected, forkPuzzle.themes, 2);
    const h3 = getPuzzleProgressiveHint(forkPuzzle.fen, expected, forkPuzzle.themes, 3);

    expect(h1.hintSquares).toHaveLength(0);
    expect(h1.arrows).toHaveLength(0);
    expect(h1.text).not.toContain(fromSq);

    expect(h2.hintSquares).toEqual([fromSq]);
    expect(h2.arrows).toHaveLength(0);
    expect(h2.text).toContain(fromSq);

    expect(h3.arrows).toEqual([{ from: fromSq, to: toSq, color: 'green' }]);
  });

  it('produces concrete non-robotic explanations for mate, fork, skewer, and endgame puzzles', () => {
    const samples = [
      LOCAL_PUZZLES.find((p) => p.themes.includes('mate1'))!,
      LOCAL_PUZZLES.find((p) => p.themes.includes('skewer'))!,
      LOCAL_PUZZLES.find((p) => p.id === 'lc-00FON')!, // pawn breakthrough endgame
    ];

    for (const pz of samples) {
      const text = explainPuzzleSolution(pz);
      expect(text.length).toBeGreaterThan(25);
      expect(text).not.toContain('Solusi Lichess:');
    }
    // Pawn breakthrough should NOT claim "ancaman ganda"
    const pawnEndgame = LOCAL_PUZZLES.find((p) => p.id === 'lc-00FON')!;
    expect(explainPuzzleSolution(pawnEndgame)).not.toContain('ancaman ganda');
  });
});
