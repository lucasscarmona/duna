import {
  CalendarClock,
  Check,
  ChevronRight,
  CloudOff,
  Ellipsis,
  Flame,
  Gem,
  Minus,
  NotebookPen,
  PencilLine,
  Pin,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TaskIcon } from '../../components/icons';
import { Button, IconButton } from '../../components/ui/Button';
import { PriorityBadge, ProgressBar } from '../../components/ui/controls';
import { useXpFloats, XpFloats } from '../../components/ui/feedback';
import { bossState, countdown, focusItems } from '../../domain/agenda';
import { colorHex } from '../../domain/constants';
import { taskXp } from '../../domain/game';
import { previewLines } from '../../domain/notes';
import { blocksOn, endMin } from '../../domain/routine';
import { canCheck, dayStats } from '../../domain/tracking';
import type { ISODate, RoutineBlock, TaskLog } from '../../domain/types';
import { PixelAvatar } from '../../game/PixelAvatar';
import { addDays, formatDuration, formatLongDate, formatMinutes, minutesIntoDay } from '../../lib/dates';
import { isIOSBrowserTab } from '../../lib/device';
import { cssVars } from '../../lib/style';
import { useAgendaItems, useBlocks, useCharacterLook, useLookup, useNotes, useNow, useStreak, useToday, useTotals } from '../../store/hooks';
import { useData } from '../../store/store';
import { useAuth } from '../../sync/auth';
import { HabitsCard } from './HabitsCard';
import { MascotBubble } from './MascotBubble';
import { MissionsCard } from './MissionsCard';
import { RemindersBanner } from './RemindersBanner';
import { applyStatus, StatusSheet, type StatusTarget } from '../routine/StatusSheet';

const nf = new Intl.NumberFormat('pt-BR');

function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function Chip({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border border-linha bg-pedra-2 px-3 py-1 text-[13px] font-semibold ${className}`}>
      {children}
    </span>
  );
}

const AVISO_CONTA = 'duna:aviso-conta-dispensado';
const DAY_MS = 86_400_000;

/** O convite volta depois de um tempo: 7 dias no Safari do iPhone (que apaga os dados), 30 nos outros. */
function bannerSnoozed(iosTab: boolean): boolean {
  try {
    const at = Number(localStorage.getItem(AVISO_CONTA));
    // Sem registro ou no formato antigo ("1", dispensado para sempre): o aviso aparece.
    if (!Number.isFinite(at) || at < 1e12) return false;
    return Date.now() < at + (iosTab ? 7 : 30) * DAY_MS;
  } catch {
    return false;
  }
}

/** Convite para criar conta enquanto os dados estão só no aparelho. */
function CloudBanner() {
  const ready = useAuth((s) => s.ready);
  const user = useAuth((s) => s.user);
  const [iosTab] = useState(isIOSBrowserTab);
  const [dismissed, setDismissed] = useState(() => bannerSnoozed(iosTab));
  if (!ready || user || dismissed) return null;
  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(AVISO_CONTA, String(Date.now()));
    } catch {
      // sem armazenamento: o aviso volta na próxima visita
    }
  };
  return (
    <section className="card flex flex-wrap items-center gap-3 border-poente/35 p-4" aria-label="Conta na nuvem">
      <CloudOff size={20} className="shrink-0 text-poente" aria-hidden="true" />
      <p className="min-w-[200px] flex-1 text-[14px] text-texto-2">
        <strong className="text-texto">Seus dados estão só neste aparelho.</strong>{' '}
        {iosTab
          ? 'No iPhone, o Safari apaga os dados de sites que ficam 7 dias sem ser abertos, e o Duna da tela de início começa vazio. Com uma conta grátis, nada se perde.'
          : 'Crie uma conta grátis para não perder nada e usar o Duna em qualquer aparelho.'}
      </p>
      <div className="flex items-center gap-3">
        <Link to="/conta" className="inline-flex h-9 items-center rounded-[10px] bg-ouro px-3 text-[13px] font-semibold text-tinta hover:bg-ouro-claro">
          Criar conta
        </Link>
        <button type="button" onClick={dismiss} className="text-[13px] text-texto-3 hover:text-texto">
          Agora não
        </button>
      </div>
    </section>
  );
}

interface RowProps {
  block: RoutineBlock;
  date: ISODate;
  log: TaskLog | undefined;
  isNow?: boolean;
  onMenu: (target: StatusTarget) => void;
}

function TaskRow({ block, date, log, isNow, onMenu }: RowProps) {
  const { floats, spawn } = useXpFloats();
  const status = log?.status ?? null;
  const hex = colorHex(block.color);
  const full = taskXp(block.durationMin, block.difficulty);
  const toggle = () => spawn(applyStatus({ seriesId: block.seriesId, date, title: block.title }, status === 'done' ? null : 'done'));
  const target: StatusTarget = {
    seriesId: block.seriesId,
    date,
    title: block.title,
    status,
    durationMin: block.durationMin,
    difficulty: block.difficulty,
  };

  return (
    <li className="relative">
      <div
        className={`card flex items-center gap-3 py-2 pr-1.5 pl-3 transition-colors ${isNow ? 'border-[color-mix(in_srgb,var(--c)_55%,var(--color-linha))]' : ''}`}
        style={cssVars({ '--c': hex })}
      >
        <button
          type="button"
          role="checkbox"
          aria-checked={status === 'done' ? true : status === 'partial' ? 'mixed' : false}
          aria-label={`Concluir ${block.title}`}
          onClick={toggle}
          className="grid size-8 shrink-0 place-items-center rounded-[10px] border-2 border-[var(--c)] transition-colors hover:bg-[color-mix(in_srgb,var(--c)_18%,transparent)]"
          style={
            status === 'done'
              ? { background: hex }
              : status === 'partial'
                ? { background: `linear-gradient(135deg, ${hex} 50%, transparent 50%)` }
                : undefined
          }
        >
          {status === 'done' && <Check size={17} strokeWidth={3} className="text-tinta" aria-hidden="true" />}
          {status === 'skipped' && <Minus size={15} className="text-texto-3" aria-hidden="true" />}
        </button>
        <div className="min-w-0 flex-1">
          <p
            className={`flex items-center gap-1.5 text-[15px] font-medium ${
              status === 'done' ? 'text-texto-2 line-through decoration-texto-3' : status === 'skipped' ? 'text-texto-3' : ''
            }`}
          >
            <TaskIcon id={block.icon} size={14} className="shrink-0 text-[var(--c)]" />
            <span className="truncate">{block.title}</span>
          </p>
          <p className="text-[12.5px] text-texto-3 tabular-nums">
            {formatMinutes(block.startMin)}–{formatMinutes(endMin(block))}
            {isNow && <span className="ml-1.5 font-sans font-semibold text-[var(--c)]">· agora</span>}
            {status === 'partial' && <span className="ml-1.5 font-sans">· parcial</span>}
            {status === 'skipped' && <span className="ml-1.5 font-sans">· pulada com motivo</span>}
          </p>
        </div>
        <span className="font-game text-[13px] text-crepusculo">+{log ? log.xp : full} XP</span>
        <IconButton label={`Mais opções para ${block.title}`} size="sm" onClick={() => onMenu(target)}>
          <Ellipsis size={18} />
        </IconButton>
      </div>
      <XpFloats floats={floats} />
    </li>
  );
}

export function TodayPage() {
  const navigate = useNavigate();
  const today = useToday();
  const now = useNow();
  const displayName = useData((d) => d.settings.displayName);
  const look = useCharacterLook();
  const ledger = useData((d) => d.ledger);
  const blocks = useBlocks();
  const lookup = useLookup();
  const totals = useTotals();
  const streak = useStreak();
  const agenda = useAgendaItems();
  const notes = useNotes();
  const [menu, setMenu] = useState<StatusTarget | null>(null);
  const [showYesterday, setShowYesterday] = useState(true);

  const yesterday = addDays(today, -1);
  const minute = minutesIntoDay(now, today);
  const todayBlocks = useMemo(() => blocksOn(blocks, today), [blocks, today]);
  const yesterdayPending = useMemo(
    () => (canCheck(yesterday, today) ? blocksOn(blocks, yesterday).filter((b) => !lookup(b.seriesId, yesterday)) : []),
    [blocks, lookup, yesterday, today],
  );
  const stats = useMemo(() => dayStats(blocks, lookup, today), [blocks, lookup, today]);
  const todayXp = useMemo(
    () => Object.values(ledger).reduce((sum, e) => (!e.deletedAt && e.date === today ? sum + e.xp : sum), 0),
    [ledger, today],
  );

  // Tarefa de agora: de hoje, ou a continuação de um bloco de ontem que passou da meia-noite.
  const current = useMemo(() => {
    const t = todayBlocks.find((b) => b.startMin <= minute && minute < endMin(b));
    if (t) return { block: t, date: today, start: t.startMin };
    const y = blocksOn(blocks, yesterday).find((b) => b.startMin <= minute + 1440 && minute + 1440 < endMin(b));
    return y ? { block: y, date: yesterday, start: y.startMin - 1440 } : null;
  }, [todayBlocks, blocks, minute, today, yesterday]);
  const next = todayBlocks.find((b) => b.startMin > minute);
  const focus = useMemo(() => focusItems(agenda, today, 3), [agenda, today]);
  const pinned = useMemo(
    () =>
      notes
        .filter((n) => n.pinned && !n.trashedAt)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 3),
    [notes],
  );

  const currentLog = current ? lookup(current.block.seriesId, current.date) : undefined;
  const mascotCurrent = useMemo(
    () => (current && currentLog?.status !== 'done' ? { title: current.block.title, startMin: current.start } : null),
    [current, currentLog],
  );
  const mascotNext = useMemo(() => (next ? { title: next.title, startMin: next.startMin } : null), [next]);
  const editExtra = menu && (
    <button
      type="button"
      onClick={() => {
        const id = menu.seriesId;
        setMenu(null);
        navigate(`/rotina?aba=montar&editar=${id}`);
      }}
      className="flex w-full items-center gap-3 rounded-xl border border-linha bg-pedra-2 p-3 text-left hover:border-linha-forte"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-pedra-3">
        <PencilLine size={18} className="text-texto-2" />
      </span>
      <span className="grid gap-0.5">
        <span className="font-medium">Editar na rotina</span>
        <span className="text-[12.5px] text-texto-3">Horário, dias, cor e dificuldade</span>
      </span>
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-[960px] px-4 pt-5 sm:px-6 lg:px-8 lg:pt-8">
      <header className="mb-5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] text-texto-3">{formatLongDate(today)}</p>
          <h1 className="truncate text-[26px] leading-tight font-semibold sm:text-[28px]">
            {greeting(now.getHours())}
            {displayName ? `, ${displayName}` : ''}
          </h1>
        </div>
        <Link to="/personagem" className="shrink-0 lg:hidden" aria-label="Ver personagem">
          <PixelAvatar look={look} variant="bust" className="size-12 rounded-2xl border border-linha" />
        </Link>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="grid min-w-0 grid-cols-1 gap-4">
          <CloudBanner />
          <RemindersBanner />

          {/* Nível e XP */}
          <section className="card grid gap-3 p-4" aria-label="Seu progresso">
            <MascotBubble minute={minute} stats={stats} current={mascotCurrent} next={mascotNext} hasRoutine={blocks.length > 0} />
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-game text-[20px] leading-none text-crepusculo">NÍVEL {totals.level}</span>
              <span className="text-[14px] text-texto-2">{totals.rank.name}</span>
              <span className="ml-auto font-game text-[13px] text-texto-2">
                {nf.format(totals.progress.intoLevel)} / {nf.format(totals.progress.levelSize)} XP
              </span>
            </div>
            <ProgressBar
              value={totals.progress.pct}
              className="h-2.5"
              color="linear-gradient(90deg, var(--color-crepusculo), var(--color-crepusculo-claro))"
              label="Progresso até o próximo nível"
            />
            <div className="flex flex-wrap gap-2">
              <Chip className="text-poente">
                <Flame size={15} aria-hidden="true" />
                {streak.current
                  ? `${streak.current} ${streak.current === 1 ? 'dia seguido' : 'dias seguidos'}`
                  : 'Comece sua sequência hoje'}
                {streak.shieldsLeft > 0 && (
                  <span className="ml-0.5 inline-flex items-center gap-0.5 text-oasis" title="Escudos da sequência guardados">
                    <ShieldCheck size={14} aria-hidden="true" />
                    {streak.shieldsLeft}
                    <span className="sr-only">{streak.shieldsLeft === 1 ? 'escudo' : 'escudos'}</span>
                  </span>
                )}
              </Chip>
              <Link to="/personagem/loja" aria-label={`${nf.format(totals.amber)} Âmbar. Abrir a loja`}>
                <Chip className="text-ouro transition-colors hover:border-ouro/50">
                  <Gem size={15} aria-hidden="true" />
                  {nf.format(totals.amber)} Âmbar
                </Chip>
              </Link>
              <Chip className="text-crepusculo">
                Hoje <span className="font-game">+{todayXp} XP</span>
              </Chip>
            </div>
          </section>

          {/* Agora */}
          {current ? (
            <section className="card tint grid gap-3 p-4" style={cssVars({ '--c': colorHex(current.block.color) })} aria-label="Agora">
              <p className="eyebrow">Agora</p>
              <div className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--c)_22%,transparent)] text-[var(--c)]">
                  <TaskIcon id={current.block.icon} size={22} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[17px] font-semibold">{current.block.title}</p>
                  <p className="text-[13px] text-texto-2">
                    {formatMinutes(current.block.startMin)}–{formatMinutes(endMin(current.block))} · faltam{' '}
                    {formatDuration(Math.max(1, current.start + current.block.durationMin - minute))}
                  </p>
                </div>
                {currentLog?.status !== 'done' && (
                  <Link
                    to={`/foco?tarefa=${encodeURIComponent(current.block.seriesId)}&data=${current.date}`}
                    aria-label={`Modo foco em ${current.block.title}`}
                    title="Modo foco"
                    className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-linha bg-pedra-2 text-texto-2 transition-colors hover:border-linha-forte hover:text-texto"
                  >
                    <Timer size={18} aria-hidden="true" />
                  </Link>
                )}
                {currentLog?.status === 'done' ? (
                  <span className="flex items-center gap-1 text-[14px] font-semibold text-oasis">
                    <Check size={16} /> Feita
                  </span>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => applyStatus({ seriesId: current.block.seriesId, date: current.date, title: current.block.title }, 'done')}
                  >
                    Concluir
                  </Button>
                )}
              </div>
              <ProgressBar value={(minute - current.start) / current.block.durationMin} color={colorHex(current.block.color)} className="h-1.5" />
            </section>
          ) : next ? (
            <section className="card flex items-center gap-3 p-4" aria-label="Próxima tarefa">
              <span
                className="grid size-11 shrink-0 place-items-center rounded-xl bg-pedra-2"
                style={{ color: colorHex(next.color) }}
              >
                <TaskIcon id={next.icon} size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="eyebrow">Próxima</p>
                <p className="truncate text-[16px] font-semibold">
                  {next.title} às {formatMinutes(next.startMin)}
                </p>
                <p className="text-[13px] text-texto-2">em {formatDuration(next.startMin - minute)}</p>
              </div>
              <Link
                to="/foco?livre"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-linha bg-pedra-2 px-3 text-[13px] font-medium text-texto-2 transition-colors hover:border-linha-forte hover:text-texto"
              >
                <Timer size={16} aria-hidden="true" /> Focar
              </Link>
            </section>
          ) : todayBlocks.length ? (
            <section className="card p-4 text-texto-2">Nada mais na rotina hoje. Bom descanso!</section>
          ) : null}

          <MissionsCard className="lg:hidden" />

          {/* Lista do dia */}
          <section aria-labelledby="hoje-titulo" className="grid gap-2">
            <div className="flex items-baseline justify-between gap-3 px-1">
              <h2 id="hoje-titulo" className="eyebrow">
                Hoje {stats.total > 0 && `· ${stats.done} de ${stats.effective || stats.total}`}
              </h2>
              {stats.perfect && stats.effective >= 3 && <span className="text-[13px] font-semibold text-oasis">Dia perfeito!</span>}
            </div>
            {todayBlocks.length ? (
              <ul className="grid gap-2">
                {todayBlocks.map((b) => (
                  <TaskRow
                    key={b.seriesId}
                    block={b}
                    date={today}
                    log={lookup(b.seriesId, today)}
                    isNow={current?.block.id === b.id && current.date === today}
                    onMenu={setMenu}
                  />
                ))}
              </ul>
            ) : (
              <div className="card grid justify-items-start gap-3 p-5">
                <p className="text-texto-2">Nenhuma tarefa na rotina de hoje.</p>
                <Button variant="primary" onClick={() => navigate('/rotina?aba=montar')}>
                  Montar rotina
                </Button>
              </div>
            )}
          </section>

          <HabitsCard />

          {yesterdayPending.length > 0 && (
            <section className="grid gap-2" aria-labelledby="ontem-titulo">
              <button
                type="button"
                className="flex items-center justify-between gap-3 px-1 text-left"
                aria-expanded={showYesterday}
                onClick={() => setShowYesterday((v) => !v)}
              >
                <h2 id="ontem-titulo" className="eyebrow">
                  Ficou algo de ontem? ({yesterdayPending.length})
                </h2>
                <ChevronRight size={16} className={`text-texto-3 transition-transform ${showYesterday ? 'rotate-90' : ''}`} />
              </button>
              {showYesterday && (
                <ul className="grid gap-2">
                  {yesterdayPending.map((b) => (
                    <TaskRow key={b.seriesId} block={b} date={yesterday} log={undefined} onMenu={setMenu} />
                  ))}
                </ul>
              )}
              <p className="px-1 text-[12.5px] text-texto-3">Dá para marcar até o fim de hoje. Depois o dia de ontem fecha.</p>
            </section>
          )}
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-4">
          <MissionsCard className="max-lg:hidden" />

          {/* Agenda */}
          <section className="card grid gap-3 p-4" aria-labelledby="agenda-titulo">
            <div className="flex items-center justify-between gap-3">
              <h2 id="agenda-titulo" className="flex items-center gap-2 text-[15px] font-semibold">
                <CalendarClock size={17} className="text-ouro" aria-hidden="true" /> Próximos na agenda
              </h2>
              <Link to="/agenda" className="text-[13px] text-texto-2 hover:text-texto">
                Ver tudo
              </Link>
            </div>
            {focus.length ? (
              <ul className="grid gap-2">
                {focus.map((item) => {
                  const c = countdown(item, today);
                  const boss = bossState(item);
                  return (
                    <li key={item.id}>
                      <Link to="/agenda" className="grid gap-1.5 rounded-xl border border-linha bg-pedra-2 p-3 hover:border-linha-forte">
                        <span className="flex items-start justify-between gap-2">
                          <span className="min-w-0 text-[14px] font-medium">{item.title}</span>
                          <PriorityBadge priority={item.priority} />
                        </span>
                        {boss && (
                          <span className="grid gap-1">
                            <ProgressBar value={boss.hp} color="var(--color-brasa)" className="h-1.5" />
                            <span className="text-[11.5px] text-texto-3">
                              Chefão: {boss.total - boss.remaining} de {boss.total} etapas vencidas
                            </span>
                          </span>
                        )}
                        <span className={`text-[12.5px] font-medium ${c.tone === 'late' ? 'text-brasa' : c.tone === 'soon' ? 'text-poente' : 'text-texto-3'}`}>
                          {c.text}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[13.5px] text-texto-3">Nada marcado. Provas, entregas e compromissos aparecem aqui.</p>
            )}
          </section>

          {/* Notas fixadas */}
          <section className="card grid gap-3 p-4" aria-labelledby="notas-titulo">
            <div className="flex items-center justify-between gap-3">
              <h2 id="notas-titulo" className="flex items-center gap-2 text-[15px] font-semibold">
                <NotebookPen size={17} className="text-ouro" aria-hidden="true" /> Notas fixadas
              </h2>
              <Link to="/notas" className="text-[13px] text-texto-2 hover:text-texto">
                Ver tudo
              </Link>
            </div>
            {pinned.length ? (
              <ul className="grid gap-2">
                {pinned.map((n) => (
                  <li key={n.id}>
                    <Link
                      to={`/notas/${n.id}`}
                      className="tint grid gap-1 rounded-xl p-3"
                      style={cssVars({ '--c': colorHex(n.color) })}
                    >
                      <span className="flex items-center gap-2 text-[14px] font-medium">
                        <span aria-hidden="true">{n.emoji}</span>
                        <span className="truncate">{n.title || 'Sem título'}</span>
                        <Pin size={13} className="ml-auto shrink-0 text-[var(--c)]" aria-label="Fixada" />
                      </span>
                      <span className="line-clamp-2 text-[12.5px] text-texto-2">
                        {previewLines(n.content, 2)
                          .map((l) => (l.kind === 'task' ? `${l.checked ? '☑' : '☐'} ${l.text}` : l.text))
                          .join(' · ') || 'Nota vazia'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13.5px] text-texto-3">Fixe uma nota para ela aparecer aqui.</p>
            )}
          </section>
        </div>
      </div>

      {menu && <StatusSheet target={menu} onClose={() => setMenu(null)} extra={editExtra} />}
    </div>
  );
}
