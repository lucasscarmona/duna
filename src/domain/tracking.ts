import { addDays, isoWeekday } from '../lib/dates';
import { STREAK_THRESHOLD } from './game';
import { scheduledOn } from './routine';
import type { ID, ISODate, RoutineBlock, TaskLog, Weekday } from './types';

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
  return statsOf(scheduledOn(blocks, date), lookup, date);
}

function statsOf(scheduled: RoutineBlock[], lookup: LogLookup, date: ISODate): DayStats {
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

export interface StreakSummary {
  /** Sequência atual. */
  current: number;
  /** Maior sequência já feita (no máximo ~3 anos para trás). */
  best: number;
  /** Dias em que um escudo segurou a sequência (o mais antigo primeiro). */
  protectedDays: ISODate[];
  /** Escudos guardados que ainda não foram usados. */
  shieldsLeft: number;
}

type DayKind = 'ok' | 'fail' | 'neutral';

/**
 * Sequência: dias seguidos com pelo menos 70% da rotina cumprida. Dias sem nada
 * agendado (ou só com tarefas puladas com motivo) não quebram nem contam. Hoje
 * só entra quando já passou do mínimo; enquanto isso, a sequência não quebra.
 *
 * Escudos: um dia abaixo do mínimo consome um escudo e não quebra a sequência
 * (também não soma). Vale para um dia que ainda estava aberto quando o escudo foi
 * comprado (comprado até o dia seguinte). Um buraco de vários dias só é coberto
 * se houver escudo para todos; se não houver, a sequência quebra e os escudos
 * ficam guardados para a próxima vez. Sem sequência, não há o que proteger.
 *
 * Tudo é calculado a partir do histórico: não há "uso de escudo" gravado, então
 * aparelhos diferentes chegam sempre à mesma conta.
 */
export function streakSummary(
  blocks: RoutineBlock[],
  lookup: LogLookup,
  today: ISODate,
  shieldPurchases: ISODate[] = [],
): StreakSummary {
  const purchases = [...shieldPurchases].sort();
  const first = firstDate(blocks);
  if (!first) return { current: 0, best: 0, protectedDays: [], shieldsLeft: purchases.length };

  const start = first > addDays(today, -MAX_LOOKBACK) ? first : addDays(today, -MAX_LOOKBACK);
  const days: { date: ISODate; kind: DayKind }[] = [];
  // Percorre os dias em ordem com só as versões que valem naquele trecho (em vez de todas a cada dia).
  const versions = blocks.filter((b) => !b.deletedAt).sort((a, b) => (a.validFrom < b.validFrom ? -1 : a.validFrom > b.validFrom ? 1 : 0));
  let upcoming = 0;
  let active: RoutineBlock[] = [];
  let wd = isoWeekday(start);
  for (let date = start; date <= today; date = addDays(date, 1), wd = wd === 7 ? 1 : ((wd + 1) as Weekday)) {
    while (upcoming < versions.length && versions[upcoming].validFrom <= date) active.push(versions[upcoming++]);
    if (active.some((b) => b.validTo !== null && b.validTo < date)) active = active.filter((b) => b.validTo === null || b.validTo >= date);
    const { ratio } = statsOf(
      active.filter((b) => b.days.includes(wd)),
      lookup,
      date,
    );
    const ok = ratio !== null && ratio >= STREAK_THRESHOLD;
    const kind: DayKind = ok ? 'ok' : ratio === null || date === today ? 'neutral' : 'fail';
    days.push({ date, kind });
  }

  let run = 0;
  let best = 0;
  let next = 0; // próxima compra ainda não liberada
  let pool = 0; // escudos liberados e não usados
  const protectedDays: ISODate[] = [];

  for (let i = 0; i < days.length; ) {
    const day = days[i];
    if (day.kind === 'ok') {
      run++;
      best = Math.max(best, run);
      i++;
      continue;
    }
    if (day.kind === 'neutral') {
      i++;
      continue;
    }
    // Buraco: dias abaixo do mínimo até o próximo dia cumprido (ou até hoje).
    const gap: ISODate[] = [];
    let j = i;
    for (; j < days.length && days[j].kind !== 'ok'; j++) if (days[j].kind === 'fail') gap.push(days[j].date);
    let covered = run > 0;
    let n = next;
    let p = pool;
    for (const date of gap) {
      if (!covered) break;
      const deadline = addDays(date, 1);
      while (n < purchases.length && purchases[n] <= deadline) {
        n++;
        p++;
      }
      if (p === 0) covered = false;
      else p--;
    }
    if (covered) {
      next = n;
      pool = p;
      protectedDays.push(...gap);
    } else {
      run = 0;
    }
    i = j;
  }

  return { current: run, best, protectedDays, shieldsLeft: pool + purchases.length - next };
}

export function currentStreak(blocks: RoutineBlock[], lookup: LogLookup, today: ISODate): number {
  return streakSummary(blocks, lookup, today).current;
}

export function bestStreak(blocks: RoutineBlock[], lookup: LogLookup, today: ISODate): number {
  return streakSummary(blocks, lookup, today).best;
}
