import { describe, expect, it } from 'vitest';
import { isNoise, scrub } from './errors';

describe('relatório de erros', () => {
  it('não leva texto da pessoa nem endereços completos', () => {
    const msg = 'SyntaxError: Unexpected token \'o\', "minha nota secreta sobre a prova" is not valid JSON';
    expect(scrub(msg, 300)).toBe('SyntaxError: Unexpected token \'o\', "…" is not valid JSON');
    expect(scrub('at f (https://meuduna.com/assets/index-abc.js:1:2345)', 300)).toBe('at f (/assets/index-abc.js:1:2345)');
    expect(scrub("TypeError: Cannot read properties of undefined (reading 'title')", 300)).toBe(
      "TypeError: Cannot read properties of undefined (reading 'title')",
    );
    expect(scrub('x'.repeat(500), 300)).toHaveLength(300);
  });

  it('ignora erros de rede, de extensões e de arquivos de versão antiga', () => {
    expect(isNoise('TypeError: Failed to fetch')).toBe(true);
    expect(isNoise('TypeError: Load failed')).toBe(true);
    expect(isNoise('Error: ResizeObserver loop completed with undelivered notifications.')).toBe(true);
    expect(isNoise('Error: x', 'at y (chrome-extension://abc/content.js:1:1)')).toBe(true);
    expect(isNoise('TypeError: Failed to fetch dynamically imported module: https://meuduna.com/assets/x.js')).toBe(true);
    expect(isNoise('Error: Script error.')).toBe(true);
    expect(isNoise("TypeError: Cannot read properties of undefined (reading 'title')")).toBe(false);
  });
});
