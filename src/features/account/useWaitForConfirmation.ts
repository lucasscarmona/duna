import { useEffect, useRef } from 'react';
import { isEmailNotConfirmed, signIn } from '../../sync/auth';

/** Tenta entrar a cada 20 s enquanto a aba está aberta (o Supabase aceita ~30 tentativas a cada 5 min). */
const POLL_MS = 20_000;
/** Ao voltar para a aba, tenta na hora, mas não mais que uma vez a cada 4 s. */
const MIN_GAP_MS = 4_000;
/** Depois de muitas tentativas seguidas recusadas, espera mais. */
const RATE_LIMIT_MS = 60_000;
/** Depois de 30 min esperando, só tenta quando a pessoa volta para a aba. */
const POLL_FOR_MS = 30 * 60_000;

export interface PendingCredentials {
  email: string;
  password: string;
}

/**
 * Conta criada, falta confirmar o e-mail (talvez no celular). Esta tela fica
 * tentando entrar com o e-mail e a senha que a pessoa acabou de digitar
 * (guardados só na memória) e entra sozinha assim que a confirmação acontece.
 */
export function useWaitForConfirmation(
  credentials: PendingCredentials | null,
  onConfirmed: () => void,
  onFailed: (error: unknown) => void,
): void {
  const handlers = useRef({ onConfirmed, onFailed });
  useEffect(() => {
    handlers.current = { onConfirmed, onFailed };
  });

  useEffect(() => {
    if (!credentials) return;
    const startedAt = Date.now();
    let stopped = false;
    let busy = false;
    let last = 0;
    let delay = POLL_MS;
    let timer: number | undefined;

    const schedule = () => {
      window.clearTimeout(timer);
      if (stopped || Date.now() - startedAt > POLL_FOR_MS) return;
      timer = window.setTimeout(() => void attempt(), delay);
    };

    const attempt = async () => {
      if (stopped || busy) return;
      if (document.visibilityState !== 'visible') return; // volta a tentar quando a aba aparecer
      if (Date.now() - last < MIN_GAP_MS) return schedule();
      busy = true;
      last = Date.now();
      try {
        await signIn(credentials.email, credentials.password);
        // Avisa mesmo que a tela já tenha trocado: ao entrar, ela some antes de chegar aqui.
        stopped = true;
        handlers.current.onConfirmed();
      } catch (e) {
        if (stopped) return;
        const msg = e instanceof Error ? e.message : '';
        if (isEmailNotConfirmed(e) || /failed to fetch|network|load failed/i.test(msg)) {
          delay = POLL_MS;
        } else if (/rate limit|too many/i.test(msg)) {
          delay = RATE_LIMIT_MS;
        } else {
          // Ex.: senha errada. Não adianta continuar tentando.
          stopped = true;
          handlers.current.onFailed(e);
        }
      } finally {
        busy = false;
        schedule();
      }
    };

    const onBack = () => {
      if (document.visibilityState === 'visible') void attempt();
    };
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('focus', onBack);
    schedule();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('focus', onBack);
    };
  }, [credentials]);
}
