import { Clock, Flame, XCircle } from 'lucide-react';
import { formatClockSeconds } from '../storage/repository';

interface PuzzleModeBannersProps {
  puzzleMode: 'adaptive' | 'rush' | 'streak';
  rushTimeLeft: number;
  rushScore: number;
  rushStrikes: number;
  rushMaxStrikes: number;
  rushEnded: boolean;
  onStartNewRush: () => void;
  streakCount: number;
  streakEnded: boolean;
  onStartNewStreak: () => void;
  dailyNotice?: string;
}

export function PuzzleModeBanners({
  puzzleMode,
  rushTimeLeft,
  rushScore,
  rushStrikes,
  rushMaxStrikes,
  rushEnded,
  onStartNewRush,
  streakCount,
  streakEnded,
  onStartNewStreak,
  dailyNotice,
}: PuzzleModeBannersProps) {
  return (
    <>
      {puzzleMode === 'rush' && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 ${
            rushEnded
              ? 'border-rose-500/40 bg-[#362024]'
              : 'border-[#2c4c6a] bg-[#1b2d3d]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Clock
                className={`h-5 w-5 ${rushTimeLeft <= 20 && !rushEnded ? 'animate-pulse text-rose-400' : 'text-[#38bdf8]'}`}
              />
              <span className="font-mono-num text-xl font-extrabold text-white">
                {formatClockSeconds(rushTimeLeft)}
              </span>
            </div>
            <div className="font-mono-num text-sm font-extrabold text-[#a6d973]">
              Skor: {rushScore}
            </div>
            <div className="flex items-center gap-1" title="Kesempatan salah (maksimal 3)">
              {Array.from({ length: rushMaxStrikes }).map((_, i) => (
                <XCircle
                  key={i}
                  className={`h-5 w-5 ${i < rushStrikes ? 'text-rose-400' : 'text-white/20'}`}
                />
              ))}
            </div>
            <span className="text-xs font-medium text-[#dcebf8]">
              {rushEnded
                ? rushTimeLeft <= 0
                  ? `Waktu habis! Skor akhir: ${rushScore} puzzle.`
                  : `3 kali salah — Puzzle Rush berakhir di skor ${rushScore}!`
                : 'Selesaikan secepat mungkin dalam 3 menit (maks 3 salah)!'}
            </span>
          </div>
          {rushEnded && (
            <button
              type="button"
              onClick={onStartNewRush}
              className="btn-arena-primary rounded-xl px-4 py-2 text-xs font-extrabold"
            >
              Mulai Rush Baru
            </button>
          )}
        </div>
      )}

      {puzzleMode === 'streak' && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 ${
            streakEnded
              ? 'border-rose-500/40 bg-[#362024]'
              : 'border-amber-500/40 bg-[#332717]'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <Flame className="h-6 w-6" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-white">
                {streakEnded
                  ? `Streak Berakhir di ${streakCount} Puzzle!`
                  : `Puzzle Streak Aktif: ${streakCount} Berturut-turut`}
              </div>
              <div className="text-xs text-[#e3d7c3]">
                {streakEnded
                  ? 'Satu kesalahan menghentikan streak. Pelajari solusi hijau di papan lalu coba pecahkan rekormu!'
                  : 'Tingkat kesulitan terus naik setiap berhasil. Jangan sampai salah langkah (survival 1 nyawa)!'}
              </div>
            </div>
          </div>
          {streakEnded && (
            <button
              type="button"
              onClick={onStartNewStreak}
              className="btn-arena-amber rounded-xl px-4 py-2 text-xs font-extrabold"
            >
              Mulai Streak Baru
            </button>
          )}
        </div>
      )}

      {dailyNotice && (
        <div className="rounded-xl border border-[#3f3c37] bg-[#262522] px-4 py-2.5 text-xs font-medium text-[#d2cec7]">
          {dailyNotice}
        </div>
      )}
    </>
  );
}
