import { create } from 'zustand';
import { createInitialData } from '../store/initial';
import { emptySyncMeta, useDuna } from '../store/store';
import { onAuthChange, signOutFromAccount, useAuth, type AuthUser } from './auth';
import { getClient } from './client';
import { applyRemoteRows, dirtyRows, rowKey, yieldToAccount, type RemoteRow } from './records';

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

interface SyncState {
  status: SyncStatus;
  lastSyncAt: string | null;
  error: string | null;
  /** Alterações deste aparelho que ainda não chegaram à nuvem. */
  pending: number;
}

export const useSync = create<SyncState>(() => ({ status: 'idle', lastSyncAt: null, error: null, pending: 0 }));

const PAGE = 1000;
const PUSH_CHUNK = 500;
/** Busca de novo um pouco antes do último carimbo, para não perder gravações simultâneas. */
const OVERLAP_MS = 2 * 60_000;

let applyingRemote = false;
let running: Promise<void> | null = null;
let again = false;

function countPending(): number {
  const s = useDuna.getState();
  return dirtyRows(s.data, s.sync.synced).length;
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return String(e ?? '');
}

function isNetworkError(e: unknown): boolean {
  return /failed to fetch|network|load failed|fetch failed/i.test(errorMessage(e));
}

/**
 * Liga os dados deste aparelho à conta:
 * - aparelho novo (nunca usado): os dados da conta vencem;
 * - aparelho já usado, primeira vez com conta: junta os dois;
 * - outra conta entrou: começa do zero (os dados da anterior estão na nuvem).
 */
function bindToUser(user: AuthUser): void {
  const { sync, data } = useDuna.getState();
  if (sync.userId === user.id) return;
  useDuna.setState((s) => {
    if (sync.userId && sync.userId !== user.id) {
      s.data = createInitialData();
      yieldToAccount(s.data);
      s.sync = { ...emptySyncMeta(), userId: user.id };
      return;
    }
    if (!data.settings.onboarded) yieldToAccount(s.data);
    s.sync = { ...emptySyncMeta(), userId: user.id };
  });
}

async function pull(): Promise<void> {
  const client = getClient();
  const last = useDuna.getState().sync.lastPulledAt;
  const since = last ? new Date(Date.parse(last) - OVERLAP_MS).toISOString() : null;
  let newest = last;
  for (let from = 0; ; from += PAGE) {
    let q = client
      .from('registros')
      .select('colecao,id,dados,servidor_em')
      .order('servidor_em', { ascending: true })
      .order('colecao', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (since) q = q.gt('servidor_em', since);
    const { data, error } = await q;
    if (error) throw error;
    const rows = (data ?? []) as RemoteRow[];
    if (rows.length) {
      applyingRemote = true;
      try {
        useDuna.setState((s) => {
          applyRemoteRows(s.data, rows, s.sync.synced);
        });
      } finally {
        applyingRemote = false;
      }
      const lastRow = rows[rows.length - 1].servidor_em;
      if (!newest || Date.parse(lastRow) > Date.parse(newest)) newest = lastRow;
    }
    if (rows.length < PAGE) break;
  }
  if (newest && newest !== last) {
    useDuna.setState((s) => {
      s.sync.lastPulledAt = newest;
    });
  }
}

async function push(): Promise<void> {
  const client = getClient();
  const s = useDuna.getState();
  const rows = dirtyRows(s.data, s.sync.synced);
  for (let i = 0; i < rows.length; i += PUSH_CHUNK) {
    const chunk = rows.slice(i, i + PUSH_CHUNK);
    const { error } = await client.rpc('enviar_registros', { lote: chunk });
    if (error) throw error;
    useDuna.setState((st) => {
      for (const r of chunk) st.sync.synced[rowKey(r.colecao, r.id)] = r.atualizado_em;
    });
  }
}

function whenHydrated(): Promise<void> {
  if (useDuna.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const off = useDuna.persist.onFinishHydration(() => {
      off();
      resolve();
    });
  });
}

async function syncOnce(): Promise<void> {
  await whenHydrated();
  const user = useAuth.getState().user;
  if (!user) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    useSync.setState({ status: 'offline', pending: countPending() });
    return;
  }
  useSync.setState({ status: 'syncing', error: null });
  try {
    bindToUser(user);
    await pull();
    await push();
    useSync.setState({ status: 'idle', lastSyncAt: new Date().toISOString(), error: null, pending: countPending() });
  } catch (e) {
    const offline = isNetworkError(e) || (typeof navigator !== 'undefined' && navigator.onLine === false);
    useSync.setState({ status: offline ? 'offline' : 'error', error: offline ? null : errorMessage(e), pending: countPending() });
  }
}

/** Sincroniza agora (se já houver uma em andamento, roda de novo logo depois). */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await syncOnce();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Envia o que falta e desliga os dados deste aparelho da conta. */
export async function flushBeforeSignOut(): Promise<number> {
  await syncNow();
  return countPending();
}

export function clearLocalAfterSignOut(): void {
  useDuna.setState((s) => {
    s.data = createInitialData();
    s.sync = emptySyncMeta();
    s.celebration = null;
  });
  useSync.setState({ status: 'idle', lastSyncAt: null, error: null, pending: 0 });
}

/** Exclui a conta e todos os dados dela, na nuvem e neste aparelho. Não tem volta. */
export async function deleteAccount(): Promise<void> {
  const { error } = await getClient().rpc('excluir_minha_conta');
  if (error) throw error;
  try {
    await signOutFromAccount();
  } catch {
    // A sessão já não existe no servidor; o login salvo aqui é apagado do mesmo jeito.
  }
  clearLocalAfterSignOut();
}

/** Apaga todos os dados da conta na nuvem. */
export async function deleteCloudData(): Promise<void> {
  const { error } = await getClient().rpc('apagar_meus_registros');
  if (error) throw error;
}

let autoStarted = false;

/** Sincroniza ao entrar, após cada mudança (com uma pequena espera), ao voltar para o app e a cada minuto. */
export function startAutoSync(): void {
  if (autoStarted || typeof window === 'undefined') return;
  autoStarted = true;
  let timer: number | undefined;
  const schedule = (delay = 2000) => {
    if (!useAuth.getState().user) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void syncNow(), delay);
  };

  onAuthChange((user) => {
    if (user) void syncNow();
  });
  useDuna.subscribe((state, prev) => {
    if (state.data !== prev.data && !applyingRemote) {
      useSync.setState({ pending: useAuth.getState().user ? countPending() : 0 });
      schedule();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') schedule(300);
  });
  window.addEventListener('online', () => schedule(300));
  window.setInterval(() => {
    if (document.visibilityState === 'visible') schedule(0);
  }, 60_000);
}
