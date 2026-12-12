import { useEffect, useState } from 'react';
import {
  Compass,
  Cpu,
  Crown,
  Download,
  Flame,
  GraduationCap,
  LayoutDashboard,
  MoreHorizontal,
  Puzzle,
  SearchCheck,
  Settings,
  Swords,
  WifiOff,
  X,
} from 'lucide-react';
import type { NavTab, UserProgress } from '../types/chess';
import { getPlayerTierLabel } from '../storage/repository';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  progress: UserProgress;
}

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  activeIconClass: string;
}[] = [
  { id: 'dashboard', label: 'Beranda', shortLabel: 'Beranda', icon: LayoutDashboard, activeIconClass: 'text-[#95c95e]' },
  { id: 'play', label: 'Main vs Bot', shortLabel: 'Bot', icon: Swords, activeIconClass: 'text-[#95c95e]' },
  { id: 'puzzles', label: 'Puzzle Taktik', shortLabel: 'Puzzle', icon: Puzzle, activeIconClass: 'text-amber-400' },
  { id: 'review', label: 'Game Review', shortLabel: 'Review', icon: SearchCheck, activeIconClass: 'text-sky-400' },
  { id: 'curriculum', label: 'Kurikulum', shortLabel: 'Belajar', icon: GraduationCap, activeIconClass: 'text-emerald-400' },
  { id: 'openings', label: 'Opening', shortLabel: 'Opening', icon: Compass, activeIconClass: 'text-teal-400' },
  { id: 'endgames', label: 'Endgame', shortLabel: 'Endgame', icon: Crown, activeIconClass: 'text-rose-400' },
  { id: 'analysis', label: 'Analisis Bebas', shortLabel: 'Analisis', icon: Cpu, activeIconClass: 'text-sky-400' },
  { id: 'settings', label: 'Pengaturan', shortLabel: 'Setelan', icon: Settings, activeIconClass: 'text-[#e5e2dc]' },
];

const MOBILE_PRIMARY_TABS: NavTab[] = ['dashboard', 'play', 'puzzles', 'review'];
const MOBILE_MORE_TABS: NavTab[] = ['curriculum', 'openings', 'endgames', 'analysis', 'settings'];

function KnightBrandMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M19 22H5v-2h14v2ZM17 18H7l1.2-3.6c.4-1.2.1-2.5-.7-3.4l-.8-.9c-.4-.5-.3-1.2.2-1.6l3-2.3.4-1.7c.1-.5.6-.8 1.1-.7l1.7.4c2.4.6 4.1 2.7 4.2 5.2.1 2.1-.7 4.1-1.6 5.9L17 18Zm-5.8-10.2a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />
    </svg>
  );
}

export function Sidebar({ activeTab, onSelect, progress }: SidebarProps) {
  const tier = getPlayerTierLabel(progress);
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && !navigator.onLine,
  );
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleInstall = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  };

  const handleSelectTab = (tab: NavTab) => {
    onSelect(tab);
    setMoreOpen(false);
  };

  const mobilePrimaryItems = MOBILE_PRIMARY_TABS.map(
    (id) => NAV_ITEMS.find((n) => n.id === id)!,
  );
  const mobileMoreItems = MOBILE_MORE_TABS.map(
    (id) => NAV_ITEMS.find((n) => n.id === id)!,
  );
  const isMoreActive = MOBILE_MORE_TABS.includes(activeTab);

  return (
    <>
      {/* Desktop Club Rail */}
      <aside className="hidden w-[228px] shrink-0 flex-col border-r border-[#3c3935] bg-[#262522] md:flex">
        <div className="flex items-center justify-between gap-2 px-4 py-4">
          <button
            type="button"
            onClick={() => handleSelectTab('dashboard')}
            className="flex items-center gap-2.5 text-left transition hover:opacity-95"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-b-[4px] border-[#537a2d] bg-[#81b64c] text-[#17240b] shadow-md">
              <KnightBrandMark />
            </div>
            <div>
              <div className="text-[17px] font-extrabold leading-tight tracking-tight text-white">
                CaturCoach
              </div>
              <div className="text-[11px] font-medium text-[#b5b1a9]">Pemula hingga Pro</div>
            </div>
          </button>
          {isOffline && (
            <span
              title="Sedang offline — seluruh fitur lokal & Stockfish tetap aktif"
              className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300"
            >
              <WifiOff className="h-3 w-3" />
              Offline
            </span>
          )}
        </div>

        <nav aria-label="Navigasi utama" className="flex-1 space-y-1 px-2.5 py-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-bold transition ${
                  active
                    ? 'bg-[#383531] text-white shadow-sm ring-1 ring-[#4f4b45]'
                    : 'text-[#c3bfb8] hover:bg-[#312e2b] hover:text-white'
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 ${
                    active ? item.activeIconClass : 'text-[#9e9a92]'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Compact Streak + XP + Rating Footer */}
        <div className="space-y-2.5 border-t border-[#3a3733] p-3.5">
          {installEvent && (
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="btn-arena-secondary flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-[#a6d973]"
            >
              <Download className="h-3.5 w-3.5" />
              Install Aplikasi (PWA)
            </button>
          )}
          <div className="rounded-xl bg-[#302e2b] p-3 ring-1 ring-[#45413c]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">{tier.label}</span>
              <span className="inline-flex items-center gap-1 font-bold text-amber-400">
                <Flame className="h-3.5 w-3.5 fill-amber-400/20" />
                <span className="font-mono-num">{progress.streakDays}</span> hr
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#1e1d1b]">
              <div
                style={{ width: `${Math.min(100, (progress.xp / tier.nextXp) * 100)}%` }}
                className="h-full rounded-full bg-[#81b64c] transition-all duration-300"
              />
            </div>
            <div className="mt-2 flex justify-between text-[11px] font-semibold text-[#bdb9b1]">
              <span>
                <span className="font-mono-num">{progress.xp}</span> XP
              </span>
              <span>
                ELO <span className="font-mono-num">{progress.puzzleRating}</span>
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Top Brand Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#3c3935] bg-[#262522]/95 px-4 py-2 backdrop-blur md:hidden">
        <button
          type="button"
          onClick={() => handleSelectTab('dashboard')}
          className="flex items-center gap-2 text-left"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border-b-[3px] border-[#537a2d] bg-[#81b64c] text-[#17240b]">
            <KnightBrandMark />
          </div>
          <span className="text-base font-extrabold tracking-tight text-white">CaturCoach</span>
        </button>
        <div className="flex items-center gap-2">
          {isOffline && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
              <WifiOff className="h-3 w-3" />
              Offline
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#302e2b] px-2.5 py-1 text-xs font-bold text-amber-400 ring-1 ring-[#45413c]">
            <Flame className="h-3.5 w-3.5" />
            <span className="font-mono-num">{progress.streakDays}</span> hr
          </span>
          <span className="font-mono-num rounded-lg bg-[#302e2b] px-2.5 py-1 text-xs font-bold text-white ring-1 ring-[#45413c]">
            {progress.puzzleRating}
          </span>
        </div>
      </header>

      {/* Mobile "Lainnya" Bottom Sheet */}
      {moreOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu lainnya">
          <button
            type="button"
            aria-label="Tutup menu"
            onClick={() => setMoreOpen(false)}
            className="absolute inset-0 bg-black/60"
          />
          <div className="absolute bottom-[60px] left-3 right-3 rounded-2xl border border-[#45413c] bg-[#262522] p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-extrabold text-[#d2cec7]">Ruang Latihan Lainnya</span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="rounded-lg p-1 text-[#b5b1a9] hover:bg-[#383531] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {mobileMoreItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold transition ${
                      active
                        ? 'bg-[#383531] text-white ring-1 ring-[#81b64c]'
                        : 'bg-[#302e2b] text-[#d2cec7] hover:bg-[#383531]'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? item.activeIconClass : 'text-[#b5b1a9]'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Persistent 5-Tab Bottom Navigation (Zero Clipping) */}
      <nav
        aria-label="Navigasi mobile"
        className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-[#3f3c37] bg-[#262522]/95 px-1.5 py-1.5 backdrop-blur md:hidden"
      >
        {mobilePrimaryItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => handleSelectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-bold transition ${
                active ? 'bg-[#383531] text-white' : 'text-[#c4c0b9]'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? item.activeIconClass : ''}`} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((v) => !v)}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-bold transition ${
            moreOpen || isMoreActive ? 'bg-[#383531] text-white' : 'text-[#c4c0b9]'
          }`}
        >
          <MoreHorizontal className={`h-4 w-4 ${moreOpen || isMoreActive ? 'text-[#95c95e]' : ''}`} />
          <span>Lainnya</span>
        </button>
      </nav>
    </>
  );
}
