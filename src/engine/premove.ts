import type { Chess, Square } from 'chess.js';
import type { BoardArrow, PieceColor } from '../types/chess';

const FILES = 'abcdefgh';

function sqAt(fileIdx: number, rankIdx: number): Square | null {
  if (fileIdx < 0 || fileIdx > 7 || rankIdx < 0 || rankIdx > 7) return null;
  return `${FILES[fileIdx]}${rankIdx + 1}` as Square;
}

/**
 * Computes Chess.com / Lichess-style pseudo-legal premove destinations for a friendly piece
 * during the opponent's turn (sliders ignore blockers because pieces may move before our turn).
 */
export function getPremoveTargets(chess: Chess, from: Square, color: PieceColor): Square[] {
  const piece = chess.get(from);
  if (!piece || piece.color !== color) return [];

  const f = FILES.indexOf(from[0]);
  const r = Number(from[1]) - 1;
  const targets: Square[] = [];

  const push = (nf: number, nr: number) => {
    const sq = sqAt(nf, nr);
    if (sq) targets.push(sq);
  };

  switch (piece.type) {
    case 'p': {
      const dir = color === 'w' ? 1 : -1;
      const startRank = color === 'w' ? 1 : 6;
      push(f, r + dir);
      if (r === startRank) push(f, r + dir * 2);
      push(f - 1, r + dir);
      push(f + 1, r + dir);
      break;
    }
    case 'n': {
      const jumps = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1],
      ];
      for (const [df, dr] of jumps) push(f + df, r + dr);
      break;
    }
    case 'k': {
      for (let df = -1; df <= 1; df++) {
        for (let dr = -1; dr <= 1; dr++) {
          if (df || dr) push(f + df, r + dr);
        }
      }
      const castling = chess.fen().split(' ')[2] ?? '-';
      if (color === 'w' && from === 'e1') {
        if (castling.includes('K')) push(6, 0); // g1
        if (castling.includes('Q')) push(2, 0); // c1
      } else if (color === 'b' && from === 'e8') {
        if (castling.includes('k')) push(6, 7); // g8
        if (castling.includes('q')) push(2, 7); // c8
      }
      break;
    }
    case 'b':
    case 'r':
    case 'q': {
      const dirs: [number, number][] = [];
      if (piece.type === 'b' || piece.type === 'q') {
        dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
      }
      if (piece.type === 'r' || piece.type === 'q') {
        dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
      }
      for (const [df, dr] of dirs) {
        let nf = f + df;
        let nr = r + dr;
        while (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7) {
          push(nf, nr);
          nf += df;
          nr += dr;
        }
      }
      break;
    }
  }

  return targets;
}

export interface SquareHighlight {
  square: Square;
  color: BoardArrow['color'];
}

export interface QueuedPremove {
  from: Square;
  to: Square;
  armedFen: string;
  armedFullMove: number;
}

/**
 * Decides whether a queued premove should auto-execute on the updated board state.
 * Requires exact expected fullmove number after the opponent's ply so Reset/Undo never triggers stale premoves.
 */
export function resolveQueuedPremove(
  chess: Chess,
  queued: QueuedPremove,
  allowedColor: PieceColor | 'both',
): { from: Square; to: Square; promotion?: 'q' } | null {
  if (allowedColor === 'both') return null;
  if (chess.turn() !== allowedColor || chess.isGameOver()) return null;

  const expectedFullMove =
    allowedColor === 'w' ? queued.armedFullMove + 1 : queued.armedFullMove;
  if (chess.moveNumber() !== expectedFullMove) return null;

  const legal = chess
    .moves({ square: queued.from, verbose: true })
    .filter((m) => m.to === queued.to);
  if (legal.length === 0) return null;

  return {
    from: queued.from,
    to: queued.to,
    promotion: legal.some((m) => Boolean(m.promotion)) ? 'q' : undefined,
  };
}

export function toggleBoardArrow(arrows: BoardArrow[], next: BoardArrow): BoardArrow[] {
  const exactIdx = arrows.findIndex((a) => a.from === next.from && a.to === next.to);
  if (exactIdx !== -1) {
    if (arrows[exactIdx].color === next.color) {
      return arrows.filter((_, i) => i !== exactIdx);
    }
    return arrows.map((a, i) => (i === exactIdx ? next : a));
  }
  const reverseIdx = arrows.findIndex((a) => a.from === next.to && a.to === next.from);
  if (reverseIdx !== -1) {
    return arrows.filter((_, i) => i !== reverseIdx);
  }
  return [...arrows, next];
}

export function toggleSquareHighlight(
  highlights: SquareHighlight[],
  square: Square,
  color: BoardArrow['color'],
): SquareHighlight[] {
  const existingIdx = highlights.findIndex((h) => h.square === square);
  if (existingIdx === -1) return [...highlights, { square, color }];
  if (highlights[existingIdx].color === color) {
    return highlights.filter((_, i) => i !== existingIdx);
  }
  return highlights.map((h, i) => (i === existingIdx ? { square, color } : h));
}
