import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import type { DunaData } from '../domain/types';
import { createInitialData, migrateData } from './initial';
import { dunaStorage } from './storage';

export interface Celebration {
  /** Nível antes da subida. */
  from: number;
  level: number;
  rank: string;
  newRank: boolean;
  amber: number;
}

/** Controle da sincronização com a conta na nuvem. */
export interface SyncMeta {
  /** Conta à qual os dados deste aparelho pertencem (null = ainda não sincronizou). */
  userId: string | null;
  /** Carimbo do servidor da última mudança recebida. */
  lastPulledAt: string | null;
  /** `${colecao}/${id}` → updatedAt que o servidor já tem. */
  synced: Record<string, string>;
}

export const emptySyncMeta = (): SyncMeta => ({ userId: null, lastPulledAt: null, synced: {} });

export interface DunaState {
  data: DunaData;
  sync: SyncMeta;
  /** Comemoração de subida de nível pendente (não é salva). */
  celebration: Celebration | null;
}

export const useDuna = create<DunaState>()(
  persist(
    immer(() => ({ data: createInitialData(), sync: emptySyncMeta(), celebration: null as Celebration | null })),
    {
      name: 'duna',
      version: 1,
      storage: createJSONStorage(() => dunaStorage),
      partialize: (s) => ({ data: s.data, sync: s.sync }),
      merge: (persisted, current) => {
        const p = persisted as Partial<DunaState> | undefined;
        return {
          ...current,
          data: p?.data ? migrateData(p.data) : current.data,
          sync: p?.sync ? { ...emptySyncMeta(), ...p.sync } : current.sync,
        };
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
