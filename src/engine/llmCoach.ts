import { Chess, type PieceSymbol } from 'chess.js';
import type { CoachFeedback, EngineScore, MoveClassification } from '../types/chess';
import { explainMove, uciToSan } from './coachEngine';
import { classifyMove, formatScore } from './moveClassifier';
import { stockfishService } from './stockfishWorker';

export type LlmProvider = 'gemini' | 'openai' | 'openrouter' | 'groq' | 'ollama';

export interface AiCoachConfig {
  provider: LlmProvider;
  model: string;
  baseUrl: string;
  persistKey: boolean;
  enabled: boolean;
}

export interface LlmProviderPreset {
  id: LlmProvider;
  label: string;
  defaultModel: string;
  defaultBaseUrl: string;
  requiresKey: boolean;
  hint: string;
}

export const LLM_PROVIDER_PRESETS: Record<LlmProvider, LlmProviderPreset> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    defaultModel: 'gemini-2.5-flash',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    requiresKey: true,
    hint: 'Mendukung panggilan langsung dari browser (CORS-friendly) dengan Gemini API Key.',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    defaultBaseUrl: 'https://api.openai.com/v1',
    requiresKey: true,
    hint: 'Menggunakan endpoint OpenAI Chat Completions.',
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    defaultModel: 'google/gemini-2.5-flash',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    requiresKey: true,
    hint: 'Akses banyak model (Gemini, Claude, Llama, DeepSeek) lewat 1 key OpenRouter.',
  },
  groq: {
    id: 'groq',
    label: 'Groq',
    defaultModel: 'llama-3.3-70b-versatile',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    requiresKey: true,
    hint: 'Inferensi super cepat memakai API OpenAI-compatible milik Groq.',
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama Lokal',
    defaultModel: 'llama3.2',
    defaultBaseUrl: 'http://localhost:11434/v1',
    requiresKey: false,
    hint: '100% lokal tanpa biaya! Pastikan Ollama aktif dengan OLLAMA_ORIGINS=* jika diakses dari browser.',
  },
};

const CFG_KEY = 'caturcoach_ai_cfg_v1';
const SESSION_SECRET_KEY = 'caturcoach_ai_key_session';
const LOCAL_SECRET_KEY = 'caturcoach_ai_key_local';

export function createDefaultAiConfig(): AiCoachConfig {
  return {
    provider: 'gemini',
    model: LLM_PROVIDER_PRESETS.gemini.defaultModel,
    baseUrl: LLM_PROVIDER_PRESETS.gemini.defaultBaseUrl,
    persistKey: false,
    enabled: false,
  };
}

export function loadAiConfig(): AiCoachConfig {
  const def = createDefaultAiConfig();
  try {
    if (typeof localStorage === 'undefined') return def;
    const raw = localStorage.getItem(CFG_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<AiCoachConfig>;
    const provider: LlmProvider =
      parsed.provider && parsed.provider in LLM_PROVIDER_PRESETS ? parsed.provider : def.provider;
    const preset = LLM_PROVIDER_PRESETS[provider];
    return {
      provider,
      model: parsed.model || preset.defaultModel,
      baseUrl: parsed.baseUrl || preset.defaultBaseUrl,
      persistKey: Boolean(parsed.persistKey),
      enabled: Boolean(parsed.enabled),
    };
  } catch {
    return def;
  }
}

export function saveAiConfig(cfg: AiCoachConfig): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
    }
  } catch {
    // ignore quota errors
  }
}

export function loadAiApiKey(): string {
  try {
    if (typeof sessionStorage !== 'undefined') {
      const s = sessionStorage.getItem(SESSION_SECRET_KEY);
      if (s) return s;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(LOCAL_SECRET_KEY) ?? '';
    }
  } catch {
    // ignore
  }
  return '';
}

export function saveAiApiKey(key: string, persist: boolean): void {
  const clean = key.trim();
  try {
    if (persist) {
      if (typeof localStorage !== 'undefined') {
        if (clean) localStorage.setItem(LOCAL_SECRET_KEY, clean);
        else localStorage.removeItem(LOCAL_SECRET_KEY);
      }
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(SESSION_SECRET_KEY);
      }
    } else {
      if (typeof sessionStorage !== 'undefined') {
        if (clean) sessionStorage.setItem(SESSION_SECRET_KEY, clean);
        else sessionStorage.removeItem(SESSION_SECRET_KEY);
      }
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(LOCAL_SECRET_KEY);
      }
    }
  } catch {
    // ignore
  }
}

export function clearAiApiKey(): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(SESSION_SECRET_KEY);
    if (typeof localStorage !== 'undefined') localStorage.removeItem(LOCAL_SECRET_KEY);
  } catch {
    // ignore
  }
}

export function isAiCoachReady(cfg: AiCoachConfig, apiKey: string): boolean {
  if (!cfg.enabled) return false;
  const preset = LLM_PROVIDER_PRESETS[cfg.provider];
  return !preset.requiresKey || apiKey.trim().length > 0;
}

export interface AiCoachContext {
  fen: string;
  /** Position right before the analyzed move (used to verify candidate alternative moves!). */
  fenBefore?: string;
  playedSan?: string;
  classification?: MoveClassification;
  evalBefore?: EngineScore;
  evalAfter?: EngineScore;
  bestMoveUci?: string;
  bestMoveSan?: string;
  pvUci?: string[];
  deterministicFeedback?: CoachFeedback | null;
}

export interface CandidateMoveCheck {
  san: string;
  uci: string;
  evalAfter: EngineScore;
  bestReplySan?: string;
  summary: string;
}

/**
 * Extracts a legal chess move (SAN like "Nf6", "Bxf7+", "O-O", or UCI like "e2e4")
 * mentioned in the user's free-form question so Stockfish can verify it BEFORE calling the LLM.
 */
export function extractCandidateMove(
  fen: string,
  question: string,
): { uci: string; san: string } | null {
  let legalMoves;
  try {
    legalMoves = new Chess(fen).moves({ verbose: true });
  } catch {
    return null;
  }
  if (legalMoves.length === 0) return null;

  const tokens = question
    .split(/\s+/)
    .map((t) => t.replace(/^[^a-zA-Z0-9O]+|[^a-zA-Z0-9=+#]+$/g, ''))
    .filter((t) => t.length >= 2 && t.length <= 7);

  for (const raw of tokens) {
    const cleaned = raw.replace(/[+#!?]+$/g, '');
    // 1. Exact SAN match (case-sensitive so "B" isn't confused with "b" file, castling 0-0 -> O-O)
    const normalizedCastle = cleaned.replace(/^0-0-0$/, 'O-O-O').replace(/^0-0$/, 'O-O');
    const sanMatch = legalMoves.find((m) => m.san.replace(/[+#]/g, '') === normalizedCastle);
    if (sanMatch) {
      return {
        uci: `${sanMatch.from}${sanMatch.to}${sanMatch.promotion ?? ''}`,
        san: sanMatch.san,
      };
    }

    // 2. Exact UCI match (e.g. "e2e4", "e7e8q")
    const lower = cleaned.toLowerCase();
    if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(lower)) {
      const uciMatch = legalMoves.find(
        (m) => `${m.from}${m.to}${m.promotion ?? ''}` === lower,
      );
      if (uciMatch) {
        return { uci: lower, san: uciMatch.san };
      }
    }
  }
  return null;
}

function pvUciToSan(fen: string, pvUci: string[] = []): string {
  if (!pvUci.length) return '-';
  try {
    const c = new Chess(fen);
    const out: string[] = [];
    for (const u of pvUci.slice(0, 5)) {
      const m = c.move({
        from: u.slice(0, 2),
        to: u.slice(2, 4),
        promotion: u[4] as PieceSymbol | undefined,
      });
      if (!m) break;
      out.push(m.san);
    }
    return out.length > 0 ? out.join(' ') : '-';
  } catch {
    return pvUci.slice(0, 5).join(' ');
  }
}

export function buildGroundedPrompts(
  ctx: AiCoachContext,
  question: string,
  candidate?: CandidateMoveCheck,
): { systemPrompt: string; userPrompt: string } {
  const systemPrompt = [
    'Kamu adalah Coach Catur profesional yang ramah dan mengajar dalam Bahasa Indonesia sambil menggunakan istilah catur internasional populer (Fork, Pin, Skewer, Outpost, Blunder, Endgame, dll).',
    'ATURAN ANTI-HALUSINASI WAJIB:',
    '1. DILARANG KERAS mengarang langkah catur atau variasi di luar fakta papan, PV Stockfish, atau hasil cek Stockfish yang diberikan.',
    '2. Jelaskan KONSEP dan IDE strategis/taktisnya secara ringkas (maksimal 3–5 kalimat jelas).',
    '3. Jika pengguna menanyakan variasi lain yang belum dianalisis di data, arahkan pengguna menggeser bidak langsung di papan What-If agar Stockfish mengevaluasinya dulu.',
  ].join('\n');

  const pvFen = ctx.fenBefore ?? ctx.fen;
  const pvText = pvUciToSan(pvFen, ctx.pvUci);

  const factLines = [
    `FEN aktif: ${ctx.fen}`,
    ctx.playedSan ? `Langkah dimainkan: ${ctx.playedSan} (${ctx.classification ?? 'evaluated'})` : '',
    ctx.evalBefore ? `Evaluasi sebelum: ${formatScore(ctx.evalBefore)}` : '',
    ctx.evalAfter ? `Evaluasi sesudah: ${formatScore(ctx.evalAfter)}` : '',
    ctx.bestMoveSan || ctx.bestMoveUci
      ? `Langkah terbaik Stockfish: ${ctx.bestMoveSan ?? ctx.bestMoveUci}`
      : '',
    pvText !== '-' ? `Garis utama Stockfish (PV): ${pvText}` : '',
    ctx.deterministicFeedback
      ? `Analisis Coach Deterministik: ${ctx.deterministicFeedback.headline} — ${ctx.deterministicFeedback.explanation} [Motif: ${ctx.deterministicFeedback.motifTags.join(', ') || '-'}]`
      : '',
  ].filter(Boolean);

  if (candidate) {
    factLines.push(
      `HASIL VERIFIKASI STOCKFISH UNTUK LANGKAH KANDIDAT PENGGUNA (${candidate.san}):`,
      `- Evaluasi setelah ${candidate.san}: ${formatScore(candidate.evalAfter)}`,
      candidate.bestReplySan ? `- Balasan terbaik lawan: ${candidate.bestReplySan}` : '',
      `- Ringkasan deterministik: ${candidate.summary}`,
    );
  }

  const userPrompt = `Data Posisi Terverifikasi:\n${factLines.join('\n')}\n\nPertanyaan pengguna: "${question.trim()}"`;
  return { systemPrompt, userPrompt };
}

async function callProviderRaw(
  cfg: AiCoachConfig,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  timeoutMs = 15000,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const cleanBase = cfg.baseUrl.replace(/\/+$/, '');
    if (cfg.provider === 'gemini') {
      const url = `${cleanBase}/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 360 },
        }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 140) || res.statusText}`);
      }
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) throw new Error('Respons Gemini kosong.');
      return text;
    }

    // OpenAI-compatible (OpenAI, OpenRouter, Groq, Ollama)
    const url = `${cleanBase}/chat/completions`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim() || 'ollama'}`,
    };
    const res = await fetch(url, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.3,
        max_tokens: 360,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 140) || res.statusText}`);
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('Respons AI kosong.');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export interface AskAiCoachResult {
  ok: boolean;
  answer?: string;
  checkedMoveSan?: string;
  error?: string;
}

/**
 * Answers a user question using their configured BYOK LLM, strictly grounded in Stockfish + board facts.
 * If the user asks "Why not [legal move X]?", evaluates X with Stockfish BEFORE calling the LLM.
 */
export async function askByokAiCoach(
  ctx: AiCoachContext,
  question: string,
  override?: { config?: AiCoachConfig; apiKey?: string; skipStockfishCheck?: boolean },
): Promise<AskAiCoachResult> {
  const cfg = override?.config ?? loadAiConfig();
  const apiKey = override?.apiKey ?? loadAiApiKey();

  if (!isAiCoachReady(cfg, apiKey)) {
    return {
      ok: false,
      error: 'AI Coach (BYOK) belum diaktifkan atau API key belum diisi. Atur di menu Pengaturan.',
    };
  }

  let candidateCheck: CandidateMoveCheck | undefined;
  const checkFen = ctx.fenBefore ?? ctx.fen;
  if (!override?.skipStockfishCheck) {
    const candidate = extractCandidateMove(checkFen, question);
    if (candidate && candidate.uci !== ctx.bestMoveUci) {
      try {
        const c = new Chess(checkFen);
        const moverColor = c.turn();
        const m = c.move({
          from: candidate.uci.slice(0, 2),
          to: candidate.uci.slice(2, 4),
          promotion: candidate.uci[4] as PieceSymbol | undefined,
        });
        if (m) {
          const fenAfterCand = c.fen();
          const afterRes = await stockfishService.analyzePosition(fenAfterCand, {
            depth: 11,
            movetimeMs: 220,
          });
          const evalBefore = ctx.evalBefore ?? { type: 'cp', value: 0 };
          const { classification } = classifyMove({
            color: moverColor,
            evalBefore,
            evalAfter: afterRes.topScore,
            isBook: false,
            isEngineBest: false,
          });
          const fb = explainMove({
            ply: 20,
            fenBefore: checkFen,
            fenAfter: fenAfterCand,
            playedUci: candidate.uci,
            playedSan: m.san,
            color: moverColor,
            classification,
            evalBefore,
            evalAfter: afterRes.topScore,
            bestMoveUci: ctx.bestMoveUci,
          });
          candidateCheck = {
            san: m.san,
            uci: candidate.uci,
            evalAfter: afterRes.topScore,
            bestReplySan: afterRes.bestMove ? uciToSan(fenAfterCand, afterRes.bestMove) : undefined,
            summary: `${fb.headline}: ${fb.explanation}`,
          };
        }
      } catch {
        // Proceed with base grounding if worker isn't available
      }
    }
  }

  const { systemPrompt, userPrompt } = buildGroundedPrompts(ctx, question, candidateCheck);
  try {
    const answer = await callProviderRaw(cfg, apiKey, systemPrompt, userPrompt);
    return { ok: true, answer, checkedMoveSan: candidateCheck?.san };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isNetwork = /failed to fetch|networkerror|abort/i.test(msg);
    return {
      ok: false,
      error: isNetwork
        ? `Gagal terhubung ke ${LLM_PROVIDER_PRESETS[cfg.provider].label} (cek internet, CORS browser, atau pastikan Ollama lokal berjalan). Coach deterministik tetap aktif di atas.`
        : `Gagal memanggil AI Coach: ${msg}`,
    };
  }
}

export async function testAiConnection(
  cfg: AiCoachConfig,
  apiKey: string,
): Promise<{ ok: boolean; message: string }> {
  const preset = LLM_PROVIDER_PRESETS[cfg.provider];
  if (preset.requiresKey && !apiKey.trim()) {
    return { ok: false, message: 'Masukkan API key terlebih dahulu sebelum tes koneksi.' };
  }
  try {
    const reply = await callProviderRaw(
      cfg,
      apiKey,
      'Jawab sangat singkat dalam 1 kalimat Bahasa Indonesia.',
      'Konfirmasi bahwa kamu siap menjadi Coach Catur.',
      12000,
    );
    return { ok: true, message: `Terhubung! Balasan: "${reply.slice(0, 120)}"` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: `Koneksi gagal (${msg}). Jika memakai Ollama, pastikan OLLAMA_ORIGINS=* aktif; jika memakai API cloud, cek API key & dukungan CORS browser.`,
    };
  }
}
