import { describe, expect, it } from 'vitest';
import {
  agendaXp,
  capAgendaXp,
  computeTotals,
  levelFromXp,
  levelProgress,
  nextRank,
  rankFor,
  statusXp,
  taskXp,
  xpForLevel,
} from './game';
import type { LedgerEntry } from './types';

const entry = (id: string, xp: number, amber: number, deleted = false): LedgerEntry => ({
  id,
  source: 'task',
  sourceId: id,
  date: '2026-12-02',
  xp,
  amber,
  label: id,
  category: null,
  createdAt: '',
  updatedAt: '',
  deletedAt: deleted ? '2026-12-02T10:00:00Z' : null,
});

describe('XP das tarefas', () => {
  it('segue a fórmula do plano', () => {
    expect(taskXp(60, 'normal')).toBe(14);
    expect(taskXp(120, 'dificil')).toBe(36);
    expect(taskXp(30, 'dificil')).toBe(14);
    expect(taskXp(45, 'normal')).toBe(12);
    expect(taskXp(15, 'leve')).toBe(5);
  });

  it('para de crescer depois de 2 horas', () => {
    expect(taskXp(240, 'normal')).toBe(taskXp(120, 'normal'));
    expect(taskXp(480, 'leve')).toBe(18);
  });

  it('parcial vale metade e pulada não vale nada', () => {
    expect(statusXp('partial', 14)).toBe(7);
    expect(statusXp('skipped', 14)).toBe(0);
  });
});

describe('níveis', () => {
  it('curva começa rápida', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(60);
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(59)).toBe(1);
    expect(levelFromXp(60)).toBe(2);
  });

  it('é consistente nos limites de cada nível', () => {
    for (let l = 1; l <= 80; l++) {
      expect(levelFromXp(xpForLevel(l))).toBe(l);
      if (l > 1) expect(levelFromXp(xpForLevel(l) - 1)).toBe(l - 1);
    }
  });

  it('respeita o ritmo planejado com ~115 XP por dia', () => {
    expect(levelFromXp(115)).toBeGreaterThanOrEqual(2);
    expect(levelFromXp(115 * 7)).toBeGreaterThanOrEqual(5);
    const dias50 = xpForLevel(50) / 100;
    expect(dias50).toBeGreaterThan(500);
    expect(dias50).toBeLessThan(800);
  });

  it('mostra o progresso dentro do nível', () => {
    const p = levelProgress(90);
    expect(p.level).toBe(2);
    expect(p.intoLevel).toBe(30);
    expect(p.toNext).toBe(xpForLevel(3) - 90);
  });

  it('títulos por faixa', () => {
    expect(rankFor(1).name).toBe('Viajante');
    expect(rankFor(9).name).toBe('Viajante');
    expect(rankFor(10).name).toBe('Nômade');
    expect(rankFor(57).name).toBe('Lenda das Dunas');
    expect(nextRank(12)?.name).toBe('Guia das Areias');
    expect(nextRank(50)).toBeNull();
  });
});

describe('totais e agenda', () => {
  it('ignora lançamentos excluídos e soma o bônus de nível ao Âmbar', () => {
    const t = computeTotals({ a: entry('a', 50, 10), b: entry('b', 20, 5), c: entry('c', 999, 999, true) });
    expect(t.xp).toBe(70);
    expect(t.level).toBe(2);
    expect(t.amber).toBe(15 + 50);
  });

  it('XP da agenda por tipo e prioridade, com teto diário', () => {
    expect(agendaXp('prova', 4)).toBe(75);
    expect(agendaXp('compromisso', 2)).toBe(10);
    expect(agendaXp('entrega', 3)).toBe(35);
    expect(capAgendaXp(75, 100)).toBe(50);
    expect(capAgendaXp(75, 200)).toBe(0);
  });
});
