import { useState } from 'react';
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
  type LlmProvider,
} from '../engine/llmCoach';

interface SettingsPageProps {
  settings: UserSettings;
  onUpdateSettings: (next: UserSettings) => void;
  onResetProgress: () => void;
}

const PROVIDER_LIST: LlmProvider[] = ['gemini', 'openai', 'openrouter', 'groq', 'ollama'];

export function SettingsPage({ settings, onUpdateSettings, onResetProgress }: SettingsPageProps) {
  const [aiCfg, setAiCfg] = useState<AiCoachConfig>(() => loadAiConfig());
  const [apiKey, setApiKey] = useState<string>(() => loadAiApiKey());
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const preset = LLM_PROVIDER_PRESETS[aiCfg.provider];

  const handleSelectProvider = (provider: LlmProvider) => {
    const nextPreset = LLM_PROVIDER_PRESETS[provider];
    const next: AiCoachConfig = {
      ...aiCfg,
      provider,
      model: nextPreset.defaultModel,
      baseUrl: nextPreset.defaultBaseUrl,
    };
    setAiCfg(next);
    saveAiConfig(next);
    setTestResult(null);
  };

  const handleSaveAi = () => {
    saveAiConfig(aiCfg);
    saveAiApiKey(apiKey, aiCfg.persistKey);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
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
    <div className="mx-auto max-w-3xl space-y-6 p-4 pb-20 md:p-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#f0ece4]">Pengaturan</h1>
        <p className="mt-1 text-sm text-[#a6a29a]">
          Sesuaikan tampilan papan, suara, dan konfigurasi opsional BYOK AI Coach. Semua data tersimpan lokal di browser Anda.
        </p>
      </div>

      {/* Board Theme */}
      <section className="rounded-xl border border-white/10 bg-[#262421] p-5 space-y-4">
        <h2 className="text-sm font-bold text-[#f0ece4]">Tema Papan Catur</h2>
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
                  active ? 'border-[#81b64c] bg-[#81b64c]/15' : 'border-white/10 bg-[#1c1a17] hover:border-white/25'
                }`}
              >
                <div className="grid h-10 w-10 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-md ring-1 ring-white/20">
                  <div style={{ backgroundColor: t.light }} />
                  <div style={{ backgroundColor: t.dark }} />
                  <div style={{ backgroundColor: t.dark }} />
                  <div style={{ backgroundColor: t.light }} />
                </div>
                <div className="flex-1 text-xs font-semibold text-[#f0ece4]">{t.label}</div>
                {active && <Check className="h-4 w-4 text-[#95c95e]" />}
              </button>
            );
          })}
        </div>

        {/* Toggles */}
        <div className="space-y-2.5 border-t border-white/10 pt-4">
          <label className="flex cursor-pointer items-center justify-between rounded-lg bg-[#1c1a17] px-4 py-3">
            <div className="flex items-center gap-2.5">
              {settings.soundEnabled ? (
                <Volume2 className="h-4 w-4 text-[#95c95e]" />
              ) : (
                <VolumeX className="h-4 w-4 text-[#8b867d]" />
              )}
              <div>
                <div className="text-sm font-semibold text-[#f0ece4]">Suara Bidak & Feedback</div>
                <div className="text-xs text-[#a6a29a]">Efek audio ringan saat melangkah, makan bidak, dan skak.</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => onUpdateSettings({ ...settings, soundEnabled: e.target.checked })}
              className="h-4 w-4 accent-[#81b64c]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-lg bg-[#1c1a17] px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-[#f0ece4]">Tampilkan Eval Bar di Mode Coach</div>
              <div className="text-xs text-[#a6a29a]">Memperlihatkan batang evaluasi keunggulan Stockfish saat latihan.</div>
            </div>
            <input
              type="checkbox"
              checked={settings.showEvalBarInCoach}
              onChange={(e) => onUpdateSettings({ ...settings, showEvalBarInCoach: e.target.checked })}
              className="h-4 w-4 accent-[#81b64c]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-lg bg-[#1c1a17] px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-[#f0ece4]">Tampilkan Koordinat Papan (a–h, 1–8)</div>
              <div className="text-xs text-[#a6a29a]">Membantu pemula menghafal notasi aljabar catur.</div>
            </div>
            <input
              type="checkbox"
              checked={settings.showCoordinates}
              onChange={(e) => onUpdateSettings({ ...settings, showCoordinates: e.target.checked })}
              className="h-4 w-4 accent-[#81b64c]"
            />
          </label>
        </div>
      </section>

      {/* BYOK AI/LLM Coach Configuration */}
      <section className="rounded-xl border border-[#81b64c]/30 bg-[#262421] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-[#f0ece4]">
              <Bot className="h-4 w-4 text-[#95c95e]" />
              BYOK AI/LLM Coach (Opsional — Grounded Stockfish 19)
            </div>
            <p className="mt-1 text-xs text-[#b2ada3]">
              Aktifkan untuk tanya-jawab bebas di Game Review & Live Coach. Setiap jawaban di-ground oleh evaluasi Stockfish 19 agar bebas halusinasi.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#1c1a17] px-3 py-2 text-xs font-bold text-[#f0ece4]">
            <input
              type="checkbox"
              checked={aiCfg.enabled}
              onChange={(e) => {
                const next = { ...aiCfg, enabled: e.target.checked };
                setAiCfg(next);
                saveAiConfig(next);
              }}
              className="h-4 w-4 accent-[#81b64c]"
            />
            Aktifkan AI Coach
          </label>
        </div>

        {/* Provider Presets */}
        <div>
          <label className="text-xs font-semibold text-[#a6a29a]">Pilih Penyedia AI</label>
          <div className="mt-2 flex flex-wrap gap-2">
            {PROVIDER_LIST.map((pid) => {
              const p = LLM_PROVIDER_PRESETS[pid];
              const active = aiCfg.provider === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => handleSelectProvider(pid)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-[#81b64c] text-[#161512]'
                      : 'bg-[#1c1a17] text-[#c7c2b8] ring-1 ring-white/10 hover:bg-[#312e2b]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-[#9c978d]">{preset.hint}</p>
        </div>

        {/* Model & Base URL */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs font-semibold text-[#a6a29a]">Model</label>
            <input
              type="text"
              value={aiCfg.model}
              onChange={(e) => setAiCfg({ ...aiCfg, model: e.target.value })}
              className="mt-1 w-full rounded-lg border border-white/10 bg-[#161512] px-3 py-2 text-xs text-[#f0ece4] focus:border-[#81b64c] focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#a6a29a]">Base URL</label>
            <input
              type="text"
              value={aiCfg.baseUrl}
              onChange={(e) => setAiCfg({ ...aiCfg, baseUrl: e.target.value })}
              className="mt-1 w-full rounded-lg border border-white/10 bg-[#161512] px-3 py-2 text-xs text-[#f0ece4] focus:border-[#81b64c] focus:outline-none"
            />
          </div>
        </div>

        {/* API Key Input */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[#a6a29a]">
            <KeyRound className="h-3.5 w-3.5" />
            API Key {preset.requiresKey ? '(Wajib)' : '(Opsional untuk Ollama Lokal)'}
          </label>
          <div className="mt-1 flex gap-2">
            <div className="relative flex-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={preset.requiresKey ? 'Tempel API key Anda di sini...' : 'Kosongkan untuk Ollama lokal'}
                className="w-full rounded-lg border border-white/10 bg-[#161512] py-2 pl-3 pr-9 text-xs text-[#f0ece4] focus:border-[#81b64c] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8b867d] hover:text-[#f0ece4]"
                title={showKey ? 'Sembunyikan' : 'Tampilkan'}
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            <button
              type="button"
              onClick={handleClearKey}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#1c1a17] px-3 py-2 text-xs font-semibold text-[#c7c2b8] hover:border-red-500/40 hover:text-red-400"
              title="Hapus API Key"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus Key
            </button>
          </div>

          <label className="mt-2.5 flex cursor-pointer items-start gap-2 text-[11px] text-[#b8b3a8]">
            <input
              type="checkbox"
              checked={aiCfg.persistKey}
              onChange={(e) => setAiCfg({ ...aiCfg, persistKey: e.target.checked })}
              className="mt-0.5 h-3.5 w-3.5 accent-[#81b64c]"
            />
            <span>
              Simpan key permanen di <code className="text-[#f0ece4]">localStorage</code> browser ini (default aman: hanya sesi aktif di <code className="text-[#f0ece4]">sessionStorage</code>).
            </span>
          </label>
          <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-[#1c1a17] p-2.5 text-[11px] text-[#9c978d]">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              Key dikirim langsung dari browser ke endpoint penyedia pilihan Anda tanpa server perantara. Jangan simpan permanen di perangkat bersama.
            </span>
          </div>
        </div>

        {/* Save & Test Actions */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleSaveAi}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-4 py-2 text-xs font-extrabold text-[#161512] hover:bg-[#95c95e]"
          >
            <Check className="h-3.5 w-3.5" />
            {savedNotice ? 'Tersimpan!' : 'Simpan Konfigurasi AI'}
          </button>
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTest()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#34312d] px-3.5 py-2 text-xs font-bold text-[#f0ece4] hover:bg-[#413d38] disabled:opacity-40"
          >
            <Wifi className="h-3.5 w-3.5 text-[#95c95e]" />
            {testing ? 'Menguji Koneksi...' : 'Tes Koneksi'}
          </button>
        </div>

        {testResult && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs ${
              testResult.ok
                ? 'border-[#81b64c]/40 bg-[#81b64c]/15 text-[#c7eba0]'
                : 'border-red-500/40 bg-red-500/10 text-red-300'
            }`}
          >
            {testResult.message}
          </div>
        )}
      </section>

      {/* Reset Local Progress */}
      <section className="rounded-xl border border-red-500/20 bg-[#262421] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-red-400">Reset Progres Belajar Lokal</h2>
            <p className="text-xs text-[#a6a29a]">
              Menghapus XP, streak, status pelajaran selesai, dan rating puzzle lokal (riwayat partai tetap aman kecuali dihapus manual).
            </p>
          </div>
          <button
            type="button"
            onClick={onResetProgress}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-400 hover:bg-red-500/20"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Progres
          </button>
        </div>
      </section>
    </div>
  );
}
