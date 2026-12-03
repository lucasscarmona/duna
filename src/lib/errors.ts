import { getClient } from '../sync/client';

/*
 * Relatório de erros: quando algo quebra no app de alguém, chega um registro
 * curto no banco (mensagem, onde aconteceu, versão do app e navegador). Não
 * vai nada da conta nem do que a pessoa escreveu: trechos longos entre aspas e
 * endereços completos são cortados.
 */

const MAX_PER_SESSION = 5;
let sent = 0;
const seen = new Set<string>();

/** Erros que não são do Duna ou que não dá para corrigir (rede, extensões do navegador…). */
const NOISE = [
  /ResizeObserver loop/i,
  /^Error: Script error\.?$/i,
  /failed to fetch|load failed|networkerror|network request failed|fetch failed/i,
  /AbortError|operation was aborted/i,
  /chrome-extension:|moz-extension:|safari-extension:|safari-web-extension:|webkit-masked-url:/i,
  /dynamically imported module|Importing a module script failed|Unable to preload/i,
];

/** Tira o que pode ter texto da pessoa (trechos entre aspas) e deixa só o caminho dos endereços. */
export function scrub(text: string, max: number): string {
  return text
    .replace(/"[^"\n]{16,}"/g, '"…"')
    .replace(/https?:\/\/[^\s)]+/g, (url) => {
      try {
        return new URL(url).pathname;
      } catch {
        return '…';
      }
    })
    .slice(0, max);
}

export function isNoise(message: string, stack = ''): boolean {
  return NOISE.some((re) => re.test(message) || re.test(stack));
}

export function reportError(error: unknown, where: string, extra = ''): void {
  if (!import.meta.env.PROD) {
    console.error('[duna]', where, error);
    return;
  }
  try {
    const e = error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'Erro sem mensagem');
    const message = `${e.name}: ${e.message}`;
    const stack = `${e.stack ?? ''}${extra ? `\n${extra}` : ''}`;
    if (isNoise(message, stack)) return;
    const key = message.slice(0, 200);
    if (seen.has(key) || sent >= MAX_PER_SESSION) return;
    seen.add(key);
    sent++;
    getClient()
      .rpc('registrar_erro', {
        p_mensagem: scrub(message, 300),
        p_pilha: scrub(stack, 2000),
        p_local: scrub(`${where} ${location.hash.split('?')[0] || '#/'}`, 120),
        p_versao: __APP_VERSION__.slice(0, 60),
        p_navegador: navigator.userAgent.slice(0, 200),
      })
      .then(
        () => undefined,
        () => undefined,
      );
  } catch {
    // o relatório nunca pode quebrar o app
  }
}

/** Erros que escapam de tudo (fora das telas). */
export function startErrorReporting(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('error', (ev) => reportError(ev.error ?? ev.message, 'janela'));
  window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason, 'promessa'));
}
