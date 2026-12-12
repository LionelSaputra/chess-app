import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  GraduationCap,
  Lightbulb,
  RotateCcw,
} from 'lucide-react';
import type { BoardArrow, CurriculumTier, Lesson, UserProgress, UserSettings } from '../types/chess';
import { LESSONS, TIER_META } from '../data/lessons';
import { getDirectAttackers, PIECE_NAME_ID } from '../engine/coachEngine';
import { ChessBoard } from '../components/ChessBoard';
import { CoachPanel } from '../components/CoachPanel';
import { playChessSound } from '../utils/sound';

interface CurriculumPageProps {
  progress: UserProgress;
  settings: UserSettings;
  onCompleteLesson: (lessonId: string) => void;
}

const TIER_ORDER: CurriculumTier[] = ['pemula', 'menengah', 'mahir', 'pro'];

export function CurriculumPage({ progress, settings, onCompleteLesson }: CurriculumPageProps) {
  const [activeTier, setActiveTier] = useState<CurriculumTier>('pemula');
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [currentFen, setCurrentFen] = useState('');
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [stepStatus, setStepStatus] = useState<'active' | 'wrong' | 'solved'>('active');
  const [followUpIdx, setFollowUpIdx] = useState<number | null>(null);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [wrongExplanation, setWrongExplanation] = useState<string | null>(null);
  const [wrongArrows, setWrongArrows] = useState<BoardArrow[]>([]);
  const [waitingReply, setWaitingReply] = useState(false);

  const replyTimerRef = useRef<number | null>(null);

  const clearReplyTimer = () => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
  };

  useEffect(() => clearReplyTimer, []);

  const tierLessons = useMemo(
    () => LESSONS.filter((l) => l.tier === activeTier).sort((a, b) => a.order - b.order),
    [activeTier],
  );

  const resetStepState = (fen: string) => {
    clearReplyTimer();
    setCurrentFen(fen);
    setLastMove(null);
    setStepStatus('active');
    setFollowUpIdx(null);
    setHintLevel(0);
    setWrongExplanation(null);
    setWrongArrows([]);
    setWaitingReply(false);
  };

  const openLesson = (lesson: Lesson) => {
    setSelectedLesson(lesson);
    setStepIdx(0);
    resetStepState(lesson.steps[0].fen);
  };

  const goToStep = (lesson: Lesson, nextIdx: number) => {
    setStepIdx(nextIdx);
    resetStepState(lesson.steps[nextIdx].fen);
  };

  if (!selectedLesson) {
    return (
      <div className="mx-auto max-w-[1160px] space-y-6 p-4 pb-24 md:p-7">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">
            Kurikulum Interaktif Pemula–Pro
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#c4c0b9]">
            Belajar langsung di papan langkah demi langkah bersama Coach — dari nilai bidak hingga taktik & strategi Grandmaster tanpa bocoran jawaban.
          </p>
        </div>

        {/* 4 Tier Tabs */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TIER_ORDER.map((tier) => {
            const meta = TIER_META[tier];
            const inTier = LESSONS.filter((l) => l.tier === tier);
            const doneCount = inTier.filter((l) => progress.completedLessonIds.includes(l.id)).length;
            const active = activeTier === tier;
            return (
              <button
                key={tier}
                type="button"
                onClick={() => setActiveTier(tier)}
                className={`rounded-2xl border p-4 text-left transition ${
                  active
                    ? 'border-[#81b64c] bg-[#2a3521] shadow-md ring-1 ring-[#81b64c]'
                    : 'arena-tile'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-white">{meta.label}</span>
                  <span className="font-mono-num text-xs font-extrabold text-[#95c95e]">
                    {doneCount}/{inTier.length}
                  </span>
                </div>
                <div className="font-mono-num mt-1 text-xs text-[#c4c0b9]">{meta.eloRange}</div>
              </button>
            );
          })}
        </div>

        {/* Tier Description */}
        <div className="arena-panel rounded-2xl p-4">
          <div className="flex items-center gap-2">
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${TIER_META[activeTier].badgeClass}`}>
              {TIER_META[activeTier].label} • {TIER_META[activeTier].eloRange}
            </span>
          </div>
          <p className="mt-2 text-sm text-[#e2dfd9]">{TIER_META[activeTier].desc}</p>
        </div>

        {/* Lessons List */}
        <div className="space-y-3">
          {tierLessons.map((lesson, idx) => {
            const done = progress.completedLessonIds.includes(lesson.id);
            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => openLesson(lesson)}
                className="arena-tile group flex w-full items-center justify-between gap-4 rounded-2xl p-4 text-left"
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`font-mono-num flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-extrabold ${
                      done ? 'bg-[#2a3521] text-[#95c95e]' : 'bg-[#383531] text-white'
                    }`}
                  >
                    {done ? <CheckCircle2 className="h-5 w-5" /> : idx + 1}
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-white group-hover:text-[#a6d973]">
                      {lesson.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#c4c0b9]">{lesson.subtitle}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#b5b1a9]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />{' '}
                        <span className="font-mono-num">{lesson.estimatedMin}</span> mnt
                      </span>
                      <span>
                        • <span className="font-mono-num">{lesson.steps.length}</span> latihan interaktif
                      </span>
                      {lesson.concepts.map((c) => (
                        <span
                          key={c}
                          className="rounded-md bg-[#262522] px-2 py-0.5 text-[11px] font-semibold text-[#d2cec7]"
                        >
                          #{c}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#b5b1a9] transition group-hover:translate-x-1 group-hover:text-[#95c95e]" />
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const step = selectedLesson.steps[stepIdx];
  const isLastStep = stepIdx + 1 >= selectedLesson.steps.length;
  const turnColor = new Chess(step.fen).turn();

  const expectedNowUci =
    followUpIdx !== null && step.followUpUci
      ? step.followUpUci[followUpIdx]
      : step.acceptedMoves[0];

  const diagnoseWrongMove = (fenBefore: string, uci: string): { msg: string; arrows: BoardArrow[] } => {
    const custom = step.commonWrongMoves?.[uci] ?? step.commonWrongMoves?.[uci.slice(0, 4)];
    if (custom) return { msg: custom, arrows: [] };

    try {
      const probe = new Chess(fenBefore);
      const m = probe.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4] as PieceSymbol | undefined,
      });
      if (!m) {
        return { msg: 'Langkah tersebut belum mencapai target latihan. Coba evaluasi ulang posisi!', arrows: [] };
      }
      if (probe.isStalemate()) {
        return {
          msg: `Awas! ${m.san} menyebabkan Stalemate (Seri/Pat) karena Raja lawan tidak sedang skak tetapi kehabisan seluruh langkah legal!`,
          arrows: [],
        };
      }
      const enemy = m.color === 'w' ? 'b' : 'w';
      const attackers = getDirectAttackers(probe, m.to, enemy);
      const defenders = getDirectAttackers(probe, m.to, m.color);
      if (attackers.length > 0 && defenders.length === 0) {
        const att = attackers[0];
        return {
          msg: `Hati-hati! Setelah ${m.san}, ${PIECE_NAME_ID[m.piece]} di ${m.to} langsung bisa dimakan gratis oleh ${PIECE_NAME_ID[att.piece]} lawan di ${att.square}.`,
          arrows: [{ from: att.square, to: m.to, color: 'red' }],
        };
      }
      return {
        msg: `${m.san} belum mencapai target latihan ini. Perhatikan motif utama pelajaran atau gunakan Hint bertahap jika butuh arahan.`,
        arrows: [],
      };
    } catch {
      return { msg: 'Langkah itu belum mencapai target latihan. Coba cari langkah yang lebih kuat!', arrows: [] };
    }
  };

  const handleLessonMove = (from: string, to: string, promotion?: PieceSymbol) => {
    if (stepStatus === 'solved' || waitingReply) return false;
    const uci = `${from}${to}${promotion ?? ''}`;
    const c = new Chess(currentFen);
    let m;
    try {
      m = c.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (!m) return false;

    const isFollowUp = followUpIdx !== null && Boolean(step.followUpUci);
    let accepted = false;
    if (isFollowUp && step.followUpUci) {
      const exp = step.followUpUci[followUpIdx!];
      accepted = Boolean(
        exp && (exp === uci || (exp.length === 4 && uci.startsWith(exp)) || c.isCheckmate()),
      );
    } else {
      accepted = step.acceptedMoves.some(
        (acc) => acc === uci || (acc.length === 4 && uci.startsWith(acc)),
      );
    }

    if (!accepted) {
      const diag = diagnoseWrongMove(currentFen, uci);
      setStepStatus('wrong');
      setWrongExplanation(diag.msg);
      setWrongArrows(diag.arrows);
      playChessSound('wrong', settings.soundEnabled);
      return false;
    }

    // Move accepted!
    const fenAfterUser = c.fen();
    setCurrentFen(fenAfterUser);
    setLastMove({ from, to });
    setWrongExplanation(null);
    setWrongArrows([]);
    setHintLevel(0);
    setStepStatus('active');

    // Determine if there is an opponent reply + follow-up move to play out
    const nextReplyIdx = isFollowUp ? followUpIdx! + 1 : 0;
    const hasFollowUp = Boolean(step.followUpUci && nextReplyIdx < step.followUpUci.length);

    if (hasFollowUp && step.followUpUci) {
      playChessSound(c.inCheck() ? 'check' : m.captured ? 'capture' : 'move', settings.soundEnabled);
      const replyUci = step.followUpUci[nextReplyIdx];
      setWaitingReply(true);
      clearReplyTimer();
      replyTimerRef.current = window.setTimeout(() => {
        replyTimerRef.current = null;
        const c2 = new Chess(fenAfterUser);
        const opp = c2.move({
          from: replyUci.slice(0, 2),
          to: replyUci.slice(2, 4),
          promotion: replyUci[4] as PieceSymbol | undefined,
        });
        if (opp) {
          setCurrentFen(c2.fen());
          setLastMove({ from: opp.from, to: opp.to });
          playChessSound(c2.inCheck() ? 'check' : opp.captured ? 'capture' : 'move', settings.soundEnabled);
        }
        setWaitingReply(false);
        const nextUserIdx = nextReplyIdx + 1;
        if (nextUserIdx < step.followUpUci!.length) {
          setFollowUpIdx(nextUserIdx);
        } else {
          setStepStatus('solved');
          playChessSound('correct', settings.soundEnabled);
          if (isLastStep) onCompleteLesson(selectedLesson.id);
        }
      }, 380);
      return true;
    }

    setStepStatus('solved');
    playChessSound('correct', settings.soundEnabled);
    if (isLastStep) {
      onCompleteLesson(selectedLesson.id);
    }
    return true;
  };

  const boardArrows: BoardArrow[] = useMemo(() => {
    if (stepStatus === 'solved') return step.arrows ?? [];
    if (hintLevel >= 2 && expectedNowUci) {
      return [
        {
          from: expectedNowUci.slice(0, 2),
          to: expectedNowUci.slice(2, 4),
          color: 'green',
        },
      ];
    }
    return wrongArrows;
  }, [expectedNowUci, hintLevel, step.arrows, stepStatus, wrongArrows]);

  const hintSquares =
    hintLevel >= 2 && stepStatus !== 'solved' && expectedNowUci
      ? [expectedNowUci.slice(0, 2)]
      : [];

  return (
    <div className="mx-auto max-w-[1220px] space-y-5 p-4 pb-24 md:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              clearReplyTimer();
              setSelectedLesson(null);
            }}
            className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Daftar Pelajaran
          </button>
          <div>
            <h1 className="text-lg font-extrabold text-white md:text-xl">{selectedLesson.title}</h1>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#95c95e]">
              <GraduationCap className="h-3.5 w-3.5" />
              <span>
                {TIER_META[selectedLesson.tier].label} • Tahap{' '}
                <span className="font-mono-num">
                  {stepIdx + 1}/{selectedLesson.steps.length}
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,540px)_1fr]">
        <div>
          <ChessBoard
            fen={currentFen}
            orientation={turnColor}
            theme={settings.boardTheme}
            interactive={stepStatus !== 'solved' && !waitingReply}
            allowedColor={turnColor}
            lastMove={lastMove}
            arrows={boardArrows}
            hintSquares={hintSquares}
            badge={
              stepStatus === 'solved' && lastMove
                ? { square: lastMove.to, classification: 'best' }
                : null
            }
            showCoordinates={settings.showCoordinates}
            allowArrows={settings.allowArrows}
            onMove={handleLessonMove}
          />
        </div>

        <div className="space-y-4">
          <CoachPanel
            subtitle={step.title}
            feedback={{
              headline:
                stepStatus === 'solved'
                  ? 'Benar Sekali!'
                  : stepStatus === 'wrong'
                    ? 'Belum Tepat — Cek Analisis Coach!'
                    : followUpIdx !== null
                      ? 'Bagus! Sekarang Tuntaskan Langkah Lanjutannya!'
                      : step.instruction,
              explanation:
                stepStatus === 'solved'
                  ? step.successFeedback
                  : stepStatus === 'wrong'
                    ? wrongExplanation ?? 'Langkah itu belum mencapai target latihan.'
                    : followUpIdx !== null
                      ? 'Lawan sudah merespons secara terpaksa — tuntaskan kombinasi atau rebut target utamamu sekarang!'
                      : step.coachIntro,
              bestIdea:
                hintLevel >= 1 && stepStatus !== 'solved'
                  ? `Hint ${hintLevel}/2: ${step.hintText}`
                  : undefined,
              arrows: [],
              motifTags: selectedLesson.concepts,
              classification:
                stepStatus === 'solved'
                  ? 'best'
                  : stepStatus === 'wrong'
                    ? 'mistake'
                    : undefined,
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              {stepStatus !== 'solved' ? (
                <>
                  <button
                    type="button"
                    disabled={hintLevel >= 2}
                    onClick={() => setHintLevel((lvl) => Math.min(2, lvl + 1) as 0 | 1 | 2)}
                    className="btn-arena-amber inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold disabled:opacity-50"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    {hintLevel === 0
                      ? 'Hint 1: Petunjuk Ide'
                      : hintLevel === 1
                        ? 'Hint 2: Tampilkan Panah'
                        : 'Panah Aktif'}
                  </button>
                  <button
                    type="button"
                    onClick={() => goToStep(selectedLesson, stepIdx)}
                    className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Ulang Posisi
                  </button>
                </>
              ) : isLastStep ? (
                <button
                  type="button"
                  onClick={() => setSelectedLesson(null)}
                  className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Pelajaran Tuntas (+40 XP) — Kembali
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => goToStep(selectedLesson, stepIdx + 1)}
                  className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold"
                >
                  Tahap Berikutnya →
                </button>
              )}
            </div>
          </CoachPanel>

          {/* Step progress pills */}
          <div className="arena-panel rounded-2xl p-4">
            <div className="mb-2.5 text-xs font-extrabold text-[#d2cec7]">Progres Pelajaran</div>
            <div className="space-y-1.5">
              {selectedLesson.steps.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goToStep(selectedLesson, i)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                    i === stepIdx
                      ? 'bg-[#2a3521] font-extrabold text-white ring-1 ring-[#81b64c]'
                      : 'bg-[#302e2b] font-semibold text-[#c4c0b9] hover:bg-[#383531] hover:text-white'
                  }`}
                >
                  <span>
                    <span className="font-mono-num mr-1.5">{i + 1}.</span>
                    {s.title}
                  </span>
                  {i < stepIdx || (i === stepIdx && stepStatus === 'solved') ? (
                    <CheckCircle2 className="h-4 w-4 text-[#95c95e]" />
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
