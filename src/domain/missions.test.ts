import { describe, expect, it } from 'vitest';
import { habitStreak, habitsOn } from './habits';
import { missionCandidates, missionProgress, pickMissions, type MissionContext } from './missions';
import { mkBlock, mkLog } from './test-helpers';
import type { AgendaItem, Habit, HabitLog, RoutineBlock, TaskLog } from './types';

const DATE = '2026-12-02'; // quarta

function habit(id: string, partial: Partial<Habit> = {}): Habit {
  return {
    id,
    title: `Hábito ${id}`,
    icon: 'droplets',
    color: 'miragem',
    category: 'saude',
    target: 1,
    days: [1, 2, 3, 4, 5, 6, 7],
    since: '2026-11-01',
    createdAt: `2026-11-01T10:00:0${id.length}Z`,
    updatedAt: 'T',
    deletedAt: null,
    ...partial,
  };
}

function hlog(h: Habit, date: string, count: number): HabitLog {
  return { id: `${h.id}:${date}`, habitId: h.id, date, count, createdAt: 'T', updatedAt: 'T', deletedAt: null };
}

function ctx(partial: Partial<MissionContext> = {}): MissionContext {
  return { date: DATE, blocks: [], logs: {}, habits: {}, habitLogs: {}, agenda: {}, ledger: {}, focus: {}, ...partial };
}

const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x]));
const logsOf = (list: TaskLog[]) => Object.fromEntries(list.map((l) => [l.id, l]));

function agendaItem(partial: Partial<AgendaItem> = {}): AgendaItem {
  return {
    id: 'a1',
    type: 'prova',
    title: 'Prova',
    date: '2026-12-10',
    time: null,
    priority: 3,
    notes: '',
    subtasks: [],
    done: false,
    doneAt: null,
    doneDate: null,
    createdAt: 'T',
    updatedAt: 'T',
    deletedAt: null,
    ...partial,
  };
}

describe('hábitos', () => {
  it('só valem nos dias escolhidos e a partir do dia em que foram criados', () => {
    const h1 = habit('h1', { days: [3] });
    const h2 = habit('h2', { days: [4] });
    const h3 = habit('h3', { since: '2026-12-03' });
    expect(habitsOn([h1, h2, h3], DATE).map((h) => h.id)).toEqual(['h1']);
  });

  it('sequência: hoje sem marcar não quebra, dia sem o hábito é pulado', () => {
    const h = habit('h1', { days: [1, 2, 3], target: 2 }); // seg, ter, qua
    const logs = byId([hlog(h, '2026-12-01', 2), hlog(h, '2026-11-30', 2), hlog(h, '2026-11-25', 2)]);
    // qua 02 (hoje, pendente) → ter 01 ✓ → seg 30 ✓ → dom/sáb/sex/qui pulados → qua 25 ✓ → ter 24 ✗
    expect(habitStreak(h, logs, DATE)).toBe(3);
    expect(habitStreak(h, { ...logs, ...byId([hlog(h, DATE, 1)]) }, DATE)).toBe(3);
    expect(habitStreak(h, { ...logs, ...byId([hlog(h, DATE, 2)]) }, DATE)).toBe(4);
  });
});

describe('missões do dia', () => {
  const week = [3] as RoutineBlock['days'];

  it('sem rotina, hábitos ou agenda: só a missão de foco', () => {
    expect(missionCandidates(ctx()).map((m) => m.kind)).toEqual(['foco']);
    expect(pickMissions(ctx()).map((m) => m.kind)).toEqual(['foco']);
  });

  it('as missões dependem do que existe no dia', () => {
    const blocks = [
      mkBlock({ days: week, durationMin: 90, category: 'estudo', difficulty: 'dificil' }),
      mkBlock({ days: week, durationMin: 30, category: 'saude' }),
      mkBlock({ days: week, durationMin: 30, category: 'casa' }),
    ];
    const habits = byId([habit('h1'), habit('h2')]);
    const agenda = byId([agendaItem({ subtasks: [{ id: 's1', title: 'a', done: false }, { id: 's2', title: 'b', done: false }] })]);
    const kinds = missionCandidates(ctx({ blocks, habits, agenda })).map((m) => m.kind);
    expect(kinds).toEqual(['rotina', 'setenta', 'perfeito', 'dificil', 'categoria', 'habitos', 'habito', 'agenda', 'etapas', 'foco']);
    const cat = missionCandidates(ctx({ blocks })).find((m) => m.kind === 'categoria');
    expect(cat).toMatchObject({ key: 'categoria:estudo', title: '1h de estudo na rotina', target: 60, unit: 'min' });
  });

  it('sorteio: 3 missões, uma da rotina, sem repetir o mesmo pedido, e igual para o mesmo dia', () => {
    const blocks = [mkBlock({ days: week }), mkBlock({ days: week }), mkBlock({ days: week, difficulty: 'dificil' })];
    const habits = byId([habit('h1'), habit('h2')]);
    const agenda = byId([agendaItem()]);
    for (const date of ['2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23', '2026-12-30']) {
      const c = ctx({ date, blocks, habits, agenda });
      const picked = pickMissions(c);
      expect(picked).toHaveLength(3);
      expect(['rotina', 'setenta', 'perfeito', 'dificil', 'categoria']).toContain(picked[0].kind);
      const kinds = picked.map((m) => m.kind);
      expect(kinds.filter((k) => ['rotina', 'setenta', 'perfeito'].includes(k)).length).toBeLessThanOrEqual(1);
      expect(kinds.filter((k) => ['habitos', 'habito'].includes(k)).length).toBeLessThanOrEqual(1);
      expect(pickMissions(c)).toEqual(picked);
    }
  });

  it('progresso de cada tipo de missão', () => {
    const hard = mkBlock({ days: week, difficulty: 'dificil', category: 'estudo', durationMin: 60 });
    const b2 = mkBlock({ days: week, category: 'estudo', durationMin: 40 });
    const b3 = mkBlock({ days: week });
    const blocks = [hard, b2, b3];
    const logs = logsOf([mkLog(hard, DATE), mkLog(b2, DATE, 'partial')]);
    const h1 = habit('h1', { target: 3 });
    const h2 = habit('h2');
    const c = ctx({
      blocks,
      logs,
      habits: byId([h1, h2]),
      habitLogs: byId([hlog(h1, DATE, 3), hlog(h2, DATE, 0)]),
      agenda: byId([
        agendaItem({ done: true, doneDate: DATE }),
        agendaItem({ id: 'a2', done: true, doneDate: '2026-12-01' }),
        agendaItem({ id: 'a3' }),
      ]),
      focus: byId([
        { id: 'f1', date: DATE, startedAt: 'T', minutes: 25, seriesId: null, title: '', completed: true, createdAt: 'T', updatedAt: 'T', deletedAt: null },
        { id: 'f2', date: '2026-12-01', startedAt: 'T', minutes: 25, seriesId: null, title: '', completed: true, createdAt: 'T', updatedAt: 'T', deletedAt: null },
      ]),
    });
    const all = missionCandidates(c);
    const progress = Object.fromEntries(all.map((m) => [m.kind, missionProgress(m, c)]));
    expect(progress).toMatchObject({
      rotina: 1, // só as feitas
      setenta: 50, // 1 + 0,5 de 3
      perfeito: 0,
      dificil: 1,
      categoria: 80, // 60 + 40/2
      habitos: 1,
      agenda: 1,
      foco: 25,
    });
    const own = all.find((m) => m.kind === 'habito')!;
    expect(missionProgress(own, c)).toBe(own.param === 'h1' ? 1 : 0);
  });
});
