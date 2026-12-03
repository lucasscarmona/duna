import { registerSW } from 'virtual:pwa-register';
import { reloadForNewVersion, saveAndReload } from './lib/reload';
import { watchForUpdates } from './lib/updates';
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
  // Sinal mais confiável de versão nova: o service worker que controla a
  // página mudou. (Na primeira visita ele só passa a controlar; não é versão nova.)
  let controlled = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (controlled) onNewVersion();
    controlled = true;
  });
  try {
    registerSW({
      immediate: true,
      onNeedReload: onNewVersion,
      // App que fica aberto ou pausado no celular também recebe as versões novas.
      onRegisteredSW: (_url, registration) => {
        if (registration) watchForUpdates(registration);
      },
    });
  } catch {
    // sem service worker: o app continua funcionando online
  }
  void requestPersistentStorage();
}
