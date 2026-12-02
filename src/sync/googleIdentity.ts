/*
 * Botão "Continuar com o Google" do próprio Google (Google Identity Services).
 *
 * Com ele, a janela do Google mostra "meuduna.com" em vez do endereço do
 * servidor de login. O Google devolve um token de identidade, que o Supabase
 * troca pela sessão (signInWithIdToken).
 *
 * Quando o botão do Google não funciona bem (app instalado no iPhone, script
 * bloqueado, janela bloqueada), o Duna usa o login por redirecionamento.
 */

/** ID do cliente OAuth do Google. É público: aparece no próprio link de login. */
export const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '113633453663-vo8891atmq3loeu1vqcajndt5if359es.apps.googleusercontent.com';

const SCRIPT_URL = 'https://accounts.google.com/gsi/client';

export interface GoogleCredentialResponse {
  credential: string;
}

export interface GoogleIdConfig {
  client_id: string;
  callback: (response: GoogleCredentialResponse) => void;
  error_callback?: (error: { type?: string }) => void;
  nonce?: string;
  ux_mode?: 'popup' | 'redirect';
  auto_select?: boolean;
  itp_support?: boolean;
  use_fedcm_for_button?: boolean;
  context?: 'signin' | 'signup' | 'use';
}

export interface GoogleButtonOptions {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  logo_alignment?: 'left' | 'center';
  width?: number;
  locale?: string;
}

export interface GoogleId {
  initialize(config: GoogleIdConfig): void;
  renderButton(parent: HTMLElement, options: GoogleButtonOptions): void;
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

let loading: Promise<GoogleId> | null = null;

/** Carrega o script do Google uma vez. Falha se demorar demais ou for bloqueado. */
export function loadGoogleIdentity(timeoutMs = 6000): Promise<GoogleId> {
  const ready = window.google?.accounts?.id;
  if (ready) return Promise.resolve(ready);
  if (!loading) {
    loading = new Promise<GoogleId>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_URL;
      script.async = true;
      const timer = window.setTimeout(() => reject(new Error('O botão do Google demorou para carregar.')), timeoutMs);
      script.onload = () => {
        window.clearTimeout(timer);
        const id = window.google?.accounts?.id;
        if (id) resolve(id);
        else reject(new Error('O botão do Google não carregou.'));
      };
      script.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('O botão do Google foi bloqueado.'));
      };
      document.head.appendChild(script);
    }).catch((e: unknown) => {
      loading = null;
      throw e;
    });
  }
  return loading;
}

/**
 * Número de uso único que amarra o token do Google a este pedido de login.
 * O Google recebe o hash (SHA-256, em hexadecimal) e o Supabase confere com o original.
 */
export async function createNonce(): Promise<{ raw: string; hashed: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const raw = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return { raw, hashed };
}

/** App instalado no iPhone: a janela do Google não volta direito, então usa o redirecionamento. */
export function prefersRedirectLogin(): boolean {
  return typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
