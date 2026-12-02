import type { ISODate, Weekday } from '../domain/types';

const pad = (n: number) => String(n).padStart(2, '0');

function ymd(iso: ISODate): [number, number, number] {
  const [y, m, d] = iso.split('-').map(Number);
  return [y, m - 1, d];
}

/** Data local (não UTC) no formato AAAA-MM-DD. */
export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISODate(iso: ISODate): Date {
  const [y, m, d] = ymd(iso);
  return new Date(y, m, d);
}

export function addDays(iso: ISODate, n: number): ISODate {
  const [y, m, d] = ymd(iso);
  const t = new Date(Date.UTC(y, m, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Quantos dias de `a` até `b` (b − a). */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86_400_000);
}

/** 1 = segunda … 7 = domingo. */
export function isoWeekday(iso: ISODate): Weekday {
  const js = new Date(Date.UTC(...ymd(iso))).getUTCDay();
  return (js === 0 ? 7 : js) as Weekday;
}

/**
 * O "hoje" do usuário: antes da hora de virada (ex.: 03:00), ainda vale o dia
 * anterior. Quem estuda até 1h da manhã não perde o dia.
 */
export function logicalDate(now: Date, dayStartHour: number): ISODate {
  const today = toISODate(now);
  return now.getHours() < dayStartHour ? addDays(today, -1) : today;
}

/** Minutos desde a meia-noite de `date` (passa de 1440 na madrugada seguinte). */
export function minutesIntoDay(now: Date, date: ISODate): number {
  const local = now.getHours() * 60 + now.getMinutes();
  return local + diffDays(date, toISODate(now)) * 1440;
}

export function startOfWeek(iso: ISODate, weekStartsOn: 0 | 1): ISODate {
  const wd = isoWeekday(iso);
  const offset = weekStartsOn === 1 ? wd - 1 : wd % 7;
  return addDays(iso, -offset);
}

export function weekDates(iso: ISODate, weekStartsOn: 0 | 1): ISODate[] {
  const start = startOfWeek(iso, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function weekdayOrder(weekStartsOn: 0 | 1): Weekday[] {
  return weekStartsOn === 1 ? [1, 2, 3, 4, 5, 6, 7] : [7, 1, 2, 3, 4, 5, 6];
}

export const WEEKDAY_SHORT: Record<Weekday, string> = {
  1: 'Seg',
  2: 'Ter',
  3: 'Qua',
  4: 'Qui',
  5: 'Sex',
  6: 'Sáb',
  7: 'Dom',
};

export const WEEKDAY_LONG: Record<Weekday, string> = {
  1: 'Segunda',
  2: 'Terça',
  3: 'Quarta',
  4: 'Quinta',
  5: 'Sexta',
  6: 'Sábado',
  7: 'Domingo',
};

export const WEEKDAY_INITIAL: Record<Weekday, string> = { 1: 'S', 2: 'T', 3: 'Q', 4: 'Q', 5: 'S', 6: 'S', 7: 'D' };

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "Quarta, 2 de dezembro" */
export function formatLongDate(iso: ISODate): string {
  const [, m, d] = ymd(iso);
  return `${WEEKDAY_LONG[isoWeekday(iso)]}, ${d} de ${MONTHS[m]}`;
}

/** "2 dez" */
export function formatShortDate(iso: ISODate): string {
  const [, m, d] = ymd(iso);
  return `${d} ${MONTHS_SHORT[m]}`;
}

/** "qua, 2 dez" */
export function formatWeekdayDate(iso: ISODate): string {
  return `${WEEKDAY_SHORT[isoWeekday(iso)].toLowerCase()}, ${formatShortDate(iso)}`;
}

/** "30 nov – 6 dez" */
export function formatRange(from: ISODate, to: ISODate): string {
  return `${formatShortDate(from)} – ${formatShortDate(to)}`;
}

/** Minutos → "HH:MM" (passa da meia-noite volta para 00:00). */
export function formatMinutes(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export function parseHHMM(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

/** 45 → "45 min", 90 → "1h30", 120 → "2h" */
export function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${pad(m)}` : `${h}h`;
}

/** "hoje", "amanhã", "em 3 dias", "ontem", "há 2 dias" */
export function relativeDay(target: ISODate, today: ISODate): string {
  const n = diffDays(today, target);
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n === -1) return 'ontem';
  return n > 1 ? `em ${n} dias` : `há ${-n} dias`;
}

export function nowISO(): string {
  return new Date().toISOString();
}
