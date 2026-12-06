import { describe, expect, it } from 'vitest';
import { openDialog } from './dialog';

// Janela de mentira: registra quem recebeu o foco.
function janela(comCampo: boolean) {
  let focado = '';
  const campo = { focus: () => (focado = 'campo') };
  const dlg = {
    open: false,
    showModal() {
      this.open = true;
    },
    querySelector: (sel: string) => (comCampo && sel === '[data-autofocus]' ? campo : null),
    focus: () => (focado = 'janela'),
  };
  return { dlg, focado: () => focado };
}

const tela = (fine: boolean) => ({ matchMedia: () => ({ matches: fine }) as MediaQueryList });

describe('openDialog', () => {
  it('no celular, o foco fica na janela (não no X nem no campo)', () => {
    const j = janela(true);
    openDialog(j.dlg as unknown as HTMLDialogElement, tela(false));
    expect(j.dlg.open).toBe(true);
    expect(j.focado()).toBe('janela');
  });

  it('com mouse, o campo marcado já recebe o foco', () => {
    const j = janela(true);
    openDialog(j.dlg as unknown as HTMLDialogElement, tela(true));
    expect(j.focado()).toBe('campo');
  });

  it('com mouse e sem campo marcado, o foco fica na janela', () => {
    const j = janela(false);
    openDialog(j.dlg as unknown as HTMLDialogElement, tela(true));
    expect(j.focado()).toBe('janela');
  });
});
