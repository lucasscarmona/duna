import { describe, expect, it } from 'vitest';
import { journeyState, landmarksBetween, LANDMARKS } from './journey';
import { mascotSay, tasksToThreshold, type MascotInput } from './mascot';
import type { DayStats } from './tracking';

const stats = (total: number, done: number, partial = 0, skipped = 0): DayStats => {
  const effective = total - skipped;
  return {
    total,
    done,
    partial,
    skipped,
    effective,
    ratio: effective > 0 ? (done + partial * 0.5) / effective : null,
    perfect: effective > 0 && done === effective,
  };
};

const input = (over: Partial<MascotInput>): MascotInput => ({
  minute: 15 * 60,
  stats: stats(5, 0),
  current: null,
  next: null,
  hasRoutine: true,
  missions: { done: 0, total: 3 },
  habits: { done: 0, total: 0 },
  ...over,
});

describe('mascote', () => {
  it('quantas faltam para os 70%', () => {
    expect(tasksToThreshold(stats(10, 6))).toBe(1);
    expect(tasksToThreshold(stats(10, 7))).toBe(0);
    expect(tasksToThreshold(stats(3, 1, 1))).toBe(1); // 1,5 de 3; precisa de 2,1
    expect(tasksToThreshold(stats(4, 0, 0, 4))).toBe(0);
  });

  it('dia perfeito vem antes de tudo', () => {
    expect(mascotSay(input({ stats: stats(4, 4), minute: 22 * 60 })).mood).toBe('festa');
  });

  it('à noite, avisa quando a sequência está em risco', () => {
    const r = mascotSay(input({ minute: 21 * 60 + 30, stats: stats(10, 5) }));
    expect(r).toEqual({ mood: 'preocupado', message: 'Faltam 2 tarefas para os 70% de hoje. Ainda dá!' });
    expect(mascotSay(input({ minute: 22 * 60, stats: stats(10, 1) })).message).toContain('Faltam 6');
    // não dá mais (as que restam já estão como parciais): consola em vez de cobrar
    expect(mascotSay(input({ minute: 22 * 60, stats: stats(10, 2, 8) })).mood).toBe('sono');
  });

  it('tarefa de agora sugere o modo foco; madrugada dá sono', () => {
    expect(mascotSay(input({ current: { title: 'Estudar', startMin: 900 } }))).toEqual({
      mood: 'foco',
      message: 'Agora é Estudar. Que tal o modo foco?',
    });
    expect(mascotSay(input({ minute: 23 * 60 + 10, stats: stats(5, 4) })).mood).toBe('sono');
  });

  it('missões cumpridas comemoram', () => {
    expect(mascotSay(input({ missions: { done: 3, total: 3 }, stats: stats(5, 2) })).mood).toBe('festa');
  });

  it('bom dia com a próxima tarefa', () => {
    expect(mascotSay(input({ minute: 7 * 60, next: { title: 'Correr', startMin: 7 * 60 + 30 } })).message).toBe(
      'Bom dia! Hoje são 5 tarefas. A próxima é Correr às 07:30.',
    );
  });

  it('sem rotina, convida a montar', () => {
    expect(mascotSay(input({ stats: stats(0, 0), hasRoutine: false, missions: { done: 0, total: 0 } })).message).toContain('Monte sua rotina');
    expect(mascotSay(input({ stats: stats(0, 0), habits: { done: 1, total: 3 } })).message).toContain('2 hábitos');
  });

  it('sequência garantida', () => {
    expect(mascotSay(input({ stats: stats(10, 8) })).message).toBe('Sequência garantida hoje! 2 tarefas faltam para o dia perfeito.');
  });
});

describe('jornada', () => {
  it('marcos em ordem de nível, começando no 1', () => {
    expect(LANDMARKS[0].level).toBe(1);
    for (let i = 1; i < LANDMARKS.length; i++) expect(LANDMARKS[i].level).toBeGreaterThan(LANDMARKS[i - 1].level);
  });

  it('posição entre marcos pelo nível e pelo XP', () => {
    expect(journeyState(1, 0)).toMatchObject({ position: 0, levelsToNext: 2 });
    expect(journeyState(2, 0).position).toBeCloseTo(0.5);
    expect(journeyState(2, 0.5).position).toBeCloseTo(0.75);
    const s = journeyState(12, 0.5);
    expect(s.current.name).toBe('Oásis das palmeiras');
    expect(s.next?.name).toBe('Ruínas antigas');
    expect(s.position).toBeCloseTo(3 + 2.5 / 5);
    expect(journeyState(4, 1).position).toBeLessThan(2);
  });

  it('depois do último marco fica nele', () => {
    expect(journeyState(80, 0.4)).toMatchObject({ position: LANDMARKS.length - 1, next: null, levelsToNext: 0 });
  });

  it('marcos alcançados numa subida', () => {
    expect(landmarksBetween(2, 3).map((l) => l.name)).toEqual(['Poço de pedra']);
    expect(landmarksBetween(4, 11).map((l) => l.level)).toEqual([5, 10]);
    expect(landmarksBetween(5, 6)).toEqual([]);
  });
});
