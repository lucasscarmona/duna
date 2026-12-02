import { describe, expect, it } from 'vitest';
import { addDays } from '../lib/dates';
import { mkBlock, mkLog } from './test-helpers';
import { bestStreak, canCheck, cellState, currentStreak, dayStats, makeLookup, streakSummary } from './tracking';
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

describe('escudos da sequência', () => {
  // Rotina de segunda a sexta desde 23/11. Hoje: quarta, 02/12.
  const a = mkBlock({ days: [1, 2, 3, 4, 5], validFrom: '2026-11-23' });
  const b = mkBlock({ days: [1, 2, 3, 4, 5], validFrom: '2026-11-23' });
  const full = (dates: string[]) => dates.flatMap((d) => [mkLog(a, d), mkLog(b, d)]);
  // 23 a 27/11 cumpridos (5 dias), 30/11 falhou, 01/12 cumprido.
  const logs = [...full(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-12-01']), mkLog(a, '2026-11-30')];
  const lookup = lookupOf(logs);

  it('sem escudo, o dia fraco quebra a sequência', () => {
    const s = streakSummary([a, b], lookup, TODAY);
    expect(s.current).toBe(1);
    expect(s.best).toBe(5);
    expect(s.protectedDays).toEqual([]);
  });

  it('com escudo, o dia fraco não quebra (nem soma) e o escudo é gasto', () => {
    const s = streakSummary([a, b], lookup, TODAY, ['2026-11-20']);
    expect(s.current).toBe(6);
    expect(s.best).toBe(6);
    expect(s.protectedDays).toEqual(['2026-11-30']);
    expect(s.shieldsLeft).toBe(0);
  });

  it('escudo comprado no dia seguinte ainda vale; dois dias depois, não', () => {
    expect(streakSummary([a, b], lookup, TODAY, ['2026-12-01']).protectedDays).toEqual(['2026-11-30']);
    const late = streakSummary([a, b], lookup, TODAY, ['2026-12-02']);
    expect(late.protectedDays).toEqual([]);
    expect(late.current).toBe(1);
    expect(late.shieldsLeft).toBe(1);
  });

  it('buraco maior que os escudos: a sequência quebra e os escudos ficam guardados', () => {
    const gapLogs = lookupOf(full(['2026-11-23', '2026-11-24', '2026-11-25', '2026-12-01']));
    // 26, 27 e 30/11 falharam: 3 dias, só 2 escudos.
    const s = streakSummary([a, b], gapLogs, TODAY, ['2026-11-01', '2026-11-02']);
    expect(s.current).toBe(1);
    expect(s.protectedDays).toEqual([]);
    expect(s.shieldsLeft).toBe(2);
    // Com 3 escudos, o buraco inteiro é coberto (o fim de semana não conta).
    const ok = streakSummary([a, b], gapLogs, TODAY, ['2026-11-01', '2026-11-02', '2026-11-03']);
    expect(ok.current).toBe(4);
    expect(ok.protectedDays).toEqual(['2026-11-26', '2026-11-27', '2026-11-30']);
  });

  it('sem sequência para proteger, o escudo não é gasto', () => {
    const s = streakSummary([a, b], lookupOf(full(['2026-12-01'])), TODAY, ['2026-11-01']);
    expect(s.shieldsLeft).toBe(1);
    expect(s.protectedDays).toEqual([]);
  });

  it('ontem ainda aberto e abaixo do mínimo: o escudo já segura, e volta se ontem for marcado', () => {
    const base = full(['2026-11-27', '2026-11-30']);
    const s = streakSummary([a, b], lookupOf(base), TODAY, ['2026-11-01']);
    expect(s.protectedDays).toEqual(['2026-12-01']);
    expect(s.current).toBe(2);
    const marked = streakSummary([a, b], lookupOf([...base, ...full(['2026-12-01'])]), TODAY, ['2026-11-01']);
    expect(marked.protectedDays).toEqual([]);
    expect(marked.shieldsLeft).toBe(1);
    expect(marked.current).toBe(3);
  });

  it('hoje nunca gasta escudo', () => {
    const s = streakSummary([a, b], lookupOf(full(['2026-12-01'])), TODAY, ['2026-11-01']);
    expect(s.current).toBe(1);
    expect(s.shieldsLeft).toBe(1);
  });
});
