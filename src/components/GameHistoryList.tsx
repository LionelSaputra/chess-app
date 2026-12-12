import { useState } from 'react';
import { FileUp, SearchCheck, Sparkles, Trash2 } from 'lucide-react';
import type { NavTab, PieceColor, PuzzleTheme, SavedGame } from '../types/chess';
import { PersonalInsightsCard } from './PersonalInsightsCard';

interface GameHistoryListProps {
  games: SavedGame[];
  onCreateDemo: () => Promise<void>;
  onImportPgn: (pgn: string, userColor: PieceColor) => Promise<void>;
  onSelectGame: (gameId: string) => void;
  onDeleteGame: (gameId: string) => Promise<void>;
  onNavigate: (tab: NavTab, puzzleTheme?: PuzzleTheme) => void;
}

export function GameHistoryList({
  games,
  onCreateDemo,
  onImportPgn,
  onSelectGame,
  onDeleteGame,
  onNavigate,
}: GameHistoryListProps) {
  const [showImport, setShowImport] = useState(false);
  const [pgnInput, setPgnInput] = useState('');
  const [importColor, setImportColor] = useState<PieceColor>('w');
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const handleSubmitImport = async () => {
    setImportError(null);
    setImporting(true);
    try {
      await onImportPgn(pgnInput, importColor);
      setPgnInput('');
      setShowImport(false);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal mengimpor PGN.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 p-4 pb-24 md:p-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">
            Game Review & Coach
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#c4c0b9]">
            Pilih partai lawan Bot atau impor PGN dari Chess.com/Lichess untuk dibedah penuh dengan Stockfish 19, Show Moves, What-If, dan Retry Mistakes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setShowImport((v) => !v);
              setImportError(null);
            }}
            className="btn-arena-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold text-sky-300"
          >
            <FileUp className="h-4 w-4" />
            Import PGN
          </button>
          <button
            type="button"
            onClick={() => void onCreateDemo()}
            className="btn-arena-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold"
          >
            <Sparkles className="h-4 w-4" />
            Coba Partai Contoh
          </button>
        </div>
      </div>

      {showImport && (
        <div className="arena-panel space-y-3.5 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-white">
              Import PGN (Chess.com / Lichess / OTB)
            </h2>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-semibold text-[#c4c0b9]">Saya main:</span>
              {(['w', 'b'] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setImportColor(col)}
                  className={`rounded-lg px-3 py-1 font-extrabold transition ${
                    importColor === col
                      ? 'bg-[#81b64c] text-[#16220a]'
                      : 'bg-[#302e2b] text-[#d2cec7] ring-1 ring-[#45413c]'
                  }`}
                >
                  {col === 'w' ? 'Putih' : 'Hitam'}
                </button>
              ))}
            </div>
          </div>
          <textarea
            rows={4}
            value={pgnInput}
            onChange={(e) => setPgnInput(e.target.value)}
            placeholder="Tempel PGN di sini, mis. 1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ..."
            className="font-mono-num w-full rounded-xl border border-[#45413c] bg-[#1f1e1b] p-3 text-xs text-white placeholder-[#9e9a92] focus:border-[#38bdf8] focus:outline-none"
          />
          {importError && <p className="text-xs font-semibold text-rose-400">{importError}</p>}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={importing || !pgnInput.trim()}
              onClick={() => void handleSubmitImport()}
              className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-40"
            >
              <SearchCheck className="h-3.5 w-3.5" />
              {importing ? 'Memproses...' : 'Analisis PGN Ini'}
            </button>
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="rounded-xl px-3.5 py-2 text-xs font-bold text-[#c4c0b9] hover:bg-[#383531] hover:text-white"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      <PersonalInsightsCard games={games} onAction={onNavigate} />

      {games.length === 0 ? (
        <div className="arena-panel rounded-2xl p-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1b2d3d] text-[#38bdf8]">
            <SearchCheck className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-extrabold text-white">Belum Ada Riwayat Partai</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#c4c0b9]">
            Mainkan partai di menu <strong className="text-white">Main vs Bot</strong>, atau klik tombol{' '}
            <strong className="text-white">Coba Partai Contoh</strong> di atas untuk langsung mencoba fitur Game Review & Coach.
          </p>
        </div>
      ) : (
        <div className="arena-panel divide-y divide-[#3a3733] rounded-2xl">
          {games.map((g) => (
            <div
              key={g.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4 transition hover:bg-[#302e2b]/60"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase ${
                      g.result === 'win'
                        ? 'bg-[#81b64c]/20 text-[#a6d973]'
                        : g.result === 'loss'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-[#3c3935] text-[#e2dfd9]'
                    }`}
                  >
                    {g.result === 'win' ? 'Menang' : g.result === 'loss' ? 'Kalah' : 'Seri'}
                  </span>
                  <span className="font-extrabold text-white">
                    vs {g.botName}{' '}
                    <span className="font-mono-num text-xs font-semibold text-[#c4c0b9]">
                      ({g.botElo})
                    </span>
                  </span>
                  <span className="rounded-md bg-[#383531] px-2 py-0.5 text-[11px] font-semibold text-[#d2cec7]">
                    {g.userColor === 'w' ? 'Putih' : 'Hitam'} •{' '}
                    {g.mode === 'coach' ? 'Coach' : 'Challenge'}
                  </span>
                </div>
                <div className="font-mono-num mt-1 text-xs text-[#b5b1a9]">
                  {new Date(g.createdAt).toLocaleString('id-ID')} • {g.movesSan.length} ply •{' '}
                  {g.termination}
                  {g.review && (
                    <span className="ml-2 font-bold text-[#a6d973]">
                      Akurasi: {g.userColor === 'w' ? g.review.whiteAccuracy : g.review.blackAccuracy}%
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectGame(g.id)}
                  className="btn-arena-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
                >
                  <SearchCheck className="h-3.5 w-3.5" />
                  {g.review ? 'Buka Review' : 'Analisis Sekarang'}
                </button>
                <button
                  type="button"
                  title="Hapus partai"
                  onClick={() => void onDeleteGame(g.id)}
                  className="rounded-xl p-2 text-[#b5b1a9] transition hover:bg-rose-500/20 hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
