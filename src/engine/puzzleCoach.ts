import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type { BoardArrow, PuzzleItem, PuzzleTheme } from '../types/chess';
import {
  analyzeMoveMotifs,
  findHangingPieces,
  getDirectAttackers,
  PIECE_NAME_ID,
  summarizePvSequence,
  uciSequenceToSan,
  uciToSan,
} from './coachEngine';
import { stockfishService } from './stockfishWorker';

export interface ProgressiveHintResult {
  level: 1 | 2 | 3;
  text: string;
  hintSquares: string[];
  arrows: BoardArrow[];
}

export interface WrongMoveRefutation {
  headline: string;
  explanation: string;
  arrows: BoardArrow[];
}

/**
 * Generates a 3-tier progressive hint directly from board geometry + expected UCI:
 * - Level 1: Tactical idea & target (never spoils the piece or destination square)
 * - Level 2: Names & highlights the key piece to move (from-square)
 * - Level 3: Exact SAN move + green solution arrow
 */
export function getPuzzleProgressiveHint(
  fen: string,
  expectedUci: string,
  themes: PuzzleTheme[],
  level: 1 | 2 | 3,
): ProgressiveHintResult {
  if (!expectedUci || expectedUci.length < 4) {
    return {
      level,
      text: 'Cari langkah paling memaksa: Skak, Makan Bidak, atau Ancaman langsung.',
      hintSquares: [],
      arrows: [],
    };
  }

  const fromSq = expectedUci.slice(0, 2) as Square;
  const toSq = expectedUci.slice(2, 4) as Square;
  const chess = new Chess(fen);
  const movingPiece = chess.get(fromSq);
  const pieceLabel = movingPiece ? PIECE_NAME_ID[movingPiece.type] : 'Bidak';
  const san = uciToSan(fen, expectedUci) ?? expectedUci;
  const motif = analyzeMoveMotifs(fen, expectedUci, 25);

  if (level === 3) {
    return {
      level: 3,
      text: `Langkah kunci: mainkan ${san} (${fromSq} → ${toSq}).`,
      hintSquares: [fromSq],
      arrows: [{ from: fromSq, to: toSq, color: 'green' }],
    };
  }

  if (level === 2) {
    const forcingCue = motif.tags.includes('Checkmate')
      ? 'untuk langsung menuntaskan Skakmat'
      : motif.tags.includes('Check')
        ? 'yang memberi Skak memaksa kepada Raja lawan'
        : motif.tags.includes('Fork')
          ? 'untuk menyerang dua target berharga sekaligus'
          : motif.tags.includes('Pin') || motif.tags.includes('Skewer')
            ? 'untuk menusuk/memaku garis bidak lawan'
            : motif.tags.includes('Discovered Check') || motif.tags.includes('Discovered Attack')
              ? 'agar membuka serangan tersembunyi di belakangnya'
              : 'untuk mengunci keunggulan taktis';
    return {
      level: 2,
      text: `Fokus pada ${pieceLabel} di ${fromSq} — cari langkah ${forcingCue}.`,
      hintSquares: [fromSq],
      arrows: [],
    };
  }

  // Level 1: Conceptual/target cue without spoiling which piece moves
  if (motif.tags.includes('Checkmate') || themes.includes('mate1')) {
    return {
      level: 1,
      text: 'Raja lawan sudah terkepung! Cek semua langkah Skak — ada Skakmat langsung dalam 1 langkah.',
      hintSquares: [],
      arrows: [],
    };
  }
  if (themes.includes('mate2')) {
    return {
      level: 1,
      text: 'Ada kombinasi Skakmat paksa 2 langkah. Mulai dari langkah Skak yang menyisakan 1 balasan terpaksa bagi lawan.',
      hintSquares: [],
      arrows: [],
    };
  }
  if (motif.tags.includes('Fork') || themes.includes('fork')) {
    return {
      level: 1,
      text: 'Cari dua bidak lawan bernilai tinggi (atau Raja + bidak tak terjaga) yang bisa diserang sekaligus oleh satu bidakmu (Fork).',
      hintSquares: [],
      arrows: [],
    };
  }
  if (motif.tags.includes('Skewer') || themes.includes('skewer')) {
    return {
      level: 1,
      text: 'Dua bidak lawan berdiri sejajar di satu garis! Serang bidak bernilai lebih tinggi di depan agar bidak di belakangnya jatuh (Skewer).',
      hintSquares: [],
      arrows: [],
    };
  }
  if (motif.tags.includes('Pin') || themes.includes('pin')) {
    return {
      level: 1,
      text: 'Ada perwira lawan yang terjebak di depan Raja/Menterinya — manfaatkan paku (Pin) agar lawan tak bisa menyelamatkannya.',
      hintSquares: [],
      arrows: [],
    };
  }
  if (
    motif.tags.includes('Discovered Check') ||
    motif.tags.includes('Discovered Attack') ||
    themes.includes('discovery')
  ) {
    return {
      level: 1,
      text: 'Perhatikan bidak jarak jauhmu (Benteng/Gajah/Menteri) yang terhalang bidak sendiri — menyingkirkan penghalangnya dengan tempo membuka serangan ganda!',
      hintSquares: [],
      arrows: [],
    };
  }
  if (themes.includes('sacrifice')) {
    return {
      level: 1,
      text: 'Jangan ragu menghitung pengorbanan! Mengorbankan bidak untuk memancing/membuka penjaga lawan langsung memaksa kemenangan.',
      hintSquares: [],
      arrows: [],
    };
  }
  if (motif.tags.includes('Promotion') || motif.tags.includes('Passed Pawn')) {
    return {
      level: 1,
      text: 'Fokus pada jalur promosi pion bebas — ada dorongan atau pertukaran memaksa yang membuka jalan ke baris terakhir.',
      hintSquares: [],
      arrows: [],
    };
  }
  return {
    level: 1,
    text: 'Evaluasi urutan langkah pemaksa (Checks → Captures → Threats): cari langkah pertama yang tidak memberi waktu lawan bertahan.',
    hintSquares: [],
    arrows: [],
  };
}

/**
 * Generates a rich, board-grounded Indonesian explanation of a puzzle's complete solution,
 * replacing robotic template strings with concrete motifs, attacked pieces, and material payoff.
 */
export function explainPuzzleSolution(puzzle: PuzzleItem): string {
  // Keep custom personal blunder explanations when they already contain game-specific detail
  if (puzzle.source === 'personal' && puzzle.explanation) {
    return puzzle.explanation;
  }

  let chess: Chess;
  try {
    chess = new Chess(puzzle.fen);
  } catch {
    return puzzle.explanation;
  }

  const solverColor = chess.turn();
  const sanSeq = uciSequenceToSan(puzzle.fen, puzzle.movesUci);
  const seqLabel = sanSeq.join(' → ');
  const summary = summarizePvSequence(puzzle.fen, puzzle.movesUci, solverColor, 25);
  const firstMotif = analyzeMoveMotifs(puzzle.fen, puzzle.movesUci[0] ?? '', 25);

  if (!summary) {
    return seqLabel ? `Urutan solusi: ${seqLabel}.` : puzzle.explanation;
  }

  const parts: string[] = [];

  if (summary.leadsToMate) {
    const moveCount = Math.ceil((summary.mateInPlies ?? sanSeq.length) / 2);
    if (moveCount <= 1) {
      parts.push(`${sanSeq[0]} langsung menuntaskan Skakmat tanpa petak kabur bagi Raja lawan!`);
    } else if (puzzle.themes.includes('sacrifice')) {
      parts.push(
        `Pengorbanan memaksa ${seqLabel} menghancurkan penjagaan Raja lawan hingga Skakmat dalam ${moveCount} langkah!`,
      );
    } else {
      parts.push(
        `Kombinasi memaksa ${seqLabel} menutup semua petak kabur dan mengunci Skakmat dalam ${moveCount} langkah.`,
      );
    }
    return parts.join(' ');
  }

  // Non-mate tactical/endgame finish: describe real first-move motif + concrete material/promotion result
  if (firstMotif.descriptions[0]) {
    parts.push(`${sanSeq[0]}: ${firstMotif.descriptions[0]}`);
  } else {
    parts.push(`Urutan kunci ${seqLabel} memaksa lawan masuk ke posisi kalah.`);
  }

  if (summary.promotedTo) {
    parts.push(`Lanjutan ${seqLabel} memastikan pion berhasil promosi menjadi ${PIECE_NAME_ID[summary.promotedTo]}!`);
  } else if (summary.materialGain >= 2) {
    parts.push(`Hasil akhir dari garis ${seqLabel}: kamu unggul bersih +${summary.materialGain} poin materi!`);
  } else if (sanSeq.length >= 2) {
    parts.push(`Garis pemaksa lengkap: ${seqLabel}.`);
  }

  return parts.join(' ');
}

/**
 * Analyzes WHY a player's wrong move in a puzzle fails, using immediate hanging-piece detection
 * plus a snappy Stockfish 19 refutation check to show the opponent's exact punishing reply.
 */
export async function explainWrongPuzzleMove(
  fenBefore: string,
  wrongUci: string,
  signal?: AbortSignal,
): Promise<WrongMoveRefutation> {
  const chess = new Chess(fenBefore);
  const moverColor = chess.turn();
  const enemyColor: Color = moverColor === 'w' ? 'b' : 'w';
  let played;
  try {
    played = chess.move({
      from: wrongUci.slice(0, 2),
      to: wrongUci.slice(2, 4),
      promotion: wrongUci[4] as PieceSymbol | undefined,
    });
  } catch {
    return {
      headline: 'Langkah Belum Tepat — Coba Lagi!',
      explanation: 'Cek ulang urutan langkah pemaksa (Skak, Makan, Ancaman).',
      arrows: [],
    };
  }
  if (!played) {
    return {
      headline: 'Langkah Belum Tepat — Coba Lagi!',
      explanation: 'Cek ulang urutan langkah pemaksa (Skak, Makan, Ancaman).',
      arrows: [],
    };
  }

  const fenAfter = chess.fen();

  // Fast instant check: did the moved piece just hang itself for free or to a cheaper piece?
  const attackers = getDirectAttackers(chess, played.to, enemyColor);
  const defenders = getDirectAttackers(chess, played.to, moverColor);
  if (attackers.length > 0 && defenders.length === 0) {
    const att = attackers[0];
    return {
      headline: `${played.san}? Gagal — Bidak Langsung Dimakan!`,
      explanation: `Jika kamu memainkan ${played.san}, ${PIECE_NAME_ID[att.piece]} lawan di ${att.square} langsung memakan ${PIECE_NAME_ID[played.piece]}mu di ${played.to} secara gratis!`,
      arrows: [{ from: att.square, to: played.to, color: 'red' }],
    };
  }

  // Otherwise ask Stockfish 19 for the opponent's exact punishing refutation (fast ~120ms)
  try {
    const res = await stockfishService.analyzePosition(fenAfter, {
      depth: 10,
      movetimeMs: 130,
      multiPv: 1,
      skillLevel: 20,
      signal,
    });
    if (signal?.aborted) {
      return {
        headline: `${played.san}? Belum Tepat`,
        explanation: 'Cari langkah yang lebih memaksa.',
        arrows: [],
      };
    }

    const refPv = res.lines[0]?.uciMoves ?? (res.bestMove ? [res.bestMove] : []);
    const ref = summarizePvSequence(fenAfter, refPv, enemyColor, 26);
    if (ref) {
      const refArrow: BoardArrow = {
        from: ref.firstMoveUci.slice(0, 2),
        to: ref.firstMoveUci.slice(2, 4),
        color: 'red',
      };
      const seqStr = ref.sanLine.slice(0, 3).join(' → ');
      if (ref.leadsToMate) {
        return {
          headline: `${played.san}? Berbahaya — Lawan Punya Skakmat!`,
          explanation: `Setelah ${played.san}, lawan menghukum balik lewat ${seqStr} hingga Skakmat! Cari langkah yang lebih memaksa.`,
          arrows: [refArrow],
        };
      }
      if (ref.materialGain >= 2) {
        return {
          headline: `${played.san}? Gagal — Lawan Membalas ${ref.firstMoveSan}!`,
          explanation: `Langkah ${played.san} memberi lawan balasan kuat ${ref.firstMoveSan} (${seqStr}) yang membuatmu justru kehilangan materi. Coba cari langkah memaksa yang lebih tajam!`,
          arrows: [refArrow],
        };
      }
      return {
        headline: `${played.san}? Terlalu Lambat — Lawan Lolos dengan ${ref.firstMoveSan}`,
        explanation: `Setelah ${played.san}, lawan sempat menyelamatkan diri atau balik menekan dengan ${ref.firstMoveSan}${ref.sanLine.length >= 2 ? ` (${seqStr})` : ''}. Di posisi ini ada langkah jauh lebih memaksa!`,
        arrows: [refArrow],
      };
    }
  } catch {
    // Fallback to static hanging-piece check if worker busy/aborted
  }

  const hanging = findHangingPieces(chess, moverColor);
  if (hanging.length > 0) {
    const h = hanging[0];
    return {
      headline: `${played.san}? Meninggalkan Bidak Terancam`,
      explanation: `Setelah ${played.san}, ${PIECE_NAME_ID[h.piece]} di ${h.square} terancam tanpa perlindungan cukup. Cek lagi langkah pemaksa terbaik!`,
      arrows: [],
    };
  }

  return {
    headline: `${played.san}? Belum Cukup Memaksa`,
    explanation: `Langkah ${played.san} memberi lawan waktu untuk bertahan. Cek lagi langkah Skak, Makan Bidak, atau Ancaman ganda yang tidak bisa diabaikan lawan!`,
    arrows: [],
  };
}
