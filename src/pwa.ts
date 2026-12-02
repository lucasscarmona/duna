import { registerSW } from 'virtual:pwa-register';
import { requestPersistentStorage } from './store/storage';

/** Registra o service worker (app instalável e offline) em produção. */
export function setupPWA(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    registerSW({ immediate: true });
  } catch {
    // sem service worker: o app continua funcionando online
  }
  void requestPersistentStorage();
}
