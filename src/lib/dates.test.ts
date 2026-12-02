import { describe, expect, it } from 'vitest';
import {
  addDays,
  diffDays,
  formatDuration,
  formatLongDate,
  formatMinutes,
  formatRange,
  isoWeekday,
  logicalDate,
  minutesIntoDay,
  parseHHMM,
  relativeDay,
  startOfWeek,
  weekDates,
} from './dates';

describe('datas', () => {
  it('soma dias atravessando mês e ano', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('calcula diferença de dias', () => {
    expect(diffDays('2026-12-02', '2026-12-04')).toBe(2);
    expect(diffDays('2026-12-04', '2026-12-02')).toBe(-2);
    expect(diffDays('2026-12-31', '2027-01-01')).toBe(1);
  });

  it('dia da semana ISO (2 de dezembro de 2026 é quarta)', () => {
    expect(isoWeekday('2026-12-02')).toBe(3);
    expect(isoWeekday('2026-12-06')).toBe(7);
    expect(isoWeekday('2026-11-30')).toBe(1);
  });

  it('o dia só vira na hora configurada', () => {
    expect(logicalDate(new Date(2026, 11, 3, 1, 30), 3)).toBe('2026-12-02');
    expect(logicalDate(new Date(2026, 11, 3, 3, 0), 3)).toBe('2026-12-03');
    expect(logicalDate(new Date(2026, 11, 3, 0, 10), 0)).toBe('2026-12-03');
  });

  it('minutos no dia lógico passam de 1440 de madrugada', () => {
    expect(minutesIntoDay(new Date(2026, 11, 2, 14, 30), '2026-12-02')).toBe(870);
    expect(minutesIntoDay(new Date(2026, 11, 3, 1, 30), '2026-12-02')).toBe(1530);
  });

  it('semana começa na segunda ou no domingo', () => {
    expect(startOfWeek('2026-12-02', 1)).toBe('2026-11-30');
    expect(startOfWeek('2026-12-06', 1)).toBe('2026-11-30');
    expect(startOfWeek('2026-12-02', 0)).toBe('2026-11-29');
    expect(startOfWeek('2026-12-06', 0)).toBe('2026-12-06');
    expect(weekDates('2026-12-02', 1)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
  });

  it('formata datas e horas em português', () => {
    expect(formatLongDate('2026-12-02')).toBe('Quarta, 2 de dezembro');
    expect(formatRange('2026-11-30', '2026-12-06')).toBe('30 nov – 6 dez');
    expect(formatMinutes(510)).toBe('08:30');
    expect(formatMinutes(1500)).toBe('01:00');
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(90)).toBe('1h30');
    expect(formatDuration(120)).toBe('2h');
  });

  it('lê HH:MM e rejeita valores inválidos', () => {
    expect(parseHHMM('07:05')).toBe(425);
    expect(parseHHMM('24:00')).toBeNull();
    expect(parseHHMM('abc')).toBeNull();
  });

  it('descreve dias relativos', () => {
    expect(relativeDay('2026-12-02', '2026-12-02')).toBe('hoje');
    expect(relativeDay('2026-12-03', '2026-12-02')).toBe('amanhã');
    expect(relativeDay('2026-12-07', '2026-12-02')).toBe('em 5 dias');
    expect(relativeDay('2026-11-29', '2026-12-02')).toBe('há 3 dias');
  });
});
