import { Check, ChevronDown, Gem, Minus, Pause, Play, Plus, SkipForward, Square, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { TaskIcon } from '../../components/icons';
import { Button, IconButton } from '../../components/ui/Button';
import { Field, FieldGroup, Segmented, Toggle } from '../../components/ui/controls';
import { Sheet } from '../../components/ui/Sheet';
import { colorHex } from '../../domain/constants';
import {
  BREAK_OPTIONS,
  cyclesThatFit,
  FOCUS_OPTIONS,
  FOCUS_REWARD,
  formatClock,
  MAX_CYCLES,
  plannedMinutes,
  remainingMs,
  type FocusRun,
} from '../../domain/focus';
import type { MascotMood } from '../../domain/mascot';
import { blocksOn, endMin } from '../../domain/routine';
import type { ISODate, RoutineBlock } from '../../domain/types';
import { Mascot } from '../../game/Mascot';
import { addDays, formatMinutes, minutesIntoDay } from '../../lib/dates';
import { cssVars } from '../../lib/style';
import { updateSettings } from '../../store/actions';
import { useBlocks, useLookup, useNow, useToday } from '../../store/hooks';
import { useData } from '../../store/store';
import { beginFocus, closeFocus, finishFocus, isActive, startNextCycle, togglePause, useFocus, useFocusClock } from './focusStore';

const LIVRE = 'livre';

/** Mantém a tela acesa enquanto o foco roda (onde o navegador permite). */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock
        .request('screen')
        .then((l) => {
          if (cancelled) void l.release();
          else lock = l;
        })
        .catch(() => undefined);
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release().catch(() => undefined);
    };
  }, [on]);
}

function Shell({ children, onClose, closeLabel }: { children: ReactNode; onClose: () => void; closeLabel: string }) {
  return (
    <div className="min-h-dvh bg-noite pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col px-4 py-4 sm:py-8">
        <header className="mb-4 flex items-center justify-between gap-3">
          <p className="eyebrow">Modo foco</p>
          <IconButton label={closeLabel} onClick={onClose}>
            {closeLabel.startsWith('Voltar') ? <ChevronDown size={20} /> : <X size={20} />}
          </IconButton>
        </header>
        {children}
      </div>
    </div>
  );
}

interface Target {
  block: RoutineBlock;
  date: ISODate;
}

/* ------------------------------------------------------------------ */
/* Preparar                                                            */
/* ------------------------------------------------------------------ */

function Setup() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const blocks = useBlocks();
  const lookup = useLookup();
  const today = useToday();
  const now = useNow();
  const prefs = useData((d) => d.settings.focus);
  const minute = minutesIntoDay(now, today);

  // Tarefas de hoje (e a de ontem que passou da meia-noite, se veio do link).
  const targets = useMemo<Target[]>(() => {
    const list: Target[] = blocksOn(blocks, today).map((block) => ({ block, date: today }));
    const date = params.get('data');
    const sid = params.get('tarefa');
    if (sid && date && date !== today && date === addDays(today, -1)) {
      const b = blocksOn(blocks, date).find((x) => x.seriesId === sid);
      if (b) list.unshift({ block: b, date });
    }
    return list;
  }, [blocks, today, params]);

  const initialChoice = (() => {
    const sid = params.get('tarefa');
    if (sid && targets.some((t) => t.block.seriesId === sid)) return sid;
    if (params.has('livre')) return LIVRE;
    const current = targets.find((t) => t.date === today && t.block.startMin <= minute && minute < endMin(t.block));
    return current?.block.seriesId ?? LIVRE;
  })();

  const [choice, setChoice] = useState(initialChoice);
  const [focusMin, setFocusMin] = useState(prefs.focusMin);
  const [breakMin, setBreakMin] = useState(prefs.breakMin);
  const [cyclesSet, setCyclesSet] = useState<number | null>(null);
  const [markDoneSet, setMarkDoneSet] = useState<boolean | null>(null);

  const target = targets.find((t) => t.block.seriesId === choice) ?? null;
  const offset = target ? (target.date === today ? 0 : -1440) : 0;
  const taskLeft = target
    ? (() => {
        const start = target.block.startMin + offset;
        const end = endMin(target.block) + offset;
        return minute >= start && minute < end ? end - minute : target.block.durationMin;
      })()
    : null;
  const suggested = taskLeft === null ? 1 : cyclesThatFit(taskLeft, focusMin, breakMin);
  const cycles = cyclesSet ?? suggested;
  const alreadyDone = target ? lookup(target.block.seriesId, target.date)?.status === 'done' : false;
  const markDone = target !== null && !alreadyDone && (markDoneSet ?? true);
  const total = plannedMinutes(cycles, focusMin, breakMin);

  const start = () => {
    if (focusMin !== prefs.focusMin || breakMin !== prefs.breakMin) updateSettings({ focus: { focusMin, breakMin } });
    beginFocus({
      seriesId: target?.block.seriesId ?? null,
      date: target?.date ?? today,
      title: target?.block.title ?? 'Foco livre',
      icon: target?.block.icon ?? 'brain',
      color: target?.block.color ?? 'crepusculo',
      focusMin,
      breakMin,
      cycles,
      markDone,
    });
  };

  return (
    <Shell onClose={() => navigate(-1)} closeLabel="Fechar">
      <h1 className="mb-1 text-[26px] leading-tight font-semibold">Hora de focar</h1>
      <p className="mb-6 text-[14px] text-texto-2">Ciclos de foco com pausas curtas entre eles. A tela fica só com o cronômetro.</p>
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          start();
        }}
      >
        <Field label="No que você vai focar?" htmlFor="foco-tarefa">
          <select
            id="foco-tarefa"
            className="field"
            value={choice}
            onChange={(e) => {
              setChoice(e.target.value);
              setCyclesSet(null);
            }}
          >
            <option value={LIVRE}>Foco livre (sem tarefa)</option>
            {targets.map((t) => (
              <option key={`${t.date}:${t.block.seriesId}`} value={t.block.seriesId}>
                {formatMinutes(t.block.startMin)} · {t.block.title}
                {lookup(t.block.seriesId, t.date)?.status === 'done' ? ' (feita)' : ''}
              </option>
            ))}
          </select>
        </Field>

        <FieldGroup label="Tempo de foco">
          <Segmented
            label="Tempo de foco"
            value={focusMin}
            onChange={(v) => {
              setFocusMin(v);
              setCyclesSet(null);
            }}
            options={FOCUS_OPTIONS.map((m) => ({ value: m as number, label: `${m} min` }))}
          />
        </FieldGroup>
        <FieldGroup label="Pausa entre os ciclos">
          <Segmented
            label="Pausa entre os ciclos"
            value={breakMin}
            onChange={(v) => {
              setBreakMin(v);
              setCyclesSet(null);
            }}
            options={BREAK_OPTIONS.map((m) => ({ value: m as number, label: `${m} min` }))}
          />
        </FieldGroup>

        <FieldGroup
          label="Ciclos"
          hint={`${cycles === 1 ? '1 ciclo' : `${cycles} ciclos`} de ${focusMin} min${cycles > 1 ? ` com pausas de ${breakMin}` : ''}. Termina por volta de ${formatMinutes(
            minute + total,
          )}.`}
        >
          <div className="flex items-center gap-3">
            <IconButton label="Menos um ciclo" onClick={() => setCyclesSet(Math.max(1, cycles - 1))} disabled={cycles <= 1}>
              <Minus size={18} />
            </IconButton>
            <output className="min-w-[2ch] text-center font-game text-[22px]" aria-live="polite">
              {cycles}
            </output>
            <IconButton label="Mais um ciclo" onClick={() => setCyclesSet(Math.min(MAX_CYCLES, cycles + 1))} disabled={cycles >= MAX_CYCLES}>
              <Plus size={18} />
            </IconButton>
            {taskLeft !== null && cyclesSet === null && <span className="text-[13px] text-texto-3">Cabe no tempo da tarefa</span>}
          </div>
        </FieldGroup>

        {target && !alreadyDone && (
          <Toggle
            checked={markDone}
            onChange={(v) => setMarkDoneSet(v)}
            label="Marcar a tarefa como feita no fim"
            hint="Quando o último ciclo terminar, a tarefa é concluída sozinha."
          />
        )}

        <p className="flex items-start gap-2 rounded-xl border border-linha bg-pedra-2 p-3 text-[13px] text-texto-2">
          <Gem size={16} className="mt-0.5 shrink-0 text-ouro" aria-hidden="true" />
          Cada ciclo completo de {FOCUS_REWARD.minMinutes} min ou mais rende {FOCUS_REWARD.amber} Âmbar (até {FOCUS_REWARD.perDay} por dia).
        </p>

        <Button type="submit" variant="primary" size="lg" icon={<Play size={18} />}>
          Começar
        </Button>
      </form>
    </Shell>
  );
}

/* ------------------------------------------------------------------ */
/* Rodando                                                             */
/* ------------------------------------------------------------------ */

function Ring({ value, color, children }: { value: number; color: string; children: ReactNode }) {
  const r = 120;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[290px]">
      <svg viewBox="0 0 260 260" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        <circle cx="130" cy="130" r={r} fill="none" stroke="var(--color-pedra-3)" strokeWidth="10" />
        <circle
          cx="130"
          cy="130"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))}
          className="transition-[stroke-dashoffset] duration-1000 ease-linear"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

function Dots({ run }: { run: FocusRun }) {
  return (
    <ol className="flex justify-center gap-1.5" aria-label={`Ciclo ${run.cycle} de ${run.cycles}`}>
      {Array.from({ length: run.cycles }, (_, i) => {
        const n = i + 1;
        const done = n < run.cycle || (n === run.cycle && run.phase !== 'foco');
        return (
          <li
            key={n}
            className={`size-2.5 rounded-full ${done ? 'bg-oasis' : n === run.cycle ? 'bg-[var(--c)]' : 'bg-pedra-3'}`}
            aria-hidden="true"
          />
        );
      })}
    </ol>
  );
}

function FinishSheet({ run, onClose }: { run: FocusRun; onClose: () => void }) {
  const lookup = useLookup();
  const done = run.seriesId ? lookup(run.seriesId, run.date)?.status === 'done' : true;
  const finish = (mark: 'done' | 'partial' | null) => {
    finishFocus(mark);
    onClose();
  };
  return (
    <Sheet open size="sm" onClose={onClose} title="Terminar o foco?">
      <div className="grid gap-2 pb-2">
        <p className="mb-2 text-[14px] text-texto-2">Os minutos que você já focou ficam guardados.</p>
        {run.seriesId && !done ? (
          <>
            <Button variant="primary" icon={<Check size={17} />} onClick={() => finish('done')}>
              Terminar e marcar como feita
            </Button>
            <Button onClick={() => finish('partial')}>Terminar e marcar como parcial</Button>
            <Button variant="ghost" onClick={() => finish(null)}>
              Só terminar
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={() => finish(null)}>
            Terminar
          </Button>
        )}
        <Button variant="ghost" onClick={onClose}>
          Continuar focando
        </Button>
      </div>
    </Sheet>
  );
}

function Running({ run, now }: { run: FocusRun; now: number }) {
  const navigate = useNavigate();
  const [finishing, setFinishing] = useState(false);
  const hex = colorHex(run.color);
  const paused = run.pausedAt !== null;
  const left = remainingMs(run, now);
  const ready = run.phase === 'pronto';
  const color = run.phase === 'foco' ? hex : 'var(--color-oasis)';
  const value = ready ? 1 : 1 - left / run.phaseMs;
  const mood: MascotMood = paused || ready ? 'feliz' : run.phase === 'foco' ? 'foco' : 'sono';
  useWakeLock(!paused);

  useEffect(() => {
    const label = ready ? 'Pausa encerrada' : `${formatClock(left)} · ${run.phase === 'foco' ? 'Foco' : 'Pausa'}`;
    document.title = `${label} · Duna`;
    return () => {
      document.title = 'Duna';
    };
  }, [left, ready, run.phase]);

  return (
    <Shell onClose={() => navigate('/')} closeLabel="Voltar ao app (o foco continua)">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 pb-6" style={cssVars({ '--c': hex })}>
        <div className="flex items-center gap-2 text-[15px] font-medium text-texto-2">
          <TaskIcon id={run.icon} size={17} className="text-[var(--c)]" />
          <span className="max-w-[28ch] truncate">{run.title}</span>
        </div>
        <Ring value={value} color={color}>
          <div className="grid justify-items-center gap-1">
            <Mascot mood={mood} bob={!paused} className="mb-1 size-14" />
            <p className={`eyebrow ${run.phase === 'foco' ? 'text-[var(--c)]' : 'text-oasis'}`}>
              {ready ? 'Pausa encerrada' : paused ? 'Pausado' : run.phase === 'foco' ? 'Foco' : 'Pausa'}
            </p>
            <p className="font-game text-[56px] leading-none tabular-nums" role="timer" aria-live="off">
              {ready ? formatClock(0) : formatClock(left)}
            </p>
            <p className="text-[13px] text-texto-3">
              Ciclo {run.cycle} de {run.cycles}
            </p>
          </div>
        </Ring>
        <Dots run={run} />
        <p className="sr-only" aria-live="polite">
          {ready ? 'A pausa acabou.' : run.phase === 'pausa' ? 'Hora da pausa.' : ''}
        </p>

        <div className="grid w-full max-w-[320px] gap-2">
          {ready ? (
            <Button variant="primary" size="lg" icon={<Play size={18} />} onClick={startNextCycle}>
              Começar o ciclo {run.cycle + 1}
            </Button>
          ) : (
            <Button variant="primary" size="lg" icon={paused ? <Play size={18} /> : <Pause size={18} />} onClick={togglePause}>
              {paused ? 'Continuar' : 'Pausar'}
            </Button>
          )}
          {run.phase === 'pausa' && (
            <Button icon={<SkipForward size={17} />} onClick={startNextCycle}>
              Pular a pausa
            </Button>
          )}
          <Button variant="ghost" icon={<Square size={15} />} onClick={() => setFinishing(true)}>
            Terminar
          </Button>
        </div>
      </div>
      {finishing && <FinishSheet run={run} onClose={() => setFinishing(false)} />}
    </Shell>
  );
}

/* ------------------------------------------------------------------ */
/* Fim                                                                 */
/* ------------------------------------------------------------------ */

function Summary() {
  const navigate = useNavigate();
  const summary = useFocus((s) => s.summary);
  const close = () => {
    closeFocus();
    navigate('/');
  };
  const statusText = summary.task?.status === 'done' ? 'marcada como feita' : 'marcada como parcial';
  return (
    <Shell onClose={close} closeLabel="Fechar">
      <div className="flex flex-1 flex-col items-center justify-center gap-5 pb-10 text-center">
        <Mascot mood={summary.minutes > 0 ? 'festa' : 'feliz'} className="size-24" />
        <div className="grid gap-1">
          <h1 className="text-[26px] font-semibold">{summary.minutes > 0 ? 'Foco concluído' : 'Foco encerrado'}</h1>
          <p className="text-[15px] text-texto-2">
            {summary.minutes > 0 ? `${summary.minutes} min de foco` : 'Nenhum minuto contado desta vez.'}
            {summary.cycles > 0 && ` · ${summary.cycles === 1 ? '1 ciclo completo' : `${summary.cycles} ciclos completos`}`}
          </p>
        </div>
        <ul className="grid gap-2 text-[14.5px]">
          {summary.task && (
            <li>
              <strong>{summary.task.title}</strong> {statusText}
              {summary.task.xp > 0 && <span className="ml-1 font-game text-crepusculo">+{summary.task.xp} XP</span>}
            </li>
          )}
          {summary.amber > 0 && <li className="font-semibold text-ouro">+{summary.amber} Âmbar pelos ciclos</li>}
        </ul>
        <Button variant="primary" size="lg" onClick={close} className="w-full max-w-[320px]">
          Voltar para Hoje
        </Button>
      </div>
    </Shell>
  );
}

export function FocusPage() {
  const run = useFocus((s) => s.run);
  const now = useFocusClock();
  if (!run) return <Setup />;
  if (isActive(run)) return <Running run={run} now={now} />;
  return <Summary />;
}
