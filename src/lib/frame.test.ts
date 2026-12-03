import { describe, expect, it } from 'vitest';
import { isFramed } from './frame';

describe('isFramed', () => {
  it('janela normal não está num quadro', () => {
    const w = {};
    expect(isFramed({ top: w, self: w })).toBe(false);
  });

  it('dentro de um quadro', () => {
    expect(isFramed({ top: {}, self: {} })).toBe(true);
  });

  it('quadro de outro site (o navegador bloqueia o acesso) conta como quadro', () => {
    const win = {
      get top(): unknown {
        throw new Error('SecurityError');
      },
      self: {},
    };
    expect(isFramed(win)).toBe(true);
  });
});
