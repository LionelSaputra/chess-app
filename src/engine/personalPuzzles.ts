import { Chess, type PieceSymbol } from 'chess.js';
import type { PuzzleItem, PuzzleTheme, SavedGame } from '../types/chess';

function mapMotifsToThemes(tags: string[]): PuzzleTheme[] {
  const out = new Set<PuzzleTheme>();
  for (const tag of tags) {
    const low = tag.toLowerCase();
    if (low.includes('fork')) out.add('fork');
    else if (low.includes('pin')) out.add('pin');
    else if (low.includes('skewer')) out.add('skewer');
    else if (low.includes('discovered')) out.add('discovery');
    else if (low.includes('mate') || low.includes('back-rank')) out.add('mate2');
    else if (low.includes('passed pawn')) out.add('endgame');
    else if (low.includes('material') || low.includes('hanging')) out.add('sacrifice');
  }
  return out.size > 0 ? Array.from(out) : ['fork'];
}

function buildLegalSolutionLine(fen: string, bestMoveUci: string, pvUci: string[]): string[] {
  const candidates = pvUci.length > 0 && pvUci[0] === bestMoveUci ? pvUci : [bestMoveUci];
  const board = new Chess(fen);
  const legal: string[] = [];

  for (const uci of candidates.slice(0, 3)) {
    if (!uci || uci.length < 4) break;
    try {
      const m = board.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4] as PieceSymbol | undefined,
      });
      if (!m) break;
      legal.push(`${m.from}${m.to}${m.promotion ?? ''}`);
      if (board.isCheckmate()) break;
    } catch {
      break;
    }
  }

  if (legal.length === 0) return [];
  // Puzzles must end on the player's move (odd number of plies: 1 or 3)
  if (legal.length % 2 === 0) {
    legal.pop();
  }
  return legal;
}

/**
 * Extracts interactive training puzzles automatically from the user's own
 * Blunders, Mistakes, and Misses across all reviewed games (Bot & Imported PGN).
 */
export function extractPersonalPuzzles(games: SavedGame[]): PuzzleItem[] {
  const seenFens = new Set<string>();
  const puzzles: PuzzleItem[] = [];

  for (const g of games) {
    if (!g.review?.plies?.length) continue;

    for (const p of g.review.plies) {
      if (p.color !== g.userColor) continue;
      if (
        p.classification !== 'blunder' &&
        p.classification !== 'mistake' &&
        p.classification !== 'miss'
      ) {
        continue;
      }
      if (!p.bestMoveUci || p.bestMoveUci === p.uci || !p.fenBefore) continue;
      if (seenFens.has(p.fenBefore)) continue;

      const movesUci = buildLegalSolutionLine(p.fenBefore, p.bestMoveUci, p.pvUci ?? []);
      if (movesUci.length === 0) continue;

      seenFens.add(p.fenBefore);
      const moveNum = Math.ceil(p.ply / 2);
      const bestLabel = p.bestMoveSan ?? p.bestMoveUci;

      puzzles.push({
        id: `personal-${g.id}-${p.ply}`,
        title: `Blunder vs ${g.botName} (Langkah ${moveNum})`,
        fen: p.fenBefore,
        movesUci,
        rating: Math.max(600, Math.min(2200, g.botElo || 1000)),
        themes: mapMotifsToThemes(p.coach.motifTags),
        hint: `Di partai aslinya kamu mainkan ${p.san}. Cari langkah jauh lebih kuat dari petak ${movesUci[0].slice(0, 2)}!`,
        explanation: `${p.coach.explanation}${p.coach.bestIdea ? ` ${p.coach.bestIdea}` : ` Langkah terbaik adalah ${bestLabel}.`}`,
        source: 'personal',
      });
    }
  }

  return puzzles;
}
