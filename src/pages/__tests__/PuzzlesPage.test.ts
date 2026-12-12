import { describe, expect, it } from 'vitest';
import type { PuzzleItem } from '../../types/chess';
import { pickNextAdaptivePuzzle } from '../PuzzlesPage';

function makePuzzle(id: string, rating: number): PuzzleItem {
  return {
    id,
    title: id,
    fen: '8/8/8/8/8/8/8/8 w - - 0 1',
    movesUci: ['e2e4'],
    rating,
    themes: ['fork'],
    hint: '',
    explanation: '',
    source: 'local',
  };
}

function sortLikeFilteredPool(
  puzzles: PuzzleItem[],
  solvedIds: string[],
  userRating: number,
): PuzzleItem[] {
  return [...puzzles].sort((a, b) => {
    const aSolved = solvedIds.includes(a.id) ? 1 : 0;
    const bSolved = solvedIds.includes(b.id) ? 1 : 0;
    if (aSolved !== bSolved) return aSolved - bSolved;
    return Math.abs(a.rating - userRating) - Math.abs(b.rating - userRating);
  });
}

describe('pickNextAdaptivePuzzle', () => {
  it('advances through all unsolved puzzles without looping back into already-solved puzzles', () => {
    const base = [
      makePuzzle('p1', 800),
      makePuzzle('p2', 820),
      makePuzzle('p3', 840),
      makePuzzle('p4', 860),
      makePuzzle('p5', 880),
    ];

    const solved: string[] = [];
    const seen = new Set<string>();
    let userRating = 800;

    let pool = sortLikeFilteredPool(base, solved, userRating);
    let active = pool[0];
    seen.add(active.id);

    const visited: string[] = [active.id];

    for (let step = 0; step < base.length - 1; step++) {
      // Simulate solving active puzzle (moves active to the front of the solved tail)
      solved.push(active.id);
      userRating += 12;
      pool = sortLikeFilteredPool(base, solved, userRating);

      const { next, resetSeen } = pickNextAdaptivePuzzle(pool, active.id, solved, seen);
      expect(next).not.toBeNull();
      expect(resetSeen).toBe(false);
      expect(solved).not.toContain(next!.id);

      active = next!;
      seen.add(active.id);
      visited.push(active.id);
    }

    expect(new Set(visited).size).toBe(base.length);
  });

  it('cycles through every unique puzzle cleanly when all puzzles in the pool are solved', () => {
    const base = [makePuzzle('a', 800), makePuzzle('b', 820), makePuzzle('c', 840)];
    const solved = ['a', 'b', 'c'];
    const seen = new Set<string>(['a']);
    let active = base[0];

    const order: string[] = [active.id];
    for (let i = 0; i < 4; i++) {
      const { next, resetSeen } = pickNextAdaptivePuzzle(base, active.id, solved, seen);
      expect(next).not.toBeNull();
      expect(next!.id).not.toBe(active.id);
      if (resetSeen) {
        seen.clear();
        seen.add(active.id);
      }
      active = next!;
      seen.add(active.id);
      order.push(active.id);
    }

    // First 3 items cover all 3 distinct puzzles before starting a new cycle
    expect(new Set(order.slice(0, 3)).size).toBe(3);
  });
});
