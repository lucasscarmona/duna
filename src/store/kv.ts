import { createStore, entries, getMany, promisifyRequest, type UseStore } from 'idb-keyval';

/**
 * Armazenamento chave → valor usado pelo salvamento local (persistence.ts).
 * No navegador é o IndexedDB; se ele não existir, o localStorage. Nos testes,
 * a memória.
 */
export interface KV {
  /** Todas as chaves e valores. */
  all(): Promise<[string, unknown][]>;
  getMany(keys: string[]): Promise<unknown[]>;
  /** Grava e apaga numa transação só (tudo ou nada, quando o armazenamento permite). */
  apply(puts: [string, unknown][], dels: string[]): Promise<void>;
}

function idbKV(store: UseStore): KV {
  return {
    async all() {
      return (await entries<IDBValidKey, unknown>(store))
        .filter((e): e is [string, unknown] => typeof e[0] === 'string');
    },
    getMany: (keys) => getMany(keys, store),
    apply: (puts, dels) =>
      store('readwrite', (s) => {
        for (const [k, v] of puts) s.put(v, k);
        for (const k of dels) s.delete(k);
        return promisifyRequest(s.transaction);
      }),
  };
}

const LS_PREFIX = 'duna:';

function localKV(ls: Storage): KV {
  const read = (k: string): unknown => {
    const raw = ls.getItem(LS_PREFIX + k);
    if (raw === null) return undefined;
    try {
      return JSON.parse(raw);
    } catch {
      return undefined;
    }
  };
  return {
    async all() {
      const out: [string, unknown][] = [];
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k?.startsWith(LS_PREFIX)) out.push([k.slice(LS_PREFIX.length), read(k.slice(LS_PREFIX.length))]);
      }
      return out;
    },
    async getMany(keys) {
      return keys.map(read);
    },
    async apply(puts, dels) {
      for (const [k, v] of puts) ls.setItem(LS_PREFIX + k, JSON.stringify(v));
      for (const k of dels) ls.removeItem(LS_PREFIX + k);
    },
  };
}

/** Para os testes: tudo em memória (os valores são copiados, como no IndexedDB). */
export function memoryKV(initial: Record<string, unknown> = {}): KV & { dump(): Record<string, unknown>; writes: number } {
  const map = new Map<string, unknown>(Object.entries(initial).map(([k, v]) => [k, structuredClone(v)]));
  const kv = {
    writes: 0,
    async all() {
      return [...map.entries()].map(([k, v]) => [k, structuredClone(v)] as [string, unknown]);
    },
    async getMany(keys: string[]) {
      return keys.map((k) => (map.has(k) ? structuredClone(map.get(k)) : undefined));
    },
    async apply(puts: [string, unknown][], dels: string[]) {
      kv.writes += puts.length + dels.length;
      for (const [k, v] of puts) map.set(k, structuredClone(v));
      for (const k of dels) map.delete(k);
    },
    dump: () => Object.fromEntries([...map.entries()].map(([k, v]) => [k, structuredClone(v)])),
  };
  return kv;
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * O IndexedDB com o localStorage de reserva: se o IndexedDB não abrir (alguns
 * navegadores em janela anônima), usa o localStorage até a página fechar. Se
 * numa vez anterior os dados ficaram no localStorage e agora o IndexedDB
 * funciona, eles passam para o IndexedDB.
 */
export function withFallback(primary: KV, backup: KV | null): KV {
  let active = primary;
  return {
    async all() {
      let rows: [string, unknown][];
      try {
        try {
          rows = await primary.all();
        } catch {
          await wait(300); // às vezes é só um tropeço: tenta mais uma vez
          rows = await primary.all();
        }
      } catch (e) {
        if (!backup) throw e;
        active = backup;
        return backup.all();
      }
      active = primary;
      if (backup && !rows.some(([k]) => k === 'v2:meta')) {
        try {
          const left = await backup.all();
          if (left.some(([k]) => k === 'v2:meta')) {
            await primary.apply(left, []);
            await backup.apply(
              [],
              left.map(([k]) => k),
            );
            return [...rows, ...left];
          }
        } catch {
          // fica como está
        }
      }
      return rows;
    },
    getMany: (keys) => active.getMany(keys),
    apply: (puts, dels) => active.apply(puts, dels),
  };
}

/** O armazenamento do navegador (null quando não há nenhum disponível). */
export function browserKV(): KV | null {
  const ls = safeLocalStorage();
  const backup = ls ? localKV(ls) : null;
  try {
    if (typeof indexedDB !== 'undefined') return withFallback(idbKV(createStore('duna', 'estado')), backup);
  } catch {
    // segue para o localStorage
  }
  return backup;
}

/** Onde o formato antigo (um texto com tudo) pode ter ficado guardado. */
export function legacyLocalStorage(): Storage | null {
  return safeLocalStorage();
}
