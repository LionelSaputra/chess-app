import { Shield, Sparkles, Swords } from 'lucide-react';
import type { BotProfile, PlayMode, UserProgress } from '../types/chess';
import { BOT_PROFILES } from '../data/bots';

export type TimePreset = 'none' | '10+0' | '15+10';

export const TIME_PRESETS: Record<TimePreset, { label: string; seconds: number; inc: number }> = {
  none: { label: 'Tanpa Batas', seconds: 0, inc: 0 },
  '10+0': { label: '10 Menit', seconds: 600, inc: 0 },
  '15+10': { label: '15+10', seconds: 900, inc: 10 },
};

interface BotLobbyProps {
  selectedBot: BotProfile;
  mode: PlayMode;
  colorChoice: 'w' | 'b' | 'random';
  timePreset: TimePreset;
  progress: UserProgress;
  onSelectBot: (bot: BotProfile) => void;
  onSelectMode: (mode: PlayMode) => void;
  onSelectColor: (color: 'w' | 'b' | 'random') => void;
  onSelectTimePreset: (preset: TimePreset) => void;
  onStartGame: () => void;
}

export function BotLobby({
  selectedBot,
  mode,
  colorChoice,
  timePreset,
  progress,
  onSelectBot,
  onSelectMode,
  onSelectColor,
  onSelectTimePreset,
  onStartGame,
}: BotLobbyProps) {
  return (
    <div className="mx-auto max-w-[1160px] space-y-6 p-4 pb-24 md:p-7">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">
          Main vs Bot
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#c4c0b9]">
          Pilih karakter Bot dari Pemula hingga Grandmaster, lalu tentukan apakah ingin dibimbing langsung oleh Coach atau bermain murni di Mode Challenge.
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
        {/* Bot Selector */}
        <div className="space-y-3">
          <h2 className="text-sm font-extrabold text-[#e5e2dc]">Pilih Karakter Bot (7 Level)</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {BOT_PROFILES.map((bot) => {
              const selected = selectedBot.id === bot.id;
              const rec = progress.botRecords[bot.id];
              return (
                <button
                  key={bot.id}
                  type="button"
                  onClick={() => onSelectBot(bot)}
                  className={`flex items-start gap-3.5 rounded-2xl border p-4 text-left transition ${
                    selected
                      ? 'border-[#81b64c] bg-[#2a3521] shadow-[0_6px_18px_rgba(0,0,0,0.28)] ring-1 ring-[#81b64c]'
                      : 'border-[#45413c] border-b-[3px] border-b-[#1e1d1b] bg-[#262522] hover:border-[#5e5952] hover:bg-[#2c2a27]'
                  }`}
                >
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-sm font-black text-white shadow ${bot.accentClass}`}
                  >
                    {bot.avatarText}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-extrabold text-white">{bot.name}</span>
                      <span className="font-mono-num rounded-lg bg-[#1f1e1b] px-2 py-0.5 text-xs font-extrabold text-[#95c95e]">
                        {bot.elo}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[#d2cec7]">
                      {bot.title} • {bot.styleTag}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#b5b1a9]">
                      {bot.bio}
                    </p>
                    {rec && (
                      <div className="font-mono-num mt-2 text-[11px] font-bold text-[#c4c0b9]">
                        Rekor: <span className="text-[#95c95e]">{rec.wins}M</span> / {rec.draws}S /{' '}
                        <span className="text-rose-400">{rec.losses}K</span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Match Configuration */}
        <div className="arena-panel space-y-5 rounded-2xl p-5">
          <div className="flex items-center gap-3 border-b border-[#3a3733] pb-4">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-sm font-black text-white shadow ${selectedBot.accentClass}`}
            >
              {selectedBot.avatarText}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Lawan {selectedBot.name}{' '}
                <span className="font-mono-num text-sm text-[#95c95e]">({selectedBot.elo})</span>
              </h2>
              <div className="text-xs text-[#c4c0b9]">{selectedBot.title}</div>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-[#d2cec7]">Mode Bermain</label>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onSelectMode('coach')}
                className={`rounded-xl border p-3 text-left text-xs transition ${
                  mode === 'coach'
                    ? 'border-[#81b64c] bg-[#2a3521] text-white ring-1 ring-[#81b64c]'
                    : 'border-[#45413c] bg-[#302e2b] text-[#c4c0b9] hover:bg-[#383531]'
                }`}
              >
                <div className="flex items-center gap-1.5 font-extrabold">
                  <Sparkles className="h-3.5 w-3.5 text-[#95c95e]" />
                  Mode Coach
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#c4c0b9]">
                  Komentar ide live, Hint, peringatan blunder & Coba Lagi.
                </p>
              </button>
              <button
                type="button"
                onClick={() => onSelectMode('challenge')}
                className={`rounded-xl border p-3 text-left text-xs transition ${
                  mode === 'challenge'
                    ? 'border-amber-400 bg-amber-500/20 text-white ring-1 ring-amber-400'
                    : 'border-[#45413c] bg-[#302e2b] text-[#c4c0b9] hover:bg-[#383531]'
                }`}
              >
                <div className="flex items-center gap-1.5 font-extrabold">
                  <Shield className="h-3.5 w-3.5 text-amber-400" />
                  Challenge
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#c4c0b9]">
                  Murni tanpa bantuan, hitung rating, review setelah selesai.
                </p>
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-[#d2cec7]">Main Sebagai</label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(
                [
                  ['w', 'Putih'],
                  ['random', 'Acak'],
                  ['b', 'Hitam'],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onSelectColor(val)}
                  className={`rounded-xl border py-2.5 text-xs font-extrabold transition ${
                    colorChoice === val
                      ? 'border-[#81b64c] bg-[#2a3521] text-white'
                      : 'border-[#45413c] bg-[#302e2b] text-[#c4c0b9] hover:bg-[#383531]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-[#d2cec7]">Kontrol Waktu</label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(['none', '10+0', '15+10'] as TimePreset[]).map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => onSelectTimePreset(tp)}
                  className={`rounded-xl border py-2.5 text-xs font-extrabold transition ${
                    timePreset === tp
                      ? 'border-[#81b64c] bg-[#2a3521] text-white'
                      : 'border-[#45413c] bg-[#302e2b] text-[#c4c0b9] hover:bg-[#383531]'
                  }`}
                >
                  {TIME_PRESETS[tp].label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onStartGame}
            className="btn-arena-primary flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-extrabold"
          >
            <Swords className="h-4 w-4" />
            Mulai Main vs {selectedBot.name}
          </button>
        </div>
      </div>
    </div>
  );
}
