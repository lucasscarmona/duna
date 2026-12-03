import { addDays, diffDays, startOfWeek, weekDates } from '../lib/dates';
import { CATEGORIES } from './constants';
import { blocksOn } from './routine';
import { dayStats, type LogLookup } from './tracking';
import type { CategoryId, DunaData, ISODate, LedgerEntry, RoutineBlock, TaskLog } from './types';

export type StatsPeriod = 'semana' | 'mes';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const monthStart = (iso: ISODate) => `${iso.slice(0, 7)}-01`;

/** Dias do período que contém `anchor`. */
export function periodDates(kind: StatsPeriod, anchor: ISODate, weekStartsOn: 0 | 1): ISODate[] {
  if (kind === 'semana') return weekDates(anchor, weekStartsOn);
  const first = monthStart(anchor);
  const out: ISODate[] = [];
  for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = addDays(d, 1)) out.push(d);
  return out;
}

/** Âncora do período anterior (-1) ou seguinte (+1). */
export function shiftPeriod(kind: StatsPeriod, anchor: ISODate, dir: -1 | 1, weekStartsOn: 0 | 1): ISODate {
  if (kind === 'semana') return addDays(startOfWeek(anchor, weekStartsOn), 7 * dir);
  const first = monthStart(anchor);
  return dir === 1 ? monthStart(addDays(first, 32)) : monthStart(addDays(first, -1));
}

/** "dezembro de 2026" */
export function monthLabel(anchor: ISODate): string {
  return `${MONTHS[Number(anchor.slice(5, 7)) - 1]} de ${anchor.slice(0, 4)}`;
}

/** Minutos que contam de um registro: feita vale tudo, parcial metade, pulada nada. */
export function loggedMinutes(log: TaskLog): number {
  if (log.status === 'done') return log.snapshot.durationMin;
  if (log.status === 'partial') return log.snapshot.durationMin / 2;
  return 0;
}

export interface DayPoint {
  date: ISODate;
  /** XP do dia (rotina, bônus e agenda). */
  xp: number;
  tasksDone: number;
  /** Fração da rotina cumprida; null quando não havia nada agendado. */
  ratio: number | null;
  perfect: boolean;
  minutes: number;
  /** Dia que ainda não chegou. */
  future: boolean;
}

export function dailyPoints(
  dates: ISODate[],
  blocks: RoutineBlock[],
  lookup: LogLookup,
  logs: Record<string, TaskLog>,
  ledger: Record<string, LedgerEntry>,
  today: ISODate,
): DayPoint[] {
  const inRange = new Set(dates);
  const xp = new Map<ISODate, number>();
  for (const e of Object.values(ledger)) {
    if (!e.deletedAt && e.xp > 0 && inRange.has(e.date)) xp.set(e.date, (xp.get(e.date) ?? 0) + e.xp);
  }
  const minutes = new Map<ISODate, number>();
  const done = new Map<ISODate, number>();
  for (const l of Object.values(logs)) {
    if (l.deletedAt || !inRange.has(l.date)) continue;
    minutes.set(l.date, (minutes.get(l.date) ?? 0) + loggedMinutes(l));
    if (l.status === 'done') done.set(l.date, (done.get(l.date) ?? 0) + 1);
  }
  return dates.map((date) => {
    const future = date > today;
    const s = future ? null : dayStats(blocks, lookup, date);
    return {
      date,
      xp: xp.get(date) ?? 0,
      tasksDone: done.get(date) ?? 0,
      ratio: s?.ratio ?? null,
      perfect: Boolean(s?.perfect && s.effective >= 3),
      minutes: minutes.get(date) ?? 0,
      future,
    };
  });
}

export interface PeriodSummary {
  xp: number;
  tasksDone: number;
  minutes: number;
  /** Média da fração cumprida nos dias que tinham rotina (até hoje). */
  avgRatio: number | null;
  perfectDays: number;
}

export function summarize(points: DayPoint[]): PeriodSummary {
  let xp = 0;
  let tasksDone = 0;
  let minutes = 0;
  let ratioSum = 0;
  let ratioDays = 0;
  let perfectDays = 0;
  for (const p of points) {
    xp += p.xp;
    tasksDone += p.tasksDone;
    minutes += p.minutes;
    if (p.ratio !== null) {
      ratioSum += p.ratio;
      ratioDays++;
    }
    if (p.perfect) perfectDays++;
  }
  return { xp, tasksDone, minutes, avgRatio: ratioDays ? ratioSum / ratioDays : null, perfectDays };
}

export interface CategoryMinutes {
  category: CategoryId;
  minutes: number;
}

/** Minutos por categoria no período, do maior para o menor (só as que têm tempo). */
export function minutesByCategory(logs: Record<string, TaskLog>, from: ISODate, to: ISODate): CategoryMinutes[] {
  const sum = new Map<CategoryId, number>();
  for (const l of Object.values(logs)) {
    if (l.deletedAt || l.date < from || l.date > to) continue;
    const m = loggedMinutes(l);
    if (m > 0) sum.set(l.snapshot.category, (sum.get(l.snapshot.category) ?? 0) + m);
  }
  return CATEGORIES.map((c) => ({ category: c.id, minutes: sum.get(c.id) ?? 0 }))
    .filter((c) => c.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
}

export interface WeekXp {
  /** Primeiro dia da semana. */
  start: ISODate;
  xp: number;
  /** XP acumulado até o fim da semana (contando tudo antes). */
  total: number;
}

/** XP das últimas `weeks` semanas (a atual é a última) e o total acumulado em cada uma. */
export function xpByWeek(ledger: Record<string, LedgerEntry>, today: ISODate, weekStartsOn: 0 | 1, weeks = 12): WeekXp[] {
  const firstStart = addDays(startOfWeek(today, weekStartsOn), -7 * (weeks - 1));
  const out: WeekXp[] = Array.from({ length: weeks }, (_, i) => ({ start: addDays(firstStart, 7 * i), xp: 0, total: 0 }));
  let before = 0;
  for (const e of Object.values(ledger)) {
    if (e.deletedAt || e.xp === 0) continue;
    if (e.date < firstStart) {
      before += e.xp;
      continue;
    }
    const idx = Math.floor(diffDays(firstStart, e.date) / 7);
    if (idx >= 0 && idx < weeks) out[idx].xp += e.xp;
  }
  let total = before;
  for (const w of out) {
    total += w.xp;
    w.total = total;
  }
  return out;
}

/** Tarefas agendadas no período até hoje (para saber se há o que mostrar). */
export function hasRoutineIn(blocks: RoutineBlock[], dates: ISODate[], today: ISODate): boolean {
  return dates.some((d) => d <= today && blocksOn(blocks, d).length > 0);
}

export interface ExtraSummary {
  focusMinutes: number;
  habitsDone: number;
  missionsDone: number;
}

/** Modo foco, hábitos e missões no período. */
export function extrasIn(d: Pick<DunaData, 'focus' | 'habits' | 'habitLogs' | 'ledger'>, from: ISODate, to: ISODate): ExtraSummary {
  const inRange = (date: ISODate) => date >= from && date <= to;
  let focusMinutes = 0;
  for (const f of Object.values(d.focus)) if (!f.deletedAt && inRange(f.date)) focusMinutes += f.minutes;
  let habitsDone = 0;
  for (const l of Object.values(d.habitLogs)) {
    const h = d.habits[l.habitId];
    if (!l.deletedAt && h && inRange(l.date) && l.count >= h.target) habitsDone++;
  }
  let missionsDone = 0;
  for (const e of Object.values(d.ledger)) if (!e.deletedAt && e.source === 'missao' && inRange(e.date)) missionsDone++;
  return { focusMinutes, habitsDone, missionsDone };
}
