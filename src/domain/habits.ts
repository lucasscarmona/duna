import { addDays, isoWeekday } from '../lib/dates';
import type { CategoryId, Habit, HabitLog, ID, ISODate, LedgerEntry, TaskColorId } from './types';

/*
 * Hábitos sem horário: coisas do dia que não têm hora marcada (beber água,
 * ler, alongar). Cada hábito tem uma meta por dia (1 = só marcar) e os dias
 * da semana em que vale. Cumprir a meta rende um pouco de XP, com teto diário.
 */

export const HABIT_TITLE_MAX = 40;
export const HABIT_TARGET_MAX = 20;
/** XP por hábito cumprido no dia. */
export const HABIT_XP = 5;
/** Teto diário de XP vindo de hábitos (desestimula criar hábitos só para ganhar XP). */
export const HABIT_DAILY_XP_CAP = 25;

/** Id determinístico do registro do dia: dois aparelhos nunca criam dois. */
export const habitLogId = (habitId: ID, date: ISODate) => `${habitId}:${date}`;

export interface HabitSuggestion {
  title: string;
  icon: string;
  color: TaskColorId;
  category: CategoryId;
  target: number;
}

export const HABIT_SUGGESTIONS: HabitSuggestion[] = [
  { title: 'Beber água', icon: 'droplets', color: 'miragem', category: 'saude', target: 8 },
  { title: 'Ler 10 páginas', icon: 'book-marked', color: 'crepusculo', category: 'estudo', target: 1 },
  { title: 'Alongar', icon: 'activity', color: 'palmeira', category: 'saude', target: 1 },
  { title: 'Meditar', icon: 'brain', color: 'anil', category: 'descanso', target: 1 },
  { title: 'Arrumar a cama', icon: 'bed', color: 'ouro', category: 'casa', target: 1 },
  { title: 'Tomar remédio', icon: 'pill', color: 'rosa', category: 'saude', target: 1 },
];

export function clampHabitTarget(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(HABIT_TARGET_MAX, Math.max(1, Math.round(value)));
}

/** O hábito vale neste dia? (dia da semana certo, já criado e não excluído) */
export function habitOn(habit: Habit, date: ISODate): boolean {
  return !habit.deletedAt && habit.since <= date && habit.days.includes(isoWeekday(date));
}

/** Hábitos do dia, na ordem em que foram criados. */
export function habitsOn(habits: Record<ID, Habit> | Habit[], date: ISODate): Habit[] {
  const list = Array.isArray(habits) ? habits : Object.values(habits);
  return list.filter((h) => habitOn(h, date)).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

export function habitCount(logs: Record<ID, HabitLog>, habitId: ID, date: ISODate): number {
  const log = logs[habitLogId(habitId, date)];
  return log && !log.deletedAt ? log.count : 0;
}

export function habitDone(habit: Pick<Habit, 'target'>, count: number): boolean {
  return count >= habit.target;
}

/** Quantos hábitos do dia foram cumpridos. */
export function habitsDoneOn(habits: Record<ID, Habit>, logs: Record<ID, HabitLog>, date: ISODate): { done: number; total: number } {
  const list = habitsOn(habits, date);
  return { done: list.filter((h) => habitDone(h, habitCount(logs, h.id, date))).length, total: list.length };
}

const MAX_LOOKBACK = 400;

/**
 * Dias seguidos cumprindo o hábito. Só contam os dias em que ele vale; hoje
 * entra quando já foi cumprido e, enquanto não foi, não quebra a sequência.
 */
export function habitStreak(habit: Habit, logs: Record<ID, HabitLog>, today: ISODate): number {
  let streak = 0;
  for (let i = 0; i < MAX_LOOKBACK; i++) {
    const date = addDays(today, -i);
    if (date < habit.since) break;
    if (!habit.days.includes(isoWeekday(date))) continue;
    if (habitDone(habit, habitCount(logs, habit.id, date))) streak++;
    else if (date !== today) break;
  }
  return streak;
}

/** XP de hábitos já ganho num dia (para o teto diário). */
export function habitXpOn(ledger: Record<ID, LedgerEntry>, date: ISODate, exceptSourceId?: string): number {
  let sum = 0;
  for (const e of Object.values(ledger)) {
    if (!e.deletedAt && e.source === 'habito' && e.date === date && e.sourceId !== exceptSourceId) sum += e.xp;
  }
  return sum;
}
