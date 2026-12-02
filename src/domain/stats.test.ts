import { describe, expect, it } from 'vitest';
import { dailyPoints, minutesByCategory, monthLabel, periodDates, shiftPeriod, summarize, xpByWeek } from './stats';
import { mkBlock, mkLog } from './test-helpers';
import { makeLookup } from './tracking';
import type { LedgerEntry, TaskLog } from './types';

const TODAY = '2026-12-02'; // quarta

function entry(id: string, date: string, xp: number, extra: Partial<LedgerEntry> = {}): LedgerEntry {
  return { id, source: 'task', sourceId: id, date, xp, amber: 0, label: id, category: null, createdAt: '', updatedAt: '', deletedAt: null, ...extra };
}

const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x]));

describe('períodos', () => {
  it('semana começando na segunda e mês inteiro', () => {
    expect(periodDates('semana', TODAY, 1)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    const dez = periodDates('mes', TODAY, 1);
    expect(dez).toHaveLength(31);
    expect(dez[0]).toBe('2026-12-01');
    expect(dez[30]).toBe('2026-12-31');
    expect(periodDates('mes', '2028-02-10', 1)).toHaveLength(29);
  });

  it('anda para trás e para frente', () => {
    expect(shiftPeriod('semana', TODAY, -1, 1)).toBe('2026-11-23');
    expect(shiftPeriod('mes', '2026-12-31', 1, 1)).toBe('2027-01-01');
    expect(shiftPeriod('mes', '2026-03-31', -1, 1)).toBe('2026-02-01');
    expect(monthLabel('2026-12-02')).toBe('dezembro de 2026');
  });
});

describe('números do período', () => {
  const a = mkBlock({ days: [1, 2, 3, 4, 5], validFrom: '2026-11-23', category: 'estudo', durationMin: 60 });
  const b = mkBlock({ days: [1, 2, 3, 4, 5], validFrom: '2026-11-23', category: 'saude', durationMin: 30 });
  const logs: TaskLog[] = [mkLog(a, '2026-11-30'), mkLog(b, '2026-11-30'), mkLog(a, '2026-12-01', 'partial'), mkLog(b, '2026-12-01', 'skipped')];
  const ledger = byId([entry('e1', '2026-11-30', 14), entry('e2', '2026-11-30', 9), entry('e3', '2026-12-01', 7), entry('e4', '2026-12-01', -5, { xp: 0, amber: -80 })]);

  it('XP, tarefas, horas e quanto da rotina foi feito por dia', () => {
    const dates = periodDates('semana', TODAY, 1);
    const points = dailyPoints(dates, [a, b], makeLookup(byId(logs)), byId(logs), ledger, TODAY);
    expect(points[0]).toMatchObject({ xp: 23, tasksDone: 2, minutes: 90, ratio: 1, future: false });
    expect(points[1]).toMatchObject({ xp: 7, tasksDone: 0, minutes: 30, ratio: 0.5 });
    expect(points[2]).toMatchObject({ xp: 0, ratio: 0 });
    expect(points[3].future).toBe(true);
    expect(points[3].ratio).toBeNull();
    const s = summarize(points);
    expect(s).toMatchObject({ xp: 30, tasksDone: 2, minutes: 120, perfectDays: 0 });
    expect(s.avgRatio).toBeCloseTo(0.5);
  });

  it('horas por categoria, da maior para a menor', () => {
    expect(minutesByCategory(byId(logs), '2026-11-30', '2026-12-06')).toEqual([
      { category: 'estudo', minutes: 90 },
      { category: 'saude', minutes: 30 },
    ]);
  });
});

describe('evolução do XP', () => {
  it('soma por semana e acumula o total, contando o que veio antes', () => {
    const ledger = byId([entry('old', '2026-01-10', 500), entry('w1', '2026-11-24', 40), entry('w2', '2026-12-01', 25), entry('w2b', '2026-12-02', 5)]);
    const weeks = xpByWeek(ledger, TODAY, 1, 3);
    expect(weeks.map((w) => w.start)).toEqual(['2026-11-16', '2026-11-23', '2026-11-30']);
    expect(weeks.map((w) => w.xp)).toEqual([0, 40, 30]);
    expect(weeks.map((w) => w.total)).toEqual([500, 540, 570]);
  });
});
