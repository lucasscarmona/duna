import { createStore, del, get, set, type UseStore } from 'idb-keyval';
import type { StateStorage } from 'zustand/middleware';

/**
 * Guarda o estado no IndexedDB (mais espaço e mais durável que o
 * localStorage). Se o IndexedDB não estiver disponível, cai para o
 * localStorage.
 */
let idb: UseStore | null = null;
try {
  if (typeof indexedDB !== 'undefined') idb = createStore('duna', 'estado');
} catch {
  idb = null;
}

function local(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export const dunaStorage: StateStorage = {
  async getItem(name) {
    if (idb) {
      try {
        const value = await get<string>(name, idb);
        if (value != null) return value;
      } catch {
        // segue para o localStorage
      }
    }
    return local()?.getItem(name) ?? null;
  },
  async setItem(name, value) {
    if (idb) {
      try {
        await set(name, value, idb);
        return;
      } catch {
        // segue para o localStorage
      }
    }
    try {
      local()?.setItem(name, value);
    } catch {
      // sem armazenamento disponível
    }
  },
  async removeItem(name) {
    if (idb) {
      try {
        await del(name, idb);
      } catch {
        // ignora
      }
    }
    local()?.removeItem(name);
  },
};

/** Pede ao navegador para não apagar os dados quando faltar espaço. */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // opcional
  }
}
