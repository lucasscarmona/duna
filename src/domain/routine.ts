import { addDays, isoWeekday } from '../lib/dates';
import type { CategoryId, ISODate, RoutineBlock, Weekday } from './types';

export const DAY_MIN = 1440;
export const MIN_DURATION = 5;
/**
 * Uma tarefa pode começar depois da meia-noite e ainda pertencer ao dia
 * anterior (ex.: leitura às 00:00 depois do dia de segunda). Nesse caso o
 * início fica entre 1440 e LATE_LIMIT (06:00 do dia seguinte).
 */
export const LATE_LIMIT = DAY_MIN + 6 * 60;
export const MAX_START = LATE_LIMIT - MIN_DURATION;
/** A tarefa é da madrugada do dia seguinte, mas conta no dia escolhido. */
export const isLateNight = (b: Pick<RoutineBlock, 'startMin'>) => b.startMin >= DAY_MIN;

export const endMin = (b: Pick<RoutineBlock, 'startMin' | 'durationMin'>) => b.startMin + b.durationMin;

export function byStart(a: RoutineBlock, b: RoutineBlock): number {
  return a.startMin - b.startMin || a.title.localeCompare(b.title, 'pt-BR');
}

/** A versão vale nesta data e cai neste dia da semana? (`wd`: o dia da semana da data, se já calculado) */
export function occursOn(b: RoutineBlock, date: ISODate, wd: Weekday = isoWeekday(date)): boolean {
  return !b.deletedAt && b.validFrom <= date && (b.validTo === null || date <= b.validTo) && b.days.includes(wd);
}

/** As versões que valem na data, sem ordenar (para contas; a tela usa `blocksOn`). */
export function scheduledOn(blocks: Iterable<RoutineBlock>, date: ISODate): RoutineBlock[] {
  const wd = isoWeekday(date);
  const out: RoutineBlock[] = [];
  for (const b of blocks) if (occursOn(b, date, wd)) out.push(b);
  return out;
}

/** Versão atual (a que aparece no editor da rotina). */
export function isCurrent(b: RoutineBlock): boolean {
  return !b.deletedAt && b.validTo === null;
}

export function blocksOn(blocks: Iterable<RoutineBlock>, date: ISODate): RoutineBlock[] {
  return scheduledOn(blocks, date).sort(byStart);
}

export function prevWeekday(wd: Weekday): Weekday {
  return (wd === 1 ? 7 : wd - 1) as Weekday;
}

export function nextWeekday(wd: Weekday): Weekday {
  return (wd === 7 ? 1 : wd + 1) as Weekday;
}

export interface Segment {
  block: RoutineBlock;
  start: number;
  end: number;
  /** true quando é a continuação de um bloco que começou no dia anterior. */
  continued: boolean;
}

/**
 * Trechos de um dia da semana no modelo da rotina. As tarefas do próprio dia
 * vêm inteiras (podem passar de 1440 se a grade for além da meia-noite); as do
 * dia anterior que entram na madrugada vêm como continuação, no horário deste dia.
 */
export function templateSegments(blocks: RoutineBlock[], wd: Weekday): Segment[] {
  const prev = prevWeekday(wd);
  const segs: Segment[] = [];
  for (const b of blocks) {
    if (b.days.includes(wd)) segs.push({ block: b, start: b.startMin, end: endMin(b), continued: false });
    if (b.days.includes(prev) && endMin(b) > DAY_MIN) {
      segs.push({ block: b, start: Math.max(b.startMin - DAY_MIN, 0), end: endMin(b) - DAY_MIN, continued: true });
    }
  }
  return segs.sort((a, b) => a.start - b.start || b.end - a.end);
}

/**
 * Parte visível de um trecho numa grade de gridStart a gridEnd (gridEnd pode
 * passar de 1440). A continuação do dia anterior só aparece a partir de onde
 * a coluna anterior parou, para nada ser desenhado duas vezes.
 */
export function visibleRange(seg: Segment, gridStart: number, gridEnd: number): { start: number; end: number } | null {
  const from = seg.continued ? Math.max(gridStart, gridEnd - DAY_MIN) : gridStart;
  const start = Math.max(seg.start, from);
  const end = Math.min(seg.end, gridEnd);
  return end > start ? { start, end } : null;
}

/** Trechos de uma data real (usado na tela Hoje). */
export function dateSegments(blocks: RoutineBlock[], date: ISODate): Segment[] {
  const segs: Segment[] = blocksOn(blocks, date).map((b) => ({
    block: b,
    start: b.startMin,
    end: endMin(b),
    continued: false,
  }));
  return segs;
}

export interface Placed<T> {
  item: T;
  col: number;
  cols: number;
}

/** Distribui itens sobrepostos lado a lado, como num calendário. */
export function layoutColumns<T extends { start: number; end: number }>(items: T[]): Placed<T>[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const result: Placed<T>[] = [];
  let cluster: Placed<T>[] = [];
  let colEnds: number[] = [];
  let clusterEnd = -Infinity;
  const flush = () => {
    for (const p of cluster) p.cols = colEnds.length;
    result.push(...cluster);
    cluster = [];
    colEnds = [];
    clusterEnd = -Infinity;
  };
  for (const item of sorted) {
    if (cluster.length && item.start >= clusterEnd) flush();
    let col = colEnds.findIndex((end) => end <= item.start);
    if (col === -1) {
      col = colEnds.length;
      colEnds.push(item.end);
    } else {
      colEnds[col] = item.end;
    }
    cluster.push({ item, col, cols: 1 });
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  if (cluster.length) flush();
  return result;
}

export interface WeeklyLoad {
  totalMin: number;
  byCategory: Partial<Record<CategoryId, number>>;
  byDay: Record<Weekday, number>;
}

/** Carga horária semanal do modelo atual. */
export function weeklyLoad(blocks: RoutineBlock[]): WeeklyLoad {
  const byDay: Record<Weekday, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
  const byCategory: Partial<Record<CategoryId, number>> = {};
  let totalMin = 0;
  for (const b of blocks) {
    for (const d of b.days) {
      byDay[d] += b.durationMin;
      totalMin += b.durationMin;
      byCategory[b.category] = (byCategory[b.category] ?? 0) + b.durationMin;
    }
  }
  return { totalMin, byCategory, byDay };
}

export type BlockPatch = Partial<
  Pick<RoutineBlock, 'title' | 'icon' | 'color' | 'category' | 'difficulty' | 'days' | 'startMin' | 'durationMin' | 'notes'>
>;

const VERSIONED_KEYS = ['title', 'icon', 'color', 'category', 'difficulty', 'days', 'startMin', 'durationMin'] as const;

function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => x === b[i]);
  return a === b;
}

export function normalizeDays(days: Weekday[]): Weekday[] {
  return [...new Set(days)].sort((a, b) => a - b);
}

export interface EditPlan {
  /** Mudanças na versão existente. */
  update: Partial<RoutineBlock>;
  /** Nova versão a partir de hoje, quando a edição precisa preservar o passado. */
  create: RoutineBlock | null;
}

/**
 * Editar uma tarefa sem reescrever o passado: se a versão já valia antes de
 * hoje e a mudança afeta o histórico, ela é encerrada ontem e uma nova versão
 * começa hoje com o mesmo seriesId.
 */
export function planBlockEdit(
  block: RoutineBlock,
  patch: BlockPatch,
  today: ISODate,
  ids: { newId: string; now: string },
): EditPlan {
  const clean: BlockPatch = { ...patch };
  if (clean.days) clean.days = normalizeDays(clean.days);
  const affectsHistory = VERSIONED_KEYS.some((k) => k in clean && !sameValue(block[k], clean[k]));
  if (!affectsHistory || block.validFrom >= today) {
    return { update: { ...clean, updatedAt: ids.now }, create: null };
  }
  return {
    update: { validTo: addDays(today, -1), updatedAt: ids.now },
    create: {
      ...block,
      ...clean,
      id: ids.newId,
      validFrom: today,
      validTo: null,
      createdAt: ids.now,
      updatedAt: ids.now,
      deletedAt: null,
    },
  };
}

/** Excluir a partir de hoje, mantendo o histórico dos dias anteriores. */
export function planBlockDelete(block: RoutineBlock, today: ISODate, now: string): Partial<RoutineBlock> {
  return block.validFrom >= today ? { deletedAt: now, updatedAt: now } : { validTo: addDays(today, -1), updatedAt: now };
}

export interface Overlap {
  block: RoutineBlock;
  day: Weekday;
}

/** Tarefas da rotina atual que se sobrepõem a um horário candidato. */
export function findOverlaps(
  blocks: RoutineBlock[],
  candidate: { seriesId?: string; days: Weekday[]; startMin: number; durationMin: number },
): Overlap[] {
  const out: Overlap[] = [];
  const s = candidate.startMin;
  const e = candidate.startMin + candidate.durationMin;
  for (const b of blocks) {
    if (candidate.seriesId && b.seriesId === candidate.seriesId) continue;
    const bs = b.startMin;
    const be = endMin(b);
    if (!(s < be && bs < e)) continue;
    for (const d of candidate.days) if (b.days.includes(d)) out.push({ block: b, day: d });
  }
  return out;
}

export function clampTiming(startMin: number, durationMin: number): { startMin: number; durationMin: number } {
  const start = Math.min(Math.max(Math.round(startMin), 0), MAX_START);
  const duration = Math.min(Math.max(Math.round(durationMin), MIN_DURATION), DAY_MIN);
  return { startMin: start, durationMin: duration };
}

export function snap(min: number, step: number): number {
  return Math.round(min / step) * step;
}
