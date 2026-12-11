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
    <div className="rounded-xl border border-white/10 bg-[#262421] p-4 shadow-lg">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#81b64c] to-[#4e7a28] text-white shadow-md ring-2 ring-[#81b64c]/30">
          <GraduationCap className="h-6 w-6" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#81b64c]">
              Coach Catur
            </span>
            {subtitle && <span className="text-xs text-[#a6a29a]">• {subtitle}</span>}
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
            <div className="mt-2 flex items-center gap-2 text-sm text-[#c7c2b8]">
              <Sparkles className="h-4 w-4 animate-spin text-[#81b64c]" />
              <span>Coach sedang menganalisis ide langkah...</span>
            </div>
          ) : feedback ? (
            <div className="mt-1.5 space-y-2">
              <h3 className="text-sm font-bold text-[#f0ece4]">{feedback.headline}</h3>
              <p className="text-sm leading-relaxed text-[#d6d1c7]">{feedback.explanation}</p>

              {feedback.bestIdea && (
                <div className="flex items-start gap-2 rounded-lg border border-[#81b64c]/30 bg-[#81b64c]/10 p-2.5 text-xs leading-relaxed text-[#d9ecbe]">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#95c95e]" />
                  <span>{feedback.bestIdea}</span>
                </div>
              )}

              {feedback.motifTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {feedback.motifTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-[#34312d] px-2 py-0.5 text-[11px] font-medium text-[#c8c3b8]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="mt-1.5 text-sm text-[#a6a29a]">
              Mulai melangkah di papan — saya akan menjelaskan ide taktis & posisional di balik tiap langkahmu.
            </p>
          )}
        </div>
      </div>

      {children && <div className="mt-3 border-t border-white/10 pt-3">{children}</div>}
    </div>
  );
}
