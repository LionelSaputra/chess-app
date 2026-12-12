import { Chess } from 'chess.js';
import type { GameResult, PieceColor, SavedGame } from '../types/chess';

function inferResult(headers: Record<string, string>, chess: Chess, userColor: PieceColor): GameResult {
  const res = (headers.Result ?? '').trim();
  if (res === '1-0') return userColor === 'w' ? 'win' : 'loss';
  if (res === '0-1') return userColor === 'b' ? 'win' : 'loss';
  if (res === '1/2-1/2') return 'draw';

  if (chess.isCheckmate()) {
    const winner: PieceColor = chess.turn() === 'w' ? 'b' : 'w';
    return winner === userColor ? 'win' : 'loss';
  }
  return 'draw';
}

function parseElo(raw: string | undefined): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 300 || n > 3200) return 1200;
  return Math.round(n);
}

/**
 * Parses a standard Chess.com / Lichess / OTB PGN string into a SavedGame ready for full Stockfish 19 Game Review.
 */
export function parsePgnToSavedGame(pgnText: string, userColor: PieceColor): SavedGame {
  const cleaned = pgnText.trim();
  if (!cleaned) {
    throw new Error('Tempel teks PGN terlebih dahulu sebelum menganalisis.');
  }

  const chess = new Chess();
  try {
    chess.loadPgn(cleaned);
  } catch {
    throw new Error('Format PGN tidak valid. Pastikan menyalin notasi PGN lengkap dari Chess.com atau Lichess.');
  }

  const history = chess.history({ verbose: true });
  if (history.length === 0) {
    throw new Error('PGN tidak berisi langkah catur yang valid.');
  }

  const headers = chess.getHeaders();
  if (headers.FEN) {
    const standardPlacement = new Chess().fen().split(' ').slice(0, 4).join(' ');
    const importedPlacement = headers.FEN.trim().split(/\s+/).slice(0, 4).join(' ');
    if (importedPlacement !== standardPlacement) {
      throw new Error(
        'PGN dengan posisi awal kustom ([FEN]) belum didukung di Game Review. Gunakan menu Analisis Bebas untuk menganalisis FEN kustom.',
      );
    }
  }
  const oppHeaderName = userColor === 'w' ? headers.Black : headers.White;
  const oppHeaderElo = userColor === 'w' ? headers.BlackElo : headers.WhiteElo;
  const opponentName =
    oppHeaderName && oppHeaderName !== '?' ? oppHeaderName : 'Lawan (PGN)';
  const termination =
    headers.Termination && headers.Termination !== '?'
      ? headers.Termination
      : chess.isCheckmate()
        ? 'Skakmat (Import PGN)'
        : 'Import PGN';

  return {
    id: `pgn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
    botId: 'imported-pgn',
    botName: opponentName,
    botElo: parseElo(oppHeaderElo),
    userColor,
    mode: 'challenge',
    result: inferResult(headers, chess, userColor),
    termination,
    movesUci: history.map((m) => `${m.from}${m.to}${m.promotion ?? ''}`),
    movesSan: history.map((m) => m.san),
    finalFen: chess.fen(),
  };
}
