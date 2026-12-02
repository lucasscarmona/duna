import { diffDays, formatShortDate, isoWeekday, WEEKDAY_SHORT } from '../lib/dates';
import type { AgendaItem, ISODate, Priority } from './types';

export type HorizonId = 'atrasados' | 'hoje' | 'amanha' | 'semana' | 'mes' | 'depois' | 'sem-data';

export const HORIZONS: { id: HorizonId; label: string }[] = [
  { id: 'atrasados', label: 'Atrasados' },
  { id: 'hoje', label: 'Hoje' },
  { id: 'amanha', label: 'Amanhã' },
  { id: 'semana', label: 'Próximos 7 dias' },
  { id: 'mes', label: 'Próximos 30 dias' },
  { id: 'depois', label: 'Mais adiante' },
  { id: 'sem-data', label: 'Sem data' },
];

export function horizonOf(item: Pick<AgendaItem, 'date'>, today: ISODate): HorizonId {
  if (!item.date) return 'sem-data';
  const n = diffDays(today, item.date);
  if (n < 0) return 'atrasados';
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanha';
  if (n <= 7) return 'semana';
  if (n <= 30) return 'mes';
  return 'depois';
}

/** Dentro de cada grupo: mais prioritário primeiro, depois o prazo mais próximo. */
export function compareAgenda(a: AgendaItem, b: AgendaItem): number {
  return (
    b.priority - a.priority ||
    (a.date ?? '9999-12-31').localeCompare(b.date ?? '9999-12-31') ||
    (a.time ?? '99:99').localeCompare(b.time ?? '99:99') ||
    a.title.localeCompare(b.title, 'pt-BR')
  );
}

export interface AgendaGroup {
  id: HorizonId;
  label: string;
  items: AgendaItem[];
}

export function groupAgenda(items: AgendaItem[], today: ISODate): AgendaGroup[] {
  const map = new Map<HorizonId, AgendaItem[]>();
  for (const item of items) {
    if (item.deletedAt || item.done) continue;
    const h = horizonOf(item, today);
    const list = map.get(h);
    if (list) list.push(item);
    else map.set(h, [item]);
  }
  return HORIZONS.filter((h) => map.has(h.id)).map((h) => ({ ...h, items: map.get(h.id)!.sort(compareAgenda) }));
}

const WEIGHT: Record<Priority, number> = { 1: 1, 2: 2, 3: 4, 4: 8 };

/**
 * Urgência calculada: junta a prioridade escolhida com o tempo que falta.
 * Algo de prioridade baixa "esquenta" sozinho conforme o prazo chega.
 */
export function urgencyScore(item: AgendaItem, today: ISODate): number {
  const w = WEIGHT[item.priority];
  if (!item.date) return w * 0.05;
  const n = diffDays(today, item.date);
  if (n < 0) return w * (3 + Math.min(-n, 7));
  return w / (n + 1);
}

/** Os itens mais urgentes, para o destaque "Foco". */
export function focusItems(items: AgendaItem[], today: ISODate, limit = 3): AgendaItem[] {
  return items
    .filter((i) => !i.deletedAt && !i.done)
    .sort((a, b) => urgencyScore(b, today) - urgencyScore(a, today) || compareAgenda(a, b))
    .slice(0, limit);
}

export type CountdownTone = 'late' | 'soon' | 'normal';

export function countdown(item: Pick<AgendaItem, 'date' | 'time'>, today: ISODate): { text: string; tone: CountdownTone } {
  if (!item.date) return { text: 'Sem data', tone: 'normal' };
  const n = diffDays(today, item.date);
  const at = item.time ? ` às ${item.time}` : '';
  if (n < -1) return { text: `Atrasado há ${-n} dias`, tone: 'late' };
  if (n === -1) return { text: 'Atrasado desde ontem', tone: 'late' };
  if (n === 0) return { text: `Hoje${at}`, tone: 'soon' };
  if (n === 1) return { text: `Amanhã${at}`, tone: 'soon' };
  return { text: `Em ${n} dias`, tone: n <= 3 ? 'soon' : 'normal' };
}

/** "sex, 4 dez · 08:00" */
export function dueLabel(item: Pick<AgendaItem, 'date' | 'time'>): string {
  if (!item.date) return 'Sem data';
  const wd = WEEKDAY_SHORT[isoWeekday(item.date)].toLowerCase();
  return `${wd}, ${formatShortDate(item.date)}${item.time ? ` · ${item.time}` : ''}`;
}

export interface BossState {
  total: number;
  remaining: number;
  /** Vida restante, de 0 a 1. */
  hp: number;
}

/** Provas e projetos com subtarefas viram "chefões": cada subtarefa feita tira vida. */
export function bossState(item: Pick<AgendaItem, 'type' | 'subtasks'>): BossState | null {
  if ((item.type !== 'prova' && item.type !== 'projeto') || item.subtasks.length === 0) return null;
  const total = item.subtasks.length;
  const remaining = item.subtasks.filter((s) => !s.done).length;
  return { total, remaining, hp: remaining / total };
}
