import { addDays } from '../lib/dates';
import { STREAK_THRESHOLD } from './game';
import { blocksOn } from './routine';
import type { ID, ISODate, RoutineBlock, TaskLog } from './types';

/** Um registro por tarefa por dia: a chave é determinística (evita XP duplicado). */
export const logId = (seriesId: ID, date: ISODate) => `log:${seriesId}:${date}`;

export type LogLookup = (seriesId: ID, date: ISODate) => TaskLog | undefined;

export function makeLookup(logs: Record<ID, TaskLog>): LogLookup {
  return (seriesId, date) => {
    const log = logs[logId(seriesId, date)];
    return log && !log.deletedAt ? log : undefined;
  };
}

/** Só dá para marcar hoje e ontem ("esqueci de marcar"); depois o dia fecha. */
export function canCheck(date: ISODate, today: ISODate): boolean {
  return date <= today && date >= addDays(today, -1);
}

export type CellState = 'none' | 'done' | 'partial' | 'skipped' | 'missed' | 'pending' | 'late' | 'future';

export function cellState(scheduled: boolean, log: TaskLog | undefined, date: ISODate, today: ISODate): CellState {
  if (log) return log.status;
  if (!scheduled) return 'none';
  if (date > today) return 'future';
  if (date === today) return 'pending';
  if (date === addDays(today, -1)) return 'late';
  return 'missed';
}

export interface DayStats {
  total: number;
  done: number;
  partial: number;
  skipped: number;
  /** Tarefas que contam (as puladas com motivo não contam). */
  effective: number;
  /** Fração cumprida (parcial vale metade); null quando não havia nada para fazer. */
  ratio: number | null;
  perfect: boolean;
}

export function dayStats(blocks: RoutineBlock[], lookup: LogLookup, date: ISODate): DayStats {
  const scheduled = blocksOn(blocks, date);
  let done = 0;
  let partial = 0;
  let skipped = 0;
  for (const b of scheduled) {
    const log = lookup(b.seriesId, date);
    if (!log) continue;
    if (log.status === 'done') done++;
    else if (log.status === 'partial') partial++;
    else skipped++;
  }
  const effective = scheduled.length - skipped;
  return {
    total: scheduled.length,
    done,
    partial,
    skipped,
    effective,
    ratio: effective > 0 ? (done + partial * 0.5) / effective : null,
    perfect: effective > 0 && done === effective,
  };
}

function firstDate(blocks: RoutineBlock[]): ISODate | null {
  let first: ISODate | null = null;
  for (const b of blocks) if (!b.deletedAt && (first === null || b.validFrom < first)) first = b.validFrom;
  return first;
}

const MAX_LOOKBACK = 1100;

/**
 * Dias seguidos com pelo menos 70% da rotina cumprida. Dias sem nada agendado
 * (ou só com tarefas puladas com motivo) não quebram nem contam. Hoje só entra
 * quando já passou do mínimo; enquanto isso, a sequência não quebra.
 */
export function currentStreak(blocks: RoutineBlock[], lookup: LogLookup, today: ISODate): number {
  const first = firstDate(blocks);
  if (!first) return 0;
  let count = 0;
  let date = addDays(today, -1);
  for (let i = 0; i < MAX_LOOKBACK && date >= first; i++, date = addDays(date, -1)) {
    const { ratio } = dayStats(blocks, lookup, date);
    if (ratio === null) continue;
    if (ratio >= STREAK_THRESHOLD) count++;
    else break;
  }
  const todayRatio = dayStats(blocks, lookup, today).ratio;
  if (todayRatio !== null && todayRatio >= STREAK_THRESHOLD) count++;
  return count;
}

export function bestStreak(blocks: RoutineBlock[], lookup: LogLookup, today: ISODate): number {
  const first = firstDate(blocks);
  if (!first) return 0;
  let best = 0;
  let run = 0;
  let date = first > addDays(today, -MAX_LOOKBACK) ? first : addDays(today, -MAX_LOOKBACK);
  for (; date <= today; date = addDays(date, 1)) {
    const { ratio } = dayStats(blocks, lookup, date);
    if (ratio === null) continue;
    if (ratio >= STREAK_THRESHOLD) {
      run++;
      best = Math.max(best, run);
    } else if (date < today) {
      run = 0;
    }
  }
  return best;
}
