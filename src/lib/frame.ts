/*
 * Proteção contra "clickjacking": um site malicioso abre o Duna escondido
 * dentro de um quadro (iframe) e engana a pessoa para clicar em botões dele
 * (apagar dados, aceitar amizade…). O GitHub Pages não deixa mandar o
 * cabeçalho que proíbe isso, então o próprio app confere: dentro de um quadro,
 * ele não abre e mostra só um link para abrir o Duna de verdade.
 */

export function isFramed(win: { readonly top: unknown; readonly self: unknown } = window): boolean {
  try {
    return win.top !== win.self;
  } catch {
    // Quadro de outro site: o navegador nem deixa olhar a janela de cima.
    return true;
  }
}

export function showFramedNotice(root: HTMLElement): void {
  const box = document.createElement('div');
  box.style.cssText =
    'min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;font-family:system-ui,sans-serif;color:#f3ebdd;background:#0F1117';
  const text = document.createElement('p');
  text.textContent = 'Por segurança, o Duna só abre na própria página.';
  const link = document.createElement('a');
  link.href = location.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Abrir o Duna';
  link.style.cssText = 'color:#e9b85c;font-weight:600';
  box.append(text, link);
  root.replaceChildren(box);
}
