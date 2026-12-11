import { Chess } from 'chess.js';
import type { PuzzleItem, PuzzleTheme } from '../types/chess';
import { LOCAL_PUZZLES } from '../data/puzzles';

export interface DailyPuzzleResult {
  puzzle: PuzzleItem;
  online: boolean;
  notice?: string;
}

interface LichessDailyResponse {
  game?: { pgn?: string };
  puzzle?: {
    id: string;
    rating: number;
    initialPly: number;
    solution: string[];
    themes?: string[];
  };
}

function mapLichessThemes(raw: string[] = []): PuzzleTheme[] {
  const mapped: PuzzleTheme[] = [];
  for (const t of raw) {
    if (t === 'mateIn1') mapped.push('mate1');
    else if (t === 'mateIn2') mapped.push('mate2');
    else if (t === 'fork') mapped.push('fork');
    else if (t === 'pin') mapped.push('pin');
    else if (t === 'skewer') mapped.push('skewer');
    else if (t === 'discoveredAttack') mapped.push('discovery');
    else if (t === 'endgame') mapped.push('endgame');
    else if (t === 'sacrifice') mapped.push('sacrifice');
  }
  return mapped.length > 0 ? mapped : ['fork'];
}

/**
 * Fetches the public unauthenticated Lichess Daily Puzzle (CORS-enabled).
 * Never throws: automatically falls back to a deterministic local puzzle when offline or rate-limited.
 */
export async function fetchDailyPuzzle(): Promise<DailyPuzzleResult> {
  const daySeed = Math.floor(Date.now() / 86400000);
  const fallback = LOCAL_PUZZLES[daySeed % LOCAL_PUZZLES.length];

  if (typeof fetch === 'undefined') {
    return {
      puzzle: fallback,
      online: false,
      notice: 'Mode offline aktif — menampilkan Daily Puzzle dari bank lokal terkurasi.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch('https://lichess.org/api/puzzle/daily', {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as LichessDailyResponse;

    const pgn = data.game?.pgn;
    const pz = data.puzzle;
    if (!pgn || !pz || !Array.isArray(pz.solution) || pz.solution.length === 0) {
      throw new Error('Format puzzle Lichess tidak lengkap');
    }

    // Replay PGN up to initialPly + 1 (Lichess initialPly is 0-indexed ply right before the opponent's setup move)
    const fullGame = new Chess();
    fullGame.loadPgn(pgn);
    const history = fullGame.history({ verbose: true });

    const target = new Chess();
    const stopPly = Math.min(history.length, pz.initialPly + 1);
    for (let i = 0; i < stopPly; i++) {
      target.move(history[i]);
    }

    // Verify first solution move is legal on computed FEN
    const verify = new Chess(target.fen());
    const first = pz.solution[0];
    const ok = verify.move({
      from: first.slice(0, 2),
      to: first.slice(2, 4),
      promotion: first[4] as 'q' | 'r' | 'b' | 'n' | undefined,
    });
    if (!ok) throw new Error('Sinkronisasi ply Lichess gagal');

    const puzzle: PuzzleItem = {
      id: `lichess-daily-${pz.id}`,
      title: `Daily Puzzle Lichess #${pz.id}`,
      fen: target.fen(),
      movesUci: pz.solution,
      rating: pz.rating || 1500,
      themes: mapLichessThemes(pz.themes),
      hint: `Cari taktik terbaik untuk ${target.turn() === 'w' ? 'Putih' : 'Hitam'} — perhatikan skak, makan bidak, dan ancaman langsung.`,
      explanation: `Solusi utama Lichess: ${pz.solution.join(' → ')}. Tekan papan atau coba lagi untuk memahami motif taktisnya.`,
      source: 'lichess',
    };

    return { puzzle, online: true };
  } catch {
    return {
      puzzle: fallback,
      online: false,
      notice: 'Lichess sedang tidak terjangkau / offline — otomatis beralih ke bank puzzle lokal.',
    };
  } finally {
    clearTimeout(timeout);
  }
}
