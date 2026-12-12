import { GraduationCap, Lightbulb, Sparkles } from 'lucide-react';
import type { CoachFeedback } from '../types/chess';
import { CLASSIFICATION_META } from '../engine/moveClassifier';

interface CoachPanelProps {
  feedback: CoachFeedback | null;
  thinking?: boolean;
  subtitle?: string;
  children?: React.ReactNode;
}

export function CoachPanel({ feedback, thinking = false, subtitle, children }: CoachPanelProps) {
  const meta = feedback?.classification ? CLASSIFICATION_META[feedback.classification] : null;

  return (
    <div className="arena-panel rounded-2xl p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#38bdf8] text-[#0c1e2e] shadow-sm">
          <GraduationCap className="h-6 w-6" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold tracking-wide text-[#7dd3fc]">
              Coach Catur
            </span>
            {subtitle && <span className="text-xs font-medium text-[#c4c0b9]">• {subtitle}</span>}
            {meta && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
              >
                <span>{meta.symbol}</span>
                <span>{meta.label}</span>
              </span>
            )}
          </div>

          {thinking ? (
            <div className="mt-2 flex items-center gap-2 text-sm text-[#e2edf7]">
              <Sparkles className="h-4 w-4 animate-spin text-[#38bdf8]" />
              <span>Coach sedang menganalisis ide langkah...</span>
            </div>
          ) : feedback ? (
            <div className="mt-1.5 space-y-2">
              <h3 className="text-sm font-extrabold text-white">{feedback.headline}</h3>
              <p className="text-sm leading-relaxed text-[#e2dfd9]">{feedback.explanation}</p>

              {feedback.bestIdea && (
                <div className="flex items-start gap-2 rounded-xl border border-[#2c4c6a] bg-[#1b2d3d] p-2.5 text-xs leading-relaxed text-[#e2edf7]">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#38bdf8]" />
                  <span>{feedback.bestIdea}</span>
                </div>
              )}

              {feedback.motifTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {feedback.motifTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-[#383531] px-2 py-0.5 text-[11px] font-semibold text-[#d9d5ce]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="mt-1.5 text-sm leading-relaxed text-[#c4c0b9]">
              Mulai melangkah di papan — saya akan menjelaskan ide taktis & posisional di balik tiap langkahmu.
            </p>
          )}
        </div>
      </div>

      {children && <div className="mt-3.5 border-t border-[#3a3733] pt-3.5">{children}</div>}
    </div>
  );
}
