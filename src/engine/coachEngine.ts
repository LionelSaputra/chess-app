import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type { BoardArrow, CoachFeedback, EngineScore, MoveClassification, PieceColor } from '../types/chess';
import { CLASSIFICATION_META, formatScore } from './moveClassifier';

const PIECE_NAME_ID: Record<PieceSymbol, string> = {
  p: 'Pion',
  n: 'Kuda',
  b: 'Gajah',
  r: 'Benteng',
  q: 'Menteri',
  k: 'Raja',
};

const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

const FILES = 'abcdefgh';
const CENTER_SQUARES = new Set(['e4', 'd4', 'e5', 'd5']);

function toCoords(sq: string): [number, number] {
  return [FILES.indexOf(sq[0]), Number(sq[1]) - 1];
}

function fromCoords(file: number, rank: number): Square | null {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return `${FILES[file]}${rank + 1}` as Square;
}

interface AttackInfo {
  square: Square;
  piece: PieceSymbol;
  color: Color;
}

/** Finds all pieces of `attackerColor` that attack `targetSq` geometrically on the board. */
export function getDirectAttackers(chess: Chess, targetSq: Square, attackerColor: Color): AttackInfo[] {
  const [tf, tr] = toCoords(targetSq);
  const found: AttackInfo[] = [];

  // Pawn attacks
  const pawnDir = attackerColor === 'w' ? -1 : 1;
  for (const df of [-1, 1]) {
    const sq = fromCoords(tf + df, tr + pawnDir);
    if (sq) {
      const p = chess.get(sq);
      if (p && p.color === attackerColor && p.type === 'p') {
        found.push({ square: sq, piece: 'p', color: attackerColor });
      }
    }
  }

  // Knight attacks
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [df, dr] of knightOffsets) {
    const sq = fromCoords(tf + df, tr + dr);
    if (sq) {
      const p = chess.get(sq);
      if (p && p.color === attackerColor && p.type === 'n') {
        found.push({ square: sq, piece: 'n', color: attackerColor });
      }
    }
  }

  // King attacks
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (df === 0 && dr === 0) continue;
      const sq = fromCoords(tf + df, tr + dr);
      if (sq) {
        const p = chess.get(sq);
        if (p && p.color === attackerColor && p.type === 'k') {
          found.push({ square: sq, piece: 'k', color: attackerColor });
        }
      }
    }
  }

  // Sliding attacks (bishop/queen diagonally, rook/queen orthogonally)
  const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [df, dr] of diagDirs) {
    let f = tf + df;
    let r = tr + dr;
    while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
      const sq = fromCoords(f, r)!;
      const p = chess.get(sq);
      if (p) {
        if (p.color === attackerColor && (p.type === 'b' || p.type === 'q')) {
          found.push({ square: sq, piece: p.type, color: attackerColor });
        }
        break;
      }
      f += df;
      r += dr;
    }
  }

  const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [df, dr] of orthoDirs) {
    let f = tf + df;
    let r = tr + dr;
    while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
      const sq = fromCoords(f, r)!;
      const p = chess.get(sq);
      if (p) {
        if (p.color === attackerColor && (p.type === 'r' || p.type === 'q')) {
          found.push({ square: sq, piece: p.type, color: attackerColor });
        }
        break;
      }
      f += df;
      r += dr;
    }
  }

  return found;
}

/** Finds all enemy pieces directly attacked BY the piece standing on `attackerSq`. */
function getTargetsAttackedBy(chess: Chess, attackerSq: Square): AttackInfo[] {
  const piece = chess.get(attackerSq);
  if (!piece) return [];
  const enemy: Color = piece.color === 'w' ? 'b' : 'w';
  const [af, ar] = toCoords(attackerSq);
  const targets: AttackInfo[] = [];

  const checkSq = (f: number, r: number) => {
    const sq = fromCoords(f, r);
    if (!sq) return;
    const t = chess.get(sq);
    if (t && t.color === enemy) {
      targets.push({ square: sq, piece: t.type, color: enemy });
    }
  };

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? 1 : -1;
    checkSq(af - 1, ar + dir);
    checkSq(af + 1, ar + dir);
  } else if (piece.type === 'n') {
    for (const [df, dr] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
      checkSq(af + df, ar + dr);
    }
  } else if (piece.type === 'k') {
    for (let df = -1; df <= 1; df++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (df || dr) checkSq(af + df, ar + dr);
      }
    }
  } else {
    const dirs: [number, number][] = [];
    if (piece.type === 'b' || piece.type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    if (piece.type === 'r' || piece.type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    for (const [df, dr] of dirs) {
      let f = af + df;
      let r = ar + dr;
      while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
        const sq = fromCoords(f, r)!;
        const t = chess.get(sq);
        if (t) {
          if (t.color === enemy) targets.push({ square: sq, piece: t.type, color: enemy });
          break;
        }
        f += df;
        r += dr;
      }
    }
  }

  return targets;
}

/** Checks if a slider on `sq` creates a Pin or Skewer along one of its rays. */
function detectPinOrSkewer(
  chess: Chess,
  sq: Square,
): { kind: 'pin' | 'skewer'; front: AttackInfo; behind: AttackInfo } | null {
  const piece = chess.get(sq);
  if (!piece || (piece.type !== 'b' && piece.type !== 'r' && piece.type !== 'q')) return null;
  const enemy: Color = piece.color === 'w' ? 'b' : 'w';
  const [af, ar] = toCoords(sq);
  const dirs: [number, number][] = [];
  if (piece.type === 'b' || piece.type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  if (piece.type === 'r' || piece.type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);

  for (const [df, dr] of dirs) {
    let f = af + df;
    let r = ar + dr;
    let first: AttackInfo | null = null;
    while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
      const curSq = fromCoords(f, r)!;
      const t = chess.get(curSq);
      if (t) {
        if (!first) {
          if (t.color !== enemy) break;
          first = { square: curSq, piece: t.type, color: enemy };
        } else {
          if (t.color === enemy) {
            const second: AttackInfo = { square: curSq, piece: t.type, color: enemy };
            if (PIECE_VALUE[second.piece] > PIECE_VALUE[first.piece] && PIECE_VALUE[second.piece] >= 5) {
              return { kind: 'pin', front: first, behind: second };
            }
            if (PIECE_VALUE[first.piece] >= 9 && PIECE_VALUE[second.piece] >= 3) {
              return { kind: 'skewer', front: first, behind: second };
            }
          }
          break;
        }
      }
      f += df;
      r += dr;
    }
  }
  return null;
}

/** Detects if vacating `fromSq` unblocks a friendly slider attacking an enemy King or valuable piece. */
function detectDiscoveredAttack(
  chessAfter: Chess,
  fromSq: Square,
  toSq: Square,
  moverColor: Color,
): { slider: AttackInfo; target: AttackInfo } | null {
  const enemy: Color = moverColor === 'w' ? 'b' : 'w';
  const [ff, fr] = toCoords(fromSq);
  const [tf, tr] = toCoords(toSq);

  const axes: { dir: [number, number]; sliders: PieceSymbol[] }[] = [
    { dir: [1, 0], sliders: ['r', 'q'] },
    { dir: [0, 1], sliders: ['r', 'q'] },
    { dir: [1, 1], sliders: ['b', 'q'] },
    { dir: [1, -1], sliders: ['b', 'q'] },
  ];

  for (const { dir: [df, dr], sliders } of axes) {
    // If moved piece stayed along the exact same line, it didn't uncover the line
    const dtf = tf - ff;
    const dtr = tr - fr;
    if (dtf * dr === dtr * df) continue;

    const scanRay = (sign: 1 | -1): AttackInfo | null => {
      let f = ff + df * sign;
      let r = fr + dr * sign;
      while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
        const sq = fromCoords(f, r)!;
        const p = chessAfter.get(sq);
        if (p) return { square: sq, piece: p.type, color: p.color };
        f += df * sign;
        r += dr * sign;
      }
      return null;
    };

    const a = scanRay(1);
    const b = scanRay(-1);
    if (!a || !b) continue;

    for (const [candSlider, candTarget] of [
      [a, b],
      [b, a],
    ] as const) {
      if (
        candSlider.color === moverColor &&
        sliders.includes(candSlider.piece) &&
        candTarget.color === enemy
      ) {
        const targetDefended = getDirectAttackers(chessAfter, candTarget.square, enemy).length > 0;
        if (
          candTarget.piece === 'k' ||
          PIECE_VALUE[candTarget.piece] >= 5 ||
          (PIECE_VALUE[candTarget.piece] >= 3 && !targetDefended)
        ) {
          return { slider: candSlider, target: candTarget };
        }
      }
    }
  }
  return null;
}

/** Returns true if a pawn on `sq` is a Passed Pawn (no opposing pawns ahead on same/adjacent files). */
function isPassedPawn(chess: Chess, sq: Square, color: Color): boolean {
  const enemy: Color = color === 'w' ? 'b' : 'w';
  const [pf, pr] = toCoords(sq);
  const dir = color === 'w' ? 1 : -1;
  for (let df = -1; df <= 1; df++) {
    const f = pf + df;
    if (f < 0 || f > 7) continue;
    for (let r = pr + dir; r >= 0 && r <= 7; r += dir) {
      const cell = chess.get(fromCoords(f, r)!);
      if (cell && cell.color === enemy && cell.type === 'p') return false;
    }
  }
  return true;
}

/** Returns true if a Knight on `sq` sits on a true Outpost (defended by own pawn, unattackable by enemy pawns). */
function isKnightOutpost(chess: Chess, sq: Square, color: Color): boolean {
  const [nf, nr] = toCoords(sq);
  if (color === 'w' && (nr < 3 || nr > 5)) return false; // ranks 4..6
  if (color === 'b' && (nr < 2 || nr > 4)) return false; // ranks 3..5

  const pawnBackDir = color === 'w' ? -1 : 1;
  let defendedByPawn = false;
  for (const df of [-1, 1]) {
    const pSq = fromCoords(nf + df, nr + pawnBackDir);
    if (pSq) {
      const p = chess.get(pSq);
      if (p && p.color === color && p.type === 'p') defendedByPawn = true;
    }
  }
  if (!defendedByPawn) return false;

  const enemy: Color = color === 'w' ? 'b' : 'w';
  const enemyAheadDir = color === 'w' ? 1 : -1;
  for (const df of [-1, 1]) {
    const f = nf + df;
    if (f < 0 || f > 7) continue;
    for (let r = nr + enemyAheadDir; r >= 0 && r <= 7; r += enemyAheadDir) {
      const cell = chess.get(fromCoords(f, r)!);
      if (cell && cell.color === enemy && cell.type === 'p') return false;
    }
  }
  return true;
}

/** Inspects whether a Rook sits on an Open (no pawns) or Semi-Open (only enemy pawns) file. */
function detectRookFileType(chess: Chess, sq: Square, color: Color): 'open' | 'semi-open' | null {
  const [rf] = toCoords(sq);
  let ownPawns = 0;
  let enemyPawns = 0;
  for (let r = 0; r < 8; r++) {
    const p = chess.get(fromCoords(rf, r)!);
    if (p && p.type === 'p') {
      if (p.color === color) ownPawns++;
      else enemyPawns++;
    }
  }
  if (ownPawns === 0 && enemyPawns === 0) return 'open';
  if (ownPawns === 0 && enemyPawns > 0) return 'semi-open';
  return null;
}

/** Detects if `defenderColor`'s King is trapped on the back rank with no escape square while opponent has Rook/Queen. */
export function hasBackRankWeakness(chess: Chess, defenderColor: Color): Square | null {
  const attacker: Color = defenderColor === 'w' ? 'b' : 'w';
  const backRankIdx = defenderColor === 'w' ? 0 : 7;
  const frontRankIdx = defenderColor === 'w' ? 1 : 6;
  let kingSq: Square | null = null;
  let attackerHasHeavy = false;

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      if (cell.color === defenderColor && cell.type === 'k') kingSq = cell.square;
      if (cell.color === attacker && (cell.type === 'r' || cell.type === 'q')) attackerHasHeavy = true;
    }
  }
  if (!kingSq || !attackerHasHeavy) return null;
  const [kf, kr] = toCoords(kingSq);
  if (kr !== backRankIdx) return null;

  let blockedFront = 0;
  let totalFront = 0;
  for (let df = -1; df <= 1; df++) {
    const fSq = fromCoords(kf + df, frontRankIdx);
    if (!fSq) continue;
    totalFront++;
    const p = chess.get(fSq);
    if (p && p.color === defenderColor && p.type === 'p') blockedFront++;
  }
  return totalFront >= 2 && blockedFront === totalFront ? kingSq : null;
}

/** Finds our hanging pieces (attacked by opponent & undefended or attacked by cheaper piece). */
export function findHangingPieces(chess: Chess, owner: Color): AttackInfo[] {
  const enemy: Color = owner === 'w' ? 'b' : 'w';
  const hanging: AttackInfo[] = [];
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (!cell || cell.color !== owner || cell.type === 'k') continue;
      const attackers = getDirectAttackers(chess, cell.square, enemy);
      if (attackers.length === 0) continue;
      const defenders = getDirectAttackers(chess, cell.square, owner);
      const cheapestAttacker = Math.min(...attackers.map((a) => PIECE_VALUE[a.piece]));
      if (defenders.length === 0 || cheapestAttacker < PIECE_VALUE[cell.type]) {
        hanging.push({ square: cell.square, piece: cell.type, color: owner });
      }
    }
  }
  return hanging.sort((a, b) => PIECE_VALUE[b.piece] - PIECE_VALUE[a.piece]);
}

/** Checks if a move appears to be a material sacrifice (for Brilliant detection). */
export function isTacticalSacrifice(fenBefore: string, uci: string): boolean {
  try {
    const chess = new Chess(fenBefore);
    const move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4] as PieceSymbol | undefined,
    });
    if (!move) return false;
    // Ignore simple pawn moves or equal/winning captures
    if (move.piece === 'p') return false;
    const capturedVal = move.captured ? PIECE_VALUE[move.captured] : 0;
    const movedVal = PIECE_VALUE[move.piece];
    if (capturedVal >= movedVal) return false;

    const enemy: Color = move.color === 'w' ? 'b' : 'w';
    const attackers = getDirectAttackers(chess, move.to, enemy);
    if (attackers.length === 0) return false;
    const defenders = getDirectAttackers(chess, move.to, move.color);
    const cheapestEnemy = Math.min(...attackers.map((a) => PIECE_VALUE[a.piece]));
    return defenders.length === 0 || cheapestEnemy < movedVal;
  } catch {
    return false;
  }
}

export function uciToSan(fen: string, uci: string): string | undefined {
  if (!uci || uci.length < 4) return undefined;
  try {
    const c = new Chess(fen);
    const m = c.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4] as PieceSymbol | undefined,
    });
    return m?.san;
  } catch {
    return undefined;
  }
}

export interface MoveMotifSummary {
  tags: string[];
  descriptions: string[];
  arrows: BoardArrow[];
  san?: string;
}

/** Inspects a single move on `fenBefore` and describes concrete chess motifs created by it. */
export function analyzeMoveMotifs(fenBefore: string, uci: string, ply = 1): MoveMotifSummary {
  const tags: string[] = [];
  const descriptions: string[] = [];
  const arrows: BoardArrow[] = [];

  if (!uci || uci.length < 4) return { tags, descriptions, arrows };
  const chess = new Chess(fenBefore);
  let move;
  try {
    move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4] as PieceSymbol | undefined,
    });
  } catch {
    return { tags, descriptions, arrows };
  }
  if (!move) return { tags, descriptions, arrows };

  const pieceName = PIECE_NAME_ID[move.piece];

  // Checkmate / Check
  if (chess.isCheckmate()) {
    tags.push('Checkmate');
    descriptions.push(`${move.san} langsung menghasilkan Skakmat (Checkmate)!`);
    return { tags, descriptions, arrows, san: move.san };
  }
  if (chess.isCheck()) {
    tags.push('Check');
  }

  // Promotion
  if (move.promotion) {
    tags.push('Promotion');
    descriptions.push(`Mempromosikan Pion menjadi ${PIECE_NAME_ID[move.promotion]} di ${move.to}.`);
  }

  // Castling
  if (move.flags.includes('k') || move.flags.includes('q')) {
    tags.push('King Safety');
    descriptions.push(
      `Rokade (Castling) mengamankan Raja ke sudut papan sekaligus mengaktifkan Benteng ke pusat.`,
    );
  }

  // Capture analysis
  if (move.captured) {
    const capName = PIECE_NAME_ID[move.captured];
    const diff = PIECE_VALUE[move.captured] - PIECE_VALUE[move.piece];
    if (diff >= 2) {
      tags.push('Material Gain');
      descriptions.push(`Memenangkan material berharga dengan memakan ${capName} lawan di ${move.to}.`);
    } else {
      const defenders = getDirectAttackers(chess, move.to, move.color);
      const enemy: Color = move.color === 'w' ? 'b' : 'w';
      const enemyRecap = getDirectAttackers(chess, move.to, enemy);
      if (enemyRecap.length === 0) {
        tags.push('Free Piece');
        descriptions.push(`Mengambil ${capName} gratis di ${move.to} tanpa bisa dibalas lawan.`);
      } else if (defenders.length > 0 && move.captured !== 'p') {
        tags.push('Trade');
        descriptions.push(`Menukar ${pieceName} dengan ${capName} di ${move.to} untuk menyederhanakan posisi.`);
      }
    }
  }

  // Fork detection: piece on `move.to` attacks >= 2 valuable or undefended enemy targets
  const targets = getTargetsAttackedBy(chess, move.to);
  const valuableTargets = targets.filter((t) => {
    const enemyDefenders = getDirectAttackers(chess, t.square, t.color);
    return (
      t.piece === 'k' ||
      PIECE_VALUE[t.piece] > PIECE_VALUE[move.piece] ||
      (PIECE_VALUE[t.piece] >= 3 && enemyDefenders.length === 0)
    );
  });
  if (valuableTargets.length >= 2) {
    tags.push('Fork');
    const t1 = valuableTargets[0];
    const t2 = valuableTargets[1];
    descriptions.push(
      `Menciptakan Fork (serangan ganda) dengan ${pieceName} ke ${PIECE_NAME_ID[t1.piece]} di ${t1.square} dan ${PIECE_NAME_ID[t2.piece]} di ${t2.square}!`,
    );
    arrows.push({ from: move.to, to: t1.square, color: 'yellow' });
    arrows.push({ from: move.to, to: t2.square, color: 'yellow' });
  }

  // Pin / Skewer detection
  const lineMotif = detectPinOrSkewer(chess, move.to);
  if (lineMotif) {
    if (lineMotif.kind === 'pin') {
      tags.push('Pin');
      descriptions.push(
        `Melakukan Pin pada ${PIECE_NAME_ID[lineMotif.front.piece]} di ${lineMotif.front.square} terhadap ${PIECE_NAME_ID[lineMotif.behind.piece]} di ${lineMotif.behind.square}.`,
      );
    } else {
      tags.push('Skewer');
      descriptions.push(
        `Menciptakan Skewer ke ${PIECE_NAME_ID[lineMotif.front.piece]} di ${lineMotif.front.square} untuk mengincar ${PIECE_NAME_ID[lineMotif.behind.piece]} di ${lineMotif.behind.square}.`,
      );
    }
    arrows.push({ from: move.to, to: lineMotif.behind.square, color: 'yellow' });
  }

  // Discovered Attack / Discovered Check detection
  const discovered = detectDiscoveredAttack(chess, move.from, move.to, move.color);
  if (discovered) {
    const isDiscCheck = discovered.target.piece === 'k';
    tags.push(isDiscCheck ? 'Discovered Check' : 'Discovered Attack');
    descriptions.push(
      isDiscCheck
        ? `Menciptakan Discovered Check! Menggeser ${pieceName} membuka jalur Skak dari ${PIECE_NAME_ID[discovered.slider.piece]} di ${discovered.slider.square} ke Raja lawan!`
        : `Menciptakan Discovered Attack! Menggeser ${pieceName} membuka serangan ${PIECE_NAME_ID[discovered.slider.piece]} di ${discovered.slider.square} terhadap ${PIECE_NAME_ID[discovered.target.piece]} di ${discovered.target.square}.`,
    );
    arrows.push({ from: discovered.slider.square, to: discovered.target.square, color: 'yellow' });
  }

  // Passed Pawn, Knight Outpost, and Rook on Open/Semi-Open File
  if (move.piece === 'p' && !move.promotion) {
    const [, rankIdx] = toCoords(move.to);
    const advanced = move.color === 'w' ? rankIdx >= 4 : rankIdx <= 3;
    if (advanced && isPassedPawn(chess, move.to, move.color)) {
      tags.push('Passed Pawn');
      if (descriptions.length === 0) {
        descriptions.push(
          `Mendorong Pion Bebas (Passed Pawn) ke ${move.to} — tak ada lagi pion lawan yang bisa menghalanginya menuju promosi!`,
        );
      }
    }
  } else if (move.piece === 'n' && isKnightOutpost(chess, move.to, move.color)) {
    tags.push('Outpost');
    if (descriptions.length === 0) {
      descriptions.push(
        `Menanam Kuda di petak Outpost ${move.to} — terlindungi pionmu dan tak bisa lagi diusir pion lawan!`,
      );
    }
  } else if (move.piece === 'r' && !move.captured) {
    const fileType = detectRookFileType(chess, move.to, move.color);
    if (fileType) {
      tags.push(fileType === 'open' ? 'Open File' : 'Semi-Open File');
      if (descriptions.length === 0) {
        descriptions.push(
          fileType === 'open'
            ? `Menempatkan Benteng di lajur terbuka (Open File ${move.to[0]}) untuk mengontrol ruang dan menyiapkan infiltrasi.`
            : `Menempatkan Benteng di lajur semi-terbuka (${move.to[0]}) untuk menekan target pion lawan.`,
        );
      }
    }
  }

  // Opening principles (first 16 plies)
  if (ply <= 16 && descriptions.length === 0) {
    if (CENTER_SQUARES.has(move.to) && (move.piece === 'p' || move.piece === 'n')) {
      tags.push('Center Control');
      descriptions.push(`Menguasai petak pusat ${move.to} dengan ${pieceName} untuk ruang gerak lebih luas.`);
    } else if (
      (move.piece === 'n' || move.piece === 'b') &&
      ((move.color === 'w' && move.from[1] === '1') || (move.color === 'b' && move.from[1] === '8'))
    ) {
      tags.push('Development');
      descriptions.push(`Mengembangkan ${pieceName} ke ${move.to} agar perwira cepat aktif di pembukaan.`);
    } else if (move.piece === 'q' && ply <= 10 && !move.captured) {
      tags.push('Early Queen');
      descriptions.push(`Mengeluarkan Menteri terlalu dini di pembukaan bisa membuatnya mudah diusir perwira minor lawan.`);
    }
  }

  // Check fallback description
  if (chess.isCheck() && descriptions.length === 0) {
    descriptions.push(`Memberikan Skak (Check) dengan ${pieceName} di ${move.to} untuk memaksa respons Raja lawan.`);
  }

  return { tags, descriptions, arrows, san: move.san };
}

export interface ExplainMoveInput {
  ply: number;
  fenBefore: string;
  fenAfter: string;
  playedUci: string;
  playedSan: string;
  color: PieceColor;
  classification: MoveClassification;
  evalBefore: EngineScore;
  evalAfter: EngineScore;
  bestMoveUci?: string;
  pvUci?: string[];
  openingName?: string;
}

/** Generates a concrete, hallucination-free Indonesian Coach explanation grounded in board state + Stockfish PV. */
export function explainMove(input: ExplainMoveInput): CoachFeedback {
  const meta = CLASSIFICATION_META[input.classification];
  const playedMotifs = analyzeMoveMotifs(input.fenBefore, input.playedUci, input.ply);
  const arrows: BoardArrow[] = [];
  const motifTags = new Set<string>(playedMotifs.tags);

  const isBad =
    input.classification === 'inaccuracy' ||
    input.classification === 'mistake' ||
    input.classification === 'miss' ||
    input.classification === 'blunder';

  // Book move
  if (input.classification === 'book') {
    const openingText = input.openingName ? ` teori "${input.openingName}"` : ' teori pembukaan standar';
    const idea =
      playedMotifs.descriptions[0] ||
      'Langkah ini menjaga perkembangan perwira tetap seimbang dan mengontrol pusat.';
    return {
      headline: `Langkah Book — ${input.playedSan}`,
      explanation: `${input.playedSan} termasuk${openingText}. ${idea}`,
      arrows: [{ from: input.playedUci.slice(0, 2), to: input.playedUci.slice(2, 4), color: 'blue' }],
      motifTags: ['Book', ...playedMotifs.tags],
      classification: 'book',
    };
  }

  const afterChess = new Chess(input.fenAfter);
  const hangingOwn = findHangingPieces(afterChess, input.color);

  // Build explanation for BAD moves
  if (isBad) {
    const reasons: string[] = [];

    // 1. Walked into forced mate or missed forced mate
    const opponentGotMate =
      input.evalAfter.type === 'mate' &&
      ((input.color === 'w' && input.evalAfter.value < 0) ||
        (input.color === 'b' && input.evalAfter.value > 0));
    const playerMissedMate =
      input.evalBefore.type === 'mate' &&
      ((input.color === 'w' && input.evalBefore.value > 0) ||
        (input.color === 'b' && input.evalBefore.value < 0));

    if (opponentGotMate) {
      motifTags.add('Mate Threat');
      reasons.push(
        `Langkah ${input.playedSan} membuka ancaman skakmat paksa lawan dalam ${Math.abs(input.evalAfter.value)} langkah!`,
      );
    } else if (playerMissedMate) {
      motifTags.add('Missed Mate');
      reasons.push(`Kamu melewatkan peluang Skakmat paksa yang sudah tersedia di posisi ini.`);
    }

    // 2. Left a piece hanging or Back-Rank Weakness
    if (hangingOwn.length > 0) {
      const h = hangingOwn[0];
      motifTags.add('Hanging Piece');
      reasons.push(
        `Setelah ${input.playedSan}, ${PIECE_NAME_ID[h.piece]} di ${h.square} menjadi tidak terjaga (Hanging Piece) dan rawan direbut lawan.`,
      );
      const enemyColor: Color = input.color === 'w' ? 'b' : 'w';
      const attackers = getDirectAttackers(afterChess, h.square, enemyColor);
      if (attackers[0]) {
        arrows.push({ from: attackers[0].square, to: h.square, color: 'red' });
      }
    } else if (opponentGotMate) {
      const weakKing = hasBackRankWeakness(afterChess, input.color);
      if (weakKing) {
        motifTags.add('Back-Rank Weakness');
        reasons.push(`Raja di ${weakKing} terjebak di baris belakang tanpa ruang napas (Back-Rank Weakness).`);
      }
    }

    // 3. Fallback explanation using eval shift
    if (reasons.length === 0) {
      if (input.classification === 'miss') {
        reasons.push(
          `${input.playedSan} melewatkan peluang taktis besar untuk mengunci keunggulan (evaluasi turun dari ${formatScore(input.evalBefore)} ke ${formatScore(input.evalAfter)}).`,
        );
      } else {
        reasons.push(
          `${input.playedSan} melemahkan posisi dan memberi inisiatif balik ke lawan (evaluasi bergeser dari ${formatScore(input.evalBefore)} menjadi ${formatScore(input.evalAfter)}).`,
        );
      }
    }

    // Compare with best move from Stockfish
    let bestIdea: string | undefined;
    if (input.bestMoveUci && input.bestMoveUci !== input.playedUci) {
      const bestMotifs = analyzeMoveMotifs(input.fenBefore, input.bestMoveUci, input.ply);
      const bestSan = bestMotifs.san ?? uciToSan(input.fenBefore, input.bestMoveUci) ?? input.bestMoveUci;
      bestMotifs.tags.forEach((t) => motifTags.add(t));
      arrows.push({ from: input.bestMoveUci.slice(0, 2), to: input.bestMoveUci.slice(2, 4), color: 'green' });

      const bestReason =
        bestMotifs.descriptions[0] ||
        `menjaga koordinasi perwira tetap solid dan mempertahankan evaluasi ${formatScore(input.evalBefore)}.`;
      bestIdea = `Lebih baik mainkan ${bestSan}: ${bestReason.charAt(0).toLowerCase()}${bestReason.slice(1)}`;
    }

    const headlinePrefix =
      input.classification === 'blunder'
        ? 'Blunder'
        : input.classification === 'miss'
          ? 'Peluang Terlewat (Miss)'
          : input.classification === 'mistake'
            ? 'Kesalahan (Mistake)'
            : 'Kurang Akurat (Inaccuracy)';

    return {
      headline: `${headlinePrefix} — ${input.playedSan}`,
      explanation: reasons.join(' '),
      bestIdea,
      arrows,
      motifTags: Array.from(motifTags),
      classification: input.classification,
    };
  }

  // Build explanation for GOOD / BEST / GREAT / BRILLIANT moves
  arrows.push(...playedMotifs.arrows);
  if (arrows.length === 0) {
    arrows.push({ from: input.playedUci.slice(0, 2), to: input.playedUci.slice(2, 4), color: 'green' });
  }

  let explanation = playedMotifs.descriptions[0];
  if (!explanation) {
    if (input.classification === 'brilliant') {
      explanation = `${input.playedSan} adalah pengorbanan taktis luar biasa yang membuka serangan menentukan!`;
    } else if (input.classification === 'great') {
      explanation = `${input.playedSan} adalah satu-satunya langkah akurat yang menjaga atau membalikkan keunggulan di posisi kritis ini.`;
    } else if (input.classification === 'best') {
      explanation = `${input.playedSan} adalah langkah terbaik engine — memperbaiki aktivitas perwira dan menjaga tekanan (eval ${formatScore(input.evalAfter)}).`;
    } else {
      explanation = `${input.playedSan} adalah langkah solid yang menjaga posisi tetap terkendali (eval ${formatScore(input.evalAfter)}).`;
    }
  }

  let bestIdea: string | undefined;
  if (input.pvUci && input.pvUci.length >= 2) {
    // Show concise continuation idea
    const temp = new Chess(input.fenBefore);
    const sanLine: string[] = [];
    for (const u of input.pvUci.slice(0, 4)) {
      try {
        const m = temp.move({
          from: u.slice(0, 2),
          to: u.slice(2, 4),
          promotion: u[4] as PieceSymbol | undefined,
        });
        if (m) sanLine.push(m.san);
      } catch {
        break;
      }
    }
    if (sanLine.length >= 2) {
      bestIdea = `Garis lanjutan utama: ${sanLine.join(' → ')}`;
    }
  }

  return {
    headline: `${meta.label} — ${input.playedSan}`,
    explanation,
    bestIdea,
    arrows,
    motifTags: Array.from(motifTags),
    classification: input.classification,
  };
}
