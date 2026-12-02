import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import type { DunaData } from '../domain/types';
import { createInitialData, migrateData } from './initial';
import { dunaStorage } from './storage';

export interface Celebration {
  level: number;
  rank: string;
  newRank: boolean;
  amber: number;
}

export interface DunaState {
  data: DunaData;
  /** Comemoração de subida de nível pendente (não é salva). */
  celebration: Celebration | null;
}

export const useDuna = create<DunaState>()(
  persist(
    immer(() => ({ data: createInitialData(), celebration: null as Celebration | null })),
    {
      name: 'duna',
      version: 1,
      storage: createJSONStorage(() => dunaStorage),
      partialize: (s) => ({ data: s.data }),
      merge: (persisted, current) => {
        const p = persisted as Partial<DunaState> | undefined;
        return { ...current, data: p?.data ? migrateData(p.data) : current.data };
      },
    },
  ),
);

const subscribeHydration = (cb: () => void) => useDuna.persist.onFinishHydration(cb);
const getHydrated = () => useDuna.persist.hasHydrated();

/** true quando os dados salvos no aparelho já foram carregados. */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribeHydration, getHydrated, getHydrated);
}

export function useData<T>(selector: (d: DunaData) => T): T {
  return useDuna((s) => selector(s.data));
}
