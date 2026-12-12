import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import type { BoardTheme, UserSettings } from '../types/chess';
import {
  clearAiApiKey,
  LLM_PROVIDER_PRESETS,
  loadAiApiKey,
  loadAiConfig,
  saveAiApiKey,
  saveAiConfig,
  testAiConnection,
  type AiCoachConfig,
  type CustomApiFormat,
  type LlmProvider,
} from '../engine/llmCoach';

interface SettingsPageProps {
  settings: UserSettings;
  onUpdateSettings: (next: UserSettings) => void;
  onResetProgress: () => void;
}

const PROVIDER_LIST: LlmProvider[] = ['gemini', 'openai', 'anthropic', 'openrouter', 'groq', 'ollama', 'custom'];

function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#81b64c] focus-visible:ring-offset-2 focus-visible:ring-offset-[#262522] ${
        checked
          ? 'border-[#81b64c] bg-[#81b64c]'
          : 'border-[#54504a] bg-[#1f1e1b]'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200 ${
          checked ? 'translate-x-[22px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  );
}

export function SettingsPage({ settings, onUpdateSettings, onResetProgress }: SettingsPageProps) {
  const [aiCfg, setAiCfg] = useState<AiCoachConfig>(() => loadAiConfig());
  const [apiKey, setApiKey] = useState<string>(() => loadAiApiKey());
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const preset = LLM_PROVIDER_PRESETS[aiCfg.provider];

  const handleSelectProvider = (provider: LlmProvider) => {
    const nextPreset = LLM_PROVIDER_PRESETS[provider];
    const isAlreadyCustom = provider === 'custom' && aiCfg.provider === 'custom';
    const next: AiCoachConfig = {
      ...aiCfg,
      provider,
      model: isAlreadyCustom ? aiCfg.model : nextPreset.defaultModel,
      baseUrl: isAlreadyCustom ? aiCfg.baseUrl : nextPreset.defaultBaseUrl,
      apiFormat: provider === 'custom' ? (aiCfg.apiFormat ?? 'openai') : undefined,
    };
    setAiCfg(next);
    saveAiConfig(next);
    setTestResult(null);
  };

  const handleSaveAi = () => {
    saveAiConfig(aiCfg);
    saveAiApiKey(apiKey, aiCfg.persistKey);
    setSavedNotice(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      savedTimerRef.current = null;
      setSavedNotice(false);
    }, 2000);
  };

  const handleClearKey = () => {
    clearAiApiKey();
    setApiKey('');
    setTestResult(null);
  };

  const handleTest = async () => {
    saveAiConfig(aiCfg);
    saveAiApiKey(apiKey, aiCfg.persistKey);
    setTesting(true);
    setTestResult(null);
    const res = await testAiConnection(aiCfg, apiKey);
    setTestResult(res);
    setTesting(false);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 pb-24 md:p-7">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">Pengaturan</h1>
        <p className="mt-1 text-sm text-[#c4c0b9]">
          Sesuaikan tampilan papan, suara, dan konfigurasi opsional BYOK AI Coach. Semua data tersimpan lokal di browser Anda.
        </p>
      </div>

      {/* Board Theme */}
      <section className="arena-panel space-y-4 rounded-2xl p-5">
        <h2 className="text-base font-extrabold text-white">Tema Papan Catur</h2>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              { id: 'green' as BoardTheme, label: 'Hijau Klasik (Chess.com)', light: '#eeeed2', dark: '#769656' },
              { id: 'wood' as BoardTheme, label: 'Kayu Hangat (Classic Wood)', light: '#f0d9b5', dark: '#b58863' },
            ]
          ).map((t) => {
            const active = settings.boardTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, boardTheme: t.id })}
                className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-[#81b64c] bg-[#2a3521] ring-1 ring-[#81b64c]'
                    : 'border-[#45413c] bg-[#302e2b] hover:bg-[#383531]'
                }`}
              >
                <div className="grid h-10 w-10 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-md ring-1 ring-white/20">
                  <div style={{ backgroundColor: t.light }} />
                  <div style={{ backgroundColor: t.dark }} />
                  <div style={{ backgroundColor: t.dark }} />
                  <div style={{ backgroundColor: t.light }} />
                </div>
                <div className="flex-1 text-xs font-bold text-white">{t.label}</div>
                {active && <Check className="h-4 w-4 text-[#95c95e]" />}
              </button>
            );
          })}
        </div>

        {/* Toggles */}
        <div className="divide-y divide-[#3a3733] border-t border-[#3a3733] pt-2">
          <div className="flex items-center justify-between gap-4 py-3">
            <div className="flex items-center gap-2.5">
              {settings.soundEnabled ? (
                <Volume2 className="h-4 w-4 shrink-0 text-[#95c95e]" />
              ) : (
                <VolumeX className="h-4 w-4 shrink-0 text-[#b5b1a9]" />
              )}
              <div>
                <div className="text-sm font-bold text-white">Suara Bidak & Feedback</div>
                <div className="text-xs text-[#c4c0b9]">Efek audio ringan saat melangkah, makan bidak, dan skak.</div>
              </div>
            </div>
            <ToggleSwitch
              checked={settings.soundEnabled}
              onChange={(checked) => onUpdateSettings({ ...settings, soundEnabled: checked })}
              ariaLabel="Suara Bidak & Feedback"
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <div className="text-sm font-bold text-white">Tampilkan Eval Bar di Mode Coach</div>
              <div className="text-xs text-[#c4c0b9]">Memperlihatkan batang evaluasi keunggulan Stockfish saat latihan.</div>
            </div>
            <ToggleSwitch
              checked={settings.showEvalBarInCoach}
              onChange={(checked) => onUpdateSettings({ ...settings, showEvalBarInCoach: checked })}
              ariaLabel="Tampilkan Eval Bar di Mode Coach"
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <div className="text-sm font-bold text-white">Tampilkan Koordinat Papan (a–h, 1–8)</div>
              <div className="text-xs text-[#c4c0b9]">Membantu pemula menghafal notasi aljabar catur.</div>
            </div>
            <ToggleSwitch
              checked={settings.showCoordinates}
              onChange={(checked) => onUpdateSettings({ ...settings, showCoordinates: checked })}
              ariaLabel="Tampilkan Koordinat Papan"
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <div className="text-sm font-bold text-white">Aktifkan Premove</div>
              <div className="text-xs text-[#c4c0b9]">
                Antrekan langkah Anda saat lawan/bot sedang berpikir (klik kanan atau klik petak kosong untuk membatalkan).
              </div>
            </div>
            <ToggleSwitch
              checked={settings.allowPremove}
              onChange={(checked) => onUpdateSettings({ ...settings, allowPremove: checked })}
              ariaLabel="Aktifkan Premove"
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <div className="text-sm font-bold text-white">Gambar Panah & Sorot Petak (Klik Kanan)</div>
              <div className="text-xs text-[#c4c0b9]">
                Klik kanan petak = sorot, tahan klik kanan & geser = panah (Shift=Hijau, Alt=Biru, Ctrl=Merah). Hapus: drag ulang panah yang sama/sebaliknya, klik kiri papan, atau tekan Esc.
              </div>
            </div>
            <ToggleSwitch
              checked={settings.allowArrows}
              onChange={(checked) => onUpdateSettings({ ...settings, allowArrows: checked })}
              ariaLabel="Gambar Panah & Sorot Petak"
            />
          </div>
        </div>
      </section>

      {/* BYOK AI/LLM Coach Configuration */}
      <section className="arena-panel space-y-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
              <Bot className="h-4 w-4 text-[#38bdf8]" />
              BYOK AI/LLM Coach (Opsional — Grounded Stockfish 19)
            </h2>
            <p className="mt-1 text-xs text-[#c4c0b9]">
              Aktifkan untuk tanya-jawab bebas di Game Review & Live Coach. Setiap jawaban di-ground oleh evaluasi Stockfish 19 agar bebas halusinasi.
            </p>
          </div>
          <div className="inline-flex items-center gap-2.5 rounded-xl border border-[#45413c] bg-[#302e2b] px-3.5 py-2 text-xs font-extrabold text-white">
            <span>{aiCfg.enabled ? 'AI Coach Aktif' : 'AI Coach Nonaktif'}</span>
            <ToggleSwitch
              checked={aiCfg.enabled}
              onChange={(checked) => {
                const next = { ...aiCfg, enabled: checked };
                setAiCfg(next);
                saveAiConfig(next);
              }}
              ariaLabel="Aktifkan AI Coach"
            />
          </div>
        </div>

        {/* Provider Presets */}
        <div>
          <label className="text-xs font-bold text-[#d2cec7]">Pilih Penyedia AI</label>
          <div className="mt-2 flex flex-wrap gap-2">
            {PROVIDER_LIST.map((pid) => {
              const p = LLM_PROVIDER_PRESETS[pid];
              const active = aiCfg.provider === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => handleSelectProvider(pid)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                    active
                      ? 'bg-[#81b64c] text-[#16220a]'
                      : 'border border-[#45413c] bg-[#302e2b] text-[#d2cec7] hover:bg-[#383531] hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs text-[#c4c0b9]">{preset.hint}</p>
        </div>

        {/* Custom Provider extra options */}
        {aiCfg.provider === 'custom' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-[#d2cec7]">
                Nama Provider (Opsional)
              </label>
              <input
                type="text"
                value={aiCfg.customLabel ?? ''}
                onChange={(e) => setAiCfg({ ...aiCfg, customLabel: e.target.value })}
                placeholder="mis. DeepSeek, LM Studio, LiteLLM..."
                className="mt-1 w-full rounded-xl border border-[#45413c] bg-[#1f1e1b] px-3 py-2 text-xs text-white placeholder-[#a8a49c] focus:border-[#81b64c] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[#d2cec7]">Format API</label>
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['openai', 'OpenAI'],
                    ['anthropic', 'Anthropic'],
                    ['gemini', 'Gemini'],
                  ] as [CustomApiFormat, string][]
                ).map(([fmt, label]) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setAiCfg({ ...aiCfg, apiFormat: fmt })}
                    className={`rounded-xl px-2 py-2 text-xs font-extrabold transition ${
                      (aiCfg.apiFormat ?? 'openai') === fmt
                        ? 'bg-[#2a3521] text-[#b4e082] ring-1 ring-[#81b64c]'
                        : 'border border-[#45413c] bg-[#302e2b] text-[#d2cec7] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Model & Base URL */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs font-bold text-[#d2cec7]">Model</label>
            <input
              type="text"
              value={aiCfg.model}
              onChange={(e) => setAiCfg({ ...aiCfg, model: e.target.value })}
              placeholder={aiCfg.provider === 'custom' ? 'mis. deepseek-chat / qwen2.5:14b' : ''}
              className="mt-1 w-full rounded-xl border border-[#45413c] bg-[#1f1e1b] px-3 py-2 text-xs text-white placeholder-[#a8a49c] focus:border-[#81b64c] focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#d2cec7]">Base URL</label>
            <input
              type="text"
              value={aiCfg.baseUrl}
              onChange={(e) => setAiCfg({ ...aiCfg, baseUrl: e.target.value })}
              placeholder={
                aiCfg.provider === 'custom'
                  ? (aiCfg.apiFormat ?? 'openai') === 'gemini'
                    ? 'https://proxy-anda.com/v1beta'
                    : (aiCfg.apiFormat ?? 'openai') === 'anthropic'
                      ? 'https://api.anthropic.com/v1 atau https://proxy-anda.com/v1'
                      : 'https://api.deepseek.com/v1 atau http://localhost:1234/v1'
                  : ''
              }
              className="mt-1 w-full rounded-xl border border-[#45413c] bg-[#1f1e1b] px-3 py-2 text-xs text-white placeholder-[#a8a49c] focus:border-[#81b64c] focus:outline-none"
            />
          </div>
        </div>

        {/* API Key Input */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-bold text-[#d2cec7]">
            <KeyRound className="h-3.5 w-3.5" />
            API Key{' '}
            {preset.requiresKey
              ? '(Wajib)'
              : aiCfg.provider === 'custom'
                ? '(Opsional — isi jika endpoint butuh Bearer/Key)'
                : '(Opsional untuk Ollama Lokal)'}
          </label>
          <div className="mt-1 flex gap-2">
            <div className="relative flex-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  aiCfg.provider === 'custom'
                    ? 'Tempel API key (kosongkan jika tanpa auth)'
                    : preset.requiresKey
                      ? 'Tempel API key Anda di sini...'
                      : 'Kosongkan untuk Ollama lokal'
                }
                className="w-full rounded-xl border border-[#45413c] bg-[#1f1e1b] py-2 pl-3 pr-9 text-xs text-white placeholder-[#a8a49c] focus:border-[#81b64c] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#b5b1a9] hover:text-white"
                title={showKey ? 'Sembunyikan' : 'Tampilkan'}
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            <button
              type="button"
              onClick={handleClearKey}
              className="btn-arena-secondary inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold text-[#d2cec7] hover:text-rose-300"
              title="Hapus API Key"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus Key
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#3a3733] bg-[#262522] px-3 py-2.5 text-xs text-[#d2cec7]">
            <span>
              Simpan key permanen di <code className="font-mono-num text-white">localStorage</code> browser ini (default aman: hanya sesi aktif di <code className="font-mono-num text-white">sessionStorage</code>).
            </span>
            <ToggleSwitch
              checked={aiCfg.persistKey}
              onChange={(nextPersist) => {
                const next = { ...aiCfg, persistKey: nextPersist };
                setAiCfg(next);
                saveAiConfig(next);
                saveAiApiKey(apiKey, nextPersist);
              }}
              ariaLabel="Simpan API key permanen di localStorage"
            />
          </div>
          <div className="mt-2 flex items-start gap-2 rounded-xl bg-[#1f1e1b] p-3 text-xs text-[#c4c0b9]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Key dikirim langsung dari browser ke endpoint penyedia pilihan Anda tanpa server perantara. Jangan simpan permanen di perangkat bersama.
            </span>
          </div>
        </div>

        {/* Save & Test Actions */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleSaveAi}
            className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold"
          >
            <Check className="h-3.5 w-3.5" />
            {savedNotice ? 'Tersimpan!' : 'Simpan Konfigurasi AI'}
          </button>
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTest()}
            className="btn-arena-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold disabled:opacity-40"
          >
            <Wifi className="h-3.5 w-3.5 text-[#95c95e]" />
            {testing ? 'Menguji Koneksi...' : 'Tes Koneksi'}
          </button>
        </div>

        {testResult && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              testResult.ok
                ? 'border-[#81b64c]/50 bg-[#2a3521] text-[#c7eba0]'
                : 'border-rose-500/40 bg-[#362024] text-rose-300'
            }`}
          >
            {testResult.message}
          </div>
        )}
      </section>

      {/* Reset Local Progress */}
      <section className="arena-panel rounded-2xl border-rose-500/30 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-rose-300">Reset Progres Belajar Lokal</h2>
            <p className="text-xs text-[#c4c0b9]">
              Menghapus XP, streak, status pelajaran selesai, dan rating puzzle lokal (riwayat partai tetap aman kecuali dihapus manual).
            </p>
          </div>
          {confirmReset ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-rose-500"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Ya, Hapus Semua
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="btn-arena-secondary rounded-xl px-3.5 py-2 text-xs font-bold"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-extrabold text-rose-300 hover:bg-rose-500/25"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Progres
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
