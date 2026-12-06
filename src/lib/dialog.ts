/**
 * Abre uma janela (dialog nativo) e decide onde o foco começa.
 *
 * Sem isto, o navegador põe o foco no primeiro botão (o X de fechar), e o
 * Safari do iPhone desenha a moldura dourada de foco em volta dele. O foco vai
 * para a própria janela (o leitor de tela anuncia o título; o Tab segue para o
 * X). Com mouse e teclado, um campo marcado com data-autofocus já recebe o
 * foco para digitar; no celular não, para o teclado não cobrir a janela.
 */
export function openDialog(dlg: HTMLDialogElement, win: Pick<Window, 'matchMedia'> = window) {
  dlg.showModal();
  const fine = typeof win.matchMedia === 'function' && win.matchMedia('(pointer: fine)').matches;
  const field = fine ? dlg.querySelector<HTMLElement>('[data-autofocus]') : null;
  if (field) field.focus();
  else dlg.focus({ preventScroll: true });
}
