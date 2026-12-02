import { describe, expect, it } from 'vitest';
import { addDays } from '../lib/dates';
import { mkBlock, mkLog } from './test-helpers';
import { bestStreak, canCheck, cellState, currentStreak, dayStats, makeLookup } from './tracking';
import type { TaskLog } from './types';

const TODAY = '2026-12-02'; // quarta

function lookupOf(logs: TaskLog[]) {
  return makeLookup(Object.fromEntries(logs.map((l) => [l.id, l])));
}

describe('janela para marcar', () => {
  it('permite hoje e ontem, nunca o futuro', () => {
    expect(canCheck(TODAY, TODAY)).toBe(true);
    expect(canCheck('2026-12-01', TODAY)).toBe(true);
    expect(canCheck('2026-11-30', TODAY)).toBe(false);
    expect(canCheck('2026-12-03', TODAY)).toBe(false);
  });

  it('estado de cada célula da semana', () => {
    expect(cellState(true, undefined, '2026-11-30', TODAY)).toBe('missed');
    expect(cellState(true, undefined, '2026-12-01', TODAY)).toBe('late');
    expect(cellState(true, undefined, TODAY, TODAY)).toBe('pending');
    expect(cellState(true, undefined, '2026-12-03', TODAY)).toBe('future');
    expect(cellState(false, undefined, TODAY, TODAY)).toBe('none');
  });
});

describe('estatística do dia', () => {
  it('parcial vale metade e pulada com motivo não conta', () => {
    const a = mkBlock();
    const b = mkBlock();
    const c = mkBlock();
    const lookup = lookupOf([mkLog(a, TODAY), mkLog(b, TODAY, 'partial'), mkLog(c, TODAY, 'skipped')]);
    const s = dayStats([a, b, c], lookup, TODAY);
    expect(s.effective).toBe(2);
    expect(s.ratio).toBe(0.75);
    expect(s.perfect).toBe(false);
  });

  it('dia sem nada agendado é neutro', () => {
    const s = dayStats([mkBlock({ days: [1] })], lookupOf([]), TODAY);
    expect(s.ratio).toBeNull();
  });
});

describe('sequência', () => {
  const a = mkBlock({ days: [1, 2, 3, 4, 5], validFrom: '2026-11-23' });
  const b = mkBlock({ days: [1, 2, 3, 4, 5], validFrom: '2026-11-23' });

  it('conta dias com 70% ou mais e pula o fim de semana sem tarefas', () => {
    const logs: TaskLog[] = [];
    for (const d of ['2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01']) logs.push(mkLog(a, d), mkLog(b, d));
    const lookup = lookupOf(logs);
    expect(currentStreak([a, b], lookup, TODAY)).toBe(4);
  });

  it('hoje só soma quando passou do mínimo, e não quebra antes disso', () => {
    const logs = [mkLog(a, '2026-12-01'), mkLog(b, '2026-12-01'), mkLog(a, TODAY)];
    expect(currentStreak([a, b], lookupOf(logs), TODAY)).toBe(1);
    logs.push(mkLog(b, TODAY));
    expect(currentStreak([a, b], lookupOf(logs), TODAY)).toBe(2);
  });

  it('um dia fraco quebra a sequência', () => {
    const logs = [mkLog(a, '2026-11-27'), mkLog(b, '2026-11-27'), mkLog(a, '2026-11-30')];
    expect(currentStreak([a, b], lookupOf(logs), '2026-12-01')).toBe(0);
  });

  it('melhor sequência do histórico', () => {
    const logs: TaskLog[] = [];
    let d = '2026-11-23';
    for (let i = 0; i < 5; i++, d = addDays(d, 1)) logs.push(mkLog(a, d), mkLog(b, d));
    expect(bestStreak([a, b], lookupOf(logs), TODAY)).toBe(5);
  });
});
