import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/sora/wght.css';
import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-600.css';
import './styles/index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { setupPWA } from './pwa';
import { initAuth } from './sync/auth';
import { startAutoSync } from './sync/engine';
import { startPushSync } from './sync/push';

// Antes de desenhar o app: o login lê (e limpa) os links que chegam por e-mail.
setupPWA();
startAutoSync();
startPushSync();
initAuth();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
