import { describe, expect, it } from 'vitest';
import { addMonths, daysInMonth, inMonth, itemsByDate, monthGrid, monthOf } from './calendar';
import { buildIcs, escapeText, foldLine, icsCounts } from './ics';
import type { AgendaItem, RoutineBlock } from './types';

const TS = '2026-11-01T10:00:00.000Z';

const item = (over: Partial<AgendaItem>): AgendaItem => ({
  id: 'a1',
  type: 'prova',
  title: 'Prova de cálculo',
  date: '2026-12-10',
  time: null,
  priority: 3,
  notes: '',
  subtasks: [],
  done: false,
  doneAt: null,
  doneDate: null,
  createdAt: TS,
  updatedAt: TS,
  deletedAt: null,
  ...over,
});

const block = (over: Partial<RoutineBlock>): RoutineBlock => ({
  id: 'b1',
  seriesId: 'b1',
  routineId: 'principal',
  title: 'Estudar',
  icon: 'book-open',
  color: 'ceu',
  category: 'estudo',
  difficulty: 'normal',
  days: [1, 3, 5],
  startMin: 8 * 60,
  durationMin: 90,
  validFrom: '2026-11-04',
  validTo: null,
  notes: '',
  createdAt: TS,
  updatedAt: TS,
  deletedAt: null,
  ...over,
});

describe('calendário do mês', () => {
  it('meses e dias', () => {
    expect(monthOf('2026-12-02')).toEqual({ year: 2026, month: 12 });
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(daysInMonth({ year: 2028, month: 2 })).toBe(29);
    expect(inMonth('2026-12-31', { year: 2026, month: 12 })).toBe(true);
    expect(inMonth('2027-01-01', { year: 2026, month: 12 })).toBe(false);
  });

  it('grade de semanas inteiras, respeitando o primeiro dia da semana', () => {
    // Dezembro de 2026 começa numa terça e termina numa quinta.
    const seg = monthGrid({ year: 2026, month: 12 }, 1);
    expect(seg[0]).toBe('2026-11-30');
    expect(seg.at(-1)).toBe('2027-01-03');
    expect(seg).toHaveLength(35);
    const dom = monthGrid({ year: 2026, month: 12 }, 0);
    expect(dom[0]).toBe('2026-11-29');
    expect(dom.at(-1)).toBe('2027-01-02');
    // Fevereiro de 2026 cabe certinho em 4 semanas começando no domingo.
    expect(monthGrid({ year: 2026, month: 2 }, 0)).toHaveLength(28);
  });

  it('itens por dia, em ordem de horário', () => {
    const map = itemsByDate([
      item({ id: 'x', time: '14:00' }),
      item({ id: 'y', time: null }),
      item({ id: 'z', date: null }),
      item({ id: 'w', time: '09:00', deletedAt: TS }),
    ]);
    expect(map.get('2026-12-10')?.map((i) => i.id)).toEqual(['y', 'x']);
    expect(map.size).toBe(1);
  });
});

describe('exportar .ics', () => {
  const base = { now: new Date('2026-12-02T15:04:05Z'), today: '2026-12-02', includeAgenda: true, includeRoutine: true, includeDone: false };

  it('escapa texto e dobra linhas longas sem cortar acentos', () => {
    expect(escapeText('a;b,c\\d\ne')).toBe('a\\;b\\,c\\\\d\\ne');
    const long = `SUMMARY:${'ã'.repeat(60)}`;
    const folded = foldLine(long);
    const enc = new TextEncoder();
    for (const line of folded.split('\r\n')) expect(enc.encode(line).length).toBeLessThanOrEqual(75);
    expect(folded.split('\r\n').map((l, i) => (i ? l.slice(1) : l)).join('')).toBe(long);
  });

  it('item de dia todo e item com horário', () => {
    const ics = buildIcs({
      ...base,
      agenda: [
        item({ id: 'p', notes: 'Capítulos 3, 4', subtasks: [{ id: 's', title: 'Revisar', done: true }] }),
        item({ id: 'l', type: 'lembrete', title: 'Pagar conta', date: '2026-12-05', time: '09:30', priority: 1 }),
        item({ id: 'd', done: true }),
        item({ id: 'n', date: null }),
      ],
      blocks: [],
    });
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('UID:p@meuduna.com\r\nDTSTAMP:20261202T150405Z\r\nDTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261211');
    expect(ics).toContain('DESCRIPTION:Capítulos 3\\, 4\\n\\n[x] Revisar');
    expect(ics).toContain('DTSTART:20261205T093000\r\nDURATION:PT30M');
    expect(ics).toContain('PRIORITY:9');
    expect(ics).not.toContain('UID:d@');
    expect(ics).not.toContain('UID:n@');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });

  it('rotina vira evento semanal com fim quando a versão acaba', () => {
    const ics = buildIcs({
      ...base,
      agenda: [],
      blocks: [
        block({}),
        block({ id: 'b2', validTo: '2026-12-20', days: [6], startMin: 600, durationMin: 60 }),
        block({ id: 'velha', validTo: '2026-11-30' }),
        block({ id: 'madrugada', days: [7], startMin: DAY + 30, durationMin: 45 }),
      ],
    });
    expect(ics).toContain('UID:b1@meuduna.com');
    // 04/11/2026 é quarta: a primeira ocorrência é nela mesma.
    expect(ics).toContain('DTSTART:20261104T080000\r\nDURATION:PT1H30M\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR\r\n');
    expect(ics).toContain('DTSTART:20261107T100000\r\nDURATION:PT1H\r\nRRULE:FREQ=WEEKLY;BYDAY=SA;UNTIL=20261220T235959');
    expect(ics).not.toContain('UID:velha@');
    // Domingo 00:30 "da madrugada" acontece na segunda.
    expect(ics).toContain('DTSTART:20261109T003000\r\nDURATION:PT45M\r\nRRULE:FREQ=WEEKLY;BYDAY=MO\r\n');
  });

  it('contagem do que vai no arquivo', () => {
    const opts = { ...base, agenda: [item({}), item({ id: 'd', done: true })], blocks: [block({}), block({ id: 'velha', validTo: '2026-11-01' })] };
    expect(icsCounts(opts)).toEqual({ agenda: 1, routine: 1 });
    expect(icsCounts({ ...opts, includeDone: true, includeRoutine: false })).toEqual({ agenda: 2, routine: 0 });
  });
});

const DAY = 1440;
