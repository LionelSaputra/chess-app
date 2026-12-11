import { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  GraduationCap,
  Lightbulb,
  RotateCcw,
} from 'lucide-react';
import type { CurriculumTier, Lesson, UserProgress, UserSettings } from '../types/chess';
import { LESSONS, TIER_META } from '../data/lessons';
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
  const [showHint, setShowHint] = useState(false);

  const tierLessons = useMemo(
    () => LESSONS.filter((l) => l.tier === activeTier).sort((a, b) => a.order - b.order),
    [activeTier],
  );

  const openLesson = (lesson: Lesson) => {
    setSelectedLesson(lesson);
    setStepIdx(0);
    setCurrentFen(lesson.steps[0].fen);
    setLastMove(null);
    setStepStatus('active');
    setShowHint(false);
  };

  const goToStep = (lesson: Lesson, nextIdx: number) => {
    setStepIdx(nextIdx);
    setCurrentFen(lesson.steps[nextIdx].fen);
    setLastMove(null);
    setStepStatus('active');
    setShowHint(false);
  };

  if (!selectedLesson) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 p-4 pb-20 md:p-6">
        <div>
          <h1 className="text-2xl font-extrabold text-[#f0ece4]">Kurikulum Interaktif Pemula–Pro</h1>
          <p className="mt-1 text-sm text-[#a6a29a]">
            Belajar langsung di papan langkah demi langkah bersama Coach — dari nilai bidak hingga strategi Grandmaster.
          </p>
        </div>

        {/* 4 Tier Tabs */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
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
                className={`rounded-xl border p-3.5 text-left transition ${
                  active
                    ? 'border-[#81b64c] bg-[#81b64c]/15 ring-1 ring-[#81b64c]'
                    : 'border-white/10 bg-[#262421] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-[#f0ece4]">{meta.label}</span>
                  <span className="text-[11px] font-bold text-[#95c95e]">
                    {doneCount}/{inTier.length}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#a6a29a]">{meta.eloRange}</div>
              </button>
            );
          })}
        </div>

        {/* Tier Description */}
        <div className="rounded-xl border border-white/10 bg-[#262421] p-4">
          <div className="flex items-center gap-2">
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${TIER_META[activeTier].badgeClass}`}>
              {TIER_META[activeTier].label} • {TIER_META[activeTier].eloRange}
            </span>
          </div>
          <p className="mt-2 text-sm text-[#d6d1c7]">{TIER_META[activeTier].desc}</p>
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
                className="group flex w-full items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#262421] p-4 text-left transition hover:border-[#81b64c]/50 hover:bg-[#2c2926]"
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-extrabold ${
                      done
                        ? 'bg-[#81b64c]/20 text-[#95c95e]'
                        : 'bg-[#34312d] text-[#d6d1c7]'
                    }`}
                  >
                    {done ? <CheckCircle2 className="h-5 w-5" /> : idx + 1}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#f0ece4] group-hover:text-[#b4e082]">
                      {lesson.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#b2ada3]">{lesson.subtitle}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#9c978d]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {lesson.estimatedMin} mnt
                      </span>
                      <span>• {lesson.steps.length} latihan interaktif</span>
                      {lesson.concepts.map((c) => (
                        <span key={c} className="rounded bg-[#1c1a17] px-2 py-0.5 text-[10px] text-[#c7c2b8]">
                          #{c}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#78746c] transition group-hover:translate-x-1 group-hover:text-[#95c95e]" />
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

  const handleLessonMove = (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (stepStatus === 'solved') return false;
    const uci = `${from}${to}${promotion ?? ''}`;
    const c = new Chess(step.fen);
    const m = c.move({ from, to, promotion });
    if (!m) return false;

    const accepted = step.acceptedMoves.some(
      (acc) => acc === uci || (acc.length === 4 && uci.startsWith(acc)),
    );

    if (accepted) {
      setCurrentFen(c.fen());
      setLastMove({ from, to });
      setStepStatus('solved');
      playChessSound('correct', settings.soundEnabled);
      if (isLastStep) {
        onCompleteLesson(selectedLesson.id);
      }
      return true;
    }

    setStepStatus('wrong');
    playChessSound('wrong', settings.soundEnabled);
    return false;
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 pb-20 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSelectedLesson(null)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#262421] px-3 py-1.5 text-xs font-semibold text-[#d6d1c7] ring-1 ring-white/10 hover:bg-[#312e2b]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Daftar Pelajaran
          </button>
          <div>
            <div className="flex items-center gap-2 text-xs text-[#95c95e]">
              <GraduationCap className="h-3.5 w-3.5" />
              <span>
                {TIER_META[selectedLesson.tier].label} • Tahap {stepIdx + 1}/{selectedLesson.steps.length}
              </span>
            </div>
            <h1 className="text-base font-extrabold text-[#f0ece4] md:text-lg">{selectedLesson.title}</h1>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,540px)_1fr]">
        <div>
          <ChessBoard
            fen={currentFen}
            orientation={turnColor}
            theme={settings.boardTheme}
            interactive={stepStatus !== 'solved'}
            allowedColor={turnColor}
            lastMove={lastMove}
            arrows={showHint || stepStatus === 'solved' ? step.arrows ?? [] : []}
            hintSquares={showHint && step.acceptedMoves[0] ? [step.acceptedMoves[0].slice(0, 2)] : []}
            badge={
              stepStatus === 'solved' && lastMove
                ? { square: lastMove.to, classification: 'best' }
                : null
            }
            showCoordinates={settings.showCoordinates}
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
                    ? 'Belum Tepat — Coba Lagi!'
                    : step.instruction,
              explanation:
                stepStatus === 'solved'
                  ? step.successFeedback
                  : stepStatus === 'wrong'
                    ? `Langkah itu belum mencapai target latihan. ${showHint ? step.hintText : 'Perhatikan posisi target atau tekan tombol Hint di bawah.'}`
                    : step.coachIntro,
              bestIdea: showHint && stepStatus !== 'solved' ? `Hint: ${step.hintText}` : undefined,
              arrows: [],
              motifTags: selectedLesson.concepts,
              classification: stepStatus === 'solved' ? 'best' : stepStatus === 'wrong' ? 'mistake' : undefined,
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              {stepStatus !== 'solved' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setShowHint(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3.5 py-2 text-xs font-bold text-amber-300 ring-1 ring-amber-400/40 hover:bg-amber-500/30"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    Tampilkan Hint & Panah
                  </button>
                  <button
                    type="button"
                    onClick={() => goToStep(selectedLesson, stepIdx)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#34312d] px-3 py-2 text-xs font-semibold text-[#d6d1c7] hover:bg-[#413d38]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Ulang Posisi
                  </button>
                </>
              ) : isLastStep ? (
                <button
                  type="button"
                  onClick={() => setSelectedLesson(null)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-4 py-2.5 text-xs font-extrabold text-[#161512] hover:bg-[#95c95e]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Pelajaran Tuntas (+40 XP) — Kembali
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => goToStep(selectedLesson, stepIdx + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-4 py-2.5 text-xs font-extrabold text-[#161512] hover:bg-[#95c95e]"
                >
                  Tahap Berikutnya →
                </button>
              )}
            </div>
          </CoachPanel>

          {/* Step progress pills */}
          <div className="rounded-xl border border-white/10 bg-[#262421] p-4">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#a6a29a]">
              Progres Pelajaran
            </div>
            <div className="space-y-1.5">
              {selectedLesson.steps.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goToStep(selectedLesson, i)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                    i === stepIdx
                      ? 'bg-[#81b64c]/20 font-bold text-[#f0ece4] ring-1 ring-[#81b64c]/50'
                      : 'bg-[#1c1a17] text-[#b2ada3] hover:bg-white/5'
                  }`}
                >
                  <span>
                    {i + 1}. {s.title}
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
