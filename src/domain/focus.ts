import type { FocusPrefs, FocusSession, ID, ISODate, LedgerEntry, TaskColorId } from './types';

/*
 * Modo foco: ciclos de foco com pausas entre eles (estilo Pomodoro). O cronômetro
 * guarda só horários (início e duração de cada trecho), então continua certo se a
 * tela apagar ou o app for para segundo plano: ao voltar, `advanceFocus` alcança
 * o que aconteceu nesse meio-tempo.
 */

export const FOCUS_OPTIONS = [15, 25, 45, 50] as const;
export const BREAK_OPTIONS = [5, 10, 15] as const;
export const DEFAULT_FOCUS: FocusPrefs = { focusMin: 25, breakMin: 5 };
export const MAX_CYCLES = 8;
/** Âmbar por ciclo completo de pelo menos 15 min, no máximo 4 por dia. */
export const FOCUS_REWARD = { minMinutes: 15, amber: 5, perDay: 4 } as const;

const MIN = 60_000;

export type FocusPhase = 'foco' | 'pausa' | 'pronto' | 'fim';

export interface FocusRun {
  id: string;
  /** Tarefa da rotina (seriesId) ou null no foco livre. */
  seriesId: ID | null;
  /** Dia (lógico) da tarefa, ou de quando o foco começou. */
  date: ISODate;
  title: string;
  icon: string;
  color: TaskColorId;
  focusMin: number;
  breakMin: number;
  /** Ciclos de foco combinados. */
  cycles: number;
  /** Ciclo atual (começa em 1). */
  cycle: number;
  /** Marcar a tarefa como feita quando o último ciclo terminar. */
  markDone: boolean;
  phase: FocusPhase;
  /** Início do trecho atual (ms), já descontadas as pausas manuais. */
  phaseStart: number;
  phaseMs: number;
  /** Pausado pela pessoa desde (ms). */
  pausedAt: number | null;
  /** Minutos de foco já concluídos em ciclos completos. */
  focusedMin: number;
  startedAt: number;
}

export type FocusEvent =
  /** Um ciclo de foco chegou ao fim. */
  | { type: 'foco-fim'; cycle: number; minutes: number; startedAt: number; last: boolean }
  /** A pausa acabou: espera a pessoa começar o próximo ciclo. */
  | { type: 'pausa-fim' };

export interface StartFocus {
  id: string;
  seriesId: ID | null;
  date: ISODate;
  title: string;
  icon: string;
  color: TaskColorId;
  focusMin: number;
  breakMin: number;
  cycles: number;
  markDone: boolean;
}

export function startFocus(opts: StartFocus, now: number): FocusRun {
  return {
    ...opts,
    cycles: Math.min(MAX_CYCLES, Math.max(1, Math.round(opts.cycles))),
    cycle: 1,
    phase: 'foco',
    phaseStart: now,
    phaseMs: opts.focusMin * MIN,
    pausedAt: null,
    focusedMin: 0,
    startedAt: now,
  };
}

/** Quantos ciclos cabem em `minutes` (foco + pausas entre eles); pelo menos 1. */
export function cyclesThatFit(minutes: number, focusMin: number, breakMin: number): number {
  const n = Math.floor((minutes + breakMin) / (focusMin + breakMin));
  return Math.min(MAX_CYCLES, Math.max(1, n));
}

/** Duração total combinada, em minutos (sem a pausa depois do último ciclo). */
export function plannedMinutes(cycles: number, focusMin: number, breakMin: number): number {
  return cycles * focusMin + (cycles - 1) * breakMin;
}

export function remainingMs(run: FocusRun, now: number): number {
  if (run.phase !== 'foco' && run.phase !== 'pausa') return 0;
  return Math.max(0, run.phaseStart + run.phaseMs - (run.pausedAt ?? now));
}

/** Leva o cronômetro até `now`, devolvendo o que terminou nesse meio-tempo. */
export function advanceFocus(run: FocusRun, now: number): { run: FocusRun; events: FocusEvent[] } {
  const events: FocusEvent[] = [];
  let r = run;
  if (r.pausedAt !== null) return { run: r, events };
  for (;;) {
    const end = r.phaseStart + r.phaseMs;
    if (r.phase === 'foco' && now >= end) {
      const last = r.cycle >= r.cycles;
      events.push({ type: 'foco-fim', cycle: r.cycle, minutes: r.focusMin, startedAt: r.phaseStart, last });
      r = { ...r, focusedMin: r.focusedMin + r.focusMin };
      r = last ? { ...r, phase: 'fim' } : { ...r, phase: 'pausa', phaseStart: end, phaseMs: r.breakMin * MIN };
      continue;
    }
    if (r.phase === 'pausa' && now >= end) {
      events.push({ type: 'pausa-fim' });
      r = { ...r, phase: 'pronto' };
    }
    return { run: r, events };
  }
}

export function pauseFocus(run: FocusRun, now: number): FocusRun {
  if (run.pausedAt !== null || (run.phase !== 'foco' && run.phase !== 'pausa')) return run;
  return { ...run, pausedAt: now };
}

export function resumeFocus(run: FocusRun, now: number): FocusRun {
  if (run.pausedAt === null) return run;
  return { ...run, phaseStart: run.phaseStart + (now - run.pausedAt), pausedAt: null };
}

/** Começa o próximo ciclo (depois da pausa, ou pulando o resto dela). */
export function nextCycle(run: FocusRun, now: number): FocusRun {
  if (run.phase !== 'pausa' && run.phase !== 'pronto') return run;
  return { ...run, cycle: run.cycle + 1, phase: 'foco', phaseStart: now, phaseMs: run.focusMin * MIN, pausedAt: null };
}

/** Encerra antes da hora. Devolve os minutos do ciclo interrompido (0 fora do foco). */
export function stopFocus(run: FocusRun, now: number): { run: FocusRun; partialMin: number; startedAt: number } {
  const partialMin = run.phase === 'foco' ? Math.floor(Math.max(0, (run.pausedAt ?? now) - run.phaseStart) / MIN) : 0;
  return { run: { ...run, phase: 'fim', pausedAt: null }, partialMin, startedAt: run.phaseStart };
}

/** Minutos de foco num dia. */
export function focusMinutesOn(focus: Record<ID, FocusSession>, date: ISODate): number {
  let sum = 0;
  for (const s of Object.values(focus)) if (!s.deletedAt && s.date === date) sum += s.minutes;
  return sum;
}

/** Quantos ciclos já renderam Âmbar no dia. */
export function focusRewardsOn(ledger: Record<ID, LedgerEntry>, date: ISODate): number {
  let n = 0;
  for (const e of Object.values(ledger)) if (!e.deletedAt && e.source === 'foco' && e.date === date) n++;
  return n;
}

/** "05:07" */
export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
