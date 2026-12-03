import { describe, expect, it } from 'vitest';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import type { DunaData, Note } from '../domain/types';
import { createInitialData, migrateData } from './initial';
import { memoryKV, type KV } from './kv';
import { createPersistence, LEGACY_KEY, META_KEY, type Persisted, type TabChannel, type TabMessage } from './persistence';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function bus() {
  const listeners = new Set<(m: TabMessage) => void>();
  const sent: TabMessage[] = [];
  const channel = (): TabChannel => ({
    post: (m) => {
      sent.push(m);
      // Como no BroadcastChannel: entrega assíncrona a todos (a própria aba ignora pelo id).
      setTimeout(() => listeners.forEach((l) => l(structuredClone(m))), 0);
    },
    listen: (fn) => void listeners.add(fn),
  });
  return { channel, sent };
}

function makeTab(kv: KV, channel: TabChannel | null = null, legacyText: string | null = null) {
  let legacy = legacyText;
  const p = createPersistence({
    kv,
    version: 1,
    channel,
    delayMs: 5,
    legacyText: () => legacy,
    clearLegacyText: () => {
      legacy = null;
    },
  });
  const store = create<Persisted>()(
    persist(
      immer(() => ({ data: createInitialData(), sync: { userId: null as string | null, lastPulledAt: null as string | null, synced: {} as Record<string, string> } })),
      {
        name: 'duna',
        version: 1,
        storage: p.storage,
        partialize: (s): Persisted => ({ data: s.data, sync: s.sync }),
        merge: (persisted, current) => {
          const x = persisted as Persisted | undefined;
          return x ? { ...current, data: migrateData(x.data), sync: { ...current.sync, ...x.sync } } : current;
        },
      },
    ),
  );
  p.attach({
    get: () => store.getState(),
    set: (fn) => store.setState((s) => void fn(s)),
    rehydrate: () => store.persist.rehydrate(),
  });
  const ready = new Promise<void>((resolve) => {
    if (store.persist.hasHydrated()) resolve();
    else store.persist.onFinishHydration(() => resolve());
  });
  return { p, store, ready, legacy: () => legacy };
}

function note(id: string, title: string, at = '2026-12-01T10:00:00.000Z'): Note {
  return {
    id,
    title,
    content: null,
    text: title,
    color: 'ouro',
    emoji: '📝',
    tags: [],
    pinned: false,
    trashedAt: null,
    createdAt: at,
    updatedAt: at,
    deletedAt: null,
  };
}

function addNote(store: ReturnType<typeof makeTab>['store'], n: Note) {
  store.setState((s) => {
    s.data.notes[n.id] = n;
  });
}

describe('salvamento local item por item', () => {
  it('aparelho novo: grava tudo na primeira mudança e volta igual ao reabrir', async () => {
    const kv = memoryKV();
    const a = makeTab(kv);
    await a.ready;
    addNote(a.store, note('n1', 'Primeira'));
    await tick(20);
    const keys = Object.keys(kv.dump());
    expect(keys).toContain(META_KEY);
    expect(keys).toContain('v2:r:notes:n1');
    expect(keys).toContain('v2:d:settings');
    expect(keys).toContain('v2:r:routines:principal');

    const b = makeTab(kv);
    await b.ready;
    expect(b.store.getState().data.notes.n1.title).toBe('Primeira');
    expect(b.store.getState().data.routines.principal).toBeTruthy();
  });

  it('cada mudança grava só o item que mudou', async () => {
    const kv = memoryKV();
    const a = makeTab(kv);
    await a.ready;
    for (let i = 0; i < 50; i++) addNote(a.store, note(`n${i}`, `Nota ${i}`));
    await tick(20);
    const before = kv.writes;
    a.store.setState((s) => {
      s.data.notes.n7.title = 'Mudou';
    });
    await tick(20);
    expect(kv.writes - before).toBe(1);
    expect((kv.dump()['v2:r:notes:n7'] as Note).title).toBe('Mudou');
  });

  it('mudanças seguidas viram uma gravação só', async () => {
    const kv = memoryKV();
    const { channel, sent } = bus();
    const a = makeTab(kv, channel());
    await a.ready;
    for (let i = 0; i < 20; i++) addNote(a.store, note(`n${i}`, `Nota ${i}`));
    await tick(30);
    expect(sent.length).toBe(1);
    expect(sent[0].puts.filter((k) => k.startsWith('v2:r:notes:'))).toHaveLength(20);
  });

  it('converte o formato antigo (um texto só) e apaga o antigo', async () => {
    const old = createInitialData();
    old.settings.displayName = 'Lucas';
    old.settings.onboarded = true;
    old.notes.velha = note('velha', 'Nota antiga');
    const text = JSON.stringify({ state: { data: old, sync: { userId: 'u1', lastPulledAt: '2026-12-01T00:00:00.000Z', synced: { 'notas/velha': old.notes.velha.updatedAt } } }, version: 1 });
    const kv = memoryKV({ [LEGACY_KEY]: text });
    const a = makeTab(kv);
    await a.ready;
    const st = a.store.getState();
    expect(st.data.settings.displayName).toBe('Lucas');
    expect(st.data.notes.velha.title).toBe('Nota antiga');
    expect(st.sync.userId).toBe('u1');
    const dump = kv.dump();
    expect(dump[LEGACY_KEY]).toBeUndefined();
    expect(dump[META_KEY]).toBeTruthy();
    expect(dump['v2:s:synced:notas/velha']).toBe(old.notes.velha.updatedAt);

    const b = makeTab(kv);
    await b.ready;
    expect(b.store.getState().data.notes.velha.title).toBe('Nota antiga');
    expect(b.store.getState().sync.lastPulledAt).toBe('2026-12-01T00:00:00.000Z');
  });

  it('converte o formato antigo guardado no localStorage', async () => {
    const old = createInitialData();
    old.settings.displayName = 'Ana';
    const text = JSON.stringify({ state: { data: old, sync: { userId: null, lastPulledAt: null, synced: {} } }, version: 1 });
    const kv = memoryKV();
    const a = makeTab(kv, null, text);
    await a.ready;
    expect(a.store.getState().data.settings.displayName).toBe('Ana');
    expect(a.legacy()).toBeNull();
    expect(kv.dump()['v2:d:settings']).toBeTruthy();
  });

  it('formato antigo que reaparece (aba com a versão anterior) é juntado: o mais novo vence', async () => {
    const kv = memoryKV();
    const a = makeTab(kv);
    await a.ready;
    addNote(a.store, note('n1', 'Nova', '2026-12-02T10:00:00.000Z'));
    addNote(a.store, note('n2', 'Só no novo', '2026-12-02T10:00:00.000Z'));
    await tick(20);
    const old = createInitialData();
    old.notes.n1 = note('n1', 'Velha', '2026-12-01T10:00:00.000Z');
    old.notes.n3 = note('n3', 'Criada na aba antiga', '2026-12-03T10:00:00.000Z');
    await kv.apply([[LEGACY_KEY, JSON.stringify({ state: { data: old, sync: { userId: null, lastPulledAt: null, synced: {} } }, version: 1 })]], []);
    const b = makeTab(kv);
    await b.ready;
    const notes = b.store.getState().data.notes;
    expect(notes.n1.title).toBe('Nova');
    expect(notes.n2.title).toBe('Só no novo');
    expect(notes.n3.title).toBe('Criada na aba antiga');
    expect(kv.dump()[LEGACY_KEY]).toBeUndefined();
  });

  it('duas abas: uma não apaga o que a outra salvou e as duas se atualizam', async () => {
    const kv = memoryKV();
    const { channel } = bus();
    const a = makeTab(kv, channel());
    await a.ready;
    addNote(a.store, note('base', 'Base'));
    await tick(20);
    const b = makeTab(kv, channel());
    await b.ready;

    addNote(a.store, note('na', 'Nota da aba A', '2026-12-03T10:00:00.000Z'));
    await tick(30);
    addNote(b.store, note('nb', 'Nota da aba B', '2026-12-03T10:01:00.000Z'));
    await tick(30);

    // As duas abas têm as duas notas na memória…
    expect(Object.keys(a.store.getState().data.notes).sort()).toEqual(['base', 'na', 'nb']);
    expect(Object.keys(b.store.getState().data.notes).sort()).toEqual(['base', 'na', 'nb']);
    // …e no armazenamento.
    const c = makeTab(kv);
    await c.ready;
    expect(Object.keys(c.store.getState().data.notes).sort()).toEqual(['base', 'na', 'nb']);
  });

  it('o que chega da outra aba não é regravado (sem eco entre abas)', async () => {
    const kv = memoryKV();
    const { channel, sent } = bus();
    const a = makeTab(kv, channel());
    const b = makeTab(kv, channel());
    await a.ready;
    await b.ready;
    addNote(a.store, note('x', 'X'));
    await tick(40);
    const fromB = sent.filter((m) => m.puts.includes('v2:r:notes:x'));
    expect(fromB).toHaveLength(1);
    expect(b.store.getState().data.notes.x.title).toBe('X');
    // Nenhuma mensagem extra depois de B aplicar a nota.
    const count = sent.length;
    await tick(40);
    expect(sent.length).toBe(count);
  });

  it('versão mais nova na memória não é trocada pela mais velha da outra aba', async () => {
    const kv = memoryKV();
    const { channel } = bus();
    const a = makeTab(kv, channel());
    const b = makeTab(kv, channel());
    await a.ready;
    await b.ready;
    addNote(b.store, note('n', 'Versão nova de B', '2026-12-03T12:00:00.000Z'));
    await b.p.flush();
    addNote(a.store, note('n', 'Versão velha de A', '2026-12-03T11:00:00.000Z'));
    await tick(60);
    expect(b.store.getState().data.notes.n.title).toBe('Versão nova de B');
    // B grava de novo a versão dela e A recebe: tudo converge para a mais nova.
    expect((kv.dump()['v2:r:notes:n'] as Note).title).toBe('Versão nova de B');
    expect(a.store.getState().data.notes.n.title).toBe('Versão nova de B');
  });

  it('troca completa (ex.: sair da conta) faz a outra aba recarregar tudo', async () => {
    const kv = memoryKV();
    const { channel } = bus();
    const a = makeTab(kv, channel());
    await a.ready;
    addNote(a.store, note('n1', 'Da conta'));
    a.store.setState((s) => {
      s.sync.userId = 'u1';
    });
    await tick(20);
    const b = makeTab(kv, channel());
    await b.ready;
    expect(b.store.getState().data.notes.n1).toBeTruthy();

    a.p.markReplaced();
    a.store.setState((s) => {
      s.data = createInitialData() as DunaData;
      s.sync = { userId: null, lastPulledAt: null, synced: {} };
    });
    await tick(60);
    expect(b.store.getState().data.notes.n1).toBeUndefined();
    expect(b.store.getState().sync.userId).toBeNull();
    const c = makeTab(kv);
    await c.ready;
    expect(c.store.getState().data.notes.n1).toBeUndefined();
  });

  it('falha ao gravar: tenta de novo depois, sem perder a mudança', async () => {
    const inner = memoryKV();
    let fail = true;
    const kv: KV = {
      all: () => inner.all(),
      getMany: (k) => inner.getMany(k),
      apply: async (p, d) => {
        if (fail) throw new Error('cota cheia');
        return inner.apply(p, d);
      },
    };
    const p = createPersistence({ kv, version: 1, delayMs: 5 });
    const store = create<Persisted>()(
      persist(immer(() => ({ data: createInitialData(), sync: { userId: null as string | null, lastPulledAt: null as string | null, synced: {} as Record<string, string> } })), {
        name: 'duna',
        version: 1,
        storage: p.storage,
        partialize: (s): Persisted => ({ data: s.data, sync: s.sync }),
      }),
    );
    await new Promise<void>((r) => (store.persist.hasHydrated() ? r() : store.persist.onFinishHydration(() => r())));
    store.setState((s) => {
      s.data.notes.n = note('n', 'Importante');
    });
    await tick(20);
    expect(inner.dump()['v2:r:notes:n']).toBeUndefined();
    fail = false;
    await tick(5100);
    expect((inner.dump()['v2:r:notes:n'] as Note).title).toBe('Importante');
  }, 10_000);
});
