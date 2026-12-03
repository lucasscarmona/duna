import { CalendarClock, CalendarDays, NotebookPen, Settings, Sun, UserRound, Users, type LucideIcon } from 'lucide-react';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { PixelAvatar } from '../../game/PixelAvatar';
import { MISSION_BONUS } from '../../domain/missions';
import { ensureMissions, reconcileMissions, unlockAchievements } from '../../store/actions';
import { useCharacterLook, useToday, useTotals } from '../../store/hooks';
import { useData } from '../../store/store';
import { toast } from '../../store/toasts';
import { FocusPill } from '../../features/focus/FocusPill';
import { useAuth } from '../../sync/auth';
import { useSync } from '../../sync/engine';
import { useSocial } from '../../sync/social';
import { Celebration } from '../Celebration';
import { ErrorBoundary } from '../ErrorBoundary';
import { Lockup, LogoMark } from '../Logo';
import { ProgressBar } from '../ui/controls';
import { Toaster } from '../ui/feedback';

const NAV: { to: string; label: string; Icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'Hoje', Icon: Sun, end: true },
  { to: '/rotina', label: 'Rotina', Icon: CalendarDays },
  { to: '/agenda', label: 'Agenda', Icon: CalendarClock },
  { to: '/notas', label: 'Notas', Icon: NotebookPen },
  { to: '/amigos', label: 'Amigos', Icon: Users },
  { to: '/personagem', label: 'Personagem', Icon: UserRound },
];

/** Algo esperando resposta no social: convite por link, pedido de amizade ou convite para desafio. */
function useSocialBadge(): number {
  return useSocial((s) => (s.invite ? 1 : 0) + (s.state?.recebidos?.length ?? 0) + (s.state?.desafios?.filter((d) => !d.aceito).length ?? 0));
}

function NavIcon({ to, Icon, size }: { to: string; Icon: LucideIcon; size: number }) {
  const badge = useSocialBadge();
  const show = to === '/amigos' && badge > 0;
  return (
    <span className="relative inline-flex">
      <Icon size={size} aria-hidden="true" />
      {show && <span className="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-poente ring-2 ring-pedra" aria-hidden="true" />}
    </span>
  );
}

const badgeLabel = (n: number) => (n === 1 ? ' (1 novidade)' : ` (${n} novidades)`);

function NavLabel({ to, label }: { to: string; label: string }) {
  const badge = useSocialBadge();
  return (
    <>
      {label}
      {to === '/amigos' && badge > 0 && <span className="sr-only">{badgeLabel(badge)}</span>}
    </>
  );
}

/**
 * Pouco depois de cada mudança (tarefa marcada, hábito, item da agenda, compra,
 * sincronização): sorteia as missões do dia, paga as cumpridas e confere as
 * conquistas. Espera a primeira sincronização da conta para não sortear outra
 * lista nem comemorar o que já foi ganho em outro aparelho.
 */
function GameWatcher() {
  const logs = useData((d) => d.logs);
  const ledger = useData((d) => d.ledger);
  const agenda = useData((d) => d.agenda);
  const notes = useData((d) => d.notes);
  const blocks = useData((d) => d.blocks);
  const habits = useData((d) => d.habits);
  const habitLogs = useData((d) => d.habitLogs);
  const missions = useData((d) => d.missions);
  const focus = useData((d) => d.focus);
  const today = useToday();
  const authReady = useAuth((s) => s.ready);
  const signedIn = useAuth((s) => Boolean(s.user));
  const syncStatus = useSync((s) => s.status);
  const synced = useSync((s) => s.lastSyncAt !== null);
  const navigate = useNavigate();
  const waiting = !authReady || syncStatus === 'syncing' || (signedIn && !synced && syncStatus === 'idle');

  useEffect(() => {
    if (waiting) return;
    const timer = window.setTimeout(() => {
      ensureMissions();
      const m = reconcileMissions();
      if (m.bonus) {
        toast(`Missões do dia completas! +${MISSION_BONUS.amber} Âmbar e +${MISSION_BONUS.xp} XP`, { tone: 'xp', duration: 6000 });
      } else if (m.completed.length) {
        const amber = m.completed.reduce((sum, x) => sum + x.amber, 0);
        toast(m.completed.length === 1 ? `Missão cumprida: ${m.completed[0].title} · +${amber} Âmbar` : `${m.completed.length} missões cumpridas · +${amber} Âmbar`, {
          tone: 'xp',
          duration: 5000,
        });
      }
      const unlocked = unlockAchievements();
      if (!unlocked.length) return;
      const amber = unlocked.reduce((sum, a) => sum + a.amber, 0);
      const text =
        unlocked.length === 1
          ? `Conquista desbloqueada: ${unlocked[0].name} · +${amber} Âmbar`
          : `${unlocked.length} conquistas desbloqueadas · +${amber} Âmbar`;
      toast(text, { tone: 'xp', duration: 6000, action: { label: 'Ver', run: () => navigate('/personagem/conquistas') } });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [logs, ledger, agenda, notes, blocks, habits, habitLogs, missions, focus, today, waiting, navigate]);

  return null;
}

function SidebarCharacter() {
  const character = useData((d) => d.character);
  const look = useCharacterLook();
  const { level, rank, progress } = useTotals();
  return (
    <NavLink
      to="/personagem"
      className="card flex items-center gap-3 p-3 transition-colors hover:border-linha-forte"
      aria-label={`${character.name}, nível ${level}`}
    >
      <PixelAvatar look={look} variant="bust" className="size-11 shrink-0 rounded-xl" />
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="truncate text-[14px] font-semibold">{character.name}</span>
        <span className="flex items-baseline gap-1.5 text-[12px] text-texto-2">
          <span className="font-game text-[13px] text-crepusculo">NÍVEL {level}</span>
          <span className="truncate">{rank.name}</span>
        </span>
        <ProgressBar value={progress.pct} className="h-1.5" />
      </span>
    </NavLink>
  );
}

/** Enquanto o arquivo da tela chega. Só aparece se demorar, para não piscar. */
function PageLoading() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setShow(true), 250);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="grid place-items-center py-24" aria-busy="true" aria-label="Carregando">
      {show && <LogoMark size={44} className="animate-pulso opacity-70" />}
    </div>
  );
}

export function AppShell() {
  const { pathname } = useLocation();
  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col gap-6 border-r border-linha bg-[color-mix(in_srgb,var(--color-pedra)_70%,var(--color-noite))] px-4 py-6 lg:flex">
        <div className="px-2">
          <Lockup size={34} />
        </div>
        <nav aria-label="Seções" className="grid gap-1">
          {NAV.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex h-11 items-center gap-3 rounded-xl px-3 text-[14.5px] font-medium transition-colors ${
                  isActive ? 'bg-ouro/12 text-ouro' : 'text-texto-2 hover:bg-pedra-2 hover:text-texto'
                }`
              }
            >
              <NavIcon to={to} Icon={Icon} size={19} />
              <NavLabel to={to} label={label} />
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto grid gap-2">
          <SidebarCharacter />
          <NavLink
            to="/configuracoes"
            className={({ isActive }) =>
              `flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] transition-colors ${
                isActive ? 'bg-ouro/12 text-ouro' : 'text-texto-3 hover:bg-pedra-2 hover:text-texto'
              }`
            }
          >
            <Settings size={17} aria-hidden="true" />
            Configurações
          </NavLink>
        </div>
      </aside>

      <main className="pt-[env(safe-area-inset-top)] pb-[calc(88px+env(safe-area-inset-bottom))] lg:pb-12">
        <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>

      <nav
        aria-label="Seções"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-linha bg-[color-mix(in_srgb,var(--color-pedra)_92%,transparent)] px-1 pt-1.5 pb-[calc(8px+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden"
      >
        {NAV.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium tracking-[-0.01em] transition-colors max-[359px]:text-[9px] ${
                isActive ? 'text-ouro' : 'text-texto-3 hover:text-texto'
              }`
            }
          >
            <NavIcon to={to} Icon={Icon} size={21} />
            <NavLabel to={to} label={label} />
          </NavLink>
        ))}
      </nav>

      <Toaster />
      <Celebration />
      <GameWatcher />
      <FocusPill />
    </div>
  );
}

/** Cabeçalho e largura padrão de cada página. */
export function Page({
  title,
  subtitle,
  actions,
  children,
  wide = false,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`mx-auto w-full px-4 pt-5 sm:px-6 lg:px-8 lg:pt-8 ${wide ? 'max-w-[1240px]' : 'max-w-[960px]'}`}>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          {subtitle && <p className="mb-1 text-[13px] text-texto-3">{subtitle}</p>}
          <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.01em] sm:text-[28px]">{title}</h1>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
