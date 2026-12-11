import { useEffect, useState } from 'react';
import {
  BookOpen,
  Compass,
  Crown,
  Download,
  Flame,
  GraduationCap,
  LayoutDashboard,
  Puzzle,
  SearchCheck,
  Settings,
  Swords,
  WifiOff,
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

const NAV_ITEMS: { id: NavTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'play', label: 'Main vs Bot', shortLabel: 'Bot', icon: Swords },
  { id: 'review', label: 'Game Review', shortLabel: 'Review', icon: SearchCheck },
  { id: 'curriculum', label: 'Kurikulum', shortLabel: 'Belajar', icon: GraduationCap },
  { id: 'puzzles', label: 'Puzzle Taktik', shortLabel: 'Puzzle', icon: Puzzle },
  { id: 'openings', label: 'Opening', shortLabel: 'Opening', icon: Compass },
  { id: 'endgames', label: 'Endgame', shortLabel: 'Endgame', icon: Crown },
  { id: 'settings', label: 'Pengaturan', shortLabel: 'Setelan', icon: Settings },
];

export function Sidebar({ activeTab, onSelect, progress }: SidebarProps) {
  const tier = getPlayerTierLabel(progress);
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && !navigator.onLine,
  );
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const handleInstall = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  };

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-white/10 bg-[#1c1a17] md:flex">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#81b64c] text-[#161512] shadow-md">
              <BookOpen className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <div className="text-base font-extrabold tracking-tight text-[#f0ece4]">CaturCoach</div>
              <div className="text-[11px] text-[#a6a29a]">Pemula hingga Pro</div>
            </div>
          </div>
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

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-[#81b64c]/20 text-[#b4e082] ring-1 ring-[#81b64c]/40'
                    : 'text-[#c4bfb5] hover:bg-white/5 hover:text-[#f0ece4]'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#95c95e]' : 'text-[#969188]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* PWA Install Prompt + Compact Progress Footer */}
        <div className="space-y-2.5 border-t border-white/10 p-4">
          {installEvent && (
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#81b64c]/20 px-3 py-2 text-xs font-bold text-[#b4e082] ring-1 ring-[#81b64c]/40 transition hover:bg-[#81b64c]/30"
            >
              <Download className="h-3.5 w-3.5" />
              Install Aplikasi (PWA)
            </button>
          )}
          <div className="rounded-lg bg-[#262421] p-3 ring-1 ring-white/5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#f0ece4]">Level {tier.label}</span>
              <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                <Flame className="h-3.5 w-3.5" />
                {progress.streakDays} hr
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#36332f]">
              <div
                style={{ width: `${Math.min(100, (progress.xp / tier.nextXp) * 100)}%` }}
                className="h-full rounded-full bg-[#81b64c] transition-all"
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-[#a6a29a]">
              <span>{progress.xp} XP</span>
              <span>Rating ~{progress.challengeRating}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t border-white/10 bg-[#1c1a17]/95 px-1 py-1.5 backdrop-blur md:hidden">
        {NAV_ITEMS.slice(0, 7).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-md px-2 py-1 text-[10px] font-medium ${
                active ? 'text-[#95c95e]' : 'text-[#a6a29a]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
