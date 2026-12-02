import { create } from 'zustand';
import { getClient, siteUrl } from './client';

export interface AuthUser {
  id: string;
  email: string;
}

interface AuthState {
  /** A sessão salva já foi verificada. */
  ready: boolean;
  user: AuthUser | null;
  /** Abriu o link de "esqueci a senha" e precisa definir uma nova. */
  recovery: boolean;
}

export const useAuth = create<AuthState>(() => ({ ready: false, user: null, recovery: false }));

type Listener = (user: AuthUser | null, event: string) => void;
const listeners = new Set<Listener>();

/** Avisa o motor de sincronização quando alguém entra ou sai. */
export function onAuthChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let started = false;

export function initAuth(): void {
  if (started) return;
  started = true;
  const client = getClient();
  client.auth.onAuthStateChange((event, session) => {
    const user = session?.user ? { id: session.user.id, email: session.user.email ?? '' } : null;
    useAuth.setState((s) => ({ ready: true, user, recovery: event === 'PASSWORD_RECOVERY' ? true : user ? s.recovery : false }));
    // Fora do callback: chamar o Supabase aqui dentro pode travar a sessão.
    setTimeout(() => listeners.forEach((l) => l(user, event)), 0);
  });
}

const MESSAGES: [RegExp, string][] = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed/i, 'Confirme seu e-mail pelo link que enviamos antes de entrar.'],
  [/already registered|already been registered|user already exists/i, 'Já existe uma conta com esse e-mail. Tente entrar.'],
  [/rate limit|too many requests|security purposes/i, 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.'],
  [/not authorized/i, 'Ainda não dá para enviar o e-mail de confirmação para esse endereço: o envio de e-mails do Duna está sendo configurado.'],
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
  return !data.session;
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
  useAuth.setState({ user: null, recovery: false });
}
