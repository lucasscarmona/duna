import { create } from 'zustand';
import { computeTotals, ledgerId } from '../domain/game';
import { streakOf } from '../domain/progress';
import { equippedLook, ownedItems } from '../domain/shop';
import {
  CHALLENGE_REWARD,
  challengesToReward,
  codeFromInvite,
  normalizeFriendCode,
  rankingWeek,
  socialDays,
  SOCIAL_NAME_MAX,
  type ChallengeType,
  type SocialCard,
  type SocialState,
} from '../domain/social';
import type { DunaData, ISODate } from '../domain/types';
import { logicalDate, minutesIntoDay } from '../lib/dates';
import { rewardChallenges } from '../store/actions';
import { useDuna } from '../store/store';
import { toast } from '../store/toasts';
import { onAuthChange, useAuth } from './auth';
import { getClient } from './client';
import { useSync } from './engine';

/*
 * Duna social (opcional): amigos, ranking da semana e desafios em grupo.
 *
 * - Nada sai do aparelho até a pessoa ativar o social na tela Amigos.
 * - Com o social ativo, depois de cada sincronização o app manda o resumo dos
 *   últimos dias (só números) e o cartão (nome, visual, nível e sequência).
 * - A tela pede tudo de uma vez ao servidor (social_estado).
 */

export type SocialStatus = 'idle' | 'loading' | 'ready' | 'error' | 'missing';

interface SocialStore {
  status: SocialStatus;
  /** Último estado que veio do servidor (null antes da primeira leitura). */
  state: SocialState | null;
  error: string | null;
  /** Código de um link de convite, esperando a pessoa decidir. */
  invite: string | null;
  /** Quando o estado chegou do servidor (ms). */
  loadedAt: number | null;
}

const INVITE_KEY = 'duna-convite';
const ACTIVE_KEY = 'duna-social';
const UPLOAD_KEY = 'duna-social-envio';
/** Mesmo sem mudanças, manda de novo de tempos em tempos (o dia virou, a semana mudou). */
const REPUBLISH_MS = 6 * 3600_000;
/** Sem saber se o social está ativo (outro aparelho pode ter ativado), confere de novo depois disso. */
const RECHECK_MS = 24 * 3600_000;
/** Fora da tela Amigos, lê o estado no máximo a cada tanto. */
const BACKGROUND_REFRESH_MS = 10 * 60_000;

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
    // sem armazenamento: só não lembra entre visitas
  }
}

export const useSocial = create<SocialStore>(() => ({
  status: 'idle',
  state: null,
  error: null,
  invite: read<string>(INVITE_KEY),
  loadedAt: null,
}));

export type SocialResult = { ok: true; message?: string } | { ok: false; message: string };

const OFFLINE = 'Não foi possível falar com o servidor. Confira a internet e tente de novo.';
const MISSING = 'Amigos e desafios ainda estão sendo preparados no servidor. Tente de novo mais tarde.';

interface RpcError {
  code?: string;
  message?: string;
  hint?: string;
}

function rpcMissing(error: RpcError | null): boolean {
  return Boolean(error && (error.code === 'PGRST202' || /could not find the function/i.test(error.message ?? '')));
}

/** Mensagens escritas no banco (em português) passam direto; o resto vira um aviso genérico. */
function errorText(error: RpcError): string {
  if (rpcMissing(error)) return MISSING;
  const known = ['P0002', '22023', '54000'];
  if (error.code && known.includes(error.code) && error.message) return error.message;
  return OFFLINE;
}

/** O servidor diz que o social não está ativo (desativado em outro aparelho). */
function inactive(error: RpcError): boolean {
  return error.hint === 'social_inativo';
}

/* ------------------------------------------------------------------ */
/* Convite por link                                                    */
/* ------------------------------------------------------------------ */

/**
 * Antes de desenhar o app: guarda o código de um link de convite
 * (meuduna.com/#/amigos?codigo=...) e tira o código do endereço, para não ser
 * lido de novo ao recarregar. Quem ainda não começou passa pela apresentação e
 * o convite continua esperando.
 */
export function captureInvite(): void {
  if (typeof window === 'undefined') return;
  const code = codeFromInvite(window.location.hash);
  if (!code) return;
  write(INVITE_KEY, code);
  useSocial.setState({ invite: code });
  try {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/amigos`);
  } catch {
    // sem history (raro): o código fica no endereço, sem problema
  }
}

export function dismissInvite(): void {
  write(INVITE_KEY, null);
  useSocial.setState({ invite: null });
}

/* ------------------------------------------------------------------ */
/* O que vai para o servidor                                           */
/* ------------------------------------------------------------------ */

type CardPayload = {
  p_nome: string;
  p_visual: Record<string, unknown>;
  p_nivel: number;
  p_sequencia: number;
};

function today(d: DunaData): ISODate {
  return logicalDate(new Date(), d.settings.dayStartHour);
}

function cardPayload(d: DunaData): CardPayload {
  const day = today(d);
  const name = (d.settings.displayName || d.character.name || 'Viajante').trim().slice(0, SOCIAL_NAME_MAX);
  const level = computeTotals(d.ledger).level;
  return {
    p_nome: name || 'Viajante',
    p_visual: { ...equippedLook(d.character.look, ownedItems(d.ledger)) },
    p_nivel: Math.min(999, Math.max(1, Math.floor(level))),
    p_sequencia: Math.min(100000, Math.max(0, streakOf(d, day).current)),
  };
}

function daysPayload(d: DunaData) {
  const day = today(d);
  return socialDays(d, day, minutesIntoDay(new Date(), day));
}

/** Texto → número curto (para saber se algo mudou sem guardar tudo). */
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

/** O que este aparelho sabe sobre o social da conta. */
interface ActiveMemo {
  userId: string;
  active: boolean;
  /** Quando foi conferido (ms). */
  at: number;
}

interface UploadMemo {
  userId: string;
  hash: string;
  at: number;
}

function setActive(userId: string, active: boolean): void {
  write(ACTIVE_KEY, { userId, active, at: Date.now() } satisfies ActiveMemo);
  if (!active) write(UPLOAD_KEY, null);
}

let publishing: Promise<void> | null = null;

async function publish(force: boolean): Promise<void> {
  try {
    const user = useAuth.getState().user;
    if (!user || !useDuna.persist.hasHydrated()) return;
    const known = read<ActiveMemo>(ACTIVE_KEY);
    const mine = known?.userId === user.id ? known : null;
    // Social desligado (conferido há pouco): não manda nada.
    if (!force && mine && !mine.active && Date.now() - mine.at < RECHECK_MS) return;

    const d = useDuna.getState().data;
    const card = cardPayload(d);
    const days = daysPayload(d);
    const digest = hash(JSON.stringify([card, days]));
    const memo = read<UploadMemo>(UPLOAD_KEY);
    if (!force && mine?.active && memo?.userId === user.id && memo.hash === digest && Date.now() - memo.at < REPUBLISH_MS) return;

    const { data, error } = await getClient().rpc('social_publicar', { ...card, p_dias: days });
    if (error) {
      // Sem a função no servidor: confere de novo só amanhã.
      if (rpcMissing(error)) setActive(user.id, false);
      return;
    }
    const active = data === true;
    setActive(user.id, active);
    if (active) write(UPLOAD_KEY, { userId: user.id, hash: digest, at: Date.now() } satisfies UploadMemo);
  } catch {
    // Sem internet: tenta de novo na próxima sincronização.
  }
}

/** Manda o resumo dos últimos dias (quando mudou e o social está ativo). */
export function publishSocial(force = false): Promise<void> {
  if (publishing) return publishing;
  const run = publish(force).finally(() => {
    if (publishing === run) publishing = null;
  });
  publishing = run;
  return run;
}

/* ------------------------------------------------------------------ */
/* O que vem do servidor                                               */
/* ------------------------------------------------------------------ */

/** Paga os desafios cumpridos (uma vez por desafio, em qualquer aparelho). */
function payRewards(state: SocialState): void {
  const ledger = useDuna.getState().data.ledger;
  const due = challengesToReward(state.desafios ?? [], (id) => {
    const e = ledger[ledgerId('desafio', id)];
    return Boolean(e && !e.deletedAt);
  });
  if (!due.length) return;
  const paid = rewardChallenges(due.map((c) => ({ id: c.id, title: c.titulo })));
  if (!paid) return;
  const text =
    paid === 1
      ? `Desafio cumprido: ${due[0].titulo} · +${CHALLENGE_REWARD.amber} Âmbar e +${CHALLENGE_REWARD.xp} XP`
      : `${paid} desafios cumpridos · +${paid * CHALLENGE_REWARD.amber} Âmbar e +${paid * CHALLENGE_REWARD.xp} XP`;
  toast(text, { tone: 'xp', duration: 6000 });
}

let loading: Promise<void> | null = null;

async function load(): Promise<void> {
  const user = useAuth.getState().user;
  if (!user) {
    useSocial.setState({ status: 'idle', state: null, error: null });
    return;
  }
  const current = useSocial.getState();
  if (current.status !== 'ready') useSocial.setState({ status: 'loading', error: null });
  try {
    const d = useDuna.getState().data;
    const { data, error } = await getClient().rpc('social_estado', { p_semana: rankingWeek(today(d)) });
    if (useAuth.getState().user?.id !== user.id) return;
    if (error) {
      if (rpcMissing(error)) useSocial.setState({ status: 'missing', state: null, error: MISSING });
      else useSocial.setState({ status: current.state ? 'ready' : 'error', error: OFFLINE });
      return;
    }
    const state = (data ?? { perfil: null }) as SocialState;
    const wasActive = read<ActiveMemo>(ACTIVE_KEY);
    const active = Boolean(state.perfil);
    if (!wasActive || wasActive.userId !== user.id || wasActive.active !== active) {
      setActive(user.id, active);
      if (active) void publishSocial(true);
    }
    useSocial.setState({ status: 'ready', state, error: null, loadedAt: Date.now() });
    // Espera a primeira sincronização: a recompensa pode já ter vindo de outro aparelho.
    if (active && useSync.getState().lastSyncAt !== null) payRewards(state);
  } catch {
    useSocial.setState({ status: current.state ? 'ready' : 'error', error: OFFLINE });
  }
}

/** Lê ranking, pedidos e desafios do servidor. */
export function refreshSocial(): Promise<void> {
  if (loading) return loading;
  const run = load().finally(() => {
    if (loading === run) loading = null;
  });
  loading = run;
  return run;
}

/* ------------------------------------------------------------------ */
/* Ações                                                               */
/* ------------------------------------------------------------------ */

async function call(fn: string, args: Record<string, unknown> = {}): Promise<{ data: unknown; error: string | null }> {
  try {
    const { data, error } = await getClient().rpc(fn, args);
    if (error) {
      if (inactive(error)) {
        const user = useAuth.getState().user;
        if (user) setActive(user.id, false);
        void refreshSocial();
        return { data: null, error: 'O social foi desligado nesta conta. Ative de novo para continuar.' };
      }
      return { data: null, error: errorText(error) };
    }
    return { data, error: null };
  } catch {
    return { data: null, error: OFFLINE };
  }
}

/** Liga o social: cria o código de amigo e manda o primeiro resumo. */
export async function activateSocial(): Promise<SocialResult> {
  const user = useAuth.getState().user;
  if (!user) return { ok: false, message: 'Entre na sua conta para usar amigos e desafios.' };
  const { error } = await call('social_ativar', cardPayload(useDuna.getState().data));
  if (error) return { ok: false, message: error };
  setActive(user.id, true);
  await publishSocial(true);
  await refreshSocial();
  return { ok: true, message: 'Pronto! Agora é só chamar os amigos.' };
}

/** Sai do social: apaga perfil, amizades, resumos e participações em desafios. */
export async function deactivateSocial(): Promise<SocialResult> {
  const user = useAuth.getState().user;
  if (!user) return { ok: false, message: 'Entre na sua conta primeiro.' };
  const { error } = await call('social_desativar');
  if (error) return { ok: false, message: error };
  setActive(user.id, false);
  useSocial.setState({ state: { perfil: null }, status: 'ready', error: null });
  return { ok: true, message: 'Você saiu do social. Seus dados de amigos foram apagados.' };
}

/** Procura alguém pelo código (para mostrar quem é antes de pedir). */
export async function findByCode(code: string): Promise<{ card: (SocialCard & { eu: boolean }) | null; error: string | null }> {
  const { data, error } = await call('social_buscar', { p_codigo: normalizeFriendCode(code) });
  if (error) return { card: null, error };
  return { card: (data as (SocialCard & { eu: boolean }) | null) ?? null, error: null };
}

const REQUEST_TEXT: Record<string, string> = {
  pedido: 'Pedido enviado. Quando a pessoa aceitar, ela aparece no ranking.',
  ja_pedido: 'Você já mandou um pedido para essa pessoa.',
  ja_amigos: 'Vocês já são amigos.',
  aceito: 'Essa pessoa já tinha pedido você. Agora vocês são amigos!',
};

export async function requestFriend(code: string): Promise<SocialResult> {
  const { data, error } = await call('social_pedir', { p_codigo: normalizeFriendCode(code) });
  if (error) return { ok: false, message: error };
  void refreshSocial();
  return { ok: true, message: REQUEST_TEXT[String(data)] ?? REQUEST_TEXT.pedido };
}

export async function answerFriend(code: string, accept: boolean): Promise<SocialResult> {
  const { error } = await call('social_responder', { p_codigo: code, p_aceitar: accept });
  if (error) return { ok: false, message: error };
  await refreshSocial();
  return { ok: true, message: accept ? 'Agora vocês são amigos!' : 'Pedido recusado.' };
}

/** Desfaz a amizade ou cancela um pedido enviado. */
export async function removeFriend(code: string): Promise<SocialResult> {
  const { error } = await call('social_remover', { p_codigo: code });
  if (error) return { ok: false, message: error };
  await refreshSocial();
  return { ok: true };
}

/**
 * Bloqueia: desfaz a amizade (ou o pedido) e a pessoa não consegue mais achar
 * você nem mandar pedidos. Ela não é avisada.
 */
export async function blockPerson(code: string, name: string): Promise<SocialResult> {
  const { error } = await call('social_bloquear', { p_codigo: code });
  if (error) return { ok: false, message: error };
  await refreshSocial();
  return { ok: true, message: `${name} foi bloqueado(a).` };
}

export async function unblockPerson(id: number): Promise<SocialResult> {
  const { error } = await call('social_desbloquear', { p_id: id });
  if (error) return { ok: false, message: error };
  await refreshSocial();
  return { ok: true, message: 'Desbloqueado(a). A pessoa pode achar você de novo pelo código.' };
}

export interface ChallengeInput {
  title: string;
  type: ChallengeType;
  goal: number;
  start: ISODate;
  end: ISODate;
  invite: string[];
}

export async function createChallenge(input: ChallengeInput): Promise<SocialResult> {
  const { error } = await call('social_criar_desafio', {
    p_titulo: input.title.trim(),
    p_tipo: input.type,
    p_meta: Math.round(input.goal),
    p_inicio: input.start,
    p_fim: input.end,
    p_convidados: input.invite,
  });
  if (error) return { ok: false, message: error };
  await refreshSocial();
  return { ok: true, message: input.invite.length ? 'Desafio criado! Os convites foram enviados.' : 'Desafio criado!' };
}

export async function inviteToChallenge(id: string, codes: string[]): Promise<SocialResult> {
  const { data, error } = await call('social_convidar_desafio', { p_id: id, p_convidados: codes });
  if (error) return { ok: false, message: error };
  await refreshSocial();
  const n = typeof data === 'number' ? data : 0;
  return { ok: true, message: n === 0 ? 'Ninguém novo foi convidado (o desafio aceita até 10 pessoas).' : n === 1 ? 'Convite enviado.' : `${n} convites enviados.` };
}

/** Aceita o convite (true) ou sai do desafio (false). */
export async function answerChallenge(id: string, accept: boolean): Promise<SocialResult> {
  const { error } = await call('social_responder_desafio', { p_id: id, p_aceitar: accept });
  if (error) return { ok: false, message: error };
  await refreshSocial();
  return { ok: true, message: accept ? 'Você entrou no desafio. Bora!' : undefined };
}

/* ------------------------------------------------------------------ */
/* Início                                                              */
/* ------------------------------------------------------------------ */

let started = false;

export function startSocialSync(): void {
  if (started || typeof window === 'undefined') return;
  started = true;

  onAuthChange((user) => {
    if (!user) {
      useSocial.setState({ status: 'idle', state: null, error: null, loadedAt: null });
      return;
    }
    const known = read<ActiveMemo>(ACTIVE_KEY);
    if (known && known.userId !== user.id) {
      write(ACTIVE_KEY, null);
      write(UPLOAD_KEY, null);
      useSocial.setState({ status: 'idle', state: null, error: null, loadedAt: null });
    }
  });

  // Depois de cada sincronização os dados estão em dia: hora de mandar o resumo.
  let timer: number | undefined;
  useSync.subscribe((state, prev) => {
    if (prev.status === 'syncing' && state.status === 'idle') {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void publishSocial().then(() => {
          // Social ativo: confere pedidos e desafios de vez em quando, mesmo fora da tela
          // Amigos (é assim que a recompensa de um desafio cumprido chega).
          const user = useAuth.getState().user;
          const known = read<ActiveMemo>(ACTIVE_KEY);
          const { loadedAt } = useSocial.getState();
          if (user && known?.userId === user.id && known.active && (!loadedAt || Date.now() - loadedAt > BACKGROUND_REFRESH_MS)) {
            void refreshSocial();
          }
        });
      }, 2000);
    }
  });
}
