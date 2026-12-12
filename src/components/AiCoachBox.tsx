import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Send, Settings, Sparkles } from 'lucide-react';
import {
  askByokAiCoach,
  getAiProviderLabel,
  isAiCoachReady,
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
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const { cfg, ready } = useMemo(() => {
    const loadedCfg = loadAiConfig();
    const loadedKey = loadAiApiKey();
    return { cfg: loadedCfg, ready: isAiCoachReady(loadedCfg, loadedKey) };
  }, [context?.fen]);

  // Reset conversation log & cancel in-flight request when position changes
  useEffect(() => {
    abortRef.current?.abort();
    requestIdRef.current += 1;
    setLoading(false);
    setEntries([]);
    setQuestion('');
    return () => {
      abortRef.current?.abort();
    };
  }, [context?.fen]);

  if (!context) return null;

  if (!ready) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#3f3c37] bg-[#262522] px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-[#d2cec7]">
          <Bot className="h-4 w-4 shrink-0 text-[#38bdf8]" />
          <span>
            Ingin tanya jawab bebas (mis. <em>&quot;Kenapa tidak Nf6?&quot;</em>)? Aktifkan{' '}
            <strong className="text-white">AI Coach (BYOK)</strong>.
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-[#a6d973]"
        >
          <Settings className="h-3.5 w-3.5" />
          Atur API Key
        </button>
      </div>
    );
  }

  const handleAsk = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const reqId = ++requestIdRef.current;

    setLoading(true);
    setQuestion('');
    const res = await askByokAiCoach(context, trimmed, { signal: ctrl.signal });
    if (requestIdRef.current !== reqId || ctrl.signal.aborted) return;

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
    <div className="arena-panel space-y-3 rounded-2xl p-4">
      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1.5 font-extrabold text-[#7dd3fc]">
          <Bot className="h-4 w-4" />
          Tanya AI Coach ({getAiProviderLabel(cfg)})
        </span>
        <span className="text-[11px] font-semibold text-[#b5b1a9]">Grounded Stockfish 19</span>
      </div>

      {/* Quick question chips */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => void handleAsk(q)}
            className="rounded-full border border-[#45413c] bg-[#302e2b] px-3 py-1 text-[11px] font-semibold text-[#e2dfd9] transition hover:bg-[#3d3935] disabled:opacity-40"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Q&A thread for current position */}
      {entries.length > 0 && (
        <div className="max-h-48 space-y-2.5 overflow-y-auto rounded-xl bg-[#1f1e1b] p-3 text-xs">
          {entries.map((e, idx) => (
            <div key={idx} className="space-y-1">
              <div className="font-bold text-white">Kamu: {e.question}</div>
              {e.checkedMoveSan && (
                <div className="inline-flex items-center gap-1 rounded-md bg-[#81b64c]/20 px-2 py-0.5 text-[10px] font-bold text-[#a6d973]">
                  <Sparkles className="h-3 w-3" />
                  Stockfish memverifikasi kandidat {e.checkedMoveSan}
                </div>
              )}
              {e.answer && <p className="leading-relaxed text-[#e2dfd9]">{e.answer}</p>}
              {e.error && <p className="text-rose-400">{e.error}</p>}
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
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={loading}
          placeholder='Tanya Coach (mis. "Kenapa tidak Nf6?")...'
          className="flex-1 rounded-xl border border-[#45413c] bg-[#1f1e1b] px-3.5 py-2 text-xs text-white placeholder-[#9e9a92] focus:border-[#81b64c] focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
          {loading ? '...' : 'Kirim'}
        </button>
      </form>
    </div>
  );
}
