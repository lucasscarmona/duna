import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/sora/wght.css';
import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-600.css';
import './styles/index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { startErrorReporting } from './lib/errors';
import { setupPWA } from './pwa';
import { initAuth } from './sync/auth';
import { startAutoSync } from './sync/engine';
import { startPushSync } from './sync/push';
import { captureInvite, startSocialSync } from './sync/social';

// Antes de desenhar o app: o login lê (e limpa) os links que chegam por e-mail.
startErrorReporting();
setupPWA();
captureInvite();
startAutoSync();
startPushSync();
startSocialSync();
initAuth();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary full>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
