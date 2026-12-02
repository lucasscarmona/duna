import type { CSSProperties } from 'react';

/** Estilo com variáveis CSS (ex.: a cor da tarefa em --c). */
export function cssVars(vars: Record<`--${string}`, string | number>, extra: CSSProperties = {}): CSSProperties {
  return { ...(vars as CSSProperties), ...extra };
}
