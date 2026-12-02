import { create } from 'zustand';
import { buildReminders } from '../domain/reminders';
import { useDuna } from '../store/store';
import { onAuthChange, useAuth } from './auth';
import { getClient } from './client';
import { useSync } from './engine';

/*
 * Lembretes por push neste aparelho.
 *
 * - Ligar: pede permissão, cria a inscrição de push do navegador com a chave
 *   pública do servidor e registra o aparelho na conta.
 * - Depois de cada sincronização, calcula os lembretes dos próximos dias e
 *   manda a lista ao servidor (só quando ela muda).
 * - Sair da conta desliga os lembretes deste aparelho.
 */

export type PushStatus = 'checking' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';

interface PushState {
  status: PushStatus;
  busy: boolean;
}

export const usePush = create<PushState>(() => ({
  status: 'checking',
  busy: false,
}));

export type PushResult = { ok: true; message: string } | { ok: false; message: string };

const FLAG = 'duna-push';
const KEY_CACHE = 'duna-push-chave';
const REGISTERED = 'duna-push-registro';
const UPLOAD = 'duna-lembretes-envio';
/** Sem aparelhos na conta: espera este tempo antes de tentar mandar a lista de novo. */
const NO_DEVICES_WAIT_MS = 6 * 3600_000;
const REREGISTER_MS = 24 * 3600_000;

const NOT_CONFIGURED = 'Os lembretes ainda não foram configurados no servidor.';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // sem armazenamento (aba anônima): só não lembra entre visitas
  }
}

function b64urlToBytes(text: string): Uint8Array<ArrayBuffer> {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

function isIOS(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function pushSupport(): 'ok' | 'ios-install' | 'unsupported' {
  if (typeof window === 'undefined') return 'unsupported';
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'ok';
  return isIOS() && !isStandalone() ? 'ios-install' : 'unsupported';
}

/** "iPhone · Safari", "Android · Chrome"… para a pessoa reconhecer o aparelho. */
function deviceLabel(): string {
  const ua = navigator.userAgent;
  const system = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS X|Macintosh/.test(ua)
            ? 'Mac'
            : /Linux|CrOS/.test(ua)
              ? 'Linux'
              : 'Navegador';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /SamsungBrowser/.test(ua)
      ? 'Samsung Internet'
      : /Firefox|FxiOS/.test(ua)
        ? 'Firefox'
        : /OPR\//.test(ua)
          ? 'Opera'
          : /Chrome|CriOS/.test(ua)
            ? 'Chrome'
            : /Safari/.test(ua)
              ? 'Safari'
              : '';
  return browser ? `${system} · ${browser}` : system;
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  // Primeira visita: o service worker pode estar instalando.
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 6000))]);
}

function rpcMissing(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && (error.code === 'PGRST202' || /could not find the function/i.test(error.message ?? '')));
}

/** Chave pública VAPID do servidor (guardada para o clique já pedir a permissão direto). */
export async function fetchServerKey(): Promise<string | null | 'missing'> {
  const { data, error } = await getClient().rpc('chave_publica_push');
  if (rpcMissing(error)) return 'missing';
  if (error) return read<string>(KEY_CACHE);
  if (typeof data === 'string' && data) write(KEY_CACHE, data);
  return typeof data === 'string' && data ? data : null;
}

async function register(sub: PushSubscription, userId: string): Promise<void> {
  const json = sub.toJSON();
  const strip = (v: string | undefined) => (v ?? '').replace(/=+$/, '');
  const { error } = await getClient().rpc('registrar_push', {
    p_endpoint: sub.endpoint,
    p_p256dh: strip(json.keys?.p256dh),
    p_auth: strip(json.keys?.auth),
    p_aparelho: deviceLabel(),
  });
  if (error) throw error;
  write(REGISTERED, { endpoint: sub.endpoint, userId, at: Date.now() });
}

/** Lê permissão e inscrição e atualiza o estado da tela. */
export async function refreshPushState(): Promise<void> {
  const support = pushSupport();
  if (support !== 'ok') {
    usePush.setState({ status: support });
    return;
  }
  if (Notification.permission === 'denied') {
    usePush.setState({ status: 'denied' });
    return;
  }
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  const on = Boolean(sub) && Notification.permission === 'granted' && read<string>(FLAG) === '1' && Boolean(useAuth.getState().user);
  usePush.setState({ status: on ? 'on' : 'off' });
}

/** Liga os lembretes neste aparelho. Chame direto do clique (o iPhone exige). */
export async function enablePush(): Promise<PushResult> {
  const user = useAuth.getState().user;
  if (!user) return { ok: false, message: 'Entre na sua conta para receber lembretes.' };
  if (pushSupport() !== 'ok') return { ok: false, message: 'Este navegador não recebe notificações.' };
  usePush.setState({ busy: true });
  try {
    // A permissão vem primeiro, ainda dentro do toque (sem esperar a internet).
    const cachedKey = read<string>(KEY_CACHE);
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      usePush.setState({ status: permission === 'denied' ? 'denied' : 'off' });
      return {
        ok: false,
        message:
          permission === 'denied' ? 'As notificações foram bloqueadas neste aparelho.' : 'Sem permissão, o Duna não consegue avisar.',
      };
    }
    const reg = await registration();
    if (!reg)
      return {
        ok: false,
        message: 'O app ainda está terminando de instalar. Recarregue a página e tente de novo.',
      };

    let key = cachedKey;
    const fresh = await fetchServerKey();
    if (fresh === 'missing') return { ok: false, message: NOT_CONFIGURED };
    if (fresh) key = fresh;
    if (!key)
      return {
        ok: false,
        message: 'O servidor de lembretes está terminando de ser preparado. Tente de novo em 1 minuto.',
      };
    const keyBytes = b64urlToBytes(key);

    let sub = await reg.pushManager.getSubscription();
    if (sub && !sameKey(sub.options.applicationServerKey, keyBytes)) {
      await sub.unsubscribe();
      sub = null;
    }
    sub ??= await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes,
    });
    await register(sub, user.id);
    write(FLAG, '1');
    write(UPLOAD, null);
    usePush.setState({ status: 'on' });
    void uploadReminders(true);
    return { ok: true, message: 'Lembretes ligados neste aparelho.' };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    if (rpcMissing(err)) return { ok: false, message: NOT_CONFIGURED };
    return {
      ok: false,
      message: 'Não foi possível ligar os lembretes. Confira a internet e tente de novo.',
    };
  } finally {
    usePush.setState({ busy: false });
  }
}

/** Desliga os lembretes neste aparelho (os outros aparelhos continuam). */
export async function disablePush(): Promise<PushResult> {
  usePush.setState({ busy: true });
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      if (useAuth.getState().user) {
        const { error } = await getClient().rpc('remover_push', {
          p_endpoint: sub.endpoint,
        });
        if (error && !rpcMissing(error))
          return {
            ok: false,
            message: 'Não foi possível desligar agora. Confira a internet e tente de novo.',
          };
      }
      await sub.unsubscribe();
    }
    write(FLAG, null);
    write(REGISTERED, null);
    usePush.setState({ status: 'off' });
    return { ok: true, message: 'Lembretes desligados neste aparelho.' };
  } catch {
    return {
      ok: false,
      message: 'Não foi possível desligar agora. Tente de novo.',
    };
  } finally {
    usePush.setState({ busy: false });
  }
}

/** Antes de sair da conta: este aparelho para de receber os lembretes dela. */
export async function disablePushForSignOut(): Promise<void> {
  if (pushSupport() !== 'ok') return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      await getClient()
        .rpc('remover_push', { p_endpoint: sub.endpoint })
        .then(
          () => undefined,
          () => undefined,
        );
      await sub.unsubscribe();
    }
  } catch {
    // Sem internet: a inscrição some do navegador; o servidor apaga quando o envio falhar.
  }
  write(FLAG, null);
  write(REGISTERED, null);
  write(UPLOAD, null);
  usePush.setState({ status: 'off' });
}

interface ServerStatus {
  pronto: boolean;
  aparelhos: number;
  ultima_resposta: { status: number | null; erro: string | null } | null;
}

/** Manda uma notificação de teste para todos os aparelhos da conta. */
export async function sendTestReminder(): Promise<PushResult> {
  const { data, error } = await getClient().rpc('lembrete_teste');
  if (rpcMissing(error)) return { ok: false, message: NOT_CONFIGURED };
  if (error) {
    if (/muitos testes/i.test(error.message)) return { ok: false, message: error.message };
    return {
      ok: false,
      message: 'Não foi possível mandar o teste. Confira a internet e tente de novo.',
    };
  }
  const r = data as { aparelhos: number; pronto: boolean };
  if (!r.pronto)
    return {
      ok: false,
      message: 'O servidor de lembretes está terminando de ser preparado. Tente de novo em 1 minuto.',
    };
  if (!r.aparelhos)
    return {
      ok: false,
      message: 'Ligue os lembretes neste aparelho primeiro.',
    };
  return {
    ok: true,
    message: r.aparelhos > 1 ? `Teste enviado para ${r.aparelhos} aparelhos.` : 'Teste enviado. Deve chegar em alguns segundos.',
  };
}

/** Depois do teste: se o servidor respondeu com erro, explica o que conferir. */
export async function checkDelivery(): Promise<string | null> {
  const { data, error } = await getClient().rpc('lembretes_status');
  if (error || !data) return null;
  const status = (data as ServerStatus).ultima_resposta?.status ?? null;
  if (status === null || (status >= 200 && status < 300)) return null;
  if (status === 404) return 'O servidor não encontrou a função enviar-lembretes no Supabase.';
  if (status === 401) return 'A função enviar-lembretes recusou o agendador: desligue a verificação de JWT dela no Supabase.';
  return `O servidor de lembretes respondeu com erro (${status}).`;
}

// ---------------------------------------------------------------------------
// Lista de lembretes
// ---------------------------------------------------------------------------

/** Texto → número curto (para comparar listas sem guardar a lista inteira). */
function hash(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

interface UploadMemo {
  userId: string;
  hash: string;
  /** Sem aparelhos na conta até este horário (ms). */
  quietUntil: number;
}

let uploading: Promise<void> | null = null;

async function upload(force: boolean): Promise<void> {
  try {
    const user = useAuth.getState().user;
    if (!user || !useDuna.persist.hasHydrated()) return;
    const memo = read<UploadMemo>(UPLOAD);
    const mine = memo?.userId === user.id ? memo : null;
    if (!force && mine && mine.quietUntil > Date.now()) return;
    const items = buildReminders(useDuna.getState().data, new Date());
    const digest = hash(JSON.stringify(items));
    if (!force && mine?.hash === digest) return;
    const { data, error } = await getClient().rpc('agendar_lembretes', {
      p_itens: items,
    });
    if (error) return;
    const devices = typeof data === 'number' ? data : 0;
    write(UPLOAD, {
      userId: user.id,
      hash: digest,
      quietUntil: devices === 0 ? Date.now() + NO_DEVICES_WAIT_MS : 0,
    } satisfies UploadMemo);
  } catch {
    // Sem internet: tenta de novo na próxima sincronização.
  }
}

/** Calcula os lembretes e manda ao servidor quando a lista mudou. */
export function uploadReminders(force = false): Promise<void> {
  if (uploading) return uploading;
  // O .finally roda depois da atribuição, mesmo quando upload() termina sem esperar nada.
  const run = upload(force).finally(() => {
    if (uploading === run) uploading = null;
  });
  uploading = run;
  return run;
}

/** Aparelho já ligado: confere a inscrição (o navegador pode trocá-la) e registra de novo uma vez por dia. */
async function keepRegistered(): Promise<void> {
  const user = useAuth.getState().user;
  if (!user || pushSupport() !== 'ok' || read<string>(FLAG) !== '1' || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    let sub = await reg.pushManager.getSubscription();
    const key = await fetchServerKey();
    if (key === 'missing') return;
    if (key) {
      const bytes = b64urlToBytes(key);
      if (sub && !sameKey(sub.options.applicationServerKey, bytes)) {
        await sub.unsubscribe();
        sub = null;
      }
      sub ??= await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: bytes,
      });
    }
    if (!sub) return;
    const last = read<{ endpoint: string; userId: string; at: number }>(REGISTERED);
    if (!last || last.endpoint !== sub.endpoint || last.userId !== user.id || Date.now() - last.at > REREGISTER_MS) {
      await register(sub, user.id);
    }
  } catch {
    // tenta de novo na próxima abertura
  } finally {
    void refreshPushState();
  }
}

let started = false;

export function startPushSync(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  void refreshPushState();

  onAuthChange((user) => {
    void refreshPushState();
    if (user) void keepRegistered();
  });

  // Depois de cada sincronização bem-sucedida os dados estão em dia: hora de atualizar a lista.
  let timer: number | undefined;
  useSync.subscribe((state, prev) => {
    if (prev.status === 'syncing' && state.status === 'idle') {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void uploadReminders(), 1500);
    }
  });
}
