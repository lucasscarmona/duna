import { useMemo, useSyncExternalStore } from 'react';
import { computeTotals, levelProgress, rankFor } from '../domain/game';
import { byStart, isCurrent } from '../domain/routine';
import { bestStreak, currentStreak, makeLookup, type LogLookup } from '../domain/tracking';
import type { AgendaItem, ISODate, Note, RoutineBlock } from '../domain/types';
import { logicalDate } from '../lib/dates';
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

export function useStreak(): { current: number; best: number } {
  const blocks = useBlocks();
  const lookup = useLookup();
  const today = useToday();
  return useMemo(
    () => ({ current: currentStreak(blocks, lookup, today), best: bestStreak(blocks, lookup, today) }),
    [blocks, lookup, today],
  );
}

export function useAgendaItems(): AgendaItem[] {
  const rec = useData((d) => d.agenda);
  return useMemo(() => Object.values(rec).filter((i) => !i.deletedAt), [rec]);
}

export function useNotes(): Note[] {
  const rec = useData((d) => d.notes);
  return useMemo(() => Object.values(rec).filter((n) => !n.deletedAt), [rec]);
}
