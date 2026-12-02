import { createClient } from '@supabase/supabase-js';
import { create } from 'zustand';
import { parseAuthLink, type AuthLink, type AuthLinkType } from './authLink';
import { getClient, siteUrl, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './client';

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthNotice {
  tone: 'ok' | 'error' | 'info';
  text: string;
  /** Mostra o botão para reenviar o e-mail de confirmação. */
  offerResend?: boolean;
  /** O link de confirmação foi aberto aqui e o e-mail foi confirmado. */
  emailConfirmed?: boolean;
}

export const CONFIRMED_TEXT = 'E-mail confirmado! Sua conta está pronta e o que você fizer no Duna fica salvo na nuvem.';

interface AuthState {
  /** A sessão salva já foi verificada. */
  ready: boolean;
  user: AuthUser | null;
  /** Abriu o link de "esqueci a senha" e precisa definir uma nova. */
  recovery: boolean;
  /** Abrindo um link recebido por e-mail. */
  verifyingLink: boolean;
  /** Resultado do link do e-mail, mostrado na tela da conta. */
  notice: AuthNotice | null;
}

export const useAuth = create<AuthState>(() => ({ ready: false, user: null, recovery: false, verifyingLink: false, notice: null }));

export function clearAuthNotice(): void {
  if (useAuth.getState().notice) useAuth.setState({ notice: null });
}

type Listener = (user: AuthUser | null, event: string) => void;
const listeners = new Set<Listener>();

/** Avisa o motor de sincronização quando alguém entra ou sai. */
export function onAuthChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let started = false;

/** Tira o link do e-mail do endereço (antes de o app abrir) e vai para a tela da conta. */
function takeAuthLink(): AuthLink | null {
  if (typeof window === 'undefined') return null;
  const { link, cleanUrl } = parseAuthLink(window.location.href);
  if (link) window.history.replaceState(window.history.state, '', cleanUrl);
  return link;
}

/** Marca (só nesta aba) que a pessoa saiu para entrar com o Google, para entender a volta. */
const GOOGLE_FLAG = 'duna-entrando-com-google';

function takeGoogleFlag(): boolean {
  try {
    const was = sessionStorage.getItem(GOOGLE_FLAG) !== null;
    sessionStorage.removeItem(GOOGLE_FLAG);
    return was;
  } catch {
    return false;
  }
}

export function initAuth(): void {
  if (started) return;
  started = true;
  const fromGoogle = takeGoogleFlag();
  const link = takeAuthLink();
  if (fromGoogle && link?.kind === 'error') {
    const cancelled = /access_denied|cancel|denied/i.test(`${link.code} ${link.description}`);
    useAuth.setState({
      notice: cancelled
        ? { tone: 'info', text: 'O login com o Google foi cancelado. Você pode tentar de novo ou entrar com e-mail e senha.' }
        : { tone: 'error', text: 'Não foi possível entrar com o Google agora. Tente de novo daqui a pouco.' },
    });
  }
  const client = getClient();
  client.auth.onAuthStateChange((event, session) => {
    const user = session?.user ? { id: session.user.id, email: session.user.email ?? '' } : null;
    useAuth.setState((s) => ({ ready: true, user, recovery: event === 'PASSWORD_RECOVERY' ? true : user ? s.recovery : false }));
    // Fora do callback: chamar o Supabase aqui dentro pode travar a sessão.
    setTimeout(() => listeners.forEach((l) => l(user, event)), 0);
  });
  if (link && !(fromGoogle && link.kind === 'error')) void openAuthLink(link);
}

const EXPIRED = /expired|invalid|otp|not found|already (been )?used/i;

function linkErrorNotice(type: AuthLinkType | null, error: unknown): AuthNotice {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  if (/failed to fetch|network|load failed/i.test(msg)) {
    return { tone: 'error', text: 'Sem conexão com a internet. Abra o link do e-mail de novo quando a internet voltar.' };
  }
  if (type === 'recovery') {
    return {
      tone: 'error',
      text: 'Esse link para criar uma nova senha expirou ou já foi usado. Peça outro em "Esqueci minha senha".',
    };
  }
  if (type === 'email' || EXPIRED.test(msg)) {
    return {
      tone: 'error',
      text:
        type === 'email'
          ? 'Esse link de confirmação expirou ou já foi usado. Se você já confirmou, é só entrar. Se não, peça um novo e-mail.'
          : 'Esse link expirou ou já foi usado. Peça um novo: reenvie a confirmação ou use "Esqueci minha senha".',
      offerResend: true,
    };
  }
  return { tone: 'error', text: authErrorMessage(error) };
}

/**
 * Só confirma o e-mail, sem entrar na conta neste aparelho: quem entra é a tela
 * onde a conta foi criada (ela fica esperando a confirmação). A sessão que a
 * confirmação gera fica num cliente à parte, só na memória, e é descartada.
 */
async function confirmEmailOnly(tokenHash: string): Promise<void> {
  const temp = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'duna-auth-confirmacao' },
  });
  const { error } = await temp.auth.verifyOtp({ token_hash: tokenHash, type: 'email' });
  if (error) throw error;
  try {
    await temp.auth.signOut({ scope: 'local' });
  } catch {
    // Sem problema: essa sessão nunca foi salva.
  }
}

/** Abre o link do e-mail: confirma o cadastro ou entra para criar uma nova senha. */
async function openAuthLink(link: AuthLink): Promise<void> {
  if (link.kind === 'error') {
    useAuth.setState({ notice: linkErrorNotice(null, `${link.code} ${link.description}`) });
    return;
  }
  useAuth.setState({ verifyingLink: true, notice: null });
  try {
    if (link.type === 'email') {
      await confirmEmailOnly(link.tokenHash);
      useAuth.setState({ notice: { tone: 'ok', text: CONFIRMED_TEXT, emailConfirmed: true } });
    } else {
      const client = getClient();
      await client.auth.getSession(); // espera o login salvo carregar
      const { error } = await client.auth.verifyOtp({ token_hash: link.tokenHash, type: 'recovery' });
      if (error) throw error;
    }
  } catch (e) {
    useAuth.setState({ notice: linkErrorNotice(link.type, e) });
  } finally {
    useAuth.setState({ verifyingLink: false });
  }
}

const MESSAGES: [RegExp, string][] = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed/i, 'Confirme seu e-mail pelo link que enviamos antes de entrar.'],
  [/already registered|already been registered|user already exists/i, 'Já existe uma conta com esse e-mail. Tente entrar.'],
  [/rate limit|too many requests|security purposes/i, 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.'],
  [/not authorized|error sending|smtp/i, 'Não foi possível enviar o e-mail agora. Tente de novo daqui a pouco.'],
  [/expired|invalid or has expired/i, 'Esse link expirou ou já foi usado.'],
  [/password should be at least|password.*(short|length)/i, 'A senha precisa ter pelo menos 8 caracteres.'],
  [/weak/i, 'Senha fraca: misture letras, números e símbolos.'],
  [/invalid email|unable to validate email|email address .* invalid/i, 'Esse e-mail não parece válido.'],
  [/same password|different from the old/i, 'A nova senha precisa ser diferente da anterior.'],
  [/failed to fetch|network|load failed/i, 'Sem conexão com a internet. Tente de novo quando voltar.'],
];

export function authErrorMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  for (const [re, text] of MESSAGES) if (re.test(msg)) return text;
  return msg ? `Não deu certo: ${msg}` : 'Não deu certo. Tente de novo.';
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await getClient().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

/** Cria a conta. Devolve true quando é preciso confirmar o e-mail antes de entrar. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await getClient().auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: siteUrl() },
  });
  if (error) throw error;
  // Conta já confirmada com esse e-mail: o Supabase responde sem erro, mas sem identidades.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new Error('User already registered');
  }
  return !data.session;
}

export function isEmailNotConfirmed(error: unknown): boolean {
  return /email not confirmed/i.test(error instanceof Error ? error.message : '');
}

/** Envia de novo o e-mail de confirmação (se a conta ainda não foi confirmada). */
export async function resendConfirmation(email: string): Promise<void> {
  const { error } = await getClient().auth.resend({
    type: 'signup',
    email: email.trim(),
    options: { emailRedirectTo: siteUrl() },
  });
  if (error) throw error;
}

/**
 * Entrar (ou criar conta) com o Google. O navegador vai para o Google e volta
 * para o Duna com um código, que o Supabase troca pela sessão sozinho.
 */
export async function signInWithGoogle(): Promise<void> {
  try {
    sessionStorage.setItem(GOOGLE_FLAG, '1');
  } catch {
    // Sem sessionStorage só perdemos a mensagem caso a pessoa cancele.
  }
  const { error } = await getClient().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: siteUrl(), queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
}

/** Entrar com o token que o botão do Google devolveu (nonce: o valor original, sem hash). */
export async function signInWithGoogleIdToken(credential: string, nonce: string): Promise<void> {
  const { error } = await getClient().auth.signInWithIdToken({ provider: 'google', token: credential, nonce });
  if (error) throw error;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await getClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: siteUrl() });
  if (error) throw error;
}

export async function setNewPassword(password: string): Promise<void> {
  const { error } = await getClient().auth.updateUser({ password });
  if (error) throw error;
  useAuth.setState({ recovery: false });
}

export async function signOutFromAccount(): Promise<void> {
  await getClient().auth.signOut({ scope: 'local' });
  useAuth.setState({ user: null, recovery: false, notice: null });
}
