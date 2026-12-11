import { Bot, Check, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { BoardTheme, UserSettings } from '../types/chess';

interface SettingsPageProps {
  settings: UserSettings;
  onUpdateSettings: (next: UserSettings) => void;
  onResetProgress: () => void;
}

export function SettingsPage({ settings, onUpdateSettings, onResetProgress }: SettingsPageProps) {
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 pb-20 md:p-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#f0ece4]">Pengaturan</h1>
        <p className="mt-1 text-sm text-[#a6a29a]">
          Sesuaikan tampilan papan, suara, dan preferensi latihan. Semua data tersimpan lokal di browser Anda.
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

      {/* Phase 2 Preview: BYOK AI Coach */}
      <section className="rounded-xl border border-white/10 bg-[#262421] p-5">
        <div className="flex items-center gap-2 text-sm font-bold text-[#f0ece4]">
          <Bot className="h-4 w-4 text-[#95c95e]" />
          AI/LLM Coach (BYOK — Segera di Fase 2)
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[#b2ada3]">
          Saat ini <strong>Coach Deterministik Lokal</strong> aktif secara otomatis (gratis, instan, offline, dan terjamin tanpa halusinasi karena di-ground langsung ke Stockfish 19). Pada Fase 2, Anda dapat menambahkan API key pribadi (Gemini / OpenAI-compatible / Ollama lokal) di sini untuk mode tanya-jawab bebas.
        </p>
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
