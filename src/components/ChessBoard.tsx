import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { BoardArrow, BoardTheme, MoveClassification, PieceColor } from '../types/chess';
import { CLASSIFICATION_META } from '../engine/moveClassifier';
import {
  getPremoveTargets,
  resolveQueuedPremove,
  toggleBoardArrow,
  toggleSquareHighlight,
  type QueuedPremove,
  type SquareHighlight,
} from '../engine/premove';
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
  allowArrows?: boolean;
  premoveEnabled?: boolean;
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

const HIGHLIGHT_BG: Record<BoardArrow['color'], string> = {
  green: 'rgba(129, 182, 76, 0.52)',
  red: 'rgba(235, 72, 68, 0.55)',
  yellow: 'rgba(240, 193, 92, 0.55)',
  blue: 'rgba(92, 162, 224, 0.52)',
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
  allowArrows = true,
  premoveEnabled = false,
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
    mode: 'move' | 'premove';
  } | null>(null);

  // User right-click drawn arrows & square highlights
  const [userArrows, setUserArrows] = useState<BoardArrow[]>([]);
  const [userHighlights, setUserHighlights] = useState<SquareHighlight[]>([]);
  const [drawingArrow, setDrawingArrow] = useState<{
    from: Square;
    to: Square;
    color: BoardArrow['color'];
  } | null>(null);

  // Queued premove (armed during opponent's turn, auto-executed when our turn arrives)
  const [premove, setPremove] = useState<QueuedPremove | null>(null);

  // Reset transient selection & user drawings whenever position changes
  useEffect(() => {
    setSelectedSq(null);
    setPendingPromo(null);
    setDragState(null);
    setUserArrows([]);
    setUserHighlights([]);
    setDrawingArrow(null);
  }, [fen]);

  // Clear drawings immediately when allowArrows is toggled off in Settings
  useEffect(() => {
    if (!allowArrows) {
      setUserArrows([]);
      setUserHighlights([]);
      setDrawingArrow(null);
    }
  }, [allowArrows]);

  // Clear queued premove immediately when premoveEnabled turns off
  useEffect(() => {
    if (!premoveEnabled) {
      setPremove(null);
    }
  }, [premoveEnabled]);

  // Esc key clears drawn arrows, highlights, and any queued premove
  const hasOverlayToClear = userArrows.length > 0 || userHighlights.length > 0 || premove !== null;
  useEffect(() => {
    if (!hasOverlayToClear) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserArrows([]);
        setUserHighlights([]);
        setDrawingArrow(null);
        setPremove(null);
        setSelectedSq(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasOverlayToClear]);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const canPremoveNow = Boolean(
    premoveEnabled &&
      !pendingPromo &&
      allowedColor !== 'both' &&
      chess.turn() !== allowedColor &&
      !chess.isGameOver(),
  );

  // Auto-execute (or cancel) queued premove once opponent's move lands
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  useEffect(() => {
    if (!premove) return;
    if (fen === premove.armedFen) return;

    const queued = premove;
    setPremove(null);

    if (!premoveEnabled || !interactive) return;
    const resolved = resolveQueuedPremove(chess, queued, allowedColor);
    if (!resolved) return;

    onMoveRef.current?.(resolved.from, resolved.to, resolved.promotion);
  }, [fen, interactive, premoveEnabled, allowedColor, chess, premove]);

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

  const premoveTargets = useMemo(() => {
    if (!selectedSq || !canPremoveNow || allowedColor === 'both') return new Set<Square>();
    return new Set(getPremoveTargets(chess, selectedSq, allowedColor));
  }, [chess, selectedSq, canPremoveNow, allowedColor]);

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

  const armPremove = (from: Square, to: Square) => {
    if (!canPremoveNow || allowedColor === 'both') return false;
    const valid = getPremoveTargets(chess, from, allowedColor);
    if (!valid.includes(to)) return false;
    setSelectedSq(null);
    setPremove({
      from,
      to,
      armedFen: fen,
      armedFullMove: chess.moveNumber(),
    });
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

  const dragRef = useRef(dragState);
  dragRef.current = dragState;
  const getSquareAtPointRef = useRef(getSquareAtPoint);
  getSquareAtPointRef.current = getSquareAtPoint;
  const attemptMoveRef = useRef(attemptMove);
  attemptMoveRef.current = attemptMove;
  const armPremoveRef = useRef(armPremove);
  armPremoveRef.current = armPremove;

  const isPointerDown = dragState !== null;

  useEffect(() => {
    if (!isPointerDown) return;
    const onMovePtr = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const dist = Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY);
      const next = {
        ...cur,
        x: e.clientX,
        y: e.clientY,
        dragging: cur.dragging || dist > 6,
      };
      dragRef.current = next;
      setDragState(next);
    };
    const onUpPtr = (e: PointerEvent) => {
      const cur = dragRef.current;
      const targetSq = getSquareAtPointRef.current(e.clientX, e.clientY);
      if (cur?.dragging && targetSq && targetSq !== cur.from) {
        if (cur.mode === 'premove') {
          armPremoveRef.current(cur.from, targetSq);
        } else {
          attemptMoveRef.current(cur.from, targetSq);
        }
      }
      dragRef.current = null;
      setDragState(null);
    };
    window.addEventListener('pointermove', onMovePtr);
    window.addEventListener('pointerup', onUpPtr);
    return () => {
      window.removeEventListener('pointermove', onMovePtr);
      window.removeEventListener('pointerup', onUpPtr);
    };
  }, [isPointerDown]);

  // Right-click drag listeners for drawing arrows & square highlights
  const drawingArrowRef = useRef(drawingArrow);
  drawingArrowRef.current = drawingArrow;
  const isRightDragging = drawingArrow !== null;

  useEffect(() => {
    if (!isRightDragging) return;
    const onRightMove = (e: PointerEvent) => {
      const cur = drawingArrowRef.current;
      if (!cur) return;
      const targetSq = getSquareAtPointRef.current(e.clientX, e.clientY);
      if (targetSq && targetSq !== cur.to) {
        const next = { ...cur, to: targetSq };
        drawingArrowRef.current = next;
        setDrawingArrow(next);
      }
    };
    const onRightUp = (e: PointerEvent) => {
      const cur = drawingArrowRef.current;
      if (cur) {
        const targetSq = getSquareAtPointRef.current(e.clientX, e.clientY) ?? cur.to;
        if (targetSq === cur.from) {
          setUserHighlights((prev) => toggleSquareHighlight(prev, cur.from, cur.color));
        } else if (targetSq) {
          setUserArrows((prev) =>
            toggleBoardArrow(prev, { from: cur.from, to: targetSq, color: cur.color }),
          );
        }
      }
      drawingArrowRef.current = null;
      setDrawingArrow(null);
    };
    window.addEventListener('pointermove', onRightMove);
    window.addEventListener('pointerup', onRightUp);
    return () => {
      window.removeEventListener('pointermove', onRightMove);
      window.removeEventListener('pointerup', onRightUp);
    };
  }, [isRightDragging]);

  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse();
  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const palette = THEME_COLORS[theme];

  const handleSquareClick = (sq: Square) => {
    if (pendingPromo) return;
    if (userArrows.length > 0) setUserArrows([]);
    if (userHighlights.length > 0) setUserHighlights([]);
    const piece = chess.get(sq);

    // Normal turn interaction
    if (interactive && (allowedColor === 'both' || chess.turn() === allowedColor)) {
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
      return;
    }

    // Premove click-to-arm interaction during opponent's turn
    if (canPremoveNow && allowedColor !== 'both') {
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
        if (premoveTargets.has(sq)) {
          armPremove(selectedSq, sq);
          return;
        }
      }

      justSelectedSqRef.current = null;
      if (piece && piece.color === allowedColor) {
        setSelectedSq(sq);
      } else {
        setSelectedSq(null);
        setPremove(null);
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent, sq: Square) => {
    // Right-click: cancel premove cleanly (without painting a highlight) or draw arrows & highlights
    if (e.button === 2) {
      if (premove) {
        setPremove(null);
        setSelectedSq(null);
        return;
      }
      if (!allowArrows) return;
      const color: BoardArrow['color'] = e.shiftKey
        ? 'green'
        : e.altKey
          ? 'blue'
          : e.ctrlKey || e.metaKey
            ? 'red'
            : 'yellow';
      const init = { from: sq, to: sq, color };
      drawingArrowRef.current = init;
      setDrawingArrow(init);
      return;
    }

    if (e.button !== 0 || pendingPromo) return;

    // Any left-click clears manually drawn arrows/highlights
    if (userArrows.length > 0) setUserArrows([]);
    if (userHighlights.length > 0) setUserHighlights([]);

    const piece = chess.get(sq);
    if (!piece) return;

    const normalControl = interactive && canControlPiece(piece.color);
    const premoveControl = canPremoveNow && allowedColor !== 'both' && piece.color === allowedColor;
    if (!normalControl && !premoveControl) return;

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
      mode: normalControl ? 'move' : 'premove',
    });
  };

  const badgeMeta = badge ? CLASSIFICATION_META[badge.classification] : null;

  const combinedArrows = useMemo(() => {
    const out: BoardArrow[] = [...arrows, ...userArrows];
    if (drawingArrow && drawingArrow.from !== drawingArrow.to) {
      out.push(drawingArrow);
    }
    return out;
  }, [arrows, userArrows, drawingArrow]);

  const highlightMap = useMemo(() => {
    const map = new Map<Square, BoardArrow['color']>();
    for (const h of userHighlights) map.set(h.square, h.color);
    return map;
  }, [userHighlights]);

  return (
    <div
      ref={boardRef}
      onContextMenu={(e) => {
        if (allowArrows || premove) e.preventDefault();
      }}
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
            const isPremoveSq = premove?.from === sq || premove?.to === sq;
            const isLegal = legalTargets.has(sq);
            const isCaptureTarget = legalTargets.get(sq) === true;
            const isPremoveTarget = !isLegal && premoveTargets.has(sq);
            const isChecked = checkedKingSq === sq;
            const isHint = hintSquares.includes(sq);
            const isBeingDragged = dragState?.dragging && dragState.from === sq;
            const showBadgeHere = badge?.square === sq && badgeMeta;
            const userHighlightColor = highlightMap.get(sq);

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

                {/* Queued premove crimson highlight */}
                {isPremoveSq && (
                  <div className="pointer-events-none absolute inset-0 bg-[#eb3b3b]/55" />
                )}

                {/* User right-click square highlight */}
                {userHighlightColor && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: HIGHLIGHT_BG[userHighlightColor] }}
                  />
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

                {/* Premove target indicator */}
                {isPremoveTarget && (
                  <div className="pointer-events-none absolute z-20 h-[24%] w-[24%] rounded-full bg-[#eb3b3b]/45" />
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

      {/* SVG Arrows Overlay (engine + user-drawn arrows) */}
      {combinedArrows.length > 0 && (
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
          {combinedArrows.map((arrow, idx) => {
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
                key={`${arrow.from}-${arrow.to}-${arrow.color}-${idx}`}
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
