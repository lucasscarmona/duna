import { addDays, startOfWeek } from '../lib/dates';
import type { AgendaItem, ISODate } from './types';

/* Calendário do mês: semanas inteiras, começando no dia escolhido nas configurações. */

export interface YearMonth {
  year: number;
  /** 1 a 12 */
  month: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

export const monthOf = (iso: ISODate): YearMonth => ({ year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) });

export const firstOfMonth = ({ year, month }: YearMonth): ISODate => `${year}-${pad(month)}-01`;

export function addMonths({ year, month }: YearMonth, n: number): YearMonth {
  const total = year * 12 + (month - 1) + n;
  return { year: Math.floor(total / 12), month: (total % 12) + 1 };
}

export function daysInMonth({ year, month }: YearMonth): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export const inMonth = (iso: ISODate, ym: YearMonth) => iso.startsWith(`${ym.year}-${pad(ym.month)}-`);

/** Dias da grade do mês: de 4 a 6 semanas completas. */
export function monthGrid(ym: YearMonth, weekStartsOn: 0 | 1): ISODate[] {
  const first = firstOfMonth(ym);
  const last = addDays(first, daysInMonth(ym) - 1);
  const out: ISODate[] = [];
  for (let d = startOfWeek(first, weekStartsOn); out.length % 7 !== 0 || d <= last; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Itens com data agrupados por dia, na ordem de horário (dia todo primeiro). */
export function itemsByDate(items: AgendaItem[]): Map<ISODate, AgendaItem[]> {
  const map = new Map<ISODate, AgendaItem[]>();
  for (const item of items) {
    if (!item.date || item.deletedAt) continue;
    const list = map.get(item.date);
    if (list) list.push(item);
    else map.set(item.date, [item]);
  }
  for (const list of map.values()) {
    list.sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '') || b.priority - a.priority || a.title.localeCompare(b.title, 'pt-BR'));
  }
  return map;
}
