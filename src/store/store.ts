import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import type { DunaData } from '../domain/types';
import { createInitialData, migrateData } from './initial';
import { browserKV, legacyLocalStorage } from './kv';
import { browserChannel, createPersistence, LEGACY_KEY, type Persisted } from './persistence';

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

const legacyLS = legacyLocalStorage();

/** Salvamento no aparelho, item por item (veja persistence.ts). */
export const persistence = createPersistence({
  kv: browserKV(),
  version: 1,
  legacyText: () => {
    try {
      return legacyLS?.getItem(LEGACY_KEY) ?? null;
    } catch {
      return null;
    }
  },
  clearLegacyText: () => {
    try {
      legacyLS?.removeItem(LEGACY_KEY);
    } catch {
      // nada a limpar
    }
  },
  channel: browserChannel(),
  onError: (e) => console.warn('[duna] salvamento local', e),
});

export const useDuna = create<DunaState>()(
  persist(
    immer(() => ({ data: createInitialData(), sync: emptySyncMeta(), celebration: null as Celebration | null })),
    {
      name: 'duna',
      version: 1,
      storage: persistence.storage,
      partialize: (s): Persisted => ({ data: s.data, sync: s.sync }),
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

persistence.attach({
  get: () => {
    const s = useDuna.getState();
    return { data: s.data, sync: s.sync };
  },
  set: (fn) =>
    useDuna.setState((s) => {
      fn(s);
    }),
  rehydrate: () => useDuna.persist.rehydrate(),
});

/** A próxima gravação troca todos os dados (as outras abas recarregam tudo). */
export function markReplaced(): void {
  persistence.markReplaced();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  // Ao esconder ou fechar a página, grava na hora o que estiver esperando.
  const flushNow = () => void persistence.flush();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushNow();
  });
  window.addEventListener('pagehide', flushNow);
}

const subscribeHydration = (cb: () => void) => useDuna.persist.onFinishHydration(cb);
const getHydrated = () => useDuna.persist.hasHydrated();

/** true quando os dados salvos no aparelho já foram carregados. */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribeHydration, getHydrated, getHydrated);
}

export function useData<T>(selector: (d: DunaData) => T): T {
  return useDuna((s) => selector(s.data));
}
