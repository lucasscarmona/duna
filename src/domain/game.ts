import type { AgendaType, Difficulty, LedgerEntry, LedgerSource, LogStatus, Priority } from './types';

/** Id determinístico de uma linha do extrato: a mesma ação nunca rende duas vezes. */
export const ledgerId = (source: LedgerSource, sourceId: string) => `xp:${source}:${sourceId}`;

/** Multiplicador de XP por dificuldade. */
export const DIFFICULTY_MULT: Record<Difficulty, number> = { leve: 0.75, normal: 1, dificil: 1.5 };
/** Acima de 2 h, a duração não rende mais XP (evita "dormir 8 h = XP infinito"). */
export const XP_DURATION_CAP_MIN = 120;

/** XP de uma tarefa da rotina: 4 + 1 a cada 6 min (até 2 h), × dificuldade. */
export function taskXp(durationMin: number, difficulty: Difficulty): number {
  const minutes = Math.min(Math.max(durationMin, 0), XP_DURATION_CAP_MIN);
  return Math.round((4 + minutes / 6) * DIFFICULTY_MULT[difficulty]);
}

export function statusXp(status: LogStatus, fullXp: number): number {
  if (status === 'done') return fullXp;
  if (status === 'partial') return Math.round(fullXp / 2);
  return 0;
}

/** Âmbar (moeda) ganho junto com o XP. */
export function amberForXp(xp: number): number {
  return Math.round(xp / 3);
}

export const DAY_BONUS = { xp: 15, amber: 5 } as const;
export const LEVEL_UP_AMBER = 50;
/** Fração mínima da rotina cumprida para o dia contar na sequência. */
export const STREAK_THRESHOLD = 0.7;
/** Teto diário de XP vindo da agenda (desestimula criar itens só para ganhar XP). */
export const AGENDA_DAILY_XP_CAP = 150;
export const SUBTASK_XP = 3;
export const BOSS_BONUS = { xp: 20, amber: 20 } as const;

const CURVE_BASE = 60;
const CURVE_EXP = 1.78;

/**
 * XP total necessário para chegar a um nível. Ritmo com ~100 XP por dia:
 * nível 2 no 1º dia, 5 na 1ª semana, 10 em ~1 mês, 50 em ~2 anos.
 */
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return Math.round(CURVE_BASE * Math.pow(level - 1, CURVE_EXP));
}

export function levelFromXp(totalXp: number): number {
  if (totalXp < xpForLevel(2)) return 1;
  let level = Math.max(1, Math.floor(1 + Math.pow(totalXp / CURVE_BASE, 1 / CURVE_EXP)));
  while (xpForLevel(level + 1) <= totalXp) level++;
  while (level > 1 && xpForLevel(level) > totalXp) level--;
  return level;
}

export interface LevelProgress {
  level: number;
  intoLevel: number;
  levelSize: number;
  toNext: number;
  pct: number;
}

export function levelProgress(totalXp: number): LevelProgress {
  const xp = Math.max(0, totalXp);
  const level = levelFromXp(xp);
  const start = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, intoLevel: xp - start, levelSize: next - start, toNext: next - xp, pct: (xp - start) / (next - start) };
}

export interface Rank {
  min: number;
  name: string;
}

/** Títulos por faixa de nível: nomes que servem para qualquer gênero. */
export const RANKS: Rank[] = [
  { min: 1, name: 'Viajante' },
  { min: 10, name: 'Nômade' },
  { min: 20, name: 'Guia das Areias' },
  { min: 30, name: 'Sentinela do Oásis' },
  { min: 40, name: 'Estrela-Guia' },
  { min: 50, name: 'Lenda das Dunas' },
];

export function rankFor(level: number): Rank {
  let rank = RANKS[0];
  for (const r of RANKS) if (level >= r.min) rank = r;
  return rank;
}

export function nextRank(level: number): Rank | null {
  return RANKS.find((r) => r.min > level) ?? null;
}

export interface Totals {
  xp: number;
  level: number;
  /** Âmbar disponível: o ganho no extrato + o bônus de cada nível alcançado. */
  amber: number;
}

export function computeTotals(ledger: Record<string, LedgerEntry>): Totals {
  let xp = 0;
  let amber = 0;
  for (const e of Object.values(ledger)) {
    if (e.deletedAt) continue;
    xp += e.xp;
    amber += e.amber;
  }
  const level = levelFromXp(Math.max(0, xp));
  return { xp, level, amber: amber + (level - 1) * LEVEL_UP_AMBER };
}

const AGENDA_BASE: Record<Priority, number> = { 1: 10, 2: 20, 3: 35, 4: 50 };
const AGENDA_TYPE_MULT: Record<AgendaType, number> = {
  prova: 1.5,
  projeto: 1.5,
  entrega: 1,
  compromisso: 0.5,
  lembrete: 0.5,
};

export function agendaXp(type: AgendaType, priority: Priority): number {
  return Math.round(AGENDA_BASE[priority] * AGENDA_TYPE_MULT[type]);
}

export function capAgendaXp(xp: number, alreadyToday: number): number {
  return Math.max(0, Math.min(xp, AGENDA_DAILY_XP_CAP - alreadyToday));
}
