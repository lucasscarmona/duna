import { useMemo, useSyncExternalStore } from 'react';
import { achievementStates, achievementStats, type AchievementState } from '../domain/achievements';
import { computeTotals, levelProgress, rankFor } from '../domain/game';
import { byStart, isCurrent } from '../domain/routine';
import { equippedLook, ownedItems, shieldPurchaseDates } from '../domain/shop';
import { makeLookup, streakSummary, type LogLookup, type StreakSummary } from '../domain/tracking';
import type { AgendaItem, CharacterLook, Habit, ISODate, Note, Reward, RoutineBlock } from '../domain/types';
import { addDays, logicalDate } from '../lib/dates';
import { useData } from './store';

/* Relógio compartilhado: um único timer para o app inteiro. */
let now = new Date();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function tick() {
  now = new Date();
  listeners.forEach((l) => l());
}

function onVisible() {
  if (document.visibilityState === 'visible') tick();
}

function subscribeNow(cb: () => void) {
  listeners.add(cb);
  if (!timer) {
    timer = setInterval(tick, 20_000);
    document.addEventListener('visibilitychange', onVisible);
  }
  return () => {
    listeners.delete(cb);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = undefined;
      document.removeEventListener('visibilitychange', onVisible);
    }
  };
}

const getNow = () => now;

export function useNow(): Date {
  return useSyncExternalStore(subscribeNow, getNow, getNow);
}

export function useToday(): ISODate {
  const current = useNow();
  const dayStartHour = useData((d) => d.settings.dayStartHour);
  return logicalDate(current, dayStartHour);
}

/** Todas as versões não excluídas (para histórico e estatística). */
export function useBlocks(): RoutineBlock[] {
  const rec = useData((d) => d.blocks);
  return useMemo(() => Object.values(rec).filter((b) => !b.deletedAt), [rec]);
}

/** Só as versões atuais (o que aparece no editor). */
export function useCurrentBlocks(): RoutineBlock[] {
  const all = useBlocks();
  return useMemo(() => all.filter(isCurrent).sort(byStart), [all]);
}

export function useLookup(): LogLookup {
  const logs = useData((d) => d.logs);
  return useMemo(() => makeLookup(logs), [logs]);
}

export function useTotals() {
  const ledger = useData((d) => d.ledger);
  return useMemo(() => {
    const t = computeTotals(ledger);
    return { ...t, progress: levelProgress(Math.max(0, t.xp)), rank: rankFor(t.level) };
  }, [ledger]);
}

/** Datas de compra dos escudos; só muda quando um escudo é comprado ou desfeito. */
function useShieldDates(): string[] {
  const ledger = useData((d) => d.ledger);
  const key = useMemo(() => shieldPurchaseDates(ledger).sort().join(','), [ledger]);
  return useMemo(() => (key ? key.split(',') : []), [key]);
}

/** Sequência atual, recorde, dias protegidos e escudos guardados. */
export function useStreak(): StreakSummary {
  const blocks = useBlocks();
  const lookup = useLookup();
  const today = useToday();
  const shields = useShieldDates();
  return useMemo(() => streakSummary(blocks, lookup, today, shields), [blocks, lookup, today, shields]);
}

/** Ids dos itens da loja já comprados. */
export function useOwnedItems(): Set<string> {
  const ledger = useData((d) => d.ledger);
  return useMemo(() => ownedItems(ledger), [ledger]);
}

export function useAgendaItems(): AgendaItem[] {
  const rec = useData((d) => d.agenda);
  return useMemo(() => Object.values(rec).filter((i) => !i.deletedAt), [rec]);
}

export function useNotes(): Note[] {
  const rec = useData((d) => d.notes);
  return useMemo(() => Object.values(rec).filter((n) => !n.deletedAt), [rec]);
}

/** Visual do personagem, só com os itens que foram mesmo comprados. */
export function useCharacterLook(): CharacterLook {
  const look = useData((d) => d.character.look);
  const owned = useOwnedItems();
  return useMemo(() => equippedLook(look, owned), [look, owned]);
}

export function useRewards(): Reward[] {
  const rec = useData((d) => d.rewards);
  return useMemo(
    () =>
      Object.values(rec)
        .filter((r) => !r.deletedAt)
        .sort((a, b) => a.price - b.price || a.createdAt.localeCompare(b.createdAt)),
    [rec],
  );
}

/** Todas as conquistas, com o progresso de cada uma. */
export function useAchievements(): AchievementState[] {
  const logs = useData((d) => d.logs);
  const ledger = useData((d) => d.ledger);
  const agenda = useData((d) => d.agenda);
  const notes = useData((d) => d.notes);
  const focus = useData((d) => d.focus);
  const streak = useStreak();
  const today = useToday();
  return useMemo(() => {
    const saves = streak.protectedDays.filter((day) => day <= addDays(today, -2)).length;
    const stats = achievementStats({ logs, ledger, agenda, notes, focus }, { best: streak.best, protectedDays: saves });
    return achievementStates(stats, ledger);
  }, [logs, ledger, agenda, notes, focus, streak, today]);
}

/** Hábitos ativos, na ordem em que foram criados. */
export function useHabits(): Habit[] {
  const rec = useData((d) => d.habits);
  return useMemo(
    () =>
      Object.values(rec)
        .filter((h) => !h.deletedAt)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)),
    [rec],
  );
}
