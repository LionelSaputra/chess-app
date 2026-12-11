import { useEffect, useState } from 'react';
import { Bot, Send, Settings, Sparkles } from 'lucide-react';
import {
  askByokAiCoach,
  isAiCoachReady,
  LLM_PROVIDER_PRESETS,
  loadAiApiKey,
  loadAiConfig,
  type AiCoachContext,
} from '../engine/llmCoach';

interface AiCoachBoxProps {
  context: AiCoachContext | null;
  onOpenSettings: () => void;
}

interface ChatEntry {
  question: string;
  answer?: string;
  checkedMoveSan?: string;
  error?: string;
}

const QUICK_QUESTIONS = [
  'Kenapa langkah terbaik lebih kuat?',
  'Apa rencana jangka panjang di sini?',
  'Apa ancaman utama lawan?',
];

export function AiCoachBox({ context, onOpenSettings }: AiCoachBoxProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState<ChatEntry[]>([]);

  const cfg = loadAiConfig();
  const apiKey = loadAiApiKey();
  const ready = isAiCoachReady(cfg, apiKey);

  // Reset conversation log cleanly when position changes
  useEffect(() => {
    setEntries([]);
    setQuestion('');
  }, [context?.fen]);

  if (!context) return null;

  if (!ready) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#1f1d1a] px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-[#b8b3a8]">
          <Bot className="h-4 w-4 shrink-0 text-[#95c95e]" />
          <span>
            Ingin tanya jawab bebas (mis. <em>"Kenapa tidak Nf6?"</em>)? Aktifkan{' '}
            <strong className="text-[#f0ece4]">AI Coach (BYOK)</strong>.
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1 rounded-lg bg-[#2e2b27] px-2.5 py-1.5 text-[11px] font-bold text-[#a6d973] ring-1 ring-[#81b64c]/40 hover:bg-[#3a3631]"
        >
          <Settings className="h-3 w-3" />
          Atur API Key
        </button>
      </div>
    );
  }

  const handleAsk = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setQuestion('');
    const res = await askByokAiCoach(context, trimmed);
    setEntries((prev) => [
      ...prev,
      {
        question: trimmed,
        answer: res.answer,
        checkedMoveSan: res.checkedMoveSan,
        error: res.error,
      },
    ]);
    setLoading(false);
  };

  return (
    <div className="rounded-xl border border-[#81b64c]/30 bg-[#1f1d1a] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#a6d973]">
          <Bot className="h-4 w-4" />
          Tanya AI Coach ({LLM_PROVIDER_PRESETS[cfg.provider].label})
        </span>
        <span className="text-[10px] text-[#9c978d]">Grounded Stockfish 19</span>
      </div>

      {/* Quick question chips */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => void handleAsk(q)}
            className="rounded-full bg-[#2b2824] px-2.5 py-1 text-[11px] text-[#d6d1c7] ring-1 ring-white/10 transition hover:bg-[#38342f] disabled:opacity-40"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Q&A thread for current position */}
      {entries.length > 0 && (
        <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg bg-[#161512] p-2.5 text-xs">
          {entries.map((e, idx) => (
            <div key={idx} className="space-y-1">
              <div className="font-semibold text-[#f0ece4]">Kamu: {e.question}</div>
              {e.checkedMoveSan && (
                <div className="inline-flex items-center gap-1 rounded bg-[#81b64c]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#95c95e]">
                  <Sparkles className="h-3 w-3" />
                  Stockfish memverifikasi kandidat {e.checkedMoveSan}
                </div>
              )}
              {e.answer && <p className="leading-relaxed text-[#d6d1c7]">{e.answer}</p>}
              {e.error && <p className="text-red-400">{e.error}</p>}
            </div>
          ))}
        </div>
      )}

      {/* Free-form input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleAsk(question);
        }}
        className="flex gap-1.5"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={loading}
          placeholder='Tanya Coach (mis. "Kenapa tidak Nf6?")...'
          className="flex-1 rounded-lg border border-white/10 bg-[#161512] px-3 py-1.5 text-xs text-[#f0ece4] placeholder-[#7c7870] focus:border-[#81b64c] focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="inline-flex items-center gap-1 rounded-lg bg-[#81b64c] px-3 py-1.5 text-xs font-extrabold text-[#161512] hover:bg-[#95c95e] disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
          {loading ? '...' : 'Kirim'}
        </button>
      </form>
    </div>
  );
}
