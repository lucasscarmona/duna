/** Aberto como app (tela de início ou "Instalar app"), não numa aba do navegador. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** iPhone, iPod ou iPad (o iPad se apresenta como Mac, mas tem toque). */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/**
 * No Safari do iPhone (fora da tela de início), o navegador apaga os dados de
 * sites que ficam 7 dias sem ser abertos, e o Duna da tela de início não
 * enxerga o que ficou no Safari.
 */
export function isIOSBrowserTab(): boolean {
  return isIOS() && !isStandalone();
}
