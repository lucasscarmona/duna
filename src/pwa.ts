import { registerSW } from 'virtual:pwa-register';
import { reloadForNewVersion, saveAndReload } from './lib/reload';
import { requestPersistentStorage } from './store/storage';
import { toast } from './store/toasts';

let updateReady = false;

/**
 * Versão nova já instalada: em vez de recarregar no meio do uso, avisa com um
 * botão "Atualizar" e, se a pessoa não tocar, atualiza quando o app sair da
 * tela (ao trocar de app ou de aba).
 */
function onNewVersion(): void {
  if (updateReady) return;
  updateReady = true;
  if (document.visibilityState === 'hidden') {
    saveAndReload();
    return;
  }
  toast('Nova versão do Duna pronta.', { action: { label: 'Atualizar', run: saveAndReload }, duration: 30_000 });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveAndReload();
  });
}

/** Registra o service worker (app instalável e offline) em produção. */
export function setupPWA(): void {
  // Pedaço do app que sumiu numa atualização: recarrega uma vez para pegar a versão nova.
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadForNewVersion()) event.preventDefault();
  });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    registerSW({ immediate: true, onNeedReload: onNewVersion });
  } catch {
    // sem service worker: o app continua funcionando online
  }
  void requestPersistentStorage();
}
