import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { BoardArrow, BoardTheme, MoveClassification, PieceColor } from '../types/chess';
import { CLASSIFICATION_META } from '../engine/moveClassifier';
import { ChessPiece } from './ChessPiece';

interface ChessBoardProps {
  fen: string;
  orientation?: PieceColor;
  theme?: BoardTheme;
  interactive?: boolean;
  allowedColor?: PieceColor | 'both';
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  badge?: { square: string; classification: MoveClassification } | null;
  hintSquares?: string[];
  showCoordinates?: boolean;
  onMove?: (
    from: string,
    to: string,
    promotion?: 'q' | 'r' | 'b' | 'n',
  ) => boolean | void | Promise<boolean | void>;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

const THEME_COLORS: Record<BoardTheme, { light: string; dark: string; lightCoord: string; darkCoord: string }> = {
  green: {
    light: '#eeeed2',
    dark: '#769656',
    lightCoord: '#769656',
    darkCoord: '#eeeed2',
  },
  wood: {
    light: '#f0d9b5',
    dark: '#b58863',
    lightCoord: '#b58863',
    darkCoord: '#f0d9b5',
  },
};

const ARROW_COLOR: Record<BoardArrow['color'], string> = {
  green: 'rgba(129, 182, 76, 0.85)',
  red: 'rgba(224, 72, 68, 0.82)',
  yellow: 'rgba(240, 193, 92, 0.85)',
  blue: 'rgba(92, 162, 224, 0.82)',
};

function squareCenterSvg(square: string, orientation: PieceColor): [number, number] {
  const fileIdx = FILES.indexOf(square[0]);
  const rankNum = Number(square[1]); // 1..8
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? 8 - rankNum : rankNum - 1;
  return [col * 100 + 50, row * 100 + 50];
}

export function ChessBoard({
  fen,
  orientation = 'w',
  theme = 'green',
  interactive = true,
  allowedColor = 'both',
  lastMove = null,
  arrows = [],
  badge = null,
  hintSquares = [],
  showCoordinates = true,
  onMove,
}: ChessBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const justSelectedSqRef = useRef<Square | null>(null);
  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: Square; to: Square; color: PieceColor } | null>(null);
  const [dragState, setDragState] = useState<{
    from: Square;
    piece: PieceSymbol;
    color: PieceColor;
    x: number;
    y: number;
    startX: number;
    startY: number;
    dragging: boolean;
  } | null>(null);

  // Reset selection whenever position changes
  useEffect(() => {
    setSelectedSq(null);
    setPendingPromo(null);
    setDragState(null);
  }, [fen]);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const checkedKingSq = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    for (const row of chess.board()) {
      for (const cell of row) {
        if (cell && cell.type === 'k' && cell.color === turn) return cell.square;
      }
    }
    return null;
  }, [chess]);

  const legalTargets = useMemo(() => {
    if (!selectedSq || !interactive) return new Map<string, boolean>();
    const moves = chess.moves({ square: selectedSq, verbose: true });
    const map = new Map<string, boolean>();
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, selectedSq, interactive]);

  const canControlPiece = (pieceColor: PieceColor): boolean => {
    if (!interactive) return false;
    if (chess.turn() !== pieceColor) return false;
    if (allowedColor !== 'both' && allowedColor !== pieceColor) return false;
    return true;
  };

  const attemptMove = (from: Square, to: Square) => {
    const moves = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (moves.length === 0) return false;

    const isPromotion = moves.some((m) => Boolean(m.promotion));
    if (isPromotion) {
      setPendingPromo({ from, to, color: chess.turn() });
      return true;
    }

    setSelectedSq(null);
    onMove?.(from, to);
    return true;
  };

  const getSquareAtPoint = (clientX: number, clientY: number): Square | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      return null;
    }
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    const file = orientation === 'w' ? FILES[col] : FILES[7 - col];
    const rank = orientation === 'w' ? RANKS[row] : RANKS[7 - row];
    if (!file || !rank) return null;
    return `${file}${rank}` as Square;
  };

  useEffect(() => {
    if (!dragState) return;
    const onMovePtr = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
      setDragState((prev) =>
        prev
          ? {
              ...prev,
              x: e.clientX,
              y: e.clientY,
              dragging: prev.dragging || dist > 6,
            }
          : null,
      );
    };
    const onUpPtr = (e: PointerEvent) => {
      const targetSq = getSquareAtPoint(e.clientX, e.clientY);
      if (dragState.dragging && targetSq && targetSq !== dragState.from) {
        attemptMove(dragState.from, targetSq);
      }
      setDragState(null);
    };
    window.addEventListener('pointermove', onMovePtr);
    window.addEventListener('pointerup', onUpPtr);
    return () => {
      window.removeEventListener('pointermove', onMovePtr);
      window.removeEventListener('pointerup', onUpPtr);
    };
  }, [dragState, orientation, chess]);

  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse();
  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const palette = THEME_COLORS[theme];

  const handleSquareClick = (sq: Square) => {
    if (!interactive || pendingPromo) return;
    const piece = chess.get(sq);

    if (selectedSq) {
      if (sq === selectedSq) {
        if (justSelectedSqRef.current === sq) {
          justSelectedSqRef.current = null;
          return;
        }
        setSelectedSq(null);
        return;
      }
      justSelectedSqRef.current = null;
      if (legalTargets.has(sq)) {
        attemptMove(selectedSq, sq);
        return;
      }
    }

    justSelectedSqRef.current = null;
    if (piece && canControlPiece(piece.color)) {
      setSelectedSq(sq);
    } else {
      setSelectedSq(null);
    }
  };

  const handlePointerDown = (e: React.PointerEvent, sq: Square) => {
    if (e.button !== 0 || !interactive || pendingPromo) return;
    const piece = chess.get(sq);
    if (!piece || !canControlPiece(piece.color)) return;
    if (selectedSq !== sq) {
      justSelectedSqRef.current = sq;
      setSelectedSq(sq);
    } else {
      justSelectedSqRef.current = null;
    }
    setDragState({
      from: sq,
      piece: piece.type,
      color: piece.color,
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
    });
  };

  const badgeMeta = badge ? CLASSIFICATION_META[badge.classification] : null;

  return (
    <div
      ref={boardRef}
      className="relative aspect-square w-full select-none overflow-hidden rounded-lg shadow-2xl ring-1 ring-white/10 touch-none"
    >
      <div className="grid h-full w-full grid-cols-8 grid-rows-8">
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const sq = `${file}${rank}` as Square;
            const isLight = (FILES.indexOf(file) + Number(rank)) % 2 === 1;
            const bgColor = isLight ? palette.light : palette.dark;
            const piece = chess.get(sq);
            const isSelected = selectedSq === sq;
            const isLastMove = lastMove?.from === sq || lastMove?.to === sq;
            const isLegal = legalTargets.has(sq);
            const isCaptureTarget = legalTargets.get(sq) === true;
            const isChecked = checkedKingSq === sq;
            const isHint = hintSquares.includes(sq);
            const isBeingDragged = dragState?.dragging && dragState.from === sq;
            const showBadgeHere = badge?.square === sq && badgeMeta;

            return (
              <div
                key={sq}
                data-square={sq}
                onClick={() => handleSquareClick(sq)}
                onPointerDown={(e) => handlePointerDown(e, sq)}
                style={{ backgroundColor: bgColor }}
                className="relative flex items-center justify-center cursor-pointer"
              >
                {/* Last move tint */}
                {isLastMove && (
                  <div className="pointer-events-none absolute inset-0 bg-[#f6f669]/45" />
                )}

                {/* Selected square tint */}
                {isSelected && (
                  <div className="pointer-events-none absolute inset-0 bg-[#f6f669]/65" />
                )}

                {/* Hint square golden pulse ring */}
                {isHint && (
                  <div className="pointer-events-none absolute inset-1 rounded-md ring-4 ring-[#f0c15c] animate-pulse" />
                )}

                {/* King in check radial glow */}
                {isChecked && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: 'radial-gradient(circle, rgba(235,55,55,0.85) 0%, rgba(200,30,30,0.45) 55%, transparent 78%)',
                    }}
                  />
                )}

                {/* Coordinates */}
                {showCoordinates && fIdx === 0 && (
                  <span
                    style={{ color: isLight ? palette.lightCoord : palette.darkCoord }}
                    className="pointer-events-none absolute left-1 top-0.5 text-[10px] font-bold leading-none opacity-85"
                  >
                    {rank}
                  </span>
                )}
                {showCoordinates && rIdx === 7 && (
                  <span
                    style={{ color: isLight ? palette.lightCoord : palette.darkCoord }}
                    className="pointer-events-none absolute bottom-0.5 right-1 text-[10px] font-bold leading-none opacity-85"
                  >
                    {file}
                  </span>
                )}

                {/* Piece */}
                {piece && !isBeingDragged && (
                  <div className="relative z-10 h-[86%] w-[86%] drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)]">
                    <ChessPiece type={piece.type} color={piece.color} />
                  </div>
                )}

                {/* Legal move indicator */}
                {isLegal && !isCaptureTarget && (
                  <div className="pointer-events-none absolute z-20 h-[28%] w-[28%] rounded-full bg-black/22" />
                )}
                {isLegal && isCaptureTarget && (
                  <div className="pointer-events-none absolute inset-1 z-20 rounded-full border-[5px] border-black/22" />
                )}

                {/* Classification badge (Chess.com style top-right circle) */}
                {showBadgeHere && (
                  <div
                    style={{ backgroundColor: badgeMeta.colorHex }}
                    title={badgeMeta.label}
                    className="pointer-events-none absolute -right-0.5 -top-0.5 z-30 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#161512] text-[10px] font-black text-white shadow-md"
                  >
                    {badgeMeta.symbol}
                  </div>
                )}
              </div>
            );
          }),
        )}
      </div>

      {/* SVG Arrows Overlay */}
      {arrows.length > 0 && (
        <svg
          viewBox="0 0 800 800"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
        >
          <defs>
            {(['green', 'red', 'yellow', 'blue'] as const).map((c) => (
              <marker
                key={c}
                id={`arrow-${c}`}
                markerWidth="4.2"
                markerHeight="4.2"
                refX="2.4"
                refY="2.1"
                orient="auto"
              >
                <polygon points="0 0, 4.2 2.1, 0 4.2" fill={ARROW_COLOR[c]} />
              </marker>
            ))}
          </defs>
          {arrows.map((arrow, idx) => {
            if (!arrow.from || !arrow.to || arrow.from === arrow.to) return null;
            const [x1, y1] = squareCenterSvg(arrow.from, orientation);
            const [x2, y2] = squareCenterSvg(arrow.to, orientation);
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy);
            if (len < 1) return null;
            const trimStart = 18;
            const trimEnd = 24;
            const sx = x1 + (dx / len) * trimStart;
            const sy = y1 + (dy / len) * trimStart;
            const ex = x2 - (dx / len) * trimEnd;
            const ey = y2 - (dy / len) * trimEnd;
            return (
              <line
                key={`${arrow.from}-${arrow.to}-${idx}`}
                x1={sx}
                y1={sy}
                x2={ex}
                y2={ey}
                stroke={ARROW_COLOR[arrow.color]}
                strokeWidth="15"
                strokeLinecap="round"
                markerEnd={`url(#arrow-${arrow.color})`}
              />
            );
          })}
        </svg>
      )}

      {/* Floating dragged piece */}
      {dragState?.dragging && (
        <div
          style={{
            left: dragState.x,
            top: dragState.y,
            transform: 'translate(-50%, -50%)',
          }}
          className="pointer-events-none fixed z-50 h-16 w-16 drop-shadow-xl"
        >
          <ChessPiece type={dragState.piece} color={dragState.color} />
        </div>
      )}

      {/* Pawn Promotion Picker Modal */}
      {pendingPromo && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-[1px]">
          <div className="rounded-xl border border-white/15 bg-[#262421] p-4 shadow-2xl">
            <p className="mb-3 text-center text-sm font-semibold text-[#f0ece4]">
              Pilih Bidak Promosi
            </p>
            <div className="flex gap-2">
              {(['q', 'r', 'b', 'n'] as const).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={() => {
                    const p = pendingPromo;
                    setPendingPromo(null);
                    setSelectedSq(null);
                    onMove?.(p.from, p.to, promo);
                  }}
                  className="flex h-16 w-16 items-center justify-center rounded-lg bg-[#35322e] p-2 transition hover:bg-[#81b64c]/30 hover:ring-2 hover:ring-[#81b64c]"
                >
                  <ChessPiece type={promo} color={pendingPromo.color} />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromo(null)}
              className="mt-3 w-full rounded-md py-1 text-xs text-[#a6a29a] hover:bg-white/5"
            >
              Batal
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
