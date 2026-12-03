/*
 * Procura versão nova do Duna enquanto o app está aberto.
 *
 * O navegador só confere se o service worker mudou quando a página é carregada
 * do zero. No celular, o app instalado quase nunca é aberto do zero: ele fica
 * pausado em segundo plano e só volta para a tela. Por isso conferimos também
 * quando o app volta para a tela (no máximo a cada 5 minutos) e a cada hora com
 * ele aberto. Quando há versão nova, o service worker baixa sozinho e o app
 * mostra o aviso "Nova versão do Duna pronta" (src/pwa.ts).
 */

export const CHECK_INTERVAL = 60 * 60 * 1000;
export const MIN_GAP = 5 * 60 * 1000;

interface Deps {
  now: () => number;
  online: () => boolean;
  visible: () => boolean;
  onVisible: (fn: () => void) => void;
  every: (fn: () => void, ms: number) => void;
}

const browserDeps = (): Deps => ({
  now: Date.now,
  online: () => navigator.onLine !== false,
  visible: () => document.visibilityState === 'visible',
  onVisible: (fn) =>
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') fn();
    }),
  every: (fn, ms) => void setInterval(fn, ms),
});

export function watchForUpdates(registration: Pick<ServiceWorkerRegistration, 'update' | 'installing'>, deps: Deps = browserDeps()): () => void {
  // O registro acabou de conferir: a próxima conferência só daqui a pouco.
  let last = deps.now();
  const check = () => {
    if (!deps.online() || registration.installing || deps.now() - last < MIN_GAP) return;
    last = deps.now();
    registration.update().catch(() => undefined);
  };
  deps.onVisible(check);
  deps.every(() => {
    if (deps.visible()) check();
  }, CHECK_INTERVAL);
  return check;
}
