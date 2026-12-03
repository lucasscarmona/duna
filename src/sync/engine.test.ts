import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Dois aparelhos da mesma conta contra uma "nuvem" de mentira que imita o
 * Supabase: tabela registros com "a versão mais nova vence", carimbo do
 * servidor e a função que apaga tudo e deixa a linha de reinício.
 */

interface ServerRow {
  colecao: string;
  id: string;
  dados: unknown;
  atualizado_em: string;
  excluido_em: string | null;
  servidor_em: string;
}

function fakeCloud() {
  const rows = new Map<string, ServerRow>();
  /** Quando ligado, a nuvem recusa gravações como faz com a conta sem espaço. */
  const limits = { full: false };
  let last = 0;
  const stamp = () => {
    last = Math.max(Date.now(), last + 1);
    return new Date(last).toISOString();
  };
  const client = {
    from() {
      let since: string | null = null;
      let start = 0;
      let end = 999;
      const q = {
        select: () => q,
        order: () => q,
        range(a: number, b: number) {
          start = a;
          end = b;
          return q;
        },
        gt(_col: string, v: string) {
          since = v;
          return q;
        },
        then(resolve: (r: { data: unknown[]; error: null }) => void) {
          const list = [...rows.values()]
            .filter((r) => !since || r.servidor_em > since)
            .sort((a, b) => a.servidor_em.localeCompare(b.servidor_em) || a.colecao.localeCompare(b.colecao) || a.id.localeCompare(b.id))
            .slice(start, end + 1)
            .map((r) => ({ colecao: r.colecao, id: r.id, dados: structuredClone(r.dados), servidor_em: r.servidor_em }));
          resolve({ data: list, error: null });
        },
      };
      return q;
    },
    async rpc(name: string, args?: { lote: Omit<ServerRow, 'servidor_em'>[] }) {
      if (name === 'enviar_registros') {
        if (limits.full) {
          return { data: null, error: { code: '53400', hint: 'cota', details: null, message: 'Sua conta chegou ao limite de espaço na nuvem (30 MB).' } };
        }
        let n = 0;
        for (const r of args!.lote) {
          const k = `${r.colecao}/${r.id}`;
          const old = rows.get(k);
          if (!old || old.atualizado_em <= r.atualizado_em) {
            rows.set(k, { ...structuredClone(r), servidor_em: stamp() });
            n++;
          }
        }
        return { data: n, error: null };
      }
      if (name === 'apagar_meus_registros') {
        const n = rows.size;
        rows.clear();
        const at = stamp();
        rows.set('perfil/reinicio', { colecao: 'perfil', id: 'reinicio', dados: { updatedAt: at }, atualizado_em: at, excluido_em: null, servidor_em: at });
        return { data: n, error: null };
      }
      throw new Error(`rpc desconhecida: ${name}`);
    },
  };
  return { client, rows, limits };
}

const cloud = { current: fakeCloud() };

async function device() {
  vi.resetModules();
  vi.doMock('./client', () => ({ getClient: () => cloud.current.client, siteUrl: () => 'http://localhost/', SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '' }));
  const auth = await import('./auth');
  const engine = await import('./engine');
  const store = await import('../store/store');
  const actions = await import('../store/actions');
  const toasts = await import('../store/toasts');
  auth.useAuth.setState({ ready: true, user: { id: 'u1', email: 'a@b.c' } as never });
  await new Promise<void>((resolve) => {
    if (store.useDuna.persist.hasHydrated()) resolve();
    else store.useDuna.persist.onFinishHydration(() => resolve());
  });
  const notes = () =>
    Object.values(store.useDuna.getState().data.notes)
      .filter((n) => !n.deletedAt)
      .map((n) => n.title)
      .sort();
  return { engine, store, actions, toasts, notes, data: () => store.useDuna.getState().data };
}

let clock = Date.parse('2026-12-03T12:00:00.000Z');
const advance = (ms = 60_000) => {
  clock += ms;
  vi.setSystemTime(clock);
};

beforeEach(() => {
  cloud.current = fakeCloud();
  clock = Date.parse('2026-12-03T12:00:00.000Z');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(clock);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('apagar todos os dados com dois aparelhos', () => {
  it('o outro aparelho também apaga, e o que for feito depois continua sincronizando', async () => {
    const A = await device();
    A.actions.updateSettings({ displayName: 'Lu', onboarded: true });
    A.actions.createNote({ title: 'Nota do A', text: 'a' });
    await A.engine.syncNow();

    advance();
    const B = await device();
    await B.engine.syncNow();
    expect(B.notes()).toEqual(['Nota do A']);
    B.actions.createNote({ title: 'Nota do B', text: 'b' });
    await B.engine.syncNow();
    advance();
    await A.engine.syncNow();
    expect(A.notes()).toEqual(['Nota do A', 'Nota do B']);

    // A apaga tudo (Configurações → Apagar todos os dados).
    advance();
    await A.engine.deleteCloudData();
    A.actions.resetDataKeepAccount();
    await A.engine.syncNow();
    expect(A.notes()).toEqual([]);
    expect(A.data().settings.onboarded).toBe(false);

    // B percebe na próxima sincronização e também apaga.
    advance();
    await B.engine.syncNow();
    expect(B.notes()).toEqual([]);
    expect(B.data().settings.onboarded).toBe(false);
    expect(B.data().settings.displayName).toBe('');

    // O que é feito depois do apagão vai e volta normalmente.
    advance();
    B.actions.createNote({ title: 'Depois do apagão', text: 'c' });
    await B.engine.syncNow();
    advance();
    await A.engine.syncNow();
    expect(A.notes()).toEqual(['Depois do apagão']);
    advance();
    await B.engine.syncNow();
    expect(B.notes()).toEqual(['Depois do apagão']);
  });

  it('aparelho que entra na conta depois do apagão não perde o que tem', async () => {
    const A = await device();
    A.actions.createNote({ title: 'Antes', text: 'a' });
    await A.engine.syncNow();
    advance();
    await A.engine.deleteCloudData();
    A.actions.resetDataKeepAccount();
    await A.engine.syncNow();

    advance();
    const C = await device();
    // C foi usado sem conta antes de entrar (os dados dele são juntados aos da conta).
    C.store.useDuna.setState((s) => {
      s.sync.userId = null;
    });
    C.actions.updateSettings({ displayName: 'Cê', onboarded: true });
    C.actions.createNote({ title: 'Nota do C', text: 'c' });
    await C.engine.syncNow();
    expect(C.notes()).toEqual(['Nota do C']);
    expect(C.data().settings.displayName).toBe('Cê');
  });
});

describe('restaurar backup com dois aparelhos', () => {
  it('o backup vale nos dois: o que foi criado depois some e o que mudou volta', async () => {
    const A = await device();
    A.actions.updateSettings({ displayName: 'Lu', onboarded: true });
    const id = A.actions.createNote({ title: 'Original', text: 'o' });
    await A.engine.syncNow();
    const backup = A.actions.exportJSON();

    advance();
    const B = await device();
    await B.engine.syncNow();
    B.actions.updateNote(id, { title: 'Editada depois' });
    B.actions.createNote({ title: 'Criada depois', text: 'd' });
    B.actions.updateSettings({ displayName: 'Outro nome' });
    await B.engine.syncNow();

    advance();
    expect(await A.engine.syncBeforeRestore()).toBe(true);
    expect(A.notes()).toEqual(['Criada depois', 'Editada depois']);
    expect(A.actions.importJSON(backup)).toEqual({ ok: true });
    expect(A.notes()).toEqual(['Original']);
    await A.engine.syncNow();

    advance();
    await B.engine.syncNow();
    expect(B.notes()).toEqual(['Original']);
    expect(B.data().settings.displayName).toBe('Lu');
    // A nota apagada não deixa o conteúdo na nuvem.
    const gone = [...cloud.current.rows.values()].find((r) => r.colecao === 'notas' && r.excluido_em);
    expect((gone?.dados as { title: string; text: string }).title).toBe('');
    expect((gone?.dados as { title: string; text: string }).text).toBe('');
  });
});

describe('conta sem espaço na nuvem', () => {
  it('mostra o motivo, avisa uma vez só e volta a enviar quando a nuvem aceita', async () => {
    const A = await device();
    cloud.current.limits.full = true;
    A.actions.createNote({ title: 'Grande', text: 'g' });
    await A.engine.syncNow();
    expect(A.engine.useSync.getState()).toMatchObject({ status: 'error', error: expect.stringContaining('limite de espaço') });
    expect(A.toasts.useToasts.getState().toasts.map((t) => t.tone)).toEqual(['error']);

    advance();
    A.actions.createNote({ title: 'Outra', text: 'o' });
    await A.engine.syncNow();
    expect(A.toasts.useToasts.getState().toasts).toHaveLength(1);

    advance();
    cloud.current.limits.full = false;
    await A.engine.syncNow();
    expect(A.engine.useSync.getState()).toMatchObject({ status: 'idle', error: null, pending: 0 });
    expect([...cloud.current.rows.values()].filter((r) => r.colecao === 'notas')).toHaveLength(2);
  });
});
