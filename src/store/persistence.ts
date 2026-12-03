import type { PersistStorage, StorageValue } from 'zustand/middleware';
import type { DunaData } from '../domain/types';
import type { KV } from './kv';

/*
 * Salvamento local, item por item.
 *
 * Antes, cada mudança gravava o estado inteiro (um texto que passa de 10 MB
 * depois de anos de uso). Agora cada item (tarefa, registro do dia, nota…)
 * é uma chave no IndexedDB e só o que mudou é gravado: a comparação é por
 * referência, porque o Immer mantém o mesmo objeto para o que não mudou.
 *
 * Com o Duna aberto em mais de uma aba, cada aba grava só o que ela mudou e
 * avisa as outras (BroadcastChannel), que leem esses itens e se atualizam.
 * Trocas completas (sair da conta, restaurar backup, apagar tudo) fazem as
 * outras abas recarregarem tudo do armazenamento.
 *
 * Chaves:
 *   v2:meta                 formato e versão (gravado junto da 1ª gravação)
 *   v2:d:settings | v2:d:character | v2:d:version
 *   v2:r:{coleção}:{id}     um item (ex.: v2:r:logs:log:abc:2026-12-03)
 *   v2:s:userId | v2:s:lastPulledAt
 *   v2:s:synced:{chave}     o que a nuvem já tem de cada item
 * Formato antigo: a chave "duna" com o texto { state, version }.
 */

export interface PersistedSync {
  userId: string | null;
  lastPulledAt: string | null;
  synced: Record<string, string>;
}

export interface Persisted {
  data: DunaData;
  sync: PersistedSync;
}

/** Coleções de itens do DunaData (cada item vira uma chave). */
export const RECORD_MAPS = [
  'routines',
  'blocks',
  'logs',
  'ledger',
  'agenda',
  'notes',
  'rewards',
  'habits',
  'habitLogs',
  'missions',
  'focus',
] as const;
type RecordMap = (typeof RECORD_MAPS)[number];

export const META_KEY = 'v2:meta';
export const LEGACY_KEY = 'duna';
const REC = 'v2:r:';
const SYNCED = 'v2:s:synced:';
const SCALARS = {
  settings: 'v2:d:settings',
  character: 'v2:d:character',
  version: 'v2:d:version',
  userId: 'v2:s:userId',
  lastPulledAt: 'v2:s:lastPulledAt',
} as const;

const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Mensagem entre abas: o que uma aba acabou de gravar. */
export interface TabMessage {
  tab: string;
  puts: string[];
  dels: string[];
  /** Troca completa: as outras abas recarregam tudo. */
  replace: boolean;
}

export interface TabChannel {
  post(msg: TabMessage): void;
  listen(fn: (msg: TabMessage) => void): void;
}

export interface StoreHooks {
  get(): Persisted;
  /** Altera o estado (rascunho do Immer). */
  set(fn: (draft: Persisted) => void): void;
  rehydrate(): Promise<void>;
}

export interface PersistenceOptions {
  kv: KV | null;
  /** Versão do estado (a mesma do persist do Zustand). */
  version: number;
  /** Formato antigo guardado no localStorage (quando o IndexedDB faltou). */
  legacyText?: () => string | null;
  clearLegacyText?: () => void;
  channel?: TabChannel | null;
  /** Espera (ms) para juntar mudanças seguidas numa gravação só. */
  delayMs?: number;
  tabId?: string;
  onError?: (error: unknown) => void;
}

interface Diff {
  puts: [string, unknown][];
  dels: string[];
  commit: () => void;
}

function emptyData(): DunaData {
  return {
    version: 1,
    settings: undefined as unknown as DunaData['settings'],
    character: undefined as unknown as DunaData['character'],
    routines: {},
    blocks: {},
    logs: {},
    ledger: {},
    agenda: {},
    notes: {},
    rewards: {},
    habits: {},
    habitLogs: {},
    missions: {},
    focus: {},
  };
}

/** Monta o estado a partir das chaves gravadas. */
export function buildState(rows: Iterable<[string, unknown]>): Persisted {
  const data = emptyData();
  const sync: PersistedSync = { userId: null, lastPulledAt: null, synced: {} };
  const maps = data as unknown as Record<string, Record<string, unknown>>;
  for (const [key, value] of rows) {
    if (key.startsWith(REC)) {
      const rest = key.slice(REC.length);
      const cut = rest.indexOf(':');
      if (cut <= 0) continue;
      const map = rest.slice(0, cut);
      if (!(RECORD_MAPS as readonly string[]).includes(map)) continue;
      maps[map][rest.slice(cut + 1)] = value;
    } else if (key.startsWith(SYNCED)) {
      if (typeof value === 'string') sync.synced[key.slice(SYNCED.length)] = value;
    } else if (key === SCALARS.settings) data.settings = value as DunaData['settings'];
    else if (key === SCALARS.character) data.character = value as DunaData['character'];
    else if (key === SCALARS.version && typeof value === 'number') data.version = value;
    else if (key === SCALARS.userId) sync.userId = typeof value === 'string' ? value : null;
    else if (key === SCALARS.lastPulledAt) sync.lastPulledAt = typeof value === 'string' ? value : null;
  }
  return { data, sync };
}

function updatedAt(value: unknown): string {
  const u = value && typeof value === 'object' ? (value as { updatedAt?: unknown }).updatedAt : undefined;
  return typeof u === 'string' ? u : '';
}

/** Lê o formato antigo ({ state: { data, sync }, version }). */
export function parseLegacy(text: unknown): { state: Persisted; version: number } | null {
  if (typeof text !== 'string') return null;
  try {
    const parsed = JSON.parse(text) as { state?: Partial<Persisted>; version?: number };
    const st = parsed?.state;
    if (!st || typeof st !== 'object' || !st.data || typeof st.data !== 'object') return null;
    const sync = (st.sync ?? {}) as Partial<PersistedSync>;
    return {
      state: {
        data: st.data as DunaData,
        sync: { userId: sync.userId ?? null, lastPulledAt: sync.lastPulledAt ?? null, synced: { ...(sync.synced ?? {}) } },
      },
      version: typeof parsed.version === 'number' ? parsed.version : 1,
    };
  } catch {
    return null;
  }
}

/**
 * Formato antigo que reapareceu depois da migração (uma aba com a versão
 * anterior do app continuou gravando): junta item a item, o mais novo vence.
 */
export function mergeLegacy(current: Persisted, legacy: Persisted): Persisted {
  const cur = current.data as unknown as Record<string, Record<string, unknown>>;
  const old = legacy.data as unknown as Record<string, Record<string, unknown>>;
  for (const map of RECORD_MAPS) {
    const from = old[map] ?? {};
    const to = (cur[map] ??= {});
    for (const id of Object.keys(from)) {
      if (!hasOwn(to, id) || updatedAt(from[id]) > updatedAt(to[id])) {
        to[id] = from[id];
        // Vai de novo para a nuvem (lá vale a versão mais nova, então não faz mal).
        for (const k of Object.keys(current.sync.synced)) if (k.endsWith(`/${id}`)) delete current.sync.synced[k];
      }
    }
  }
  if (legacy.data.settings && updatedAt(legacy.data.settings) > updatedAt(current.data.settings)) current.data.settings = legacy.data.settings;
  if (legacy.data.character && updatedAt(legacy.data.character) > updatedAt(current.data.character)) current.data.character = legacy.data.character;
  const a = current.sync.lastPulledAt;
  const b = legacy.sync.lastPulledAt;
  current.sync.lastPulledAt = a && b ? (a < b ? a : b) : null;
  return current;
}

export function createPersistence(opts: PersistenceOptions) {
  const tab = opts.tabId ?? Math.random().toString(36).slice(2);
  const delay = opts.delayMs ?? 200;
  /** O que já está gravado: grupo → (id → valor, mesma referência do estado). */
  const saved = new Map<string, Map<string, unknown>>();
  /** Última coleção comparada de cada grupo (se for a mesma, nada mudou nela). */
  const savedColl = new Map<string, unknown>();
  let loaded = false;
  let metaWritten = false;
  let replaceNext = false;
  let pending: Persisted | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let chain: Promise<void> = Promise.resolve();
  let hooks: StoreHooks | null = null;
  let version = opts.version;

  const report = (e: unknown) => opts.onError?.(e);

  function group(name: string): Map<string, unknown> {
    let g = saved.get(name);
    if (!g) saved.set(name, (g = new Map()));
    return g;
  }

  function resetSaved(): void {
    saved.clear();
    savedColl.clear();
  }

  /** Marca como gravado tudo de um estado (depois de ler do armazenamento). */
  function remember(state: Persisted): void {
    resetSaved();
    const x = group('x');
    x.set(SCALARS.settings, state.data.settings);
    x.set(SCALARS.character, state.data.character);
    x.set(SCALARS.version, state.data.version);
    x.set(SCALARS.userId, state.sync.userId);
    x.set(SCALARS.lastPulledAt, state.sync.lastPulledAt);
    const maps = state.data as unknown as Record<string, Record<string, unknown>>;
    for (const map of RECORD_MAPS) {
      const coll = maps[map] ?? {};
      const g = group(`r:${map}`);
      for (const id of Object.keys(coll)) g.set(id, coll[id]);
      savedColl.set(`r:${map}`, coll);
    }
    const s = group('s:synced');
    for (const k of Object.keys(state.sync.synced)) s.set(k, state.sync.synced[k]);
    savedColl.set('s:synced', state.sync.synced);
  }

  function diff(next: Persisted): Diff {
    const puts: [string, unknown][] = [];
    const dels: string[] = [];
    const commits: (() => void)[] = [];

    const x = group('x');
    const scalar = (key: string, value: unknown) => {
      if (x.has(key) && x.get(key) === value) return;
      puts.push([key, value]);
      commits.push(() => x.set(key, value));
    };
    scalar(SCALARS.settings, next.data.settings);
    scalar(SCALARS.character, next.data.character);
    scalar(SCALARS.version, next.data.version);
    scalar(SCALARS.userId, next.sync.userId);
    scalar(SCALARS.lastPulledAt, next.sync.lastPulledAt);

    const collection = (name: string, coll: Record<string, unknown>, keyOf: (id: string) => string) => {
      if (savedColl.get(name) === coll) return;
      const g = group(name);
      const changed: [string, unknown][] = [];
      const removed: string[] = [];
      for (const id in coll) {
        if (!hasOwn(coll, id)) continue;
        const v = coll[id];
        if (g.get(id) !== v || !g.has(id)) {
          puts.push([keyOf(id), v]);
          changed.push([id, v]);
        }
      }
      for (const id of g.keys()) {
        if (!hasOwn(coll, id)) {
          dels.push(keyOf(id));
          removed.push(id);
        }
      }
      commits.push(() => {
        for (const [id, v] of changed) g.set(id, v);
        for (const id of removed) g.delete(id);
        savedColl.set(name, coll);
      });
    };
    const maps = next.data as unknown as Record<string, Record<string, unknown>>;
    for (const map of RECORD_MAPS) collection(`r:${map}`, maps[map] ?? {}, (id) => `${REC}${map}:${id}`);
    collection('s:synced', next.sync.synced, (k) => `${SYNCED}${k}`);

    return { puts, dels, commit: () => commits.forEach((c) => c()) };
  }

  function schedule(ms = delay): void {
    if (timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      void flush();
    }, ms);
  }

  /** Grava o que mudou desde a última gravação. */
  function flush(): Promise<void> {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    chain = chain.then(async () => {
      const next = pending;
      if (!next || !opts.kv) return;
      pending = null;
      const replace = replaceNext;
      const { puts, dels, commit } = diff(next);
      if (!metaWritten) puts.push([META_KEY, { format: 2, version }]);
      try {
        if (puts.length || dels.length) await opts.kv.apply(puts, dels);
        commit();
        metaWritten = true;
        if (replace) replaceNext = false;
        const keys = puts.map(([k]) => k).filter((k) => k !== META_KEY);
        if (opts.channel && (replace || keys.length || dels.length)) {
          opts.channel.post({ tab, puts: replace ? [] : keys, dels: replace ? [] : dels, replace });
        }
      } catch (e) {
        report(e);
        // Tenta de novo daqui a pouco (com o estado mais recente).
        pending ??= next;
        schedule(5000);
      }
    });
    return chain;
  }

  async function load(): Promise<StorageValue<Persisted> | null> {
    loaded = false;
    resetSaved();
    metaWritten = false;
    pending = null;
    const kv = opts.kv;
    let rows: [string, unknown][] = [];
    if (kv) {
      try {
        rows = await kv.all();
      } catch (e) {
        report(e);
      }
    }
    const byKey = new Map(rows);
    const hasMeta = byKey.has(META_KEY);
    let state: Persisted | null = null;
    if (hasMeta) {
      state = buildState(rows);
      const meta = byKey.get(META_KEY) as { version?: unknown } | undefined;
      if (typeof meta?.version === 'number') version = meta.version;
      if (!state.data.settings || !state.data.character) state = null;
    }

    const idbLegacy = byKey.get(LEGACY_KEY);
    const legacy = parseLegacy(idbLegacy) ?? parseLegacy(opts.legacyText?.() ?? null);
    if (legacy) {
      if (state) state = mergeLegacy(state, legacy.state);
      else {
        state = legacy.state;
        version = legacy.version;
      }
      // Grava tudo no formato novo e apaga o antigo, numa transação só.
      if (kv) {
        const { puts, dels, commit } = diff(state);
        puts.push([META_KEY, { format: 2, version }]);
        if (idbLegacy !== undefined) dels.push(LEGACY_KEY);
        try {
          await kv.apply(puts, dels);
          commit();
          metaWritten = true;
          opts.clearLegacyText?.();
        } catch (e) {
          // Fica no formato antigo por enquanto; a próxima abertura tenta de novo.
          report(e);
          resetSaved();
        }
      }
    } else if (state) {
      remember(state);
      metaWritten = true;
    }
    loaded = true;
    return state ? { state, version } : null;
  }

  /** Aplica o que outra aba gravou (o mais novo de cada item vence). */
  async function absorb(msg: TabMessage): Promise<void> {
    if (!loaded || !hooks || msg.tab === tab || !opts.kv) return;
    if (msg.replace) {
      pending = null;
      replaceNext = false;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      await chain;
      await hooks.rehydrate();
      return;
    }
    let values: unknown[];
    try {
      values = await opts.kv.getMany(msg.puts);
    } catch (e) {
      report(e);
      return;
    }
    const applied: { group: string; id: string; read: (s: Persisted) => unknown }[] = [];
    const removed: { group: string; id: string }[] = [];
    /** Itens em que esta aba tem a versão mais nova: grava de novo por cima da velha. */
    const stale: { group: string; id: string }[] = [];
    hooks.set((draft) => {
      const maps = draft.data as unknown as Record<string, Record<string, unknown>>;
      msg.puts.forEach((key, i) => {
        const value = values[i];
        if (value === undefined) return;
        if (key.startsWith(REC)) {
          const rest = key.slice(REC.length);
          const cut = rest.indexOf(':');
          const map = rest.slice(0, cut) as RecordMap;
          const id = rest.slice(cut + 1);
          if (!(RECORD_MAPS as readonly string[]).includes(map)) return;
          const coll = (maps[map] ??= {});
          if (hasOwn(coll, id) && updatedAt(coll[id]) > updatedAt(value)) {
            stale.push({ group: `r:${map}`, id });
            return;
          }
          coll[id] = value;
          applied.push({ group: `r:${map}`, id, read: (s) => (s.data as unknown as Record<string, Record<string, unknown>>)[map][id] });
        } else if (key.startsWith(SYNCED)) {
          const k = key.slice(SYNCED.length);
          if (typeof value !== 'string') return;
          if ((draft.sync.synced[k] ?? '') > value) return;
          draft.sync.synced[k] = value;
          applied.push({ group: 's:synced', id: k, read: (s) => s.sync.synced[k] });
        } else if (key === SCALARS.settings || key === SCALARS.character) {
          const field = key === SCALARS.settings ? 'settings' : 'character';
          if (updatedAt(draft.data[field]) > updatedAt(value)) {
            stale.push({ group: 'x', id: key });
            return;
          }
          (draft.data as unknown as Record<string, unknown>)[field] = value;
          applied.push({ group: 'x', id: key, read: (s) => s.data[field] });
        } else if (key === SCALARS.lastPulledAt && typeof value === 'string') {
          if ((draft.sync.lastPulledAt ?? '') >= value) return;
          draft.sync.lastPulledAt = value;
          applied.push({ group: 'x', id: key, read: (s) => s.sync.lastPulledAt });
        }
      });
      for (const key of msg.dels) {
        if (!key.startsWith(REC)) continue;
        const rest = key.slice(REC.length);
        const cut = rest.indexOf(':');
        const map = rest.slice(0, cut);
        const id = rest.slice(cut + 1);
        const coll = maps[map];
        if (coll && hasOwn(coll, id)) {
          delete coll[id];
          removed.push({ group: `r:${map}`, id });
        }
      }
    });
    // O que veio da outra aba já está gravado: não grava de novo.
    const now = hooks.get();
    for (const a of applied) group(a.group).set(a.id, a.read(now));
    for (const r of removed) group(r.group).delete(r.id);
    if (stale.length) {
      for (const st of stale) {
        group(st.group).delete(st.id);
        savedColl.delete(st.group);
      }
      pending = now;
      schedule();
    }
  }

  opts.channel?.listen((msg) => void absorb(msg));

  const storage: PersistStorage<Persisted> = {
    getItem: () => load(),
    setItem: (_name, value) => {
      if (!loaded) return;
      pending = value.state;
      schedule();
    },
    removeItem: async () => {
      if (!opts.kv) return;
      const rows = await opts.kv.all();
      await opts.kv.apply([], rows.map(([k]) => k).filter((k) => k.startsWith('v2:') || k === LEGACY_KEY));
      resetSaved();
      metaWritten = false;
    },
  };

  return {
    storage,
    attach(h: StoreHooks) {
      hooks = h;
    },
    /** A próxima gravação troca tudo: as outras abas recarregam em vez de juntar. */
    markReplaced() {
      replaceNext = true;
    },
    /** Grava agora o que estiver pendente (ao esconder ou fechar a página). */
    flush,
    /** Para os testes. */
    absorb,
  };
}

export type Persistence = ReturnType<typeof createPersistence>;

/** Canal entre abas: BroadcastChannel ou, sem ele, o evento "storage". */
export function browserChannel(): TabChannel | null {
  if (typeof window === 'undefined') return null;
  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel('duna-estado');
    return {
      post: (msg) => ch.postMessage(msg),
      listen: (fn) => ch.addEventListener('message', (e: MessageEvent<TabMessage>) => fn(e.data)),
    };
  }
  const KEY = 'duna-estado-aviso';
  return {
    post: (msg) => {
      try {
        localStorage.setItem(KEY, JSON.stringify({ ...msg, n: Math.random() }));
      } catch {
        // sem localStorage: as abas só se atualizam ao recarregar
      }
    },
    listen: (fn) =>
      window.addEventListener('storage', (e) => {
        if (e.key !== KEY || !e.newValue) return;
        try {
          fn(JSON.parse(e.newValue) as TabMessage);
        } catch {
          // mensagem inválida
        }
      }),
  };
}
