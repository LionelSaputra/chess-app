import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cpu,
  GitBranch,
  Lightbulb,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Swords,
  Target,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type {
  BoardArrow,
  EngineScore,
  OpeningBotSetup,
  OpeningItem,
  OpeningMoveNode,
  OpeningStyleTag,
  OpeningVariation,
  PieceColor,
  UserProgress,
  UserSettings,
} from '../types/chess';
import { OPENINGS } from '../data/openings';
import { TIER_META } from '../data/lessons';
import { ChessBoard } from '../components/ChessBoard';
import { CoachPanel } from '../components/CoachPanel';
import { EvalBar } from '../components/EvalBar';
import {
  analyzeMoveMotifs,
  findHangingPieces,
  getTargetsAttackedBy,
  PIECE_NAME_ID,
} from '../engine/coachEngine';
import { stockfishService } from '../engine/stockfishWorker';
import { playChessSound } from '../utils/sound';

interface OpeningsPageProps {
  progress: UserProgress;
  settings: UserSettings;
  onOpeningDrilled: (openingId: string, mistakes: number) => void;
  onPracticeVsBot?: (setup: OpeningBotSetup) => void;
  onOpenInAnalysis?: (fen: string) => void;
}

const STYLE_BADGE: Record<OpeningStyleTag, string> = {
  Agresif: 'bg-rose-500/20 text-rose-300 border-rose-500/35',
  Gambit: 'bg-amber-500/20 text-amber-300 border-amber-500/35',
  Tajam: 'bg-purple-500/20 text-purple-300 border-purple-500/35',
  Solid: 'bg-[#81b64c]/20 text-[#a6d973] border-[#81b64c]/35',
  Posisional: 'bg-sky-500/20 text-sky-300 border-sky-500/35',
};

function getAllVariants(op: OpeningItem): OpeningVariation[] {
  const mainVariant: OpeningVariation = {
    id: 'main',
    name: 'Garis Utama',
    eco: op.eco,
    style: op.difficulty === 'pro' ? 'Tajam' : op.side === 'w' ? 'Agresif' : 'Solid',
    whenToUse: op.summary,
    keyIdea: op.middlegamePlan,
    commonTrap: op.commonTrap,
    pros: op.pros,
    cons: op.cons,
    keySquares: op.keySquares,
    line: op.line,
  };
  return [mainVariant, ...(op.variations ?? [])];
}

/** Builds clear, deduplicated strategic arrows + concrete board breakdown for each Explore step. */
function buildExploreVisuals(
  fenBefore: string | null,
  fenAfter: string,
  currentNode: OpeningMoveNode | null,
  nextNode: OpeningMoveNode | null,
  stepIdx: number,
): { arrows: BoardArrow[]; detailText?: string; motifTags: string[] } {
  const arrows: BoardArrow[] = [];
  const seen = new Set<string>();
  const addArrow = (a: BoardArrow) => {
    const key = `${a.from}-${a.to}`;
    if (a.from === a.to || seen.has(key) || arrows.length >= 4) return;
    seen.add(key);
    arrows.push(a);
  };

  if (!currentNode || !fenBefore) {
    if (nextNode && nextNode.uci.length >= 4) {
      addArrow({ from: nextNode.uci.slice(0, 2), to: nextNode.uci.slice(2, 4), color: 'blue' });
    }
    return {
      arrows,
      detailText: nextNode
        ? `Langkah pembuka yang akan dimainkan: 1. ${nextNode.san} — tekan Maju atau Putar untuk melihat alur idenya di papan.`
        : undefined,
      motifTags: [],
    };
  }

  // 1. Hand-authored teaching arrows first
  for (const a of currentNode.arrows ?? []) {
    addArrow(a);
  }

  // 2. Played move arrow (green) if not already drawn
  if (currentNode.uci.length >= 4) {
    addArrow({
      from: currentNode.uci.slice(0, 2),
      to: currentNode.uci.slice(2, 4),
      color: 'green',
    });
  }

  // 3. Automatic tactical motifs & enemy targets attacked from the destination square
  const details: string[] = [];
  const motifTags: string[] = [];
  try {
    const motifs = analyzeMoveMotifs(fenBefore, currentNode.uci, stepIdx);
    for (const tag of motifs.tags.slice(0, 2)) motifTags.push(tag);
    if (motifs.descriptions[0]) {
      details.push(motifs.descriptions[0]);
    }
    for (const ma of motifs.arrows.slice(0, 2)) {
      if (ma.color !== 'green') addArrow(ma);
    }

    const afterBoard = new Chess(fenAfter);
    const toSq = currentNode.uci.slice(2, 4) as Square;
    const targets = getTargetsAttackedBy(afterBoard, toSq).filter((t) => t.piece !== 'k');
    if (targets.length > 0) {
      const topTarget = targets[0];
      addArrow({ from: toSq, to: topTarget.square, color: 'yellow' });
      if (details.length === 0) {
        details.push(
          `Menekan langsung ${PIECE_NAME_ID[topTarget.piece]} lawan di ${topTarget.square}.`,
        );
      }
    }
  } catch {
    // Ignore transient parsing issues
  }

  // 4. Blue preview arrow for the immediate next move in the line
  if (nextNode && nextNode.uci.length >= 4) {
    addArrow({ from: nextNode.uci.slice(0, 2), to: nextNode.uci.slice(2, 4), color: 'blue' });
    const nextNum = Math.ceil((stepIdx + 1) / 2);
    const nextWhite = stepIdx % 2 === 0;
    details.push(
      `Lanjutan berikutnya (panah biru): ${nextNum}${nextWhite ? '.' : '...'} ${nextNode.san}.`,
    );
  }

  return {
    arrows,
    detailText: details.length > 0 ? details.join(' ') : undefined,
    motifTags,
  };
}

const TOTAL_VARIANTS = OPENINGS.reduce((sum, op) => sum + 1 + (op.variations?.length ?? 0), 0);

function buildDrillWrongDiagnosis(
  fenBefore: string,
  wrongUci: string,
  openingName: string,
  side: PieceColor,
): string {
  try {
    const after = new Chess(fenBefore);
    const moved = after.move({
      from: wrongUci.slice(0, 2),
      to: wrongUci.slice(2, 4),
      promotion: wrongUci[4] as PieceSymbol | undefined,
    });
    if (!moved) {
      return `Langkah tersebut keluar dari garis ${openingName}. Coba lagi atau gunakan Hint 1.`;
    }
    const hanging = findHangingPieces(after, side);
    const urgent = hanging.find((h) => h.square === moved.to) ?? hanging[0];
    if (urgent) {
      return `Langkah ${moved.san} berisiko membiarkan ${PIECE_NAME_ID[urgent.piece]} di ${urgent.square} digantung tanpa penjagaan cukup! Cari langkah yang menjaga koordinasi dan sesuai rencana ${openingName}.`;
    }
    return `${moved.san} memang langkah legal, tetapi menyimpang dari garis ${openingName}. Perhatikan tujuan langkah lawan sebelumnya, atau tekan Hint 1 untuk petunjuk bidak & idenya.`;
  } catch {
    return `Langkah tersebut menyimpang dari garis ${openingName}. Coba lagi atau tekan Hint 1.`;
  }
}

function buildDrillHintLevel1(
  fenBefore: string,
  expectedNode: OpeningMoveNode,
  ply: number,
): string {
  const fromSq = expectedNode.uci.slice(0, 2) as Square;
  if (expectedNode.san === 'O-O' || expectedNode.san === 'O-O-O') {
    return 'Waktunya mengamankan Raja dan mengaktifkan Benteng dengan rokade.';
  }
  try {
    const board = new Chess(fenBefore);
    const piece = board.get(fromSq);
    const pieceName = piece ? PIECE_NAME_ID[piece.type] : 'bidak';
    const copy = new Chess(fenBefore);
    const sim = copy.move({
      from: expectedNode.uci.slice(0, 2),
      to: expectedNode.uci.slice(2, 4),
      promotion: expectedNode.uci[4] as PieceSymbol | undefined,
    });
    const motifs = analyzeMoveMotifs(fenBefore, expectedNode.uci, ply + 1);
    if (sim?.captured) {
      return `Gunakan ${pieceName} di ${fromSq} untuk merebut bidak lawan dan mempertahankan inisiatif.`;
    }
    if (motifs.tags.includes('Pin')) {
      return `Gerakkan ${pieceName} di ${fromSq} untuk memaku (Pin) perwira lawan secara aktif.`;
    }
    if (motifs.tags.includes('Center Control')) {
      return `Gerakkan ${pieceName} di ${fromSq} untuk merebut kendali petak pusat papan.`;
    }
    if (motifs.tags.includes('Development')) {
      return `Kembangkan ${pieceName} dari ${fromSq} ke petak aktif yang mendukung rencana pembukaan.`;
    }
    if (motifs.tags.includes('Tempo')) {
      return `Gerakkan ${pieceName} di ${fromSq} untuk menekan perwira lawan dengan tempo.`;
    }
    return `Aktifkan ${pieceName} di ${fromSq} sesuai struktur dan rencana utama variasi ini.`;
  } catch {
    return `Perhatikan bidak di petak ${fromSq} untuk melanjutkan garis variasi ini.`;
  }
}

function getSrsStatus(
  openingId: string,
  progress: UserProgress,
  now: number,
): { due: boolean; label: string; badgeClass: string } {
  const dueAt = progress.openingReviewDue[openingId];
  if (dueAt === undefined) {
    return {
      due: false,
      label: 'Belum di-drill',
      badgeClass: 'bg-white/5 text-[#9c978d]',
    };
  }
  if (dueAt <= now) {
    return {
      due: true,
      label: 'Jatuh tempo ulang',
      badgeClass: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40',
    };
  }
  const daysLeft = Math.max(1, Math.ceil((dueAt - now) / 86400000));
  return {
    due: false,
    label: `Ulang dalam ${daysLeft} hr`,
    badgeClass: 'bg-[#81b64c]/15 text-[#a6d973]',
  };
}

export function OpeningsPage({
  progress,
  settings,
  onOpeningDrilled,
  onPracticeVsBot,
  onOpenInAnalysis,
}: OpeningsPageProps) {
  const [sideFilter, setSideFilter] = useState<'all' | PieceColor | 'due'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selected, setSelected] = useState<OpeningItem | null>(null);
  const [activeVariantId, setActiveVariantId] = useState<string>('main');
  const [viewMode, setViewMode] = useState<'explore' | 'drill'>('explore');

  // Explore state
  const [stepIdx, setStepIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [showKeySquares, setShowKeySquares] = useState(true);
  const [showEvalBar, setShowEvalBar] = useState(true);
  const [exploreScore, setExploreScore] = useState<EngineScore>({ type: 'cp', value: 20 });

  // Drill state
  const [drillPly, setDrillPly] = useState(0);
  const [drillMistakes, setDrillMistakes] = useState(0);
  const [drillStatus, setDrillStatus] = useState<'playing' | 'wrong' | 'complete'>('playing');
  const [drillHintLevel, setDrillHintLevel] = useState<0 | 1 | 2>(0);
  const [drillWrongDetail, setDrillWrongDetail] = useState<string | null>(null);
  const [lastGoodFeedback, setLastGoodFeedback] = useState<{ san: string; idea: string } | null>(null);
  const [drilledVariantsSession, setDrilledVariantsSession] = useState<string[]>([]);
  const replyTimerRef = useRef<number | null>(null);
  const evalAbortRef = useRef<AbortController | null>(null);

  const clearReplyTimer = () => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearReplyTimer();
      evalAbortRef.current?.abort();
    };
  }, []);

  const now = Date.now();
  const dueCount = useMemo(
    () => OPENINGS.filter((o) => getSrsStatus(o.id, progress, now).due).length,
    [progress.openingReviewDue, now],
  );

  const list = useMemo(() => {
    let base = OPENINGS;
    if (sideFilter === 'due') {
      base = OPENINGS.filter((o) => getSrsStatus(o.id, progress, now).due);
    } else if (sideFilter !== 'all') {
      base = OPENINGS.filter((o) => o.side === sideFilter);
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((op) => {
      if (
        op.name.toLowerCase().includes(q) ||
        op.eco.toLowerCase().includes(q) ||
        op.summary.toLowerCase().includes(q)
      ) {
        return true;
      }
      return (op.variations ?? []).some(
        (v) =>
          v.name.toLowerCase().includes(q) ||
          (v.eco ?? '').toLowerCase().includes(q) ||
          v.keyIdea.toLowerCase().includes(q),
      );
    });
  }, [sideFilter, searchQuery, progress.openingReviewDue, now]);

  const variants = useMemo(() => (selected ? getAllVariants(selected) : []), [selected]);
  const activeVariant = useMemo(
    () => variants.find((v) => v.id === activeVariantId) ?? variants[0] ?? null,
    [variants, activeVariantId],
  );
  const activeLine = activeVariant?.line ?? [];

  const startDrillFor = (op: OpeningItem) => {
    clearReplyTimer();
    setDrillMistakes(0);
    setDrillStatus('playing');
    setDrillHintLevel(0);
    setDrillWrongDetail(null);
    setLastGoodFeedback(null);
    setDrillPly(op.side === 'b' ? 1 : 0);
  };

  const openItem = (
    op: OpeningItem,
    mode: 'explore' | 'drill' = 'explore',
    variantId = 'main',
    initialStep = 1,
  ) => {
    setAutoPlay(false);
    setSelected(op);
    setActiveVariantId(variantId);
    setViewMode(mode);
    setStepIdx(initialStep);
    startDrillFor(op);
  };

  const selectVariant = (variantId: string, jumpToStep?: number) => {
    if (!selected) return;
    clearReplyTimer();
    setAutoPlay(false);
    setActiveVariantId(variantId);
    if (viewMode === 'explore') {
      setStepIdx(jumpToStep ?? 1);
    } else {
      startDrillFor(selected);
    }
  };

  // Auto-play walkthrough timer in Explore mode
  useEffect(() => {
    if (!selected || viewMode !== 'explore' || !autoPlay) return;
    if (stepIdx >= activeLine.length) {
      setAutoPlay(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => {
        const next = Math.min(activeLine.length, prev + 1);
        playChessSound('move', settings.soundEnabled);
        return next;
      });
    }, 1700);
    return () => window.clearTimeout(timer);
  }, [selected, viewMode, autoPlay, stepIdx, activeLine.length, settings.soundEnabled]);

  // Keyboard navigation (← / →) in Explore mode
  useEffect(() => {
    if (!selected || viewMode !== 'explore') return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStepIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setStepIdx((i) => Math.min(activeLine.length, i + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, viewMode, activeLine.length]);

  const boardSnapshot = useMemo(() => {
    const c = new Chess();
    if (!selected) {
      return {
        fen: c.fen(),
        fenBefore: null as string | null,
        lastMove: null as { from: string; to: string } | null,
      };
    }
    const count = viewMode === 'explore' ? stepIdx : drillPly;
    let fenBefore: string | null = null;
    let lm: { from: string; to: string } | null = null;
    for (let i = 0; i < count && i < activeLine.length; i++) {
      if (i === count - 1) fenBefore = c.fen();
      const u = activeLine[i].uci;
      const m = c.move({
        from: u.slice(0, 2),
        to: u.slice(2, 4),
        promotion: u[4] as PieceSymbol | undefined,
      });
      if (m) lm = { from: m.from, to: m.to };
    }
    return { fen: c.fen(), fenBefore, lastMove: lm };
  }, [selected, viewMode, stepIdx, drillPly, activeLine]);

  // Live Stockfish Eval Bar in Explore mode so learners see objective compensation & pressure
  useEffect(() => {
    evalAbortRef.current?.abort();
    if (!selected || viewMode !== 'explore' || !showEvalBar) return;
    const ctrl = new AbortController();
    evalAbortRef.current = ctrl;
    void stockfishService
      .analyzePosition(boardSnapshot.fen, {
        depth: 13,
        movetimeMs: 320,
        skillLevel: 20,
        signal: ctrl.signal,
        onUpdate: (partial) => {
          if (!ctrl.signal.aborted) setExploreScore(partial.topScore);
        },
      })
      .then((res) => {
        if (!ctrl.signal.aborted) setExploreScore(res.topScore);
      })
      .catch(() => {
        // Ignore abort
      });
    return () => ctrl.abort();
  }, [selected, viewMode, showEvalBar, boardSnapshot.fen]);

  // Auto-detect alternative variation branches diverging at the current board ply
  const branchesAtCurrentPly = useMemo(() => {
    if (!selected || viewMode !== 'explore' || variants.length <= 1) return [];
    const prefix = activeLine.slice(0, stepIdx).map((n) => n.uci);
    const currentNextUci = activeLine[stepIdx]?.uci;
    const out: { variant: OpeningVariation; move: OpeningMoveNode }[] = [];
    for (const v of variants) {
      if (v.id === activeVariant?.id) continue;
      if (v.line.length <= stepIdx) continue;
      let matchesPrefix = true;
      for (let i = 0; i < stepIdx; i++) {
        if (v.line[i]?.uci !== prefix[i]) {
          matchesPrefix = false;
          break;
        }
      }
      if (matchesPrefix && v.line[stepIdx].uci !== currentNextUci) {
        out.push({ variant: v, move: v.line[stepIdx] });
      }
    }
    return out;
  }, [selected, viewMode, variants, activeVariant, activeLine, stepIdx]);

  const currentExploreNode = selected && stepIdx > 0 ? activeLine[stepIdx - 1] : null;
  const nextExploreNode = selected && stepIdx < activeLine.length ? activeLine[stepIdx] : null;
  const exploreVisuals = useMemo(
    () =>
      selected && viewMode === 'explore'
        ? buildExploreVisuals(
            boardSnapshot.fenBefore,
            boardSnapshot.fen,
            currentExploreNode,
            nextExploreNode,
            stepIdx,
          )
        : { arrows: [], detailText: undefined, motifTags: [] },
    [selected, viewMode, boardSnapshot.fenBefore, boardSnapshot.fen, currentExploreNode, nextExploreNode, stepIdx],
  );

  if (!selected || !activeVariant) {
    return (
      <div className="mx-auto max-w-[1160px] space-y-6 p-4 pb-24 md:p-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">
              Opening Explorer & Repertoire Drill
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[#c4c0b9]">
              Pelajari <strong className="text-white">{OPENINGS.length} opening utama</strong> beserta{' '}
              <strong className="text-[#95c95e]">{TOTAL_VARIANTS} variasi garis</strong> (Putih & Hitam), pahami rencana middlegame & cabang variannya, lalu latih dengan <em>Spaced Repetition</em>.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', `Semua (${OPENINGS.length})`],
                ['w', 'Putih (8)'],
                ['b', 'Hitam (8)'],
                ['due', `Perlu Diulang (${dueCount})`],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setSideFilter(val)}
                className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  sideFilter === val
                    ? val === 'due'
                      ? 'bg-amber-400 text-[#1c1406]'
                      : 'bg-[#81b64c] text-[#16220a]'
                    : 'border border-[#45413c] bg-[#262522] text-[#d2cec7] hover:bg-[#383531] hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Search box for opening or variation names */}
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9e9a92]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari opening atau varian (mis. Evans, Fried Liver, Dragon, Winawer)..."
            className="w-full rounded-xl border border-[#45413c] bg-[#262522] py-2.5 pl-10 pr-4 text-xs font-semibold text-white placeholder-[#9e9a92] focus:border-[#81b64c] focus:outline-none"
          />
        </div>

        {list.length === 0 ? (
          <div className="arena-panel rounded-2xl p-8 text-center text-sm text-[#c4c0b9]">
            {searchQuery.trim()
              ? `Tidak ada opening atau variasi yang cocok dengan "${searchQuery}".`
              : 'Belum ada opening yang jatuh tempo untuk diulang hari ini. Coba drill pembukaan baru dari tab Semua!'}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {list.map((op) => {
              const mastered = progress.drilledOpeningIds.includes(op.id);
              const srs = getSrsStatus(op.id, progress, now);
              const opVariants = getAllVariants(op);
              return (
                <div
                  key={op.id}
                  className="arena-panel flex flex-col justify-between rounded-2xl p-5"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono-num rounded-md bg-[#1f1e1b] px-2 py-0.5 text-[11px] font-extrabold text-[#95c95e]">
                          {op.eco}
                        </span>
                        <span className="rounded-md bg-[#383531] px-2 py-0.5 text-[11px] font-bold text-[#e2dfd9]">
                          {op.side === 'w' ? 'Putih' : 'Hitam'}
                        </span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${TIER_META[op.difficulty].badgeClass}`}>
                          {TIER_META[op.difficulty].label}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#1b2d3d] px-2 py-0.5 text-[10px] font-extrabold text-[#7dd3fc]">
                          <GitBranch className="h-2.5 w-2.5" />
                          {opVariants.length} varian
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${srs.badgeClass}`}>
                          <CalendarClock className="h-3 w-3" />
                          {srs.label}
                        </span>
                        {mastered && <CheckCircle2 className="h-4 w-4 text-[#95c95e]" />}
                      </div>
                    </div>
                    <h3 className="mt-3 text-base font-extrabold text-white">{op.name}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#c4c0b9]">{op.summary}</p>

                    {/* Quick clickable variation preview chips */}
                    {op.variations && op.variations.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {op.variations.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => openItem(op, 'explore', v.id, Math.min(v.line.length, 7))}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#45413c] bg-[#1f1e1b] px-2 py-1 text-[11px] font-bold text-[#d2cec7] transition hover:border-[#81b64c] hover:text-white"
                            title={`Langsung buka variasi ${v.name}`}
                          >
                            <span className="text-[#95c95e]">•</span>
                            {v.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex gap-2.5 border-t border-[#3a3733] pt-3.5">
                    <button
                      type="button"
                      onClick={() => openItem(op, 'explore', 'main')}
                      className="btn-arena-secondary inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold"
                    >
                      <Compass className="h-3.5 w-3.5 text-teal-400" />
                      Pelajari Ide
                    </button>
                    <button
                      type="button"
                      onClick={() => openItem(op, 'drill', 'main')}
                      className="btn-arena-primary inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold"
                    >
                      <Target className="h-3.5 w-3.5" />
                      Mode Drill
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const activeKeySquares = activeVariant.keySquares ?? selected.keySquares ?? [];
  const activePros = activeVariant.pros ?? selected.pros ?? [];
  const activeCons = activeVariant.cons ?? selected.cons ?? [];
  const expectedDrillNode = activeLine[drillPly];
  const lastDrillNode = drillPly > 0 ? activeLine[drillPly - 1] : null;
  const isLastDrillNodeOpponent =
    drillPly > 0 && (drillPly - 1) % 2 !== (selected.side === 'w' ? 0 : 1);

  const variantFullTitle =
    activeVariant.id === 'main' ? selected.name : `${selected.name} — ${activeVariant.name}`;
  const currentVariantIdx = variants.findIndex((v) => v.id === activeVariant.id);
  const nextVariant = variants[(currentVariantIdx + 1) % variants.length];
  const hasNextVariant = variants.length > 1;

  const handlePracticeCurrentPosition = () => {
    if (!onPracticeVsBot) return;
    const activeCount = viewMode === 'explore' ? Math.max(1, stepIdx) : Math.max(1, drillPly);
    onPracticeVsBot({
      name: variantFullTitle,
      eco: activeVariant.eco ?? selected.eco,
      side: selected.side,
      movesUci: activeLine.slice(0, activeCount).map((n) => n.uci),
      middlegamePlan: activeVariant.keyIdea,
    });
  };

  const finishVariantDrill = (mistakesCount: number) => {
    setDrillStatus('complete');
    onOpeningDrilled(selected.id, mistakesCount);
    const key = `${selected.id}:${activeVariant.id}`;
    setDrilledVariantsSession((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  const handleDrillMove = (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (
      viewMode !== 'drill' ||
      drillStatus === 'complete' ||
      !expectedDrillNode ||
      replyTimerRef.current !== null
    ) {
      return false;
    }
    const uci = `${from}${to}${promotion ?? ''}`;
    if (uci !== expectedDrillNode.uci) {
      setDrillMistakes((m) => m + 1);
      setDrillWrongDetail(
        buildDrillWrongDiagnosis(boardSnapshot.fen, uci, variantFullTitle, selected.side),
      );
      setDrillStatus('wrong');
      playChessSound('wrong', settings.soundEnabled);
      return false;
    }

    playChessSound('correct', settings.soundEnabled);
    setDrillHintLevel(0);
    setDrillWrongDetail(null);
    setLastGoodFeedback({ san: expectedDrillNode.san, idea: expectedDrillNode.idea });
    setDrillStatus('playing');

    const afterUserPly = drillPly + 1;
    if (afterUserPly >= activeLine.length) {
      setDrillPly(afterUserPly);
      finishVariantDrill(drillMistakes);
      return true;
    }

    setDrillPly(afterUserPly);
    clearReplyTimer();
    replyTimerRef.current = window.setTimeout(() => {
      replyTimerRef.current = null;
      const afterOppPly = afterUserPly + 1;
      setDrillPly(afterOppPly);
      playChessSound('move', settings.soundEnabled);
      if (afterOppPly >= activeLine.length) {
        finishVariantDrill(drillMistakes);
      }
    }, 360);
    return true;
  };

  const drillExplanation = (() => {
    if (drillStatus === 'complete') {
      const srsNote =
        drillMistakes === 0
          ? 'Sempurna tanpa kesalahan (+35 XP)! Jadwal ulang Spaced Repetition disetel 3–7 hari lagi.'
          : drillMistakes === 1
            ? `Bagus (${drillMistakes} kesalahan, +35 XP)! Dijadwalkan ulang besok agar ingatan makin kuat.`
            : `Selesai dengan ${drillMistakes} kesalahan (+35 XP) — ditandai "Jatuh tempo ulang" agar bisa kamu latih lagi hari ini.`;
      return `${srsNote} Rencana middlegame selanjutnya: ${activeVariant.keyIdea}`;
    }
    if (drillStatus === 'wrong') {
      return (
        drillWrongDetail ??
        'Langkah ini menyimpang dari garis utama. Coba lagi atau tekan Hint 1 untuk petunjuk bidak & idenya.'
      );
    }
    if (lastDrillNode && isLastDrillNodeOpponent) {
      const moveNum = Math.ceil(drillPly / 2);
      const oppWhite = drillPly % 2 === 1;
      return `Lawan membalas ${moveNum}${oppWhite ? '.' : '...'} ${lastDrillNode.san} (${lastDrillNode.idea}) — Sekarang giliranmu merespons sesuai ide ${activeVariant.name}.`;
    }
    if (lastDrillNode && !isLastDrillNodeOpponent) {
      return `Tepat! ${lastDrillNode.san}: ${lastDrillNode.idea}`;
    }
    return `Mulai garis ${variantFullTitle}! ${activeVariant.whenToUse}`;
  })();

  const drillBestIdea = (() => {
    if (drillStatus === 'complete') return undefined;
    if (drillHintLevel === 2 && expectedDrillNode) {
      return `Hint 2 (${expectedDrillNode.san}): ${expectedDrillNode.idea}`;
    }
    if (drillHintLevel === 1 && expectedDrillNode) {
      return `Hint 1 (Ide): ${buildDrillHintLevel1(boardSnapshot.fen, expectedDrillNode, drillPly)}`;
    }
    if (drillStatus === 'wrong' && lastDrillNode && isLastDrillNodeOpponent) {
      return `Ingat tujuan lawan (${lastDrillNode.san}): ${lastDrillNode.idea}`;
    }
    if (drillStatus === 'playing' && lastGoodFeedback && isLastDrillNodeOpponent) {
      return `Langkahmu sebelumnya (${lastGoodFeedback.san}) tepat! ${lastGoodFeedback.idea}`;
    }
    return undefined;
  })();

  return (
    <div className="mx-auto max-w-[1180px] space-y-4 p-4 pb-24 md:p-7">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              clearReplyTimer();
              setSelected(null);
            }}
            className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Katalog Opening
          </button>
          <div>
            <div className="font-mono-num text-xs font-bold text-[#95c95e]">
              {activeVariant.eco ?? selected.eco} •{' '}
              {selected.side === 'w' ? 'Repertoire Putih' : 'Repertoire Hitam'} •{' '}
              {variants.length} Variasi
            </div>
            <h1 className="text-base font-extrabold text-white md:text-lg">{variantFullTitle}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'explore' && (
            <>
              <button
                type="button"
                onClick={() => setShowEvalBar((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                  showEvalBar
                    ? 'bg-[#2a3521] text-[#a6d973] ring-1 ring-[#81b64c]'
                    : 'btn-arena-secondary text-[#c4c0b9]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Eval Bar: {showEvalBar ? 'On' : 'Off'}
              </button>
              {activeKeySquares.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowKeySquares((v) => !v)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                    showKeySquares
                      ? 'bg-[#1b2d3d] text-[#7dd3fc] ring-1 ring-[#2c4c6a]'
                      : 'btn-arena-secondary text-[#c4c0b9]'
                  }`}
                >
                  Petak Kunci: {showKeySquares ? 'On' : 'Off'}
                </button>
              )}
            </>
          )}
          <div className="flex rounded-xl border border-[#45413c] bg-[#262522] p-1">
            <button
              type="button"
              onClick={() => {
                clearReplyTimer();
                setViewMode('explore');
              }}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition ${
                viewMode === 'explore' ? 'bg-[#81b64c] text-[#16220a]' : 'text-[#c4c0b9] hover:text-white'
              }`}
            >
              Eksplorasi Ide
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoPlay(false);
                setViewMode('drill');
                startDrillFor(selected);
              }}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition ${
                viewMode === 'drill' ? 'bg-[#81b64c] text-[#16220a]' : 'text-[#c4c0b9] hover:text-white'
              }`}
            >
              Mode Drill
            </button>
          </div>
        </div>
      </div>

      {/* Variation Selector Strip */}
      {variants.length > 1 && (
        <div className="arena-panel rounded-2xl p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-[#d2cec7]">
            <GitBranch className="h-3.5 w-3.5 text-[#38bdf8]" />
            Pilih Variasi {selected.name}
          </div>
          <div className="flex flex-wrap gap-2">
            {variants.map((v) => {
              const isActive = v.id === activeVariant.id;
              const doneInSession = drilledVariantsSession.includes(`${selected.id}:${v.id}`);
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => selectVariant(v.id)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    isActive
                      ? 'border-[#81b64c] bg-[#2a3521] text-white ring-1 ring-[#81b64c]'
                      : 'border-[#45413c] bg-[#1f1e1b] text-[#d2cec7] hover:bg-[#383531] hover:text-white'
                  }`}
                >
                  <span>{v.name}</span>
                  <span
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold ${STYLE_BADGE[v.style]}`}
                  >
                    {v.style}
                  </span>
                  {doneInSession && <CheckCircle2 className="h-3.5 w-3.5 text-[#95c95e]" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,560px)_1fr]">
        <div className="space-y-3">
          <div className="flex items-stretch gap-2">
            {viewMode === 'explore' && showEvalBar && (
              <div className="hidden sm:flex">
                <EvalBar score={exploreScore} orientation={selected.side} />
              </div>
            )}
            <div className="flex-1">
              <ChessBoard
                fen={boardSnapshot.fen}
                orientation={selected.side}
                theme={settings.boardTheme}
                interactive={viewMode === 'drill' && drillStatus !== 'complete'}
                allowedColor={selected.side}
                lastMove={boardSnapshot.lastMove}
                arrows={
                  viewMode === 'explore'
                    ? exploreVisuals.arrows
                    : drillHintLevel === 2 && expectedDrillNode
                      ? [{ from: expectedDrillNode.uci.slice(0, 2), to: expectedDrillNode.uci.slice(2, 4), color: 'green' }]
                      : []
                }
                hintSquares={
                  viewMode === 'explore'
                    ? showKeySquares
                      ? activeKeySquares
                      : []
                    : drillHintLevel >= 1 && expectedDrillNode
                      ? [expectedDrillNode.uci.slice(0, 2)]
                      : []
                }
                showCoordinates={settings.showCoordinates}
                allowArrows={settings.allowArrows}
                premoveEnabled={settings.allowPremove && viewMode === 'drill' && drillStatus !== 'complete'}
                onMove={handleDrillMove}
              />
            </div>
          </div>

          {viewMode === 'explore' && showEvalBar && (
            <div className="sm:hidden">
              <EvalBar score={exploreScore} orientation={selected.side} horizontal />
            </div>
          )}

          {viewMode === 'explore' && (
            <>
              <div className="arena-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={stepIdx <= 0}
                    onClick={() => {
                      setAutoPlay(false);
                      setStepIdx(0);
                    }}
                    className="btn-arena-secondary rounded-lg p-2 disabled:opacity-35"
                    title="Posisi Awal"
                  >
                    <ChevronFirst className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={stepIdx <= 0}
                    onClick={() => {
                      setAutoPlay(false);
                      setStepIdx((i) => Math.max(0, i - 1));
                    }}
                    className="btn-arena-secondary inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Mundur
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (stepIdx >= activeLine.length) {
                        setStepIdx(0);
                        setAutoPlay(true);
                      } else {
                        setAutoPlay((p) => !p);
                      }
                    }}
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                      autoPlay
                        ? 'bg-amber-400 text-[#1c1406]'
                        : 'btn-arena-secondary text-[#e2dfd9]'
                    }`}
                  >
                    {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 text-[#95c95e]" />}
                    {autoPlay ? 'Jeda' : 'Putar'}
                  </button>
                  <span className="font-mono-num text-xs font-semibold text-[#c4c0b9]">
                    {stepIdx}/{activeLine.length}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={stepIdx >= activeLine.length}
                    onClick={() => {
                      setAutoPlay(false);
                      setStepIdx((i) => Math.min(activeLine.length, i + 1));
                    }}
                    className="btn-arena-primary inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-extrabold disabled:opacity-40"
                  >
                    Maju
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={stepIdx >= activeLine.length}
                    onClick={() => {
                      setAutoPlay(false);
                      setStepIdx(activeLine.length);
                    }}
                    className="btn-arena-secondary rounded-lg p-2 disabled:opacity-35"
                    title="Akhir Variasi"
                  >
                    <ChevronLast className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Arrow Visual Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#3a3733] bg-[#262522] px-3 py-2 text-[11px] font-semibold text-[#c4c0b9]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#81b64c]" />
                  Hijau: Langkah / Rencana
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#f0c15c]" />
                  Kuning/Merah: Target & Ancaman
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#5ca2e0]" />
                  Biru: Lanjutan Berikutnya
                </span>
              </div>
            </>
          )}
        </div>

        <div className="space-y-4">
          {viewMode === 'explore' ? (
            <>
              <CoachPanel
                subtitle={`Eksplorasi • ${activeVariant.name}`}
                feedback={{
                  headline: currentExploreNode
                    ? `Langkah ${Math.ceil(stepIdx / 2)}${stepIdx % 2 === 1 ? '.' : '...'} ${currentExploreNode.san}`
                    : variantFullTitle,
                  explanation: currentExploreNode ? currentExploreNode.idea : activeVariant.whenToUse,
                  bestIdea: exploreVisuals.detailText,
                  arrows: [],
                  motifTags: [
                    activeVariant.eco ?? selected.eco,
                    activeVariant.style,
                    ...exploreVisuals.motifTags,
                  ],
                  classification: currentExploreNode ? 'book' : undefined,
                }}
              />

              {/* Interactive Auto-Detected Branch Switcher at Divergence Point */}
              {branchesAtCurrentPly.length > 0 && (
                <div className="rounded-2xl border border-[#38bdf8]/40 bg-[#1b2d3d]/60 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#7dd3fc]">
                    <GitBranch className="h-3.5 w-3.5" />
                    Cabang Variasi Lain di Posisi Ini (Klik untuk Pindah):
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {branchesAtCurrentPly.map(({ variant, move }) => {
                      const mvNum = Math.ceil((stepIdx + 1) / 2);
                      const isWhiteMove = stepIdx % 2 === 0;
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => selectVariant(variant.id, stepIdx + 1)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#2c4c6a] bg-[#262522] px-3 py-1.5 text-xs font-bold text-white transition hover:border-[#38bdf8] hover:bg-[#302e2b]"
                        >
                          <span className="font-mono-num text-[#95c95e]">
                            {mvNum}
                            {isWhiteMove ? '.' : '...'} {move.san}
                          </span>
                          <span className="text-[#c4c0b9]">→ {variant.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Clickable Move List */}
              <div className="arena-panel rounded-2xl p-4">
                <div className="mb-2.5 flex items-center justify-between text-xs font-extrabold text-[#d2cec7]">
                  <span>Urutan Langkah ({activeVariant.name})</span>
                  <span className="text-[11px] font-semibold text-[#9e9a92]">
                    Tombol ← / → untuk navigasi
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeLine.map((node, i) => (
                    <button
                      key={`${activeVariant.id}-${node.uci}-${i}`}
                      type="button"
                      onClick={() => setStepIdx(i + 1)}
                      className={`font-mono-num rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        stepIdx === i + 1
                          ? 'bg-[#81b64c] text-[#16220a]'
                          : 'bg-[#1f1e1b] text-[#e2dfd9] hover:bg-[#383531]'
                      }`}
                    >
                      {i % 2 === 0 ? `${i / 2 + 1}. ` : ''}
                      {node.san}
                    </button>
                  ))}
                </div>
              </div>

              {/* Strategic Blueprint: When to Use, Key Goals, Pawn Structure, Plan & Traps */}
              <div className="arena-panel space-y-3 rounded-2xl p-4 text-xs">
                <div>
                  <div className="font-extrabold text-[#38bdf8]">Kapan Dipakai & Ide Inti Variasi</div>
                  <p className="mt-1 leading-relaxed text-[#d2cec7]">{activeVariant.whenToUse}</p>
                  <p className="mt-1 leading-relaxed text-white">{activeVariant.keyIdea}</p>
                </div>

                {selected.keyGoals && selected.keyGoals.length > 0 && (
                  <div className="border-t border-[#3a3733] pt-3">
                    <div className="flex items-center gap-1.5 font-extrabold text-[#95c95e]">
                      <ListChecks className="h-3.5 w-3.5" />
                      Prinsip Kunci Pembukaan
                    </div>
                    <ul className="mt-1.5 space-y-1 text-[#d2cec7]">
                      {selected.keyGoals.map((goal, idx) => (
                        <li key={idx} className="flex gap-2 leading-relaxed">
                          <span className="font-bold text-[#95c95e]">•</span>
                          <span>{goal}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selected.pawnStructure && (
                  <div className="border-t border-[#3a3733] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-[#e2dfd9]">Struktur Pion & Petak Kunci</span>
                      {activeKeySquares.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {activeKeySquares.map((sq) => (
                            <span
                              key={sq}
                              className="font-mono-num rounded-md bg-[#1b2d3d] px-1.5 py-0.5 text-[10px] font-extrabold text-[#7dd3fc]"
                            >
                              {sq}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <p className="mt-1 leading-relaxed text-[#c4c0b9]">{selected.pawnStructure}</p>
                  </div>
                )}

                {(activePros.length > 0 || activeCons.length > 0) && (
                  <div className="grid gap-3 border-t border-[#3a3733] pt-3 sm:grid-cols-2">
                    {activePros.length > 0 && (
                      <div className="rounded-xl border border-[#81b64c]/30 bg-[#2a3521]/45 p-3">
                        <div className="flex items-center gap-1.5 font-extrabold text-[#a6d973]">
                          <ThumbsUp className="h-3.5 w-3.5" />
                          Kelebihan
                        </div>
                        <ul className="mt-1.5 space-y-1 text-[#dce8cf]">
                          {activePros.map((p, idx) => (
                            <li key={idx} className="flex gap-1.5 leading-relaxed">
                              <span className="font-bold text-[#95c95e]">+</span>
                              <span>{p}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {activeCons.length > 0 && (
                      <div className="rounded-xl border border-rose-500/30 bg-rose-950/25 p-3">
                        <div className="flex items-center gap-1.5 font-extrabold text-rose-300">
                          <ThumbsDown className="h-3.5 w-3.5" />
                          Kekurangan & Risiko
                        </div>
                        <ul className="mt-1.5 space-y-1 text-rose-100/90">
                          {activeCons.map((c, idx) => (
                            <li key={idx} className="flex gap-1.5 leading-relaxed">
                              <span className="font-bold text-rose-400">–</span>
                              <span>{c}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                <div className="border-t border-[#3a3733] pt-3">
                  <div className="flex items-center gap-1.5 font-extrabold text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Jebakan Umum & Catatan Penting
                  </div>
                  <p className="mt-1 leading-relaxed text-[#d2cec7]">
                    {activeVariant.commonTrap ?? selected.commonTrap}
                  </p>
                </div>

                {(onPracticeVsBot || onOpenInAnalysis) && (
                  <div className="flex flex-wrap gap-2 border-t border-[#3a3733] pt-3">
                    {onPracticeVsBot && (
                      <button
                        type="button"
                        onClick={handlePracticeCurrentPosition}
                        className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold"
                      >
                        <Swords className="h-3.5 w-3.5" />
                        Latih Posisi Ini vs Bot
                      </button>
                    )}
                    {onOpenInAnalysis && (
                      <button
                        type="button"
                        onClick={() => onOpenInAnalysis(boardSnapshot.fen)}
                        className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                      >
                        <Cpu className="h-3.5 w-3.5 text-[#38bdf8]" />
                        Uji di Analisis Bebas
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <CoachPanel
                subtitle={`Mode Drill • ${activeVariant.name}`}
                feedback={{
                  headline:
                    drillStatus === 'complete'
                      ? `Drill ${activeVariant.name} Tuntas!`
                      : drillStatus === 'wrong'
                        ? 'Menyimpang dari Garis Variasi — Coba Lagi!'
                        : `Giliranmu (${selected.side === 'w' ? 'Putih' : 'Hitam'}) — Langkah ${Math.min(drillPly + 1, activeLine.length)}/${activeLine.length}`,
                  explanation: drillExplanation,
                  bestIdea: drillBestIdea,
                  arrows: [],
                  motifTags: [activeVariant.style, `Kesalahan: ${drillMistakes}`],
                  classification: drillStatus === 'complete' ? 'best' : drillStatus === 'wrong' ? 'mistake' : undefined,
                }}
              >
                <div className="flex flex-wrap gap-2">
                  {drillStatus !== 'complete' ? (
                    <>
                      <button
                        type="button"
                        disabled={drillHintLevel >= 2}
                        onClick={() => setDrillHintLevel((h) => (h < 2 ? ((h + 1) as 0 | 1 | 2) : 2))}
                        className="btn-arena-amber inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold disabled:opacity-45"
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                        {drillHintLevel === 0
                          ? 'Hint 1: Petunjuk Ide'
                          : drillHintLevel === 1
                            ? 'Hint 2: Tampilkan Panah'
                            : 'Panah Ditampilkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => startDrillFor(selected)}
                        className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Ulang
                      </button>
                    </>
                  ) : (
                    <>
                      {hasNextVariant && nextVariant && (
                        <button
                          type="button"
                          onClick={() => selectVariant(nextVariant.id)}
                          className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
                        >
                          Drill Variasi Berikutnya: {nextVariant.name}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {onPracticeVsBot && (
                        <button
                          type="button"
                          onClick={handlePracticeCurrentPosition}
                          className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold text-[#a6d973]"
                        >
                          <Swords className="h-3.5 w-3.5" />
                          Latih Middlegame vs Bot
                        </button>
                      )}
                      {onOpenInAnalysis && (
                        <button
                          type="button"
                          onClick={() => onOpenInAnalysis(boardSnapshot.fen)}
                          className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                        >
                          <Cpu className="h-3.5 w-3.5 text-[#38bdf8]" />
                          Uji di Analisis Bebas
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startDrillFor(selected)}
                        className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Ulangi Drill
                      </button>
                    </>
                  )}
                </div>
              </CoachPanel>

              {/* Drill Progress Strip */}
              <div className="arena-panel rounded-2xl p-4">
                <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-[#d2cec7]">
                  <span>Progres Garis Drill</span>
                  <span className="font-mono-num text-[#95c95e]">
                    {Math.min(drillPly, activeLine.length)}/{activeLine.length} ply
                  </span>
                </div>
                {drillPly === 0 ? (
                  <p className="text-xs text-[#9e9a92]">
                    Mainkan langkah pertama di papan untuk memulai urutan {activeVariant.name}.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {activeLine.slice(0, drillPly).map((node, i) => (
                      <span
                        key={`drilled-${node.uci}-${i}`}
                        className="font-mono-num rounded-lg bg-[#1f1e1b] px-2.5 py-1 text-xs font-bold text-[#e2dfd9]"
                      >
                        {i % 2 === 0 ? `${i / 2 + 1}. ` : ''}
                        {node.san}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
